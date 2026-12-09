import crypto from 'node:crypto';

/**
 * ============================================================================
 * 🏛️ UNIVERSAL REVISION LEDGER ENGINE (OLA C4.5)
 * ============================================================================
 * Motor inmutable de versionado (Rev A → Rev B → Rev C...) con cadena SHA-256,
 * comparador visual estilo Git (campos + tokens/líneas) y analista narrativo
 * automático de historia de cambios (Audit & Business Storytelling).
 */

export const FIELD_LABEL_ES = {
  id_activo: 'ID Activo',
  descripcion: 'Descripción',
  tipo_activo: 'Categoría ESD',
  id_planta: 'Planta',
  id_area: 'Área EPA',
  org_node_id: 'Nodo Organizacional',
  org_node_path: 'Ruta / Cuadrante',
  estado: 'Estado',
  frecuencia_dias: 'Frecuencia (días)',
  id_formulario_default: 'Protocolo Asignado',
  coord_x: 'Coordenada X (%)',
  coord_y: 'Coordenada Y (%)',
  custom_attributes: 'Atributos Personalizados',
  texto_pregunta: 'Enunciado de Pregunta',
  tipo_dato: 'Tipo de Dato',
  valor_min: 'Límite Inferior',
  valor_max: 'Límite Superior',
  unidad_medida: 'Unidad de Medida',
  norma_referencia: 'Norma de Referencia',
  obligatoria: 'Obligatoria / Bloqueo',
  nombre_formulario: 'Nombre del Protocolo',
  preguntas_ids: 'Preguntas Vinculadas',
  disciplina_responsable: 'Disciplina Responsable',
  asignado_a_nombre: 'Responsable Asignado',
  prioridad: 'Prioridad',
  causa_raiz: 'Causa Raíz (RCA)',
  acciones_correctivas: 'Acciones Correctivas',
  medicion_cierre: 'Medición de Cierre',
  sintoma_notas: 'Síntoma / Hallazgo',
  estado_pedido: 'Estado del Pedido',
  total_usd: 'Total USD',
  cantidad: 'Cantidad',
  razon_social: 'Razón Social',
  plan_codigo: 'Plan SaaS',
  estado_suscripcion: 'Estado Suscripción',
  severidad: 'Severidad SLA',
  asunto: 'Asunto',
  precio_lista_usd: 'Precio Lista USD',
  costo_unitario_usd: 'Costo Unitario USD',
  lead_time_dias: 'Lead Time (días)',
  sla_cumplimiento_pct: 'SLA Cumplimiento (%)',
  version_label: 'Versión CMS',
  nombre_ejecutivo: 'Nombre del Módulo',
  activo: 'Activo',
  employee_number: 'Número de Empleado',
  payroll_site_id: 'Planta de Nómina',
  operational_scopes: 'Alcances Operativos Multi-Planta',
  role_template_id: 'Plantilla RBAC',
  work_team_id: 'Grupo Operativo',
  base_shift_id: 'Turno Base',
  offboarding_reason: 'Motivo de Baja',
  handover_target_employee_number: 'Receptor de Handover',
  reassigned_open_capas: 'CAPAs Reasignados',
  target_plant_id: 'Planta Destino Rotación',
  target_work_team_id: 'Grupo Destino Rotación',
  target_shift_id: 'Turno Destino Rotación',
  start_date: 'Fecha Inicio',
  end_date: 'Fecha Fin',
  levels: 'Niveles de Topología',
  default_trial_days: 'Días de Prueba Gratuita',
  max_discount_pct_without_approval: 'Descuento Máximo Sin Aprobación (%)',
  onboarding_approval_flow: 'Flujo de Alta de Clientes',
  quote_validity_days: 'Vigencia de Cotizaciones (días)',
  temp_remote_access_max_hours: 'Duración Máxima Acceso Temporal (h)',
  auto_escalate_threshold_pct: 'Umbral de Escalamiento Automático (%)',
  monthly_mrr_goal_usd: 'Meta Mensual de Ingresos (USD)',
  min_supplier_margin_pct: 'Margen Mínimo Esperado (%)',
  submodule_permissions: 'Permisos por Submódulo',
  region_or_portfolio: 'Región o Cartera',
  profile_id: 'Perfil de Acceso',
};

const ENTITY_DOMAIN_LABEL_ES = {
  ASSET: 'Activo / Estación ESD',
  CAPA_TICKET: 'Ticket CAPA',
  QUALITY_METRIC: 'Pregunta de Calidad S20.20',
  QUALITY_PROTOCOL: 'Protocolo / Checklist Normativo',
  COMMERCIAL_ORDER: 'Pedido / Cotización Comercial',
  TENANT_ACCOUNT: 'Cuenta Corporativa Cliente',
  SUPPORT_TICKET: 'Ticket Mesa de Soporte',
  SUPPORT_JIT_ACTION: 'Acción Token JIT',
  CATALOG_ITEM: 'Artículo Catálogo Maestro',
  SUPPLIER: 'Proveedor Autorizado',
  CMS_VERSION: 'Versión Landing CMS',
  WORKFLOW_RULE: 'Regla / Módulo No-Code',
  TOPOLOGY_SCHEMA: 'Esquema de Topología Polimórfica',
  WORK_TEAM: 'Grupo Operativo Dinámico',
  RBAC_TEMPLATE: 'Plantilla RBAC Multi-Planta',
  IAM_USER_LIFECYCLE: 'Ciclo de Vida IAM / Baja y Handover',
  ROSTER_ROTATION: 'Rotación Dinámica de Turno/Planta',
  DOMAIN_AREA_CONFIG: 'Configuración Interna del Área',
};

export function formatRevisionCode(revisionNumber) {
  let n = Math.max(1, Math.floor(Number(revisionNumber) || 1));
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return `Rev ${letters}`;
}

export function canonicalizeSnapshot(value) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map((item) => canonicalizeSnapshot(item));
  if (typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      const v = value[key];
      if (v === undefined) continue;
      out[key] = canonicalizeSnapshot(v);
    }
    return out;
  }
  return value;
}

export function computeRevisionSha256(prevHash, recordCore) {
  const payload = JSON.stringify({
    prev_hash: prevHash || 'GENESIS',
    tenant_id: recordCore.tenant_id,
    entity_type: recordCore.entity_type,
    entity_id: recordCore.entity_id,
    revision_number: recordCore.revision_number,
    revision_code: recordCore.revision_code,
    changed_at: recordCore.changed_at,
    actor_email: recordCore.actor_email,
    actor_role: recordCore.actor_role,
    change_reason: recordCore.change_reason,
    snapshot_json: canonicalizeSnapshot(recordCore.snapshot_json),
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function verifyRevisionChain(records) {
  if (!Array.isArray(records) || records.length === 0) {
    return { valid: true, brokenAtRevision: null };
  }
  const ordered = [...records].sort((a, b) => a.revision_number - b.revision_number);
  let expectedPrev = 'GENESIS';
  for (const rec of ordered) {
    if (rec.prev_hash !== expectedPrev) {
      return { valid: false, brokenAtRevision: rec.revision_code };
    }
    const recomputed = computeRevisionSha256(rec.prev_hash, rec);
    if (recomputed !== rec.sha256_hash) {
      return { valid: false, brokenAtRevision: rec.revision_code };
    }
    expectedPrev = rec.sha256_hash;
  }
  return { valid: true, brokenAtRevision: null };
}

function stringifyFieldValue(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(canonicalizeSnapshot(value));
  } catch {
    return String(value);
  }
}

/**
 * Diff LCS de palabras/líneas estilo Git (sin dependencias externas).
 */
export function computeGitTokenDiff(beforeText, afterText) {
  const tokenize = (txt) =>
    String(txt || '')
      .split(/(\s+)/)
      .filter((tok) => tok.length > 0);

  const a = tokenize(beforeText);
  const b = tokenize(afterText);
  const m = a.length;
  const n = b.length;

  // Límite seguro para strings muy largos
  if (m * n > 20000) {
    const chunks = [];
    if (beforeText) chunks.push({ op: 'remove', text: String(beforeText) });
    if (afterText) chunks.push({ op: 'add', text: String(afterText) });
    return chunks;
  }

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const rawOps = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      rawOps.push({ op: 'equal', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawOps.push({ op: 'remove', text: a[i] });
      i++;
    } else {
      rawOps.push({ op: 'add', text: b[j] });
      j++;
    }
  }
  while (i < m) rawOps.push({ op: 'remove', text: a[i++] });
  while (j < n) rawOps.push({ op: 'add', text: b[j++] });

  const merged = [];
  for (const item of rawOps) {
    const last = merged[merged.length - 1];
    if (last && last.op === item.op) {
      last.text += item.text;
    } else {
      merged.push({ ...item });
    }
  }
  return merged;
}

export function humanizeFieldName(field) {
  if (FIELD_LABEL_ES[field]) return FIELD_LABEL_ES[field];
  return String(field || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function computeRevisionDiff(fromRecord, toRecord, chainVerified = true) {
  const fromSnap = canonicalizeSnapshot(fromRecord?.snapshot_json || {}) || {};
  const toSnap = canonicalizeSnapshot(toRecord?.snapshot_json || {}) || {};
  const allKeys = Array.from(new Set([...Object.keys(fromSnap), ...Object.keys(toSnap)])).sort();

  const fields = [];
  let added = 0;
  let removed = 0;
  let modified = 0;
  let unchanged = 0;

  for (const field of allKeys) {
    const beforeVal = stringifyFieldValue(fromSnap[field]);
    const afterVal = stringifyFieldValue(toSnap[field]);

    if (beforeVal === null && afterVal !== null) {
      added++;
      fields.push({
        field,
        label: humanizeFieldName(field),
        kind: 'ADDED',
        beforeValue: null,
        afterValue: afterVal,
        lineDiff: [{ op: 'add', text: afterVal }],
      });
    } else if (beforeVal !== null && afterVal === null) {
      removed++;
      fields.push({
        field,
        label: humanizeFieldName(field),
        kind: 'REMOVED',
        beforeValue: beforeVal,
        afterValue: null,
        lineDiff: [{ op: 'remove', text: beforeVal }],
      });
    } else if (beforeVal !== afterVal) {
      modified++;
      fields.push({
        field,
        label: humanizeFieldName(field),
        kind: 'MODIFIED',
        beforeValue: beforeVal,
        afterValue: afterVal,
        lineDiff: computeGitTokenDiff(beforeVal || '', afterVal || ''),
      });
    } else {
      unchanged++;
      fields.push({
        field,
        label: humanizeFieldName(field),
        kind: 'UNCHANGED',
        beforeValue: beforeVal,
        afterValue: afterVal,
      });
    }
  }

  // Ordenar cambios primero (MODIFIED, ADDED, REMOVED, UNCHANGED)
  const rank = { MODIFIED: 0, ADDED: 1, REMOVED: 2, UNCHANGED: 3 };
  fields.sort((a, b) => rank[a.kind] - rank[b.kind] || a.label.localeCompare(b.label));

  return {
    entity_type: toRecord.entity_type,
    entity_id: toRecord.entity_id,
    from_revision: fromRecord.revision_code,
    to_revision: toRecord.revision_code,
    total_changes: added + removed + modified,
    added_count: added,
    removed_count: removed,
    modified_count: modified,
    unchanged_count: unchanged,
    fields,
    chain_verified: Boolean(chainVerified),
  };
}

export function buildDiffSummarySentence(diff) {
  if (!diff || diff.total_changes === 0) return 'Snapshot inicial registrado sin modificaciones previas.';
  const changedFields = diff.fields
    .filter((f) => f.kind !== 'UNCHANGED')
    .slice(0, 3)
    .map((f) => {
      if (f.kind === 'ADDED') return `se agregó ${f.label} ("${String(f.afterValue).slice(0, 40)}")`;
      if (f.kind === 'REMOVED') return `se retiró ${f.label}`;
      return `cambió ${f.label} de "${String(f.beforeValue).slice(0, 30)}" a "${String(f.afterValue).slice(0, 30)}"`;
    });
  const extra = diff.total_changes > 3 ? ` y ${diff.total_changes - 3} campo(s) adicional(es)` : '';
  return `${changedFields.join('; ')}${extra}.`;
}

export function generateRevisionStorytelling(records, integratedEvents = []) {
  const ordered = [...(records || [])].sort((a, b) => a.revision_number - b.revision_number);
  if (ordered.length === 0) return null;

  const first = ordered[0];
  const latest = ordered[ordered.length - 1];
  const domainLabel = ENTITY_DOMAIN_LABEL_ES[latest.entity_type] || latest.entity_type;

  const chapters = ordered.map((rec, idx) => {
    if (idx === 0) {
      const keysCount = Object.keys(rec.snapshot_json || {}).length;
      return {
        revision_code: rec.revision_code,
        changed_at: rec.changed_at,
        actor_email: rec.actor_email,
        actor_role: rec.actor_role,
        change_reason: rec.change_reason,
        summary: `Creación de línea base (${rec.revision_code}) por ${rec.actor_email} (${rec.actor_role}) con ${keysCount} atributo(s) bajo trazabilidad SHA-256.`,
        highlights: [rec.change_reason],
      };
    }
    const prev = ordered[idx - 1];
    const diff = computeRevisionDiff(prev, rec, true);
    const highlights = diff.fields
      .filter((f) => f.kind !== 'UNCHANGED')
      .slice(0, 5)
      .map((f) => {
        if (f.kind === 'ADDED') return `+ ${f.label}: ${f.afterValue}`;
        if (f.kind === 'REMOVED') return `- ${f.label}: ${f.beforeValue}`;
        return `~ ${f.label}: "${f.beforeValue}" → "${f.afterValue}"`;
      });
    return {
      revision_code: rec.revision_code,
      changed_at: rec.changed_at,
      actor_email: rec.actor_email,
      actor_role: rec.actor_role,
      change_reason: rec.change_reason,
      summary: `En ${rec.revision_code}, ${rec.actor_email} (${rec.actor_role}) aplicó ${diff.total_changes} cambio(s): ${buildDiffSummarySentence(diff)}`,
      highlights: highlights.length > 0 ? highlights : [rec.change_reason],
    };
  });

  const auditEventsCount = integratedEvents.filter((e) => e.kind === 'AUDIT').length;
  const capaEventsCount = integratedEvents.filter((e) => e.kind === 'CAPA').length;
  const calEventsCount = integratedEvents.filter((e) => e.kind === 'CALIBRATION').length;

  const headline = `${domainLabel} ${latest.entity_id} — ${ordered.length} revisión(es) inmutable(s) (${first.revision_code} → ${latest.revision_code})`;

  const extraOperationalStory =
    integratedEvents.length > 0
      ? ` En el expediente operativo integrado se contabilizan ${auditEventsCount} verificación(es)/auditoría(s) de piso, ${capaEventsCount} evento(s) CAPA y ${calEventsCount} referencia(s) metrológica(s) NIST.`
      : '';

  const executive_narrative =
    ordered.length === 1
      ? `El registro "${latest.entity_label}" (${latest.entity_id}) fue establecido en ${first.revision_code} el ${first.changed_at.slice(0, 10)} por ${first.actor_email} (${first.actor_role}) bajo el motivo: "${first.change_reason}". Permanece íntegro con huella SHA-256 verificada.${extraOperationalStory}`
      : `El registro "${latest.entity_label}" (${latest.entity_id}) evolucionó a lo largo de ${ordered.length} revisiones formales desde ${first.revision_code} (${first.changed_at.slice(0, 10)}) hasta ${latest.revision_code} (${latest.changed_at.slice(0, 10)}). El cambio más reciente fue ejecutado por ${latest.actor_email} (${latest.actor_role}) con motivo "${latest.change_reason}".${extraOperationalStory}`;

  return {
    entity_type: latest.entity_type,
    entity_id: latest.entity_id,
    entity_label: latest.entity_label,
    current_revision: latest.revision_code,
    total_revisions: ordered.length,
    headline,
    executive_narrative,
    chronological_chapters: chapters,
    integrated_events: integratedEvents,
  };
}

export function appendEntityRevision(db, params) {
  if (!Array.isArray(db.revision_ledger)) {
    db.revision_ledger = [];
  }
  const tenantId = params.tenant_id || 'TNT-ELECTRO-01';
  const entityType = params.entity_type;
  const entityId = String(params.entity_id || '').trim();
  if (!entityType || !entityId) return null;

  const existing = db.revision_ledger
    .filter((r) => r.entity_type === entityType && r.entity_id === entityId && r.tenant_id === tenantId)
    .sort((a, b) => a.revision_number - b.revision_number);

  const prev = existing[existing.length - 1] || null;
  const cleanSnapshot = canonicalizeSnapshot(params.snapshot_json || {}) || {};

  // Evitar revisiones vacías idénticas si no se fuerza registro
  if (prev && !params.forceRecord) {
    const prevJson = JSON.stringify(canonicalizeSnapshot(prev.snapshot_json || {}));
    const nextJson = JSON.stringify(cleanSnapshot);
    if (prevJson === nextJson) {
      return prev;
    }
  }

  const revisionNumber = prev ? prev.revision_number + 1 : 1;
  const revisionCode = formatRevisionCode(revisionNumber);
  const changedAt = params.changed_at || new Date().toISOString();
  const prevHash = prev ? prev.sha256_hash : 'GENESIS';

  const core = {
    revision_id: `REV-${entityType.slice(0, 4)}-${entityId}-${revisionNumber}-${Date.now().toString(36).slice(-4)}`,
    tenant_id: tenantId,
    entity_type: entityType,
    entity_id: entityId,
    entity_label: String(params.entity_label || entityId),
    revision_number: revisionNumber,
    revision_code: revisionCode,
    changed_at: changedAt,
    actor_email: String(params.actor_email || 'system@esdcontrol.io'),
    actor_role: String(params.actor_role || 'ADMIN'),
    change_reason: String(
      params.change_reason ||
        (revisionNumber === 1 ? 'Registro inicial de línea base controlada' : 'Actualización controlada de registro')
    ),
    change_kind: params.change_kind || (revisionNumber === 1 ? 'CREATE' : 'UPDATE'),
    snapshot_json: cleanSnapshot,
    prev_hash: prevHash,
  };

  const sha256_hash = computeRevisionSha256(prevHash, core);
  const diffSummary = prev
    ? buildDiffSummarySentence(computeRevisionDiff(prev, { ...core, sha256_hash }, true))
    : 'Línea base inicial registrada en el UniversalRevisionLedger.';

  const fullRecord = {
    ...core,
    sha256_hash,
    diff_summary: diffSummary,
  };

  db.revision_ledger.push(fullRecord);
  return fullRecord;
}

export function ensureRevisionLedgerStore(db, tenant = null) {
  if (!Array.isArray(db.revision_ledger)) {
    db.revision_ledger = [];
  }
  if (db.revision_ledger.length > 0) return db.revision_ledger;

  const activeTenant = tenant || Object.values(db.tenants || {})[0] || db;
  const tenantId = activeTenant.tenant_id || 'TNT-ELECTRO-01';

  // 1. Semilla Oro en Planta: Activo ESD-0001 (Rev A → Rev B)
  const asset1 = (activeTenant.activos || []).find((a) => a.id_activo === 'ESD-0001') || activeTenant.activos?.[0];
  if (asset1) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'ASSET',
      entity_id: asset1.id_activo,
      entity_label: asset1.descripcion,
      changed_at: '2026-10-12T08:30:00.000Z',
      actor_email: 'ing.calidad@electrotech-ems.com',
      actor_role: 'INGENIERO_CALIDAD',
      change_reason: 'Alta inicial de estación EPA en Línea SMT y asignación de protocolo S20.20',
      change_kind: 'CREATE',
      snapshot_json: {
        id_activo: asset1.id_activo,
        descripcion: asset1.descripcion,
        tipo_activo: asset1.tipo_activo,
        id_planta: asset1.id_planta,
        id_area: asset1.id_area,
        org_node_path: 'Planta Guadalajara / Nave 1 / Línea SMT',
        frecuencia_dias: 14,
        estado: 'ACTIVO',
        id_formulario_default: asset1.id_formulario_default || 'FRM-S2020-DIARIO',
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'ASSET',
      entity_id: asset1.id_activo,
      entity_label: asset1.descripcion,
      changed_at: '2026-11-05T14:15:00.000Z',
      actor_email: 'fernando.planta@electrotech-ems.com',
      actor_role: 'ADMIN_PLANTA',
      change_reason: 'Reubicación a Cuadrante SMT-A1 y ajuste de frecuencia de auditoría de 14 a 7 días por criticidad OEM',
      change_kind: 'UPDATE',
      snapshot_json: {
        id_activo: asset1.id_activo,
        descripcion: asset1.descripcion,
        tipo_activo: asset1.tipo_activo,
        id_planta: asset1.id_planta,
        id_area: asset1.id_area,
        org_node_path: asset1.org_node_path || 'Planta Guadalajara / Nave 1 / Cuadrante SMT-A1',
        frecuencia_dias: Number(asset1.frecuencia_dias || 7),
        estado: asset1.estado || 'ACTIVO',
        id_formulario_default: asset1.id_formulario_default || 'FRM-S2020-DIARIO',
        coord_x: 22,
        coord_y: 30,
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'ASSET',
      entity_id: asset1.id_activo,
      entity_label: asset1.descripcion,
      changed_at: '2026-12-02T09:45:00.000Z',
      actor_email: 'javier.calidad@electrotech-ems.com',
      actor_role: 'ADMIN_CALIDAD',
      change_reason: 'Sincronización de coordenadas CAD 2D/3D definitivas y validación de etiqueta híbrida QR + Code 128',
      change_kind: 'UPDATE',
      snapshot_json: {
        id_activo: asset1.id_activo,
        descripcion: asset1.descripcion,
        tipo_activo: asset1.tipo_activo,
        id_planta: asset1.id_planta,
        id_area: asset1.id_area,
        org_node_path: asset1.org_node_path || 'Planta Guadalajara / Nave 1 / Cuadrante SMT-A1',
        frecuencia_dias: Number(asset1.frecuencia_dias || 7),
        estado: asset1.estado || 'ACTIVO',
        id_formulario_default: asset1.id_formulario_default || 'FRM-S2020-DIARIO',
        coord_x: asset1.coord_x ?? 28,
        coord_y: asset1.coord_y ?? 35,
      },
    });
  }

  // 1b. Segundo activo en planta (Ionizador ESD-0003: Rev A → Rev B)
  const asset3 = (activeTenant.activos || []).find((a) => a.id_activo === 'ESD-0003');
  if (asset3) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'ASSET',
      entity_id: asset3.id_activo,
      entity_label: asset3.descripcion,
      changed_at: '2026-10-20T11:00:00.000Z',
      actor_email: 'fernando.planta@electrotech-ems.com',
      actor_role: 'ADMIN_PLANTA',
      change_reason: 'Alta inicial de ionizador de banco SIMCO en Línea SMT',
      change_kind: 'CREATE',
      snapshot_json: {
        id_activo: asset3.id_activo,
        descripcion: asset3.descripcion,
        tipo_activo: asset3.tipo_activo,
        id_planta: asset3.id_planta,
        id_area: asset3.id_area,
        frecuencia_dias: 30,
        estado: 'ACTIVO',
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'ASSET',
      entity_id: asset3.id_activo,
      entity_label: asset3.descripcion,
      changed_at: '2026-11-29T15:30:00.000Z',
      actor_email: 'javier.calidad@electrotech-ems.com',
      actor_role: 'ADMIN_CALIDAD',
      change_reason: 'Incremento de frecuencia de verificación de balance iónico (30d → 7d) tras alerta predictiva STM3.1',
      change_kind: 'UPDATE',
      snapshot_json: {
        id_activo: asset3.id_activo,
        descripcion: asset3.descripcion,
        tipo_activo: asset3.tipo_activo,
        id_planta: asset3.id_planta,
        id_area: asset3.id_area,
        frecuencia_dias: Number(asset3.frecuencia_dias || 7),
        estado: asset3.estado || 'ACTIVO',
        id_formulario_default: asset3.id_formulario_default || 'FRM-IONIZADORES',
      },
    });
  }

  // 2. Semilla Ingeniería: Pregunta de Calidad y Protocolo (Rev A → Rev B → Rev C)
  const metric1 = (activeTenant.preguntas || [])[0];
  if (metric1) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'QUALITY_METRIC',
      entity_id: metric1.id_pregunta,
      entity_label: metric1.texto_pregunta,
      changed_at: '2026-09-18T10:00:00.000Z',
      actor_email: 'auditor.iso@electrotech-ems.com',
      actor_role: 'ADMIN_CALIDAD',
      change_reason: 'Definición inicial de criterio resistivo ANSI/ESD S20.20-2014 Tabla 3',
      change_kind: 'CREATE',
      snapshot_json: {
        id_pregunta: metric1.id_pregunta,
        texto_pregunta: 'Medición de resistencia superficie a tierra (RtG) en tapete EPA',
        tipo_dato: metric1.tipo_dato,
        valor_min: 1e5,
        valor_max: 1e9,
        unidad_medida: metric1.unidad_medida || 'Ω',
        norma_referencia: 'ANSI/ESD S20.20-2014',
        obligatoria: false,
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'QUALITY_METRIC',
      entity_id: metric1.id_pregunta,
      entity_label: metric1.texto_pregunta,
      changed_at: '2026-11-18T16:40:00.000Z',
      actor_email: 'javier.calidad@electrotech-ems.com',
      actor_role: 'ADMIN_CALIDAD',
      change_reason: 'Actualización a ANSI/ESD S20.20-2021: endurecimiento del límite inferior de 1×10^5 Ω a 1×10^6 Ω y candado STRICT_BLOCK',
      change_kind: 'UPDATE',
      snapshot_json: {
        id_pregunta: metric1.id_pregunta,
        texto_pregunta: metric1.texto_pregunta,
        tipo_dato: metric1.tipo_dato,
        valor_min: metric1.valor_min ?? 1e6,
        valor_max: metric1.valor_max ?? 1e9,
        unidad_medida: metric1.unidad_medida || 'Ω',
        norma_referencia: metric1.norma_referencia || 'ANSI/ESD S20.20-2021 Tabla 3',
        obligatoria: Boolean(metric1.obligatoria !== false),
      },
    });
  }

  const proto1 = (activeTenant.formularios || [])[0];
  if (proto1) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'QUALITY_PROTOCOL',
      entity_id: proto1.id_formulario,
      entity_label: proto1.nombre_formulario,
      changed_at: '2026-10-01T09:00:00.000Z',
      actor_email: 'javier.calidad@electrotech-ems.com',
      actor_role: 'ADMIN_CALIDAD',
      change_reason: 'Emisión inicial de protocolo diario EPA (frecuencia semanal)',
      change_kind: 'CREATE',
      snapshot_json: {
        id_formulario: proto1.id_formulario,
        nombre_formulario: proto1.nombre_formulario,
        frecuencia_dias: 7,
        preguntas_ids: (proto1.preguntas_ids || []).slice(0, 2),
        activo: true,
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'QUALITY_PROTOCOL',
      entity_id: proto1.id_formulario,
      entity_label: proto1.nombre_formulario,
      changed_at: '2026-11-24T13:15:00.000Z',
      actor_email: 'javier.calidad@electrotech-ems.com',
      actor_role: 'ADMIN_CALIDAD',
      change_reason: 'Ajuste de recurrencia operativa y vinculación completa de preguntas S20.20-2021',
      change_kind: 'UPDATE',
      snapshot_json: {
        id_formulario: proto1.id_formulario,
        nombre_formulario: proto1.nombre_formulario,
        frecuencia_dias: Number(proto1.frecuencia_dias || 1),
        preguntas_ids: proto1.preguntas_ids || [],
        activo: proto1.activo !== false,
      },
    });
  }

  // 3. Semilla CAPA: Primer ticket CAPA (Rev A → Rev B)
  const capa1 = (activeTenant.tickets || [])[0];
  if (capa1) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'CAPA_TICKET',
      entity_id: capa1.id_ticket,
      entity_label: `${capa1.id_ticket} · ${capa1.id_activo}`,
      changed_at: capa1.fecha_creacion || '2026-11-28T09:00:00.000Z',
      actor_email: 'ana.ruiz@electrotech-ems.com',
      actor_role: 'AUDITOR',
      change_reason: 'Apertura automática de ticket CAPA por lectura fuera de especificación S20.20',
      change_kind: 'CREATE',
      snapshot_json: {
        id_ticket: capa1.id_ticket,
        id_activo: capa1.id_activo,
        estado: 'ABIERTO',
        disciplina_responsable: 'PRODUCCION',
        lectura_resumen: capa1.lectura_resumen || '58 V (fuera de ±35V)',
        sintoma_notas: capa1.sintoma_notas || capa1.notas || 'Desbalance de ionizador detectado en auditoría.',
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'CAPA_TICKET',
      entity_id: capa1.id_ticket,
      entity_label: `${capa1.id_ticket} · ${capa1.id_activo}`,
      changed_at: '2026-12-01T11:20:00.000Z',
      actor_email: 'javier.calidad@electrotech-ems.com',
      actor_role: 'ADMIN_CALIDAD',
      change_reason: 'Enrutamiento multidisciplinario hacia Mantenimiento Eléctrico y asignación de instrumento NIST',
      change_kind: 'WORKFLOW',
      snapshot_json: {
        id_ticket: capa1.id_ticket,
        id_activo: capa1.id_activo,
        estado: capa1.estado || 'ABIERTO',
        disciplina_responsable: capa1.disciplina_responsable || 'MANTENIMIENTO',
        asignado_a_nombre: capa1.asignado_a_nombre || 'Equipo Mantenimiento EPA',
        lectura_resumen: capa1.lectura_resumen || '58 V (fuera de ±35V)',
        sintoma_notas: capa1.sintoma_notas || capa1.notas || 'Desbalance de ionizador detectado en auditoría.',
      },
    });
  }

  // 4. Semilla Ventas / Comercial (Cuenta Corporativa + Pedido Comercial)
  appendEntityRevision(db, {
    tenant_id: tenantId,
    entity_type: 'TENANT_ACCOUNT',
    entity_id: 'TNT-ELECTRO-01',
    entity_label: 'ElectroTech Manufactura S.A. de C.V.',
    changed_at: '2026-08-10T10:00:00.000Z',
    actor_email: 'sofia.ramirez@esdcloud.io',
    actor_role: 'SAAS_SALES_B2B',
    change_reason: 'Alta inicial de cuenta corporativa en Plan PRO Multi-Site',
    change_kind: 'CREATE',
    snapshot_json: {
      tenant_id: 'TNT-ELECTRO-01',
      razon_social: 'ElectroTech Manufactura S.A. de C.V.',
      plan_codigo: 'PRO_MULTI_SITE',
      estado_suscripcion: 'TRIAL',
      pod_code: 'MX-BAJIO',
    },
  });
  appendEntityRevision(db, {
    tenant_id: tenantId,
    entity_type: 'TENANT_ACCOUNT',
    entity_id: 'TNT-ELECTRO-01',
    entity_label: 'ElectroTech Manufactura S.A. de C.V.',
    changed_at: '2026-10-15T17:30:00.000Z',
    actor_email: 'sofia.ramirez@esdcloud.io',
    actor_role: 'SAAS_SALES_B2B',
    change_reason: 'Upgrade anual a Enterprise AI con SSO Entra ID, BYOS y 5 plantas activas',
    change_kind: 'STATUS_CHANGE',
    snapshot_json: {
      tenant_id: 'TNT-ELECTRO-01',
      razon_social: 'ElectroTech Manufactura S.A. de C.V.',
      plan_codigo: 'ENTERPRISE_AI',
      estado_suscripcion: 'ACTIVO',
      pod_code: 'MX-BAJIO',
    },
  });

  const cp = db.controlPlane || db.control_plane || {};

  const firstOrder = (cp.saasCustomerOrders || cp.customer_orders || db.executive_orders || [])[0];
  if (firstOrder) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'COMMERCIAL_ORDER',
      entity_id: firstOrder.order_id,
      entity_label: `${firstOrder.order_id} · ${firstOrder.razon_social || ''}`,
      changed_at: '2026-11-10T12:00:00.000Z',
      actor_email: 'sofia.ramirez@esdcloud.io',
      actor_role: 'SAAS_SALES_B2B',
      change_reason: 'Emisión inicial de cotización B2B',
      change_kind: 'CREATE',
      snapshot_json: {
        order_id: firstOrder.order_id,
        razon_social: firstOrder.razon_social,
        cantidad: firstOrder.cantidad,
        subtotal: firstOrder.subtotal,
        estado_pedido: 'COTIZADO',
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'COMMERCIAL_ORDER',
      entity_id: firstOrder.order_id,
      entity_label: `${firstOrder.order_id} · ${firstOrder.razon_social || ''}`,
      changed_at: '2026-11-22T15:00:00.000Z',
      actor_email: 'sofia.ramirez@esdcloud.io',
      actor_role: 'SAAS_SALES_B2B',
      change_reason: 'Confirmación de orden de compra y paso a seguimiento de entrega',
      change_kind: 'STATUS_CHANGE',
      snapshot_json: {
        order_id: firstOrder.order_id,
        razon_social: firstOrder.razon_social,
        cantidad: firstOrder.cantidad,
        subtotal: firstOrder.subtotal,
        estado_pedido: firstOrder.estado_pedido || 'EN_NEGOCIACION',
      },
    });
  }

  // 5. Semilla Mesa de Soporte & JIT
  const firstSupport = (cp.supportTickets || db.support_tickets || cp.support_tickets || [])[0];
  if (firstSupport) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'SUPPORT_TICKET',
      entity_id: firstSupport.id_ticket_soporte,
      entity_label: `${firstSupport.id_ticket_soporte} · ${firstSupport.asunto}`,
      changed_at: '2026-11-29T08:40:00.000Z',
      actor_email: 'valeria.soto@esdcloud.io',
      actor_role: 'SAAS_SUPPORT_L1',
      change_reason: 'Recepción de ticket en Mesa de Soporte Regional L1',
      change_kind: 'CREATE',
      snapshot_json: {
        id_ticket_soporte: firstSupport.id_ticket_soporte,
        asunto: firstSupport.asunto,
        severidad: firstSupport.severidad,
        estado: 'ABIERTO',
        assigned_tier: 'L1',
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'SUPPORT_TICKET',
      entity_id: firstSupport.id_ticket_soporte,
      entity_label: `${firstSupport.id_ticket_soporte} · ${firstSupport.asunto}`,
      changed_at: '2026-12-01T14:05:00.000Z',
      actor_email: 'hector.navarro@esdcloud.io',
      actor_role: 'SAAS_SUPPORT_L2',
      change_reason: 'Escalamiento controlado L1 → L2 con diagnóstico asistido JIT',
      change_kind: 'WORKFLOW',
      snapshot_json: {
        id_ticket_soporte: firstSupport.id_ticket_soporte,
        asunto: firstSupport.asunto,
        severidad: firstSupport.severidad,
        estado: firstSupport.estado || 'ESCALADO_L2',
        assigned_tier: firstSupport.assigned_tier || 'L2',
      },
    });
  }

  // 6. Semilla Corporativo / Superadmin (Catálogo, Proveedor, CMS, Regla No-Code)
  const firstCat = (cp.saasCommercialCatalog || cp.commercial_catalog || db.executive_catalog || [])[0];
  if (firstCat) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'CATALOG_ITEM',
      entity_id: firstCat.item_id || firstCat.sku,
      entity_label: `${firstCat.sku} · ${firstCat.nombre}`,
      changed_at: '2026-09-01T09:00:00.000Z',
      actor_email: 'ernesto.quijada@electrotech-ems.com',
      actor_role: 'SAAS_OWNER',
      change_reason: 'Alta inicial de SKU en Catálogo Maestro',
      change_kind: 'CREATE',
      snapshot_json: {
        sku: firstCat.sku,
        nombre: firstCat.nombre,
        precio_lista_usd: Math.max(10, Number(firstCat.precio_lista_usd || 100) - 20),
        stock_referencia: 15,
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'CATALOG_ITEM',
      entity_id: firstCat.item_id || firstCat.sku,
      entity_label: `${firstCat.sku} · ${firstCat.nombre}`,
      changed_at: '2026-11-15T16:00:00.000Z',
      actor_email: 'ernesto.quijada@electrotech-ems.com',
      actor_role: 'SAAS_OWNER',
      change_reason: 'Actualización de tarifa vigente y reabastecimiento de stock de referencia',
      change_kind: 'UPDATE',
      snapshot_json: {
        sku: firstCat.sku,
        nombre: firstCat.nombre,
        precio_lista_usd: Number(firstCat.precio_lista_usd || 100),
        stock_referencia: Number(firstCat.stock_referencia || 40),
      },
    });
  }

  const firstSup = (cp.saasSuppliers || cp.suppliers || db.executive_suppliers || [])[0];
  if (firstSup) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'SUPPLIER',
      entity_id: firstSup.supplier_id,
      entity_label: firstSup.nombre_comercial || firstSup.supplier_id,
      changed_at: '2026-09-10T10:30:00.000Z',
      actor_email: 'ernesto.quijada@electrotech-ems.com',
      actor_role: 'SAAS_OWNER',
      change_reason: 'Alta inicial de proveedor homologado para hardware/calibración EPA',
      change_kind: 'CREATE',
      snapshot_json: {
        supplier_id: firstSup.supplier_id,
        nombre_comercial: firstSup.nombre_comercial,
        lead_time_dias: Number(firstSup.lead_time_dias || 14) + 5,
        sla_cumplimiento_pct: 94.0,
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'SUPPLIER',
      entity_id: firstSup.supplier_id,
      entity_label: firstSup.nombre_comercial || firstSup.supplier_id,
      changed_at: '2026-11-20T12:15:00.000Z',
      actor_email: 'ernesto.quijada@electrotech-ems.com',
      actor_role: 'SAAS_OWNER',
      change_reason: 'Recertificación trimestral de SLA y mejora de lead time logístico',
      change_kind: 'UPDATE',
      snapshot_json: {
        supplier_id: firstSup.supplier_id,
        nombre_comercial: firstSup.nombre_comercial,
        lead_time_dias: Number(firstSup.lead_time_dias || 10),
        sla_cumplimiento_pct: Number(firstSup.sla_cumplimiento_pct || 98.5),
      },
    });
  }

  const firstCms = (cp.cmsLandingVersions || db.cms_landing_versions || db.cms_versions || [])[0];
  if (firstCms) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'CMS_VERSION',
      entity_id: firstCms.version_id,
      entity_label: `CMS v${firstCms.version_number} · ${firstCms.status}`,
      changed_at: '2026-10-05T10:00:00.000Z',
      actor_email: 'diego.castillo@esdcloud.io',
      actor_role: 'SAAS_MARKETING_GROWTH',
      change_reason: 'Borrador inicial de landing corporativa S20.20',
      change_kind: 'CREATE',
      snapshot_json: {
        version_id: firstCms.version_id,
        version_number: firstCms.version_number,
        status: 'DRAFT',
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'CMS_VERSION',
      entity_id: firstCms.version_id,
      entity_label: `CMS v${firstCms.version_number} · ${firstCms.status}`,
      changed_at: '2026-11-28T18:00:00.000Z',
      actor_email: 'diego.castillo@esdcloud.io',
      actor_role: 'SAAS_MARKETING_GROWTH',
      change_reason: 'Publicación en producción sincronizada con /pricing',
      change_kind: 'WORKFLOW',
      snapshot_json: {
        version_id: firstCms.version_id,
        version_number: firstCms.version_number,
        status: firstCms.status || 'PUBLISHED',
      },
    });
  }

  const firstWf = (cp.dynamicWorkflowModules || db.dynamic_workflow_modules || [])[0];
  if (firstWf) {
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'WORKFLOW_RULE',
      entity_id: firstWf.workflow_module_id,
      entity_label: firstWf.nombre_ejecutivo || firstWf.workflow_module_id,
      changed_at: '2026-10-18T11:00:00.000Z',
      actor_email: 'ernesto.quijada@electrotech-ems.com',
      actor_role: 'SAAS_OWNER',
      change_reason: 'Creación inicial de flujo No-Code sin aprobación dual',
      change_kind: 'CREATE',
      snapshot_json: {
        workflow_module_id: firstWf.workflow_module_id,
        nombre_ejecutivo: firstWf.nombre_ejecutivo,
        activo: false,
      },
    });
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type: 'WORKFLOW_RULE',
      entity_id: firstWf.workflow_module_id,
      entity_label: firstWf.nombre_ejecutivo || firstWf.workflow_module_id,
      changed_at: '2026-11-30T16:10:00.000Z',
      actor_email: 'ernesto.quijada@electrotech-ems.com',
      actor_role: 'SAAS_OWNER',
      change_reason: 'Activación productiva de máquina de estados y candados RBAC',
      change_kind: 'WORKFLOW',
      snapshot_json: {
        workflow_module_id: firstWf.workflow_module_id,
        nombre_ejecutivo: firstWf.nombre_ejecutivo,
        activo: firstWf.activo !== false,
      },
    });
  }

  return db.revision_ledger;
}

function resolveCurrentEntitySnapshot(db, tenant, entityType, entityId) {
  const activeTenant = tenant || Object.values(db.tenants || {})[0] || db;
  if (entityType === 'ASSET') {
    const a = (activeTenant.activos || []).find((x) => x.id_activo === entityId);
    return a ? { label: a.descripcion || a.id_activo, snapshot: a } : null;
  }
  if (entityType === 'CAPA_TICKET') {
    const t = (activeTenant.tickets || []).find((x) => x.id_ticket === entityId);
    return t ? { label: `${t.id_ticket} · ${t.id_activo}`, snapshot: t } : null;
  }
  if (entityType === 'QUALITY_METRIC') {
    const m = (activeTenant.preguntas || []).find((x) => x.id_pregunta === entityId);
    return m ? { label: m.texto_pregunta || m.id_pregunta, snapshot: m } : null;
  }
  if (entityType === 'QUALITY_PROTOCOL') {
    const p = (activeTenant.formularios || []).find((x) => x.id_formulario === entityId);
    return p ? { label: p.nombre_formulario || p.id_formulario, snapshot: p } : null;
  }
  const cp = db.controlPlane || db.control_plane || db;
  if (entityType === 'COMMERCIAL_ORDER') {
    const o = (cp.saasCustomerOrders || cp.customer_orders || db.executive_orders || []).find((x) => x.order_id === entityId);
    return o ? { label: `${o.order_id} · ${o.razon_social || o.tenant_id}`, snapshot: o } : null;
  }
  if (entityType === 'TENANT_ACCOUNT') {
    const acc = (cp.onboarding_accounts || db.executive_accounts || []).find((x) => x.tenant_id === entityId) || db.tenants?.[entityId];
    return acc ? { label: acc.razon_social || acc.tenant_id || entityId, snapshot: acc } : null;
  }
  if (entityType === 'SUPPORT_TICKET') {
    const st = (cp.supportTickets || db.support_tickets || cp.support_tickets || []).find((x) => x.id_ticket_soporte === entityId);
    return st ? { label: `${st.id_ticket_soporte} · ${st.asunto}`, snapshot: st } : null;
  }
  if (entityType === 'CATALOG_ITEM') {
    const ci = (cp.saasCommercialCatalog || cp.commercial_catalog || db.executive_catalog || []).find((x) => x.item_id === entityId || x.sku === entityId);
    return ci ? { label: `${ci.sku} · ${ci.nombre}`, snapshot: ci } : null;
  }
  if (entityType === 'SUPPLIER') {
    const sup = (cp.saasSuppliers || cp.suppliers || db.executive_suppliers || []).find((x) => x.supplier_id === entityId);
    return sup ? { label: sup.nombre_comercial || sup.supplier_id, snapshot: sup } : null;
  }
  if (entityType === 'CMS_VERSION') {
    const cv = (cp.cmsLandingVersions || db.cms_landing_versions || db.cms_versions || []).find((x) => x.version_id === entityId);
    return cv ? { label: cv.version_label || `CMS v${cv.version_number}` || cv.version_id, snapshot: cv } : null;
  }
  if (entityType === 'WORKFLOW_RULE') {
    const wf = (cp.dynamicWorkflowModules || db.dynamic_workflow_modules || []).find((x) => x.workflow_module_id === entityId);
    return wf ? { label: wf.nombre_ejecutivo || wf.workflow_module_id, snapshot: wf } : null;
  }
  return null;
}

function collectAssetIntegratedEvents(db, tenant, assetId) {
  const activeTenant = tenant || Object.values(db.tenants || {})[0] || db;
  const events = [];

  for (const au of activeTenant.auditorias || []) {
    if (au.id_activo !== assetId) continue;
    events.push({
      event_id: `ev-aud-${au.id_auditoria}`,
      kind: 'AUDIT',
      date: au.fecha || new Date().toISOString(),
      title: `${au.modo_ejecucion === 'VERIFICACION' ? 'Verificación Rápida' : 'Auditoría Kiosco/QR'} · ${au.dictamen}`,
      detail: `Lectura: ${au.lectura_resumen || 'Registrada'} · Turno: ${au.turno || 'General'} · Motivo: ${au.motivo || 'Protocolo S20.20'}`,
      status: au.dictamen || 'CUMPLE',
      actor: au.auditor || 'Inspector EPA',
    });
  }

  for (const tk of activeTenant.tickets || []) {
    if (tk.id_activo !== assetId) continue;
    events.push({
      event_id: `ev-capa-${tk.id_ticket}`,
      kind: 'CAPA',
      date: tk.fecha_cierre || tk.fecha_creacion || new Date().toISOString(),
      title: `CAPA ${tk.id_ticket} · ${tk.estado}`,
      detail:
        tk.estado === 'CERRADO'
          ? `RCA: ${tk.causa_raiz || 'Documentada'} · Cierre: ${tk.medicion_cierre || 'Verificado'}`
          : `Hallazgo: ${tk.sintoma_notas || tk.notas || 'Desviación ESD'} · Disciplina: ${tk.disciplina_responsable || 'MANTENIMIENTO'}`,
      status: tk.estado,
      actor: tk.asignado_a_nombre || tk.reparado_por || 'Ingeniería Calidad',
    });
  }

  for (const inst of activeTenant.calibrated_instruments || []) {
    events.push({
      event_id: `ev-nist-${inst.id_instrumento}`,
      kind: 'CALIBRATION',
      date: inst.calibrado_hasta || inst.ultima_calibracion || new Date().toISOString(),
      title: `Instrumento NIST ${inst.id_instrumento} (${inst.modelo || inst.tipo_instrumento})`,
      detail: `Certificado: ${inst.certificado_nist || 'Trazable NIST'} · Vigente hasta: ${inst.calibrado_hasta || 'N/D'}`,
      status: inst.estado || 'VIGENTE',
      actor: inst.laboratorio || 'Metrología NIST',
    });
  }

  return events.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

export function getEntityRevisionHistory(db, tenant, entityType, entityId, options = {}) {
  ensureRevisionLedgerStore(db, tenant);
  const safeTenant = tenant?.tenant_id || 'TNT-ELECTRO-01';

  let records = db.revision_ledger
    .filter((r) => r.entity_type === entityType && r.entity_id === entityId)
    .sort((a, b) => a.revision_number - b.revision_number);

  if (records.length === 0) {
    const live = resolveCurrentEntitySnapshot(db, tenant, entityType, entityId);
    const snapshot = live?.snapshot || options.fallbackSnapshot;
    if (snapshot) {
      const created = appendEntityRevision(db, {
        tenant_id: safeTenant,
        entity_type: entityType,
        entity_id: entityId,
        entity_label: options.entityLabel || live?.label || entityId,
        actor_email: 'system@esdcontrol.io',
        actor_role: 'SYSTEM_LEDGER',
        change_reason: 'Captura inicial de línea base controlada (Rev A)',
        change_kind: 'CREATE',
        snapshot_json: snapshot,
      });
      if (created) records = [created];
    }
  }

  const integrity = verifyRevisionChain(records);
  const latestDiff =
    records.length >= 2
      ? computeRevisionDiff(records[records.length - 2], records[records.length - 1], integrity.valid)
      : records.length === 1
        ? computeRevisionDiff(
            { ...records[0], revision_code: 'Origen', snapshot_json: {} },
            records[0],
            integrity.valid
          )
        : null;

  const integratedEvents = entityType === 'ASSET' ? collectAssetIntegratedEvents(db, tenant, entityId) : [];
  const storytelling = generateRevisionStorytelling(records, integratedEvents);

  return {
    success: true,
    entity_type: entityType,
    entity_id: entityId,
    entity_label: records[records.length - 1]?.entity_label || options.entityLabel || entityId,
    chain_verified: integrity.valid,
    broken_at_revision: integrity.brokenAtRevision,
    revisions: records,
    latest_diff: latestDiff,
    storytelling,
  };
}

export function compareEntityRevisionsByCode(db, tenant, entityType, entityId, fromCode, toCode) {
  ensureRevisionLedgerStore(db, tenant);
  const records = db.revision_ledger
    .filter((r) => r.entity_type === entityType && r.entity_id === entityId)
    .sort((a, b) => a.revision_number - b.revision_number);

  const fromRec = records.find((r) => r.revision_code === fromCode);
  const toRec = records.find((r) => r.revision_code === toCode);
  if (!fromRec || !toRec) {
    return {
      success: false,
      error: `No se encontraron las revisiones ${fromCode} y/o ${toCode} para ${entityType}:${entityId}.`,
    };
  }
  const integrity = verifyRevisionChain(records);
  return {
    success: true,
    diff: computeRevisionDiff(fromRec, toRec, integrity.valid),
  };
}

export function ensureOlaC45SeedAndRolesState(db) {
  let dirty = false;
  const nowIso = new Date().toISOString();

  // 1. Sembrar las 5 personas de roles de configuración por módulo si aún no existen en db.personas
  if (!Array.isArray(db.personas)) db.personas = [];
  const existingEmails = new Set(db.personas.map((p) => String(p.email || '').toLowerCase()));
  const moduleAdminPersonas = [
    {
      email: 'roberto.ti@electrotech-ems.com',
      nombre: 'Roberto Díaz (Admin TI & SSO)',
      rol: 'ADMIN_SSO_TI',
      tenant_id: 'TNT-ELECTRO-01',
      org_id: 'ORG-ELECTRO-GLOBAL',
      id_planta: 'GLOBAL',
      idp: 'MICROSOFT_ENTRA_OIDC',
      activo: true,
      ultimo_acceso: nowIso,
    },
    {
      email: 'elena.reportes@electrotech-ems.com',
      nombre: 'Elena Vargas (Admin Plantillas & Reportes)',
      rol: 'ADMIN_REPORTES',
      tenant_id: 'TNT-ELECTRO-01',
      org_id: 'ORG-ELECTRO-GLOBAL',
      id_planta: 'GLOBAL',
      idp: 'GOOGLE_WORKSPACE_OIDC',
      activo: true,
      ultimo_acceso: nowIso,
    },
    {
      email: 'javier.calidad@electrotech-ems.com',
      nombre: 'Javier Morales (Admin Calidad S20.20)',
      rol: 'ADMIN_CALIDAD',
      tenant_id: 'TNT-ELECTRO-01',
      org_id: 'ORG-ELECTRO-GLOBAL',
      id_planta: 'GLOBAL',
      idp: 'MICROSOFT_ENTRA_OIDC',
      activo: true,
      ultimo_acceso: nowIso,
    },
    {
      email: 'fernando.planta@electrotech-ems.com',
      nombre: 'Fernando Cruz (Admin Planta & Topología)',
      rol: 'ADMIN_PLANTA',
      tenant_id: 'TNT-ELECTRO-01',
      org_id: 'ORG-ELECTRO-GLOBAL',
      id_planta: 'PLT-AZT-01',
      idp: 'MICROSOFT_ENTRA_OIDC',
      activo: true,
      ultimo_acceso: nowIso,
    },
    {
      email: 'claudia.iso@tuv-auditor.com',
      nombre: 'Claudia Herrera (Auditor Externo ISO/ANSI)',
      rol: 'AUDITOR_EXTERNO',
      tenant_id: 'TNT-ELECTRO-01',
      org_id: 'ORG-ELECTRO-GLOBAL',
      id_planta: 'GLOBAL',
      idp: 'GOOGLE_WORKSPACE_OIDC',
      activo: true,
      ultimo_acceso: nowIso,
    },
  ];

  for (const p of moduleAdminPersonas) {
    if (!existingEmails.has(p.email.toLowerCase())) {
      db.personas.push(p);
      dirty = true;
    }
  }

  // 2. Añadir plantillas N-Up A4 3x7 y Avery 3x7 + report_template_config en cada tenant
  const extraNupTemplates = [
    {
      id_plantilla: 'TPL-A4-3X7',
      nombre: 'Hoja A4 N-Up (3 × 7 = 21/hoja)',
      descripcion: 'Imposición multi-etiqueta A4 de alta densidad para inventario masivo en planta.',
      tipo_papel: 'A4_GRID',
      simbologia: 'HYBRID',
      ancho_mm: 63,
      alto_mm: 38,
      columnas_hoja: 3,
      filas_hoja: 7,
      es_default: false,
      es_sistema: true,
      layout: {
        showLogo: false,
        showIcon: true,
        showBorder: true,
        accentColor: '#0F4C81',
        headerTemplate: '{{nombre_empresa}}',
        titleTemplate: '{{id_activo}}',
        subtitleTemplate: '{{descripcion}}',
        footerTemplate: '{{area_epa}} · {{protocolo}}',
        qrSizeMm: 16,
        barcodeHeightMm: 8,
        showBarcodeText: true,
      },
    },
    {
      id_plantilla: 'TPL-AVERY-3X7',
      nombre: 'Hoja Carta Avery N-Up (3 × 7 = 21/hoja)',
      descripcion: 'Formato estándar Avery Carta 3×7 con QR Kiosco + código de barras 128.',
      tipo_papel: 'AVERY_3X7',
      simbologia: 'QR',
      ancho_mm: 65,
      alto_mm: 36,
      columnas_hoja: 3,
      filas_hoja: 7,
      es_default: false,
      es_sistema: true,
      layout: {
        showLogo: false,
        showIcon: true,
        showBorder: true,
        accentColor: '#1e40af',
        headerTemplate: '{{nombre_empresa}} · {{planta}}',
        titleTemplate: '{{id_activo}}',
        subtitleTemplate: '{{descripcion}}',
        footerTemplate: '{{area_epa}} · {{tipo_activo}}',
        qrSizeMm: 18,
        barcodeHeightMm: 8,
        showBarcodeText: true,
      },
    },
  ];

  for (const tenant of Object.values(db.tenants || {})) {
    if (Array.isArray(tenant.labelTemplates)) {
      const tplIds = new Set(tenant.labelTemplates.map((t) => t.id_plantilla));
      for (const tpl of extraNupTemplates) {
        if (!tplIds.has(tpl.id_plantilla)) {
          tenant.labelTemplates.push(tpl);
          dirty = true;
        }
      }
    }
    if (tenant.brandingTheme?.ui && !tenant.brandingTheme.ui.report_template_config) {
      tenant.brandingTheme.ui.report_template_config = {
        companyName: tenant.brandingTheme.nombre_empresa || tenant.razon_social || 'ESD Control Corporativo',
        documentControlCode: 'FOR-ESD-014 Rev. 04',
        headerColorHex: '#0F4C81',
        footerText: 'Documento controlado · Trazabilidad oficial ANSI/ESD S20.20 & ISO 9001',
        pdfOrientation: 'landscape',
        includeKpiSummary: true,
        includeFilterCriteria: true,
        includeTimestamp: true,
        googleWorkspaceAuthMode: 'PLATFORM_DEFAULT',
        googleDriveApiVersion: 'v3',
        googleAutoCreateFolder: true,
      };
      dirty = true;
    }
  }

  // 3. Sembrar UniversalRevisionLedger multi-dominio si está vacío
  const beforeLen = Array.isArray(db.revision_ledger) ? db.revision_ledger.length : 0;
  const primaryTenant = db.tenants?.['TNT-ELECTRO-01'] || Object.values(db.tenants || {})[0] || null;
  ensureRevisionLedgerStore(db, primaryTenant);
  if ((db.revision_ledger?.length || 0) !== beforeLen) {
    dirty = true;
  }

  return dirty;
}

/**
 * Hook transversal automático de post-operación RPC en server.mjs:
 * Registra inmutablemente Rev A → Rev B → Rev C en todos los dominios del ecosistema
 * (Planta, Ingeniería, Ventas, Soporte/JIT y Control Plane/CMS/Workflows).
 */
export function recordAutoRevisionForOperation(db, tenant, session, operation, args, result) {
  if (!result || !result.success) return false;
  ensureRevisionLedgerStore(db, tenant);
  const tenantId = tenant?.tenant_id || 'TNT-ELECTRO-01';
  const actor_email = session?.email || 'system@esdcontrol.io';
  const actor_role = session?.rol || 'ADMIN';

  const save = (entity_type, entity_id, entity_label, change_reason, change_kind, snapshot_json) => {
    if (!entity_id || !snapshot_json) return false;
    appendEntityRevision(db, {
      tenant_id: tenantId,
      entity_type,
      entity_id: String(entity_id),
      entity_label: String(entity_label || entity_id),
      actor_email,
      actor_role,
      change_reason,
      change_kind,
      snapshot_json,
    });
    return true;
  };

  if (operation === 'saveEstructuraItem' && args[0] === 'DB_Activos') {
    const id = result.id || args[1]?.id_activo;
    const live = (tenant?.activos || []).find((a) => a.id_activo === id) || result.data || args[1];
    return save('ASSET', id, live?.descripcion || id, 'Actualización de ficha técnica / ubicación EPA del activo', 'UPDATE', live);
  }
  if (operation === 'saveStationCoordinates') {
    const id = args[0];
    const live = (tenant?.activos || []).find((a) => a.id_activo === id);
    return save('ASSET', id, live?.descripcion || id, `Reubicación en plano CAD 2D/3D (${args[1]}%, ${args[2]}%)`, 'UPDATE', live);
  }
  if (operation === 'savePregunta') {
    const id = result.id || args[0]?.id_pregunta;
    const live = (tenant?.preguntas || []).find((p) => p.id_pregunta === id) || args[0];
    return save('QUALITY_METRIC', id, live?.texto_pregunta || id, 'Actualización de enunciado o límites normativos S20.20', 'UPDATE', live);
  }
  if (operation === 'saveFormulario') {
    const id = result.id || args[0]?.id_formulario;
    const live = (tenant?.formularios || []).find((f) => f.id_formulario === id) || args[0];
    return save('QUALITY_PROTOCOL', id, live?.nombre_formulario || id, 'Actualización de protocolo / checklist de verificación', 'UPDATE', live);
  }
  if (operation === 'resolveTicket' || operation === 'routeCapaTicket') {
    const id = args[0]?.id_ticket || result.ticket?.id_ticket;
    const live = (tenant?.tickets || []).find((t) => t.id_ticket === id) || result.ticket;
    const reason =
      operation === 'resolveTicket'
        ? 'Cierre certificado CAPA con RCA y medición de verificación'
        : `Enrutamiento multidisciplinario CAPA hacia ${args[0]?.disciplina_responsable || 'equipo responsable'}`;
    return save('CAPA_TICKET', id, `${id} · ${live?.id_activo || ''}`, reason, 'WORKFLOW', live);
  }
  if (operation === 'saveSaasCustomerOrder' || operation === 'updateSaasCustomerOrderStatus') {
    const order = result.order || args[0];
    const id = order?.order_id || (typeof args[0] === 'string' ? args[0] : args[0]?.order_id);
    return save('COMMERCIAL_ORDER', id, `${id} · ${order?.razon_social || ''}`, `Actualización comercial (${operation})`, 'STATUS_CHANGE', order);
  }
  if (operation === 'createExecutiveTenantAccount' || operation === 'updateExecutiveTenantAccount') {
    const acc = result.account || args[0];
    const id = acc?.tenant_id;
    return save('TENANT_ACCOUNT', id, acc?.razon_social || id, 'Actualización de cuenta corporativa cliente / plan SaaS', 'UPDATE', acc);
  }
  if (operation === 'createSupportTicket' || operation === 'updateSupportTicket') {
    const tk = result.ticket || args[0];
    const id = tk?.id_ticket_soporte;
    return save('SUPPORT_TICKET', id, `${id} · ${tk?.asunto || ''}`, 'Actualización en Mesa de Soporte (SLA / Estado)', 'STATUS_CHANGE', tk);
  }
  if (operation === 'issueSupportJitGrant' || operation === 'executeSupportJitAction') {
    const grant = result.grant || result.snapshot || args[0];
    const id = grant?.grant_id || args[0]?.grant_id || `JIT-${Date.now().toString(36)}`;
    return save('SUPPORT_JIT_ACTION', id, `Token JIT ${id}`, `Ejecución controlada de acción JIT (${operation})`, 'AUDIT_EVENT', grant);
  }
  if (operation === 'saveSaasCommercialCatalogItem') {
    const item = result.item || args[0];
    const id = item?.item_id || item?.sku;
    return save('CATALOG_ITEM', id, `${item?.sku || id} · ${item?.nombre || ''}`, 'Actualización de catálogo maestro y precios', 'UPDATE', item);
  }
  if (operation === 'saveSaasSupplier') {
    const sup = result.supplier || args[0];
    const id = sup?.supplier_id;
    return save('SUPPLIER', id, sup?.nombre_comercial || id, 'Actualización de proveedor corporativo / SLA', 'UPDATE', sup);
  }
  if (operation === 'saveCmsLandingVersion' || operation === 'publishCmsLandingVersion') {
    const ver = result.version || args[0];
    const id = ver?.version_id || (typeof args[0] === 'string' ? args[0] : args[0]?.version_id);
    return save('CMS_VERSION', id, ver?.version_label || id, operation === 'publishCmsLandingVersion' ? 'Publicación oficial de versión Landing CMS' : 'Edición de versión Landing CMS', 'WORKFLOW', ver);
  }
  if (operation === 'saveDynamicWorkflowModule') {
    const mod = result.module || args[0];
    const id = mod?.workflow_module_id;
    return save('WORKFLOW_RULE', id, mod?.nombre_ejecutivo || id, 'Actualización de reglas / estados de módulo No-Code', 'WORKFLOW', mod);
  }

  return false;
}

