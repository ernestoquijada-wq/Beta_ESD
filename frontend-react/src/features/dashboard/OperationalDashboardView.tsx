import React, { useCallback, useMemo, useState } from 'react';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import {
  ModuleCollectionScaffold,
  type KpiCardDescriptor,
} from '../../shared/ui/ModuleCollectionScaffold';
import type {
  HeatmapModeKey,
  InspectionExecutionMode,
  ParetoSliceKey,
  PredictiveAssetRisk,
  PrescriptiveRecommendation,
  ReportExportPolicy,
  SegmentedStationExportRequest,
} from '../../core/types/domain';
import { DashboardBiTab } from './components/DashboardBiTab';
import { DashboardPredictiveBanner } from './components/DashboardPredictiveBanner';
import { PrescriptiveRecommendationBanner } from './components/PrescriptiveRecommendationBanner';
import { StationInspectorDrawer } from './components/StationInspectorDrawer';
import { useBiAnalytics } from './hooks/useBiAnalytics';
import {
  DEFAULT_EXPORT_POLICY,
  KPI_LABELS,
  type AnalyticalAuditRecord,
  type DashboardKpiKey,
  type DashboardStationSummary,
  type DrillDownFilter,
} from './types';

export type { AnalyticalAuditRecord, DashboardStationSummary };

export interface OperationalDashboardViewProps {
  stations: DashboardStationSummary[];
  analyticalRecords?: AnalyticalAuditRecord[];
  reportExportPolicy?: ReportExportPolicy;
  nextConsecutiveId?: string;
  prescriptiveRecommendations?: PrescriptiveRecommendation[];
  predictiveRisks?: PredictiveAssetRisk[];
  onSelectStation: (station: DashboardStationSummary) => void;
  onStartInspection?: (
    station: DashboardStationSummary,
    mode: InspectionExecutionMode
  ) => void;
  onExportSegmentedReport?: (request: SegmentedStationExportRequest) => void;
  onActionRecommendation?: (rec: PrescriptiveRecommendation) => void;
  onDismissRecommendation?: (rec: PrescriptiveRecommendation) => void;
}

const STATUS_DOT: Record<DashboardStationSummary['estado_auditoria'], string> = {
  CUMPLE: 'bg-emerald-500',
  POR_VENCER: 'bg-amber-500',
  VENCIDO: 'bg-rose-500',
  FALLA: 'bg-rose-600',
  SIN_AUDITORIA: 'bg-slate-400',
};

const STATUS_BADGE: Record<DashboardStationSummary['estado_auditoria'], string> = {
  CUMPLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  POR_VENCER: 'bg-amber-50 text-amber-700 border-amber-200',
  VENCIDO: 'bg-rose-50 text-rose-700 border-rose-200',
  FALLA: 'bg-rose-50 text-rose-700 border-rose-200',
  SIN_AUDITORIA: 'bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] border-[var(--token-border-subtle)]',
};

const DASHBOARD_KPI_CARDS: ReadonlyArray<KpiCardDescriptor<DashboardKpiKey>> = [
  { key: 'CUMPLE', label: 'En Norma', subtitle: 'Vigencia ANSI/ESD S20.20', icon: 'check', statusColor: 'emerald' },
  { key: 'POR_VENCER', label: 'Por Vencer', subtitle: 'Recalibración preventiva', icon: 'clock', statusColor: 'amber' },
  { key: 'VENCIDO', label: 'Vencidas', subtitle: 'Certificación expirada', icon: 'alert', statusColor: 'rose' },
  { key: 'FALLA', label: 'Falla ESD', subtitle: 'Fuera de parámetros', icon: 'flame', statusColor: 'rose' },
  { key: 'CAPA_OPEN', label: 'CAPA Abiertos', subtitle: 'Correctivos pendientes', icon: 'wrench', statusColor: 'blue' },
  { key: 'SIN_AUDITORIA', label: 'Sin Auditar', subtitle: 'Pendientes de alta', icon: 'clipboardCheck', statusColor: 'gray' },
];

const DASHBOARD_PREDICATES: Record<DashboardKpiKey, (item: DashboardStationSummary) => boolean> = {
  CUMPLE: (s) => s.estado_auditoria === 'CUMPLE',
  POR_VENCER: (s) => s.estado_auditoria === 'POR_VENCER',
  VENCIDO: (s) => s.estado_auditoria === 'VENCIDO',
  FALLA: (s) => s.estado_auditoria === 'FALLA',
  CAPA_OPEN: (s) => (s.tickets_abiertos || 0) > 0 || s.estado_auditoria === 'FALLA',
  SIN_AUDITORIA: (s) => s.estado_auditoria === 'SIN_AUDITORIA',
};

const getStationSearchFields = (s: DashboardStationSummary) => [
  s.descripcion,
  s.id_activo,
  s.area,
  s.planta,
];

export const OperationalDashboardView: React.FC<OperationalDashboardViewProps> = ({
  stations,
  analyticalRecords = [],
  reportExportPolicy = DEFAULT_EXPORT_POLICY,
  nextConsecutiveId = 'ESD-0003',
  prescriptiveRecommendations = [],
  predictiveRisks = [],
  onSelectStation,
  onStartInspection,
  onExportSegmentedReport,
  onActionRecommendation,
  onDismissRecommendation,
}) => {
  const [activeTab, setActiveTab] = useState<'operativa' | 'bi'>('operativa');
  const [drawerStation, setDrawerStation] = useState<DashboardStationSummary | null>(null);
  const [paretoSlice, setParetoSlice] = useState<ParetoSliceKey>('ESTACION');
  const [heatmapMode, setHeatmapMode] = useState<HeatmapModeKey>('ZONA_FECHA');
  const [drillDown, setDrillDown] = useState<DrillDownFilter | null>(null);

  const {
    paretoBars,
    heatmapMatrix,
    drillDownRecords,
    makeParetoDrillFilter,
    makeHeatmapDrillFilter,
  } = useBiAnalytics(analyticalRecords, paretoSlice, heatmapMode, drillDown);

  const openStationDrawer = useCallback(
    (st: DashboardStationSummary) => {
      setDrawerStation(st);
      onSelectStation(st);
    },
    [onSelectStation]
  );

  const handleParetoDrill = useCallback(
    (barKey: string) => setDrillDown(makeParetoDrillFilter(barKey)),
    [makeParetoDrillFilter]
  );

  const handleHeatmapDrill = useCallback(
    (row: string, col: string) => setDrillDown(makeHeatmapDrillFilter(row, col)),
    [makeHeatmapDrillFilter]
  );

  const stationById = useMemo(
    () => new Map(stations.map((s) => [s.id_activo, s])),
    [stations]
  );

  return (
    <div className="mwg-module-scope space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--token-text-secondary)]">
          <span className="font-semibold text-[var(--token-text-primary)]">
            Centro de Control ESD
          </span>
          <span aria-hidden="true" className="text-[var(--token-border-strong)]">·</span>
          <span>
            Consecutivo:{' '}
            <strong className="font-mono text-[var(--token-text-primary)]">
              {nextConsecutiveId}
            </strong>
          </span>
          <span aria-hidden="true" className="text-[var(--token-border-strong)]">·</span>
          <span className="tabular-nums">{stations.length} estaciones</span>
        </div>

        <div
          className="inline-flex items-center bg-[var(--token-surface-subtle)] p-0.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)] self-start sm:self-auto"
          role="tablist"
          aria-label="Modo del Centro de Control"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'operativa'}
            onClick={() => setActiveTab('operativa')}
            className={`px-3 py-1 rounded-[var(--token-radius-sm)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'operativa'
                ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
            }`}
          >
            <BrandIcon name="layers" size={13} />
            <span>Visión Operativa</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bi'}
            onClick={() => setActiveTab('bi')}
            className={`px-3 py-1 rounded-[var(--token-radius-sm)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'bi'
                ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
            }`}
          >
            <BrandIcon name="barChart" size={13} />
            <span>Inteligencia BI</span>
          </button>
        </div>
      </div>

      {activeTab === 'operativa' && (
        <ModuleCollectionScaffold
          containerClassName="space-y-4"
          items={stations}
          predicates={DASHBOARD_PREDICATES}
          kpiCards={DASHBOARD_KPI_CARDS}
          kpiLabels={KPI_LABELS}
          defaultTitle="Estaciones Monitoreadas"
          subtitle="Haz clic sobre cualquier estación para abrir su expediente técnico y telemetría."
          searchPlaceholder="Buscar estación, ID, área..."
          getSearchableFields={getStationSearchFields}
          renderBetweenKpisAndHeader={
            <>
              {prescriptiveRecommendations.length > 0 && (
                <PrescriptiveRecommendationBanner
                  recommendations={prescriptiveRecommendations}
                  onAction={onActionRecommendation}
                  onDismiss={onDismissRecommendation}
                />
              )}
              <DashboardPredictiveBanner predictiveRisks={predictiveRisks} />
            </>
          }
          renderDisclosureContent={({ hasFilter, searchQuery, clearAll }) => (
            <Card className="p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--token-text-secondary)]">
                <span>
                  Usa los micro-KPIs superiores o el buscador instantáneo para filtrar por estado normativo, planta o área EPA.
                </span>
                {(hasFilter || searchQuery) && (
                  <button
                    type="button"
                    onClick={clearAll}
                    className="px-2.5 py-1 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)] hover:bg-[var(--token-surface-subtle)] text-xs font-medium cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </Card>
          )}
          renderContent={({ visibleItems, layout }) =>
            visibleItems.length === 0 ? (
              <Card className="p-8 text-center">
                <p className="text-sm font-medium text-[var(--token-text-secondary)]">
                  No existen estaciones en esta categoría.
                </p>
              </Card>
            ) : layout === 'grid' ? (
              <div className="mwg-subgrid-cards">
                {visibleItems.map((st) => (
                  <button
                    key={st.id_activo}
                    type="button"
                    onClick={() => openStationDrawer(st)}
                    title={`Abrir expediente técnico de ${st.id_activo}`}
                    className="mwg-subgrid-item group text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--token-border-focus)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[st.estado_auditoria]}`} />
                        <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)] truncate">
                          {st.descripcion}
                        </span>
                      </div>
                      <span className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs tabular-nums shrink-0">
                        {st.id_activo}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--token-text-muted)] truncate">
                      {st.area} · {st.planta} · {st.protocolo || 'ANSI/ESD S20.20'}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--token-border-subtle)]">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_BADGE[st.estado_auditoria]}`}>
                        {st.estado_auditoria}
                      </span>
                      <span className="text-xs font-mono text-[var(--token-text-secondary)] tabular-nums inline-flex items-center gap-1">
                        <span>{st.ultima_lectura || 'Sin lectura'}</span>
                        <BrandIcon name="chevronRight" size={12} className="text-[var(--token-text-muted)] group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
                {visibleItems.map((st) => (
                  <button
                    key={st.id_activo}
                    type="button"
                    onClick={() => openStationDrawer(st)}
                    title={`Abrir expediente técnico y telemetría de ${st.id_activo}`}
                    className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--token-surface-hover)] transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--token-border-focus)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[st.estado_auditoria]}`} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)] truncate">
                            {st.descripcion}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs tabular-nums">
                            {st.id_activo}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--token-text-muted)] truncate mt-0.5">
                          {st.area} · {st.planta} · {st.protocolo || 'ANSI/ESD S20.20'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-xs font-mono text-[var(--token-text-secondary)] tabular-nums">
                        {st.ultima_lectura || 'Sin lectura'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_BADGE[st.estado_auditoria]}`}>
                        {st.estado_auditoria}
                      </span>
                      <BrandIcon name="chevronRight" size={13} className="text-[var(--token-text-muted)] group-hover:text-[var(--token-text-primary)] group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </button>
                ))}
              </Card>
            )
          }
        />
      )}

      {activeTab === 'bi' && (
        <DashboardBiTab
          analyticalRecords={analyticalRecords}
          paretoSlice={paretoSlice}
          onParetoSliceChange={setParetoSlice}
          paretoBars={paretoBars}
          onDrillDownBar={handleParetoDrill}
          heatmapMode={heatmapMode}
          onHeatmapModeChange={setHeatmapMode}
          heatmapMatrix={heatmapMatrix}
          onDrillDownCell={handleHeatmapDrill}
          drillDown={drillDown}
          onClearDrillDown={() => setDrillDown(null)}
          drillDownRecords={drillDownRecords}
          stationById={stationById}
          onOpenStation={openStationDrawer}
        />
      )}

      <StationInspectorDrawer
        station={drawerStation}
        reportExportPolicy={reportExportPolicy}
        onClose={() => setDrawerStation(null)}
        onStartInspection={onStartInspection}
        onExportSegmentedReport={onExportSegmentedReport}
      />
    </div>
  );
};
