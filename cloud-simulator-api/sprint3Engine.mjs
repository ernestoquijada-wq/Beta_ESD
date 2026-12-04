import crypto from 'node:crypto';
import { persistEvidenceToLocalVault } from './vaultStorageEngine.mjs';
import { resolveActiveShift } from './scheduleHelpers.mjs';
import { resolveDisciplineRoutingForCapa } from './olaC4Engine.mjs';

const TRIAJE_HMAC_SECRET = process.env.ESD_TRIAJE_QR_SECRET || 'esd-control-triaje-qr-hmac-v1';
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const rateLimitBuckets = new Map();

export function computeQrTriajeHmacSync(tenantId, assetId, secret = TRIAJE_HMAC_SECRET) {
  const cleanTenant = String(tenantId || '').trim().toUpperCase();
  const cleanAsset = String(assetId || '').trim().toUpperCase();
  return crypto
    .createHmac('sha256', secret)
    .update(`TRIAJE_QR_V1|${cleanTenant}|${cleanAsset}`)
    .digest('hex')
    .slice(0, 20);
}

export function verifyQrTriajeHmacSync(tenantId, assetId, token, secret = TRIAJE_HMAC_SECRET) {
  const provided = String(token || '').trim().toLowerCase();
  if (!provided || provided.length < 16) return false;
  const expected = computeQrTriajeHmacSync(tenantId, assetId, secret);
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expected, 'utf8'));
}

export function checkTriajeRateLimit(bucketKey, maxRequests = 5, windowMs = 10 * 60 * 1000, nowMs = Date.now()) {
  const cutoff = nowMs - windowMs;
  const current = (rateLimitBuckets.get(bucketKey) || []).filter((ts) => ts > cutoff);
  if (current.length >= maxRequests) {
    const oldest = Math.min(...current);
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    rateLimitBuckets.set(bucketKey, current);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }
  current.push(nowMs);
  rateLimitBuckets.set(bucketKey, current);
  return { allowed: true, remaining: Math.max(0, maxRequests - current.length), retryAfterSeconds: 0 };
}

export function resetTriajeRateLimiterForTests() {
  rateLimitBuckets.clear();
}

export function getTenantTriajePolicy(tenant) {
  if (!tenant.triajePolicy) {
    tenant.triajePolicy = {
      tenant_id: tenant.tenant_id,
      require_sso_for_qr_report: false,
      rate_limit_max_per_10m: 5,
      updated_at: new Date().toISOString(),
      updated_by: 'system'
    };
  }
  return tenant.triajePolicy;
}

export function locateAssetAcrossTenants(db, assetId, preferredTenantId) {
  const cleanId = String(assetId || '').trim().toUpperCase();
  if (!cleanId) return null;

  if (preferredTenantId && db.tenants[preferredTenantId]) {
    const t = db.tenants[preferredTenantId];
    const found = (t.activos || []).find((a) => String(a.id_activo).toUpperCase() === cleanId);
    if (found) return { tenant: t, asset: found };
  }

  for (const t of Object.values(db.tenants || {})) {
    const found = (t.activos || []).find((a) => String(a.id_activo).toUpperCase() === cleanId);
    if (found) return { tenant: t, asset: found };
  }
  return null;
}

export function resolvePublicTriajeContext(db, assetId, hmacToken, hasValidSsoSession, preferredTenantId) {
  const located = locateAssetAcrossTenants(db, assetId, preferredTenantId);
  if (!located) {
    return { success: false, error: `Activo '${assetId}' no encontrado en el catálogo EPA.` };
  }
  const { tenant, asset } = located;
  const policy = getTenantTriajePolicy(tenant);
  const hmacValid = verifyQrTriajeHmacSync(tenant.tenant_id, asset.id_activo, hmacToken);
  const area = (tenant.areas || []).find((a) => a.id_area === asset.id_area);
  const planta = (tenant.plantas || []).find((p) => p.id_planta === asset.id_planta);

  const canSubmit = policy.require_sso_for_qr_report
    ? Boolean(hasValidSsoSession)
    : Boolean(hasValidSsoSession || hmacValid);

  return {
    success: true,
    asset: {
      id_activo: asset.id_activo,
      descripcion: asset.descripcion,
      tipo_activo: asset.tipo_activo || 'ESTACION_ESD',
      area_propietaria: area?.nombre_area || asset.id_area,
      planta_propietaria: planta?.nombre_planta || asset.id_planta,
      estado_actual: asset.estado || 'ACTIVO'
    },
    policy: {
      require_sso_for_qr_report: Boolean(policy.require_sso_for_qr_report),
      rate_limit_max_per_10m: Number(policy.rate_limit_max_per_10m || 5)
    },
    hmac_valid: hmacValid,
    has_sso_session: Boolean(hasValidSsoSession),
    can_submit: canSubmit,
    access_error: canSubmit
      ? null
      : policy.require_sso_for_qr_report
        ? 'SSO_REQUIRED_BY_TENANT_POLICY'
        : 'INVALID_OR_MISSING_QR_HMAC'
  };
}

export function submitTriajeFindingRecord(db, tenant, payload, options = {}) {
  const { hasValidSsoSession = false, clientIp = 'local', actorEmail = null } = options;
  const policy = getTenantTriajePolicy(tenant);
  const cleanAssetId = String(payload?.id_activo || '').trim().toUpperCase();
  const asset = (tenant.activos || []).find((a) => String(a.id_activo).toUpperCase() === cleanAssetId);
  if (!asset) {
    return { success: false, code: 'ASSET_NOT_FOUND', error: `Activo '${cleanAssetId}' no encontrado.` };
  }

  const hmacValid = verifyQrTriajeHmacSync(tenant.tenant_id, asset.id_activo, payload?.hmac_token);
  let originAccess = null;
  if (policy.require_sso_for_qr_report) {
    if (!hasValidSsoSession) {
      return {
        success: false,
        code: 'SSO_REQUIRED_BY_TENANT_POLICY',
        error: 'Política InfoSec activa: se requiere sesión SSO corporativa para reportar hallazgos.'
      };
    }
    originAccess = 'SSO_CORPORATIVO';
  } else if (hasValidSsoSession) {
    originAccess = 'SSO_CORPORATIVO';
  } else if (hmacValid) {
    originAccess = 'QR_HMAC_PUBLIC';
  } else {
    return {
      success: false,
      code: 'INVALID_OR_MISSING_QR_HMAC',
      error: 'Firma HMAC del código QR inválida o ausente.'
    };
  }

  const rl = checkTriajeRateLimit(
    `${tenant.tenant_id}|${clientIp}|${cleanAssetId}`,
    Number(policy.rate_limit_max_per_10m || 5)
  );
  if (!rl.allowed) {
    return {
      success: false,
      code: 'RATE_LIMIT_EXCEEDED',
      retry_after_seconds: rl.retryAfterSeconds,
      error: `Límite anti-spam excedido. Intenta de nuevo en ${rl.retryAfterSeconds}s.`
    };
  }

  const motivo = ['EXTRAVIADO_FUERA_DE_ZONA', 'DANO_FISICO', 'FALLA_OPERATIVA'].includes(payload?.motivo)
    ? payload.motivo
    : 'EXTRAVIADO_FUERA_DE_ZONA';
  const ubicacion = String(payload?.ubicacion_encontrada || '').trim();
  const reportadoPor = String(payload?.reportado_por_nombre || actorEmail || '').trim();
  if (ubicacion.length < 3 || reportadoPor.length < 2) {
    return {
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'Ubicación física donde fue hallado y nombre del reportante son obligatorios.'
    };
  }

  const nowIso = new Date().toISOString();
  const area = (tenant.areas || []).find((a) => a.id_area === asset.id_area);
  const idHallazgo = `TRJ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  let persistedPhotoUrl = payload?.evidencia_foto_url || null;
  if (typeof persistedPhotoUrl === 'string' && persistedPhotoUrl.trim().startsWith('data:')) {
    const storedVault = persistEvidenceToLocalVault(
      db,
      tenant,
      { email: actorEmail || reportadoPor || 'triaje-qr@local' },
      { base64Data: persistedPhotoUrl.trim(), fileName: `${idHallazgo}_${asset.id_activo}.jpg` }
    );
    persistedPhotoUrl = storedVault.storage_url;
  }

  const finding = {
    id_hallazgo: idHallazgo,
    tenant_id: tenant.tenant_id,
    id_planta: asset.id_planta,
    id_activo: asset.id_activo,
    descripcion_activo: asset.descripcion,
    tipo_activo: asset.tipo_activo || 'ESTACION_ESD',
    area_propietaria: area?.nombre_area || asset.id_area,
    motivo,
    estado_hallazgo: 'HALLAZGO_EXTERNO',
    ubicacion_encontrada: ubicacion.slice(0, 180),
    reportado_por_nombre: reportadoPor.slice(0, 120),
    reportado_por_area: String(payload?.reportado_por_area || 'Área Externa').trim().slice(0, 100),
    notas: String(payload?.notas || '').trim().slice(0, 600),
    evidencia_foto_url: persistedPhotoUrl,
    origen_acceso: originAccess,
    id_ticket_capa: null,
    resuelto_por: null,
    resuelto_at: null,
    created_at: nowIso
  };

  tenant.triajeFindings = Array.isArray(tenant.triajeFindings) ? tenant.triajeFindings : [];
  tenant.triajeFindings.unshift(finding);

  // Marca el activo en estado EN_TRANSITO para visibilidad inmediata
  asset.estado = 'EN_TRANSITO';

  // Notificación automática al supervisor del área propietaria
  tenant.notificaciones = Array.isArray(tenant.notificaciones) ? tenant.notificaciones : [];
  tenant.notificaciones.unshift({
    id_notificacion: `NOT-TRJ-${idHallazgo}`,
    id_planta: asset.id_planta,
    id_activo: asset.id_activo,
    tipo: 'HALLAZGO_TRIAJE',
    titulo: `Hallazgo Inter-Área (${asset.id_activo}) · ${motivo.replace(/_/g, ' ')}`,
    mensaje: `${finding.reportado_por_nombre} reportó ${asset.descripcion} en "${finding.ubicacion_encontrada}". Área dueña: ${finding.area_propietaria}.`,
    severidad: motivo === 'EXTRAVIADO_FUERA_DE_ZONA' ? 'WARNING' : 'CRITICAL',
    leida: false,
    created_at: nowIso
  });

  // Señal Zero-PII en Control Plane si es extravío (insumo para oferta RTLS en Radar Dual)
  if (motivo === 'EXTRAVIADO_FUERA_DE_ZONA' && db?.controlPlane) {
    db.controlPlane.triajeLostSignals = Array.isArray(db.controlPlane.triajeLostSignals)
      ? db.controlPlane.triajeLostSignals
      : [];
    const weekKey = nowIso.slice(0, 10);
    const blindHmac = crypto
      .createHmac('sha256', process.env.ESD_BLIND_HMAC_SECRET || 'local-zero-pii-secret')
      .update(`${weekKey}|${tenant.tenant_id}`)
      .digest('hex');
    db.controlPlane.triajeLostSignals.unshift({
      signal_id: `AL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      periodo_semana: weekKey,
      tipo_senal: 'ASSET_LOST_TRIAJE',
      motor_comercial: 'HARDWARE_PRODUCTS',
      tipo_activo: String(asset.tipo_activo || 'ESTACION_ESD').toUpperCase(),
      etiqueta_canonica: `Activo fuera de zona EPA reportado por triaje QR (${asset.tipo_activo || 'ESD'})`,
      blind_tenant_hmac: blindHmac,
      recorded_at_utc: nowIso
    });
  }

  return { success: true, finding };
}

export function resolveTriajeFindingAction(tenant, session, payload) {
  const idHallazgo = String(payload?.id_hallazgo || '').trim();
  const action = String(payload?.action || '').trim().toUpperCase();
  const findings = Array.isArray(tenant.triajeFindings) ? tenant.triajeFindings : [];
  const finding = findings.find((f) => f.id_hallazgo === idHallazgo);
  if (!finding) {
    return { success: false, error: `Hallazgo '${idHallazgo}' no encontrado.` };
  }

  const asset = (tenant.activos || []).find((a) => a.id_activo === finding.id_activo);
  const nowIso = new Date().toISOString();

  if (action === 'RETURN_TO_STATION') {
    finding.estado_hallazgo = 'DEVUELTO_A_ESTACION';
    finding.resuelto_por = session.email;
    finding.resuelto_at = nowIso;
    if (asset && asset.estado === 'EN_TRANSITO') {
      asset.estado = 'ACTIVO';
    }
    return { success: true, finding };
  }

  if (action === 'CONVERT_TO_CAPA') {
    if (finding.id_ticket_capa) {
      return { success: true, finding, id_ticket_capa: finding.id_ticket_capa };
    }
    const nowDate = new Date(nowIso);
    const plant = (tenant.plantas || []).find((p) => p.id_planta === finding.id_planta);
    const shifts = (tenant.turnos?.length ? tenant.turnos : tenant.turnosPlanta || []).filter(
      (sh) => sh.activo !== false && (!sh.id_planta || sh.id_planta === finding.id_planta)
    );
    const activeShift = resolveActiveShift(nowDate, shifts, plant?.timezone_iana || 'America/Mexico_City');
    const turnoLabel = activeShift ? `${activeShift.nombre_turno} (${activeShift.codigo_turno})` : 'Matutino (T1)';

    const idTicket = `TKT-TRJ-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const routed = resolveDisciplineRoutingForCapa(tenant, asset, `${finding.motivo} ${finding.notas || ''}`, 'TRIAJE_QR');
    const ticket = {
      id_ticket: idTicket,
      id_activo: finding.id_activo,
      id_planta: finding.id_planta,
      id_area: asset?.id_area || 'AREA-GENERAL',
      org_node_id: asset?.org_node_id || null,
      org_node_path: asset?.org_node_path || null,
      id_turno: activeShift?.id_turno || null,
      turno: turnoLabel,
      disciplina_responsable: routed.disciplina,
      team_id: routed.team_id,
      asignado_a_nombre: routed.lider_nombre,
      asignado_a_email: routed.lider_email,
      sla_horas: routed.sla_horas,
      estado: 'ABIERTO',
      origen: 'TRIAJE_QR',
      prioridad: finding.motivo === 'DANO_FISICO' || finding.motivo === 'FALLA_OPERATIVA' ? 'ALTA' : 'MEDIA',
      sintoma_notas: `[Triaje QR ${finding.id_hallazgo} · ${finding.motivo}] Hallado en ${finding.ubicacion_encontrada} por ${finding.reportado_por_nombre}. ${finding.notas || ''}`.trim(),
      fecha_creacion: nowIso,
      evidencias: finding.evidencia_foto_url ? [finding.evidencia_foto_url] : [],
      evidencia_url: finding.evidencia_foto_url || undefined,
      discussion_comments: []
    };
    tenant.tickets = Array.isArray(tenant.tickets) ? tenant.tickets : [];
    tenant.tickets.unshift(ticket);

    finding.estado_hallazgo = 'CONVERTIDO_A_CAPA';
    finding.id_ticket_capa = idTicket;
    finding.resuelto_por = session.email;
    finding.resuelto_at = nowIso;
    if (asset) {
      asset.estado = 'MANTENIMIENTO';
      asset.estado_kpi = 'FALLA';
    }
    recomputeTenantPredictiveRisks(tenant);
    return { success: true, finding, id_ticket_capa: idTicket };
  }

  if (action === 'DISMISS') {
    finding.estado_hallazgo = 'DESCARTADO';
    finding.resuelto_por = session.email;
    finding.resuelto_at = nowIso;
    if (asset && asset.estado === 'EN_TRANSITO') {
      asset.estado = 'ACTIVO';
    }
    return { success: true, finding };
  }

  return { success: false, error: `Acción de triaje no reconocida: '${action}'.` };
}

function extractLog10(raw) {
  const s = String(raw || '');
  const m = s.match(/(\d+(?:[.,]\d+)?)\s*(?:[x×*]\s*10\^?|[eE])\s*([+-]?\d{1,2})/);
  if (m) {
    const mant = Number(m[1].replace(',', '.'));
    const exp = Number(m[2]);
    if (Number.isFinite(mant) && mant > 0 && Number.isFinite(exp)) {
      return Number((Math.log10(mant) + exp).toFixed(3));
    }
  }
  return null;
}

function mapLifecycleRiskToPredictiveTier(riesgoVidaUtil) {
  if (riesgoVidaUtil === 'REEMPLAZO_INMINENTE') return 'CRITICO_INMINENTE';
  if (riesgoVidaUtil === 'PREVENTIVO_PROXIMO') return 'ALTO';
  if (riesgoVidaUtil === 'VIGILANCIA') return 'MEDIO';
  return 'SALUDABLE';
}

export function recomputeTenantPredictiveRisks(tenant) {
  const activeAssets = (tenant.activos || []).filter((a) => a.estado !== 'BAJA');
  const computed = [];
  for (const asset of activeAssets) {
    const res = computeAssetLifecycleProfile(tenant, asset.id_activo);
    if (!res?.success || !res.profile) continue;
    const p = res.profile;
    const derivedTier = mapLifecycleRiskToPredictiveTier(p.riesgo_vida_util);
    const hasOpenCapa = (tenant.tickets || []).some(
      (t) => t.id_activo === asset.id_activo && t.estado !== 'CERRADO'
    );
    const isRisky =
      hasOpenCapa ||
      asset.estado_kpi === 'FALLA' ||
      derivedTier === 'CRITICO_INMINENTE' ||
      derivedTier === 'ALTO' ||
      derivedTier === 'MEDIO';
    if (!isRisky) continue;

    const prob =
      hasOpenCapa || asset.estado_kpi === 'FALLA'
        ? 0.92
        : derivedTier === 'CRITICO_INMINENTE'
          ? 0.88
          : derivedTier === 'ALTO'
            ? 0.68
            : 0.42;

    computed.push({
      id_activo: asset.id_activo,
      descripcion: asset.descripcion,
      tipo_activo: asset.tipo_activo,
      id_planta: asset.id_planta,
      ultima_lectura_log10: p.ultima_lectura_log10 ?? 7.0,
      pendiente_log10_dia: p.tasa_deriva_log10_dia ?? 0,
      mtbf_dias_global: p.mtbf_dias_global ?? null,
      dias_estimados_ttf: hasOpenCapa || asset.estado_kpi === 'FALLA' ? 0 : (p.rul_dias_estimados ?? 30),
      probabilidad_falla_30d: prob,
      nivel_riesgo: hasOpenCapa || asset.estado_kpi === 'FALLA' ? 'CRITICO_INMINENTE' : derivedTier
    });
  }
  computed.sort((a, b) => a.dias_estimados_ttf - b.dias_estimados_ttf || b.probabilidad_falla_30d - a.probabilidad_falla_30d);
  tenant.predictiveRisks = computed;
  return computed;
}

export function computeAssetLifecycleProfile(tenant, idActivo) {
  const cleanId = String(idActivo || '').trim().toUpperCase();
  const asset = (tenant.activos || []).find((a) => String(a.id_activo).toUpperCase() === cleanId);
  if (!asset) {
    return { success: false, error: `Activo '${cleanId}' no encontrado.` };
  }

  const area = (tenant.areas || []).find((a) => a.id_area === asset.id_area);
  const planta = (tenant.plantas || []).find((p) => p.id_planta === asset.id_planta);
  const audits = (tenant.auditorias || []).filter((au) => au.id_activo === asset.id_activo);
  const tickets = (tenant.tickets || []).filter((t) => t.id_activo === asset.id_activo);
  const findings = (tenant.triajeFindings || []).filter((f) => f.id_activo === asset.id_activo);
  const preventiveOrders = (tenant.preventiveOrders || []).filter((o) => o.id_activo === asset.id_activo);

  const tipoUpper = String(asset.tipo_activo || '').toUpperCase();
  const thresholdLog10 = tipoUpper.includes('IONIZ')
    ? Number(Math.log10(35).toFixed(2))
    : tipoUpper.includes('PULSERA') || tipoUpper.includes('CORREA')
      ? Number(Math.log10(3.5e7).toFixed(2))
      : 9.0;
  const nowMs = Date.now();

  // Muestras log10 de auditorías + tickets + riesgo predictivo
  const samples = [];
  for (const au of audits) {
    const ms = Date.parse(au.fecha || '');
    const val = typeof au.valor_log10 === 'number' ? au.valor_log10 : extractLog10(au.motivo);
    if (Number.isFinite(ms) && val !== null) {
      samples.push({ timestampMs: ms, valueLog10: val });
    }
  }
  for (const tk of tickets) {
    if (typeof tk.medicion_cierre_log10 === 'number') {
      const ms = Date.parse(tk.fecha_cierre || tk.fecha_creacion || '');
      if (Number.isFinite(ms)) samples.push({ timestampMs: ms, valueLog10: tk.medicion_cierre_log10 });
    }
  }
  samples.sort((a, b) => a.timestampMs - b.timestampMs);

  // Pendiente OLS log10/día (o fallback del motor predictivo si ya existe)
  let slope = 0;
  if (samples.length >= 2) {
    const t0 = samples[0].timestampMs;
    const xs = samples.map((s) => (s.timestampMs - t0) / MS_PER_DAY);
    const ys = samples.map((s) => s.valueLog10);
    const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0;
    let den = 0;
    for (let i = 0; i < xs.length; i++) {
      const dx = xs[i] - meanX;
      num += dx * (ys[i] - meanY);
      den += dx * dx;
    }
    if (den > 1e-9) slope = Number((num / den).toFixed(5));
  }

  const predRisk = (tenant.predictiveRisks || []).find((r) => r.id_activo === asset.id_activo);
  if (slope === 0 && predRisk && typeof predRisk.pendiente_log10_dia === 'number') {
    slope = Number(predRisk.pendiente_log10_dia.toFixed(5));
  }
  const latestLog10 =
    samples.length > 0
      ? samples[samples.length - 1].valueLog10
      : predRisk?.ultima_lectura_log10 ?? extractLog10(asset.ultima_lectura);

  // MTBF global y por componente
  const datedTickets = tickets
    .map((t) => ({
      ms: Date.parse(t.fecha_creacion || ''),
      comp: String(t.componente_afectado || t.causa_raiz_categoria || 'GENERAL').toUpperCase()
    }))
    .filter((x) => Number.isFinite(x.ms))
    .sort((a, b) => a.ms - b.ms);

  let mtbfDays = null;
  if (datedTickets.length >= 2) {
    let gap = 0;
    for (let i = 1; i < datedTickets.length; i++) {
      gap += Math.max(0.5, (datedTickets[i].ms - datedTickets[i - 1].ms) / MS_PER_DAY);
    }
    mtbfDays = Number((gap / (datedTickets.length - 1)).toFixed(1));
  }

  const byComp = new Map();
  for (const dt of datedTickets) {
    const arr = byComp.get(dt.comp) || [];
    arr.push(dt.ms);
    byComp.set(dt.comp, arr);
  }
  const componentesMtbf = [];
  for (const [comp, times] of byComp.entries()) {
    let compMtbf = null;
    if (times.length >= 2) {
      let g = 0;
      for (let i = 1; i < times.length; i++) g += Math.max(0.5, (times[i] - times[i - 1]) / MS_PER_DAY);
      compMtbf = Number((g / (times.length - 1)).toFixed(1));
    }
    componentesMtbf.push({
      componente: comp,
      total_fallas: times.length,
      mtbf_dias: compMtbf,
      ultima_intervencion: new Date(times[times.length - 1]).toISOString().slice(0, 10)
    });
  }
  componentesMtbf.sort((a, b) => b.total_fallas - a.total_fallas);

  const rulCandidates = [];
  if (latestLog10 !== null) {
    if (latestLog10 >= thresholdLog10) rulCandidates.push(0);
    else if (slope > 0.0005) rulCandidates.push(Math.min(365, (thresholdLog10 - latestLog10) / slope));
  }
  if (mtbfDays !== null && datedTickets.length > 0) {
    const daysSinceLast = Math.max(0, (nowMs - datedTickets[datedTickets.length - 1].ms) / MS_PER_DAY);
    rulCandidates.push(Math.max(0, Math.min(365, mtbfDays - daysSinceLast)));
  }
  if (rulCandidates.length === 0 && typeof predRisk?.dias_estimados_ttf === 'number') {
    rulCandidates.push(predRisk.dias_estimados_ttf);
  }
  const rulDays = rulCandidates.length > 0 ? Number(Math.min(...rulCandidates).toFixed(1)) : null;

  const openCapa = tickets.filter((t) => String(t.estado).toUpperCase() !== 'CERRADO').length;
  let riskLevel = 'OPTIMO';
  if (openCapa > 0 || (latestLog10 !== null && latestLog10 >= thresholdLog10) || (rulDays !== null && rulDays <= 7)) {
    riskLevel = 'REEMPLAZO_INMINENTE';
  } else if (rulDays !== null && rulDays <= 21) {
    riskLevel = 'PREVENTIVO_PROXIMO';
  } else if (rulDays !== null && rulDays <= 45) {
    riskLevel = 'VIGILANCIA';
  }

  const topComp = componentesMtbf[0]?.componente || null;
  let alertaPreventiva = null;
  if (riskLevel === 'REEMPLAZO_INMINENTE' || riskLevel === 'PREVENTIVO_PROXIMO') {
    alertaPreventiva =
      rulDays !== null
        ? `Mantenimiento preventivo sugerido: RUL estimado ${rulDays} días${mtbfDays ? ` (MTBF ${mtbfDays}d en ${topComp || 'equipo'})` : ''}. Programar antes de fallo en línea.`
        : `Incidente CAPA activo o lectura fuera de límite S20.20 en ${topComp || asset.tipo_activo}.`;
  }

  const passedAudits = audits.filter((a) => String(a.dictamen).toUpperCase() === 'CUMPLE').length;
  const compliancePct = audits.length > 0 ? Math.round((passedAudits / audits.length) * 100) : 100;

  const timeline = [];
  for (const au of audits) {
    const ok = String(au.dictamen).toUpperCase() === 'CUMPLE';
    timeline.push({
      id: `AUD-${au.id_auditoria}`,
      fecha: au.fecha,
      tipo: 'AUDITORIA',
      titulo: ok ? 'Auditoría S20.20 Conforme' : 'Auditoría S20.20 No Conforme',
      detalle: au.motivo || (ok ? 'Dentro de tolerancia S20.20.' : 'Lectura fuera de especificación.'),
      severity: ok ? 'OK' : 'CRITICAL',
      lectura_log10: typeof au.valor_log10 === 'number' ? au.valor_log10 : extractLog10(au.motivo),
      actor: au.auditor
    });
  }
  for (const tk of tickets) {
    const closed = String(tk.estado).toUpperCase() === 'CERRADO';
    timeline.push({
      id: `CAPA-${tk.id_ticket}`,
      fecha: closed ? tk.fecha_cierre || tk.fecha_creacion : tk.fecha_creacion,
      tipo: closed ? 'CAPA_CERRADO' : 'CAPA_ABIERTO',
      titulo: closed
        ? `CAPA ${tk.id_ticket} Certificado (${tk.accion_correctiva_tipo || 'REPARACIÓN'})`
        : `CAPA ${tk.id_ticket} Abierto`,
      detalle: closed
        ? `${tk.componente_afectado ? `[${tk.componente_afectado}] ` : ''}${tk.causa_raiz || tk.sintoma_notas || ''} ${tk.medicion_cierre ? `· Cierre: ${tk.medicion_cierre}` : ''}`.trim()
        : tk.sintoma_notas || 'Ticket abierto en atención.',
      severity: closed ? 'INFO' : 'CRITICAL',
      lectura_log10: tk.medicion_cierre_log10 ?? null,
      actor: tk.reparado_por
    });
  }
  for (const tr of findings) {
    timeline.push({
      id: `TRJ-${tr.id_hallazgo}`,
      fecha: tr.created_at,
      tipo: 'HALLAZGO_TRIAJE',
      titulo: `Hallazgo QR (${String(tr.motivo).replace(/_/g, ' ')})`,
      detalle: `Ubicación: ${tr.ubicacion_encontrada} · Estado: ${tr.estado_hallazgo}`,
      severity: tr.estado_hallazgo === 'DEVUELTO_A_ESTACION' ? 'OK' : 'WARN',
      actor: tr.reportado_por_nombre
    });
  }
  for (const po of preventiveOrders) {
    timeline.push({
      id: `PRV-${po.id_orden}`,
      fecha: po.fecha_programada || po.created_at,
      tipo: 'PREVENTIVO',
      titulo: `Orden Preventiva · ${po.componente_objetivo}`,
      detalle: `${po.motivo_predictivo} (${po.estado})`,
      severity: po.estado === 'COMPLETADA' ? 'OK' : 'WARN'
    });
  }
  timeline.sort((a, b) => (Date.parse(b.fecha || '') || 0) - (Date.parse(a.fecha || '') || 0));

  return {
    success: true,
    profile: {
      id_activo: asset.id_activo,
      descripcion: asset.descripcion,
      tipo_activo: asset.tipo_activo || 'ESTACION_ESD',
      id_planta: asset.id_planta,
      nombre_planta: planta?.nombre_planta || asset.id_planta,
      id_area: asset.id_area,
      nombre_area: area?.nombre_area || asset.id_area,
      estado_operativo: asset.estado || 'ACTIVO',
      total_auditorias: audits.length,
      tasa_cumplimiento_pct: compliancePct,
      total_fallas_capa: tickets.length,
      total_hallazgos_triaje: findings.length,
      mtbf_dias: mtbfDays,
      rul_dias_estimados: rulDays,
      tasa_deriva_log10_dia: slope,
      ultima_lectura_log10: latestLog10,
      umbral_norma_log10: thresholdLog10,
      componente_critico_top: topComp,
      riesgo_vida_util: riskLevel,
      alerta_preventiva_sugerida: alertaPreventiva,
      componentes_mtbf: componentesMtbf,
      ordenes_preventivas: preventiveOrders,
      timeline: timeline.slice(0, 40),
      calculado_en: new Date().toISOString()
    }
  };
}

export function schedulePreventiveOrderRecord(tenant, payload) {
  const cleanId = String(payload?.id_activo || '').trim().toUpperCase();
  const asset = (tenant.activos || []).find((a) => String(a.id_activo).toUpperCase() === cleanId);
  if (!asset) {
    return { success: false, error: `Activo '${cleanId}' no encontrado.` };
  }
  const comp = String(payload?.componente_objetivo || 'VERIFICACION_GENERAL_EPA').trim().toUpperCase();
  const scheduledDate = payload?.fecha_programada || new Date(Date.now() + 3 * MS_PER_DAY).toISOString();
  const dateDay = String(scheduledDate).slice(0, 10);
  const idemKey = `PRV|${tenant.tenant_id}|${asset.id_activo}|${comp}|${dateDay}`;

  tenant.preventiveOrders = Array.isArray(tenant.preventiveOrders) ? tenant.preventiveOrders : [];
  const existing = tenant.preventiveOrders.find((o) => o.idempotency_key === idemKey);
  if (existing) {
    return { success: true, order: existing };
  }

  const order = {
    id_orden: `ORD-PRV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    tenant_id: tenant.tenant_id,
    id_planta: asset.id_planta,
    id_activo: asset.id_activo,
    componente_objetivo: comp,
    motivo_predictivo:
      String(payload?.motivo_predictivo || '').trim() ||
      `Mantenimiento preventivo programado por motor RUL/MTBF para ${asset.descripcion}.`,
    fecha_programada: scheduledDate,
    estado: 'PROGRAMADA',
    idempotency_key: idemKey,
    created_at: new Date().toISOString()
  };
  tenant.preventiveOrders.unshift(order);
  return { success: true, order };
}

export function buildDualCommercialRadarView(db, minK = 3) {
  const clusters = db?.controlPlane?.painClusters || [];
  const knowledgeGapSignals = db?.controlPlane?.knowledgeGapSignals || [];
  const triajeLostSignals = db?.controlPlane?.triajeLostSignals || [];

  const hardwareOpportunities = [];
  const consultingOpportunities = [];
  let totalHardwareEvents = 0;
  let totalConsultingEvents = 0;
  let knowledgeGapsCount = 0;
  let assetLostSignalsCount = 0;

  for (const cl of clusters) {
    if (Number(cl.conteo_clientes_unicos || 0) < minK) continue;
    const engine =
      cl.motor_comercial ||
      (cl.tipo_senal === 'KNOWLEDGE_GAP' ? 'CONSULTING_SERVICES' : 'HARDWARE_PRODUCTS');
    const priority =
      cl.frecuencia_eventos >= 15 || cl.conteo_clientes_unicos >= 5
        ? 'ALTA'
        : cl.frecuencia_eventos >= 6
          ? 'MEDIA'
          : 'EXPLORATORIA';

    if (cl.tipo_senal === 'ASSET_LOST_TRIAJE') {
      assetLostSignalsCount += cl.frecuencia_eventos;
    }

    if (engine === 'HARDWARE_PRODUCTS') {
      totalHardwareEvents += cl.frecuencia_eventos;
      const isLost = cl.tipo_senal === 'ASSET_LOST_TRIAJE';
      hardwareOpportunities.push({
        id_oportunidad: `HW-${cl.id_registro}`,
        motor_comercial: 'HARDWARE_PRODUCTS',
        titulo_oportunidad: isLost
          ? `Extravío recurrente en ${cl.tipo_activo}`
          : `Desgaste recurrente en ${cl.metricas_json?.componente_afectado || cl.tipo_activo}`,
        oferta_sugerida:
          cl.metricas_json?.solucion_b2b_sugerida ||
          (isLost
            ? 'Módulo RTLS (RFID UHF / BLE) + portales EPA con geofencing.'
            : 'Kit de reemplazo de consumibles certificados ANSI/ESD S20.20.'),
        senales_respaldo: [cl.tipo_senal],
        tipo_activo: cl.tipo_activo,
        componente_clave: cl.metricas_json?.componente_afectado || null,
        total_eventos: cl.frecuencia_eventos,
        clientes_unicos: cl.conteo_clientes_unicos,
        prioridad_comercial: priority,
        etiqueta_resumen: cl.etiqueta_canonica
      });
    } else {
      totalConsultingEvents += cl.frecuencia_eventos;
      if (cl.tipo_senal === 'KNOWLEDGE_GAP') knowledgeGapsCount += cl.frecuencia_eventos;
      consultingOpportunities.push({
        id_oportunidad: `CS-${cl.id_registro}`,
        motor_comercial: 'CONSULTING_SERVICES',
        titulo_oportunidad: `Brecha SOP / Normativa en ${cl.tipo_activo}`,
        oferta_sugerida:
          cl.metricas_json?.solucion_b2b_sugerida ||
          'Paquete de Consultoría: estandarización SOP N1 y pre-auditoría ANSI/ESD S20.20.',
        senales_respaldo: [cl.tipo_senal],
        tipo_activo: cl.tipo_activo,
        componente_clave: null,
        total_eventos: cl.frecuencia_eventos,
        clientes_unicos: cl.conteo_clientes_unicos,
        prioridad_comercial: priority,
        etiqueta_resumen: cl.etiqueta_canonica
      });
    }
  }

  // Agrupar señales en vivo Zero-PII respetando k-anonimato >= minK
  const aggregateLive = (signals, targetList, engine, prefix, defaultOffer) => {
    const groups = new Map();
    for (const s of signals) {
      const k = String(s.tipo_activo || 'GENERAL').toUpperCase();
      const g = groups.get(k) || { tipoActivo: k, label: s.etiqueta_canonica, events: 0, hmacs: new Set() };
      g.events += 1;
      g.hmacs.add(s.blind_tenant_hmac);
      groups.set(k, g);
    }
    for (const [k, g] of groups.entries()) {
      if (g.hmacs.size < minK) continue;
      if (engine === 'HARDWARE_PRODUCTS') {
        totalHardwareEvents += g.events;
        assetLostSignalsCount += g.events;
      } else {
        totalConsultingEvents += g.events;
        knowledgeGapsCount += g.events;
      }
      targetList.push({
        id_oportunidad: `${prefix}-${k}`,
        motor_comercial: engine,
        titulo_oportunidad:
          engine === 'HARDWARE_PRODUCTS'
            ? `Picos de extravío en vivo (${g.tipoActivo})`
            : `Consultas sin SOP N1 en vivo (${g.tipoActivo})`,
        oferta_sugerida: defaultOffer,
        senales_respaldo: [engine === 'HARDWARE_PRODUCTS' ? 'ASSET_LOST_TRIAJE' : 'KNOWLEDGE_GAP'],
        tipo_activo: g.tipoActivo,
        componente_clave: null,
        total_eventos: g.events,
        clientes_unicos: g.hmacs.size,
        prioridad_comercial: g.events >= 10 ? 'ALTA' : 'MEDIA',
        etiqueta_resumen: g.label
      });
    }
  };

  aggregateLive(
    knowledgeGapSignals,
    consultingOpportunities,
    'CONSULTING_SERVICES',
    'CS-LIVE-KG',
    'Paquete de redacción de SOPs Nivel 1 y capacitación de piso ANSI/ESD S20.20.'
  );
  aggregateLive(
    triajeLostSignals,
    hardwareOpportunities,
    'HARDWARE_PRODUCTS',
    'HW-LIVE-RTLS',
    'Implementación de trazabilidad RTLS (RFID UHF / BLE) para control de activos móviles.'
  );

  hardwareOpportunities.sort((a, b) => b.total_eventos - a.total_eventos);
  consultingOpportunities.sort((a, b) => b.total_eventos - a.total_eventos);

  return {
    success: true,
    hardware_opportunities: hardwareOpportunities,
    consulting_opportunities: consultingOpportunities,
    summary: {
      total_hardware_events: totalHardwareEvents,
      total_consulting_events: totalConsultingEvents,
      knowledge_gaps_count: knowledgeGapsCount,
      asset_lost_signals_count: assetLostSignalsCount,
      k_anonymity_min_clients: minK
    }
  };
}
