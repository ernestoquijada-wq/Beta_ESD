import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureOla5Sprint2State } from '../cloud-simulator-api/ola5Sprint2Engine.mjs';
import {
  commitBulkUsersImportRecord,
  ensureTenantIamOrgState,
  previewBulkUsersImportRecord,
  saveTenantIamUserRecord,
} from '../cloud-simulator-api/iamOrgCoreEngine.mjs';
import { buildBulkUserErrorWorkbookSheets } from '../src/domain/services/EnterpriseIamOrgService';
import {
  computePlanComplianceMetrics,
  evaluateScheduleWindowState,
} from '../src/domain/services/AuditPlanScheduleEngine';

const ROOT = process.cwd();

describe('Unit 43 — Conciliación Masiva de Colaboradores (Excel/CSV) y Refinamiento Lean de Protocolos y Checklists', () => {
  it('1. Clasifica NUEVO, ACTUALIZACIÓN, SIN CAMBIOS, DUPLICADOS/ERRORES y NO VIENEN EN ESTE ARCHIVO (sin auto-bajas)', () => {
    const db = createInitialDatabase();
    ensureOla5Sprint2State(db);
    ensureTenantIamOrgState(db);
    const tenant = db.tenants['TNT-ELECTRO-01'];
    const defaultPlant = tenant.plantas[0].id_planta;

    // Garantizar al menos 2 colaboradores activos en la semilla determinista
    if ((tenant.iamUsers || []).filter((u: { status: string }) => u.status === 'ACTIVE').length < 2) {
      saveTenantIamUserRecord(
        tenant,
        { employee_number: 'EMP-SEED-01', nombre: 'Carlos Activo 1', payroll_site_id: defaultPlant, status: 'ACTIVE' },
        { email: 'admin@electrotech-ems.com', rol: 'CLIENT_ADMIN' }
      );
      saveTenantIamUserRecord(
        tenant,
        { employee_number: 'EMP-SEED-02', nombre: 'María Activa 2', payroll_site_id: defaultPlant, status: 'ACTIVE' },
        { email: 'admin@electrotech-ems.com', rol: 'CLIENT_ADMIN' }
      );
    }

    const activeUsers = (tenant.iamUsers || []).filter((u: { status: string }) => u.status === 'ACTIVE');
    assert.ok(activeUsers.length >= 2, 'La semilla debe contener al menos 2 colaboradores activos');

    const firstUser = activeUsers[0];
    const secondUser = activeUsers[1];

    const rows = [
      // 1. NUEVO
      {
        row_number: 2,
        employee_number: 'EMP-NEW-901',
        nombre: 'Sofía Mendoza',
        email: 'sofia.mendoza@electrotech-ems.com',
        payroll_site_id: defaultPlant,
        role_template_code: 'FLOOR_AUDITOR',
        base_shift_code: 'T1',
        initial_pin: '4589',
      },
      // 2. ACTUALIZACIÓN (cambio de nombre del primero)
      {
        row_number: 3,
        employee_number: firstUser.employee_number,
        nombre: `${firstUser.nombre} (Editado)`,
        payroll_site_id: firstUser.payroll_site_id,
      },
      // 3. DUPLICADO intra-archivo del primero
      {
        row_number: 4,
        employee_number: firstUser.employee_number,
        nombre: 'Duplicado En Archivo',
        payroll_site_id: firstUser.payroll_site_id,
      },
      // 4. ERROR por PIN menor a 4 dígitos
      {
        row_number: 5,
        employee_number: 'EMP-ERR-902',
        nombre: 'Error PIN Corto',
        payroll_site_id: defaultPlant,
        initial_pin: '12',
      },
    ];

    const preview = previewBulkUsersImportRecord(tenant, rows);
    assert.equal(preview.success, true);
    assert.equal(preview.summary.creates, 1);
    assert.equal(preview.summary.direct_updates + preview.summary.pending_approval_updates, 1);
    assert.equal(preview.summary.errors, 2);
    assert.equal(preview.summary.duplicates, 1);
    assert.equal(preview.rows[2].action, 'ERROR');
    assert.equal(preview.rows[2].is_duplicate, true);
    assert.equal(preview.rows[3].action, 'ERROR');

    // Detección segura de colaboradores activos que NO vienen en el archivo
    assert.ok(
      (preview.missing_active_users || []).some(
        (m: { employee_number: string }) => m.employee_number === secondUser.employee_number
      ),
      'Debe listar a los colaboradores activos ausentes en el archivo sin desactivarlos'
    );

    // Exportación Excel solo con filas de error + columna Motivo_Error
    const errorSheets = buildBulkUserErrorWorkbookSheets(
      preview.rows.filter((r: { action: string }) => r.action === 'ERROR')
    );
    assert.equal(errorSheets.length, 1);
    assert.equal(errorSheets[0].rows.length, 2);
    assert.equal(errorSheets[0].headers[errorSheets[0].headers.length - 1], 'Motivo_Error');

    // Commit SIN confirmar bajas -> jamás desactiva ni encola baja de secondUser
    const commitSafe = commitBulkUsersImportRecord(
      tenant,
      rows,
      { source: 'BULK_EXCEL' },
      { email: 'admin@electrotech-ems.com', rol: 'CLIENT_ADMIN' }
    );
    assert.equal(commitSafe.success, true);
    assert.equal(commitSafe.created_count, 1);
    assert.equal(commitSafe.skipped_error_count, 2);
    assert.equal(commitSafe.offboarding_queued_count, 0);
    const secondAfterSafe = (tenant.iamUsers || []).find(
      (u: { employee_number: string }) => u.employee_number === secondUser.employee_number
    );
    assert.equal(secondAfterSafe.status, 'ACTIVE', 'Nunca debe desactivar ausentes sin confirmación explícita');

    // Commit CON confirmación explícita de posible baja -> encola OFFBOARDING_REQUEST auditable (aún sin borrado destructivo)
    const commitConfirmed = commitBulkUsersImportRecord(
      tenant,
      [{ row_number: 2, employee_number: firstUser.employee_number, nombre: firstUser.nombre, payroll_site_id: firstUser.payroll_site_id }],
      { source: 'BULK_EXCEL', confirm_missing_offboarding_employee_numbers: [secondUser.employee_number] },
      { email: 'admin@electrotech-ems.com', rol: 'CLIENT_ADMIN' }
    );
    assert.equal(commitConfirmed.success, true);
    assert.equal(commitConfirmed.offboarding_queued_count, 1);
    assert.equal(
      (tenant.pendingChangeRequests || []).some(
        (req: { request_kind: string; employee_number: string }) =>
          req.request_kind === 'OFFBOARDING_REQUEST' && req.employee_number === secondUser.employee_number
      ),
      true
    );
  });

  it('2. Elimina RecurrenceConfigEditor y casillas repetidas por pregunta en QualityEngineView, dejando Tipo de Lista y botón Paso 3', () => {
    const qualitySrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/calidad/QualityEngineView.tsx'),
      'utf8'
    );
    const bulkUsersUiSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/admin/IamBulkDiffLifecycleSubpanels.tsx'),
      'utf8'
    );

    // QualityEngineView limpio (sin RecurrenceConfigEditor ni checkboxes repetidos por pregunta)
    assert.equal(qualitySrc.includes('RecurrenceConfigEditor'), false);
    assert.equal(qualitySrc.includes('Notificación Preventiva'), false);
    assert.equal(qualitySrc.includes('checked={rel.aplica_auditoria}'), false);
    assert.equal(qualitySrc.includes('checked={rel.aplica_verificacion}'), false);
    assert.ok(qualitySrc.includes('Tipo de Lista'));
    assert.ok(qualitySrc.includes('Auditoría de Proceso'));
    assert.ok(qualitySrc.includes('Verificación Técnica'));
    assert.ok(qualitySrc.includes('Programar en Calendario (Paso 3) →'));

    // IamBulkDiffLifecycleSubpanels con botón Excel de errores y detección segura de ausentes
    assert.ok(bulkUsersUiSrc.includes('buildBulkUserErrorWorkbookSheets'));
    assert.ok(bulkUsersUiSrc.includes('No vienen en este archivo'));
    assert.ok(bulkUsersUiSrc.includes('confirm_missing_offboarding_employee_numbers'));
  });

  it('3. Valida los 4 estados de ventana (Programada, Activa, Por Vencer, Vencida) y métricas de puntualidad en planes', () => {
    const baseSchedule = {
      schedule_id: 'SCH-WIN-1',
      nombre: 'Verificación Corte 10:00 AM',
      plan_type: 'VERIFICACION' as const,
      checklist_id: 'FRM-01',
      plant_id: 'PLT-AZT-01',
      all_plant: true,
      assigned_zone_ids: [],
      work_team_id: 'TEAM-1',
      shift_id: 'T1',
      recurrence_rule: 'DAILY' as const,
      deadline_mode: 'FIXED_CUTOFF_TIME' as const,
      deadline_cutoff_time: '10:00',
      warning_before_minutes: 60,
      expiry_policy: 'BLOCK_AND_ESCALATE' as const,
      activo: true,
      completions: [],
    };
    const shifts = [{ id_turno: 'T1', nombre_turno: 'Matutino', hora_inicio: '07:00', hora_fin: '15:00' }];

    // 06:30 en plan END_OF_SHIFT (turno inicia 07:00) -> Programada
    const shiftSchedule = { ...baseSchedule, deadline_mode: 'END_OF_SHIFT' as const };
    const winScheduled = evaluateScheduleWindowState(shiftSchedule as never, shifts, new Date(2030, 5, 10, 6, 30, 0));
    assert.equal(winScheduled.status, 'SCHEDULED');
    assert.equal(winScheduled.label, 'Programada');

    // 08:00 -> Activa (2 horas antes del corte 10:00)
    const winActive = evaluateScheduleWindowState(baseSchedule as never, shifts, new Date(2030, 5, 10, 8, 0, 0));
    assert.equal(winActive.status, 'ACTIVE');
    assert.equal(winActive.label, 'Activa');

    // 09:20 -> Por Vencer (40 min antes del corte 10:00, dentro de warning 60m)
    const winWarning = evaluateScheduleWindowState(baseSchedule as never, shifts, new Date(2030, 5, 10, 9, 20, 0));
    assert.equal(winWarning.status, 'DUE_SOON');
    assert.equal(winWarning.label, 'Por Vencer');

    // 10:15 -> Vencida (después del corte 10:00, bloqueada y escalada al Supervisor)
    const winExpired = evaluateScheduleWindowState(baseSchedule as never, shifts, new Date(2030, 5, 10, 10, 15, 0));
    assert.equal(winExpired.status, 'EXPIRED');
    assert.equal(winExpired.label, 'Vencida');
    assert.equal(winExpired.canExecuteNow, false);
    assert.equal(winExpired.escalationRequired, true);

    const summary = computePlanComplianceMetrics([baseSchedule as never], [], [], 0, shifts, new Date(2030, 5, 10, 10, 15, 0));
    assert.equal(summary.totalExpired >= 1 || summary.verificationExpired >= 1, true);
  });
});
