import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildDemoShowcaseDatabase } from '../scripts/demo-reset.mjs';
import { ensureTenantIamOrgState } from '../cloud-simulator-api/iamOrgCoreEngine.mjs';
import { ensureRayitoControlPlaneState } from '../cloud-simulator-api/rayitoAssistantEngine.mjs';

describe('Unit 45 — Semilla Demo Restaurable (ElectroTech), Limpieza undefined y Diff Rev A -> Rev B', () => {
  it('1. buildDemoShowcaseDatabase usa marca propia ElectroTech, 0 marcas externas y 4 empresas consistentes', () => {
    const db = buildDemoShowcaseDatabase();
    const serialized = JSON.stringify(db);
    const forbiddenBrand = new RegExp(['pl', 'exus'].join(''), 'i');
    assert.equal(forbiddenBrand.test(serialized), false, 'No debe existir ninguna marca externa en la base demo');

    const tenantIds = Object.keys(db.tenants);
    assert.equal(tenantIds.length, 4);
    assert.ok(db.tenants['TNT-ELECTRO-01']);
    assert.ok(db.tenants['TNT-AEROTECH-02']);
    assert.ok(db.tenants['TNT-BIOMED-03']);
    assert.ok(db.tenants['TNT-AUTOTRONIX-04']);

    const primary = db.tenants['TNT-ELECTRO-01'];
    assert.equal(primary.razon_social, 'ElectroTech Manufactura S.A. de C.V.');
    assert.equal(primary.plantas[0].nombre_planta, 'Planta Guadalajara');
    assert.equal(primary.plantas[1].nombre_planta, 'Planta Monterrey');
    assert.equal(primary.activos.length, 20);
    assert.equal(primary.auditorias.length, 32);
    assert.equal(primary.tickets.length, 5);
    assert.equal(primary.iamUsers.length, 8);
    assert.equal(primary.sopDocuments.length, 4);

    // Credenciales Kiosco con hash real para EMP-9001
    const ana = primary.iamUsers.find((u: { employee_number: string }) => u.employee_number === 'EMP-9001');
    assert.ok(ana?.pin_hash && ana?.pin_salt, 'EMP-9001 debe tener PIN hasheado listo para Kiosco');

    // Historial Inmutable y Diff (Rev A -> Rev B) en Activos y Protocolos
    const ledger = (db.revision_ledger || []) as Array<{ entity_type: string; entity_id: string }>;
    const esd1Revs = ledger.filter((r) => r.entity_type === 'ASSET' && r.entity_id === 'ESD-0001');
    const esd3Revs = ledger.filter((r) => r.entity_type === 'ASSET' && r.entity_id === 'ESD-0003');
    const protoRevs = ledger.filter((r) => r.entity_type === 'QUALITY_PROTOCOL' && r.entity_id === 'FRM-S2020-DIARIO');
    assert.ok(esd1Revs.length >= 3, 'ESD-0001 debe tener >= 3 revisiones para Diff');
    assert.ok(esd3Revs.length >= 3, 'ESD-0003 debe tener >= 3 revisiones para Diff');
    assert.ok(protoRevs.length >= 2, 'FRM-S2020-DIARIO debe tener >= 2 revisiones para Diff');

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
          plantas: [{ id_planta: 'PLT-1', nombre_planta: 'Planta Guadalajara' }],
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
        'TNT-ELECTRO-01': {
          tenant_id: 'TNT-ELECTRO-01',
          razon_social: 'ElectroTech Manufactura S.A. de C.V.',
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
