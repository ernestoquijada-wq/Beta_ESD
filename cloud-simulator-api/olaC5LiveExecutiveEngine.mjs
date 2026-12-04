import { computeBlindTenantHash } from './ola5Sprint3Engine.mjs';

/**
 * ============================================================================
 * 📊 OLA C5 LIVE EXECUTIVE ENGINE — TELEMETRÍA VIVA (ZERO STATIC DATA, k >= 3)
 * ============================================================================
 * Reemplaza los arreglos estáticos `painClusters` y `radarEntries` con
 * agregaciones 100% vivas calculadas sobre `db.tenants` (activos, auditorías,
 * tickets CAPA, instrumentos NIST, SOPs y alertas RUL).
 */

function resolveIndustryVertical(tenant) {
  const name = String(tenant?.razon_social || '').toLowerCase();
  if (name.includes('aero')) return 'AEROSPACE_DEFENSE';
  if (name.includes('med') || name.includes('bio')) return 'MEDICAL_DEVICES';
  if (name.includes('auto') || name.includes('conti')) return 'AUTOMOTIVE_IATF';
  return 'ELECTRONICS_EMS';
}

function getIsoWeekLabel(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Agrega en vivo fallas CAPA recurrentes y alertas predictivas RUL de todos los tenants,
 * anonimizando con Blind HMAC por tenant_id y aplicando privacidad diferencial k >= 3.
 */
export function computeLiveGlobalPainHeatmap(db, kMin = 3) {
  const k = Math.max(3, Number(kMin || 3));
  const tenants = Object.values(db?.tenants || {});
  const periodLabel = getIsoWeekLabel();
  const bucketMap = new Map();

  for (const tenant of tenants) {
    const blindHash = computeBlindTenantHash(tenant.tenant_id);
    const vertical = resolveIndustryVertical(tenant);
    const region = String(tenant.pod_code || 'LATAM').toUpperCase();
    const assetMap = new Map((tenant.activos || []).map((a) => [a.id_activo, a]));

    for (const ticket of tenant.tickets || []) {
      const asset = assetMap.get(ticket.id_activo);
      const tipoActivo = String(ticket.tipo_activo || asset?.tipo_activo || 'ESTACION_ESD').toUpperCase();
      const rootCause = String(
        ticket.causa_raiz_categoria || ticket.causa_raiz_taxonomia || ticket.disciplina_responsable || 'FALLA_S2020'
      ).toUpperCase();
      const key = `CAPA_CLUSTER|${tipoActivo}|${rootCause}`;
      const prev = bucketMap.get(key) || {
        id_registro: `CLU-LIVE-${bucketMap.size + 1}`,
        periodo_semana: periodLabel,
        tipo_senal: 'CAPA_CLUSTER',
        industria_vertical: vertical,
        region_macro: region,
        tipo_activo: tipoActivo,
        norma_referencia: 'ANSI/ESD S20.20',
        etiqueta_canonica: `Falla CAPA recurrente en ${tipoActivo} · ${rootCause.replace(/_/g, ' ')}`,
        tenantHashes: new Set(),
        frecuencia_eventos: 0,
        openCount: 0
      };
      prev.tenantHashes.add(blindHash);
      prev.frecuencia_eventos += 1;
      if (ticket.estado !== 'CERRADO') prev.openCount += 1;
      bucketMap.set(key, prev);
    }

    for (const risk of tenant.predictiveRisks || []) {
      const asset = assetMap.get(risk.id_activo);
      const tipoActivo = String(asset?.tipo_activo || 'IONIZADOR').toUpperCase();
      const key = `PREDICTIVE_DRIFT|${tipoActivo}|RUL_PREDICTIVO`;
      const prev = bucketMap.get(key) || {
        id_registro: `CLU-LIVE-${bucketMap.size + 1}`,
        periodo_semana: periodLabel,
        tipo_senal: 'PREDICTIVE_DRIFT',
        industria_vertical: vertical,
        region_macro: region,
        tipo_activo: tipoActivo,
        norma_referencia: 'ANSI/ESD STM3.1 / S20.20',
        etiqueta_canonica: `Deriva predictiva RUL/log10 en ${tipoActivo}`,
        tenantHashes: new Set(),
        frecuencia_eventos: 0,
        openCount: 0
      };
      prev.tenantHashes.add(blindHash);
      prev.frecuencia_eventos += 1;
      bucketMap.set(key, prev);
    }
  }

  const allClusters = Array.from(bucketMap.values()).map((b) => {
    const distinctTenants = b.tenantHashes.size;
    return {
      id_registro: b.id_registro,
      periodo_semana: b.periodo_semana,
      tipo_senal: b.tipo_senal,
      industria_vertical: b.industria_vertical,
      region_macro: b.region_macro,
      tipo_activo: b.tipo_activo,
      norma_referencia: b.norma_referencia,
      etiqueta_canonica: b.etiqueta_canonica,
      conteo_clientes_unicos: distinctTenants,
      frecuencia_eventos: b.frecuencia_eventos,
      metricas_json: {
        capas_abiertos: b.openCount,
        severidad_promedio: Math.min(100, Math.round(50 + b.frecuencia_eventos * 5 + b.openCount * 4))
      },
      k_anonymity_passed: distinctTenants >= k,
      live_computed: true
    };
  });

  const kPassed = allClusters
    .filter((c) => c.k_anonymity_passed)
    .sort((a, b) => b.frecuencia_eventos - a.frecuencia_eventos);

  return {
    success: true,
    live_computed: true,
    k_anonymity_min: k,
    total_raw_clusters: allClusters.length,
    suppressed_below_k: allClusters.length - kPassed.length,
    clusters: kPassed
  };
}

/**
 * Calcula en vivo el Radar de Salud Operativa (Customer Success Radar) para
 * absolutamente todos los tenants reales registrados en `db.tenants`.
 */
export function computeLiveCustomerSuccessRadar(db) {
  const tenants = Object.values(db?.tenants || {});
  const monthLabel = new Date().toISOString().slice(0, 7);
  const todayIso = new Date().toISOString().slice(0, 10);

  const radar = tenants.map((tenant) => {
    const assets = (tenant.activos || []).filter((a) => a.estado !== 'BAJA');
    const compliantAssets = assets.filter((a) => a.estado_kpi === 'CUMPLE').length;
    const compliancePct = assets.length > 0 ? Math.round((compliantAssets / assets.length) * 100) : 100;

    const audits = tenant.auditorias || [];
    const failedAudits = audits.filter((au) => String(au.dictamen || '').toUpperCase() === 'FALLA').length;
    const rejectionPct = audits.length > 0 ? Number(((failedAudits / audits.length) * 100).toFixed(1)) : 0;

    const tickets = tenant.tickets || [];
    const openCapas = tickets.filter((t) => t.estado !== 'CERRADO').length;
    const driftRisks = (tenant.predictiveRisks || []).filter((r) =>
      ['CRITICO', 'ALTO', 'RIESGO_ALTO'].includes(String(r.nivel_riesgo || r.riesgo_vida_util || '').toUpperCase())
    ).length;

    const expiredInstruments = (tenant.calibratedInstruments || []).filter(
      (i) => String(i.fecha_vencimiento || '').slice(0, 10) < todayIso || String(i.estado || '').toUpperCase() !== 'VIGENTE'
    ).length;
    const approvedSops = (tenant.sopDocuments || []).filter(
      (d) => String(d.estado_documento || 'APROBADO').toUpperCase() === 'APROBADO'
    ).length;

    const checklist = tenant.onboardingChecklist || {};
    const checklistDone = [
      checklist.sso_configurado,
      checklist.sops_cargados || approvedSops > 0,
      checklist.primera_auditoria || audits.length > 0,
      checklist.turnos_definidos || (tenant.turnos || []).length > 0
    ].filter(Boolean).length;
    const adoptionPct = Math.round((checklistDone / 4) * 100);

    const ent = tenant.entitlements || {};
    const subStatus = String(ent.estado_suscripcion || 'ACTIVO').toUpperCase();
    const billingPenalty = ['PAST_DUE', 'SUSPENDIDO', 'CANCELADO'].includes(subStatus) ? 25 : 0;
    const capaPenalty = Math.min(30, openCapas * 6);
    const calPenalty = Math.min(20, expiredInstruments * 8);
    const complianceBonus = Math.round((compliancePct / 100) * 20);
    const healthScore = Math.max(
      10,
      Math.min(100, 60 + complianceBonus + Math.round(adoptionPct * 0.2) - billingPenalty - capaPenalty - calPenalty)
    );

    const primaryPlant = (tenant.plantas || [])[0];
    const sintomaDominante =
      billingPenalty > 0
        ? `Suscripción ${subStatus} · Riesgo financiero`
        : openCapas >= 2
          ? `${openCapas} CAPAs abiertos · Cumplimiento ${compliancePct}%`
          : expiredInstruments > 0
            ? `${expiredInstruments} instrumento(s) NIST vencido(s)`
            : driftRisks > 0
              ? `${driftRisks} activo(s) con deriva predictiva RUL`
              : `Operación nominal (${compliancePct}% cumplimiento · adopción ${adoptionPct}%)`;

    return {
      id_radar: `RAD-${tenant.tenant_id}`,
      org_id: tenant.org_id || `ORG-${tenant.tenant_id}`,
      tenant_id: tenant.tenant_id,
      id_planta: primaryPlant?.id_planta || 'GLOBAL',
      razon_social: tenant.razon_social || tenant.tenant_id,
      nombre_planta: primaryPlant?.nombre_planta || `${(tenant.plantas || []).length} planta(s)`,
      periodo_mes: monthLabel,
      health_score: healthScore,
      tasa_rechazo_30d_pct: rejectionPct,
      activos_deriva_critica: driftRisks,
      tickets_reincidentes: openCapas,
      sintoma_dominante: sintomaDominante,
      live_computed: true
    };
  });

  radar.sort((a, b) => a.health_score - b.health_score);
  return {
    success: true,
    live_computed: true,
    radar
  };
}
