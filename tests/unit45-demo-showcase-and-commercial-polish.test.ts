import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildDemoShowcaseDatabase } from '../scripts/demo-reset.mjs';
import { ensureTenantIamOrgState } from '../cloud-simulator-api/iamOrgCoreEngine.mjs';
import { ensureRayitoControlPlaneState } from '../cloud-simulator-api/rayitoAssistantEngine.mjs';

describe('Unit 45 — Semilla Demo Restaurable (Cero Plexus), Limpieza undefined y Pulido Comercial', () => {
  it('1. buildDemoShowcaseDatabase elimina por completo referencias a Plexus y siembra 4 empresas consistentes', () => {
    const db = buildDemoShowcaseDatabase();
    const serialized = JSON.stringify(db);
    assert.equal(/plexus/i.test(serialized), false, 'No debe existir ninguna referencia a Plexus en la base demo');

    const tenantIds = Object.keys(db.tenants);
    assert.equal(tenantIds.length, 4);
    assert.ok(db.tenants['TNT-NOVATECH-01']);
    assert.ok(db.tenants['TNT-AEROTECH-02']);
    assert.ok(db.tenants['TNT-BIOMED-03']);
    assert.ok(db.tenants['TNT-AUTOTRONIX-04']);

    const primary = db.tenants['TNT-NOVATECH-01'];
    assert.equal(primary.activos.length, 20);
    assert.equal(primary.auditorias.length, 32);
    assert.equal(primary.tickets.length, 5);
    assert.equal(primary.iamUsers.length, 8);
    assert.equal(primary.sopDocuments.length, 4);

    // Todos los pedidos apuntan a tenants reales existentes en db.tenants
    for (const order of db.controlPlane.saasCustomerOrders) {
      assert.ok(db.tenants[order.tenant_id], `Pedido ${order.order_id} debe apuntar a tenant existente`);
    }

    // Cero nombres con "undefined" en programaciones
    for (const sch of primary.groupAuditSchedules) {
      assert.equal(/\bundefined\b/i.test(sch.nombre), false, `Programación ${sch.schedule_id} no debe contener undefined`);
    }
  });

  it('2. ensureTenantIamOrgState repara automáticamente programaciones heredadas con "undefined"', () => {
    const fakeDb: Record<string, unknown> = {
      tenants: {
        'TNT-TEST-01': {
          tenant_id: 'TNT-TEST-01',
          plantas: [{ id_planta: 'PLT-1', nombre_planta: 'Planta 1' }],
          turnos: [{ id_turno: 'TRN-1', codigo_turno: 'T1', nombre_turno: 'Matutino' }],
          workTeams: [{ team_id: 'TEAM-1', nombre: 'Calidad ESD' }],
          groupAuditSchedules: [
            {
              schedule_id: 'SCH-GRP-001',
              nombre: 'Ronda Calidad y Metrología ESD · undefined',
              work_team_id: 'TEAM-1',
              shift_id: 'TRN-1',
            },
          ],
        },
      },
    };
    ensureTenantIamOrgState(fakeDb);
    const repaired = (fakeDb.tenants as Record<string, { groupAuditSchedules: Array<{ nombre: string }> }>)['TNT-TEST-01']
      .groupAuditSchedules[0].nombre;
    assert.equal(/\bundefined\b/i.test(repaired), false);
    assert.ok(repaired.includes('T1 Matutino'));
  });

  it('3. ensureRayitoControlPlaneState pre-siembra órdenes de activación IA (1 pendiente + 1 aplicada)', () => {
    const mockDb: Record<string, unknown> = {
      tenants: {
        'TNT-NOVATECH-01': {
          tenant_id: 'TNT-NOVATECH-01',
          razon_social: 'NovaTech Electrónica Industrial S.A. de C.V.',
          pod_code: 'MX-BAJIO',
          entitlements: { plan_codigo: 'ENTERPRISE_AI' },
        },
      },
      controlPlane: {},
    };
    const cp = ensureRayitoControlPlaneState(mockDb);
    assert.ok(Array.isArray(cp.aiQuotaActivationOrders));
    assert.ok(cp.aiQuotaActivationOrders.some((o: { status: string }) => o.status === 'PENDING_SUPPORT'));
    assert.ok(cp.aiQuotaActivationOrders.some((o: { status: string }) => o.status === 'APPLIED'));
  });
});
