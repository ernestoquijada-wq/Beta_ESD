import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureOlaC4State } from '../cloud-simulator-api/olaC4Engine.mjs';
import { ensureOla5Sprint2State, saveOrgHierarchyNodeRecord } from '../cloud-simulator-api/ola5Sprint2Engine.mjs';
import { verifyRevisionChain } from '../cloud-simulator-api/revisionLedgerEngine.mjs';
import {
  TOPOLOGY_PRESETS,
  commitBulkUsersImportRecord,
  computeTotpCode,
  ensureTenantIamOrgState,
  previewBulkUsersImportRecord,
  resolveEffectivePlantAccessBackend,
  saveRbacRoleTemplateRecord,
  saveTenantIamUserRecord,
  saveTenantTopologySchemaRecord,
  saveTenantWorkTeamRecord,
  syncPayrollSiteFromExternalIdp,
} from '../cloud-simulator-api/iamOrgCoreEngine.mjs';
import {
  activateEmployeeWebCredentials,
  authenticateKioskByEmployeePin,
  authenticateWebByEmployeeNumber,
  createRosterRotationRecord,
  evaluateQrSmartOnboardingGate,
  issueEmployeeOnboardingToken,
  reconcileActiveRosterRotations,
  requestOrExecuteUserOffboarding,
  resolveEffectiveAuditsForEmployee,
  resolveSelectiveChangeRequestDiff,
  reviewQrOnboardingRequestRecord,
  saveGroupAuditScheduleRecord,
  saveQrOnboardingGatePolicyRecord,
  saveTenantLifecyclePolicyRecord,
  setupFirstAccessPinFromQrGate,
  submitQrOnboardingRegistration,
  verifyEmployeeStepUpMfa,
} from '../cloud-simulator-api/iamLifecycleAuthEngine.mjs';
import {
  parseBulkRotationsCsv,
  parseBulkUsersCsv,
  validateTopologySchema,
} from '../src/domain/services/EnterpriseIamOrgService.ts';

function buildReadyDb() {
  const db = createInitialDatabase();
  ensureOla5Sprint2State(db);
  ensureOlaC4State(db);
  ensureTenantIamOrgState(db);
  const tenant = Object.values(db.tenants)[0];
  return { db, tenant, actor: { email: 'admin@empresa.com', rol: 'CLIENT_ADMIN', db } };
}

describe('Unit 30 — Ola C6: Topología Polimórfica, IAM Empleado, RBAC Multi-Planta, Bulk Excel, QR Gate, Handover, Diff, Rotaciones y Anti-Suplantación', () => {
  it('1. Topología polimórfica (2..7 niveles) se valida, propaga y permite nodos profundos + grupos libres', () => {
    const { tenant, actor } = buildReadyDb();
    assert.equal(validateTopologySchema([TOPOLOGY_PRESETS.COMPACT_3[0]]).valid, false);

    const saved = saveTenantTopologySchemaRecord(
      tenant,
      {
        schema_name: 'Corporativo Aero 7 Niveles',
        preset_code: 'CORPORATE_7',
        levels: TOPOLOGY_PRESETS.CORPORATE_7,
      },
      actor
    );
    assert.equal(saved.success, true);
    assert.equal(saved.topology_schema.levels.length, 7);
    assert.equal(tenant.orgLevelLabels.level_1, 'Corporación');

    // Crear nodo de profundidad 6 y 7
    const n1 = saveOrgHierarchyNodeRecord(tenant, { nombre: 'Corp Global', codigo_unico: 'CORP1', level_depth: 1 });
    assert.equal(n1.success, true);
    let parentId = n1.node.node_id;
    for (let d = 2; d <= 7; d++) {
      const child = saveOrgHierarchyNodeRecord(tenant, {
        parent_node_id: parentId,
        nombre: `Nivel ${d} Demo`,
        codigo_unico: `N${d}DEMO`,
        level_depth: d,
      });
      assert.equal(child.success, true);
      assert.equal(child.node.level_depth, d);
      parentId = child.node.node_id;
    }

    // Grupos operativos libres (5+ equipos)
    const teamRes = saveTenantWorkTeamRecord(
      tenant,
      {
        team_code: 'SMT_NOCHE_B',
        nombre: 'Célula SMT Turno Nocturno B',
        especialidad_libre: 'Ionizadores y Tapetes SMT',
        lider_employee_number: 'EMP-1001',
        sla_horas_objetivo: 4,
      },
      actor
    );
    assert.equal(teamRes.success, true);
    assert.ok(tenant.workTeams.some((t) => t.team_code === 'SMT_NOCHE_B'));
  });

  it('2. Plantillas RBAC Multi-Planta prevalecen explícitamente sobre grupos globales SSO (Calidad Planta A, Lectura Planta B, Sin Acceso Planta C)', () => {
    const { tenant, actor } = buildReadyDb();
    tenant.ssoMappings = [
      {
        id_mapping: 'MAP-GLOBAL-ENG',
        id_sso: 'DEFAULT_SSO',
        external_group_id: 'GRP-CORP-ALL-PLANTS',
        external_group_label: 'Ingeniería Global',
        mapped_role: 'SUPERVISOR',
        mapped_site_id: 'GLOBAL',
        role_template_id: 'TPL-SUPERVISOR',
        precedence_order: 10,
        activo: true,
      },
    ];

    const customTpl = saveRbacRoleTemplateRecord(
      tenant,
      {
        code: 'QA_LEAD_A',
        nombre: 'Líder QA Planta A',
        base_role: 'ADMIN_CALIDAD',
        permissions: ['KIOSK_AUDIT', 'CAPA_CLOSE_MFA', 'SOPS_APPROVE', 'BI_VIEW'],
      },
      actor
    );
    assert.equal(customTpl.success, true);

    saveTenantIamUserRecord(
      tenant,
      {
        employee_number: 'EMP-5001',
        nombre: 'Ing. Sofía Multi-Planta',
        email: 'sofia.mp@empresa.com',
        payroll_site_id: 'PLT-A',
        sso_groups: ['GRP-CORP-ALL-PLANTS'],
        operational_scopes: [
          { plant_id: 'PLT-A', role_template_id: 'TPL-QUALITY-ENG', override_sso: true },
          { plant_id: 'PLT-B', role_template_id: 'TPL-READ-ONLY', override_sso: true },
          { plant_id: 'PLT-C', role_template_id: 'TPL-NO-ACCESS', override_sso: true },
        ],
      },
      actor
    );

    const user = tenant.iamUsers.find((u) => u.employee_number === 'EMP-5001');
    const accA = resolveEffectivePlantAccessBackend(tenant, user, 'PLT-A');
    const accB = resolveEffectivePlantAccessBackend(tenant, user, 'PLT-B');
    const accC = resolveEffectivePlantAccessBackend(tenant, user, 'PLT-C');
    const accD = resolveEffectivePlantAccessBackend(tenant, user, 'PLT-D');

    assert.equal(accA.allowed, true);
    assert.equal(accA.can_sign_official, true);
    assert.equal(accA.template_code, 'QUALITY_ENG');

    assert.equal(accB.allowed, true);
    assert.equal(accB.can_sign_official, false);
    assert.equal(accB.template_code, 'READ_ONLY');

    // Planta C bloqueada explícitamente a pesar de tener grupo SSO GLOBAL
    assert.equal(accC.allowed, false);
    assert.equal(accC.source, 'NO_ACCESS_EXPLICIT');

    // Planta D sin asignación explícita cae a grupo SSO GLOBAL
    assert.equal(accD.allowed, true);
    assert.equal(accD.source, 'SSO_GROUP_MAPPING');
  });

  it('3. Cambio de planta de nómina vía AD/Google conserva intactas las plantas operativas y notifica al Tenant Admin', () => {
    const { db, tenant, actor } = buildReadyDb();
    saveTenantIamUserRecord(
      tenant,
      {
        employee_number: 'EMP-5010',
        nombre: 'Carlos Operativo Multi',
        email: 'carlos.op@empresa.com',
        payroll_site_id: 'PLT-AZT-01',
        operational_scopes: [
          { plant_id: 'PLT-AZT-01', role_template_id: 'TPL-SUPERVISOR' },
          { plant_id: 'PLT-GDL-02', role_template_id: 'TPL-QUALITY-ENG' },
        ],
      },
      actor
    );

    const syncRes = syncPayrollSiteFromExternalIdp(
      tenant,
      {
        employee_number: 'EMP-5010',
        new_payroll_site_id: 'PLT-MTY-NOMINA',
        provider: 'GOOGLE_WORKSPACE_OIDC',
      },
      actor
    );

    assert.equal(syncRes.success, true);
    assert.equal(syncRes.previous_payroll_site_id, 'PLT-AZT-01');
    assert.equal(syncRes.new_payroll_site_id, 'PLT-MTY-NOMINA');
    assert.equal(syncRes.admin_notified, true);
    assert.equal(syncRes.operational_scopes_preserved.length, 2);
    assert.deepEqual(
      syncRes.operational_scopes_preserved.map((s) => s.plant_id),
      ['PLT-AZT-01', 'PLT-GDL-02']
    );
    assert.ok(tenant.notificaciones.some((n) => n.titulo.includes('EMP-5010')));
    const chain = verifyRevisionChain(db.revision_ledger.filter((r) => r.entity_id === 'EMP-5010'));
    assert.equal(chain.valid, true);
  });

  it('4. Importación y actualización masiva CSV/Excel + Aprobación selectiva granular con Diff (Antes → Después)', () => {
    const { db, tenant, actor } = buildReadyDb();
    const plantId = tenant.plantas[0].id_planta;

    const initialCsv = [
      'ID Empleado,Nombre,Correo (Opcional),Planta Nómina,Plantas Operativas,Plantilla RBAC,Grupo Operativo,Turno,PIN Inicial',
      `EMP-7001,Ana Piso Uno,,${plantId},${plantId}:FLOOR_AUDITOR,FLOOR_AUDITOR,TEAM-CALIDAD,T1,4321`,
      `EMP-7002,Luis Piso Dos,luis@empresa.com,${plantId},${plantId}:CAPA_TECH,CAPA_TECH,TEAM-MANTENIMIENTO,T2,8765`,
      ',Fila Invalida Sin ID,,PLT-X,,FLOOR_AUDITOR,,,',
    ].join('\n');

    const rows1 = parseBulkUsersCsv(initialCsv);
    const preview1 = previewBulkUsersImportRecord(tenant, rows1);
    assert.equal(preview1.summary.creates, 2);
    assert.equal(preview1.summary.errors, 1);

    const commit1 = commitBulkUsersImportRecord(tenant, rows1, { source: 'BULK_EXCEL' }, actor);
    assert.equal(commit1.created_count, 2);
    assert.equal(commit1.skipped_error_count, 1);

    // Segunda carga: actualiza Plantilla RBAC y Grupo Operativo de EMP-7001 (campos protegidos por política)
    const updateCsv = [
      'ID Empleado,Nombre,Correo (Opcional),Planta Nómina,Plantas Operativas,Plantilla RBAC,Grupo Operativo,Turno',
      `EMP-7001,Ana Piso Uno Actualizada,,${plantId},${plantId}:SUPERVISOR_EPA,SUPERVISOR_EPA,TEAM-PRODUCCION,T1`,
    ].join('\n');
    const rows2 = parseBulkUsersCsv(updateCsv);
    const preview2 = previewBulkUsersImportRecord(tenant, rows2);
    assert.equal(preview2.summary.pending_approval_updates, 1);

    const commit2 = commitBulkUsersImportRecord(tenant, rows2, { source: 'BULK_EXCEL' }, actor);
    assert.equal(commit2.queued_approval_count, 1);
    assert.equal(commit2.created_change_request_ids.length, 1);

    // Aprobación selectiva: aprobar cambio de Grupo Operativo, RECHAZAR cambio de Plantilla RBAC
    const req = tenant.pendingChangeRequests.find((r) => r.request_id === commit2.created_change_request_ids[0]);
    assert.ok(req);
    const teamChange = req.changes.find((c) => c.field === 'work_team_id');
    const rbacChange = req.changes.find((c) => c.field === 'rbac_template' || c.field === 'operational_scopes');
    assert.ok(teamChange && rbacChange);

    const resolved = resolveSelectiveChangeRequestDiff(
      tenant,
      {
        request_id: req.request_id,
        decisions: {
          [teamChange.change_id]: 'APPROVED',
          [rbacChange.change_id]: 'REJECTED',
        },
      },
      actor
    );
    assert.equal(resolved.success, true);
    assert.deepEqual(resolved.approved_fields, ['work_team_id']);
    assert.equal(resolved.rejected_fields.length, 1);
    assert.equal(resolved.user.work_team_id, 'TEAM-PRODUCCION');
    // Plantilla RBAC se mantuvo en FLOOR_AUDITOR porque fue rechazada
    assert.equal(resolved.user.operational_scopes[0].role_template_id, 'TPL-FLOOR-AUDITOR');
    assert.ok(db.revision_ledger.some((r) => r.entity_id === 'EMP-7001' && r.change_reason.includes('Aprobación selectiva Diff')));
  });

  it('5. QR Smart Onboarding Gate: valida los 3 modos configurables sin exponer datos sensibles', () => {
    const { tenant, actor } = buildReadyDb();
    const asset = tenant.activos[0];

    // Modo 1: PRELOADED_PADRON_SSO — usuario pre-cargado sin PIN configura su PIN al vuelo
    saveTenantIamUserRecord(
      tenant,
      {
        employee_number: 'EMP-8100',
        nombre: 'Operador Pre-Cargado',
        payroll_site_id: asset.id_planta,
        operational_scopes: [{ plant_id: asset.id_planta, role_template_id: 'TPL-FLOOR-AUDITOR' }],
      },
      actor
    );
    saveQrOnboardingGatePolicyRecord(tenant, { mode: 'PRELOADED_PADRON_SSO' });
    const g1 = evaluateQrSmartOnboardingGate(tenant, asset, 'EMP-8100');
    assert.equal(g1.action, 'PROMPT_FIRST_ACCESS_PIN_SETUP');
    assert.equal(g1.context.asset_id, asset.id_activo);

    const pinSet = setupFirstAccessPinFromQrGate(tenant, { employee_number: 'EMP-8100', pin: '5511' });
    assert.equal(pinSet.success, true);
    const g1After = evaluateQrSmartOnboardingGate(tenant, asset, 'EMP-8100');
    assert.equal(g1After.action, 'PROMPT_PIN_VERIFY');

    // Modo 2: FLOOR_SELF_REGISTER_APPROVAL — usuario nuevo solicita alta, queda solo triaje hasta aprobación RBAC
    saveQrOnboardingGatePolicyRecord(tenant, { mode: 'FLOOR_SELF_REGISTER_APPROVAL' });
    const g2 = evaluateQrSmartOnboardingGate(tenant, asset, 'EMP-NEW-99');
    assert.equal(g2.action, 'ALLOW_SELF_REGISTRATION');
    assert.equal(g2.can_sign_official, false);

    const reg = submitQrOnboardingRegistration(tenant, {
      employee_number: 'EMP-NEW-99',
      nombre: 'Operador Nuevo Piso',
      plant_id: asset.id_planta,
      org_node_id: asset.org_node_id,
      asset_id: asset.id_activo,
      pin: '3344',
    });
    assert.equal(reg.success, true);
    const g2Pending = evaluateQrSmartOnboardingGate(tenant, asset, 'EMP-NEW-99');
    assert.equal(g2Pending.action, 'PENDING_APPROVAL_TRIAJE_ONLY');
    assert.equal(g2Pending.can_submit_triaje, true);
    assert.equal(g2Pending.can_sign_official, false);

    // Aprobación 1-clic por admin habilita firmas oficiales
    const approved = reviewQrOnboardingRequestRecord(
      tenant,
      { request_id: reg.request.request_id, decision: 'APPROVE', role_template_id: 'TPL-FLOOR-AUDITOR' },
      actor
    );
    assert.equal(approved.success, true);
    assert.equal(approved.user.status, 'ACTIVE');
    const g2Approved = evaluateQrSmartOnboardingGate(tenant, asset, 'EMP-NEW-99');
    assert.equal(g2Approved.action, 'PROMPT_PIN_VERIFY');
    assert.equal(g2Approved.can_sign_official, true);

    // Modo 3: CLOSED_PLANT_AUTHORIZED_ONLY — bloquea desconocidos y notifica supervisor
    saveQrOnboardingGatePolicyRecord(tenant, { mode: 'CLOSED_PLANT_AUTHORIZED_ONLY', notify_quadrant_supervisor_on_block: true });
    const g3 = evaluateQrSmartOnboardingGate(tenant, asset, 'EMP-INTRUSO-01');
    assert.equal(g3.action, 'BLOCKED_NOTIFY_SUPERVISOR');
    assert.equal(g3.supervisor_notified, true);
    assert.equal(g3.can_sign_official, false);
    assert.equal(g3.can_submit_triaje, false);
  });

  it('6. Baja con motivo configurable + Handover automático de CAPAs abiertos hacia Líder del Grupo + UniversalRevisionLedger', () => {
    const { db, tenant, actor } = buildReadyDb();
    saveTenantLifecyclePolicyRecord(tenant, { offboarding_mode: 'IMMEDIATE_AUTO', auto_handover_to_team_leader: true });

    saveTenantIamUserRecord(
      tenant,
      {
        employee_number: 'EMP-6100',
        nombre: 'Técnico Saliente',
        email: 'saliente@empresa.com',
        payroll_site_id: tenant.plantas[0].id_planta,
        work_team_id: 'TEAM-MANTENIMIENTO',
        operational_scopes: [{ plant_id: tenant.plantas[0].id_planta, role_template_id: 'TPL-CAPA-TECH' }],
      },
      actor
    );

    // Asignar un CAPA abierto y una auditoría histórica al técnico saliente
    tenant.tickets.push({
      id_ticket: 'TKT-HANDOVER-99',
      id_activo: tenant.activos[0].id_activo,
      estado: 'ABIERTO',
      asignado_a_nombre: 'Técnico Saliente',
      asignado_a_email: 'saliente@empresa.com',
      asignado_a_employee_number: 'EMP-6100',
      notas: 'Tapete fuera de rango',
    });
    tenant.auditorias.push({
      id_auditoria: 'AUD-HIST-6100',
      id_activo: tenant.activos[0].id_activo,
      operator_employee_number: 'EMP-6100',
      usuario: 'saliente@empresa.com',
      dictamen: 'CUMPLE',
    });

    const offRes = requestOrExecuteUserOffboarding(
      tenant,
      { employee_number: 'EMP-6100', reason: 'RENUNCIA_VOLUNTARIA' },
      actor
    );

    assert.equal(offRes.success, true);
    assert.equal(offRes.mode_executed, 'IMMEDIATE_AUTO');
    assert.equal(offRes.historical_records_preserved.audits_preserved, 1);
    assert.ok(offRes.handover.reassigned_open_capas.includes('TKT-HANDOVER-99'));
    assert.ok(offRes.handover.revision_code);

    const movedTicket = tenant.tickets.find((t) => t.id_ticket === 'TKT-HANDOVER-99');
    assert.equal(movedTicket.handover_from_employee_number, 'EMP-6100');
    assert.notEqual(movedTicket.asignado_a_employee_number, 'EMP-6100');
    // Auditoría histórica intacta
    assert.ok(tenant.auditorias.some((a) => a.id_auditoria === 'AUD-HIST-6100' && a.operator_employee_number === 'EMP-6100'));
    const ledgerForEmp = db.revision_ledger.filter((r) => r.entity_id === 'EMP-6100');
    assert.equal(verifyRevisionChain(ledgerForEmp).valid, true);
  });

  it('7. Rotación temporal con auto-retorno automático y herencia de auditorías por grupo (Ease-style)', () => {
    const { tenant, actor } = buildReadyDb();
    const plantA = tenant.plantas[0].id_planta;
    const shift1 = tenant.turnos[0].id_turno;
    const shift2 = tenant.turnos[1]?.id_turno || shift1;
    const protocolId = tenant.formularios[0].id_formulario;

    saveTenantIamUserRecord(
      tenant,
      {
        employee_number: 'EMP-ROT-01',
        nombre: 'Operador Rotativo',
        payroll_site_id: plantA,
        work_team_id: 'TEAM-CALIDAD',
        base_shift_id: shift1,
        operational_scopes: [{ plant_id: plantA, role_template_id: 'TPL-FLOOR-AUDITOR' }],
      },
      actor
    );

    saveGroupAuditScheduleRecord(tenant, {
      schedule_id: 'SCH-MANT-T2',
      nombre: 'Ronda Mantenimiento Turno 2',
      checklist_id: protocolId,
      plant_id: 'PLT-APOYO-02',
      work_team_id: 'TEAM-MANTENIMIENTO',
      shift_id: shift2,
      recurrence_rule: 'PER_SHIFT',
    });

    const rotStart = new Date('2026-06-01T00:00:00.000Z');
    const rotDuring = new Date('2026-06-05T12:00:00.000Z');
    const rotAfter = new Date('2026-06-20T00:00:00.000Z');

    const created = createRosterRotationRecord(
      tenant,
      {
        employee_numbers: ['EMP-ROT-01'],
        target_plant_id: 'PLT-APOYO-02',
        target_work_team_id: 'TEAM-MANTENIMIENTO',
        target_shift_id: shift2,
        target_role_template_id: 'TPL-FLOOR-AUDITOR',
        start_date: rotStart.toISOString(),
        end_date: '2026-06-15T23:59:59.000Z',
        reason: 'Apoyo 2 semanas Proyecto B',
      },
      actor,
      rotDuring
    );
    assert.equal(created.success, true);
    assert.equal(created.rotation.status, 'ACTIVE');

    // Durante la vigencia hereda las auditorías del grupo destino
    const auditsDuring = resolveEffectiveAuditsForEmployee(tenant, 'EMP-ROT-01', rotDuring);
    assert.ok(auditsDuring.some((a) => a.schedule_id === 'SCH-MANT-T2' && a.inherited_via === 'ACTIVE_ROTATION'));

    // Al vencer fecha fin, restaura automáticamente asignación base
    const rec = reconcileActiveRosterRotations(tenant, rotAfter, actor);
    assert.ok(rec.restored_ids.includes(created.rotation.rotation_id));
    const userAfter = tenant.iamUsers.find((u) => u.employee_number === 'EMP-ROT-01');
    assert.equal(userAfter.work_team_id, 'TEAM-CALIDAD');
    assert.equal(userAfter.base_shift_id, shift1);
    assert.equal(userAfter.operational_scopes.some((s) => s.plant_id === 'PLT-APOYO-02'), false);

    // Parser CSV de rotaciones semanales
    const parsedRots = parseBulkRotationsCsv(
      'ID Empleado,Planta Destino,Grupo Destino,Turno Destino,Fecha Inicio,Fecha Fin,Motivo\nEMP-ROT-01,PLT-APOYO-02,TEAM-MANTENIMIENTO,T2,2026-07-01,2026-07-14,Semana 27'
    );
    assert.equal(parsedRots.length, 1);
    assert.deepEqual(parsedRots[0].employee_numbers, ['EMP-ROT-01']);
  });

  it('8. Blindaje anti-suplantación ALCOA+: Kiosco (PIN/NFC + bloqueo tras 3 fallos + 45s auto-lock) y Web sin correo (Token + Password + TOTP + Step-Up MFA)', () => {
    const { tenant } = buildReadyDb();
    const plantId = tenant.plantas[0].id_planta;

    // 1. Kiosco NFC + PIN válido para operador sin correo EMP-9001 (PIN 2468)
    const okNfc = authenticateKioskByEmployeePin(tenant, {
      badge_code: 'NFC-9001',
      pin: '2468',
      plant_id: plantId,
    });
    assert.equal(okNfc.success, true);
    assert.equal(okNfc.auth_method, 'NFC_BADGE_PIN');
    assert.equal(okNfc.inactivity_lock_seconds, 45);
    assert.equal(okNfc.auto_lock_after_audit, true);

    // 2. Tres intentos fallidos bloquean temporalmente la credencial
    const f1 = authenticateKioskByEmployeePin(tenant, { employee_number: 'EMP-9001', pin: '0000', plant_id: plantId });
    const f2 = authenticateKioskByEmployeePin(tenant, { employee_number: 'EMP-9001', pin: '0000', plant_id: plantId });
    const f3 = authenticateKioskByEmployeePin(tenant, { employee_number: 'EMP-9001', pin: '0000', plant_id: plantId });
    assert.equal(f1.code, 'INVALID_PIN');
    assert.equal(f2.remaining_attempts, 1);
    assert.equal(f3.code, 'PIN_LOCKED_OUT');
    assert.ok(f3.locked_until);

    // Incluso con PIN correcto, sigue bloqueado mientras no venza el lockout
    const blockedGoodPin = authenticateKioskByEmployeePin(tenant, { employee_number: 'EMP-9001', pin: '2468', plant_id: plantId });
    assert.equal(blockedGoodPin.code, 'PIN_LOCKED_OUT');

    // 3. Activación Web + TOTP RFC 6238 + Step-Up MFA para empleado sin correo
    const tok = issueEmployeeOnboardingToken(tenant, 'EMP-9001', 24);
    assert.equal(tok.success, true);
    assert.ok(tok.onboarding_token);

    const act = activateEmployeeWebCredentials(tenant, {
      employee_number: 'EMP-9001',
      onboarding_token: tok.onboarding_token,
      new_password: 'MiPasswordSegura#2026',
      enable_totp: true,
      enable_passkey: true,
    });
    assert.equal(act.success, true);
    assert.equal(act.totp_enabled, true);
    assert.ok(act.totp_secret);

    const validTotp = computeTotpCode(act.totp_secret);

    // Login web falla sin TOTP válido y triunfa con TOTP correcto
    const badLogin = authenticateWebByEmployeeNumber(tenant, {
      employee_number: 'EMP-9001',
      password: 'MiPasswordSegura#2026',
      totp_code: '000000',
    });
    assert.equal(badLogin.success, false);
    assert.equal(badLogin.code, 'INVALID_TOTP');

    const goodLogin = authenticateWebByEmployeeNumber(tenant, {
      employee_number: 'EMP-9001',
      password: 'MiPasswordSegura#2026',
      totp_code: validTotp,
      plant_id: plantId,
    });
    assert.equal(goodLogin.success, true);
    assert.equal(goodLogin.session.employee_number, 'EMP-9001');
    assert.equal(goodLogin.session.auth_method, 'EMPLOYEE_PASSWORD_TOTP');

    // Step-Up MFA TOTP y Passkey para firmas CAPA / SOP
    const mfaTotp = verifyEmployeeStepUpMfa(tenant, { employee_number: 'EMP-9001', totp_code: validTotp });
    assert.equal(mfaTotp.verified, true);
    assert.equal(mfaTotp.method, 'TOTP');

    const mfaPasskey = verifyEmployeeStepUpMfa(tenant, { employee_number: 'EMP-9001', passkey_assertion: 'biometric-ok' });
    assert.equal(mfaPasskey.verified, true);
    assert.equal(mfaPasskey.method, 'PASSKEY');
  });
});
