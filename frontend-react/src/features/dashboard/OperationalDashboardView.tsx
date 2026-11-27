import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveFilterChip,
  BrandIcon,
  Card,
  DisclosureSection,
  DisclosureTrigger,
  KpiGrid,
  MetricCard,
  ModuleCollectionHeader,
  ViewToggle,
  useKpiFilter,
} from '../../shared/ui/EnterpriseDesignSystem';
import type {
  HeatmapModeKey,
  InspectionExecutionMode,
  ParetoSliceKey,
  PredictiveAssetRisk,
  PrescriptiveRecommendation,
  ReportExportPolicy,
  SegmentedStationExportRequest,
} from '../../core/types/domain';
import { HeatmapWidget } from './components/HeatmapWidget';
import { ParetoWidget } from './components/ParetoWidget';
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
  const [layout, setLayout] = useState<'list' | 'grid'>('list');
  const [showFilters, setShowFilters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerStation, setDrawerStation] = useState<DashboardStationSummary | null>(null);

  const [paretoSlice, setParetoSlice] = useState<ParetoSliceKey>('ESTACION');
  const [heatmapMode, setHeatmapMode] = useState<HeatmapModeKey>('ZONA_FECHA');
  const [drillDown, setDrillDown] = useState<DrillDownFilter | null>(null);

  const drillDownTableRef = useRef<HTMLDivElement | null>(null);

  const predicates = useMemo<
    Record<DashboardKpiKey, (item: DashboardStationSummary) => boolean>
  >(
    () => ({
      CUMPLE: (s) => s.estado_auditoria === 'CUMPLE',
      POR_VENCER: (s) => s.estado_auditoria === 'POR_VENCER',
      VENCIDO: (s) => s.estado_auditoria === 'VENCIDO',
      FALLA: (s) => s.estado_auditoria === 'FALLA',
      CAPA_OPEN: (s) =>
        (s.tickets_abiertos || 0) > 0 || s.estado_auditoria === 'FALLA',
      SIN_AUDITORIA: (s) => s.estado_auditoria === 'SIN_AUDITORIA',
    }),
    []
  );

  const { activeFilter, toggleFilter, clearFilter, filteredItems, counts } =
    useKpiFilter<DashboardStationSummary, DashboardKpiKey>(stations, predicates);

  const visibleStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return filteredItems;
    return filteredItems.filter(
      (s) =>
        s.descripcion.toLowerCase().includes(q) ||
        s.id_activo.toLowerCase().includes(q) ||
        s.area.toLowerCase().includes(q) ||
        s.planta.toLowerCase().includes(q)
    );
  }, [filteredItems, searchQuery]);

  const {
    paretoBars,
    heatmapMatrix,
    drillDownRecords,
    makeParetoDrillFilter,
    makeHeatmapDrillFilter,
  } = useBiAnalytics(analyticalRecords, paretoSlice, heatmapMode, drillDown);

  // Scroll declarativo en frame siguiente cuando cambia el filtro de drill-down (sin setTimeout)
  useEffect(() => {
    if (!drillDown || activeTab !== 'bi') return;
    const rafId = window.requestAnimationFrame(() => {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      drillDownTableRef.current?.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'start',
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [drillDown, activeTab]);

  const openStationDrawer = useCallback(
    (st: DashboardStationSummary) => {
      setDrawerStation(st);
      onSelectStation(st);
    },
    [onSelectStation]
  );

  const handleParetoDrill = useCallback(
    (barKey: string) => {
      setDrillDown(makeParetoDrillFilter(barKey));
    },
    [makeParetoDrillFilter]
  );

  const handleHeatmapDrill = useCallback(
    (row: string, col: string) => {
      setDrillDown(makeHeatmapDrillFilter(row, col));
    },
    [makeHeatmapDrillFilter]
  );

  const hasFilter = activeFilter !== null;
  const stationById = useMemo(
    () => new Map(stations.map((s) => [s.id_activo, s])),
    [stations]
  );

  return (
    <div className="mwg-module-scope space-y-4">
      {/* Cabecera Corporativa + Navegación Operativa / BI */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--token-text-secondary)]">
          <span className="font-semibold text-[var(--token-text-primary)]">
            Centro de Control ESD
          </span>
          <span aria-hidden="true" className="text-[var(--token-border-strong)]">
            ·
          </span>
          <span>
            Consecutivo:{' '}
            <strong className="font-mono text-[var(--token-text-primary)]">
              {nextConsecutiveId}
            </strong>
          </span>
          <span aria-hidden="true" className="text-[var(--token-border-strong)]">
            ·
          </span>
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

      {/* ================================================================= */}
      {/* TAB 1: VISIÓN OPERATIVA (KPIs @container + Zero-Redundancy Drawer)*/}
      {/* ================================================================= */}
      {activeTab === 'operativa' && (
        <div className="space-y-4">
          <KpiGrid count={6}>
            <MetricCard
              label="En Norma"
              value={counts.CUMPLE}
              subtitle="Vigencia ANSI/ESD S20.20"
              icon="check"
              statusColor="emerald"
              active={activeFilter === 'CUMPLE'}
              dimmed={hasFilter && activeFilter !== 'CUMPLE'}
              onClick={() => toggleFilter('CUMPLE')}
            />
            <MetricCard
              label="Por Vencer"
              value={counts.POR_VENCER}
              subtitle="Recalibración preventiva"
              icon="clock"
              statusColor="amber"
              active={activeFilter === 'POR_VENCER'}
              dimmed={hasFilter && activeFilter !== 'POR_VENCER'}
              onClick={() => toggleFilter('POR_VENCER')}
            />
            <MetricCard
              label="Vencidas"
              value={counts.VENCIDO}
              subtitle="Certificación expirada"
              icon="alert"
              statusColor="rose"
              active={activeFilter === 'VENCIDO'}
              dimmed={hasFilter && activeFilter !== 'VENCIDO'}
              onClick={() => toggleFilter('VENCIDO')}
            />
            <MetricCard
              label="Falla ESD"
              value={counts.FALLA}
              subtitle="Fuera de parámetros"
              icon="flame"
              statusColor="rose"
              active={activeFilter === 'FALLA'}
              dimmed={hasFilter && activeFilter !== 'FALLA'}
              onClick={() => toggleFilter('FALLA')}
            />
            <MetricCard
              label="CAPA Abiertos"
              value={counts.CAPA_OPEN}
              subtitle="Correctivos pendientes"
              icon="wrench"
              statusColor="blue"
              active={activeFilter === 'CAPA_OPEN'}
              dimmed={hasFilter && activeFilter !== 'CAPA_OPEN'}
              onClick={() => toggleFilter('CAPA_OPEN')}
            />
            <MetricCard
              label="Sin Auditar"
              value={counts.SIN_AUDITORIA}
              subtitle="Pendientes de alta"
              icon="clipboardCheck"
              statusColor="gray"
              active={activeFilter === 'SIN_AUDITORIA'}
              dimmed={hasFilter && activeFilter !== 'SIN_AUDITORIA'}
              onClick={() => toggleFilter('SIN_AUDITORIA')}
            />
          </KpiGrid>

          {prescriptiveRecommendations.length > 0 && (
            <PrescriptiveRecommendationBanner
              recommendations={prescriptiveRecommendations}
              onAction={onActionRecommendation}
              onDismiss={onDismissRecommendation}
            />
          )}

          {predictiveRisks.length > 0 && (
            <Card className="p-3 bg-[var(--token-surface-elevated)]">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
                <div className="flex items-center gap-1.5">
                  <BrandIcon
                    name="activity"
                    size={14}
                    className="text-amber-600"
                  />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--token-text-primary)]">
                    Alertas Predictivas de Deriva log10 ({predictiveRisks.length})
                  </span>
                </div>
                <span className="text-[10px] text-[var(--token-text-muted)]">
                  Tendencia regresiva antes de cruce normativo
                </span>
              </div>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {predictiveRisks.slice(0, 6).map((risk) => (
                  <div
                    key={`${risk.id_activo}-${risk.id_pregunta}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--token-text-primary)] truncate">
                        {risk.descripcion || risk.id_activo}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--token-text-muted)]">
                        log10={risk.ultima_lectura_log10.toFixed(2)} · Prob.{' '}
                        {Math.round(risk.probabilidad_falla_30d * 100)}%
                      </div>
                    </div>
                    <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 tabular-nums">
                      {risk.dias_estimados_ttf !== null
                        ? `TTF ${risk.dias_estimados_ttf}d`
                        : risk.nivel_riesgo}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <ModuleCollectionHeader
            title={activeFilter ? KPI_LABELS[activeFilter] : 'Estaciones Monitoreadas'}
            subtitle="Haz clic sobre cualquier estación para abrir su expediente técnico y telemetría."
            statusDotColor={hasFilter ? 'bg-[var(--token-brand-primary)]' : 'bg-emerald-500'}
            countLabel={`${visibleStations.length} de ${stations.length}`}
            filterChip={
              activeFilter ? (
                <ActiveFilterChip label="Quitar filtro" onClear={clearFilter} />
              ) : null
            }
            disclosureTrigger={
              <DisclosureTrigger
                expanded={showFilters}
                onClick={() => setShowFilters((p) => !p)}
                label="Filtros"
              />
            }
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Buscar estación, ID, área..."
            viewToggle={<ViewToggle mode={layout} onChange={setLayout} />}
          />

          <DisclosureSection expanded={showFilters}>
            <Card className="p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--token-text-secondary)]">
                <span>
                  Usa los micro-KPIs superiores o el buscador instantáneo para filtrar por estado normativo, planta o área EPA.
                </span>
                {(hasFilter || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      clearFilter();
                      setSearchQuery('');
                    }}
                    className="px-2.5 py-1 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)] hover:bg-[var(--token-surface-subtle)] text-xs font-medium cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </Card>
          </DisclosureSection>

          {visibleStations.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium text-[var(--token-text-secondary)]">
                No existen estaciones en esta categoría.
              </p>
            </Card>
          ) : layout === 'grid' ? (
            <div className="mwg-subgrid-cards">
              {visibleStations.map((st) => (
                <button
                  key={st.id_activo}
                  type="button"
                  onClick={() => openStationDrawer(st)}
                  title={`Abrir expediente técnico de ${st.id_activo}`}
                  className="mwg-subgrid-item group text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--token-border-focus)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[st.estado_auditoria]}`}
                      />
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
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_BADGE[st.estado_auditoria]}`}
                    >
                      {st.estado_auditoria}
                    </span>
                    <span className="text-xs font-mono text-[var(--token-text-secondary)] tabular-nums inline-flex items-center gap-1">
                      <span>{st.ultima_lectura || 'Sin lectura'}</span>
                      <BrandIcon
                        name="chevronRight"
                        size={12}
                        className="text-[var(--token-text-muted)] group-hover:translate-x-0.5 transition-transform"
                      />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
              {visibleStations.map((st) => (
                <button
                  key={st.id_activo}
                  type="button"
                  onClick={() => openStationDrawer(st)}
                  title={`Abrir expediente técnico y telemetría de ${st.id_activo}`}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--token-surface-hover)] transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--token-border-focus)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[st.estado_auditoria]}`}
                    />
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
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_BADGE[st.estado_auditoria]}`}
                    >
                      {st.estado_auditoria}
                    </span>
                    <BrandIcon
                      name="chevronRight"
                      size={13}
                      className="text-[var(--token-text-muted)] group-hover:text-[var(--token-text-primary)] group-hover:translate-x-0.5 transition-transform"
                    />
                  </div>
                </button>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: INTELIGENCIA BI (Pareto 4 Vistas + Heatmap + Drill-down)   */}
      {/* ================================================================= */}
      {activeTab === 'bi' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ParetoWidget
              paretoSlice={paretoSlice}
              onSliceChange={setParetoSlice}
              paretoBars={paretoBars}
              onDrillDownBar={handleParetoDrill}
            />
            <HeatmapWidget
              heatmapMode={heatmapMode}
              onModeChange={setHeatmapMode}
              matrix={heatmapMatrix}
              onDrillDownCell={handleHeatmapDrill}
            />
          </div>

          <div ref={drillDownTableRef} className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-[var(--token-text-primary)]">
                  Registros de Trazabilidad Analítica
                </h3>
                <span className="px-2 py-0.5 rounded-[var(--token-radius-md)] text-xs font-semibold bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] tabular-nums">
                  {drillDownRecords.length} de {analyticalRecords.length}
                </span>
                {drillDown && (
                  <ActiveFilterChip
                    label={drillDown.label}
                    onClear={() => setDrillDown(null)}
                  />
                )}
              </div>
              <span className="text-xs text-[var(--token-text-muted)]">
                Clic en una fila para inspeccionar el activo
              </span>
            </div>

            {drillDownRecords.length === 0 ? (
              <Card className="p-8 text-center">
                <p className="text-sm text-[var(--token-text-muted)]">
                  Sin registros analíticos coincidentes con la selección.
                </p>
              </Card>
            ) : (
              <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
                {drillDownRecords.map((rec) => {
                  const matchedStation = stationById.get(rec.id_activo);
                  const canOpen = Boolean(matchedStation);
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      disabled={!canOpen}
                      onClick={() => matchedStation && openStationDrawer(matchedStation)}
                      className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                        canOpen
                          ? 'hover:bg-[var(--token-surface-hover)] cursor-pointer'
                          : 'opacity-75 cursor-default'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-[var(--token-text-primary)]">
                            {rec.id_activo}
                          </span>
                          <span className="text-xs font-semibold text-[var(--token-text-primary)] truncate">
                            {rec.descripcion_activo}
                          </span>
                          <span className="text-[11px] text-[var(--token-text-muted)]">
                            {rec.planta} · {rec.area} · {rec.turno}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                          {rec.motivo} · Auditor: {rec.auditor} · {rec.fecha.slice(0, 10)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono text-[var(--token-text-muted)] tabular-nums">
                          {rec.minutos_ciclo} min
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                            rec.dictamen === 'CUMPLE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {rec.dictamen}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Off-Canvas Drawer Nativo (<dialog>.showModal() + Popover API) */}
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
