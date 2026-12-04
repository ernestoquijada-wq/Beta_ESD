import type { ReportExportPolicy } from '../../core/types/domain';

export type ShiftLabel = string;

export interface AnalyticalAuditRecord {
  id: string;
  id_activo: string;
  descripcion_activo: string;
  planta: string;
  area: string;
  org_node_id?: string | null;
  org_node_path?: string | null;
  id_turno?: string;
  turno: ShiftLabel;
  fecha: string;
  auditor: string;
  minutos_ciclo: number;
  dictamen: 'CUMPLE' | 'NO CUMPLE';
  motivo: string;
}

export interface DashboardStationSummary {
  id_activo: string;
  descripcion: string;
  tipo_activo?: string;
  area: string;
  planta: string;
  org_node_id?: string | null;
  org_node_path?: string | null;
  custom_attributes?: Record<string, string | number | boolean>;
  protocolo?: string;
  estado_auditoria:
    | 'CUMPLE'
    | 'POR_VENCER'
    | 'VENCIDO'
    | 'FALLA'
    | 'SIN_AUDITORIA';
  tickets_abiertos?: number;
  ultima_lectura?: string;
  ultimo_auditor?: string;
  ultima_auditoria?: string;
  proxima_auditoria?: string;
}

export type DashboardKpiKey =
  | 'ALL'
  | 'CUMPLE'
  | 'POR_VENCER'
  | 'VENCIDO'
  | 'FALLA'
  | 'CAPA_OPEN'
  | 'SIN_AUDITORIA';

export interface ParetoBarItem {
  key: string;
  value: number;
  totalEvents: number;
  cumPct: number;
  pct: number;
  ratio: number;
}

export interface HeatmapMatrixCell {
  row: string;
  col: string;
  total: number;
  fails: number;
  pct: number;
  toneClass: string;
}

export interface HeatmapMatrixModel {
  rows: string[];
  cols: string[];
  cells: HeatmapMatrixCell[][];
}

export interface DrillDownFilter {
  source: 'PARETO' | 'HEATMAP';
  label: string;
  predicate: (r: AnalyticalAuditRecord) => boolean;
}

export const KPI_LABELS: Record<DashboardKpiKey, string> = {
  ALL: 'Todos los Activos',
  CUMPLE: 'En Norma',
  POR_VENCER: 'Por Vencer',
  VENCIDO: 'Vencidas',
  FALLA: 'Falla ESD',
  CAPA_OPEN: 'CAPA Abiertos',
  SIN_AUDITORIA: 'Sin Auditar',
};

export const DEFAULT_EXPORT_POLICY: ReportExportPolicy = {
  default_format: 'PDF',
  time_scope: 'LAST_90_DAYS',
  max_records_per_section: 25,
  allow_user_override_in_drawer: true,
  include_compliance_kpi_header: true,
  sections: {
    general_info: true,
    technical_readings: true,
    capa_resolutions: true,
  },
};
