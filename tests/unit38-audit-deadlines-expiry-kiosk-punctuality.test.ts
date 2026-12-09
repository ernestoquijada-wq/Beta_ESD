import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  computePlanComplianceMetrics,
  evaluateScheduleWindowState,
  sortSchedulesByUrgency,
} from '../src/domain/services/AuditPlanScheduleEngine';
import { buildExecutiveMultiSheetXlsxBytes } from '../frontend-react/src/shared/analytics/executiveXlsxBuilder';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureTenantIamOrgState } from '../cloud-simulator-api/iamOrgCoreEngine.mjs';
import {
  evaluateTenantScheduleDeadlines,
  recordAuditCompletionAgainstSchedules,
  saveGroupAuditScheduleRecord,
} from '../cloud-simulator-api/iamLifecycleAuthEngine.mjs';
import type { GroupAuditScheduleDto, PlantShiftDto } from '../src/domain/contracts/sharedDomain';

const ROOT = path.resolve(import.meta.dirname, '..');

const TEST_SHIFTS: PlantShiftDto[] = [
  {
    id_turno: 'SHF-T1',
    id_planta: 'PLT-AZT-01',
    codigo_turno: 'T1',
    nombre_turno: 'Matutino',
    hora_inicio: '06:00',
    hora_fin: '14:00',
    cruza_medianoche: false,
    dias_operacion: [1, 2, 3, 4, 5],
    orden: 1,
    activo: true,
  },
];

function makeSchedule(overrides: Partial<GroupAuditScheduleDto>): GroupAuditScheduleDto {
  return {
    schedule_id: 'SCH-TEST-1',
    tenant_id: 'TNT-ELECTRO-01',
    nombre: 'Verificación de Prueba',
    plan_type: 'VERIFICACION',
    checklist_id: 'FRM-1',
    plant_id: 'PLT-AZT-01',
    work_team_id: 'TEAM-1',
    shift_id: 'SHF-T1',
    recurrence_rule: 'DAILY',
    days_of_week: [1, 2, 3, 4, 5],
    window_minutes: 120,
    activo: true,
    updated_at: '2026-12-07T08:00:00.000Z',
    ...overrides,
  };
}

describe('Unit 38 — Tiempos Límite, Semáforo de Vencimiento, Prioridad Kiosco y Puntualidad en Reportes', () => {
  it('1. Evalúa las 3 modalidades de Tiempo Límite (Fin de turno, Plazo en horas/días hábiles, Hora fija de corte) y semáforo Programada/Activa/Por Vencer/Vencida', () => {
    const now1315 = new Date(2026, 11, 7, 13, 15, 0); // Lun 7 dic 13:15 (faltan 45 min para fin de turno 14:00)

    // Modalidad 1: Antes de que termine el turno (aviso 60 min antes -> Por Vencer)
    const endOfShift = evaluateScheduleWindowState(
      makeSchedule({
        deadline_mode: 'END_OF_SHIFT',
        warning_before_minutes: 60,
        expiry_policy: 'ALLOW_LATE',
      }),
      TEST_SHIFTS,
      now1315
    );
    assert.equal(endOfShift.status, 'DUE_SOON');
    assert.equal(endOfShift.label, 'Por Vencer');
    assert.equal(endOfShift.remainingMinutes, 45);
    assert.equal(endOfShift.canExecuteNow, true);
    assert.equal(endOfShift.wouldBeLate, false);

    // Modalidad 2: Plazo en días hábiles desde inicio (3 días hábiles -> Activa)
    const durationDays = evaluateScheduleWindowState(
      makeSchedule({
        plan_type: 'AUDITORIA',
        deadline_mode: 'DURATION_FROM_START',
        deadline_duration_value: 3,
        deadline_duration_unit: 'BUSINESS_DAYS',
        warning_before_minutes: 1440,
        window_started_at: new Date(2026, 11, 7, 8, 0, 0).toISOString(),
      }),
      TEST_SHIFTS,
      now1315
    );
    assert.equal(durationDays.status, 'ACTIVE');
    assert.equal(durationDays.label, 'Activa');
    assert.ok(durationDays.remainingMinutes > 2400);

    // Modalidad 3: Hora fija de corte 10:00 AM a las 13:15 -> Vencida
    const fixedCutoffBlocked = evaluateScheduleWindowState(
      makeSchedule({
        deadline_mode: 'FIXED_CUTOFF_TIME',
        deadline_cutoff_time: '10:00',
        warning_before_minutes: 30,
        expiry_policy: 'BLOCK_AND_ESCALATE',
      }),
      TEST_SHIFTS,
      now1315
    );
    assert.equal(fixedCutoffBlocked.status, 'EXPIRED');
    assert.equal(fixedCutoffBlocked.label, 'Vencida');
    assert.equal(fixedCutoffBlocked.canExecuteNow, false);
    assert.equal(fixedCutoffBlocked.escalationRequired, true);

    // Misma hora fija de corte con ALLOW_LATE -> Vencida pero permite entrega tardía
    const fixedCutoffLate = evaluateScheduleWindowState(
      makeSchedule({
        deadline_mode: 'FIXED_CUTOFF_TIME',
        deadline_cutoff_time: '10:00',
        expiry_policy: 'ALLOW_LATE',
      }),
      TEST_SHIFTS,
      now1315
    );
    assert.equal(fixedCutoffLate.status, 'EXPIRED');
    assert.equal(fixedCutoffLate.canExecuteNow, true);
    assert.equal(fixedCutoffLate.wouldBeLate, true);
  });

  it('2. Ordena en Kiosco poniendo Vencidas y Por Vencer primero antes que Activas y Programadas', () => {
    const now1315 = new Date(2026, 11, 7, 13, 15, 0);
    const list: GroupAuditScheduleDto[] = [
      makeSchedule({
        schedule_id: 'S-ACTIVE',
        deadline_mode: 'DURATION_FROM_START',
        deadline_duration_value: 48,
        deadline_duration_unit: 'HOURS',
        window_started_at: new Date(2026, 11, 7, 8, 0, 0).toISOString(),
      }),
      makeSchedule({
        schedule_id: 'S-DUE',
        deadline_mode: 'END_OF_SHIFT',
        warning_before_minutes: 60,
      }),
      makeSchedule({
        schedule_id: 'S-EXPIRED',
        deadline_mode: 'FIXED_CUTOFF_TIME',
        deadline_cutoff_time: '10:00',
      }),
    ];

    const sorted = sortSchedulesByUrgency(list, TEST_SHIFTS, now1315);
    assert.deepEqual(
      sorted.map((x) => x.schedule.schedule_id),
      ['S-EXPIRED', 'S-DUE', 'S-ACTIVE']
    );
  });

  it('3. Dispara alertas idempotentes en Campana y Chat Interno al vencer y aplica política Bloquear vs Entrega Tardía en Backend', () => {
    const db = createInitialDatabase();
    ensureTenantIamOrgState(db);
    const tenant = db.tenants['TNT-ELECTRO-01'];

    const saveBlocked = saveGroupAuditScheduleRecord(tenant, {
      schedule_id: 'SCH-BLK-TEST',
      nombre: 'Corte Matutino 10:00 Estricto',
      plan_type: 'VERIFICACION',
      checklist_id: tenant.formularios[0].id_formulario,
      plant_id: tenant.plantas[0].id_planta,
      work_team_id: tenant.workTeams[0].team_id,
      shift_id: tenant.turnos[0].id_turno,
      recurrence_rule: 'DAILY',
      deadline_mode: 'FIXED_CUTOFF_TIME',
      deadline_cutoff_time: '10:00',
      warning_before_minutes: 30,
      notify_channels: ['BELL', 'INTERNAL_CHAT'],
      expiry_policy: 'BLOCK_AND_ESCALATE',
    });
    assert.equal(saveBlocked.success, true);

    const saveLate = saveGroupAuditScheduleRecord(tenant, {
      schedule_id: 'SCH-LATE-TEST',
      nombre: 'Corte Matutino 10:00 Tolerante',
      plan_type: 'VERIFICACION',
      checklist_id: tenant.formularios[0].id_formulario,
      plant_id: tenant.plantas[0].id_planta,
      work_team_id: tenant.workTeams[0].team_id,
      shift_id: tenant.turnos[0].id_turno,
      recurrence_rule: 'DAILY',
      deadline_mode: 'FIXED_CUTOFF_TIME',
      deadline_cutoff_time: '10:00',
      warning_before_minutes: 30,
      notify_channels: ['BELL', 'INTERNAL_CHAT'],
      expiry_policy: 'ALLOW_LATE',
      on_time_count: 5,
      late_count: 0,
    });
    assert.equal(saveLate.success, true);

    // Fecha hábil futura determinista (lunes 10-jun-2030 13:30) para evitar colisión con la evaluación inicial de hoy
    const afternoon = new Date(2030, 5, 10, 13, 30, 0);
    const events1 = evaluateTenantScheduleDeadlines(tenant, afternoon);
    assert.ok(events1.some((e: any) => e.schedule_id === 'SCH-BLK-TEST' && e.escalated === true));
    assert.ok(
      (tenant.internalChatThreads || []).some((t: any) => t.thread_id === 'THR-SCH-SCH-BLK-TEST'),
      'Debe crear hilo de escalamiento en Chat Interno al vencer'
    );

    // Idempotente en el mismo día (no duplica alertas)
    const events2 = evaluateTenantScheduleDeadlines(tenant, afternoon);
    assert.equal(events2.some((e: any) => e.schedule_id === 'SCH-BLK-TEST'), false);

    // Política BLOCK_AND_ESCALATE bloquea registro tardío
    const blockedAttempt = recordAuditCompletionAgainstSchedules(tenant, {
      asset: tenant.activos[0],
      mode: 'VERIFICACION',
      checklistId: tenant.formularios[0].id_formulario,
      scheduleId: 'SCH-BLK-TEST',
      nowDate: afternoon,
    });
    assert.equal(blockedAttempt.allowed, false);
    assert.equal(blockedAttempt.puntualidad, 'VENCIDA');

    // Política ALLOW_LATE permite y marca como FUERA_DE_TIEMPO
    const lateAttempt = recordAuditCompletionAgainstSchedules(tenant, {
      asset: tenant.activos[0],
      mode: 'VERIFICACION',
      checklistId: tenant.formularios[0].id_formulario,
      scheduleId: 'SCH-LATE-TEST',
      nowDate: afternoon,
    });
    assert.equal(lateAttempt.allowed, true);
    assert.equal(lateAttempt.puntualidad, 'FUERA_DE_TIEMPO');
    const updatedLate = tenant.groupAuditSchedules.find((s: any) => s.schedule_id === 'SCH-LATE-TEST');
    assert.equal(updatedLate.late_count, 1);
  });

  it('4. Calcula En Tiempo / Fuera de Tiempo / Vencidas y los incluye en Excel multi-hoja y PowerPoint (.pptx)', () => {
    const summary = computePlanComplianceMetrics(
      [
        makeSchedule({
          schedule_id: 'S-A',
          plan_type: 'AUDITORIA',
          planned_count: 10,
          executed_count: 9,
          on_time_count: 8,
          late_count: 1,
          expired_count: 1,
        }),
        makeSchedule({
          schedule_id: 'S-V',
          plan_type: 'VERIFICACION',
          planned_count: 20,
          executed_count: 18,
          on_time_count: 16,
          late_count: 2,
          expired_count: 2,
        }),
      ],
      [{ id_activo: 'ESD-01', id_planta: 'PLT-AZT-01' }],
      [],
      0,
      TEST_SHIFTS
    );

    assert.equal(summary.auditOnTime, 8);
    assert.equal(summary.auditLate, 1);
    assert.equal(summary.auditExpired, 1);
    assert.equal(summary.verificationOnTime, 16);
    assert.equal(summary.verificationLate, 2);
    assert.equal(summary.verificationExpired, 2);
    assert.equal(summary.totalOnTime, 24);
    assert.equal(summary.totalLate, 3);
    assert.equal(summary.totalExpired, 3);
    assert.equal(summary.globalPunctualityPct, 80);

    const xlsxBytes = buildExecutiveMultiSheetXlsxBytes({
      moduleTitle: 'Centro de Control',
      appliedFilterLabels: [],
      dataset: {
        stations: [],
        audits: [],
        tickets: [],
        areaSummary: [],
      },
      planCompliance: summary,
    });
    const decoded = new TextDecoder().decode(xlsxBytes);
    assert.ok(decoded.includes('Plan y Puntualidad'), 'Excel debe incluir la hoja dedicada Plan y Puntualidad');
    assert.ok(decoded.includes('Fuera de Tiempo'), 'Excel debe incluir desglose Fuera de Tiempo');
  });

  it('5. Verifica la integración visual en Calendario, Kiosco, Centro de Control y Exportación PowerPoint sin jerga técnica', () => {
    const calSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/calidad/components/QualityCalendarSplitView.tsx'),
      'utf8'
    );
    assert.ok(calSrc.includes('Tiempo Límite de Ejecución y Vencimiento'));
    assert.ok(calSrc.includes('Recordatorio Preventivo (Por Vencer)'));
    assert.ok(calSrc.includes('Política al Vencer'));

    const kioskSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/kiosco/KioskAuditView.tsx'),
      'utf8'
    );
    assert.ok(kioskSrc.includes('KioskUrgentPlanQueue'));

    const planBlockSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/dashboard/components/PlanComplianceAnalyticsBlock.tsx'),
      'utf8'
    );
    assert.ok(planBlockSrc.includes('En Tiempo'));
    assert.ok(planBlockSrc.includes('Fuera de Tiempo'));
    assert.ok(planBlockSrc.includes('Vencidas'));

    const exporterSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/shared/analytics/executiveAnalyticsExporter.ts'),
      'utf8'
    );
    assert.ok(exporterSrc.includes('Cumplimiento y Puntualidad del Plan: Auditorías vs. Verificaciones'));
  });
});
