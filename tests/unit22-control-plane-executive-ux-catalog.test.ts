import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  EXECUTIVE_CONTROL_PLANE_CATALOG,
  canRoleAccessExecutiveView,
  canRoleManagePricingPlansOnly,
  canRoleManageSuppliersAndCatalog,
  canRoleViewCostsAndMargins,
  computeGrossMarginPct,
  computeOrderEconomics,
  resolveExecutiveNavForRole,
  stripSensitiveCostFieldsForRole,
  stripSensitiveOrderMarginForRole,
} from '../src/domain/services/ControlPlaneExecutiveService.ts';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureOla5ControlPlaneState } from '../cloud-simulator-api/ola5Sprint1Engine.mjs';
import { ensureOla5Sprint4State } from '../cloud-simulator-api/ola5Sprint4Engine.mjs';
import {
  createExecutiveTenantAccountRecord,
  ensureControlPlaneExecutiveState,
  getExecutiveCatalogAndSuppliersRecord,
  getExecutiveCustomerOrdersRecord,
  getExecutiveDirectionOverviewRecord,
  getExecutiveOnboardingAccountsRecord,
  saveSaasCommercialCatalogItemRecord,
  saveSaasCustomerOrderRecord,
  saveSaasSupplierRecord,
  updateExecutiveTenantAccountRecord,
  updateSaasCustomerOrderStatusRecord,
} from '../cloud-simulator-api/controlPlaneExecutiveEngine.mjs';

const ROOT = process.cwd();

function buildFreshDb() {
  const db = createInitialDatabase();
  ensureOla5ControlPlaneState(db);
  ensureOla5Sprint4State(db);
  ensureControlPlaneExecutiveState(db);
  return db;
}

test('SQL Migration 012 crea las 6 tablas ejecutivas/No-Code y aplica FORCE RLS en dynamic_workflow_records', () => {
  const sqlPath = path.join(ROOT, 'database', 'migrations', '012_control_plane_executive_nocode_catalog.sql');
  assert.equal(fs.existsSync(sqlPath), true, 'Debe existir la migración 012');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  for (const tableName of [
    'saas_control.saas_suppliers',
    'saas_control.saas_commercial_catalog',
    'saas_control.saas_customer_orders',
    'saas_control.platform_module_registry',
    'saas_control.dynamic_workflow_modules',
    'public.dynamic_workflow_records',
  ]) {
    assert.ok(sql.includes(tableName), `Migración 012 debe definir ${tableName}`);
  }

  assert.ok(sql.includes('ENABLE ROW LEVEL SECURITY'), 'Debe habilitar RLS');
  assert.ok(sql.includes('FORCE ROW LEVEL SECURITY'), 'Debe forzar RLS en registros de módulos dinámicos');
});

test('Menú lateral ejecutivo en 4 Espacios de Negocio respeta RBAC departamental y Glosario sin tecnicismos', () => {
  assert.equal(EXECUTIVE_CONTROL_PLANE_CATALOG.length, 4);
  assert.deepEqual(
    EXECUTIVE_CONTROL_PLANE_CATALOG.map((g) => g.label),
    ['Comercial y Clientes', 'Mesa de Soporte', 'Dirección Corporativa', 'Administración Maestra']
  );

  const allLabels = EXECUTIVE_CONTROL_PLANE_CATALOG.flatMap((g) => g.items.map((i) => i.label));
  for (const forbiddenJargon of [
    'Radar Comercial B2B Dual',
    'Fricción UX (Zero-PII)',
    'Helpdesk Regional & JIT',
    'IA Multi-Modelo (Capa 1)',
  ]) {
    assert.equal(allLabels.includes(forbiddenJargon), false, `No debe existir jerga técnica: ${forbiddenJargon}`);
  }

  const ownerNav = resolveExecutiveNavForRole('SAAS_OWNER');
  assert.equal(ownerNav.length, 4);
  assert.equal(ownerNav.flatMap((g) => g.items).length, 14);

  const salesNav = resolveExecutiveNavForRole('SAAS_SALES_B2B');
  const salesIds = salesNav.flatMap((g) => g.items.map((i) => i.id));
  assert.ok(salesIds.includes('cp_onboarding'));
  assert.ok(salesIds.includes('cp_opportunities'));
  assert.ok(salesIds.includes('cp_orders'));
  // Ola C5: SAAS_SALES_B2B aislado de Dirección Corporativa y CMS
  assert.equal(salesIds.includes('cp_revenue'), false);
  assert.equal(salesIds.includes('cp_demand_suppliers'), false);
  assert.equal(salesIds.includes('cp_web_editor'), false);
  assert.equal(salesIds.includes('cp_internal_team'), false);
  assert.equal(salesIds.includes('cp_rules_ai'), false);
  assert.equal(salesIds.includes('cp_support_inbox'), false);

  const corpDirNav = resolveExecutiveNavForRole('SAAS_CORPORATE_DIRECTOR');
  const corpDirIds = corpDirNav.flatMap((g) => g.items.map((i) => i.id));
  assert.deepEqual(corpDirIds.sort(), ['cp_demand_suppliers', 'cp_product_improvement', 'cp_revenue']);

  const mktNav = resolveExecutiveNavForRole('SAAS_MARKETING_GROWTH');
  const mktIds = mktNav.flatMap((g) => g.items.map((i) => i.id));
  assert.deepEqual(mktIds.sort(), ['cp_master_catalog', 'cp_web_editor']);

  const supportNav = resolveExecutiveNavForRole('SAAS_SUPPORT_L1');
  assert.equal(supportNav.length, 1);
  assert.equal(supportNav[0].workspaceId, 'MESA_SOPORTE');

  const productNav = resolveExecutiveNavForRole('SAAS_PRODUCT_ANALYST');
  assert.deepEqual(
    productNav.flatMap((g) => g.items.map((i) => i.id)),
    ['cp_product_improvement']
  );

  // Aislamiento estricto Tenant vs Control Plane
  assert.equal(resolveExecutiveNavForRole('CLIENT_ADMIN').length, 0);
  assert.equal(canRoleAccessExecutiveView('CLIENT_ADMIN', 'cp_onboarding'), false);
});

test('Decisión 2 del PO: costos de proveedores y márgenes son EXCLUSIVOS de SAAS_OWNER (nulos para Sales y Marketing)', () => {
  assert.equal(canRoleViewCostsAndMargins('SAAS_OWNER'), true);
  assert.equal(canRoleManageSuppliersAndCatalog('SAAS_OWNER'), true);
  assert.equal(canRoleViewCostsAndMargins('SAAS_SALES_B2B'), false);
  assert.equal(canRoleViewCostsAndMargins('SAAS_MARKETING_GROWTH'), false);
  assert.equal(canRoleManagePricingPlansOnly('SAAS_MARKETING_GROWTH'), true);

  assert.equal(computeGrossMarginPct(200, 500), 60);
  const econ = computeOrderEconomics({
    item: { costo_unitario_usd: 150, precio_lista_usd: 300, precio_lista_mxn: 6000 },
    cantidad: 3,
    moneda: 'USD',
  });
  assert.equal(econ.subtotal, 900);
  assert.equal(econ.margen_estimado_usd, 450);

  const db = buildFreshDb();
  const ownerSession = { rol: 'SAAS_OWNER', email: 'owner@esdcloud.io' };
  const salesSession = { rol: 'SAAS_SALES_B2B', email: 'sofia.ramirez@esdcloud.io' };
  const mktSession = { rol: 'SAAS_MARKETING_GROWTH', email: 'camila.mkt@esdcloud.io' };

  const ownerCat = getExecutiveCatalogAndSuppliersRecord(db, ownerSession);
  assert.equal(ownerCat.can_view_margins, true);
  assert.equal(ownerCat.can_manage_suppliers, true);
  assert.ok(ownerCat.catalog.every((c) => typeof c.costo_unitario_usd === 'number' && typeof c.margen_estimado_pct === 'number'));

  const salesCat = getExecutiveCatalogAndSuppliersRecord(db, salesSession);
  assert.equal(salesCat.can_view_margins, false);
  assert.equal(salesCat.can_manage_suppliers, false);
  assert.ok(salesCat.catalog.every((c) => c.costo_unitario_usd === null && c.margen_estimado_pct === null));

  const mktCat = getExecutiveCatalogAndSuppliersRecord(db, mktSession);
  assert.equal(mktCat.can_view_margins, false);
  assert.equal(mktCat.suppliers.length, 0);
  assert.ok(mktCat.catalog.every((c) => c.costo_unitario_usd === null && c.margen_estimado_pct === null));

  // Sales y Marketing bloqueados para editar proveedores o catálogo maestro
  const blockedSup = saveSaasSupplierRecord(db, salesSession, { nombre_comercial: 'No Autorizado' });
  assert.equal(blockedSup.success, false);
  assert.ok(String(blockedSup.error).includes('SUPPLIER_OWNER_ONLY'));

  const blockedCat = saveSaasCommercialCatalogItemRecord(db, mktSession, { sku: 'X-1', nombre: 'Blocked' });
  assert.equal(blockedCat.success, false);
  assert.ok(String(blockedCat.error).includes('CATALOG_OWNER_ONLY'));

  // Strip helpers puros
  const strippedItem = stripSensitiveCostFieldsForRole(ownerCat.catalog[0], 'SAAS_SALES_B2B');
  assert.equal(strippedItem.costo_unitario_usd, null);
  const ownerOrders = getExecutiveCustomerOrdersRecord(db, ownerSession);
  assert.ok(ownerOrders.orders.every((o) => typeof o.margen_estimado === 'number'));
  const strippedOrder = stripSensitiveOrderMarginForRole(ownerOrders.orders[0], 'SAAS_SALES_B2B');
  assert.equal(strippedOrder.margen_estimado, null);
});

test('Altas y Accesos: alta de empresa en trial, extensión +14d, cambio de plan y checklist de puesta en marcha', () => {
  const db = buildFreshDb();
  const before = getExecutiveOnboardingAccountsRecord(db);
  const initialCount = before.accounts.length;

  const created = createExecutiveTenantAccountRecord(db, {
    razon_social: 'Electrónica Automotriz Querétaro S.A.',
    admin_email: 'calidad@eaq.example',
    admin_nombre: 'Ing. Roberto Díaz',
    plan_codigo: 'ENTERPRISE_AI',
    pod_code: 'MX-BAJIO',
    trial_days: 21,
    currency_code: 'USD',
  });
  assert.equal(created.success, true);
  assert.equal(created.account.estado_suscripcion, 'TRIAL');
  assert.equal(created.account.plan_codigo, 'ENTERPRISE_AI');
  assert.equal(created.account.onboarding_progress_pct, 25);

  const afterCreate = getExecutiveOnboardingAccountsRecord(db);
  assert.equal(afterCreate.accounts.length, initialCount + 1);

  const updated = updateExecutiveTenantAccountRecord(db, {
    tenant_id: created.account.tenant_id,
    extend_trial_days: 14,
    onboarding_checklist: { sso_configurado: true, sops_cargados: true, primera_auditoria: true },
  });
  assert.equal(updated.success, true);
  assert.equal(updated.account.onboarding_progress_pct, 100);

  const activated = updateExecutiveTenantAccountRecord(db, {
    tenant_id: created.account.tenant_id,
    estado_suscripcion: 'ACTIVO',
  });
  assert.equal(activated.success, true);
  assert.equal(activated.account.estado_suscripcion, 'ACTIVO');
  assert.ok(activated.account.mrr_usd_estimado > 0);
});

test('Pedidos, Proveedores, Catálogo y Dirección Corporativa recalculan MRR/ARR, ranking y márgenes por rol', () => {
  const db = buildFreshDb();
  const ownerSession = { rol: 'SAAS_OWNER', email: 'owner@esdcloud.io' };
  const salesSession = { rol: 'SAAS_SALES_B2B', email: 'sofia.ramirez@esdcloud.io' };

  const supRes = saveSaasSupplierRecord(db, ownerSession, {
    nombre_comercial: 'Antistatic Pro Supply MX',
    categoria_principal: 'CONSUMIBLES_ESD',
    pais_region: 'MX-NORTE',
    contacto_nombre: 'Ing. Alma Vega',
    contacto_email: 'ventas@antistaticpro.example',
    lead_time_dias: 2,
    sla_cumplimiento_pct: 99.5,
  });
  assert.equal(supRes.success, true);

  const itemRes = saveSaasCommercialCatalogItemRecord(db, ownerSession, {
    sku: 'ESD-HEEL-100PK',
    nombre: 'Pack 100 Taloneras Conductivas S20.20',
    tipo_item: 'CONSUMIBLE_ESD',
    supplier_id: supRes.supplier.supplier_id,
    costo_unitario_usd: 100,
    precio_lista_usd: 250,
    precio_lista_mxn: 4950,
    stock_referencia: 60,
  });
  assert.equal(itemRes.success, true);
  assert.equal(itemRes.item.margen_estimado_pct, 60);

  const ordRes = saveSaasCustomerOrderRecord(db, salesSession, {
    tenant_id: 'TNT-ELECTRO-01',
    item_id: itemRes.item.item_id,
    cantidad: 5,
    moneda: 'USD',
    notas_comerciales: 'Reabasto urgente línea SMT-02',
  });
  assert.equal(ordRes.success, true);
  assert.equal(ordRes.order.subtotal, 1250);
  // Sales no ve margen
  assert.equal(ordRes.order.margen_estimado, null);

  const closedRes = updateSaasCustomerOrderStatusRecord(db, ownerSession, ordRes.order.order_id, 'CERRADO_GANADO');
  assert.equal(closedRes.success, true);
  assert.equal(closedRes.order.estado_pedido, 'CERRADO_GANADO');
  // Owner sí ve margen exacto: (250 - 100) * 5 = 750 USD
  assert.equal(closedRes.order.margen_estimado, 750);

  const ownerOverview = getExecutiveDirectionOverviewRecord(db, ownerSession);
  assert.equal(ownerOverview.can_view_margins, true);
  assert.ok(ownerOverview.kpis.mrr_usd > 0);
  assert.equal(ownerOverview.kpis.arr_usd, Number((ownerOverview.kpis.mrr_usd * 12).toFixed(2)));
  assert.ok(typeof ownerOverview.kpis.margen_promedio_pct === 'number');
  assert.ok(ownerOverview.product_demand_ranking.some((r) => r.sku === 'ESD-HEEL-100PK' && r.margen_bruto_usd === 750));

  const salesOverview = getExecutiveDirectionOverviewRecord(db, salesSession);
  assert.equal(salesOverview.can_view_margins, false);
  assert.equal(salesOverview.kpis.margen_promedio_pct, null);
  assert.ok(salesOverview.product_demand_ranking.every((r) => r.margen_bruto_usd === null && r.margen_pct === null));
});

test('Arquitectura Frontend Sprint A: App.tsx elimina barra horizontal técnica y vistas ejecutivas usan 0 <select> nativos', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'frontend-react', 'src', 'App.tsx'), 'utf8');
  assert.ok(appSrc.includes('resolveExecutiveNavForRole'), 'App.tsx debe construir navegación ejecutiva por rol');
  assert.equal(appSrc.includes('ControlPlaneSubTabKey'), false, 'App.tsx no debe mantener la barra horizontal técnica');
  assert.equal(appSrc.includes('Radar Comercial B2B Dual'), false, 'App.tsx no debe renderizar etiqueta técnica antigua');

  const execDir = path.join(ROOT, 'frontend-react', 'src', 'features', 'executive');
  for (const file of ['CommercialWorkspaceViews.tsx', 'CorporateDirectionViews.tsx', 'MasterCatalogSuppliersView.tsx']) {
    const content = fs.readFileSync(path.join(execDir, file), 'utf8');
    assert.equal(/<select[\s>]/i.test(content), false, `${file} no debe contener <select> nativos`);
  }
});
