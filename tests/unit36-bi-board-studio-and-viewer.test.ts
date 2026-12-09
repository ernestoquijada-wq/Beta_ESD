import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import {
  ensureOla5Sprint2State,
  saveBiCustomDashboardRecord,
} from '../cloud-simulator-api/ola5Sprint2Engine.mjs';
import {
  applyExecutiveFilters,
  INITIAL_EXECUTIVE_FILTERS,
} from '../frontend-react/src/shared/analytics/analyticsFilterModel.ts';
import {
  applyGridLayoutToWidgets,
  buildWidgetEChartOption,
  computeKpiCardViewModel,
  filterPublishedDashboardsForRole,
  getLiveSwitchOptionsForWidget,
  NORMATIVE_BOARD_TEMPLATES,
  normalizeBoardLayout,
  resolveWidgetCrossFilter,
} from '../frontend-react/src/shared/analytics/biDashboardEngine.ts';

const ROOT = process.cwd();

describe('Unit 36 — Arquitectura BI en Dos Niveles (Estudio Reportes e Inteligencia + Visor Centro de Control)', () => {
  const plants = [{ id_planta: 'PLT-1', nombre_planta: 'Planta Guadalajara' }];
  const areas = [
    { id_area: 'AR-SMT', id_planta: 'PLT-1', nombre_area: 'Línea SMT-01' },
    { id_area: 'AR-ENS', id_planta: 'PLT-1', nombre_area: 'Ensamble Final' },
  ];
  const stations = [
    {
      id_activo: 'ESD-0001',
      id_planta: 'PLT-1',
      id_area: 'AR-SMT',
      descripcion: 'Estación Reflow SMT-01',
      area: 'Línea SMT-01',
      planta: 'Planta Guadalajara',
      protocolo: 'ANSI/ESD S20.20',
      estado_auditoria: 'CUMPLE' as const,
      ultima_auditoria: '2026-12-05',
      tickets_abiertos: 0,
    },
    {
      id_activo: 'ESD-0002',
      id_planta: 'PLT-1',
      id_area: 'AR-ENS',
      descripcion: 'Mesa Ensamble ENS-02',
      area: 'Ensamble Final',
      planta: 'Planta Guadalajara',
      protocolo: 'Protocolo Ionizadores',
      estado_auditoria: 'FALLA' as const,
      ultima_auditoria: '2026-12-04',
      tickets_abiertos: 1,
    },
  ];
  const audits = [
    {
      id: 'AUD-1',
      id_activo: 'ESD-0001',
      descripcion_activo: 'Estación Reflow SMT-01',
      planta: 'Planta Guadalajara',
      area: 'Línea SMT-01',
      turno: 'Matutino (T1)',
      fecha: '2026-12-05T10:00:00Z',
      auditor: 'calidad@empresa.com',
      minutos_ciclo: 2.2,
      dictamen: 'CUMPLE' as const,
      motivo: 'En norma',
    },
    {
      id: 'AUD-2',
      id_activo: 'ESD-0002',
      descripcion_activo: 'Mesa Ensamble ENS-02',
      planta: 'Planta Guadalajara',
      area: 'Ensamble Final',
      turno: 'Nocturno (T3)',
      fecha: '2026-12-04T22:00:00Z',
      auditor: 'auditor@empresa.com',
      minutos_ciclo: 3.8,
      dictamen: 'NO CUMPLE' as const,
      motivo: 'Fuera de rango',
    },
  ];
  const rawAudits = [
    {
      id_auditoria: 'AUD-1',
      id_activo: 'ESD-0001',
      fecha: '2026-12-05T10:00:00Z',
      dictamen: 'CUMPLE',
      valor_log10: 7.4,
    },
    {
      id_auditoria: 'AUD-2',
      id_activo: 'ESD-0002',
      fecha: '2026-12-04T22:00:00Z',
      dictamen: 'NO CUMPLE',
      valor_log10: 9.8,
    },
  ] as any[];
  const rawTickets = [
    {
      id_ticket: 'CAPA-01',
      id_activo: 'ESD-0002',
      estado: 'ABIERTO',
      prioridad: 'CRITICA',
      causa_raiz_categoria: 'CONEXION_TIERRA',
      disciplina_responsable: 'MANTENIMIENTO',
      fecha_creacion: '2026-12-04T22:30:00Z',
    },
  ] as any[];
  const plantShifts = [
    { id_turno: 'T1', id_planta: 'PLT-1', codigo_turno: 'T1', nombre_turno: 'Matutino', hora_inicio: '06:00', hora_fin: '14:00', activo: true },
    { id_turno: 'T3', id_planta: 'PLT-1', codigo_turno: 'T3', nombre_turno: 'Nocturno', hora_inicio: '22:00', hora_fin: '06:00', activo: true },
  ] as any[];

  it('persiste publicación de tableros hacia Centro de Control y respeta perfiles autorizados por rol', () => {
    const db = createInitialDatabase();
    ensureOla5Sprint2State(db);
    const tenant = db.tenants['TNT-ELECTRO-01'];

    // Semilla inicial ya incluye tableros publicados con layout react-grid-layout
    assert.ok(tenant.biCustomDashboards.length >= 2);
    assert.equal(tenant.biCustomDashboards[0].published_to_control_center, true);
    assert.ok(tenant.biCustomDashboards[0].widgets[0].layout);

    // Publicar un tablero exclusivo para Calidad y Supervisores
    const saved = saveBiCustomDashboardRecord(
      db,
      tenant,
      { email: 'elena.reportes@electrotech-ems.com', rol: 'ADMIN_REPORTES' },
      {
        plane_scope: 'TENANT',
        nombre: 'Tablero Especial Calidad SMT',
        descripcion: 'Solo para calidad y supervisores',
        published_to_control_center: true,
        target_roles: ['ADMIN_CALIDAD', 'SUPERVISOR'],
        template_category: 'NORMATIVO',
        widgets: NORMATIVE_BOARD_TEMPLATES[1].widgets,
      }
    );

    assert.equal(saved.success, true);
    assert.equal(saved.dashboard?.published_to_control_center, true);
    assert.deepEqual(saved.dashboard?.target_roles, ['ADMIN_CALIDAD', 'SUPERVISOR']);

    // Borrador NO publicado no debe aparecer en el visor cuando ya existen publicados
    saveBiCustomDashboardRecord(
      db,
      tenant,
      { email: 'elena.reportes@electrotech-ems.com', rol: 'ADMIN_REPORTES' },
      {
        plane_scope: 'TENANT',
        nombre: 'Borrador Interno Sin Publicar',
        published_to_control_center: false,
        target_roles: ['ALL'],
        widgets: NORMATIVE_BOARD_TEMPLATES[0].widgets.slice(0, 2),
      }
    );

    const forExternalAuditor = filterPublishedDashboardsForRole(tenant.biCustomDashboards, 'AUDITOR_EXTERNO');
    const forQualityAdmin = filterPublishedDashboardsForRole(tenant.biCustomDashboards, 'ADMIN_CALIDAD');
    const forClientAdmin = filterPublishedDashboardsForRole(tenant.biCustomDashboards, 'CLIENT_ADMIN');

    assert.equal(
      forExternalAuditor.some((b) => b.nombre === 'Tablero Especial Calidad SMT'),
      false
    );
    assert.equal(
      forExternalAuditor.some((b) => b.nombre === 'Borrador Interno Sin Publicar'),
      false
    );
    assert.equal(
      forQualityAdmin.some((b) => b.nombre === 'Tablero Especial Calidad SMT'),
      true
    );
    assert.equal(
      forClientAdmin.some((b) => b.nombre === 'Tablero Especial Calidad SMT'),
      true
    );
  });

  it('normaliza y sincroniza coordenadas 12-col de react-grid-layout y construye opciones Apache ECharts + cambio en vivo', () => {
    const legacyWidgets = [
      {
        widget_id: 'w1',
        title: 'KPI Cumplimiento',
        widget_type: 'KPI_SPARKLINE' as const,
        dataset: 'AUDITS' as const,
        metric: 'COMPLIANCE_PCT' as const,
        row_dimension: 'ORG_NODE' as const,
        kpi_metric_kind: 'COMPLIANCE_PCT' as const,
      },
      {
        widget_id: 'w2',
        title: 'Desempeño por Ubicación',
        widget_type: 'BAR_VERTICAL' as const,
        dataset: 'AUDITS' as const,
        metric: 'COUNT' as const,
        row_dimension: 'ORG_NODE' as const,
        group_by: 'AREA' as const,
      },
      {
        widget_id: 'w3',
        title: 'Límites Científicos S20.20',
        widget_type: 'SCIENTIFIC_LIMITS' as const,
        dataset: 'AUDITS' as const,
        metric: 'COMPLIANCE_PCT' as const,
        row_dimension: 'ORG_NODE' as const,
        group_by: 'DATE' as const,
      },
    ];

    const normalized = normalizeBoardLayout(legacyWidgets);
    assert.equal(normalized.length, 3);
    assert.equal(normalized[0].w, 3);
    assert.equal(normalized[1].w, 6);

    const synced = applyGridLayoutToWidgets(legacyWidgets, [
      { i: 'w1', x: 0, y: 0, w: 4, h: 3 },
      { i: 'w2', x: 4, y: 0, w: 8, h: 6 },
    ]);
    assert.equal(synced[0].layout?.w, 4);
    assert.equal(synced[1].layout?.x, 4);
    assert.equal(synced[1].layout?.w, 8);

    const dataset = applyExecutiveFilters(stations, audits, INITIAL_EXECUTIVE_FILTERS, {
      plants,
      areas,
      orgNodes: [],
      workTeams: [],
      rawTickets,
      referenceDate: new Date('2026-12-06T12:00:00Z'),
    });

    const kpiVm = computeKpiCardViewModel(legacyWidgets[0], dataset, []);
    assert.equal(kpiVm.valueText, '50%');
    assert.ok(kpiVm.sparklineOption);

    const switchOpts = getLiveSwitchOptionsForWidget(legacyWidgets[1]);
    assert.deepEqual(
      switchOpts.map((o) => o.label),
      ['Barras', 'Línea', 'Dona', 'Mapa de Calor', 'Tabla']
    );

    const barOpt = buildWidgetEChartOption(legacyWidgets[1], 'bar_vertical', dataset, plantShifts, rawAudits);
    const donutOpt = buildWidgetEChartOption(legacyWidgets[1], 'donut', dataset, plantShifts, rawAudits);
    const heatOpt = buildWidgetEChartOption(legacyWidgets[1], 'heatmap', dataset, plantShifts, rawAudits);
    const sciOpt = buildWidgetEChartOption(legacyWidgets[2], 'scientific', dataset, plantShifts, rawAudits);

    assert.ok(barOpt && Array.isArray((barOpt as { series?: unknown[] }).series));
    assert.ok(donutOpt && Array.isArray((donutOpt as { series?: unknown[] }).series));
    assert.ok(heatOpt && Array.isArray((heatOpt as { series?: unknown[] }).series));
    assert.ok(sciOpt && JSON.stringify(sciOpt).includes('10⁹'));

    const cross = resolveWidgetCrossFilter(
      legacyWidgets[1],
      'bar_vertical',
      { name: 'Ensamble Final', dataIndex: 1 },
      dataset,
      plantShifts
    );
    assert.equal(cross?.dimension, 'AREA');
    assert.equal(cross?.value, 'Ensamble Final');
  });

  it('mantiene lenguaje cotidiano en español sin jerga técnica en Estudio y Visor', () => {
    const studioSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/datahub/components/BiBoardStudioPanel.tsx'),
      'utf8'
    );
    const datahubSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/datahub/DataHubEtlView.tsx'),
      'utf8'
    );
    const viewerSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/dashboard/components/ControlCenterAnalysisViewer.tsx'),
      'utf8'
    );
    const filterBarSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/shared/analytics/StickyAnalyticsFilterBar.tsx'),
      'utf8'
    );

    assert.ok(studioSrc.includes('Publicar en Centro de Control'));
    assert.ok(datahubSrc.includes('Constructor de Tableros'));
    assert.ok(viewerSrc.includes('Vista de Análisis'));
    assert.ok(filterBarSrc.includes('Exportar a Excel / Sheets'));
    assert.ok(filterBarSrc.includes('Generar Presentación'));

    for (const forbidden of ['DataHub ETL', 'BI 360°', 'Canvas Payload', 'Schema']) {
      assert.equal(studioSrc.includes(forbidden), false, `Jerga "${forbidden}" encontrada en BiBoardStudioPanel.tsx`);
      assert.equal(datahubSrc.includes(forbidden), false, `Jerga "${forbidden}" encontrada en DataHubEtlView.tsx`);
      assert.equal(viewerSrc.includes(forbidden), false, `Jerga "${forbidden}" encontrada en ControlCenterAnalysisViewer.tsx`);
    }
  });
});
