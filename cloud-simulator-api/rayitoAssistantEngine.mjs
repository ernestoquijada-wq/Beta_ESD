import crypto from 'node:crypto';

const PLAN_QUERY_QUOTAS = {
  STARTER_EPA: 300,
  PRO_MULTI_SITE: 1500,
  ENTERPRISE_AI: 6000,
};

const SEMANTIC_CACHE_TTL_MS = 1000 * 60 * 15; // 15 min
const semanticCacheStore = new Map();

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
export function resolveRayitoQuotaSnapshot(tenant, { increment = false, nowDate = new Date() } = {}) {
  const monthKey = nowDate.toISOString().slice(0, 7);
  if (!tenant.aiMonthlyUsage || typeof tenant.aiMonthlyUsage !== 'object') {
    tenant.aiMonthlyUsage = {};
  }
  const currentUsed = Number(tenant.aiMonthlyUsage[monthKey] || 0);
  const ent = tenant?.entitlements || {};
  const planCode = String(ent.plan_codigo || 'PRO_MULTI_SITE').toUpperCase();
  const customQuota = Number(ent.ai_custom_query_quota);
  const baseQuota =
    Number.isFinite(customQuota) && customQuota > 0
      ? customQuota
      : PLAN_QUERY_QUOTAS[planCode] || 1500;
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
