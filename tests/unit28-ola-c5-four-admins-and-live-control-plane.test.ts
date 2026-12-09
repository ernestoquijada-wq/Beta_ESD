import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canRoleAccessExecutiveView,
  canRoleManageSuppliersAndCatalog,
  canRoleViewCostsAndMargins,
  resolveExecutiveNavForRole,
} from '../src/domain/services/ControlPlaneExecutiveService.ts';
import {
  canSaasRolePerform,
  normalizeControlPlaneRole,
} from '../src/domain/services/SaasOrchestrationService.ts';
import { canPreviewCmsStudio } from '../src/domain/services/CmsPricingOrchestrationService.ts';
import { resolveAllowedBiDatasetsForRole } from '../src/domain/services/OrgBiOrchestrationService.ts';

import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureOla5ControlPlaneState } from '../cloud-simulator-api/ola5Sprint1Engine.mjs';
import { ensureOla5Sprint4State, getCmsStudioWorkspaceRecord, saveSaasPricingPlanRecord } from '../cloud-simulator-api/ola5Sprint4Engine.mjs';
import {
  convertCommercialLeadToOrderRecord,
  convertCurrencyToUsd,
  createExecutiveTenantAccountRecord,
  ensureControlPlaneExecutiveState,
  getExecutiveCatalogAndSuppliersRecord,
  getExecutiveDirectionOverviewRecord,
  recordCommercialCheckoutOrder,
  saveSaasCustomerOrderRecord,
  updateExecutiveTenantAccountRecord,
  updateSaasCustomerOrderStatusRecord,
} from '../cloud-simulator-api/controlPlaneExecutiveEngine.mjs';
import {
  buildUxFrictionDashboardRecord,
  ensureOla5Sprint3State,
  executeSupportJitActionRecord,
  grantTenantSupportJitTokenRecord,
  recordAnonymizedUxFrictionSignal,
  revokeTenantSupportJitTokenRecord,
} from '../cloud-simulator-api/ola5Sprint3Engine.mjs';
import { assertTenantPlaneAccess } from '../cloud-simulator-api/securityIsolationEngine.mjs';
import {
  computeLiveCustomerSuccessRadar,
  computeLiveGlobalPainHeatmap,
} from '../cloud-simulator-api/olaC5LiveExecutiveEngine.mjs';

function buildFullDb() {
  const db = createInitialDatabase();
  ensureOla5ControlPlaneState(db);
  ensureOla5Sprint3State(db);
  ensureOla5Sprint4State(db);
  ensureControlPlaneExecutiveState(db);
  return db;
}

test('Ola C5.1 — Separación estricta de las 4 Administraciones Independientes + rol SAAS_CORPORATE_DIRECTOR', () => {
  // Normalización de alias operativos/marketing y rol corporativo dedicado
  assert.equal(normalizeControlPlaneRole('SAAS_CORPORATE_DIRECTOR'), 'SAAS_CORPORATE_DIRECTOR');
  assert.equal(normalizeControlPlaneRole('SAAS_OPS'), 'SAAS_SUPPORT_L2');
  assert.equal(normalizeControlPlaneRole('SAAS_MARKETING'), 'SAAS_MARKETING_GROWTH');

  // 1. Admin Comercial / Ventas: solo Altas, Oportunidades y Pedidos (SIN Finanzas/Dirección ni CMS)
  const salesIds = resolveExecutiveNavForRole('SAAS_SALES_B2B').flatMap((g) => g.items.map((i) => i.id));
  assert.deepEqual(salesIds.sort(), ['cp_onboarding', 'cp_opportunities', 'cp_orders']);
  assert.equal(canRoleAccessExecutiveView('SAAS_SALES_B2B', 'cp_revenue'), false);
  assert.equal(canRoleAccessExecutiveView('SAAS_SALES_B2B', 'cp_demand_suppliers'), false);
  assert.equal(canRoleAccessExecutiveView('SAAS_SALES_B2B', 'cp_web_editor'), false);
  assert.equal(canPreviewCmsStudio('SAAS_SALES_B2B'), false);

  // 2. Admin Operativo / Soporte: solo Mesa de Soporte (L1 / L2 / SAAS_OPS)
  const opsNav = resolveExecutiveNavForRole('SAAS_OPS');
  assert.equal(opsNav.length, 1);
  assert.equal(opsNav[0].workspaceId, 'MESA_SOPORTE');
  assert.equal(canSaasRolePerform('SAAS_OPS', 'JIT_CONFIG_ASSIST'), true);
  assert.equal(canSaasRolePerform('SAAS_SUPPORT_L1', 'JIT_CONFIG_ASSIST'), false);

  // 3. Admin Corporativo / Dirección: Ingresos, Demanda/Proveedores y Mejora Continua (SIN costos/márgenes ni admin maestra)
  const dirNav = resolveExecutiveNavForRole('SAAS_CORPORATE_DIRECTOR');
  assert.equal(dirNav.length, 1);
  assert.equal(dirNav[0].workspaceId, 'DIRECCION_CORPORATIVA');
  assert.deepEqual(
    dirNav[0].items.map((i) => i.id).sort(),
    ['cp_demand_suppliers', 'cp_product_improvement', 'cp_revenue']
  );
  assert.equal(canRoleViewCostsAndMargins('SAAS_CORPORATE_DIRECTOR'), false);
  assert.equal(canRoleManageSuppliersAndCatalog('SAAS_CORPORATE_DIRECTOR'), false);
  assert.deepEqual(
    resolveAllowedBiDatasetsForRole('SAAS_CORPORATE_DIRECTOR', 'CONTROL').sort(),
    ['COMMERCIAL_RADAR', 'UX_FRICTION']
  );

  // 4. Superadmin General (SAAS_OWNER): único con llave maestra transversal y márgenes
  assert.equal(resolveExecutiveNavForRole('SAAS_OWNER').length, 4);
  assert.equal(canRoleViewCostsAndMargins('SAAS_OWNER'), true);
  assert.equal(canRoleManageSuppliersAndCatalog('SAAS_OWNER'), true);

  // Validación backend: SAAS_CORPORATE_DIRECTOR recibe dirección sin márgenes; SAAS_SALES_B2B bloqueado de CMS
  const db = buildFullDb();
  const dirSession = { rol: 'SAAS_CORPORATE_DIRECTOR', email: 'patricia.vega@esdcloud.io' };
  const dirOverview = getExecutiveDirectionOverviewRecord(db, dirSession);
  assert.equal(dirOverview.success, true);
  assert.equal(dirOverview.can_view_margins, false);
  assert.equal(dirOverview.kpis.margen_promedio_pct, null);
  assert.ok(dirOverview.product_demand_ranking.every((r) => r.margen_bruto_usd === null));

  const dirCatalog = getExecutiveCatalogAndSuppliersRecord(db, dirSession);
  assert.equal(dirCatalog.can_view_margins, false);
  assert.ok(dirCatalog.catalog.every((c) => c.costo_unitario_usd === null));

  const salesCms = getCmsStudioWorkspaceRecord(db, { rol: 'SAAS_SALES_B2B', email: 'sofia.ramirez@esdcloud.io' });
  assert.equal(salesCms.success, false);
  assert.ok(String(salesCms.error).includes('CMS_RBAC_DENIED'));

  // Zero Standing Access: SAAS_CORPORATE_DIRECTOR jamás entra al Tenant Plane
  assert.throws(
    () => assertTenantPlaneAccess(dirSession, db.tenants['TNT-ELECTRO-01'], db),
    (err: { statusCode?: number; code?: string }) =>
      err.statusCode === 403 && err.code === 'TENANT_PLANE_ISOLATION_DENIED'
  );
});

test('Ola C5.2 — Flujo Comercial consolidado: Sync de precios vivos, Checkout -> Pedido, Lead -> Pedido, Stock y FX EUR', () => {
  const db = buildFullDb();
  const owner = { rol: 'SAAS_OWNER', email: 'ernesto.quijada@electrotech-ems.com' };
  const sales = { rol: 'SAAS_SALES_B2B', email: 'sofia.ramirez@esdcloud.io' };

  // Actualizar precio del plan PRO_MULTI_SITE y verificar sincronización inmediata en MRR
  const planUpd = saveSaasPricingPlanRecord(db, owner, {
    plan_codigo: 'PRO_MULTI_SITE',
    nombre_comercial: 'Pro Multi-Site 2026',
    price_usd_monthly: 450,
    price_mxn_monthly: 8910,
    price_eur_monthly: 414,
    annual_discount_pct: 20,
    trial_days: 14,
    max_sites: 6,
    max_assets: 2000,
    max_users: 200,
    max_rtls_gateways: 20,
    ai_monthly_quota: 3000000,
  });
  assert.equal(planUpd.success, true);

  // Alta manual con cuotas reales del plan actualizado + activación con ciclo anual + add-on
  const created = createExecutiveTenantAccountRecord(db, {
    razon_social: 'Precision SMT León S.A.',
    admin_email: 'admin@precisionsmt.example',
    admin_nombre: 'Ing. Gabriel Rojas',
    plan_codigo: 'PRO_MULTI_SITE',
    pod_code: 'MX-BAJIO',
    trial_days: 14,
    currency_code: 'USD',
  });
  assert.equal(created.success, true);
  const newTenant = db.tenants[created.account.tenant_id];
  assert.equal(newTenant.entitlements.max_sites, 6);
  newTenant.entitlements.billing_cycle = 'ANNUAL';
  newTenant.entitlements.addons_entitled = ['ADDON_RTLS_IOT']; // +149 USD/mes
  const activated = updateExecutiveTenantAccountRecord(db, {
    tenant_id: newTenant.tenant_id,
    estado_suscripcion: 'ACTIVO',
  });
  // 450 * 0.8 (anual -20%) = 360 + 149 add-on = 509 USD MRR real
  assert.equal(activated.account.mrr_usd_estimado, 509);

  // Checkout comercial registra automáticamente pedido cerrado en el embudo
  const beforeOverview = getExecutiveDirectionOverviewRecord(db, owner);
  const checkoutOrder = recordCommercialCheckoutOrder(
    db,
    newTenant,
    { plan_codigo: 'PRO_MULTI_SITE', nombre_comercial: 'Pro Multi-Site 2026', prices_monthly: { USD: 450, MXN: 8910 } },
    { id_invoice: 'INV-C5-01', subtotal_minor_units: 92000 }, // 920 EUR = 1000 USD
    'EUR',
    'MONTHLY'
  );
  assert.equal(checkoutOrder.estado_pedido, 'CERRADO_GANADO');
  assert.equal(Math.round(convertCurrencyToUsd(920, 'EUR')), 1000);
  const afterOverview = getExecutiveDirectionOverviewRecord(db, owner);
  assert.equal(
    Number((afterOverview.kpis.pedidos_cerrados_usd - beforeOverview.kpis.pedidos_cerrados_usd).toFixed(2)),
    1000
  );

  // Conversión Lead B2B -> Pedido + rebaje único de stock físico al aprobar
  db.controlPlane.commercialLeads.unshift({
    id_solicitud: 'LEAD-C5-900',
    tenant_id: newTenant.tenant_id,
    razon_social: newTenant.razon_social,
    nombre_solucion: 'Kit Tapetes Bicapa S4.1',
    cantidad_estimada: 5,
    estado_crm: 'NUEVA',
  });
  const matItem = db.controlPlane.saasCommercialCatalog.find((c) => c.item_id === 'CAT-ESD-MATS01');
  const stockBefore = matItem.stock_referencia;
  const converted = convertCommercialLeadToOrderRecord(db, sales, {
    id_solicitud: 'LEAD-C5-900',
    item_id: 'CAT-ESD-MATS01',
    cantidad: 5,
    moneda: 'EUR',
  });
  assert.equal(converted.success, true);
  assert.equal(converted.order.source_lead_id, 'LEAD-C5-900');

  updateSaasCustomerOrderStatusRecord(db, sales, converted.order.order_id, 'APROBADO_CLIENTE');
  assert.equal(matItem.stock_referencia, stockBefore - 5);
  // Transición adicional a ENTREGADO no debe descontar stock dos veces
  updateSaasCustomerOrderStatusRecord(db, sales, converted.order.order_id, 'ENTREGADO');
  assert.equal(matItem.stock_referencia, stockBefore - 5);
});

test('Ola C5.3 — Consola Remota JIT 24h: Diagnóstico sanitizado vivo, Asistencia Config L2 auditada y Revocación en 1 clic', () => {
  const db = buildFullDb();
  const tenant = db.tenants['TNT-ELECTRO-01'];
  tenant.webhookDeliveries = [
    { id_delivery: 'DLV-FAIL-1', status: 'FAILED', http_status: 500, created_at: new Date().toISOString() },
  ];
  const clientAdmin = { email: 'carlos.mendoza@electrotech-ems.com', rol: 'CLIENT_ADMIN', tenant_id: tenant.tenant_id };
  const supportL2 = { email: 'marcos.delgado@esdcloud.io', rol: 'SAAS_SUPPORT_L2', tenant_id: tenant.tenant_id };

  // Sin Token JIT, soporte L2 está bloqueado del Tenant Plane
  assert.throws(
    () => assertTenantPlaneAccess(supportL2, tenant, db),
    (err: { code?: string }) => err.code === 'TENANT_PLANE_ISOLATION_DENIED'
  );

  // CLIENT_ADMIN emite Token JIT 24h con alcance CONFIG_ASSIST
  const granted = grantTenantSupportJitTokenRecord(db, tenant, clientAdmin, {
    access_scope: 'CONFIG_ASSIST',
    duration_hours: 4,
    reason: 'Diagnóstico remoto de fallos en webhooks y salud RTLS',
  });
  assert.equal(granted.success, true);
  const grantId = granted.grant.grant_id;

  // Con Token JIT activo, soporte L2 queda autorizado
  assert.doesNotThrow(() => assertTenantPlaneAccess(supportL2, tenant, db));

  // Ejecución READ_ONLY_DIAG devuelve telemetría real sanitizada
  const diagRes = executeSupportJitActionRecord(db, supportL2, {
    grant_id: grantId,
    action_code: 'READ_ONLY_DIAG',
    target_resource: 'webhooks_rtls',
    detail: 'Lectura diagnóstica sanitizada de webhooks y gateways RTLS',
  });
  assert.equal(diagRes.success, true);
  assert.ok(diagRes.diagnostic_snapshot);
  assert.equal(diagRes.diagnostic_snapshot.tenant_id, 'TNT-ELECTRO-01');
  assert.equal(diagRes.diagnostic_snapshot.webhooks_health.recent_failures, 1);

  // Ejecución CONFIG_ASSIST depura fallos de webhooks, registra diff antes/después y sella bitácora SHA-256 del tenant
  const assistRes = executeSupportJitActionRecord(db, supportL2, {
    grant_id: grantId,
    action_code: 'CONFIG_ASSIST',
    target_resource: 'webhook_queue',
    detail: 'Limpieza controlada de fallos de webhooks',
    remediation_code: 'RESET_WEBHOOK_FAILURES',
  });
  assert.equal(assistRes.success, true);
  assert.equal(assistRes.diagnostic_snapshot?.config_assist_diff?.before.failed_deliveries, 1);
  assert.equal(assistRes.diagnostic_snapshot?.config_assist_diff?.after.failed_deliveries, 0);
  assert.ok(tenant.auditLogs.some((ev) => ev.modulo === 'SOPORTE_JIT' && ev.accion === 'JIT_CONFIG_ASSIST' && Boolean(ev.record_hash)));

  // Revocación inmediata en 1 clic invalida el token al instante
  const revoked = revokeTenantSupportJitTokenRecord(db, tenant, clientAdmin, grantId);
  assert.equal(revoked.success, true);

  const blockedAfterRevoke = executeSupportJitActionRecord(db, supportL2, {
    grant_id: grantId,
    action_code: 'READ_ONLY_DIAG',
    target_resource: 'rtls',
    detail: 'Intento post-revocación',
  });
  assert.equal(blockedAfterRevoke.success, false);
  assert.ok(String(blockedAfterRevoke.error).includes('JIT_GRANT_REVOKED'));
  assert.throws(
    () => assertTenantPlaneAccess(supportL2, tenant, db),
    (err: { code?: string }) => err.code === 'TENANT_PLANE_ISOLATION_DENIED'
  );
});

test('Ola C5.4 — Torre Ejecutiva 100% Viva: Radar dinámico, Pain Heatmap CAPA, UX Friction con k >= 3 real y SLA proveedor', () => {
  const db = buildFullDb();
  const owner = { rol: 'SAAS_OWNER', email: 'ernesto.quijada@electrotech-ems.com' };

  // Crear 2 tenants adicionales reales para validar privacidad diferencial k >= 3 en vivo
  const t2 = createExecutiveTenantAccountRecord(db, {
    razon_social: 'ElectroMed Guadalajara',
    admin_email: 'admin@electromed.example',
    admin_nombre: 'Dra. Elena Ríos',
    plan_codigo: 'ENTERPRISE_AI',
    pod_code: 'MX-BAJIO',
  });
  const t3 = createExecutiveTenantAccountRecord(db, {
    razon_social: 'AeroAvionics Monterrey',
    admin_email: 'admin@aeroavionics.example',
    admin_nombre: 'Ing. Luis Peña',
    plan_codigo: 'PRO_MULTI_SITE',
    pod_code: 'MX-NORTE',
  });
  assert.equal(t2.success, true);
  assert.equal(t3.success, true);

  // 1. Customer Success Radar incluye inmediatamente todos los tenants vivos (cero lista estática)
  const liveRadar = computeLiveCustomerSuccessRadar(db);
  assert.equal(liveRadar.live_computed, true);
  const radarTenantIds = new Set(liveRadar.radar.map((r) => r.tenant_id));
  assert.ok(radarTenantIds.has('TNT-ELECTRO-01'));
  assert.ok(radarTenantIds.has(t2.account.tenant_id));
  assert.ok(radarTenantIds.has(t3.account.tenant_id));

  // 2. Pain Heatmap CAPA aplica k >= 3 real con Blind HMAC
  const sampleTicket = {
    id_ticket: 'TKT-LIVE-1',
    id_activo: 'ION-01',
    tipo_activo: 'IONIZADOR',
    causa_raiz_categoria: 'DERIVA_VOLTAJE_OFFSET',
    estado: 'ABIERTO',
  };
  db.tenants['TNT-ELECTRO-01'].tickets.push({ ...sampleTicket, id_ticket: 'TKT-LIVE-T1' });
  db.tenants[t2.account.tenant_id].tickets.push({ ...sampleTicket, id_ticket: 'TKT-LIVE-T2' });

  // Con solo 2 tenants distintos, el cluster DEBE suprimirse bajo k = 3
  const heat2 = computeLiveGlobalPainHeatmap(db, 3);
  assert.equal(
    heat2.clusters.some((c) => c.etiqueta_canonica.includes('DERIVA VOLTAJE OFFSET')),
    false
  );
  assert.ok(heat2.suppressed_below_k >= 1);

  // Al ocurrir en un 3er tenant distinto, el cluster supera k >= 3 y aparece en vivo
  db.tenants[t3.account.tenant_id].tickets.push({ ...sampleTicket, id_ticket: 'TKT-LIVE-T3' });
  const heat3 = computeLiveGlobalPainHeatmap(db, 3);
  const ionCluster = heat3.clusters.find((c) => c.etiqueta_canonica.includes('DERIVA VOLTAJE OFFSET'));
  assert.ok(ionCluster);
  assert.equal(ionCluster.conteo_clientes_unicos, 3);
  assert.equal(ionCluster.frecuencia_eventos, 3);

  // 3. Mejora Continua UX Friction: mismo tenant repetido NO sube distinct_tenants; 3 tenants distintos sí superan k >= 3
  db.controlPlane.uxFrictionClusters = [];
  for (let i = 0; i < 4; i++) {
    recordAnonymizedUxFrictionSignal(db, {
      modulo: 'capa',
      componente: 'AI Quality Gatekeeper',
      event_type: 'CAPA_GATEKEEPER_BLOCK',
      tenant_id: 'TNT-ELECTRO-01',
    });
  }
  const uxBefore = buildUxFrictionDashboardRecord(db, 3);
  assert.equal(uxBefore.clusters.length, 0);
  assert.equal(uxBefore.suppressed_below_k, 1);

  recordAnonymizedUxFrictionSignal(db, {
    modulo: 'capa',
    componente: 'AI Quality Gatekeeper',
    event_type: 'CAPA_GATEKEEPER_BLOCK',
    tenant_id: t2.account.tenant_id,
  });
  recordAnonymizedUxFrictionSignal(db, {
    modulo: 'capa',
    componente: 'AI Quality Gatekeeper',
    event_type: 'CAPA_GATEKEEPER_BLOCK',
    tenant_id: t3.account.tenant_id,
  });
  const uxAfter = buildUxFrictionDashboardRecord(db, 3);
  assert.equal(uxAfter.clusters.length, 1);
  assert.equal(uxAfter.clusters[0].distinct_tenants, 3);
  assert.equal(uxAfter.clusters[0].total_eventos, 6);

  // 4. SLA de proveedor calculado en vivo sobre pedidos entregados/cerrados vs cancelados
  const ordOk = saveSaasCustomerOrderRecord(db, owner, {
    tenant_id: 'TNT-ELECTRO-01',
    item_id: 'CAT-ESD-MATS01',
    cantidad: 2,
    moneda: 'USD',
  });
  const ordCancel = saveSaasCustomerOrderRecord(db, owner, {
    tenant_id: 'TNT-ELECTRO-01',
    item_id: 'CAT-ESD-MATS01',
    cantidad: 1,
    moneda: 'USD',
  });
  updateSaasCustomerOrderStatusRecord(db, owner, ordOk.order.order_id, 'ENTREGADO');
  updateSaasCustomerOrderStatusRecord(db, owner, ordCancel.order.order_id, 'CANCELADO');
  const overview = getExecutiveDirectionOverviewRecord(db, owner);
  const supEsd = overview.suppliers_summary.find((s) => s.supplier_id === 'SUP-ESD-02');
  assert.ok(supEsd);
  assert.equal(supEsd.sla_cumplimiento_pct, 50); // 1 entregado / (1 entregado + 1 cancelado)
});
