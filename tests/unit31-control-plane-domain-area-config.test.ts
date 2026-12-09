import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { verifyRevisionChain } from '../cloud-simulator-api/revisionLedgerEngine.mjs';
import {
  deleteDomainWorkGroupRecord,
  ensureControlPlaneDomainConfigState,
  getDomainAreaConfigWorkspaceRecord,
  saveDomainAccessProfileRecord,
  saveDomainModuleRulesRecord,
  saveDomainStaffMemberRecord,
  saveDomainWorkGroupRecord,
} from '../cloud-simulator-api/controlPlaneDomainConfigEngine.mjs';
import {
  canRoleManageGovernanceDomain,
  resolveAllowedGovernanceDomainsForRole,
} from '../src/domain/services/ControlPlaneExecutiveService.ts';

function buildDb() {
  const db = createInitialDatabase();
  ensureControlPlaneDomainConfigState(db);
  return db;
}

describe('Unit 31 — Ola C7: Configuración Autónoma del Área por Dominio (Comercial, Soporte, Corporativo y Superadmin)', () => {
  it('1. Admin Comercial gestiona su equipo, perfiles, zonas y reglas sin poder invadir Soporte, Corporativo ni Panel Maestro', () => {
    const db = buildDb();
    const salesSession = { rol: 'SAAS_SALES_B2B', email: 'sofia.ramirez@esdcloud.io' };

    assert.deepEqual(resolveAllowedGovernanceDomainsForRole('SAAS_SALES_B2B'), ['COMMERCIAL']);
    assert.equal(canRoleManageGovernanceDomain('SAAS_SALES_B2B', 'COMMERCIAL'), true);
    assert.equal(canRoleManageGovernanceDomain('SAAS_SALES_B2B', 'SUPPORT'), false);
    assert.equal(canRoleManageGovernanceDomain('SAAS_SALES_B2B', 'CORPORATE'), false);
    assert.equal(canRoleManageGovernanceDomain('SAAS_SALES_B2B', 'MASTER'), false);

    // 1. Alta de vendedor en su propia área
    const memRes = saveDomainStaffMemberRecord(db, salesSession, {
      domain: 'COMMERCIAL',
      nombre: 'Roberto Paredes',
      email: 'roberto.paredes@esdcloud.io',
      profile_id: 'PRF-COM-EXEC',
      region_or_portfolio: 'Bajío Automotriz',
    });
    assert.equal(memRes.success, true);
    assert.equal(memRes.member.domain, 'COMMERCIAL');

    // 2. Perfil de acceso personalizado
    const profRes = saveDomainAccessProfileRecord(db, salesSession, {
      domain: 'COMMERCIAL',
      nombre: 'Cotizador Senior',
      descripcion: 'Elabora y exporta cotizaciones corporativas',
      submodule_permissions: {
        cotizaciones_pedidos: ['VIEW', 'CREATE_EDIT', 'EXPORT'],
        oportunidades: ['VIEW'],
      },
    });
    assert.equal(profRes.success, true);

    // 3. Grupo / Zona de Ventas
    const grpRes = saveDomainWorkGroupRecord(db, salesSession, {
      domain: 'COMMERCIAL',
      nombre: 'Ventas Aeroespacial Querétaro',
      regions_or_segments: ['Querétaro', 'Aeroespacial'],
      auto_assignment_rule: 'Asignar prospectos del clúster aeroespacial',
    });
    assert.equal(grpRes.success, true);

    // 4. Reglas del módulo Comercial
    const rulesRes = saveDomainModuleRulesRecord(db, salesSession, 'COMMERCIAL', {
      default_trial_days: 21,
      max_discount_pct_without_approval: 15,
      onboarding_approval_flow: 'SALES_MANUAL_APPROVAL',
    });
    assert.equal(rulesRes.success, true);
    assert.equal(rulesRes.rules.default_trial_days, 21);

    // 5. Aislamiento estricto: bloqueado ante Soporte, Corporativo y Master
    const deniedSup = getDomainAreaConfigWorkspaceRecord(db, salesSession, 'SUPPORT');
    assert.equal(deniedSup.success, false);
    assert.equal(deniedSup.code, 'DOMAIN_ISOLATION_DENIED');

    const deniedCorpWrite = saveDomainStaffMemberRecord(db, salesSession, {
      domain: 'CORPORATE',
      nombre: 'Intruso Corp',
      email: 'intruso@esdcloud.io',
    });
    assert.equal(deniedCorpWrite.success, false);
    assert.equal(deniedCorpWrite.code, 'DOMAIN_ISOLATION_DENIED');

    const deniedMaster = getDomainAreaConfigWorkspaceRecord(db, salesSession, 'MASTER');
    assert.equal(deniedMaster.success, false);
    assert.equal(deniedMaster.code, 'DOMAIN_ISOLATION_DENIED');
  });

  it('2. Admin de Soporte gestiona agentes, equipos regionales de guardia y tiempos límite sin invadir Ventas ni Corporativo', () => {
    const db = buildDb();
    const supportSession = { rol: 'SAAS_SUPPORT_L2', email: 'hector.navarro@esdcloud.io' };

    const ws = getDomainAreaConfigWorkspaceRecord(db, supportSession, 'SUPPORT');
    assert.equal(ws.success, true);
    assert.equal(ws.domain, 'SUPPORT');

    const newAgent = saveDomainStaffMemberRecord(db, supportSession, {
      domain: 'SUPPORT',
      nombre: 'Elena Cruz',
      email: 'elena.cruz@esdcloud.io',
      profile_id: 'PRF-SUP-SPEC',
      region_or_portfolio: 'LATAM Sur',
    });
    assert.equal(newAgent.success, true);

    const newZone = saveDomainWorkGroupRecord(db, supportSession, {
      domain: 'SUPPORT',
      nombre: 'Equipo Regional LATAM',
      regions_or_segments: ['Colombia', 'Chile', 'Perú'],
      on_call_shift: 'Guardia 24/7 Fines de Semana',
      auto_assignment_rule: 'Asignar solicitudes fuera de México',
    });
    assert.equal(newZone.success, true);

    const rulesRes = saveDomainModuleRulesRecord(db, supportSession, 'SUPPORT', {
      temp_remote_access_max_hours: 12,
      auto_escalate_threshold_pct: 70,
    });
    assert.equal(rulesRes.success, true);
    assert.equal(rulesRes.rules.temp_remote_access_max_hours, 12);

    // Bloqueo hacia Comercial
    const deniedCom = saveDomainModuleRulesRecord(db, supportSession, 'COMMERCIAL', { default_trial_days: 60 });
    assert.equal(deniedCom.success, false);
    assert.equal(deniedCom.code, 'DOMAIN_ISOLATION_DENIED');
  });

  it('3. Admin Corporativo gestiona Dirección/Comités/Metas aislado de Ventas/Soporte y Cliente Planta queda totalmente bloqueado', () => {
    const db = buildDb();
    const corpSession = { rol: 'SAAS_CORPORATE_DIRECTOR', email: 'patricia.vega@esdcloud.io' };
    const tenantAdmin = { rol: 'CLIENT_ADMIN', email: 'cliente@planta.com' };

    const rulesRes = saveDomainModuleRulesRecord(db, corpSession, 'CORPORATE', {
      monthly_mrr_goal_usd: 75000,
      min_supplier_margin_pct: 38,
    });
    assert.equal(rulesRes.success, true);
    assert.equal(rulesRes.rules.monthly_mrr_goal_usd, 75000);

    // Bloqueo cruzado de Corporativo hacia Soporte
    const deniedSup = deleteDomainWorkGroupRecord(db, corpSession, 'SUPPORT', 'GRP-SUP-NORTE');
    assert.equal(deniedSup.success, false);
    assert.equal(deniedSup.code, 'DOMAIN_ISOLATION_DENIED');

    // Aislamiento estricto Tenant Plane vs Control Plane
    assert.deepEqual(resolveAllowedGovernanceDomainsForRole('CLIENT_ADMIN'), []);
    const deniedTenant = getDomainAreaConfigWorkspaceRecord(db, tenantAdmin, 'COMMERCIAL');
    assert.equal(deniedTenant.success, false);
    assert.equal(deniedTenant.code, 'DOMAIN_ISOLATION_DENIED');
  });

  it('4. Superadmin General (SAAS_OWNER) gobierna todos los dominios, accede al Panel Maestro y audita el Historial de Cambios SHA-256', () => {
    const db = buildDb();
    const ownerSession = { rol: 'SAAS_OWNER', email: 'ernesto.quijada@electrotech-ems.com' };

    assert.deepEqual(resolveAllowedGovernanceDomainsForRole('SAAS_OWNER'), [
      'COMMERCIAL',
      'SUPPORT',
      'CORPORATE',
      'MASTER',
    ]);

    // Superadmin puede modificar reglas en los 3 dominios
    assert.equal(saveDomainModuleRulesRecord(db, ownerSession, 'COMMERCIAL', { quote_validity_days: 45 }).success, true);
    assert.equal(saveDomainModuleRulesRecord(db, ownerSession, 'SUPPORT', { temp_remote_access_max_hours: 18 }).success, true);
    assert.equal(saveDomainModuleRulesRecord(db, ownerSession, 'CORPORATE', { monthly_mrr_goal_usd: 90000 }).success, true);

    const masterWs = getDomainAreaConfigWorkspaceRecord(db, ownerSession, 'MASTER');
    assert.equal(masterWs.success, true);
    assert.equal(masterWs.domain, 'MASTER');
    assert.ok(masterWs.master_summary);
    assert.ok(masterWs.master_summary.total_members_by_domain.COMMERCIAL >= 2);
    assert.ok(masterWs.master_summary.total_members_by_domain.SUPPORT >= 2);
    assert.ok(masterWs.master_summary.total_members_by_domain.CORPORATE >= 2);
    assert.ok(masterWs.recent_revisions.length >= 3);

    // Integridad criptográfica del UniversalRevisionLedger
    const comRuleRevs = db.revision_ledger.filter((r) => r.entity_id === 'COMMERCIAL:MODULE_RULES');
    assert.equal(verifyRevisionChain(comRuleRevs).valid, true);
  });
});
