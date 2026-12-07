import type { EChartsCoreOption } from 'echarts/core';
import type {
  BiCustomDashboardDto,
  BiKpiMetricKind,
  BiWidgetConfigDto,
  BiWidgetGroupByKey,
  BiWidgetLayoutDto,
  BiWidgetType,
  DashboardAuditRecordDto,
  PlantShiftDto,
  PredictiveAssetRisk,
} from '../../core/types/domain';
import {
  resolveCauseLabel,
  STATUS_LABEL_ES,
  type CrossFilterSelection,
  type FilteredExecutiveDataset,
} from './analyticsFilterModel';
import type { ChartViewOption, SummaryTableRow } from './HighResEChartCard';

export type LiveChartViewMode =
  | 'bar_vertical'
  | 'bar_horizontal'
  | 'line'
  | 'area'
  | 'donut'
  | 'heatmap'
  | 'scientific'
  | 'summary_table';

export interface AudienceRoleOption {
  code: string;
  label: string;
  description: string;
}

export const AUDIENCE_ROLE_OPTIONS: ReadonlyArray<AudienceRoleOption> = [
  { code: 'ALL', label: 'Todos los perfiles', description: 'Visible para cualquier usuario con acceso al Centro de Control' },
  { code: 'CLIENT_ADMIN', label: 'Dirección y Administración', description: 'Administradores generales de la cuenta' },
  { code: 'SUPERVISOR', label: 'Supervisores de Planta', description: 'Responsables de línea, turno y cumplimiento diario' },
  { code: 'ADMIN_CALIDAD', label: 'Calidad y Metrología', description: 'Ingeniería de calidad, normas y calibraciones' },
  { code: 'ADMIN_PLANTA', label: 'Responsables de Planta', description: 'Administradores de ubicaciones, cuadrantes y turnos' },
  { code: 'ADMIN_REPORTES', label: 'Gestión de Reportes', description: 'Especialistas en reportes y presentaciones' },
  { code: 'AUDITOR', label: 'Auditores Internos', description: 'Personal de verificación e inspección' },
  { code: 'AUDITOR_EXTERNO', label: 'Auditores Externos', description: 'Consulta de solo lectura para auditorías de certificación' },
];

export const WIDGET_TYPE_CATALOG: ReadonlyArray<{
  type: BiWidgetType;
  label: string;
  shortLabel: string;
  description: string;
  defaultSize: { w: number; h: number; minW: number; minH: number };
}> = [
  {
    type: 'KPI_SPARKLINE',
    label: 'Tarjeta de Indicador con Tendencia',
    shortLabel: 'Indicador',
    description: 'Cifra principal con mini gráfica de tendencia y variación',
    defaultSize: { w: 3, h: 3, minW: 3, minH: 3 },
  },
  {
    type: 'BAR_VERTICAL',
    label: 'Gráfica de Barras',
    shortLabel: 'Barras',
    description: 'Comparativa clara por ubicación, planta, turno o norma',
    defaultSize: { w: 6, h: 6, minW: 4, minH: 5 },
  },
  {
    type: 'AREA_TREND',
    label: 'Línea de Tendencia con Meta',
    shortLabel: 'Tendencia',
    description: 'Evolución en el tiempo frente a la meta de cumplimiento',
    defaultSize: { w: 7, h: 6, minW: 4, minH: 5 },
  },
  {
    type: 'SCIENTIFIC_LIMITS',
    label: 'Tendencia con Límites Científicos',
    shortLabel: 'Límites',
    description: 'Mediciones resistivas frente a la banda normativa 10⁶ – 10⁹ Ω',
    defaultSize: { w: 7, h: 6, minW: 5, minH: 5 },
  },
  {
    type: 'DONUT_CHART',
    label: 'Gráfica de Dona',
    shortLabel: 'Dona',
    description: 'Distribución porcentual por estado, causa de hallazgo o norma',
    defaultSize: { w: 5, h: 6, minW: 4, minH: 5 },
  },
  {
    type: 'HEATMAP_MATRIX',
    label: 'Mapa de Calor por Ubicación y Turno',
    shortLabel: 'Mapa de Calor',
    description: 'Matriz de cumplimiento cruzando áreas/cuadrantes contra turnos',
    defaultSize: { w: 6, h: 6, minW: 4, minH: 5 },
  },
  {
    type: 'BAR_HORIZONTAL',
    label: 'Barras Horizontales (Ranking)',
    shortLabel: 'Ranking',
    description: 'Clasificación ordenada de mayor a menor incidencia o volumen',
    defaultSize: { w: 6, h: 6, minW: 4, minH: 5 },
  },
  {
    type: 'PIVOT_TABLE',
    label: 'Tabla Resumen Comparativa',
    shortLabel: 'Tabla',
    description: 'Desglose limpio con barras proporcionales y porcentajes',
    defaultSize: { w: 6, h: 6, minW: 4, minH: 5 },
  },
];

export const GROUP_BY_OPTIONS: ReadonlyArray<{ key: BiWidgetGroupByKey; label: string }> = [
  { key: 'AREA', label: 'Ubicación / Cuadrante' },
  { key: 'PLANT', label: 'Planta' },
  { key: 'SHIFT', label: 'Turno Operativo' },
  { key: 'TEAM', label: 'Equipo Responsable' },
  { key: 'STATUS', label: 'Estado de Cumplimiento' },
  { key: 'PROTOCOL', label: 'Norma / Protocolo' },
  { key: 'DATE', label: 'Evolución por Fecha' },
  { key: 'CAUSE', label: 'Causa de Hallazgo' },
];

export const KPI_METRIC_OPTIONS: ReadonlyArray<{
  key: BiKpiMetricKind;
  label: string;
  accent: string;
}> = [
  { key: 'COMPLIANCE_PCT', label: 'Cumplimiento Global (%)', accent: '#059669' },
  { key: 'OPEN_CAPAS', label: 'Acciones Correctivas Abiertas', accent: '#e11d48' },
  { key: 'TOTAL_AUDITS', label: 'Verificaciones Realizadas', accent: '#0F4C81' },
  { key: 'AVG_CYCLE_MIN', label: 'Tiempo Promedio de Revisión (min)', accent: '#4f46e5' },
  { key: 'ALERT_STATIONS', label: 'Estaciones con Falla o Vencidas', accent: '#d97706' },
  { key: 'RUL_RISK', label: 'Equipos con Alerta Preventiva', accent: '#0891b2' },
];

export const ACCENT_PALETTE: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#0F4C81', label: 'Azul Corporativo' },
  { hex: '#059669', label: 'Verde Cumplimiento' },
  { hex: '#4f46e5', label: 'Índigo Analítico' },
  { hex: '#d97706', label: 'Ámbar Vigilancia' },
  { hex: '#e11d48', label: 'Rojo Alerta' },
  { hex: '#0891b2', label: 'Cian Operativo' },
];

const SERIES_PALETTE = ['#0F4C81', '#059669', '#4f46e5', '#d97706', '#0891b2', '#e11d48', '#7c3aed'];

export interface NormativeBoardTemplate {
  templateId: string;
  nombre: string;
  descripcion: string;
  category: 'EJECUTIVO' | 'NORMATIVO' | 'CAPA';
  widgets: BiWidgetConfigDto[];
}

export const NORMATIVE_BOARD_TEMPLATES: ReadonlyArray<NormativeBoardTemplate> = [
  {
    templateId: 'tpl-exec-compliance',
    nombre: 'Resumen Ejecutivo de Cumplimiento',
    descripcion: 'Cuatro indicadores clave con tendencia, evolución diaria frente a meta, distribución de estados, barras por ubicación y mapa de calor por turno.',
    category: 'EJECUTIVO',
    widgets: [
      {
        widget_id: 'w-tpl-kpi-comp',
        title: 'Cumplimiento Global',
        subtitle: 'Estaciones en norma vs meta',
        widget_type: 'KPI_SPARKLINE',
        dataset: 'AUDITS',
        metric: 'COMPLIANCE_PCT',
        row_dimension: 'ORG_NODE',
        group_by: 'DATE',
        kpi_metric_kind: 'COMPLIANCE_PCT',
        goal_pct: 95,
        accent_color: '#059669',
        layout: { x: 0, y: 0, w: 3, h: 3, minW: 3, minH: 3 },
      },
      {
        widget_id: 'w-tpl-kpi-capa',
        title: 'Acciones Correctivas Abiertas',
        subtitle: 'Casos activos por cerrar',
        widget_type: 'KPI_SPARKLINE',
        dataset: 'CAPA',
        metric: 'COUNT',
        row_dimension: 'SEVERITY',
        group_by: 'CAUSE',
        kpi_metric_kind: 'OPEN_CAPAS',
        accent_color: '#e11d48',
        layout: { x: 3, y: 0, w: 3, h: 3, minW: 3, minH: 3 },
      },
      {
        widget_id: 'w-tpl-kpi-audits',
        title: 'Verificaciones Realizadas',
        subtitle: 'Inspecciones registradas',
        widget_type: 'KPI_SPARKLINE',
        dataset: 'AUDITS',
        metric: 'COUNT',
        row_dimension: 'ORG_NODE',
        group_by: 'DATE',
        kpi_metric_kind: 'TOTAL_AUDITS',
        accent_color: '#0F4C81',
        layout: { x: 6, y: 0, w: 3, h: 3, minW: 3, minH: 3 },
      },
      {
        widget_id: 'w-tpl-kpi-cycle',
        title: 'Tiempo Promedio de Revisión',
        subtitle: 'Minutos por estación verificada',
        widget_type: 'KPI_SPARKLINE',
        dataset: 'AUDITS',
        metric: 'AVG_CYCLE_MIN',
        row_dimension: 'SHIFT',
        group_by: 'SHIFT',
        kpi_metric_kind: 'AVG_CYCLE_MIN',
        accent_color: '#4f46e5',
        layout: { x: 9, y: 0, w: 3, h: 3, minW: 3, minH: 3 },
      },
      {
        widget_id: 'w-tpl-trend',
        title: 'Evolución de Cumplimiento en el Tiempo',
        subtitle: 'Tendencia diaria frente a la meta normativa',
        widget_type: 'AREA_TREND',
        dataset: 'AUDITS',
        metric: 'COMPLIANCE_PCT',
        row_dimension: 'ORG_NODE',
        group_by: 'DATE',
        goal_pct: 95,
        accent_color: '#0F4C81',
        allow_live_chart_switch: true,
        layout: { x: 0, y: 3, w: 7, h: 6, minW: 4, minH: 5 },
      },
      {
        widget_id: 'w-tpl-donut',
        title: 'Distribución por Estado Operativo',
        subtitle: 'Estaciones en norma, por vencer o con hallazgo',
        widget_type: 'DONUT_CHART',
        dataset: 'AUDITS',
        metric: 'COUNT',
        row_dimension: 'SEVERITY',
        group_by: 'STATUS',
        accent_color: '#059669',
        allow_live_chart_switch: true,
        layout: { x: 7, y: 3, w: 5, h: 6, minW: 4, minH: 5 },
      },
      {
        widget_id: 'w-tpl-areas',
        title: 'Desempeño por Ubicación / Cuadrante',
        subtitle: 'Comparativa de estaciones por estado de cumplimiento',
        widget_type: 'BAR_VERTICAL',
        dataset: 'AUDITS',
        metric: 'COUNT',
        row_dimension: 'ORG_NODE',
        group_by: 'AREA',
        accent_color: '#0F4C81',
        allow_live_chart_switch: true,
        layout: { x: 0, y: 9, w: 6, h: 6, minW: 4, minH: 5 },
      },
      {
        widget_id: 'w-tpl-heat',
        title: 'Mapa de Calor: Ubicación por Turno',
        subtitle: 'Cumplimiento cruzado por área y turno activo',
        widget_type: 'HEATMAP_MATRIX',
        dataset: 'AUDITS',
        metric: 'COMPLIANCE_PCT',
        row_dimension: 'ORG_NODE',
        col_dimension: 'SHIFT',
        group_by: 'AREA',
        accent_color: '#059669',
        allow_live_chart_switch: true,
        layout: { x: 6, y: 9, w: 6, h: 6, minW: 4, minH: 5 },
      },
    ],
  },
  {
    templateId: 'tpl-scientific-limits',
    nombre: 'Control Normativo y Límites Científicos',
    descripcion: 'Monitoreo de lecturas frente a límites ANSI/ESD S20.20 (10⁶–10⁹ Ω), cobertura por norma y alertas preventivas.',
    category: 'NORMATIVO',
    widgets: [
      {
        widget_id: 'w-sci-kpi-1',
        title: 'Cumplimiento Global',
        subtitle: 'Meta normativa 95%',
        widget_type: 'KPI_SPARKLINE',
        dataset: 'AUDITS',
        metric: 'COMPLIANCE_PCT',
        row_dimension: 'STANDARD_PACK',
        group_by: 'DATE',
        kpi_metric_kind: 'COMPLIANCE_PCT',
        goal_pct: 95,
        accent_color: '#059669',
        layout: { x: 0, y: 0, w: 4, h: 3, minW: 3, minH: 3 },
      },
      {
        widget_id: 'w-sci-kpi-2',
        title: 'Estaciones con Falla o Vencidas',
        subtitle: 'Requieren atención prioritaria',
        widget_type: 'KPI_SPARKLINE',
        dataset: 'AUDITS',
        metric: 'FAILURE_RATE_PCT',
        row_dimension: 'ORG_NODE',
        group_by: 'AREA',
        kpi_metric_kind: 'ALERT_STATIONS',
        accent_color: '#e11d48',
        layout: { x: 4, y: 0, w: 4, h: 3, minW: 3, minH: 3 },
      },
      {
        widget_id: 'w-sci-kpi-3',
        title: 'Equipos con Alerta Preventiva',
        subtitle: 'Tendencia de deriva antes de falla',
        widget_type: 'KPI_SPARKLINE',
        dataset: 'RUL_MTBF',
        metric: 'MTBF_DAYS',
        row_dimension: 'ASSET_CATEGORY',
        group_by: 'AREA',
        kpi_metric_kind: 'RUL_RISK',
        accent_color: '#d97706',
        layout: { x: 8, y: 0, w: 4, h: 3, minW: 3, minH: 3 },
      },
      {
        widget_id: 'w-sci-limits',
        title: 'Lecturas de Resistencia frente a Límites S20.20',
        subtitle: 'Banda oficial permitida: 10⁶ Ω a 10⁹ Ω (escala log10)',
        widget_type: 'SCIENTIFIC_LIMITS',
        dataset: 'AUDITS',
        metric: 'COMPLIANCE_PCT',
        row_dimension: 'ORG_NODE',
        group_by: 'DATE',
        accent_color: '#0F4C81',
        allow_live_chart_switch: true,
        layout: { x: 0, y: 3, w: 8, h: 6, minW: 5, minH: 5 },
      },
      {
        widget_id: 'w-sci-protocols',
        title: 'Cobertura por Norma / Protocolo',
        subtitle: 'Estaciones verificadas por protocolo',
        widget_type: 'DONUT_CHART',
        dataset: 'AUDITS',
        metric: 'COUNT',
        row_dimension: 'STANDARD_PACK',
        group_by: 'PROTOCOL',
        accent_color: '#4f46e5',
        allow_live_chart_switch: true,
        layout: { x: 8, y: 3, w: 4, h: 6, minW: 4, minH: 5 },
      },
    ],
  },
  {
    templateId: 'tpl-capa-causes',
    nombre: 'Seguimiento de Acciones Correctivas y Causas',
    descripcion: 'Análisis de causas raíz principales, equipos responsables y zonas con mayor incidencia operativa.',
    category: 'CAPA',
    widgets: [
      {
        widget_id: 'w-capa-causes',
        title: 'Causas Principales de Hallazgos',
        subtitle: 'Distribución de acciones correctivas registradas',
        widget_type: 'DONUT_CHART',
        dataset: 'CAPA',
        metric: 'COUNT',
        row_dimension: 'SEVERITY',
        group_by: 'CAUSE',
        accent_color: '#d97706',
        allow_live_chart_switch: true,
        layout: { x: 0, y: 0, w: 6, h: 6, minW: 4, minH: 5 },
      },
      {
        widget_id: 'w-capa-teams',
        title: 'Carga por Equipo Responsable',
        subtitle: 'Acciones correctivas asignadas por disciplina',
        widget_type: 'BAR_HORIZONTAL',
        dataset: 'CAPA',
        metric: 'COUNT',
        row_dimension: 'COMPONENT',
        group_by: 'TEAM',
        accent_color: '#0F4C81',
        allow_live_chart_switch: true,
        layout: { x: 6, y: 0, w: 6, h: 6, minW: 4, minH: 5 },
      },
      {
        widget_id: 'w-capa-heat',
        title: 'Mapa de Calor de Cumplimiento por Turno',
        subtitle: 'Identificación visual de áreas y turnos con mayor riesgo',
        widget_type: 'HEATMAP_MATRIX',
        dataset: 'AUDITS',
        metric: 'COMPLIANCE_PCT',
        row_dimension: 'ORG_NODE',
        col_dimension: 'SHIFT',
        group_by: 'AREA',
        accent_color: '#e11d48',
        allow_live_chart_switch: true,
        layout: { x: 0, y: 6, w: 12, h: 6, minW: 6, minH: 5 },
      },
    ],
  },
  {
    templateId: 'tpl-plan-audits-vs-verifications',
    nombre: 'Cumplimiento del Plan: Auditorías vs. Verificaciones',
    descripcion: 'Seguimiento ejecutivo del plan programado en calendario por ubicación, turno y equipo responsable.',
    category: 'NORMATIVO',
    widgets: [
      {
        widget_id: 'w-plan-kpi-comp',
        title: 'Cumplimiento Global del Plan',
        subtitle: 'Avance consolidado frente a meta 95%',
        widget_type: 'KPI_SPARKLINE',
        dataset: 'AUDITS',
        metric: 'COMPLIANCE_PCT',
        row_dimension: 'ORG_NODE',
        group_by: 'DATE',
        kpi_metric_kind: 'COMPLIANCE_PCT',
        goal_pct: 95,
        accent_color: '#0F4C81',
        layout: { x: 0, y: 0, w: 4, h: 3, minW: 3, minH: 3 },
      },
      {
        widget_id: 'w-plan-kpi-verif',
        title: 'Verificaciones Ejecutadas',
        subtitle: 'Revisiones técnicas registradas en piso',
        widget_type: 'KPI_SPARKLINE',
        dataset: 'AUDITS',
        metric: 'COUNT',
        row_dimension: 'SHIFT',
        group_by: 'DATE',
        kpi_metric_kind: 'TOTAL_AUDITS',
        accent_color: '#059669',
        layout: { x: 4, y: 0, w: 4, h: 3, minW: 3, minH: 3 },
      },
      {
        widget_id: 'w-plan-kpi-alerts',
        title: 'Estaciones con Falla o Vencidas',
        subtitle: 'Desviaciones detectadas en el ciclo actual',
        widget_type: 'KPI_SPARKLINE',
        dataset: 'AUDITS',
        metric: 'FAILURE_RATE_PCT',
        row_dimension: 'ORG_NODE',
        group_by: 'AREA',
        kpi_metric_kind: 'ALERT_STATIONS',
        accent_color: '#d97706',
        layout: { x: 8, y: 0, w: 4, h: 3, minW: 3, minH: 3 },
      },
      {
        widget_id: 'w-plan-zone-bars',
        title: 'Avance de Cumplimiento por Zona',
        subtitle: 'Comparativa por áreas y líneas cubiertas',
        widget_type: 'BAR_VERTICAL',
        dataset: 'AUDITS',
        metric: 'COMPLIANCE_PCT',
        row_dimension: 'ORG_NODE',
        group_by: 'AREA',
        accent_color: '#4f46e5',
        allow_live_chart_switch: true,
        layout: { x: 0, y: 3, w: 6, h: 6, minW: 4, minH: 5 },
      },
      {
        widget_id: 'w-plan-shift-heat',
        title: 'Cobertura del Plan por Turno y Ubicación',
        subtitle: 'Identificación rápida de turnos con rezago',
        widget_type: 'HEATMAP_MATRIX',
        dataset: 'AUDITS',
        metric: 'COMPLIANCE_PCT',
        row_dimension: 'ORG_NODE',
        col_dimension: 'SHIFT',
        group_by: 'SHIFT',
        accent_color: '#059669',
        allow_live_chart_switch: true,
        layout: { x: 6, y: 3, w: 6, h: 6, minW: 4, minH: 5 },
      },
    ],
  },
];

export function isKpiWidgetType(type: BiWidgetType): boolean {
  return type === 'KPI_SPARKLINE' || type === 'KPI_SUMMARY';
}

export function resolveDefaultLiveView(widgetType: BiWidgetType): LiveChartViewMode {
  switch (widgetType) {
    case 'BAR_SERIES':
    case 'BAR_VERTICAL':
      return 'bar_vertical';
    case 'BAR_HORIZONTAL':
      return 'bar_horizontal';
    case 'LINE_TREND':
      return 'line';
    case 'AREA_TREND':
      return 'area';
    case 'DONUT_CHART':
      return 'donut';
    case 'HEATMAP_MATRIX':
      return 'heatmap';
    case 'SCIENTIFIC_LIMITS':
      return 'scientific';
    case 'PIVOT_TABLE':
      return 'summary_table';
    default:
      return 'bar_vertical';
  }
}

export function getLiveSwitchOptionsForWidget(widget: BiWidgetConfigDto): ReadonlyArray<ChartViewOption<LiveChartViewMode>> {
  if (isKpiWidgetType(widget.widget_type)) return [];
  if (widget.widget_type === 'SCIENTIFIC_LIMITS') {
    return [
      { key: 'scientific', label: 'Límites' },
      { key: 'line', label: 'Línea' },
      { key: 'bar_vertical', label: 'Barras' },
      { key: 'summary_table', label: 'Tabla' },
    ];
  }
  return [
    { key: 'bar_vertical', label: 'Barras' },
    { key: 'line', label: 'Línea' },
    { key: 'donut', label: 'Dona' },
    { key: 'heatmap', label: 'Mapa de Calor' },
    { key: 'summary_table', label: 'Tabla' },
  ];
}

export function resolveWidgetGroupBy(widget: BiWidgetConfigDto): BiWidgetGroupByKey {
  if (widget.group_by) return widget.group_by;
  if (widget.widget_type === 'AREA_TREND' || widget.widget_type === 'LINE_TREND' || widget.widget_type === 'SCIENTIFIC_LIMITS') {
    return 'DATE';
  }
  if (widget.dataset === 'CAPA') return 'CAUSE';
  switch (widget.row_dimension) {
    case 'PLANT':
      return 'PLANT';
    case 'SHIFT':
      return 'SHIFT';
    case 'STANDARD_PACK':
      return 'PROTOCOL';
    case 'SEVERITY':
      return 'STATUS';
    case 'COMPONENT':
      return 'TEAM';
    default:
      return 'AREA';
  }
}

export function filterPublishedDashboardsForRole(
  dashboards: BiCustomDashboardDto[],
  userRole?: string | null
): BiCustomDashboardDto[] {
  const roleUpper = String(userRole || '').trim().toUpperCase();
  const isGlobalViewer =
    roleUpper === 'SAAS_OWNER' || roleUpper === 'CLIENT_ADMIN' || roleUpper === 'ADMIN';

  const published = dashboards.filter((d) => d.published_to_control_center === true);
  const pool = published.length > 0 ? published : dashboards.filter((d) => d.is_shared_org !== false);

  return pool.filter((d) => {
    if (isGlobalViewer) return true;
    const targets = Array.isArray(d.target_roles) && d.target_roles.length > 0 ? d.target_roles : ['ALL'];
    const normalized = targets.map((r) => String(r).toUpperCase());
    if (normalized.includes('ALL')) return true;
    return roleUpper ? normalized.includes(roleUpper) : false;
  });
}

export function normalizeBoardLayout(widgets: BiWidgetConfigDto[]): Array<BiWidgetLayoutDto & { i: string }> {
  let cursorX = 0;
  let cursorY = 0;
  let rowMaxH = 0;

  return widgets.map((w) => {
    const meta = WIDGET_TYPE_CATALOG.find((c) => c.type === w.widget_type);
    const defaultSize = meta?.defaultSize || { w: 6, h: 6, minW: 4, minH: 4 };
    if (w.layout && Number.isFinite(w.layout.x) && Number.isFinite(w.layout.y)) {
      const nextW = Math.max(2, Math.min(12, Math.round(w.layout.w || defaultSize.w)));
      const nextH = Math.max(2, Math.round(w.layout.h || defaultSize.h));
      return {
        i: w.widget_id,
        x: Math.max(0, Math.min(12 - nextW, Math.round(w.layout.x))),
        y: Math.max(0, Math.round(w.layout.y)),
        w: nextW,
        h: nextH,
        minW: w.layout.minW ?? defaultSize.minW,
        minH: w.layout.minH ?? defaultSize.minH,
      };
    }

    if (cursorX + defaultSize.w > 12) {
      cursorX = 0;
      cursorY += rowMaxH || defaultSize.h;
      rowMaxH = 0;
    }
    const placed = {
      i: w.widget_id,
      x: cursorX,
      y: cursorY,
      w: defaultSize.w,
      h: defaultSize.h,
      minW: defaultSize.minW,
      minH: defaultSize.minH,
    };
    cursorX += defaultSize.w;
    rowMaxH = Math.max(rowMaxH, defaultSize.h);
    return placed;
  });
}

export function applyGridLayoutToWidgets(
  widgets: BiWidgetConfigDto[],
  layoutItems: ReadonlyArray<{ i: string; x: number; y: number; w: number; h: number }>
): BiWidgetConfigDto[] {
  const byId = new Map(layoutItems.map((item) => [item.i, item]));
  return widgets.map((w) => {
    const found = byId.get(w.widget_id);
    if (!found) return w;
    return {
      ...w,
      layout: {
        ...(w.layout || {}),
        x: found.x,
        y: found.y,
        w: found.w,
        h: found.h,
      },
    };
  });
}

export interface KpiCardViewModel {
  valueText: string;
  subtitleText: string;
  deltaText: string;
  deltaPositive: boolean;
  accentColor: string;
  sparklineValues: number[];
  sparklineOption: EChartsCoreOption;
  crossFilterTarget: CrossFilterSelection | null;
}

export function computeKpiCardViewModel(
  widget: BiWidgetConfigDto,
  dataset: FilteredExecutiveDataset,
  predictiveRisks: PredictiveAssetRisk[] = []
): KpiCardViewModel {
  const { stations, audits, tickets } = dataset;
  const kind: BiKpiMetricKind =
    widget.kpi_metric_kind ||
    (widget.metric === 'COMPLIANCE_PCT'
      ? 'COMPLIANCE_PCT'
      : widget.metric === 'AVG_CYCLE_MIN'
        ? 'AVG_CYCLE_MIN'
        : widget.dataset === 'CAPA'
          ? 'OPEN_CAPAS'
          : widget.dataset === 'RUL_MTBF'
            ? 'RUL_RISK'
            : 'TOTAL_AUDITS');

  const goal = widget.goal_pct ?? 95;
  const inNorm = stations.filter((s) => s.estado_auditoria === 'CUMPLE').length;
  const compliancePct = stations.length > 0 ? Number(((inNorm / stations.length) * 100).toFixed(1)) : 0;
  const openCapas = tickets.filter((t) => t.estado !== 'CERRADO').length;
  const alertStations = stations.filter(
    (s) => s.estado_auditoria === 'FALLA' || s.estado_auditoria === 'VENCIDO'
  ).length;
  const avgCycle =
    audits.length > 0
      ? Number(
          (
            audits.reduce((acc, a) => acc + Math.max(0.5, Number(a.minutos_ciclo || 2.4)), 0) /
            audits.length
          ).toFixed(1)
        )
      : 0;
  const scopedIds = new Set(stations.map((s) => s.id_activo));
  const riskCount = predictiveRisks.filter(
    (r) =>
      scopedIds.has(r.id_activo) &&
      (r.probabilidad_falla_30d >= 0.35 || (r.dias_estimados_ttf !== null && r.dias_estimados_ttf <= 45))
  ).length;

  // Build compact sparkline series from real records
  const byDate = new Map<string, { ok: number; total: number; cycleSum: number }>();
  for (const a of audits) {
    const day = String(a.fecha || '').slice(0, 10);
    if (!day) continue;
    const prev = byDate.get(day) || { ok: 0, total: 0, cycleSum: 0 };
    prev.total += 1;
    if (a.dictamen === 'CUMPLE') prev.ok += 1;
    prev.cycleSum += Math.max(0.5, Number(a.minutos_ciclo || 2.4));
    byDate.set(day, prev);
  }
  const sortedDays = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-8);

  let valueText = String(audits.length);
  let subtitleText = widget.subtitle || `${stations.length} estaciones en alcance`;
  let deltaText = `${audits.filter((a) => a.dictamen === 'CUMPLE').length} conformes`;
  let deltaPositive = true;
  let accentColor = widget.accent_color || '#0F4C81';
  let sparklineValues: number[] = sortedDays.map(([, v]) => v.total);
  let crossFilterTarget: CrossFilterSelection | null = null;

  if (kind === 'COMPLIANCE_PCT') {
    valueText = `${compliancePct}%`;
    subtitleText = `${inNorm} de ${stations.length} en norma · Meta ${goal}%`;
    deltaPositive = compliancePct >= goal;
    deltaText = deltaPositive ? 'En meta normativa' : `${(goal - compliancePct).toFixed(1)} pts bajo meta`;
    accentColor = widget.accent_color || (deltaPositive ? '#059669' : '#d97706');
    sparklineValues = sortedDays.map(([, v]) => Number(((v.ok / Math.max(1, v.total)) * 100).toFixed(1)));
    crossFilterTarget = { dimension: 'STATUS', value: 'CUMPLE', label: 'Estado: En norma' };
  } else if (kind === 'OPEN_CAPAS') {
    valueText = String(openCapas);
    subtitleText = `${alertStations} estación${alertStations === 1 ? '' : 'es'} con falla o vencida`;
    deltaPositive = openCapas === 0;
    deltaText = openCapas === 0 ? 'Sin bloqueos activos' : `${openCapas} por cerrar`;
    accentColor = widget.accent_color || (openCapas > 0 ? '#e11d48' : '#059669');
    const capaByDay = new Map<string, number>();
    for (const t of tickets) {
      const d = String(t.fecha_creacion || '').slice(0, 10);
      if (d) capaByDay.set(d, (capaByDay.get(d) || 0) + 1);
    }
    sparklineValues = Array.from(capaByDay.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-8)
      .map(([, c]) => c);
    crossFilterTarget = { dimension: 'STATUS', value: 'FALLA', label: 'Estado: Falla crítica' };
  } else if (kind === 'AVG_CYCLE_MIN') {
    valueText = `${avgCycle} min`;
    subtitleText = `Sobre ${audits.length} verificaciones`;
    deltaPositive = avgCycle === 0 || avgCycle <= 3.5;
    deltaText = deltaPositive ? 'Ritmo óptimo (≤ 3.5 min)' : 'Revisar tiempos en piso';
    accentColor = widget.accent_color || '#4f46e5';
    sparklineValues = sortedDays.map(([, v]) => Number((v.cycleSum / Math.max(1, v.total)).toFixed(1)));
  } else if (kind === 'ALERT_STATIONS') {
    valueText = String(alertStations);
    subtitleText = `De ${stations.length} estaciones evaluadas`;
    deltaPositive = alertStations === 0;
    deltaText = alertStations === 0 ? 'Operación limpia' : 'Atención prioritaria';
    accentColor = widget.accent_color || (alertStations > 0 ? '#e11d48' : '#059669');
    sparklineValues = sortedDays.map(([, v]) => Math.max(0, v.total - v.ok));
    crossFilterTarget = { dimension: 'STATUS', value: 'FALLA', label: 'Estado: Falla crítica' };
  } else if (kind === 'RUL_RISK') {
    valueText = String(riskCount);
    subtitleText = 'Deriva detectada antes de cruzar límite';
    deltaPositive = riskCount === 0;
    deltaText = riskCount === 0 ? 'Flota estable' : 'Preventivo sugerido';
    accentColor = widget.accent_color || (riskCount > 0 ? '#d97706' : '#059669');
    sparklineValues = predictiveRisks.slice(0, 8).map((r) => Math.round((r.probabilidad_falla_30d || 0) * 100));
  }

  const safeSpark =
    sparklineValues.length >= 2
      ? sparklineValues
      : [sparklineValues[0] ?? 0, sparklineValues[0] ?? 0];

  const sparklineOption: EChartsCoreOption = {
    animation: false,
    grid: { top: 4, bottom: 4, left: 2, right: 2 },
    xAxis: { type: 'category', show: false, boundaryGap: false, data: safeSpark.map((_, i) => String(i)) },
    yAxis: {
      type: 'value',
      show: false,
      min: (val: { min: number }) => Math.max(0, val.min - Math.max(1, val.min * 0.12)),
    },
    series: [
      {
        type: 'line',
        smooth: true,
        symbol: 'none',
        lineStyle: { color: accentColor, width: 2 },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: `${accentColor}30` },
              { offset: 1, color: `${accentColor}03` },
            ],
          },
        },
        data: safeSpark,
      },
    ],
  };

  return {
    valueText,
    subtitleText,
    deltaText,
    deltaPositive,
    accentColor,
    sparklineValues: safeSpark,
    sparklineOption,
    crossFilterTarget,
  };
}

function buildGroupedSeries(
  groupBy: BiWidgetGroupByKey,
  dataset: FilteredExecutiveDataset
): Array<{ key: string; label: string; value: number; secondary: number; pct: number; color: string }> {
  const { stations, audits, tickets, areaSummary } = dataset;

  if (groupBy === 'AREA') {
    const total = Math.max(1, stations.length);
    return areaSummary.slice(0, 8).map((a, idx) => ({
      key: a.area,
      label: a.area,
      value: a.totalStations,
      secondary: a.compliancePct,
      pct: Math.round((a.totalStations / total) * 100),
      color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
    }));
  }

  if (groupBy === 'STATUS') {
    const order: Array<{ code: string; color: string }> = [
      { code: 'CUMPLE', color: '#059669' },
      { code: 'POR_VENCER', color: '#d97706' },
      { code: 'VENCIDO', color: '#ea580c' },
      { code: 'FALLA', color: '#e11d48' },
      { code: 'SIN_AUDITORIA', color: '#64748b' },
    ];
    const total = Math.max(1, stations.length);
    return order
      .map((s) => {
        const count = stations.filter((st) => st.estado_auditoria === s.code).length;
        return {
          key: s.code,
          label: STATUS_LABEL_ES[s.code] || s.code,
          value: count,
          secondary: Math.round((count / total) * 100),
          pct: Math.round((count / total) * 100),
          color: s.color,
        };
      })
      .filter((r) => r.value > 0);
  }

  if (groupBy === 'CAUSE') {
    const counts = new Map<string, number>();
    for (const tk of tickets) {
      const lbl = resolveCauseLabel(tk);
      counts.set(lbl, (counts.get(lbl) || 0) + 1);
    }
    const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 7);
    const total = entries.reduce((acc, [, c]) => acc + c, 0) || 1;
    return entries.map(([label, value], idx) => ({
      key: label,
      label,
      value,
      secondary: Math.round((value / total) * 100),
      pct: Math.round((value / total) * 100),
      color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
    }));
  }

  if (groupBy === 'DATE') {
    const byDay = new Map<string, { ok: number; total: number }>();
    for (const a of audits) {
      const day = String(a.fecha || '').slice(0, 10);
      if (!day) continue;
      const prev = byDay.get(day) || { ok: 0, total: 0 };
      prev.total += 1;
      if (a.dictamen === 'CUMPLE') prev.ok += 1;
      byDay.set(day, prev);
    }
    const sorted = Array.from(byDay.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-14);
    return sorted.map(([day, st], idx) => {
      const pct = st.total > 0 ? Math.round((st.ok / st.total) * 100) : 0;
      return {
        key: day,
        label: day.slice(5),
        value: st.total,
        secondary: pct,
        pct,
        color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
      };
    });
  }

  const counts = new Map<string, { count: number; ok: number }>();
  if (groupBy === 'SHIFT') {
    for (const a of audits) {
      const k = a.turno || 'Turno General';
      const cur = counts.get(k) || { count: 0, ok: 0 };
      cur.count += 1;
      if (a.dictamen === 'CUMPLE') cur.ok += 1;
      counts.set(k, cur);
    }
  } else if (groupBy === 'TEAM') {
    for (const tk of tickets) {
      const k = tk.disciplina_responsable || 'Calidad';
      const cur = counts.get(k) || { count: 0, ok: 0 };
      cur.count += 1;
      if (tk.estado === 'CERRADO') cur.ok += 1;
      counts.set(k, cur);
    }
  } else if (groupBy === 'PLANT') {
    for (const s of stations) {
      const k = s.planta || 'Planta Principal';
      const cur = counts.get(k) || { count: 0, ok: 0 };
      cur.count += 1;
      if (s.estado_auditoria === 'CUMPLE') cur.ok += 1;
      counts.set(k, cur);
    }
  } else {
    // PROTOCOL
    for (const s of stations) {
      const k = s.protocolo || 'ANSI/ESD S20.20';
      const cur = counts.get(k) || { count: 0, ok: 0 };
      cur.count += 1;
      if (s.estado_auditoria === 'CUMPLE') cur.ok += 1;
      counts.set(k, cur);
    }
  }

  const entries = Array.from(counts.entries()).sort((a, b) => b[1].count - a[1].count).slice(0, 8);
  const total = entries.reduce((acc, [, v]) => acc + v.count, 0) || 1;
  return entries.map(([label, v], idx) => ({
    key: label,
    label,
    value: v.count,
    secondary: Math.round((v.ok / Math.max(1, v.count)) * 100),
    pct: Math.round((v.count / total) * 100),
    color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
  }));
}

export function buildWidgetSummaryRows(
  widget: BiWidgetConfigDto,
  dataset: FilteredExecutiveDataset
): SummaryTableRow[] {
  const groupBy = resolveWidgetGroupBy(widget);
  const grouped = buildGroupedSeries(groupBy, dataset);
  return grouped.map((g) => ({
    key: g.key,
    label: g.label,
    value: g.value,
    pct: g.pct,
    color: g.color,
    secondaryText: groupBy === 'DATE' || groupBy === 'AREA' ? `${g.secondary}% en norma` : undefined,
  }));
}

export function buildAreaShiftHeatmapModel(
  dataset: FilteredExecutiveDataset,
  plantShifts: PlantShiftDto[]
): {
  shiftLabels: string[];
  areaNames: string[];
  points: Array<[number, number, number | '-', number, number]>;
} {
  const shiftLabels =
    plantShifts.length > 0
      ? Array.from(
          new Set(
            plantShifts
              .filter((sh) => sh.activo !== false)
              .map((sh) => sh.nombre_turno || sh.codigo_turno)
          )
        ).slice(0, 4)
      : ['Matutino', 'Vespertino', 'Nocturno'];
  const areaNames = dataset.areaSummary.slice(0, 6).map((a) => a.area);
  const points: Array<[number, number, number | '-', number, number]> = [];

  areaNames.forEach((areaName, yIdx) => {
    shiftLabels.forEach((shiftName, xIdx) => {
      const matched = dataset.audits.filter(
        (r) =>
          r.area === areaName &&
          (r.turno.toLowerCase().includes(shiftName.toLowerCase().slice(0, 4)) ||
            shiftName.toLowerCase().includes(r.turno.toLowerCase().slice(0, 4)))
      );
      if (matched.length > 0) {
        const ok = matched.filter((m) => m.dictamen === 'CUMPLE').length;
        points.push([xIdx, yIdx, Math.round((ok / matched.length) * 100), matched.length, matched.length - ok]);
      } else {
        points.push([xIdx, yIdx, '-', 0, 0]);
      }
    });
  });

  return { shiftLabels, areaNames, points };
}

export function buildWidgetEChartOption(
  widget: BiWidgetConfigDto,
  view: LiveChartViewMode,
  dataset: FilteredExecutiveDataset,
  plantShifts: PlantShiftDto[],
  rawAudits: DashboardAuditRecordDto[] = []
): EChartsCoreOption | null {
  const accent = widget.accent_color || '#0F4C81';
  const goalPct = widget.goal_pct ?? 95;
  const groupBy = resolveWidgetGroupBy(widget);

  // 1. Gráfica Científica con Límites Normativos (10^6 - 10^9 Ω)
  if (view === 'scientific') {
    const allowedIds = new Set(dataset.audits.map((a) => a.id));
    const sciPoints = rawAudits
      .filter((a) => (allowedIds.size === 0 || allowedIds.has(a.id_auditoria)) && typeof a.valor_log10 === 'number' && a.valor_log10 >= 4)
      .slice(0, 18)
      .reverse();

    if (sciPoints.length === 0) {
      // Fallback elegante a tendencia de cumplimiento con línea de meta normativa
      return buildWidgetEChartOption(widget, 'area', dataset, plantShifts, []);
    }

    return {
      animationDuration: 420,
      tooltip: {
        trigger: 'axis',
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const pt = sciPoints[Number(first?.dataIndex ?? 0)];
          if (!pt) return '';
          const v = Number(pt.valor_log10 || 0).toFixed(2);
          return `<strong>${pt.id_activo}</strong> (${String(pt.fecha || '').slice(0, 10)})<br/>Medición: <strong>10^${v} Ω</strong><br/>Dictamen: ${pt.dictamen}`;
        },
      },
      grid: { top: 28, left: 48, right: 24, bottom: 32 },
      xAxis: {
        type: 'category',
        data: sciPoints.map((p) => p.id_activo),
        axisLabel: { color: '#475569', fontSize: 10, rotate: sciPoints.length > 6 ? 18 : 0 },
      },
      yAxis: {
        type: 'value',
        min: 4,
        max: 11,
        axisLabel: { color: '#64748b', fontSize: 10, formatter: '10^{value}' },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
      },
      series: [
        {
          name: 'Resistencia log10(Ω)',
          type: 'line',
          smooth: true,
          symbol: 'circle',
          symbolSize: 8,
          lineStyle: { color: accent, width: 2.5 },
          itemStyle: {
            color: (p: { value?: number }) => {
              const v = Number(p.value ?? 7);
              return v >= 6 && v <= 9 ? '#059669' : '#e11d48';
            },
            borderColor: '#ffffff',
            borderWidth: 2,
          },
          data: sciPoints.map((p) => Number((p.valor_log10 || 7).toFixed(2))),
          markLine: {
            silent: true,
            symbol: 'none',
            data: [
              {
                yAxis: 9,
                lineStyle: { color: '#e11d48', type: 'dashed', width: 1.5 },
                label: { formatter: 'Límite Máx. 10⁹ Ω', color: '#e11d48', fontSize: 10, fontWeight: 700, position: 'insideEndTop' },
              },
              {
                yAxis: 6,
                lineStyle: { color: '#059669', type: 'dashed', width: 1.5 },
                label: { formatter: 'Límite Mín. 10⁶ Ω', color: '#059669', fontSize: 10, fontWeight: 700, position: 'insideEndBottom' },
              },
            ],
          },
        },
      ],
    };
  }

  // 2. Mapa de Calor (Ubicación × Turno)
  if (view === 'heatmap') {
    const heat = buildAreaShiftHeatmapModel(dataset, plantShifts);
    if (heat.areaNames.length === 0) return null;
    return {
      animationDuration: 420,
      tooltip: {
        position: 'top',
        formatter: (params: unknown) => {
          const v = (params as { value?: [number, number, number | '-', number, number] }).value;
          if (!v) return '';
          const shift = heat.shiftLabels[v[0]] || '';
          const area = heat.areaNames[v[1]] || '';
          if (v[2] === '-') return `<strong>${area}</strong><br/>Turno: ${shift}<br/>Sin verificaciones`;
          return `<strong>${area}</strong><br/>Turno: ${shift}<br/>Cumplimiento: <strong>${v[2]}%</strong> (${v[3]} rev., ${v[4]} fallas)`;
        },
      },
      grid: { top: 14, bottom: 44, left: 118, right: 18 },
      xAxis: {
        type: 'category',
        data: heat.shiftLabels,
        splitArea: { show: true },
        axisLabel: { color: '#475569', fontSize: 11, fontWeight: 600 },
      },
      yAxis: {
        type: 'category',
        data: heat.areaNames,
        splitArea: { show: true },
        axisLabel: { color: '#334155', fontSize: 11, width: 108, overflow: 'truncate' },
      },
      visualMap: {
        min: 0,
        max: 100,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 2,
        itemWidth: 11,
        itemHeight: 110,
        text: ['100% En norma', '0% Falla'],
        textStyle: { color: '#64748b', fontSize: 10 },
        inRange: { color: ['#e11d48', '#f59e0b', '#10b981'] },
      },
      series: [
        {
          name: 'Cumplimiento por Ubicación y Turno',
          type: 'heatmap',
          data: heat.points,
          label: {
            show: true,
            formatter: (p: unknown) => {
              const val = (p as { value?: [number, number, number | '-'] }).value?.[2];
              return val === '-' || val === undefined ? '—' : `${val}%`;
            },
            fontSize: 11,
            fontWeight: 700,
          },
        },
      ],
    };
  }

  // 3. Serie agrupada para Barras, Línea, Área y Dona
  const grouped = buildGroupedSeries(groupBy, dataset);
  if (grouped.length === 0) return null;

  // 3a. Barras apiladas por Área (cuando groupBy === 'AREA' y vista de barras)
  if (groupBy === 'AREA' && (view === 'bar_vertical' || view === 'bar_horizontal')) {
    const topAreas = dataset.areaSummary.slice(0, 8);
    if (topAreas.length === 0) return null;
    const isH = view === 'bar_horizontal';
    const labels = topAreas.map((a) => a.area);
    return {
      animationDuration: 420,
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { top: 0, right: 4, textStyle: { color: '#475569', fontSize: 11 }, itemWidth: 10, itemHeight: 10 },
      grid: isH ? { top: 28, left: 122, right: 20, bottom: 22 } : { top: 30, left: 36, right: 16, bottom: 48 },
      xAxis: isH
        ? { type: 'value', minInterval: 1, axisLabel: { color: '#64748b', fontSize: 10 }, splitLine: { lineStyle: { color: '#f1f5f9' } } }
        : { type: 'category', data: labels, axisLabel: { color: '#475569', fontSize: 10, rotate: labels.length > 4 ? 16 : 0, width: 90, overflow: 'truncate' } },
      yAxis: isH
        ? { type: 'category', data: labels, axisLabel: { color: '#334155', fontSize: 11, width: 112, overflow: 'truncate' } }
        : { type: 'value', minInterval: 1, axisLabel: { color: '#64748b', fontSize: 10 }, splitLine: { lineStyle: { color: '#f1f5f9' } } },
      series: [
        { name: 'En norma', type: 'bar', stack: 'estado', barMaxWidth: 26, itemStyle: { color: '#059669' }, data: topAreas.map((a) => a.inNorm) },
        { name: 'Por vencer', type: 'bar', stack: 'estado', barMaxWidth: 26, itemStyle: { color: '#f59e0b' }, data: topAreas.map((a) => a.warning) },
        { name: 'Falla / Vencida', type: 'bar', stack: 'estado', barMaxWidth: 26, itemStyle: { color: '#e11d48', borderRadius: isH ? [0, 4, 4, 0] : [4, 4, 0, 0] }, data: topAreas.map((a) => a.failed) },
      ],
    };
  }

  // 3b. Gráfica de Dona
  if (view === 'donut') {
    return {
      animationDuration: 420,
      tooltip: { trigger: 'item', formatter: '{b}: <strong>{c}</strong> ({d}%)' },
      legend: { bottom: 0, textStyle: { color: '#475569', fontSize: 11 }, itemWidth: 10, itemHeight: 10 },
      series: [
        {
          name: widget.title,
          type: 'pie',
          radius: ['50%', '74%'],
          center: ['50%', '43%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: '#ffffff', borderWidth: 2 },
          label: { show: true, formatter: '{d}%', fontSize: 11, fontWeight: 700, color: '#334155' },
          data: grouped.map((g) => ({
            value: g.value,
            name: g.label,
            itemStyle: { color: g.color },
          })),
        },
      ],
    };
  }

  // 3c. Línea o Área de Tendencia
  if (view === 'line' || view === 'area') {
    const isPctMetric = widget.metric === 'COMPLIANCE_PCT' || groupBy === 'DATE';
    const isArea = view === 'area';
    return {
      animationDuration: 420,
      tooltip: {
        trigger: 'axis',
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const item = grouped[Number(first?.dataIndex ?? 0)];
          if (!item) return '';
          return isPctMetric
            ? `<strong>${item.label}</strong><br/>Cumplimiento: <strong>${item.secondary}%</strong> (${item.value} rev.)`
            : `<strong>${item.label}</strong><br/>Registros: <strong>${item.value}</strong>`;
        },
      },
      grid: { top: 26, left: 42, right: 20, bottom: 32 },
      xAxis: {
        type: 'category',
        boundaryGap: !isArea,
        data: grouped.map((g) => g.label),
        axisLabel: { color: '#475569', fontSize: 10 },
      },
      yAxis: isPctMetric
        ? { type: 'value', min: 0, max: 100, axisLabel: { color: '#64748b', fontSize: 10, formatter: '{value}%' }, splitLine: { lineStyle: { color: '#f1f5f9' } } }
        : { type: 'value', minInterval: 1, axisLabel: { color: '#64748b', fontSize: 10 }, splitLine: { lineStyle: { color: '#f1f5f9' } } },
      series: [
        {
          name: isPctMetric ? '% Cumplimiento' : 'Cantidad',
          type: 'line',
          smooth: isArea,
          symbol: 'circle',
          symbolSize: 7,
          lineStyle: { color: accent, width: 2.5 },
          itemStyle: { color: accent, borderColor: '#ffffff', borderWidth: 2 },
          areaStyle: isArea
            ? {
                color: {
                  type: 'linear',
                  x: 0,
                  y: 0,
                  x2: 0,
                  y2: 1,
                  colorStops: [
                    { offset: 0, color: `${accent}3D` },
                    { offset: 1, color: `${accent}05` },
                  ],
                },
              }
            : undefined,
          data: grouped.map((g) => (isPctMetric ? g.secondary : g.value)),
          markLine: isPctMetric
            ? {
                silent: true,
                symbol: 'none',
                lineStyle: { color: '#059669', type: 'dashed', width: 1.5 },
                label: { formatter: `Meta ${goalPct}%`, color: '#059669', fontSize: 10, fontWeight: 700, position: 'insideEndTop' },
                data: [{ yAxis: goalPct }],
              }
            : undefined,
        },
      ],
    };
  }

  // 3d. Barras verticales u horizontales genéricas
  const isHorizontal = view === 'bar_horizontal';
  return {
    animationDuration: 420,
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: isHorizontal ? { top: 14, left: 132, right: 24, bottom: 24 } : { top: 20, left: 38, right: 16, bottom: 44 },
    xAxis: isHorizontal
      ? { type: 'value', minInterval: 1, axisLabel: { color: '#64748b', fontSize: 10 }, splitLine: { lineStyle: { color: '#f1f5f9' } } }
      : { type: 'category', data: grouped.map((g) => g.label), axisLabel: { color: '#475569', fontSize: 10, rotate: grouped.length > 4 ? 16 : 0, width: 92, overflow: 'truncate' } },
    yAxis: isHorizontal
      ? { type: 'category', data: grouped.map((g) => g.label), axisLabel: { color: '#334155', fontSize: 11, width: 122, overflow: 'truncate' } }
      : { type: 'value', minInterval: 1, axisLabel: { color: '#64748b', fontSize: 10 }, splitLine: { lineStyle: { color: '#f1f5f9' } } },
    series: [
      {
        name: widget.title,
        type: 'bar',
        barMaxWidth: 26,
        data: grouped.map((g) => ({
          value: g.value,
          itemStyle: {
            color: g.color || accent,
            borderRadius: isHorizontal ? [0, 5, 5, 0] : [5, 5, 0, 0],
          },
        })),
      },
    ],
  };
}

export function resolveWidgetCrossFilter(
  widget: BiWidgetConfigDto,
  view: LiveChartViewMode,
  clickParams: { name: string; dataIndex: number; value?: unknown },
  dataset: FilteredExecutiveDataset,
  plantShifts: PlantShiftDto[]
): CrossFilterSelection | null {
  if (view === 'heatmap' && Array.isArray(clickParams.value)) {
    const heat = buildAreaShiftHeatmapModel(dataset, plantShifts);
    const yIdx = Number(clickParams.value[1]);
    const areaName = heat.areaNames[yIdx];
    if (areaName) {
      return { dimension: 'AREA', value: areaName, label: `Ubicación: ${areaName}` };
    }
    return null;
  }

  const groupBy = resolveWidgetGroupBy(widget);
  const grouped = buildGroupedSeries(groupBy, dataset);
  const target =
    (clickParams.name ? grouped.find((g) => g.label === clickParams.name) : undefined) ||
    grouped[clickParams.dataIndex];
  if (!target) return null;

  if (groupBy === 'AREA') return { dimension: 'AREA', value: target.key, label: `Ubicación: ${target.label}` };
  if (groupBy === 'STATUS') return { dimension: 'STATUS', value: target.key, label: `Estado: ${target.label}` };
  if (groupBy === 'SHIFT') return { dimension: 'SHIFT', value: target.key, label: `Turno: ${target.label}` };
  if (groupBy === 'PROTOCOL') return { dimension: 'PROTOCOL', value: target.key, label: `Norma: ${target.label}` };
  if (groupBy === 'DATE') return { dimension: 'DATE', value: target.key, label: `Fecha: ${target.key}` };
  if (groupBy === 'CAUSE') return { dimension: 'CAUSE', value: target.key, label: `Causa: ${target.label}` };
  return null;
}
