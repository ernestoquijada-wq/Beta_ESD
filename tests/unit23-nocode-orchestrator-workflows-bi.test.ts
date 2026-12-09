import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  canRoleTransitionWorkflowState,
  computeDisabledModuleKeysForContext,
  evaluateWorkflowAutomationRules,
  resolveEffectiveModuleState,
  toBiDatasetKeyForWorkflow,
  validateDynamicWorkflowDefinition,
} from '../src/domain/services/NoCodeOrchestratorService.ts';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureOla5ControlPlaneState } from '../cloud-simulator-api/ola5Sprint1Engine.mjs';
import { ensureOla5Sprint2State, executeBiCanvasQueryForContext, getBiCanvasWorkspaceForContext } from '../cloud-simulator-api/ola5Sprint2Engine.mjs';
import { ensureOla5Sprint4State } from '../cloud-simulator-api/ola5Sprint4Engine.mjs';
import { createExecutiveTenantAccountRecord, ensureControlPlaneExecutiveState } from '../cloud-simulator-api/controlPlaneExecutiveEngine.mjs';
import {
  createDynamicWorkflowRecordForTenant,
  ensureNoCodeOrchestratorState,
  getNoCodeRuntimeWorkspaceRecord,
  listDynamicWorkflowRecordsForTenant,
  saveDynamicWorkflowModuleRecord,
  savePlatformModuleRegistryEntryRecord,
  setPlatformModuleTenantOverrideRecord,
  transitionDynamicWorkflowRecordForTenant,
} from '../cloud-simulator-api/noCodeOrchestratorEngine.mjs';

const ROOT = process.cwd();

function buildFreshDb() {
  const db = createInitialDatabase();
  ensureOla5ControlPlaneState(db);
  ensureOla5Sprint2State(db);
  ensureOla5Sprint4State(db);
  ensureControlPlaneExecutiveState(db);
  ensureNoCodeOrchestratorState(db);
  return db;
}

test('Interruptor Maestro de Módulos: precedencia en cascada (Override Cliente > Plan Comercial > Global)', () => {
  const db = buildFreshDb();
  const owner = { rol: 'SAAS_OWNER', email: 'owner@esdcloud.io' };
  const sales = { rol: 'SAAS_SALES_B2B', email: 'sofia.ramirez@esdcloud.io' };
  const tenant = db.tenants['TNT-ELECTRO-01'];

  // Solo SAAS_OWNER puede mutar interruptores
  const denied = savePlatformModuleRegistryEntryRecord(db, sales, { module_key: 'rtls', enabled_global: false });
  assert.equal(denied.success, false);
  assert.ok(String(denied.error).includes('NOCODE_OWNER_ONLY'));

  // RTLS está OFF en STARTER_EPA y ON en PRO_MULTI_SITE
  const rtlsEntry = db.controlPlane.platformModuleRegistry.find((m) => m.module_key === 'rtls');
  assert.ok(rtlsEntry);

  const starterEff = resolveEffectiveModuleState(rtlsEntry, 'STARTER_EPA', 'TNT-OTHER');
  assert.equal(starterEff.enabled, false);
  assert.equal(starterEff.source, 'PLAN_ENTITLEMENT');

  const proEff = resolveEffectiveModuleState(rtlsEntry, 'PRO_MULTI_SITE', 'TNT-OTHER');
  assert.equal(proEff.enabled, true);
  assert.equal(proEff.source, 'PLAN_ENTITLEMENT');

  // Override por empresa supera al plan (forzar ON a un Starter o OFF a un Enterprise)
  const ovRes = setPlatformModuleTenantOverrideRecord(db, owner, {
    module_key: 'rtls',
    tenant_id: tenant.tenant_id,
    enabled: false,
  });
  assert.equal(ovRes.success, true);

  const overriddenEff = resolveEffectiveModuleState(ovRes.entry, 'ENTERPRISE_AI', tenant.tenant_id);
  assert.equal(overriddenEff.enabled, false);
  assert.equal(overriddenEff.source, 'TENANT_OVERRIDE');

  const disabledSet = computeDisabledModuleKeysForContext({
    registry: db.controlPlane.platformModuleRegistry,
    plane: 'TENANT',
    planCode: 'ENTERPRISE_AI',
    tenantId: tenant.tenant_id,
  });
  assert.equal(disabledSet.has('rtls'), true);

  // Limpiar override (null) vuelve a heredar política del plan
  const resetRes = setPlatformModuleTenantOverrideRecord(db, owner, {
    module_key: 'rtls',
    tenant_id: tenant.tenant_id,
    enabled: null,
  });
  assert.equal(resetRes.success, true);
  const restoredEff = resolveEffectiveModuleState(resetRes.entry, 'ENTERPRISE_AI', tenant.tenant_id);
  assert.equal(restoredEff.enabled, true);
  assert.equal(restoredEff.source, 'PLAN_ENTITLEMENT');
});

test('Constructor Visual No-Code: valida definiciones y publica módulos con los 10 tipos de campo y automatizaciones', () => {
  const invalidCheck = validateDynamicWorkflowDefinition({
    nombre_ejecutivo: 'OK Nombre',
    fields_schema_json: [],
    workflow_states_json: [],
  });
  assert.equal(invalidCheck.valid, false);
  assert.ok(invalidCheck.errors.length >= 2);

  const db = buildFreshDb();
  const owner = { rol: 'SAAS_OWNER', email: 'owner@esdcloud.io' };
  const clientAdmin = { rol: 'CLIENT_ADMIN', email: 'carlos.mendoza@electrotech-ems.com' };

  const blocked = saveDynamicWorkflowModuleRecord(db, clientAdmin, { nombre_ejecutivo: 'Intento Cliente' });
  assert.equal(blocked.success, false);

  const saved = saveDynamicWorkflowModuleRecord(db, owner, {
    nombre_ejecutivo: 'Control de Cambios de Ingeniería (ECN)',
    descripcion: 'Aprobación de cambios en estaciones EPA con verificación científica.',
    target_plane: 'TENANT',
    expose_in_bi_canvas: true,
    enabled_plans_json: ['PRO_MULTI_SITE', 'ENTERPRISE_AI'],
    fields_schema_json: [
      { field_key: 'activo', label: 'Estación Afectada', field_type: 'ASSET_REF', required: true },
      { field_key: 'nodo', label: 'Línea / Celda', field_type: 'ORG_NODE_REF', required: false },
      { field_key: 'resistencia_ohm', label: 'Resistencia Medida', field_type: 'SCIENTIFIC_READING', required: true },
      { field_key: 'foto_cambio', label: 'Foto Antes/Después', field_type: 'PHOTO_EVIDENCE', required: false },
      { field_key: 'fecha_impl', label: 'Fecha Implementación', field_type: 'DATE', required: true },
    ],
    workflow_states_json: [
      { state_key: 'PROPUESTO', label: 'Propuesto', responsible_role: 'ANY', allowed_transitions: ['EN_PRUEBA'] },
      { state_key: 'EN_PRUEBA', label: 'En Prueba', responsible_role: 'SUPERVISOR', allowed_transitions: ['APROBADO', 'RECHAZADO'] },
      { state_key: 'APROBADO', label: 'Aprobado', responsible_role: 'CLIENT_ADMIN', allowed_transitions: [], is_final: true },
      { state_key: 'RECHAZADO', label: 'Rechazado', responsible_role: 'SUPERVISOR', allowed_transitions: ['PROPUESTO'] },
    ],
    automation_rules_json: [
      {
        rule_id: 'R-ECN-THRESH',
        trigger: 'ON_FIELD_THRESHOLD',
        condition_field: 'resistencia_ohm',
        condition_operator: 'GT',
        condition_value: '1e9',
        action: 'CREATE_CAPA_TICKET',
        action_message: 'Resistencia ECN superó 1e9 Ω',
      },
    ],
  });

  assert.equal(saved.success, true);
  assert.equal(saved.module.slug, 'control_de_cambios_de_ingenieria_ecn');
  assert.equal(saved.module.version_num, 1);

  const matched = evaluateWorkflowAutomationRules({
    moduleDef: saved.module,
    trigger: 'ON_FIELD_THRESHOLD',
    formData: { resistencia_ohm: 3.2e10 },
  });
  assert.equal(matched.length, 1);
  assert.equal(matched[0].action, 'CREATE_CAPA_TICKET');
});

test('Ejecución en Vivo bajo Módulos Corporativos: dispara CAPA, alertas, leads B2B y aplica FORCE RLS cross-tenant', () => {
  const db = buildFreshDb();
  const tenantA = db.tenants['TNT-ELECTRO-01'];
  const supervisorA = { rol: 'SUPERVISOR', email: 'ana.gomez@electrotech-ems.com', id_planta: 'PLT-GDL-01' };
  const auditorA = { rol: 'AUDITOR', email: 'auditor@electrotech-ems.com', id_planta: 'PLT-GDL-01' };
  const adminA = { rol: 'CLIENT_ADMIN', email: 'carlos.mendoza@electrotech-ems.com', id_planta: 'GLOBAL' };

  // Crear segundo tenant B para comprobar aislamiento estricto FORCE RLS
  const tenantBRes = createExecutiveTenantAccountRecord(db, {
    razon_social: 'Industrias Beta Aisladas S.A.',
    admin_email: 'admin@beta-aislada.example',
    admin_nombre: 'Admin Beta',
    plan_codigo: 'ENTERPRISE_AI',
    pod_code: 'MX-NORTE',
  });
  assert.equal(tenantBRes.success, true);
  const tenantB = db.tenants[tenantBRes.account.tenant_id];
  const adminB = { rol: 'CLIENT_ADMIN', email: 'admin@beta-aislada.example', id_planta: 'GLOBAL' };

  const initialTicketsA = tenantA.tickets.length;
  const initialNotifsA = tenantA.notificaciones.length;
  const initialLeads = db.controlPlane.commercialLeads.length;

  // 1. Crear registro en Calibración Externa con lectura > 1e9 -> dispara CREATE_CAPA_TICKET + DISPATCH_WEBHOOK
  const calCreated = createDynamicWorkflowRecordForTenant(db, tenantA, supervisorA, {
    workflow_module_id: 'DYN-MOD-CALEXT',
    form_data_json: {
      equipo_ref: 'ESD-0001',
      nodo_area: 'NOD-AREA-SMT',
      laboratorio: 'Metrología NIST Bajío',
      lectura_post: 2.5e10,
      fecha_entrega: '2026-12-10',
      notas: 'Lectura crítica fuera de especificación',
    },
  });
  assert.equal(calCreated.success, true);
  assert.ok(calCreated.automations_fired >= 2);
  assert.equal(tenantA.tickets.length, initialTicketsA + 1, 'Debe haber creado 1 ticket CAPA real');

  // 2. Validar bloqueo de rol en transición y avance válido hacia RECHAZADO -> dispara SEND_SHIFT_ALERT
  const moveLab = transitionDynamicWorkflowRecordForTenant(db, tenantA, adminA, {
    record_id: calCreated.record.record_id,
    to_state: 'EN_LABORATORIO',
  });
  assert.equal(moveLab.success, true);

  const deniedAuditor = transitionDynamicWorkflowRecordForTenant(db, tenantA, auditorA, {
    record_id: calCreated.record.record_id,
    to_state: 'RECHAZADO',
  });
  assert.equal(deniedAuditor.success, false);
  assert.ok(String(deniedAuditor.error).includes('ROLE_TRANSITION_DENIED'));

  const rejectOk = transitionDynamicWorkflowRecordForTenant(db, tenantA, supervisorA, {
    record_id: calCreated.record.record_id,
    to_state: 'RECHAZADO',
    comment: 'No cumple ANSI/ESD S20.20',
  });
  assert.equal(rejectOk.success, true);
  assert.equal(tenantA.notificaciones.length, initialNotifsA + 1, 'Debe haber enviado alerta real al turno');

  // 3. Crear registro en Solicitud de Muestras -> dispara NOTIFY_SALES_OPPORTUNITY
  const sampleCreated = createDynamicWorkflowRecordForTenant(db, tenantA, supervisorA, {
    workflow_module_id: 'DYN-MOD-MUESTRAS',
    form_data_json: {
      material: 'Tapete Bicapa S4.1',
      cantidad: 4,
      fecha_requerida: '2026-12-12',
    },
  });
  assert.equal(sampleCreated.success, true);
  assert.equal(db.controlPlane.commercialLeads.length, initialLeads + 1, 'Debe haber notificado oportunidad B2B real');

  // 4. FORCE RLS Cross-Tenant: Tenant B ve 0 registros de Tenant A y NO puede transicionar el registro de A
  const listA = listDynamicWorkflowRecordsForTenant(db, tenantA, adminA, 'DYN-MOD-CALEXT');
  const listB = listDynamicWorkflowRecordsForTenant(db, tenantB, adminB, 'DYN-MOD-CALEXT');
  assert.ok(listA.records.length >= 3);
  assert.equal(listB.records.length, 0, 'Tenant B jamás debe ver registros de Tenant A');

  const crossTenantAttack = transitionDynamicWorkflowRecordForTenant(db, tenantB, adminB, {
    record_id: calCreated.record.record_id,
    to_state: 'SOLICITADO',
  });
  assert.equal(crossTenantAttack.success, false);
  assert.ok(String(crossTenantAttack.error).includes('FORCE_RLS_VIOLATION'));

  // Helper puro de validación de transición
  const calMod = db.controlPlane.dynamicWorkflowModules.find((m) => m.workflow_module_id === 'DYN-MOD-CALEXT');
  assert.equal(
    canRoleTransitionWorkflowState({
      moduleDef: calMod,
      fromStateKey: 'VALIDADO',
      toStateKey: 'SOLICITADO',
      role: 'CLIENT_ADMIN',
    }).allowed,
    false
  );
});

test('Auto-Exposición en BI Canvas 360°: módulos No-Code publicados aparecen como datasets consultables sin SQL', () => {
  const db = buildFreshDb();
  const tenant = db.tenants['TNT-ELECTRO-01'];
  const adminSession = { rol: 'CLIENT_ADMIN', email: 'carlos.mendoza@electrotech-ems.com' };
  const ownerSession = { rol: 'SAAS_OWNER', email: 'owner@esdcloud.io' };

  const expectedKey = toBiDatasetKeyForWorkflow('calibracion_externa');
  assert.equal(expectedKey, 'DYN_CALIBRACION_EXTERNA');

  const wsTenant = getBiCanvasWorkspaceForContext(db, tenant, adminSession, 'TENANT');
  assert.equal(wsTenant.success, true);
  assert.ok(wsTenant.allowed_datasets.includes(expectedKey), 'BI Canvas Tenant debe auto-exponer DYN_CALIBRACION_EXTERNA');
  assert.ok(wsTenant.dynamic_dataset_labels[expectedKey]?.includes('Calibración Externa'));

  const queryRes = executeBiCanvasQueryForContext(db, tenant, adminSession, {
    plane_scope: 'TENANT',
    dataset: expectedKey,
    metric: 'COUNT',
    row_dimension: 'ORG_NODE',
    col_dimension: 'COMPONENT',
    standard_pack_filter: 'ALL',
  });
  assert.equal(queryRes.success, true);
  assert.ok(queryRes.total_records >= 2);
  assert.ok(queryRes.row_keys.length >= 1);
  assert.ok(queryRes.col_keys.length >= 1);

  // Runtime workspace devuelve módulos efectivos y dinámicos para el cliente
  const rtTenant = getNoCodeRuntimeWorkspaceRecord(db, tenant, adminSession);
  assert.equal(rtTenant.success, true);
  assert.ok(rtTenant.dynamic_modules.some((m) => m.slug === 'calibracion_externa'));

  // Control Plane BI también puede consultar datasets No-Code
  const wsControl = getBiCanvasWorkspaceForContext(db, tenant, ownerSession, 'CONTROL');
  assert.ok(wsControl.allowed_datasets.includes(expectedKey));
});

test('Arquitectura Frontend Sprint B: 0 <select> nativos, Módulos Corporativos en App.tsx y lenguaje ejecutivo en Soporte', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'frontend-react', 'src', 'App.tsx'), 'utf8');
  assert.ok(appSrc.includes('Módulos Corporativos'), 'App.tsx debe renderizar el grupo Módulos Corporativos');
  assert.ok(appSrc.includes('DynamicWorkflowRunnerView'), 'App.tsx debe montar DynamicWorkflowRunnerView');
  assert.ok(appSrc.includes('NoCodeOrchestratorStudioView'), 'App.tsx debe montar NoCodeOrchestratorStudioView');

  for (const rel of [
    'frontend-react/src/features/executive/NoCodeOrchestratorStudioView.tsx',
    'frontend-react/src/features/nocode/DynamicWorkflowRunnerView.tsx',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/<select[\s>]/i.test(src), false, `${rel} no debe usar <select> nativos`);
  }

  const helpdeskSrc = fs.readFileSync(
    path.join(ROOT, 'frontend-react', 'src', 'features', 'support', 'ControlPlaneHelpdeskPanel.tsx'),
    'utf8'
  );
  assert.ok(helpdeskSrc.includes('Bandeja de Soporte por Región'));
  assert.ok(helpdeskSrc.includes('Accesos Remotos Temporales Activos'));
  assert.equal(helpdeskSrc.includes('Tickets en tus Pods'), false, 'Debe usar lenguaje ejecutivo sin jerga');
});
