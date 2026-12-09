import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { resolveEffectiveModuleState } from '../src/domain/services/NoCodeOrchestratorService.ts';
import { resolveExecutiveNavForRole } from '../src/domain/services/ControlPlaneExecutiveService.ts';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureOla5ControlPlaneState } from '../cloud-simulator-api/ola5Sprint1Engine.mjs';
import { ensureOla5Sprint3State, getSupportAgentAssistRecord, postSupportTicketMessageRecord } from '../cloud-simulator-api/ola5Sprint3Engine.mjs';
import { ensureOla5Sprint4State } from '../cloud-simulator-api/ola5Sprint4Engine.mjs';
import {
  assertPlatformModuleEnabledForContext,
  createDynamicWorkflowRecordForTenant,
  ensureNoCodeOrchestratorState,
  resolveEffectiveModuleForContext,
  saveDynamicWorkflowModuleRecord,
  savePlatformModuleRegistryEntryRecord,
  setPlatformModuleTenantOverrideRecord,
  transitionDynamicWorkflowRecordForTenant,
} from '../cloud-simulator-api/noCodeOrchestratorEngine.mjs';
import { ALLOWED_WEBHOOK_EVENTS } from '../cloud-simulator-api/webhookEngine.mjs';
import { runAgenticCopilot } from '../cloud-simulator-api/copilotEngine.mjs';

const ROOT = process.cwd();

function buildFreshDb() {
  const db = createInitialDatabase();
  ensureOla5ControlPlaneState(db);
  ensureOla5Sprint3State(db);
  ensureOla5Sprint4State(db);
  ensureNoCodeOrchestratorState(db);
  return db;
}

test('Sprint C1.1 — Fix runtime tenantId en server.mjs + guard server-side de módulos + cuotas/add-ons en checkout', () => {
  const serverSrc = fs.readFileSync(path.join(ROOT, 'cloud-simulator-api', 'server.mjs'), 'utf8');
  assert.ok(
    serverSrc.includes("const tenantId = tenant?.tenant_id || session?.tenant_id"),
    'handleRpcOperation debe declarar tenantId para evitar ReferenceError en SOPs y WORM'
  );
  assert.ok(serverSrc.includes('RPC_MODULE_GUARD_MAP'), 'server.mjs debe incluir guard server-side de módulos');
  assert.ok(serverSrc.includes('assertPlatformModuleEnabledForContext'), 'server.mjs debe invocar assertPlatformModuleEnabledForContext');
  assert.ok(serverSrc.includes('addons_entitled'), 'provisionCommercialTrialSignup/completeCommercialCheckout deben habilitar add-ons');
  assert.ok(serverSrc.includes('addons_billed'), 'La factura de checkout debe incluir add-ons facturados');
  assert.ok(
    serverSrc.includes('max_sites: plan.max_sites') && serverSrc.includes('max_rtls_gateways: plan.max_rtls_gateways'),
    'completeCommercialCheckout debe actualizar cuotas técnicas al hacer upgrade'
  );

  // Verificar que CommercialOnboardingPortal corrige /v1/v1 y envía selected_addons
  const portalSrc = fs.readFileSync(
    path.join(ROOT, 'frontend-react', 'src', 'features', 'commercial', 'CommercialOnboardingPortal.tsx'),
    'utf8'
  );
  assert.ok(portalSrc.includes("rawBase.replace(/\\/v1$/i, '')"), 'CommercialOnboardingPortal debe evitar doble /v1/v1');
  assert.ok(portalSrc.includes('selected_addons: selectedAddonCodes'), 'Debe enviar selected_addons en signup y checkout');
});

test('Sprint C1.2 — Master Kill Switch Global + Backend Module Guard + clave cp_web_editor alineada', () => {
  const db = buildFreshDb();
  const owner = { rol: 'SAAS_OWNER', email: 'owner@esdcloud.io' };
  const tenant = db.tenants['TNT-ELECTRO-01'];
  const clientAdmin = { rol: 'CLIENT_ADMIN', email: 'carlos.mendoza@electrotech-ems.com', tenant_id: tenant.tenant_id };

  // Apagar el Interruptor Global debe bloquear TODOS los planes (Master Kill Switch)
  const offRes = savePlatformModuleRegistryEntryRecord(db, owner, {
    module_key: 'rtls',
    enabled_global: false,
  });
  assert.equal(offRes.success, true);

  const effTs = resolveEffectiveModuleState(offRes.entry, 'ENTERPRISE_AI', tenant.tenant_id);
  assert.equal(effTs.enabled, false, 'Master Kill Switch debe pausar incluso ENTERPRISE_AI');
  assert.equal(effTs.source, 'GLOBAL_SWITCH');

  const effJs = resolveEffectiveModuleForContext(offRes.entry, 'PRO_MULTI_SITE', tenant.tenant_id);
  assert.equal(effJs.enabled, false);
  assert.equal(effJs.source, 'GLOBAL_SWITCH');

  // Guard backend bloquea al cliente cuando rtls está pausado, pero SAAS_OWNER mantiene acceso maestro
  const blockedClient = assertPlatformModuleEnabledForContext(db, clientAdmin, tenant, 'rtls');
  assert.equal(blockedClient.allowed, false);
  assert.ok(String(blockedClient.error).includes('MODULE_DISABLED_BY_ORCHESTRATOR'));

  const ownerAllowed = assertPlatformModuleEnabledForContext(db, owner, tenant, 'rtls');
  assert.equal(ownerAllowed.allowed, true);

  // Override por empresa FORCE_ON supera incluso el Master Kill Switch
  const forceOn = setPlatformModuleTenantOverrideRecord(db, owner, {
    module_key: 'rtls',
    tenant_id: tenant.tenant_id,
    enabled: true,
  });
  assert.equal(forceOn.success, true);
  assert.equal(resolveEffectiveModuleState(forceOn.entry, 'ENTERPRISE_AI', tenant.tenant_id).enabled, true);
  assert.equal(assertPlatformModuleEnabledForContext(db, clientAdmin, tenant, 'rtls').allowed, true);

  // Alineación cp_web_editor en navegación ejecutiva Control Plane
  const navWithoutWeb = resolveExecutiveNavForRole('SAAS_MARKETING_GROWTH', new Set(['cp_web_editor']));
  const hasWebEditor = navWithoutWeb.some((g) => g.items.some((i) => i.id === 'cp_web_editor'));
  assert.equal(hasWebEditor, false, 'Deshabilitar cp_web_editor debe ocultar Editor de Página Web para Marketing');
});

test('Sprint C1.3 — Automatizaciones No-Code reales (CREATE_SUPPORT_TICKET + workflow.record_event + require_comment)', () => {
  const db = buildFreshDb();
  const owner = { rol: 'SAAS_OWNER', email: 'owner@esdcloud.io' };
  const tenant = db.tenants['TNT-ELECTRO-01'];
  const sup = { rol: 'SUPERVISOR', email: 'ana.gomez@electrotech-ems.com', id_planta: 'PLT-GDL-01' };

  assert.ok(ALLOWED_WEBHOOK_EVENTS.includes('workflow.record_event'), 'workflow.record_event debe estar en ALLOWED_WEBHOOK_EVENTS');

  const modRes = saveDynamicWorkflowModuleRecord(db, owner, {
    nombre_ejecutivo: 'Escalación Rápida Planta',
    descripcion: 'Flujo de prueba con soporte automático y webhook.',
    target_plane: 'TENANT',
    enabled_plans_json: ['PRO_MULTI_SITE', 'ENTERPRISE_AI'],
    fields_schema_json: [{ field_key: 'titulo', label: 'Título', field_type: 'TEXT', required: true }],
    workflow_states_json: [
      { state_key: 'ABIERTO', label: 'Abierto', responsible_role: 'ANY', allowed_transitions: ['RECHAZADO'] },
      { state_key: 'RECHAZADO', label: 'Rechazado', responsible_role: 'SUPERVISOR', allowed_transitions: [], is_final: true, require_comment: true },
    ],
    automation_rules_json: [
      {
        rule_id: 'R-SUP-AUTO',
        trigger: 'ON_CREATE',
        action: 'CREATE_SUPPORT_TICKET',
        action_message: 'Ticket de soporte automático generado desde flujo No-Code',
      },
      {
        rule_id: 'R-WH-AUTO',
        trigger: 'ON_CREATE',
        action: 'DISPATCH_WEBHOOK',
        action_message: 'Despacho webhook workflow.record_event',
      },
    ],
  });
  assert.equal(modRes.success, true);

  const beforeSupportCount = db.controlPlane.supportTickets.length;
  const recRes = createDynamicWorkflowRecordForTenant(db, tenant, sup, {
    workflow_module_id: modRes.module.workflow_module_id,
    form_data_json: { titulo: 'Falla de gateway en línea 2' },
  });
  assert.equal(recRes.success, true);
  assert.equal(db.controlPlane.supportTickets.length, beforeSupportCount + 1, 'CREATE_SUPPORT_TICKET debe crear ticket real en supportTickets');
  assert.equal(recRes.pending_webhooks.length, 1);
  assert.equal(recRes.pending_webhooks[0].event_type, 'workflow.record_event');

  // Transición hacia estado con require_comment=true bloquea sin comentario y permite con comentario
  const missingComment = transitionDynamicWorkflowRecordForTenant(db, tenant, sup, {
    record_id: recRes.record.record_id,
    to_state: 'RECHAZADO',
    comment: '   ',
  });
  assert.equal(missingComment.success, false);
  assert.ok(String(missingComment.error).includes('COMMENT_REQUIRED'));

  const okComment = transitionDynamicWorkflowRecordForTenant(db, tenant, sup, {
    record_id: recRes.record.record_id,
    to_state: 'RECHAZADO',
    comment: 'Rechazado por evidencia insuficiente en laboratorio',
  });
  assert.equal(okComment.success, true);
});

test('Sprint C1.4 — Gobernanza IA real en copilotEngine (kill switch, RBAC, Solo SOPs N1, tono y citas SOP recién subidas)', async () => {
  const db = buildFreshDb();
  const tenant = db.tenants['TNT-ELECTRO-01'];
  const auditor = { rol: 'AUDITOR', email: 'auditor@electrotech-ems.com', id_planta: 'PLT-GDL-01' };

  // 1. Kill switch copilot_enabled=false bloquea al cliente
  tenant.aiGovernancePolicy = { copilot_enabled: false, allowed_roles: ['AUDITOR', 'SUPERVISOR'], operational_tone: 'TECNICO_AUDITOR', strict_sop_only_mode: false };
  const disabledRes = await runAgenticCopilot(db, tenant, auditor, { pregunta: '¿Cómo está la estación ESD-0003?' });
  assert.equal(disabledRes.success, false);
  assert.equal(disabledRes.code, 'COPILOT_DISABLED_BY_TENANT_POLICY');

  // 2. allowed_roles bloquea roles no autorizados
  tenant.aiGovernancePolicy = { copilot_enabled: true, allowed_roles: ['SUPERVISOR', 'CLIENT_ADMIN'], operational_tone: 'OPERATIVO_CONCISO', strict_sop_only_mode: false };
  const roleDenied = await runAgenticCopilot(db, tenant, auditor, { pregunta: '¿Cómo está la estación ESD-0003?' });
  assert.equal(roleDenied.success, false);
  assert.equal(roleDenied.code, 'COPILOT_ROLE_FORBIDDEN');

  // 3. strict_sop_only_mode=true bloquea consultas sin SOP Nivel 1 coincidente
  tenant.aiGovernancePolicy = { copilot_enabled: true, allowed_roles: ['AUDITOR', 'SUPERVISOR'], operational_tone: 'DIDACTICO_PISO', strict_sop_only_mode: true };
  const strictBlocked = await runAgenticCopilot(db, tenant, auditor, { pregunta: 'Procedimiento criogénico cuántico sin documentación interna' });
  assert.equal(strictBlocked.success, true);
  assert.equal(strictBlocked.is_knowledge_gap, true);
  assert.equal(strictBlocked.citations.length, 0);
  assert.ok(strictBlocked.summary_markdown.includes('Solo SOPs Internos'));

  // 4. Cuando se indexa un SOP Nivel 1 nuevo para ESD-0003, el Copiloto lo cita dinámicamente en la respuesta
  tenant.sopChunks.unshift({
    id_chunk: 'CHK-CUSTOM-99',
    tenant_id: tenant.tenant_id,
    source_doc_id: 'SOP-CUSTOM-777',
    doc_title: 'Protocolo Nuevo Ionizador SMT-03',
    section_ref: '§2.1',
    tipo_activo_aplicable: 'IONIZADOR',
    chunk_text: 'Limpiar emisores de ESD-0003 con cepillo seco calibrado y verificar balance por debajo de 10V.',
  });
  const citedRes = await runAgenticCopilot(db, tenant, auditor, { pregunta: '¿Qué procedimiento debo seguir para el ionizador ESD-0003?' });
  assert.equal(citedRes.success, true);
  assert.equal(citedRes.operational_tone, 'DIDACTICO_PISO');
  assert.ok(citedRes.citations.some((c) => c.citation_ref.includes('SOP-CUSTOM-777')));
  assert.ok(citedRes.summary_markdown.includes('SOP-CUSTOM-777'), 'El cuerpo de la respuesta debe citar el SOP recién subido');
});

test('Sprint C1.5 — Aislamiento estricto por Pod en postSupportTicketMessage y getSupportAgentAssist + cobertura L2 Bajío', () => {
  const db = buildFreshDb();
  const tenant = db.tenants['TNT-ELECTRO-01']; // Pod MX-BAJIO
  const bajioTicket = db.controlPlane.supportTickets.find((t) => t.pod_code === 'MX-BAJIO');
  assert.ok(bajioTicket);

  const l2Norte = { email: 'hector.navarro@esdcloud.io', rol: 'SAAS_SUPPORT_L2' };
  const l2Bajio = { email: 'marcos.delgado@esdcloud.io', rol: 'SAAS_SUPPORT_L2' };

  // Héctor (MX-NORTE/LATAM) bloqueado al intentar comentar o usar Agent Assist sobre un ticket de MX-BAJIO
  const msgBlocked = postSupportTicketMessageRecord(db, tenant, l2Norte, {
    id_ticket_soporte: bajioTicket.id_ticket_soporte,
    body: 'Intento desde otro pod',
    is_internal_note: true,
  });
  assert.equal(msgBlocked.success, false);
  assert.ok(String(msgBlocked.error).includes('POD_ACCESS_DENIED'));

  const assistBlocked = getSupportAgentAssistRecord(db, l2Norte, bajioTicket.id_ticket_soporte);
  assert.equal(assistBlocked.success, false);
  assert.ok(String(assistBlocked.error).includes('POD_ACCESS_DENIED'));

  // Marcos (L2 MX-BAJIO) sí puede atender y usar Agent Assist en MX-BAJIO
  const assistOk = getSupportAgentAssistRecord(db, l2Bajio, bajioTicket.id_ticket_soporte);
  assert.equal(assistOk.success, true);

  const msgOk = postSupportTicketMessageRecord(db, tenant, l2Bajio, {
    id_ticket_soporte: bajioTicket.id_ticket_soporte,
    body: 'Diagnóstico L2 Bajío verificado',
    is_internal_note: true,
  });
  assert.equal(msgOk.success, true);
});
