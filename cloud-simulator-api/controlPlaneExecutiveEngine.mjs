import crypto from 'node:crypto';
import { normalizeControlPlaneRole } from './ola5Sprint1Engine.mjs';
import { getPublicPricingCatalogRecord } from './ola5Sprint4Engine.mjs';
import { createCleanIsolatedTenant } from './securityIsolationEngine.mjs';

/**
 * ============================================================================
 * 🏛️ CONTROL PLANE EXECUTIVE ENGINE — SPRINT A (COMERCIAL, DIRECCIÓN, CATÁLOGO)
 * ============================================================================
 * Implementa:
 * 1. Altas y Accesos (Onboarding, Trials, Planes y Checklist de configuración).
 * 2. Proveedores, Catálogo Maestro y Pedidos/Cotizaciones.
 * 3. Dirección Corporativa (Ingresos MRR/ARR, Demanda de Productos y Proveedores).
 * 4. Decisión 2 del PO: costos unitarios de proveedores y márgenes de pedidos
 *    son visibles EXCLUSIVAMENTE para SAAS_OWNER (ocultos para Sales y Marketing).
 */

const FX_TO_USD = {
  USD: 1,
  MXN: 19.8,
  EUR: 0.92
};

export function convertCurrencyToUsd(amount, currency = 'USD') {
  const val = Number(amount || 0);
  const curr = String(currency || 'USD').toUpperCase();
  const rate = FX_TO_USD[curr] || 1;
  return val / rate;
}

function computeMarginPct(costUsd, priceUsd) {
  const p = Math.max(0, Number(priceUsd || 0));
  const c = Math.max(0, Number(costUsd || 0));
  if (p <= 0) return 0;
  return Number((((p - c) / p) * 100).toFixed(1));
}

function isOwnerRole(session) {
  return normalizeControlPlaneRole(session?.rol) === 'SAAS_OWNER';
}

export function ensureControlPlaneExecutiveState(db) {
  let dirty = false;
  if (!db.controlPlane) {
    db.controlPlane = {};
    dirty = true;
  }

  const nowIso = new Date().toISOString();

  if (!Array.isArray(db.controlPlane.saasSuppliers) || db.controlPlane.saasSuppliers.length === 0) {
    db.controlPlane.saasSuppliers = [
      {
        supplier_id: 'SUP-RTLS-01',
        nombre_comercial: 'Zebra & Impinj Industrial Mexico Partner',
        categoria_principal: 'HARDWARE_RTLS',
        pais_region: 'MX-NORTE',
        contacto_nombre: 'Ing. Mauricio Salas',
        contacto_email: 'ventas.rtls@partner-rfid.example',
        contacto_telefono: '+52 81 8200 1100',
        lead_time_dias: 5,
        sla_cumplimiento_pct: 98.5,
        activo: true,
        updated_at: nowIso
      },
      {
        supplier_id: 'SUP-ESD-02',
        nombre_comercial: 'StaticSafe Consumables & Mats LATAM',
        categoria_principal: 'CONSUMIBLES_ESD',
        pais_region: 'MX-BAJIO',
        contacto_nombre: 'Lic. Fernanda Ruiz',
        contacto_email: 'pedidos@staticsafe.example',
        contacto_telefono: '+52 33 3600 4420',
        lead_time_dias: 3,
        sla_cumplimiento_pct: 99.1,
        activo: true,
        updated_at: nowIso
      },
      {
        supplier_id: 'SUP-CAL-03',
        nombre_comercial: 'Metrología Trazable NIST Bajío',
        categoria_principal: 'CALIBRACION',
        pais_region: 'MX-BAJIO',
        contacto_nombre: 'Ing. Ricardo Ponce',
        contacto_email: 'lab@metrologia-nist.example',
        contacto_telefono: '+52 442 210 8890',
        lead_time_dias: 4,
        sla_cumplimiento_pct: 97.8,
        activo: true,
        updated_at: nowIso
      },
      {
        supplier_id: 'SUP-CON-04',
        nombre_comercial: 'EPA Excellence Consulting Group',
        categoria_principal: 'CONSULTORIA',
        pais_region: 'LATAM',
        contacto_nombre: 'M.C. Patricia León',
        contacto_email: 'proyectos@epa-excellence.example',
        contacto_telefono: '+52 55 5100 7700',
        lead_time_dias: 2,
        sla_cumplimiento_pct: 99.4,
        activo: true,
        updated_at: nowIso
      }
    ];
    dirty = true;
  }

  if (!Array.isArray(db.controlPlane.saasCommercialCatalog) || db.controlPlane.saasCommercialCatalog.length === 0) {
    db.controlPlane.saasCommercialCatalog = [
      {
        item_id: 'CAT-RTLS-FX9600',
        sku: 'HW-ZEBRA-FX9600',
        tipo_item: 'HARDWARE_RTLS',
        nombre: 'Kit Portal RFID UHF Zebra FX9600 (4 Antenas + Tags)',
        descripcion: 'Portal completo de acceso EPA con lector industrial FX9600 y 200 tags EPC Gen2.',
        supplier_id: 'SUP-RTLS-01',
        costo_unitario_usd: 2150,
        precio_lista_usd: 3450,
        precio_lista_mxn: 68300,
        margen_estimado_pct: computeMarginPct(2150, 3450),
        stock_referencia: 14,
        plan_codigo_ref: null,
        activo: true,
        updated_at: nowIso
      },
      {
        item_id: 'CAT-ESD-MATS01',
        sku: 'ESD-MAT-S41-KIT',
        tipo_item: 'CONSUMIBLE_ESD',
        nombre: 'Kit Tapetes Bicapa S4.1 + Limpiador Antiestático Neutro',
        descripcion: 'Pack de 10 tapetes disipativos 10^6–10^8 Ω + 4 galones de limpiador libre de silicona/IPA.',
        supplier_id: 'SUP-ESD-02',
        costo_unitario_usd: 165,
        precio_lista_usd: 290,
        precio_lista_mxn: 5750,
        margen_estimado_pct: computeMarginPct(165, 290),
        stock_referencia: 85,
        plan_codigo_ref: null,
        activo: true,
        updated_at: nowIso
      },
      {
        item_id: 'CAT-CAL-STM31',
        sku: 'SRV-CAL-STM31-NIST',
        tipo_item: 'SERVICIO_CALIBRACION',
        nombre: 'Calibración Trazable NIST + Kit Agujas Tungsteno Ionizador',
        descripcion: 'Ajuste de voltaje residual STM3.1 (< ±15V) con certificado trazable NIST.',
        supplier_id: 'SUP-CAL-03',
        costo_unitario_usd: 240,
        precio_lista_usd: 450,
        precio_lista_mxn: 8900,
        margen_estimado_pct: computeMarginPct(240, 450),
        stock_referencia: 999,
        plan_codigo_ref: null,
        activo: true,
        updated_at: nowIso
      },
      {
        item_id: 'CAT-CON-S2020',
        sku: 'CON-PREAUDIT-S2020',
        tipo_item: 'CONSULTORIA',
        nombre: 'Consultoría Pre-Auditoría ANSI/ESD S20.20 + Estandarización SOP',
        descripcion: 'Acompañamiento presencial/remoto de 20 horas para cierre de brechas documentales N1.',
        supplier_id: 'SUP-CON-04',
        costo_unitario_usd: 950,
        precio_lista_usd: 1850,
        precio_lista_mxn: 36600,
        margen_estimado_pct: computeMarginPct(950, 1850),
        stock_referencia: 999,
        plan_codigo_ref: null,
        activo: true,
        updated_at: nowIso
      }
    ];
    dirty = true;
  }

  if (!Array.isArray(db.controlPlane.saasCustomerOrders) || db.controlPlane.saasCustomerOrders.length === 0) {
    db.controlPlane.saasCustomerOrders = [
      {
        order_id: 'ORD-2026-101',
        tenant_id: 'TNT-PLEXUS-01',
        razon_social: 'NovaTech Electrónica Industrial S.A. de C.V.',
        pod_code: 'MX-BAJIO',
        source_lead_id: 'LEAD-8801',
        item_id: 'CAT-CAL-STM31',
        supplier_id: 'SUP-CAL-03',
        cantidad: 4,
        moneda: 'USD',
        precio_unitario: 450,
        subtotal: 1800,
        margen_estimado: 840,
        estado_pedido: 'ORDEN_PROVEEDOR',
        responsable_ventas_email: 'sofia.ramirez@esdcloud.io',
        notas_comerciales: 'Servicio urgente previo a auditoría automotriz.',
        created_at: nowIso,
        updated_at: nowIso
      },
      {
        order_id: 'ORD-2026-102',
        tenant_id: 'TNT-PLEXUS-01',
        razon_social: 'NovaTech Electrónica Industrial S.A. de C.V.',
        pod_code: 'MX-BAJIO',
        source_lead_id: null,
        item_id: 'CAT-RTLS-FX9600',
        supplier_id: 'SUP-RTLS-01',
        cantidad: 2,
        moneda: 'USD',
        precio_unitario: 3450,
        subtotal: 6900,
        margen_estimado: 2600,
        estado_pedido: 'CERRADO_GANADO',
        responsable_ventas_email: 'sofia.ramirez@esdcloud.io',
        notas_comerciales: 'Dos portales RFID UHF para línea SMT-01 y almacén EPA.',
        created_at: nowIso,
        updated_at: nowIso
      },
      {
        order_id: 'ORD-2026-103',
        tenant_id: 'TNT-NORTE-DEMO',
        razon_social: 'AeroTech Monterrey EMS',
        pod_code: 'MX-NORTE',
        source_lead_id: null,
        item_id: 'CAT-ESD-MATS01',
        supplier_id: 'SUP-ESD-02',
        cantidad: 12,
        moneda: 'USD',
        precio_unitario: 290,
        subtotal: 3480,
        margen_estimado: 1500,
        estado_pedido: 'COTIZACION',
        responsable_ventas_email: 'sofia.ramirez@esdcloud.io',
        notas_comerciales: 'Renovación trimestral de tapetes disipativos en 12 estaciones.',
        created_at: nowIso,
        updated_at: nowIso
      },
      {
        order_id: 'ORD-2026-104',
        tenant_id: 'TNT-NORTE-DEMO',
        razon_social: 'AeroTech Monterrey EMS',
        pod_code: 'MX-NORTE',
        source_lead_id: null,
        item_id: 'CAT-CON-S2020',
        supplier_id: 'SUP-CON-04',
        cantidad: 1,
        moneda: 'USD',
        precio_unitario: 1850,
        subtotal: 1850,
        margen_estimado: 900,
        estado_pedido: 'APROBADO_CLIENTE',
        responsable_ventas_email: 'sofia.ramirez@esdcloud.io',
        notas_comerciales: 'Estandarización de SOPs N1 para auditoría IATF.',
        created_at: nowIso,
        updated_at: nowIso
      }
    ];
    dirty = true;
  }

  for (const tenant of Object.values(db.tenants || {})) {
    if (!tenant.onboardingChecklist) {
      tenant.onboardingChecklist = {
        sso_configurado: (tenant.ssoMappings || []).length > 0,
        sops_cargados: (tenant.sopDocuments || []).length > 0,
        primera_auditoria: (tenant.auditorias || []).length > 0,
        turnos_definidos: (tenant.turnos || []).length > 0
      };
      dirty = true;
    }
  }

  return dirty;
}

function serializeOnboardingAccount(db, tenant) {
  const ent = tenant.entitlements || {};
  const catalogSnapshot = getPublicPricingCatalogRecord(db);
  const plans = catalogSnapshot.plans || [];
  const addons = catalogSnapshot.addons || [];
  const matchedPlan = plans.find((p) => p.plan_codigo === ent.plan_codigo);
  const baseMonthlyUsd = Number(matchedPlan?.prices_monthly?.USD ?? 399);
  const discountPct = Number(matchedPlan?.annual_discount_pct ?? 20);
  const effectivePlanMonthlyUsd =
    String(ent.billing_cycle || 'MONTHLY').toUpperCase() === 'ANNUAL'
      ? baseMonthlyUsd * (1 - discountPct / 100)
      : baseMonthlyUsd;
  const activeAddonCodes = new Set(Array.isArray(ent.addons_entitled) ? ent.addons_entitled : []);
  const addonsMonthlyUsd = addons
    .filter((a) => a.activo !== false && activeAddonCodes.has(a.addon_code))
    .reduce((sum, a) => sum + Number(a.price_usd_monthly || 0), 0);
  const mrrUsd = Number((effectivePlanMonthlyUsd + addonsMonthlyUsd).toFixed(2));

  const chk = tenant.onboardingChecklist || {
    sso_configurado: false,
    sops_cargados: false,
    primera_auditoria: false,
    turnos_definidos: false
  };
  const doneCount = [chk.sso_configurado, chk.sops_cargados, chk.primera_auditoria, chk.turnos_definidos].filter(Boolean).length;
  const adminPersona = (db.personas || []).find(
    (p) => p.tenant_id === tenant.tenant_id && (p.rol === 'CLIENT_ADMIN' || p.rol === 'ADMIN')
  );

  return {
    tenant_id: tenant.tenant_id,
    org_id: tenant.org_id || `ORG-${tenant.tenant_id}`,
    razon_social: tenant.razon_social || tenant.tenant_id,
    pod_code: tenant.pod_code || 'MX-BAJIO',
    plan_codigo: ent.plan_codigo || 'PRO_MULTI_SITE',
    plan_nombre: ent.plan_nombre || matchedPlan?.nombre_comercial || 'Pro Multi-Site',
    estado_suscripcion: ent.estado_suscripcion || 'ACTIVO',
    currency_code: ent.currency_code || 'USD',
    billing_cycle: ent.billing_cycle || 'MONTHLY',
    mrr_usd_estimado: ent.estado_suscripcion === 'ACTIVO' ? mrrUsd : 0,
    trial_ends_at: ent.trial_ends_at || null,
    admin_email: adminPersona?.email || ent.billing_email || 'admin@empresa.example',
    total_plantas: (tenant.plantas || []).length,
    total_activos: (tenant.activos || []).length,
    onboarding_progress_pct: Math.round((doneCount / 4) * 100),
    onboarding_checklist: chk
  };
}

export function getExecutiveOnboardingAccountsRecord(db) {
  ensureControlPlaneExecutiveState(db);
  const accounts = Object.values(db.tenants || {}).map((t) => serializeOnboardingAccount(db, t));
  return { success: true, accounts };
}

export function createExecutiveTenantAccountRecord(db, payload) {
  ensureControlPlaneExecutiveState(db);
  const razon = String(payload?.razon_social || '').trim();
  const adminEmail = String(payload?.admin_email || '').trim().toLowerCase();
  const adminNombre = String(payload?.admin_nombre || '').trim() || adminEmail.split('@')[0];
  if (!razon || razon.length < 3) return { success: false, error: 'La razón social de la empresa es obligatoria.' };
  if (!adminEmail.includes('@')) return { success: false, error: 'El correo del administrador cliente es inválido.' };

  const plans = getPublicPricingCatalogRecord(db).plans || [];
  const plan = plans.find((p) => p.plan_codigo === payload?.plan_codigo) || plans[1] || plans[0];
  const trialDays = Math.max(1, Math.min(90, Number(payload?.trial_days || plan?.trial_days || 14)));
  const podCode = String(payload?.pod_code || 'MX-BAJIO').trim().toUpperCase();
  const currency = ['USD', 'MXN', 'EUR'].includes(String(payload?.currency_code || '').toUpperCase())
    ? String(payload.currency_code).toUpperCase()
    : 'USD';

  const slug = razon.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'CLI';
  const tenantId = `TNT-${slug}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const orgId = `ORG-${slug}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const nowIso = new Date().toISOString();
  const trialEnd = new Date(Date.now() + trialDays * 86400000).toISOString();

  const templateTenant = Object.values(db.tenants || {})[0];
  const newTenant = createCleanIsolatedTenant(templateTenant, {
    tenantId,
    orgId,
    razonSocial: razon,
    plantId: `PLT-${slug}-01`,
    areaId: `AREA-${slug}-01`,
    podCode,
    ubicacion: podCode,
    entitlements: {
      tenant_id: tenantId,
      org_id: orgId,
      plan_codigo: plan.plan_codigo,
      plan_nombre: plan.nombre_comercial,
      estado_suscripcion: 'TRIAL',
      currency_code: currency,
      billing_cycle: 'MONTHLY',
      amount_minor_units: Math.round((plan.prices_monthly?.[currency] || 399) * 100),
      trial_ends_at: trialEnd,
      current_period_end: trialEnd,
      billing_email: adminEmail,
      read_only_mode: false,
      modules_entitled: plan.modules_entitled || {},
      max_sites: plan.max_sites,
      max_assets: plan.max_assets,
      max_users: plan.max_users,
      max_rtls_gateways: plan.max_rtls_gateways,
      ai_monthly_quota: plan.ai_monthly_quota
    },
    onboardingChecklist: {
      sso_configurado: false,
      sops_cargados: false,
      primera_auditoria: false,
      turnos_definidos: true
    }
  });

  db.tenants[tenantId] = newTenant;
  db.personas.push({
    email: adminEmail,
    nombre: `${adminNombre} (Client Admin)`,
    rol: 'CLIENT_ADMIN',
    tenant_id: tenantId,
    org_id: orgId,
    id_planta: 'GLOBAL',
    idp: 'MICROSOFT_ENTRA_OIDC',
    activo: true,
    ultimo_acceso: nowIso
  });

  return { success: true, account: serializeOnboardingAccount(db, newTenant) };
}

export function updateExecutiveTenantAccountRecord(db, payload) {
  ensureControlPlaneExecutiveState(db);
  const tenantId = String(payload?.tenant_id || '').trim();
  const tenant = db.tenants?.[tenantId];
  if (!tenant) return { success: false, error: `Empresa '${tenantId}' no encontrada.` };

  if (payload?.pod_code) {
    tenant.pod_code = String(payload.pod_code).trim().toUpperCase();
  }
  if (payload?.plan_codigo) {
    const plans = getPublicPricingCatalogRecord(db).plans || [];
    const plan = plans.find((p) => p.plan_codigo === payload.plan_codigo);
    if (plan) {
      tenant.entitlements = {
        ...tenant.entitlements,
        plan_codigo: plan.plan_codigo,
        plan_nombre: plan.nombre_comercial,
        modules_entitled: plan.modules_entitled || tenant.entitlements.modules_entitled,
        max_sites: plan.max_sites,
        max_assets: plan.max_assets,
        max_users: plan.max_users,
        max_rtls_gateways: plan.max_rtls_gateways,
        ai_monthly_quota: plan.ai_monthly_quota
      };
    }
  }
  if (payload?.estado_suscripcion) {
    const nextStatus = String(payload.estado_suscripcion).toUpperCase();
    tenant.entitlements.estado_suscripcion = nextStatus;
    tenant.entitlements.read_only_mode = ['PAST_DUE', 'SUSPENDIDO', 'CANCELADO'].includes(nextStatus);
  }
  if (Number(payload?.extend_trial_days || 0) > 0) {
    const baseMs = tenant.entitlements.trial_ends_at
      ? Math.max(Date.now(), new Date(tenant.entitlements.trial_ends_at).getTime())
      : Date.now();
    tenant.entitlements.trial_ends_at = new Date(baseMs + Number(payload.extend_trial_days) * 86400000).toISOString();
    tenant.entitlements.estado_suscripcion = 'TRIAL';
    tenant.entitlements.read_only_mode = false;
  }
  if (payload?.onboarding_checklist && typeof payload.onboarding_checklist === 'object') {
    tenant.onboardingChecklist = {
      ...(tenant.onboardingChecklist || {}),
      ...payload.onboarding_checklist
    };
  }

  return { success: true, account: serializeOnboardingAccount(db, tenant) };
}

export function getExecutiveCatalogAndSuppliersRecord(db, session) {
  ensureControlPlaneExecutiveState(db);
  const canViewMargins = isOwnerRole(session);
  const supMap = new Map((db.controlPlane.saasSuppliers || []).map((s) => [s.supplier_id, s.nombre_comercial]));

  const catalog = (db.controlPlane.saasCommercialCatalog || []).map((item) => ({
    ...item,
    supplier_nombre: item.supplier_id ? supMap.get(item.supplier_id) || 'Proveedor Externo' : 'Directo Plataforma',
    costo_unitario_usd: canViewMargins ? item.costo_unitario_usd : null,
    margen_estimado_pct: canViewMargins ? item.margen_estimado_pct : null
  }));

  const canonicalRole = normalizeControlPlaneRole(session?.rol);
  return {
    success: true,
    can_view_margins: canViewMargins,
    can_manage_suppliers: canViewMargins,
    suppliers:
      canViewMargins || canonicalRole === 'SAAS_CORPORATE_DIRECTOR' || canonicalRole === 'SAAS_SALES_B2B'
        ? db.controlPlane.saasSuppliers || []
        : [],
    catalog
  };
}

export function saveSaasSupplierRecord(db, session, payload) {
  ensureControlPlaneExecutiveState(db);
  if (!isOwnerRole(session)) {
    return { success: false, error: 'SUPPLIER_OWNER_ONLY: Solo SAAS_OWNER puede gestionar proveedores y costos.' };
  }
  const nombre = String(payload?.nombre_comercial || '').trim();
  if (!nombre) return { success: false, error: 'El nombre comercial del proveedor es obligatorio.' };
  const validCats = new Set(['HARDWARE_RTLS', 'CONSUMIBLES_ESD', 'CALIBRACION', 'CONSULTORIA']);
  const cat = validCats.has(payload?.categoria_principal) ? payload.categoria_principal : 'CONSUMIBLES_ESD';
  const id = String(payload?.supplier_id || '').trim() || `SUP-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const record = {
    supplier_id: id,
    nombre_comercial: nombre,
    categoria_principal: cat,
    pais_region: String(payload?.pais_region || 'MX-BAJIO').trim(),
    contacto_nombre: String(payload?.contacto_nombre || '').trim(),
    contacto_email: String(payload?.contacto_email || '').trim().toLowerCase(),
    contacto_telefono: String(payload?.contacto_telefono || '').trim(),
    lead_time_dias: Math.max(0, Number(payload?.lead_time_dias ?? 5)),
    sla_cumplimiento_pct: Math.max(0, Math.min(100, Number(payload?.sla_cumplimiento_pct ?? 98))),
    activo: payload?.activo !== false,
    updated_at: new Date().toISOString()
  };

  const idx = db.controlPlane.saasSuppliers.findIndex((s) => s.supplier_id === id);
  if (idx >= 0) db.controlPlane.saasSuppliers[idx] = record;
  else db.controlPlane.saasSuppliers.unshift(record);
  return { success: true, supplier: record };
}

export function saveSaasCommercialCatalogItemRecord(db, session, payload) {
  ensureControlPlaneExecutiveState(db);
  if (!isOwnerRole(session)) {
    return { success: false, error: 'CATALOG_OWNER_ONLY: Solo SAAS_OWNER puede gestionar catálogo de productos, costos y márgenes.' };
  }
  const sku = String(payload?.sku || '').trim().toUpperCase();
  const nombre = String(payload?.nombre || '').trim();
  if (!sku || !nombre) return { success: false, error: 'SKU y nombre del artículo son obligatorios.' };

  const validTypes = new Set(['SAAS_PLAN', 'CONSUMIBLE_ESD', 'HARDWARE_RTLS', 'SERVICIO_CALIBRACION', 'CONSULTORIA']);
  const tipo = validTypes.has(payload?.tipo_item) ? payload.tipo_item : 'CONSUMIBLE_ESD';
  const costUsd = Math.max(0, Number(payload?.costo_unitario_usd ?? 0));
  const priceUsd = Math.max(0, Number(payload?.precio_lista_usd ?? 0));
  const priceMxn = Math.max(0, Number(payload?.precio_lista_mxn ?? Math.round(priceUsd * 19.8)));
  const id = String(payload?.item_id || '').trim() || `CAT-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const record = {
    item_id: id,
    sku,
    tipo_item: tipo,
    nombre,
    descripcion: String(payload?.descripcion || '').trim(),
    supplier_id: payload?.supplier_id || null,
    costo_unitario_usd: costUsd,
    precio_lista_usd: priceUsd,
    precio_lista_mxn: priceMxn,
    margen_estimado_pct: computeMarginPct(costUsd, priceUsd),
    stock_referencia: Math.max(0, Number(payload?.stock_referencia ?? 0)),
    plan_codigo_ref: payload?.plan_codigo_ref || null,
    activo: payload?.activo !== false,
    updated_at: new Date().toISOString()
  };

  const idx = db.controlPlane.saasCommercialCatalog.findIndex((c) => c.item_id === id || c.sku === sku);
  if (idx >= 0) db.controlPlane.saasCommercialCatalog[idx] = record;
  else db.controlPlane.saasCommercialCatalog.unshift(record);
  return { success: true, item: record };
}

export function getExecutiveCustomerOrdersRecord(db, session) {
  ensureControlPlaneExecutiveState(db);
  const canViewMargins = isOwnerRole(session);
  const catMap = new Map((db.controlPlane.saasCommercialCatalog || []).map((c) => [c.item_id, c]));
  const supMap = new Map((db.controlPlane.saasSuppliers || []).map((s) => [s.supplier_id, s.nombre_comercial]));

  const orders = (db.controlPlane.saasCustomerOrders || []).map((o) => {
    const item = catMap.get(o.item_id);
    return {
      ...o,
      item_nombre: item?.nombre || o.item_id,
      sku: item?.sku || '',
      supplier_nombre: o.supplier_id ? supMap.get(o.supplier_id) || 'Proveedor Externo' : 'Directo Plataforma',
      margen_estimado: canViewMargins ? o.margen_estimado : null
    };
  });

  return { success: true, can_view_margins: canViewMargins, orders };
}

export function saveSaasCustomerOrderRecord(db, session, payload) {
  ensureControlPlaneExecutiveState(db);
  const itemId = String(payload?.item_id || '').trim();
  const item = (db.controlPlane.saasCommercialCatalog || []).find((c) => c.item_id === itemId);
  if (!item) return { success: false, error: `Artículo de catálogo '${itemId}' no encontrado.` };

  const tenantId = String(payload?.tenant_id || 'TNT-PLEXUS-01').trim();
  const tenant = db.tenants?.[tenantId];
  const qty = Math.max(1, Math.round(Number(payload?.cantidad || 1)));
  const moneda = ['USD', 'MXN', 'EUR'].includes(String(payload?.moneda || '').toUpperCase())
    ? String(payload.moneda).toUpperCase()
    : 'USD';

  const unitPrice =
    moneda === 'MXN'
      ? Number(item.precio_lista_mxn || 0)
      : moneda === 'EUR'
        ? Math.round(Number(item.precio_lista_usd || 0) * 0.92)
        : Number(item.precio_lista_usd || 0);
  const subtotal = Number((unitPrice * qty).toFixed(2));
  const margenUsd = Number((Math.max(0, Number(item.precio_lista_usd || 0) - Number(item.costo_unitario_usd || 0)) * qty).toFixed(2));

  const nowIso = new Date().toISOString();
  const orderId =
    String(payload?.order_id || '').trim() ||
    `ORD-${new Date().getFullYear()}-${String((db.controlPlane.saasCustomerOrders || []).length + 101)}`;

  const record = {
    order_id: orderId,
    tenant_id: tenantId,
    razon_social: String(payload?.razon_social || tenant?.razon_social || tenantId).trim(),
    pod_code: String(payload?.pod_code || tenant?.pod_code || 'MX-BAJIO').trim().toUpperCase(),
    source_lead_id: payload?.source_lead_id || null,
    item_id: item.item_id,
    supplier_id: item.supplier_id || null,
    cantidad: qty,
    moneda,
    precio_unitario: unitPrice,
    subtotal,
    margen_estimado: margenUsd,
    estado_pedido: String(payload?.estado_pedido || 'COTIZACION').toUpperCase(),
    responsable_ventas_email: session?.email || 'ventas@esdcloud.io',
    notas_comerciales: String(payload?.notas_comerciales || '').trim(),
    created_at: nowIso,
    updated_at: nowIso
  };

  db.controlPlane.saasCustomerOrders.unshift(record);
  return {
    success: true,
    order: {
      ...record,
      item_nombre: item.nombre,
      sku: item.sku,
      margen_estimado: isOwnerRole(session) ? record.margen_estimado : null
    }
  };
}

export function updateSaasCustomerOrderStatusRecord(db, session, orderId, nextStatus) {
  ensureControlPlaneExecutiveState(db);
  const valid = new Set(['COTIZACION', 'APROBADO_CLIENTE', 'ORDEN_PROVEEDOR', 'EN_TRANSITO', 'ENTREGADO', 'CERRADO_GANADO', 'CANCELADO']);
  const statusUpper = String(nextStatus || '').toUpperCase();
  if (!valid.has(statusUpper)) return { success: false, error: `Estado de pedido inválido: '${nextStatus}'.` };

  const found = (db.controlPlane.saasCustomerOrders || []).find((o) => o.order_id === orderId);
  if (!found) return { success: false, error: `Pedido '${orderId}' no encontrado.` };
  found.estado_pedido = statusUpper;
  found.updated_at = new Date().toISOString();

  // Descuento automático de stock físico una sola vez al aprobar/entregar/cerrar
  if (
    !found.stock_deducted &&
    ['APROBADO_CLIENTE', 'ORDEN_PROVEEDOR', 'ENTREGADO', 'CERRADO_GANADO'].includes(statusUpper)
  ) {
    const catItem = (db.controlPlane.saasCommercialCatalog || []).find((c) => c.item_id === found.item_id);
    if (catItem && catItem.stock_referencia < 999) {
      catItem.stock_referencia = Math.max(0, Number(catItem.stock_referencia || 0) - Number(found.cantidad || 1));
      found.stock_deducted = true;
    }
  }

  return {
    success: true,
    order: {
      ...found,
      margen_estimado: isOwnerRole(session) ? found.margen_estimado : null
    }
  };
}

export function convertCommercialLeadToOrderRecord(db, session, payload) {
  ensureControlPlaneExecutiveState(db);
  const leadId = String(payload?.id_solicitud || '').trim();
  const lead = (db.controlPlane.commercialLeads || []).find((l) => l.id_solicitud === leadId);
  if (!lead) return { success: false, error: `Oportunidad comercial '${leadId}' no encontrada.` };

  const catalog = db.controlPlane.saasCommercialCatalog || [];
  const requestedItemId = String(payload?.item_id || '').trim();
  const matchedItem =
    catalog.find((c) => c.item_id === requestedItemId) ||
    catalog.find((c) =>
      String(lead.nombre_solucion || '').toLowerCase().includes(String(c.tipo_item || '').toLowerCase().slice(0, 6))
    ) ||
    catalog[0];

  if (!matchedItem) {
    return { success: false, error: 'No hay artículos disponibles en el catálogo comercial.' };
  }

  const orderRes = saveSaasCustomerOrderRecord(db, session, {
    tenant_id: lead.tenant_id || 'TNT-PLEXUS-01',
    razon_social: lead.razon_social || lead.empresa_cliente || lead.tenant_id,
    source_lead_id: lead.id_solicitud,
    item_id: matchedItem.item_id,
    cantidad: Math.max(1, Number(payload?.cantidad || lead.cantidad_estimada || 1)),
    moneda: payload?.moneda || 'USD',
    estado_pedido: payload?.estado_pedido || 'COTIZACION',
    notas_comerciales: payload?.notas_comerciales || `Convertido desde oportunidad ${lead.id_solicitud}: ${lead.nombre_solucion || ''}`
  });

  if (orderRes.success) {
    lead.estado_crm = 'COTIZADO';
    lead.linked_order_id = orderRes.order.order_id;
  }
  return orderRes;
}

export function recordCommercialCheckoutOrder(db, tenant, plan, invoice, currency, cycle) {
  ensureControlPlaneExecutiveState(db);
  const subtotalMajor = Number(((invoice?.subtotal_minor_units || 0) / 100).toFixed(2));
  const nowIso = new Date().toISOString();
  const planItemId = `CAT-PLAN-${plan.plan_codigo}`;
  let planCatalogItem = (db.controlPlane.saasCommercialCatalog || []).find((c) => c.item_id === planItemId);
  if (!planCatalogItem) {
    const baseUsd = Number(plan.prices_monthly?.USD || 399);
    const baseMxn = Number(plan.prices_monthly?.MXN || Math.round(baseUsd * 19.8));
    planCatalogItem = {
      item_id: planItemId,
      sku: `SAAS-${plan.plan_codigo}`,
      tipo_item: 'SAAS_PLAN',
      nombre: `Suscripción ${plan.nombre_comercial}`,
      descripcion: plan.descripcion || `Plan comercial ${plan.plan_codigo}`,
      supplier_id: null,
      costo_unitario_usd: Math.round(baseUsd * 0.18),
      precio_lista_usd: baseUsd,
      precio_lista_mxn: baseMxn,
      margen_estimado_pct: computeMarginPct(Math.round(baseUsd * 0.18), baseUsd),
      stock_referencia: 999,
      plan_codigo_ref: plan.plan_codigo,
      activo: true,
      updated_at: nowIso
    };
    db.controlPlane.saasCommercialCatalog.push(planCatalogItem);
  }

  const revUsd = convertCurrencyToUsd(subtotalMajor, currency);
  const order = {
    order_id: `ORD-SUB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    tenant_id: tenant.tenant_id,
    razon_social: tenant.razon_social || tenant.tenant_id,
    pod_code: tenant.pod_code || 'MX-BAJIO',
    source_lead_id: null,
    item_id: planCatalogItem.item_id,
    supplier_id: null,
    cantidad: 1,
    moneda: currency,
    precio_unitario: subtotalMajor,
    subtotal: subtotalMajor,
    margen_estimado: Number((revUsd * 0.82).toFixed(2)),
    estado_pedido: 'CERRADO_GANADO',
    responsable_ventas_email: tenant.entitlements?.billing_email || 'self-serve@esdcloud.io',
    notas_comerciales: `Checkout ${cycle} · Factura ${invoice?.id_invoice || 'PAID'}`,
    created_at: nowIso,
    updated_at: nowIso
  };
  db.controlPlane.saasCustomerOrders.unshift(order);
  return order;
}

export function getExecutiveDirectionOverviewRecord(db, session) {
  ensureControlPlaneExecutiveState(db);
  const canViewMargins = isOwnerRole(session);
  const accounts = Object.values(db.tenants || {}).map((t) => serializeOnboardingAccount(db, t));
  const orders = db.controlPlane.saasCustomerOrders || [];
  const catalog = db.controlPlane.saasCommercialCatalog || [];
  const suppliers = db.controlPlane.saasSuppliers || [];
  const pods = db.controlPlane.regionalPods || [];

  const mrrUsd = accounts.reduce((acc, a) => acc + Number(a.mrr_usd_estimado || 0), 0);
  const cuentasActivas = accounts.filter((a) => a.estado_suscripcion === 'ACTIVO').length;
  const cuentasTrial = accounts.filter((a) => a.estado_suscripcion === 'TRIAL').length;
  const cuentasRiesgo = accounts.filter((a) => ['PAST_DUE', 'SUSPENDIDO'].includes(a.estado_suscripcion)).length;

  let pedidosCerradosUsd = 0;
  let pipelineUsd = 0;
  let totalMarginUsd = 0;
  let totalRevForMargin = 0;

  for (const ord of orders) {
    if (ord.estado_pedido === 'CANCELADO') continue;
    const revUsd = convertCurrencyToUsd(ord.subtotal, ord.moneda);
    if (ord.estado_pedido === 'CERRADO_GANADO' || ord.estado_pedido === 'ENTREGADO') {
      pedidosCerradosUsd += revUsd;
    } else {
      pipelineUsd += revUsd;
    }
    totalMarginUsd += Number(ord.margen_estimado || 0);
    totalRevForMargin += revUsd;
  }

  const regionalGrowth = pods.map((p) => {
    const podAccs = accounts.filter((a) => a.pod_code === p.pod_code);
    const podClosedUsd = orders
      .filter((o) => o.pod_code === p.pod_code && (o.estado_pedido === 'CERRADO_GANADO' || o.estado_pedido === 'ENTREGADO'))
      .reduce((acc, o) => acc + convertCurrencyToUsd(o.subtotal, o.moneda), 0);
    return {
      pod_code: p.pod_code,
      pod_nombre: p.nombre,
      cuentas_activas: podAccs.filter((a) => a.estado_suscripcion === 'ACTIVO').length,
      cuentas_trial: podAccs.filter((a) => a.estado_suscripcion === 'TRIAL').length,
      mrr_usd: Number(podAccs.reduce((acc, a) => acc + Number(a.mrr_usd_estimado || 0), 0).toFixed(2)),
      pedidos_cerrados_usd: Number(podClosedUsd.toFixed(2))
    };
  });

  const catMap = new Map(catalog.map((c) => [c.item_id, c]));
  const supMap = new Map(suppliers.map((s) => [s.supplier_id, s]));
  const demandMap = new Map();
  for (const o of orders) {
    if (o.estado_pedido === 'CANCELADO') continue;
    const prev = demandMap.get(o.item_id) || { units: 0, count: 0, rev: 0, margin: 0 };
    prev.units += Number(o.cantidad || 1);
    prev.count += 1;
    prev.rev += convertCurrencyToUsd(o.subtotal, o.moneda);
    prev.margin += Number(o.margen_estimado || 0);
    demandMap.set(o.item_id, prev);
  }

  const productDemandRanking = Array.from(demandMap.entries())
    .map(([itemId, st]) => {
      const item = catMap.get(itemId);
      if (!item) return null;
      const sup = item.supplier_id ? supMap.get(item.supplier_id) : null;
      return {
        item_id: item.item_id,
        sku: item.sku,
        nombre: item.nombre,
        tipo_item: item.tipo_item,
        supplier_nombre: sup?.nombre_comercial || 'Directo Plataforma',
        unidades_solicitadas: st.units,
        total_pedidos: st.count,
        ingresos_usd: Number(st.rev.toFixed(2)),
        margen_bruto_usd: canViewMargins ? Number(st.margin.toFixed(2)) : null,
        margen_pct: canViewMargins ? item.margen_estimado_pct : null
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.ingresos_usd - a.ingresos_usd);

  const suppliersSummary = suppliers.map((s) => {
    const supOrders = orders.filter((o) => o.supplier_id === s.supplier_id);
    const nonCancelled = supOrders.filter((o) => o.estado_pedido !== 'CANCELADO');
    const fulfilled = supOrders.filter((o) => o.estado_pedido === 'ENTREGADO' || o.estado_pedido === 'CERRADO_GANADO');
    const cancelled = supOrders.filter((o) => o.estado_pedido === 'CANCELADO');
    const liveSlaPct =
      fulfilled.length + cancelled.length > 0
        ? Number(((fulfilled.length / (fulfilled.length + cancelled.length)) * 100).toFixed(1))
        : nonCancelled.length > 0
          ? 100
          : Number(s.sla_cumplimiento_pct ?? 100);
    return {
      supplier_id: s.supplier_id,
      nombre_comercial: s.nombre_comercial,
      categoria_principal: s.categoria_principal,
      lead_time_dias: s.lead_time_dias,
      sla_cumplimiento_pct: liveSlaPct,
      pedidos_asociados: nonCancelled.length
    };
  });

  return {
    success: true,
    can_view_margins: canViewMargins,
    kpis: {
      mrr_usd: Number(mrrUsd.toFixed(2)),
      arr_usd: Number((mrrUsd * 12).toFixed(2)),
      cuentas_activas: cuentasActivas,
      cuentas_trial: cuentasTrial,
      cuentas_riesgo_pago: cuentasRiesgo,
      pedidos_cerrados_usd: Number(pedidosCerradosUsd.toFixed(2)),
      pipeline_cotizaciones_usd: Number(pipelineUsd.toFixed(2)),
      margen_promedio_pct:
        canViewMargins && totalRevForMargin > 0
          ? Number(((totalMarginUsd / totalRevForMargin) * 100).toFixed(1))
          : null
    },
    regional_growth: regionalGrowth,
    product_demand_ranking: productDemandRanking,
    suppliers_summary: suppliersSummary
  };
}
