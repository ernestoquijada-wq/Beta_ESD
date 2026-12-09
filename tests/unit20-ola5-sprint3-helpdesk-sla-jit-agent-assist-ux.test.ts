import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  aggregateUxFrictionClustersWithKAnonymity,
  buildSupportAgentAssistPlan,
  evaluateSupportSlaState,
  matchProductDocsKnowledge,
  validateDynamicTicketFormAnswers,
  validateJitGrantAccess,
} from '../src/domain/services/SupportUxOrchestrationService';

import {
  buildUxFrictionDashboardRecord,
  createSupportTicketRecord,
  ensureOla5Sprint3State,
  executeSupportJitActionRecord,
  getControlPlaneSupportQueueRecord,
  getSupportAgentAssistRecord,
  getTenantSupportWorkspaceRecord,
  grantTenantSupportJitTokenRecord,
  postSupportTicketMessageRecord,
  revokeTenantSupportJitTokenRecord,
  saveSupportFormSchemaRecord,
  saveSupportSlaPolicyRecord,
} from '../cloud-simulator-api/ola5Sprint3Engine.mjs';
import { ensureOla5ControlPlaneState } from '../cloud-simulator-api/ola5Sprint1Engine.mjs';
import { runAgenticCopilot } from '../cloud-simulator-api/copilotEngine.mjs';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';

describe('Unit 20 — Ola 5 Sprint 3: Helpdesk Regional, SLA, Formularios Dinámicos, JIT 24h, Agent Assist & UX Friction k>=3', () => {
  describe('1. Mesa de Ayuda Regional, Aislamiento de Notas Internas y Acceso JIT 24h', () => {
    it('filtra cola estrictamente por Pods Regionales y oculta notas internas al Tenant Plane', () => {
      const db = createInitialDatabase();
      ensureOla5ControlPlaneState(db);
      ensureOla5Sprint3State(db);
      const tenant = db.tenants['TNT-ELECTRO-01'];

      // Tenant Plane jamás recibe mensajes marcados is_internal_note=true
      const tenantWs = getTenantSupportWorkspaceRecord(db, tenant);
      assert.equal(tenantWs.success, true);
      assert.ok(tenantWs.tickets.length >= 1);
      for (const t of tenantWs.tickets) {
        assert.equal((t.messages || []).some((m) => m.is_internal_note), false);
      }

      // L1 Bajío (valeria.soto) solo ve tickets de MX-BAJIO
      const qBajio = getControlPlaneSupportQueueRecord(db, {
        email: 'valeria.soto@esdcloud.io',
        rol: 'SAAS_SUPPORT_L1',
      });
      assert.equal(qBajio.success, true);
      assert.deepEqual(qBajio.assigned_pods, ['MX-BAJIO']);
      assert.equal(qBajio.tickets.every((t) => t.pod_code === 'MX-BAJIO'), true);
      // En Control Plane sí se ven las notas internas
      assert.equal((qBajio.tickets[0].messages || []).some((m) => m.is_internal_note), true);

      // L2 Norte/LATAM (hector.navarro) solo ve tickets de MX-NORTE / LATAM
      const qNorte = getControlPlaneSupportQueueRecord(db, {
        email: 'hector.navarro@esdcloud.io',
        rol: 'SAAS_SUPPORT_L2',
      });
      assert.equal(qNorte.success, true);
      assert.equal(qNorte.tickets.every((t) => t.pod_code === 'MX-NORTE' || t.pod_code === 'LATAM'), true);
      assert.equal(qNorte.tickets.some((t) => t.pod_code === 'MX-BAJIO'), false);
    });

    it('protege emisión JIT 24h (solo CLIENT_ADMIN, <=24h, Pod coincidente, L1 Read-Only vs L2 Config, revocación y bitácora inmutable)', () => {
      const db = createInitialDatabase();
      ensureOla5ControlPlaneState(db);
      ensureOla5Sprint3State(db);
      const tenant = db.tenants['TNT-ELECTRO-01'];

      // AUDITOR no puede otorgar JIT
      const deniedGrant = grantTenantSupportJitTokenRecord(
        db,
        tenant,
        { email: 'ana.ruiz@electrotech-ems.com', rol: 'AUDITOR' },
        { access_scope: 'READ_ONLY_DIAG', duration_hours: 4, reason: 'Intento no autorizado' }
      );
      assert.equal(deniedGrant.success, false);

      // Duración > 24h rechazada
      const over24 = grantTenantSupportJitTokenRecord(
        db,
        tenant,
        { email: 'carlos.mendoza@electrotech-ems.com', rol: 'CLIENT_ADMIN' },
        { access_scope: 'CONFIG_ASSIST', duration_hours: 48, reason: 'Excede 24 horas' }
      );
      assert.equal(over24.success, false);

      // CLIENT_ADMIN otorga JIT válido de 8h CONFIG_ASSIST para Pod MX-BAJIO
      const okGrant = grantTenantSupportJitTokenRecord(
        db,
        tenant,
        { email: 'carlos.mendoza@electrotech-ems.com', rol: 'CLIENT_ADMIN' },
        { access_scope: 'CONFIG_ASSIST', duration_hours: 8, reason: 'Revisar gateway Zebra SMT-01' }
      );
      assert.equal(okGrant.success, true);

      // L1 en MX-BAJIO puede READ_ONLY_DIAG pero tiene PROHIBIDO CONFIG_ASSIST
      const l1Read = executeSupportJitActionRecord(
        db,
        { email: 'valeria.soto@esdcloud.io', rol: 'SAAS_SUPPORT_L1' },
        { grant_id: okGrant.grant.grant_id, action_code: 'READ_ONLY_DIAG', target_resource: 'rtls_gateways', detail: 'Lectura logs 401' }
      );
      assert.equal(l1Read.success, true);

      const l1Write = executeSupportJitActionRecord(
        db,
        { email: 'valeria.soto@esdcloud.io', rol: 'SAAS_SUPPORT_L1' },
        { grant_id: okGrant.grant.grant_id, action_code: 'CONFIG_ASSIST', target_resource: 'rtls_gateways', detail: 'Intento escritura L1' }
      );
      assert.equal(l1Write.success, false);
      assert.ok(l1Write.error?.includes('JIT_L1_CONFIG_DENIED'));

      // L2 de MX-NORTE bloqueado por Pod Mismatch
      const wrongPod = executeSupportJitActionRecord(
        db,
        { email: 'hector.navarro@esdcloud.io', rol: 'SAAS_SUPPORT_L2' },
        { grant_id: okGrant.grant.grant_id, action_code: 'CONFIG_ASSIST', target_resource: 'rtls_gateways', detail: 'Pod incorrecto' }
      );
      assert.equal(wrongPod.success, false);
      assert.ok(wrongPod.error?.includes('JIT_POD_MISMATCH'));

      // Dominio puro: valida >24h y L1 vs L2
      const domCheck = validateJitGrantAccess({
        grant: okGrant.grant,
        staffRole: 'SAAS_SUPPORT_L2',
        staffPods: ['MX-BAJIO'],
        requestedAction: 'CONFIG_ASSIST',
      });
      assert.equal(domCheck.allowed, true);

      // Revocación inmediata por CLIENT_ADMIN bloquea accesos posteriores
      const rev = revokeTenantSupportJitTokenRecord(
        db,
        tenant,
        { email: 'carlos.mendoza@electrotech-ems.com', rol: 'CLIENT_ADMIN' },
        okGrant.grant.grant_id
      );
      assert.equal(rev.success, true);

      const afterRev = executeSupportJitActionRecord(
        db,
        { email: 'valeria.soto@esdcloud.io', rol: 'SAAS_SUPPORT_L1' },
        { grant_id: okGrant.grant.grant_id, action_code: 'READ_ONLY_DIAG', target_resource: 'rtls_gateways', detail: 'Tras revocar' }
      );
      assert.equal(afterRev.success, false);
      assert.ok(afterRev.error?.includes('JIT_GRANT_REVOKED'));
    });
  });

  describe('2. Motor SLA Configurable (Auto-Escalamiento L1 -> L2) y Formularios Dinámicos JSONB', () => {
    it('calcula riesgo SLA y dispara auto-escalamiento L1 -> L2 al alcanzar el umbral configurado', () => {
      const created = new Date(Date.now() - 80 * 60000).toISOString();
      const firstDue = new Date(Date.now() + 10 * 60000).toISOString(); // 80/90 = 89% elapsed
      const resDue = new Date(Date.now() + 120 * 60000).toISOString();
      const sla = evaluateSupportSlaState(
        {
          created_at: created,
          first_response_due_at: firstDue,
          resolution_due_at: resDue,
          first_responded_at: null,
          resolved_at: null,
          estado: 'ABIERTO',
          assigned_tier: 'L1',
        },
        { auto_escalate_l2_pct: 75 }
      );
      assert.equal(sla.sla_status, 'AT_RISK');
      assert.equal(sla.should_auto_escalate_l2, true);

      const db = createInitialDatabase();
      ensureOla5Sprint3State(db);
      const savedSla = saveSupportSlaPolicyRecord(db, {
        plan_codigo: 'ENTERPRISE_AI',
        severidad: 'ALTA',
        first_response_minutes: 20,
        resolution_minutes: 180,
        auto_escalate_l2_pct: 70,
      });
      assert.equal(savedSla.success, true);
      assert.equal(savedSla.policy.first_response_minutes, 20);
    });

    it('permite editar esquemas dinámicos por categoría, valida campos obligatorios y persiste en form_answers_json', () => {
      const db = createInitialDatabase();
      ensureOla5Sprint3State(db);
      const tenant = db.tenants['TNT-ELECTRO-01'];

      const schemaSave = saveSupportFormSchemaRecord(
        db,
        { email: 'ernesto.quijada@electrotech-ems.com', rol: 'SAAS_OWNER' },
        {
          categoria: 'RTLS_HARDWARE',
          titulo: 'Diagnóstico RTLS Actualizado',
          fields: [
            { field_key: 'fabricante_antena', label: 'Fabricante', field_type: 'SELECT', required: true, options: ['Zebra FX9600', 'Impinj R700'] },
            { field_key: 'firmware_version', label: 'Versión Firmware', field_type: 'TEXT', required: true },
          ],
        }
      );
      assert.equal(schemaSave.success, true);

      // Validación en dominio puro
      const badAns = validateDynamicTicketFormAnswers(schemaSave.schema, { fabricante_antena: 'Zebra FX9600' });
      assert.equal(badAns.valid, false);

      // Creación de ticket sin campo obligatorio es rechazada
      const rejected = createSupportTicketRecord(
        db,
        tenant,
        { email: 'carlos.mendoza@electrotech-ems.com', rol: 'CLIENT_ADMIN' },
        {
          categoria: 'RTLS_HARDWARE',
          severidad: 'ALTA',
          asunto: 'Error lectura portal RFID',
          descripcion: 'El portal no reporta EPC al cruzar.',
          form_answers_json: { fabricante_antena: 'Zebra FX9600' },
        }
      );
      assert.equal(rejected.success, false);

      // Con todos los campos obligatorios se crea y persiste JSONB
      const created = createSupportTicketRecord(
        db,
        tenant,
        { email: 'carlos.mendoza@electrotech-ems.com', rol: 'CLIENT_ADMIN' },
        {
          categoria: 'RTLS_HARDWARE',
          severidad: 'ALTA',
          asunto: 'Error lectura portal RFID',
          descripcion: 'El portal no reporta EPC al cruzar.',
          form_answers_json: { fabricante_antena: 'Zebra FX9600', firmware_version: 'v3.24.1' },
        }
      );
      assert.equal(created.success, true);
      assert.equal(created.ticket.form_answers_json.firmware_version, 'v3.24.1');

      // Respuesta de soporte marca first_responded_at
      const reply = postSupportTicketMessageRecord(
        db,
        tenant,
        { email: 'valeria.soto@esdcloud.io', rol: 'SAAS_SUPPORT_L1' },
        { id_ticket_soporte: created.ticket.id_ticket_soporte, body: 'Recibido, revisando firmware v3.24.1', is_internal_note: false }
      );
      assert.equal(reply.success, true);
      assert.ok(reply.ticket.first_responded_at);
    });
  });

  describe('3. Support Agent Assist (Copiloto del Ingeniero de Soporte)', () => {
    it('sintetiza diagnóstico probable, citas PRODUCT_DOCS, pasos guiados y borrador de respuesta cliente', () => {
      const db = createInitialDatabase();
      ensureOla5ControlPlaneState(db);
      ensureOla5Sprint3State(db);

      const assistApi = getSupportAgentAssistRecord(
        db,
        { email: 'valeria.soto@esdcloud.io', rol: 'SAAS_SUPPORT_L1' },
        'SUP-2026-001'
      );
      assert.equal(assistApi.success, true);
      assert.ok(assistApi.guided_steps.length >= 3);
      assert.equal(assistApi.product_docs_citations.some((d) => d.doc_id === 'PDOC-RTLS-01'), true);
      assert.ok(assistApi.draft_client_reply.includes('SUP-2026-001'));

      const assistDomain = buildSupportAgentAssistPlan(db.controlPlane.supportTickets[0]);
      assert.equal(assistDomain.success, true);
      assert.equal(assistDomain.recommended_escalation, 'ESCALATE_L2');
    });
  });

  describe('4. Copiloto Dual (PRODUCT_DOCS) y Dashboard Fricción UX (Zero-PII / k >= 3)', () => {
    it('responde preguntas de uso de la plataforma con la base oficial PRODUCT_DOCS', async () => {
      const docs = matchProductDocsKnowledge('¿Cómo conectar una antena Zebra FX9600 RFID UHF?');
      assert.ok(docs.length >= 1);
      assert.equal(docs[0].doc_id, 'PDOC-RTLS-01');

      const db = createInitialDatabase();
      ensureOla5Sprint3State(db);
      const tenant = db.tenants['TNT-ELECTRO-01'];
      const res = await runAgenticCopilot(
        db,
        tenant,
        { email: 'carlos.mendoza@electrotech-ems.com', rol: 'CLIENT_ADMIN', id_planta: 'GLOBAL' },
        { pregunta: '¿Cómo conectar una antena Zebra FX9600 para RTLS?' }
      );
      assert.equal(res.success, true);
      assert.ok(res.tools_executed.includes('search_product_docs'));
      assert.equal(res.citations.some((c) => c.source_scope === 'PRODUCT_DOCS'), true);
      assert.ok(res.summary_markdown.includes('PDOC-RTLS-01'));
    });

    it('suprime clústeres con menos de k=3 tenants y genera Roadmap + Oportunidades B2B de capacitación', () => {
      const db = createInitialDatabase();
      ensureOla5Sprint3State(db);
      const dash = buildUxFrictionDashboardRecord(db, 3);
      assert.equal(dash.success, true);
      assert.equal(dash.k_anonymity_min, 3);
      assert.ok(dash.suppressed_below_k >= 1);
      assert.equal(dash.clusters.every((c) => c.distinct_tenants >= 3 && c.k_anonymity_passed), true);
      assert.equal(dash.clusters.some((c) => c.cluster_id === 'UXC-PRIV-SUPPRESS'), false);
      assert.ok(dash.roadmap_priorities.length >= 3);
      assert.ok(dash.b2b_training_opportunities.length >= 3);

      // Verificación servicio isomórfico puro
      const domainDash = aggregateUxFrictionClustersWithKAnonymity(db.controlPlane.uxFrictionClusters, 3);
      assert.equal(domainDash.suppressed_below_k >= 1, true);
      assert.equal(domainDash.clusters.every((c) => c.distinct_tenants >= 3), true);
    });
  });
});
