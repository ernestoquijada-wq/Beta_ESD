import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  advanceRandomRotationRound,
  buildPlainSpanishRoutingSentence,
  computePlanComplianceMetrics,
  resolveZoneStationPool,
  type PlanStationRef,
} from '../src/domain/services/AuditPlanScheduleEngine';
import { resolveAllowedAdminTabsForRole } from '../src/domain/services/SaasOrchestrationService';
import { NORMATIVE_BOARD_TEMPLATES } from '../frontend-react/src/shared/analytics/biDashboardEngine';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureTenantIamOrgState } from '../cloud-simulator-api/iamOrgCoreEngine.mjs';
import { saveGroupAuditScheduleRecord } from '../cloud-simulator-api/iamLifecycleAuthEngine.mjs';
import type { GroupAuditScheduleDto, OrgHierarchyNodeDto } from '../src/domain/contracts/sharedDomain';

const ROOT = path.resolve(import.meta.dirname, '..');

const SAMPLE_STATIONS: PlanStationRef[] = [
  { id_activo: 'ESD-01', id_planta: 'PLT-AZT-01', org_node_id: 'NOD-SMT-1' },
  { id_activo: 'ESD-02', id_planta: 'PLT-AZT-01', org_node_id: 'NOD-SMT-1' },
  { id_activo: 'ESD-03', id_planta: 'PLT-AZT-01', org_node_id: 'NOD-SMT-1' },
  { id_activo: 'ESD-04', id_planta: 'PLT-AZT-01', org_node_id: 'NOD-ENS-2' },
  { id_activo: 'ESD-05', id_planta: 'PLT-AZT-01', org_node_id: 'NOD-ENS-2' },
  { id_activo: 'ESD-99', id_planta: 'PLT-MTY-02', org_node_id: 'NOD-MTY-1' },
];

const SAMPLE_NODES: OrgHierarchyNodeDto[] = [
  {
    node_id: 'NOD-SMT-1',
    parent_node_id: null,
    level_depth: 2,
    nombre: 'Línea SMT 1',
    codigo_unico: 'SMT-1',
    path_materialized: '/PLT-AZT-01/SMT-1',
    color_etiqueta: '#0F4C81',
    standard_pack_code: 'ANSI_ESD_S2020',
    activo: true,
  },
  {
    node_id: 'NOD-ENS-2',
    parent_node_id: null,
    level_depth: 2,
    nombre: 'Cuadrante Ensamble Final',
    codigo_unico: 'ENS-2',
    path_materialized: '/PLT-AZT-01/ENS-2',
    color_etiqueta: '#059669',
    standard_pack_code: 'ANSI_ESD_S2020',
    activo: true,
  },
];

describe('Unit 37 — Fase 3: Carriles de Configuración, Calendario Split-View 1→4 y Analítica Exclusiva de Cumplimiento', () => {
  it('1. Rotación Aleatoria Inteligente sin Repetición cubre el 100% de las zonas seleccionadas antes de reiniciar ronda', () => {
    const pool = resolveZoneStationPool(
      SAMPLE_STATIONS,
      SAMPLE_NODES,
      false,
      ['NOD-SMT-1', 'NOD-ENS-2'],
      'PLT-AZT-01'
    );
    const poolIds = pool.map((s) => s.id_activo);
    assert.deepEqual(poolIds, ['ESD-01', 'ESD-02', 'ESD-03', 'ESD-04', 'ESD-05']);

    // Turno 1: sortea 2 estaciones
    const d1 = advanceRandomRotationRound(poolIds, [], 2, 1);
    assert.equal(d1.pickedAssetIds.length, 2);
    assert.equal(d1.nextAuditedAssetIds.length, 2);
    assert.equal(d1.coveragePct, 40);
    assert.equal(d1.roundReset, false);

    // Turno 2: sortea 2 estaciones distintas sin repetir ninguna del turno 1
    const d2 = advanceRandomRotationRound(poolIds, d1.nextAuditedAssetIds, 2, 2);
    assert.equal(d2.pickedAssetIds.length, 2);
    assert.equal(d2.pickedAssetIds.some((id) => d1.pickedAssetIds.includes(id)), false);
    assert.equal(d2.nextAuditedAssetIds.length, 4);
    assert.equal(d2.coveragePct, 80);

    // Turno 3: toma la última estación restante (100% cubierto)
    const d3 = advanceRandomRotationRound(poolIds, d2.nextAuditedAssetIds, 2, 3);
    assert.equal(d3.pickedAssetIds.length, 1);
    assert.equal(d3.coveredCount, 5);
    assert.equal(d3.coveragePct, 100);

    // Turno 4: al estar 100% cubierto, reinicia automáticamente una nueva ronda
    const d4 = advanceRandomRotationRound(poolIds, d3.nextAuditedAssetIds, 2, 4);
    assert.equal(d4.roundReset, true);
    assert.equal(d4.pickedAssetIds.length, 2);
    assert.equal(d4.coveredCount, 2);
  });

  it('2. Calcula por separado y en conjunto los 3 KPIs ejecutivos (Auditorías, Verificaciones y Global) + Gantt', () => {
    const schedules: GroupAuditScheduleDto[] = [
      {
        schedule_id: 'S-VER-1',
        nombre: 'Verificación Diaria SMT',
        plan_type: 'VERIFICACION',
        checklist_id: 'FRM-1',
        plant_id: 'PLT-AZT-01',
        all_plant: false,
        assigned_zone_ids: ['NOD-SMT-1'],
        work_team_id: 'TEAM-1',
        shift_id: 'SHF-1',
        recurrence_rule: 'DAILY',
        coverage_mode: 'RANDOM_NO_REPEAT',
        planned_count: 20,
        executed_count: 19,
        activo: true,
        updated_at: '2026-12-07T00:00:00.000Z',
      },
      {
        schedule_id: 'S-AUD-1',
        nombre: 'Auditoría Mensual S20.20',
        plan_type: 'AUDITORIA',
        checklist_id: 'FRM-2',
        plant_id: 'PLT-AZT-01',
        all_plant: true,
        work_team_id: 'TEAM-2',
        shift_id: 'SHF-1',
        recurrence_rule: 'MONTHLY',
        coverage_mode: 'FULL',
        planned_count: 10,
        executed_count: 8,
        activo: true,
        updated_at: '2026-12-07T00:00:00.000Z',
      },
    ];

    const metrics = computePlanComplianceMetrics(schedules, SAMPLE_STATIONS, SAMPLE_NODES);

    assert.equal(metrics.verificationPlanPct, 95);
    assert.equal(metrics.auditPlanPct, 80);
    assert.equal(metrics.globalPlanPct, 90);
    assert.equal(metrics.ganttRows.length, 2);
    assert.equal(metrics.ganttRows[0].gantt_weeks.length, 4);
    assert.ok(metrics.byZone.length >= 2);
  });

  it('3. Genera frase natural estilo MaintainX y persiste programaciones avanzadas en el motor API manteniendo retrocompatibilidad', () => {
    const sentence = buildPlainSpanishRoutingSentence({
      triggerLabel: 'Hallazgo o falla en Inspección / Auditoría',
      urgencyLabel: 'Solo Alta o Crítica',
      scopeLabel: 'Línea SMT 1',
      teamLabel: 'Mantenimiento ESD',
      hoursLimit: 4,
      escalateToLabel: 'Gerencia de Calidad',
    });
    assert.ok(sentence.includes('Mantenimiento ESD'));
    assert.ok(sentence.includes('4 horas'));
    assert.ok(sentence.includes('Gerencia de Calidad'));

    const db = createInitialDatabase();
    ensureTenantIamOrgState(db);
    const tenant = db.tenants['TNT-PLEXUS-01'];

    // Semillas iniciales incluyen ambos tipos (VERIFICACION + AUDITORIA)
    assert.ok(tenant.groupAuditSchedules.some((s: any) => s.plan_type === 'VERIFICACION'));
    assert.ok(tenant.groupAuditSchedules.some((s: any) => s.plan_type === 'AUDITORIA'));

    const saved = saveGroupAuditScheduleRecord(tenant, {
      nombre: 'Auditoría Semestral Multi-Zona',
      plan_type: 'AUDITORIA',
      checklist_id: 'FRM-ESD-S2020',
      plant_id: 'PLT-AZT-01',
      all_plant: false,
      assigned_zone_ids: ['NOD-AREA-SMT-01', 'NOD-AREA-ENS-02'],
      assign_mode: 'ROLE',
      assigned_role_template_ids: ['TPL-SUPERVISOR'],
      work_team_id: 'TEAM-CALIDAD-GDL',
      shift_id: 'SHF-AZT-T1',
      recurrence_rule: 'SEMIANNUAL',
      coverage_mode: 'RANDOM_NO_REPEAT',
      random_stations_per_shift: 4,
      planned_count: 12,
      executed_count: 10,
    });
    assert.equal(saved.success, true);
    assert.equal(saved.schedule.plan_type, 'AUDITORIA');
    assert.equal(saved.schedule.coverage_mode, 'RANDOM_NO_REPEAT');
    assert.equal(saved.schedule.assigned_zone_ids.length, 2);
  });

  it('4. Verifica orden secuencial 1→4 en Protocolos y Criterios, CERO dashboards duplicados en Calendario, y analítica exclusiva en Centro de Control', () => {
    const qualityView = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/calidad/QualityEngineView.tsx'),
      'utf8'
    );
    const idx1 = qualityView.indexOf('1. Preguntas y Criterios');
    const idx2 = qualityView.indexOf('2. Listas de Verificación');
    const idx3 = qualityView.indexOf('3. Calendario y Programación');
    const idx4 = qualityView.indexOf('4. Historial de Revisiones');
    assert.ok(idx1 > 0 && idx2 > idx1 && idx3 > idx2 && idx4 > idx3, 'Las pestañas de Protocolos y Criterios deben seguir orden estricto 1→4');

    const calSplit = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/calidad/components/QualityCalendarSplitView.tsx'),
      'utf8'
    );
    assert.ok(calSplit.includes('¿Qué áreas o zonas cubre este plan?'));
    assert.ok(calSplit.includes('¿Cómo se cubren las estaciones de esas zonas?'));
    assert.ok(calSplit.includes('Rotación Aleatoria Inteligente sin Repetición'));
    assert.ok(calSplit.includes('Cronograma (Gantt)'));
    assert.equal(
      calSplit.includes('Cumplimiento Plan de Auditorías'),
      false,
      'Calendario y Programación NO debe duplicar KPIs analíticos ejecutivos'
    );

    const viewer = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/dashboard/components/ControlCenterAnalysisViewer.tsx'),
      'utf8'
    );
    const planBlock = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/dashboard/components/PlanComplianceAnalyticsBlock.tsx'),
      'utf8'
    );
    assert.ok(viewer.includes('PlanComplianceAnalyticsBlock'));
    assert.ok(planBlock.includes('Cumplimiento Plan de Auditorías'));
    assert.ok(planBlock.includes('Cumplimiento Plan de Verificaciones'));
    assert.ok(planBlock.includes('Cumplimiento Global del Plan'));
    assert.ok(
      NORMATIVE_BOARD_TEMPLATES.some((t) => t.templateId === 'tpl-plan-audits-vs-verifications'),
      'Reportes e Inteligencia debe incluir la plantilla normativa de Auditorías vs. Verificaciones'
    );
  });

  it('5. Verifica los 3 Carriles de Configuración, pestaña rotaciones en RBAC y limpieza de jerga técnica residual', () => {
    assert.ok(resolveAllowedAdminTabsForRole('CLIENT_ADMIN').includes('rotaciones'));
    assert.ok(resolveAllowedAdminTabsForRole('ADMIN_PLANTA').includes('rotaciones'));
    assert.deepEqual(resolveAllowedAdminTabsForRole('AUDITOR_EXTERNO'), ['audit']);

    const appSrc = fs.readFileSync(path.join(ROOT, 'frontend-react/src/App.tsx'), 'utf8');
    assert.ok(appSrc.includes('Carril 1 · Puesta en Marcha Guiada'));
    assert.ok(appSrc.includes('Carril 2 · Personalización y Control'));
    assert.ok(appSrc.includes('Carril 3 · Conexiones y Seguridad TI'));
    assert.ok(appSrc.includes('rotationsOnly'));

    const ssoPanel = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/admin/SsoFederationGovernancePanel.tsx'),
      'utf8'
    );
    const adminPanels = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/admin/AdminGovernancePanels.tsx'),
      'utf8'
    );
    for (const forbidden of ['Política InfoSec', 'QR Firmado HMAC', 'HYBRID_HMAC_PUBLIC']) {
      assert.equal(ssoPanel.includes(forbidden), false, `SsoFederationGovernancePanel no debe contener "${forbidden}"`);
    }
    for (const forbidden of ['White-Label', 'Fallback Demo', 'Usuario RBAC', 'Knowledge Gaps']) {
      assert.equal(adminPanels.includes(forbidden), false, `AdminGovernancePanels no debe contener "${forbidden}"`);
    }
  });
});
