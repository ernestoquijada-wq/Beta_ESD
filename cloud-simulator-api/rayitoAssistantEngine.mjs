import crypto from 'node:crypto';
import { appendEntityRevision } from './revisionLedgerEngine.mjs';
import {
  ensureControlPlaneExecutiveState,
  saveSaasCustomerOrderRecord,
} from './controlPlaneExecutiveEngine.mjs';

const PLAN_QUERY_QUOTAS = {
  STARTER_EPA: 300,
  PRO_MULTI_SITE: 1500,
  ENTERPRISE_AI: 6000,
};

const PLAN_MRR_USD_MAP = {
  STARTER_EPA: 149,
  PRO_MULTI_SITE: 399,
  ENTERPRISE_AI: 899,
};

const AVG_COST_PER_MANAGED_QUERY_USD = 0.0045;
const SEMANTIC_CACHE_TTL_MS = 1000 * 60 * 15; // 15 min
const semanticCacheStore = new Map();

function normalizeRoleUpper(role) {
  const upper = String(role || '').trim().toUpperCase();
  if (upper === 'SAAS_SUPPORT') return 'SAAS_SUPPORT_L1';
  if (upper === 'SAAS_OPS') return 'SAAS_SUPPORT_L2';
  if (upper === 'SAAS_MARKETING') return 'SAAS_MARKETING_GROWTH';
  if (upper === 'SAAS_CS_ANALYST') return 'SAAS_PRODUCT_ANALYST';
  return upper;
}

export function ensureRayitoControlPlaneState(db) {
  if (!db.controlPlane || typeof db.controlPlane !== 'object') {
    db.controlPlane = {};
  }
  if (!db.controlPlane.aiPlanQuotaDefaults || typeof db.controlPlane.aiPlanQuotaDefaults !== 'object') {
    db.controlPlane.aiPlanQuotaDefaults = {
      STARTER_EPA: PLAN_QUERY_QUOTAS.STARTER_EPA,
      PRO_MULTI_SITE: PLAN_QUERY_QUOTAS.PRO_MULTI_SITE,
      ENTERPRISE_AI: PLAN_QUERY_QUOTAS.ENTERPRISE_AI,
      updated_at: new Date().toISOString(),
      updated_by: 'sistema@esdcontrol.io',
      last_reason: 'Cuotas estándar iniciales por plan',
    };
  }
  if (!Array.isArray(db.controlPlane.aiCommercialSignals)) {
    const nowIso = new Date().toISOString();
    const firstTenant = Object.values(db.tenants || {})[0];
    const tId = firstTenant?.tenant_id || 'TNT-PLEXUS-01';
    const tName = firstTenant?.razon_social || 'NovaTech Electrónica Industrial S.A. de C.V.';
    const tPod = firstTenant?.pod_code || 'MX-BAJIO';
    const tPlan = firstTenant?.entitlements?.plan_codigo || 'PRO_MULTI_SITE';
    db.controlPlane.aiCommercialSignals = [
      {
        signal_id: 'SIG-SEED-CAL01',
        tenant_id: tId,
        tenant_name: tName,
        plan_codigo: tPlan,
        pod_code: tPod,
        category: 'CALIBRATION_NEED',
        category_label: 'Necesidad de Calibración',
        urgency: 'ALTA',
        recommended_sku: 'Servicio de Calibración Externa Trazable NIST / ISO 17025',
        structured_summary:
          'Consultas recurrentes sobre calibración externa trazable NIST de megóhmetros e instrumentos de verificación EPA.',
        occurrences: 4,
        status: 'NEW',
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        signal_id: 'SIG-SEED-CON02',
        tenant_id: tId,
        tenant_name: tName,
        plan_codigo: tPlan,
        pod_code: tPod,
        category: 'CONSUMABLE_SPIKE',
        category_label: 'Suministros / Repuestos ESD',
        urgency: 'MEDIA',
        recommended_sku: 'Kit de Suministros y Repuestos EPA (Tapetes / Ionizadores / Muñequeras)',
        structured_summary:
          'Señal recurrente de reemplazo de tapetes disipativos y emisores de ionizador en líneas de ensamble.',
        occurrences: 3,
        status: 'NEW',
        created_at: nowIso,
        updated_at: nowIso,
      },
    ];
  }
  if (!Array.isArray(db.controlPlane.aiQuotaActivationOrders)) {
    const nowIso = new Date().toISOString();
    const firstTenant = Object.values(db.tenants || {})[0];
    const tId = firstTenant?.tenant_id || 'TNT-PLEXUS-01';
    const tName = firstTenant?.razon_social || 'NovaTech Electrónica Industrial S.A. de C.V.';
    const tPod = firstTenant?.pod_code || 'MX-BAJIO';
    const tPlan = firstTenant?.entitlements?.plan_codigo || 'PRO_MULTI_SITE';
    db.controlPlane.aiQuotaActivationOrders = [
      {
        order_id: 'ACT-SEED-101',
        tenant_id: tId,
        tenant_name: tName,
        pod_code: tPod,
        current_plan_codigo: tPlan,
        source_signal_id: 'SIG-SEED-CAL01',
        source_quote_order_id: 'ORD-2026-101',
        requested_action: 'TOPUP_2500',
        requested_action_label: 'Paquete Estándar +2,500 Consultas Inteligentes',
        target_plan_codigo: null,
        custom_quota_value: null,
        delta_queries: 2500,
        status: 'PENDING_SUPPORT',
        requires_master_approval: false,
        commercial_notes: 'Ampliación aprobada por cliente previo a auditoría ANSI/ESD S20.20.',
        requested_by_email: 'sofia.ramirez@esdcloud.io',
        requested_by_role: 'SAAS_SALES_B2B',
        resolved_by_email: null,
        resolved_at: null,
        resolution_notes: null,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        order_id: 'ACT-SEED-100',
        tenant_id: tId,
        tenant_name: tName,
        pod_code: tPod,
        current_plan_codigo: tPlan,
        source_signal_id: 'SIG-SEED-CON02',
        source_quote_order_id: 'ORD-2026-102',
        requested_action: 'TOPUP_500',
        requested_action_label: 'Paquete Estándar +500 Consultas Inteligentes',
        target_plan_codigo: null,
        custom_quota_value: null,
        delta_queries: 500,
        status: 'APPLIED',
        requires_master_approval: false,
        commercial_notes: 'Activación inicial de soporte normativo para arranque de Línea SMT-01.',
        requested_by_email: 'sofia.ramirez@esdcloud.io',
        requested_by_role: 'SAAS_SALES_B2B',
        resolved_by_email: 'valeria.soto@esdcloud.io',
        resolved_at: nowIso,
        resolution_notes: 'Activación aplicada en 1 clic desde Mesa de Soporte.',
        created_at: nowIso,
        updated_at: nowIso,
      },
    ];
  }
  if (!Array.isArray(db.controlPlane.aiActivationNotifications)) {
    db.controlPlane.aiActivationNotifications = [];
  }
  return db.controlPlane;
}

export function recordRayitoCacheHit(tenant, nowDate = new Date()) {
  if (!tenant) return;
  const monthKey = nowDate.toISOString().slice(0, 7);
  if (!tenant.aiMonthlyCacheHits || typeof tenant.aiMonthlyCacheHits !== 'object') {
    tenant.aiMonthlyCacheHits = {};
  }
  tenant.aiMonthlyCacheHits[monthKey] = Number(tenant.aiMonthlyCacheHits[monthKey] || 0) + 1;
}

function norm(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function scrubStrictZeroPiiText(raw) {
  return String(raw || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[CORREO]')
    .replace(/https?:\/\/\S+/gi, '[URL]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP]')
    .replace(/\b(?:\+?\d[\d\s\-()]{7,}\d)\b/g, '[TEL]')
    .replace(/\b(?:ESD|TKT|SOP|PLT|ORG|EMP|AUD|IMP)-[A-Z0-9-]+\b/gi, '[ID]')
    .trim()
    .slice(0, 110);
}

export function toMondayWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay();
  const diff = (day + 6) % 7;
  d.setUTCDate(d.getUTCDate() - diff);
  return d.toISOString().slice(0, 10);
}

/**
 * Calcula la cuota mensual real de "Consultas Inteligentes" por empresa,
 * respetando cuotas estándar por plan (300 / 1,500 / 6,000), cuota personalizada
 * del Administrador Maestro, paquetes Top-Up y bypass ilimitado BYOM.
 */
export function resolveRayitoQuotaSnapshot(
  tenant,
  { increment = false, nowDate = new Date(), db = null } = {}
) {
  const monthKey = nowDate.toISOString().slice(0, 7);
  if (!tenant.aiMonthlyUsage || typeof tenant.aiMonthlyUsage !== 'object') {
    tenant.aiMonthlyUsage = {};
  }
  const currentUsed = Number(tenant.aiMonthlyUsage[monthKey] || 0);
  const ent = tenant?.entitlements || {};
  const planCode = String(ent.plan_codigo || 'PRO_MULTI_SITE').toUpperCase();
  const globalDefaults = db?.controlPlane?.aiPlanQuotaDefaults || PLAN_QUERY_QUOTAS;
  const planDefaultQuota = Number(globalDefaults[planCode]) || PLAN_QUERY_QUOTAS[planCode] || 1500;
  const customQuota = Number(ent.ai_custom_query_quota);
  const baseQuota =
    Number.isFinite(customQuota) && customQuota > 0
      ? customQuota
      : planDefaultQuota;
  const topupBalance = Math.max(0, Number(ent.ai_topup_queries_balance || 0));
  const totalQuota = baseQuota + topupBalance;

  const isByom = Boolean(tenant?.aiGovernancePolicy?.byom_enabled);
  let nextUsed = currentUsed;
  let billingMode = 'MANAGED_INCLUDED';

  if (isByom) {
    billingMode = 'BYOM_UNLIMITED';
    if (increment) {
      nextUsed = currentUsed + 1;
      tenant.aiMonthlyUsage[monthKey] = nextUsed;
    }
    return {
      used_queries: nextUsed,
      max_queries: totalQuota,
      topup_remaining: topupBalance,
      pct: 0,
      billing_mode: billingMode,
      alert_level: 'OK',
      force_local_fallback: false,
    };
  }

  const reachedLimit = currentUsed >= totalQuota;
  if (reachedLimit) {
    return {
      used_queries: currentUsed,
      max_queries: totalQuota,
      topup_remaining: 0,
      pct: 100,
      billing_mode: 'LOCAL_FALLBACK',
      alert_level: 'LIMIT_100',
      force_local_fallback: true,
    };
  }

  if (increment) {
    nextUsed = currentUsed + 1;
    tenant.aiMonthlyUsage[monthKey] = nextUsed;
    if (nextUsed > baseQuota && topupBalance > 0) {
      billingMode = 'TOPUP_PACK';
    }
  } else if (currentUsed >= baseQuota && topupBalance > 0) {
    billingMode = 'TOPUP_PACK';
  }

  const pct = Math.min(100, Math.round((nextUsed / Math.max(1, totalQuota)) * 100));
  const alertLevel = pct >= 100 ? 'LIMIT_100' : pct >= 80 ? 'WARNING_80' : 'OK';
  const remainingTopup = Math.max(0, totalQuota - Math.max(baseQuota, nextUsed));

  return {
    used_queries: nextUsed,
    max_queries: totalQuota,
    topup_remaining: remainingTopup,
    pct,
    billing_mode: billingMode,
    alert_level: alertLevel,
    force_local_fallback: false,
  };
}

export function selectComplexityRoutingTier(query, ctx) {
  const nq = norm(query);
  const isComplex =
    (ctx?.matchedAssets?.length || 0) > 1 ||
    /(causa raiz|rca|deriva|tendencia|log10|predictiv|multi|compar|auditoria completa|plan de accion|diagnostico profundo)/i.test(
      nq
    ) ||
    nq.length > 160;
  return isComplex ? 'REASONING_TIER' : 'FAST_TIER';
}

export function isLiveTelemetryQuery(query, ctx) {
  const nq = norm(query);
  if ((ctx?.matchedAssets?.length || 0) > 0) return true;
  return /(estado actual|kpi|cuantos|cuantas|abiertos|vencid|hoy|turno|deriva|alerta|ticket|tkt-|esd-\d|falla en|esta estacion|este activo)/i.test(
    nq
  );
}

export function buildTenantSopCacheFingerprint(tenant) {
  const docs = Array.isArray(tenant?.sopDocuments) ? tenant.sopDocuments : [];
  const chunksCount = Array.isArray(tenant?.sopChunks) ? tenant.sopChunks.length : 0;
  const sig = docs
    .map((d) => `${d.id_sop_doc || ''}:${d.estado_documento || ''}:${d.version_doc || ''}:${d.vigente_hasta || ''}`)
    .sort()
    .join(';');
  return `${chunksCount}|${sig}`;
}

export function lookupRayitoSemanticCache(
  tenantId,
  activeModule,
  query,
  strictSopOnly,
  cacheVariant = ''
) {
  const key = `${tenantId}|${activeModule || 'WORKSPACE'}|${strictSopOnly ? 'S1' : 'ALL'}|${cacheVariant}|${norm(query).replace(/\s+/g, ' ')}`;
  const hit = semanticCacheStore.get(key);
  if (!hit) return null;
  if (Date.now() - hit.storedAt > SEMANTIC_CACHE_TTL_MS) {
    semanticCacheStore.delete(key);
    return null;
  }
  return { ...hit.response, cache_hit: true, routing_tier: 'SEMANTIC_CACHE' };
}

export function storeRayitoSemanticCache(
  tenantId,
  activeModule,
  query,
  strictSopOnly,
  response,
  cacheVariant = ''
) {
  const key = `${tenantId}|${activeModule || 'WORKSPACE'}|${strictSopOnly ? 'S1' : 'ALL'}|${cacheVariant}|${norm(query).replace(/\s+/g, ' ')}`;
  semanticCacheStore.set(key, { storedAt: Date.now(), response });
  if (semanticCacheStore.size > 250) {
    const firstKey = semanticCacheStore.keys().next().value;
    if (firstKey) semanticCacheStore.delete(firstKey);
  }
}

/**
 * Genera botones de redirección inteligente (`suggested_actions[]`) cuando el usuario
 * pregunta por funcionalidades de otro módulo o por un activo/ticket específico.
 */
export function detectRayitoNavigationActions(query, activeModule, ctx) {
  const nq = norm(query);
  const current = String(activeModule || 'dashboard').toLowerCase();
  const actions = [];
  const pushUnique = (action) => {
    if (!actions.some((a) => a.id === action.id)) actions.push(action);
  };

  if (/(calendario|programar|programacion|frecuencia|corte|vencimiento|turno|gantt|plan de auditoria)/i.test(nq) && current !== 'calidad') {
    pushUnique({
      id: 'nav-calidad-calendario',
      label: 'Ir a Protocolos → 3. Calendario y Programación',
      target_module: 'calidad',
      target_subtab: 'calendario',
      action_kind: 'NAVIGATE',
    });
  }

  if (/(importar|excel|csv|masiv|etiqueta|qr|code 128|inventario|nuevo activo|rtls|rastreo)/i.test(nq) && current !== 'estructura') {
    pushUnique({
      id: 'nav-inventario',
      label: 'Ir a Inventario de Activos',
      target_module: 'estructura',
      action_kind: 'NAVIGATE',
    });
  }

  if (/(capa|ticket|accion correctiva|causa raiz|cierre|bloqu)/i.test(nq) && current !== 'capa') {
    pushUnique({
      id: 'nav-capa',
      label: 'Ir a Acciones Correctivas (CAPA)',
      target_module: 'capa',
      action_kind: 'NAVIGATE',
    });
  }

  if (/(tablero|reporte|expediente|entrega programada|exportar|grafica|bi)/i.test(nq) && current !== 'datahub') {
    pushUnique({
      id: 'nav-reportes',
      label: 'Ir a Reportes e Inteligencia',
      target_module: 'datahub',
      action_kind: 'NAVIGATE',
    });
  }

  if (/(sop|procedimiento|manual|instructivo|subir documento)/i.test(nq) && current !== 'sops') {
    pushUnique({
      id: 'nav-sops',
      label: 'Ir a Procedimientos (SOP)',
      target_module: 'sops',
      action_kind: 'NAVIGATE',
    });
  }

  if (/(nivel|jerarquia|estructura|folio|sso|webhook|permiso|usuario|rotacion|byom)/i.test(nq) && current !== 'admin') {
    pushUnique({
      id: 'nav-admin',
      label: 'Ir a Configuración Organizacional',
      target_module: 'admin',
      action_kind: 'NAVIGATE',
    });
  }

  if (/(plan|cuota|recarga|suscripcion|factura|paquete|consulta)/i.test(nq) && current !== 'billing') {
    pushUnique({
      id: 'nav-billing',
      label: 'Ver Suscripción y Cuotas IA',
      target_module: 'billing',
      action_kind: 'NAVIGATE',
    });
  }

  const firstAsset = ctx?.matchedAssets?.[0];
  if (firstAsset?.id_activo) {
    pushUnique({
      id: `open-asset-${firstAsset.id_activo}`,
      label: `Ver Hoja de Vida de ${firstAsset.id_activo}`,
      target_module: 'estructura',
      target_entity_id: firstAsset.id_activo,
      action_kind: 'OPEN_ASSET',
    });
    if (current !== 'kiosco') {
      pushUnique({
        id: `audit-asset-${firstAsset.id_activo}`,
        label: `Verificar ${firstAsset.id_activo} en Kiosco`,
        target_module: 'kiosco',
        target_entity_id: firstAsset.id_activo,
        action_kind: 'START_AUDIT',
      });
    }
  }

  return actions.slice(0, 3);
}

/**
 * Emite señales comerciales 100% estructuradas (Zero-Prompt-Leak) hacia
 * `db.controlPlane.aiCommercialSignals` sin guardar jamás el texto del chat ni SOPs.
 */
export function classifyAndEmitCommercialSignal(db, tenant, session, query, ctx, quotaSnap) {
  if (!db?.controlPlane || !tenant?.tenant_id) return null;
  if (!Array.isArray(db.controlPlane.aiCommercialSignals)) {
    db.controlPlane.aiCommercialSignals = [];
  }

  const nq = norm(query);
  let candidate = null;

  if (quotaSnap && (quotaSnap.alert_level === 'WARNING_80' || quotaSnap.alert_level === 'LIMIT_100')) {
    candidate = {
      category: 'QUOTA_EXPANSION',
      category_label:
        quotaSnap.alert_level === 'LIMIT_100'
          ? 'Cuota IA Agotada (100%)'
          : `Cuota IA en Alerta (${quotaSnap.pct}%)`,
      urgency: 'ALTA',
      recommended_sku: 'Paquete +2,500 Consultas Inteligentes o Upgrade Enterprise AI',
      structured_summary: `Consumo mensual en ${quotaSnap.used_queries}/${quotaSnap.max_queries} consultas (${quotaSnap.pct}%).`,
    };
  } else if (/(calibr|nist|iso 17025|megaohmetro|medidor vencid|certificado de calibracion)/i.test(nq)) {
    candidate = {
      category: 'CALIBRATION_NEED',
      category_label: 'Necesidad de Calibración',
      urgency: 'ALTA',
      recommended_sku: 'Servicio de Calibración Externa Trazable NIST / ISO 17025',
      structured_summary: 'Interés operativo detectado en calibración externa de instrumentos de medición ESD.',
    };
  } else if (/(tapete|ionizador|pulsera|munequera|talonera|bata|suministr|repuesto|reemplaz|cotiz)/i.test(nq)) {
    candidate = {
      category: 'CONSUMABLE_SPIKE',
      category_label: 'Suministros / Repuestos ESD',
      urgency: 'MEDIA',
      recommended_sku: 'Kit de Suministros y Repuestos EPA (Tapetes / Ionizadores / Muñequeras)',
      structured_summary: 'Señal recurrente sobre reemplazo o abastecimiento de consumibles ESD en piso.',
    };
  } else if (/(rtls|rfid|ble|byom|llave propia|multi.?planta|power bi|erp|webhook)/i.test(nq)) {
    candidate = {
      category: 'MODULE_UPSELL',
      category_label: 'Interés en Módulo Adicional',
      urgency: 'MEDIA',
      recommended_sku: 'Ampliación de Plan Pro/Enterprise o Add-on Rastreo RTLS / BYOM',
      structured_summary: 'Consulta sobre capacidades avanzadas o módulos complementarios de la plataforma.',
    };
  } else if (!ctx?.hasTier1Sop && /(auditoria externa|certificacion|iatf|iso 9001|preparar auditoria)/i.test(nq)) {
    candidate = {
      category: 'CONSULTING_AUDIT_GAP',
      category_label: 'Brecha de Preparación de Auditoría',
      urgency: 'MEDIA',
      recommended_sku: 'Acompañamiento de Preparación ANSI/ESD S20.20 y Biblioteca SOP',
      structured_summary: 'Consultas de preparación de auditoría externa sin procedimientos internos aprobados.',
    };
  }

  if (!candidate) return null;

  const today = new Date().toISOString().slice(0, 10);
  const existing = db.controlPlane.aiCommercialSignals.find(
    (s) =>
      s.tenant_id === tenant.tenant_id &&
      s.category === candidate.category &&
      String(s.updated_at || '').slice(0, 10) === today &&
      s.status !== 'DISMISSED'
  );

  const nowIso = new Date().toISOString();
  if (existing) {
    existing.occurrences = Number(existing.occurrences || 1) + 1;
    existing.updated_at = nowIso;
    if (existing.occurrences >= 3) existing.urgency = 'ALTA';
    return { signal_id: existing.signal_id, category: existing.category, urgency: existing.urgency };
  }

  const record = {
    signal_id: `SIG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    tenant_id: tenant.tenant_id,
    tenant_name: tenant.razon_social || tenant.tenant_id,
    plan_codigo: tenant?.entitlements?.plan_codigo || 'PRO_MULTI_SITE',
    pod_code: tenant.pod_code || 'MX-OCC',
    category: candidate.category,
    category_label: candidate.category_label,
    urgency: candidate.urgency,
    recommended_sku: candidate.recommended_sku,
    structured_summary: candidate.structured_summary,
    occurrences: 1,
    status: 'NEW',
    created_at: nowIso,
    updated_at: nowIso,
  };
  db.controlPlane.aiCommercialSignals.unshift(record);
  if (db.controlPlane.aiCommercialSignals.length > 300) {
    db.controlPlane.aiCommercialSignals = db.controlPlane.aiCommercialSignals.slice(0, 300);
  }
  return { signal_id: record.signal_id, category: record.category, urgency: record.urgency };
}

/* ============================================================================
 * ENTREGA 2 (BLOQUE C): RADAR COMERCIAL IA -> SOPORTE -> FINOPS ADMIN MAESTRO
 * ============================================================================ */

function buildQuotaActionLabel(action, targetPlan, customQuota) {
  if (action === 'TOPUP_500') return 'Paquete Top-Up +500 Consultas Inteligentes';
  if (action === 'TOPUP_2500') return 'Paquete Top-Up +2,500 Consultas Inteligentes';
  if (action === 'UPGRADE_PLAN') return `Upgrade de Plan a ${targetPlan || 'ENTERPRISE_AI'}`;
  return `Cuota Personalizada (${Number(customQuota || 0).toLocaleString('es-MX')} consultas/mes · Excepción Maestro)`;
}

function pushActivationNotification(db, entry) {
  ensureRayitoControlPlaneState(db);
  const record = {
    id: `NTF-IA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    audience: entry.audience,
    tenant_id: entry.tenant_id,
    tenant_name: entry.tenant_name || entry.tenant_id,
    order_id: entry.order_id || null,
    message: entry.message,
    created_at: new Date().toISOString(),
  };
  db.controlPlane.aiActivationNotifications.unshift(record);
  if (db.controlPlane.aiActivationNotifications.length > 150) {
    db.controlPlane.aiActivationNotifications = db.controlPlane.aiActivationNotifications.slice(0, 150);
  }
  return record;
}

function pushTenantAuditAndNotice(tenant, actorEmail, actionCode, detail) {
  if (!tenant) return;
  const nowIso = new Date().toISOString();
  tenant.auditTrail = Array.isArray(tenant.auditTrail) ? tenant.auditTrail : [];
  tenant.auditTrail.unshift({
    id: `AUD-IA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    fecha: nowIso,
    usuario: actorEmail || 'soporte@esdcontrol.io',
    accion: actionCode,
    detalle: detail,
    modulo: 'AI_FINOPS_QUOTAS',
  });
  tenant.systemNotifications = Array.isArray(tenant.systemNotifications) ? tenant.systemNotifications : [];
  tenant.systemNotifications.unshift({
    id: `SYS-IA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    titulo: 'Actualización de Consultas Inteligentes (Rayito ⚡)',
    mensaje: detail,
    fecha: nowIso,
    leida: false,
  });
}

function resolveCatalogItemForSignalCategory(db, category) {
  ensureControlPlaneExecutiveState(db);
  const catalog = Array.isArray(db.controlPlane.saasCommercialCatalog)
    ? db.controlPlane.saasCommercialCatalog
    : [];
  const preferredTypeMap = {
    CALIBRATION_NEED: 'SERVICIO_CALIBRACION',
    CONSUMABLE_SPIKE: 'CONSUMIBLE_ESD',
    MODULE_UPSELL: 'HARDWARE_RTLS',
    CONSULTING_AUDIT_GAP: 'CONSULTORIA',
    QUOTA_EXPANSION: 'CONSULTORIA',
  };
  const preferredType = preferredTypeMap[category] || 'CONSUMIBLE_ESD';
  return (
    catalog.find((c) => c.tipo_item === preferredType) ||
    catalog[0] ||
    null
  );
}

export function getCommercialAiRadarWorkspace(db) {
  const cp = ensureRayitoControlPlaneState(db);
  const signals = cp.aiCommercialSignals || [];
  const orders = cp.aiQuotaActivationOrders || [];
  const salesNotifications = (cp.aiActivationNotifications || []).filter(
    (n) => n.audience === 'SALES'
  );
  const tenantsCatalog = Object.values(db.tenants || {}).map((t) => ({
    tenant_id: t.tenant_id,
    tenant_name: t.razon_social || t.tenant_id,
    plan_codigo: t?.entitlements?.plan_codigo || 'PRO_MULTI_SITE',
    pod_code: t.pod_code || 'MX-BAJIO',
  }));

  return {
    success: true,
    signals,
    activation_orders: orders,
    sales_notifications: salesNotifications.slice(0, 30),
    tenants_catalog: tenantsCatalog,
    summary: {
      total_signals: signals.length,
      high_urgency: signals.filter((s) => s.urgency === 'ALTA' && s.status !== 'DISMISSED').length,
      calibration_count: signals.filter((s) => s.category === 'CALIBRATION_NEED').length,
      consumable_count: signals.filter((s) => s.category === 'CONSUMABLE_SPIKE').length,
      quota_count: signals.filter((s) => s.category === 'QUOTA_EXPANSION').length,
      module_count: signals.filter((s) => s.category === 'MODULE_UPSELL').length,
      consulting_count: signals.filter((s) => s.category === 'CONSULTING_AUDIT_GAP').length,
      orders_pending: orders.filter((o) => o.status === 'PENDING_SUPPORT' || o.status === 'ESCALATED_MASTER').length,
      orders_applied: orders.filter((o) => o.status === 'APPLIED').length,
    },
  };
}

export function createQuoteFromAiSignal(db, session, payload = {}) {
  const cp = ensureRayitoControlPlaneState(db);
  const signalId = String(payload.signal_id || '').trim();
  const signal = (cp.aiCommercialSignals || []).find((s) => s.signal_id === signalId);
  if (!signal) {
    return { success: false, error: `Señal comercial '${signalId}' no encontrada.` };
  }

  const catalogItem =
    (payload.item_id
      ? (db.controlPlane.saasCommercialCatalog || []).find((c) => c.item_id === payload.item_id)
      : null) || resolveCatalogItemForSignalCategory(db, signal.category);

  if (!catalogItem) {
    return { success: false, error: 'No existe un artículo en catálogo comercial para vincular la cotización.' };
  }

  const orderRes = saveSaasCustomerOrderRecord(db, session, {
    tenant_id: signal.tenant_id,
    razon_social: signal.tenant_name,
    pod_code: signal.pod_code || 'MX-BAJIO',
    source_lead_id: signal.signal_id,
    item_id: catalogItem.item_id,
    cantidad: Math.max(1, Number(payload.cantidad || 1)),
    moneda: payload.moneda || 'USD',
    estado_pedido: 'COTIZACION',
    notas_comerciales:
      String(payload.notas_comerciales || '').trim() ||
      `Cotización generada desde Radar de Oportunidades IA (${signal.category_label}): ${signal.recommended_sku}`,
  });

  if (!orderRes.success) return orderRes;

  signal.status = 'QUOTED';
  signal.linked_quote_order_id = orderRes.order.order_id;
  signal.updated_at = new Date().toISOString();

  return {
    success: true,
    signal,
    order: orderRes.order,
  };
}

export function createAiQuotaActivationOrder(db, session, payload = {}) {
  const cp = ensureRayitoControlPlaneState(db);
  const tenantId = String(payload.tenant_id || '').trim();
  const tenant = db.tenants?.[tenantId];
  if (!tenant) {
    return { success: false, error: `Empresa cliente '${tenantId}' no encontrada.` };
  }

  const requestedAction = String(payload.requested_action || 'TOPUP_500').toUpperCase();
  const validActions = new Set(['TOPUP_500', 'TOPUP_2500', 'UPGRADE_PLAN', 'CUSTOM_QUOTA_OVERRIDE']);
  if (!validActions.has(requestedAction)) {
    return { success: false, error: `Tipo de activación inválido: '${requestedAction}'.` };
  }

  const isCatalogException = requestedAction === 'CUSTOM_QUOTA_OVERRIDE';
  const customQuotaVal = isCatalogException ? Math.round(Number(payload.custom_quota_value || 0)) : null;
  if (isCatalogException && (!Number.isFinite(customQuotaVal) || customQuotaVal < 50 || customQuotaVal > 500000)) {
    return { success: false, error: 'La cuota personalizada debe ser un número entre 50 y 500,000 consultas/mes.' };
  }

  const targetPlan =
    requestedAction === 'UPGRADE_PLAN'
      ? String(payload.target_plan_codigo || 'ENTERPRISE_AI').toUpperCase()
      : null;
  const topupDelta =
    requestedAction === 'TOPUP_500' ? 500 : requestedAction === 'TOPUP_2500' ? 2500 : 0;

  const nowIso = new Date().toISOString();
  const orderId = `ACT-IA-${String(cp.aiQuotaActivationOrders.length + 1).padStart(4, '0')}`;
  const order = {
    order_id: orderId,
    tenant_id: tenant.tenant_id,
    tenant_name: tenant.razon_social || tenant.tenant_id,
    pod_code: tenant.pod_code || 'MX-BAJIO',
    source_signal_id: payload.source_signal_id || null,
    source_quote_order_id: payload.source_quote_order_id || null,
    requested_action: requestedAction,
    action_label: buildQuotaActionLabel(requestedAction, targetPlan, customQuotaVal),
    topup_queries_delta: topupDelta || undefined,
    target_plan_codigo: targetPlan,
    custom_quota_value: customQuotaVal,
    is_catalog_exception: isCatalogException,
    commercial_notes:
      String(payload.commercial_notes || '').trim() ||
      'Solicitud comercial aprobada con el cliente para activación operativa.',
    requested_by_email: session?.email || 'ventas@esdcontrol.io',
    requested_by_name: session?.nombre || session?.email || 'Ejecutivo Comercial',
    status: isCatalogException ? 'ESCALATED_MASTER' : 'PENDING_SUPPORT',
    resolved_by_email: null,
    resolution_notes: null,
    created_at: nowIso,
    updated_at: nowIso,
    applied_at: null,
  };

  cp.aiQuotaActivationOrders.unshift(order);

  if (order.source_signal_id) {
    const linkedSignal = (cp.aiCommercialSignals || []).find(
      (s) => s.signal_id === order.source_signal_id
    );
    if (linkedSignal) {
      linkedSignal.status = 'SENT_TO_SUPPORT';
      linkedSignal.linked_activation_order_id = orderId;
      linkedSignal.updated_at = nowIso;
    }
  }

  pushActivationNotification(db, {
    audience: isCatalogException ? 'MASTER' : 'SUPPORT',
    tenant_id: tenant.tenant_id,
    tenant_name: order.tenant_name,
    order_id: orderId,
    message: isCatalogException
      ? `Orden ${orderId} (${order.tenant_name}) marcada como excepción de cuota personalizada (${customQuotaVal}/mes) y escalada automáticamente a Administrador Maestro.`
      : `Nueva orden ${orderId} de Ventas para ${order.tenant_name}: ${order.action_label}. Lista para aplicar en 1 clic en Mesa de Soporte.`,
  });

  return { success: true, order };
}

export function getSupportAiActivationQueue(db, session) {
  const cp = ensureRayitoControlPlaneState(db);
  const role = normalizeRoleUpper(session?.rol);
  const orders = cp.aiQuotaActivationOrders || [];
  return {
    success: true,
    orders,
    can_approve_master_exceptions: role === 'SAAS_OWNER',
    summary: {
      pending_support: orders.filter((o) => o.status === 'PENDING_SUPPORT').length,
      escalated_master: orders.filter((o) => o.status === 'ESCALATED_MASTER').length,
      applied: orders.filter((o) => o.status === 'APPLIED').length,
      rejected: orders.filter((o) => o.status === 'REJECTED').length,
    },
  };
}

export function resolveAiQuotaActivationOrder(db, session, payload = {}) {
  const cp = ensureRayitoControlPlaneState(db);
  const orderId = String(payload.order_id || '').trim();
  const order = (cp.aiQuotaActivationOrders || []).find((o) => o.order_id === orderId);
  if (!order) {
    return { success: false, error: `Orden de activación '${orderId}' no encontrada.` };
  }
  if (order.status === 'APPLIED' || order.status === 'REJECTED') {
    return { success: false, error: `La orden ${orderId} ya fue resuelta (${order.status}).` };
  }

  const tenant = db.tenants?.[order.tenant_id];
  if (!tenant) {
    return { success: false, error: `Empresa cliente '${order.tenant_id}' no encontrada.` };
  }

  const decision = String(payload.decision || 'APPROVE_APPLY').toUpperCase();
  const role = normalizeRoleUpper(session?.rol);
  const isOwner = role === 'SAAS_OWNER';
  const notes = String(payload.resolution_notes || '').trim();
  const nowIso = new Date().toISOString();

  if (decision === 'ESCALATE_TO_MASTER') {
    order.status = 'ESCALATED_MASTER';
    order.is_catalog_exception = true;
    order.resolution_notes = notes || 'Escalada desde Mesa de Soporte para autorización de Administrador Maestro.';
    order.updated_at = nowIso;
    pushActivationNotification(db, {
      audience: 'MASTER',
      tenant_id: tenant.tenant_id,
      tenant_name: order.tenant_name,
      order_id: order.order_id,
      message: `Mesa de Soporte escaló la orden ${order.order_id} (${order.tenant_name}) al Administrador Maestro: ${order.resolution_notes}`,
    });
    return { success: true, order, escalated: true };
  }

  if (decision === 'REJECT') {
    order.status = 'REJECTED';
    order.resolved_by_email = session?.email || 'soporte@esdcontrol.io';
    order.resolution_notes = notes || 'Orden rechazada en validación operativa.';
    order.updated_at = nowIso;
    pushActivationNotification(db, {
      audience: 'SALES',
      tenant_id: tenant.tenant_id,
      tenant_name: order.tenant_name,
      order_id: order.order_id,
      message: `La orden ${order.order_id} (${order.tenant_name}) fue rechazada por ${order.resolved_by_email}: ${order.resolution_notes}`,
    });
    return { success: true, order };
  }

  // Fail-closed: excepciones fuera de catálogo o órdenes escaladas solo las aplica SAAS_OWNER
  if ((order.is_catalog_exception || order.status === 'ESCALATED_MASTER') && !isOwner) {
    order.status = 'ESCALATED_MASTER';
    order.updated_at = nowIso;
    return {
      success: false,
      escalated_to_master: true,
      error:
        'MASTER_APPROVAL_REQUIRED: Esta orden corresponde a una excepción fuera de catálogo y requiere autorización del Administrador Maestro (SAAS_OWNER).',
    };
  }

  tenant.entitlements = tenant.entitlements || {};
  const beforeEnt = {
    plan_codigo: tenant.entitlements.plan_codigo || 'PRO_MULTI_SITE',
    ai_topup_queries_balance: Number(tenant.entitlements.ai_topup_queries_balance || 0),
    ai_custom_query_quota: tenant.entitlements.ai_custom_query_quota ?? null,
    ai_custom_quota_reason: tenant.entitlements.ai_custom_quota_reason || null,
  };

  if (order.requested_action === 'TOPUP_500' || order.requested_action === 'TOPUP_2500') {
    const delta = order.requested_action === 'TOPUP_2500' ? 2500 : 500;
    tenant.entitlements.ai_topup_queries_balance =
      Number(tenant.entitlements.ai_topup_queries_balance || 0) + delta;
  } else if (order.requested_action === 'UPGRADE_PLAN') {
    tenant.entitlements.plan_codigo = order.target_plan_codigo || 'ENTERPRISE_AI';
  } else if (order.requested_action === 'CUSTOM_QUOTA_OVERRIDE') {
    tenant.entitlements.ai_custom_query_quota = Number(order.custom_quota_value);
    tenant.entitlements.ai_custom_quota_reason =
      notes || order.commercial_notes || `Orden ${order.order_id} autorizada por Administrador Maestro`;
  }

  const afterEnt = {
    plan_codigo: tenant.entitlements.plan_codigo || 'PRO_MULTI_SITE',
    ai_topup_queries_balance: Number(tenant.entitlements.ai_topup_queries_balance || 0),
    ai_custom_query_quota: tenant.entitlements.ai_custom_query_quota ?? null,
    ai_custom_quota_reason: tenant.entitlements.ai_custom_quota_reason || null,
  };

  order.status = 'APPLIED';
  order.resolved_by_email = session?.email || 'soporte@esdcontrol.io';
  order.resolution_notes = notes || 'Activación aplicada y sincronizada al instante con Rayito ⚡.';
  order.updated_at = nowIso;
  order.applied_at = nowIso;

  if (order.source_signal_id) {
    const linkedSignal = (cp.aiCommercialSignals || []).find(
      (s) => s.signal_id === order.source_signal_id
    );
    if (linkedSignal) {
      linkedSignal.status = 'ACTIVATED';
      linkedSignal.updated_at = nowIso;
    }
  }

  const quotaSnapshot = resolveRayitoQuotaSnapshot(tenant, { increment: false, db });

  appendEntityRevision(db, {
    tenant_id: tenant.tenant_id,
    entity_type: 'TENANT_ACCOUNT',
    entity_id: tenant.tenant_id,
    entity_label: `${order.tenant_name} · Cuota IA`,
    actor_email: order.resolved_by_email,
    actor_role: role || 'SAAS_SUPPORT_L2',
    change_kind: 'UPDATE',
    change_reason: `Activación ${order.order_id}: ${order.action_label} (${order.resolution_notes})`,
    before_snapshot: beforeEnt,
    after_snapshot: afterEnt,
  });

  const salesMsg = `Activación completada (${order.order_id}) para ${order.tenant_name}: ${order.action_label}. Nueva capacidad mensual: ${quotaSnapshot.max_queries.toLocaleString('es-MX')} consultas.`;
  pushActivationNotification(db, {
    audience: 'SALES',
    tenant_id: tenant.tenant_id,
    tenant_name: order.tenant_name,
    order_id: order.order_id,
    message: salesMsg,
  });
  pushActivationNotification(db, {
    audience: 'TENANT',
    tenant_id: tenant.tenant_id,
    tenant_name: order.tenant_name,
    order_id: order.order_id,
    message: `Se activó "${order.action_label}" en tu cuenta. Tu nueva capacidad mensual de Rayito ⚡ es de ${quotaSnapshot.max_queries.toLocaleString('es-MX')} consultas.`,
  });
  pushTenantAuditAndNotice(tenant, order.resolved_by_email, 'AI_QUOTA_ACTIVATED', salesMsg);

  return {
    success: true,
    order,
    quota_snapshot: quotaSnapshot,
  };
}

export function getAiFinOpsMonitorWorkspace(db, session, nowDate = new Date()) {
  const cp = ensureRayitoControlPlaneState(db);
  const role = normalizeRoleUpper(session?.rol);
  const canManageQuotas = role === 'SAAS_OWNER';
  const canViewCostMargins = role === 'SAAS_OWNER' || role === 'SAAS_CORPORATE_DIRECTOR';
  const monthKey = nowDate.toISOString().slice(0, 7);

  let totalQueries = 0;
  let totalCacheHits = 0;
  let byomCount = 0;
  let alert80Count = 0;
  let limit100Count = 0;
  let totalCostUsd = 0;
  let totalSavingsUsd = 0;

  const tenantRows = Object.values(db.tenants || {}).map((t) => {
    const snap = resolveRayitoQuotaSnapshot(t, { increment: false, nowDate, db });
    const ent = t.entitlements || {};
    const planCode = String(ent.plan_codigo || 'PRO_MULTI_SITE').toUpperCase();
    const customQuota = Number(ent.ai_custom_query_quota);
    const hasCustom = Number.isFinite(customQuota) && customQuota > 0;
    const planDefault = Number(cp.aiPlanQuotaDefaults?.[planCode]) || PLAN_QUERY_QUOTAS[planCode] || 1500;
    const baseQuota = hasCustom ? customQuota : planDefault;
    const topupBalance = Math.max(0, Number(ent.ai_topup_queries_balance || 0));
    const cacheHits = Number(t.aiMonthlyCacheHits?.[monthKey] || 0);
    const isByom = Boolean(t.aiGovernancePolicy?.byom_enabled);
    const estCostUsd = isByom ? 0 : Number((snap.used_queries * AVG_COST_PER_MANAGED_QUERY_USD).toFixed(2));
    const estSavingsUsd = Number((cacheHits * AVG_COST_PER_MANAGED_QUERY_USD).toFixed(2));
    const planMrrUsd = PLAN_MRR_USD_MAP[planCode] || 399;
    const aiMarginPct = Number(Math.max(0, ((planMrrUsd - estCostUsd) / Math.max(1, planMrrUsd)) * 100).toFixed(1));

    totalQueries += snap.used_queries;
    totalCacheHits += cacheHits;
    if (isByom) byomCount += 1;
    if (snap.alert_level === 'WARNING_80') alert80Count += 1;
    if (snap.alert_level === 'LIMIT_100') limit100Count += 1;
    totalCostUsd += estCostUsd;
    totalSavingsUsd += estSavingsUsd;

    return {
      tenant_id: t.tenant_id,
      tenant_name: t.razon_social || t.tenant_id,
      pod_code: t.pod_code || 'MX-BAJIO',
      plan_codigo: planCode,
      base_quota: baseQuota,
      custom_quota: hasCustom ? customQuota : null,
      custom_quota_reason: ent.ai_custom_quota_reason || null,
      topup_balance: topupBalance,
      total_quota: baseQuota + topupBalance,
      used_queries: snap.used_queries,
      pct: snap.pct,
      billing_mode: snap.billing_mode,
      alert_level: snap.alert_level,
      byom_enabled: isByom,
      cache_hits_month: cacheHits,
      estimated_cost_usd: canViewCostMargins ? estCostUsd : 0,
      estimated_savings_usd: canViewCostMargins ? estSavingsUsd : 0,
      plan_mrr_usd: planMrrUsd,
      ai_margin_pct: canViewCostMargins ? aiMarginPct : 0,
    };
  });

  const pendingEscalations = (cp.aiQuotaActivationOrders || []).filter(
    (o) => o.status === 'ESCALATED_MASTER'
  );
  const totalRequests = totalQueries + totalCacheHits;
  const cacheSavingsPct = totalRequests > 0 ? Math.round((totalCacheHits / totalRequests) * 100) : 0;

  return {
    success: true,
    month_key: monthKey,
    can_manage_quotas: canManageQuotas,
    can_view_cost_margins: canViewCostMargins,
    plan_defaults: { ...cp.aiPlanQuotaDefaults },
    summary: {
      total_queries_month: totalQueries,
      total_cache_hits_month: totalCacheHits,
      cache_savings_pct: cacheSavingsPct,
      byom_tenants_count: byomCount,
      alert_80_count: alert80Count,
      limit_100_count: limit100Count,
      estimated_ai_cost_usd: canViewCostMargins ? Number(totalCostUsd.toFixed(2)) : 0,
      estimated_cache_savings_usd: canViewCostMargins ? Number(totalSavingsUsd.toFixed(2)) : 0,
      pending_master_escalations: pendingEscalations.length,
    },
    tenants: tenantRows,
    pending_escalations: pendingEscalations,
    recent_notifications: (cp.aiActivationNotifications || []).slice(0, 20),
  };
}

export function saveAiPlanQuotaDefaults(db, session, payload = {}) {
  const cp = ensureRayitoControlPlaneState(db);
  const role = normalizeRoleUpper(session?.rol);
  if (role !== 'SAAS_OWNER') {
    return {
      success: false,
      error: 'FORBIDDEN: Solo el Administrador Maestro (SAAS_OWNER) puede modificar las cuotas globales por plan.',
    };
  }

  const starter = Math.round(Number(payload.STARTER_EPA ?? cp.aiPlanQuotaDefaults.STARTER_EPA));
  const pro = Math.round(Number(payload.PRO_MULTI_SITE ?? cp.aiPlanQuotaDefaults.PRO_MULTI_SITE));
  const enterprise = Math.round(Number(payload.ENTERPRISE_AI ?? cp.aiPlanQuotaDefaults.ENTERPRISE_AI));
  const reason = String(payload.reason || '').trim();

  if (starter < 50 || pro < 50 || enterprise < 50) {
    return { success: false, error: 'Todas las cuotas estándar por plan deben ser al menos 50 consultas/mes.' };
  }
  if (!reason) {
    return { success: false, error: 'Debes registrar un motivo auditable para modificar las cuotas estándar.' };
  }

  const before = { ...cp.aiPlanQuotaDefaults };
  const nowIso = new Date().toISOString();
  cp.aiPlanQuotaDefaults = {
    STARTER_EPA: starter,
    PRO_MULTI_SITE: pro,
    ENTERPRISE_AI: enterprise,
    updated_at: nowIso,
    updated_by: session?.email || 'owner@esdcontrol.io',
    last_reason: reason,
  };

  appendEntityRevision(db, {
    tenant_id: 'CONTROL_PLANE',
    entity_type: 'DOMAIN_AREA_CONFIG',
    entity_id: 'AI_PLAN_QUOTA_DEFAULTS',
    entity_label: 'Cuotas Estándar de Consultas Inteligentes (Rayito ⚡)',
    actor_email: session?.email || 'owner@esdcontrol.io',
    actor_role: role,
    change_kind: 'UPDATE',
    change_reason: reason,
    before_snapshot: before,
    after_snapshot: cp.aiPlanQuotaDefaults,
  });

  return { success: true, plan_defaults: { ...cp.aiPlanQuotaDefaults } };
}

export function setTenantCustomAiQuota(db, session, payload = {}) {
  ensureRayitoControlPlaneState(db);
  const role = normalizeRoleUpper(session?.rol);
  if (role !== 'SAAS_OWNER') {
    return {
      success: false,
      error: 'FORBIDDEN: Solo el Administrador Maestro (SAAS_OWNER) puede asignar cuotas personalizadas por empresa.',
    };
  }

  const tenantId = String(payload.tenant_id || '').trim();
  const tenant = db.tenants?.[tenantId];
  if (!tenant) {
    return { success: false, error: `Empresa cliente '${tenantId}' no encontrada.` };
  }

  const reason = String(payload.reason || '').trim();
  if (!reason) {
    return { success: false, error: 'Debes registrar un motivo auditable para el ajuste de cuota personalizada.' };
  }

  const isClearing = payload.custom_quota === null || payload.custom_quota === '' || payload.custom_quota === undefined;
  const parsedQuota = isClearing ? null : Math.round(Number(payload.custom_quota));
  if (!isClearing && (!Number.isFinite(parsedQuota) || parsedQuota < 50 || parsedQuota > 500000)) {
    return { success: false, error: 'La cuota personalizada debe estar entre 50 y 500,000 consultas/mes (o vacía para volver al estándar del plan).' };
  }

  const topupDelta = Math.max(0, Math.round(Number(payload.topup_delta || 0)));
  tenant.entitlements = tenant.entitlements || {};
  const before = {
    ai_custom_query_quota: tenant.entitlements.ai_custom_query_quota ?? null,
    ai_custom_quota_reason: tenant.entitlements.ai_custom_quota_reason || null,
    ai_topup_queries_balance: Number(tenant.entitlements.ai_topup_queries_balance || 0),
  };

  if (isClearing) {
    delete tenant.entitlements.ai_custom_query_quota;
    delete tenant.entitlements.ai_custom_quota_reason;
  } else {
    tenant.entitlements.ai_custom_query_quota = parsedQuota;
    tenant.entitlements.ai_custom_quota_reason = reason;
  }
  if (topupDelta > 0) {
    tenant.entitlements.ai_topup_queries_balance =
      Number(tenant.entitlements.ai_topup_queries_balance || 0) + topupDelta;
  }

  const after = {
    ai_custom_query_quota: tenant.entitlements.ai_custom_query_quota ?? null,
    ai_custom_quota_reason: tenant.entitlements.ai_custom_quota_reason || null,
    ai_topup_queries_balance: Number(tenant.entitlements.ai_topup_queries_balance || 0),
  };

  appendEntityRevision(db, {
    tenant_id: tenant.tenant_id,
    entity_type: 'TENANT_ACCOUNT',
    entity_id: tenant.tenant_id,
    entity_label: `${tenant.razon_social || tenant.tenant_id} · Cuota Personalizada IA`,
    actor_email: session?.email || 'owner@esdcontrol.io',
    actor_role: role,
    change_kind: 'UPDATE',
    change_reason: reason,
    before_snapshot: before,
    after_snapshot: after,
  });

  const snap = resolveRayitoQuotaSnapshot(tenant, { increment: false, db });
  const detailMsg = isClearing
    ? `Administrador Maestro restableció la cuota estándar del plan (${snap.max_queries.toLocaleString('es-MX')} consultas/mes). Motivo: ${reason}`
    : `Administrador Maestro asignó cuota personalizada de ${parsedQuota.toLocaleString('es-MX')} consultas/mes${topupDelta > 0 ? ` (+${topupDelta} Top-Up)` : ''}. Motivo: ${reason}`;

  pushTenantAuditAndNotice(tenant, session?.email || 'owner@esdcontrol.io', 'AI_CUSTOM_QUOTA_UPDATED', detailMsg);
  pushActivationNotification(db, {
    audience: 'TENANT',
    tenant_id: tenant.tenant_id,
    tenant_name: tenant.razon_social || tenant.tenant_id,
    message: detailMsg,
  });

  return {
    success: true,
    tenant_id: tenant.tenant_id,
    quota_snapshot: snap,
  };
}
