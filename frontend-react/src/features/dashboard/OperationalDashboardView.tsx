import React, { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { EsdAssetIcon, getEsdAssetCategoryMeta } from '../../shared/ui/EsdAssetIcon';
import {
  ModuleCollectionScaffold,
  type KpiCardDescriptor,
} from '../../shared/ui/ModuleCollectionScaffold';
import type {
  CapaTicketDto,
  DashboardAuditRecordDto,
  FloorplanConfigPayload,
  HeatmapModeKey,
  InspectionExecutionMode,
  ParetoSliceKey,
  PlantShiftDto,
  PredictiveAssetRisk,
  PrescriptiveRecommendation,
  ReportExportPolicy,
  SegmentedStationExportRequest,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import type { BiBuilderConfig } from './components/BiBuilderDrawer';
import { DashboardBiTab } from './components/DashboardBiTab';
import { DashboardPredictiveBanner } from './components/DashboardPredictiveBanner';
import { FloorplanCad2DTab } from './components/FloorplanCad2DTab';
import { HotspotsLiveTab } from './components/HotspotsLiveTab';
import { PrescriptiveRecommendationBanner } from './components/PrescriptiveRecommendationBanner';
import { StationInspectorDrawer } from './components/StationInspectorDrawer';
import {
  StripeOperationalAnalytics,
  type StripeKpiFilterKey,
} from './components/StripeOperationalCharts';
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

type DashboardTabKey = 'operativa' | 'hotspots' | 'cad' | 'bi';

export interface OperationalDashboardViewProps {
  stations: Array<
    DashboardStationSummary & {
      id_planta?: string;
      id_area?: string;
      coord_x?: number | null;
      coord_y?: number | null;
    }
  >;
  analyticalRecords?: AnalyticalAuditRecord[];
  rawAudits?: DashboardAuditRecordDto[];
  rawTickets?: CapaTicketDto[];
  plants?: WorkspacePlantCatalogItem[];
  areas?: WorkspaceAreaCatalogItem[];
  plantShifts?: PlantShiftDto[];
  reportExportPolicy?: ReportExportPolicy;
  nextConsecutiveId?: string;
  prescriptiveRecommendations?: PrescriptiveRecommendation[];
  predictiveRisks?: PredictiveAssetRisk[];
  onSelectStation: (station: DashboardStationSummary) => void;
  onStartInspection?: (
    station: DashboardStationSummary,
    mode: InspectionExecutionMode
  ) => void;
  onSaveCoordinates?: (
    assetId: string,
    coordX: number,
    coordY: number,
    detectedAreaId?: string
  ) => Promise<void> | void;
  onSaveFloorplanConfig?: (
    idPlanta: string,
    config: FloorplanConfigPayload
  ) => Promise<void> | void;
  onSaveHotspotTheme?: (bgUrl: string) => Promise<void> | void;
  onPersistBiConfig?: (cfg: BiBuilderConfig) => Promise<void> | void;
  onQuickExportDataset?: (dataset: string, destination?: 'CSV_DOWNLOAD' | 'JSON_DOWNLOAD') => void;
  onNavigateDataHub?: () => void;
  onRefreshDashboard?: () => Promise<void> | void;
  onExportSegmentedReport?: (request: SegmentedStationExportRequest) => void;
  onActionRecommendation?: (rec: PrescriptiveRecommendation) => void;
  onDismissRecommendation?: (rec: PrescriptiveRecommendation) => void;
  onOpenAssetLifecycle?: (assetId: string) => void;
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
  SIN_AUDITORIA:
    'bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] border-[var(--token-border-subtle)]',
};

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

function resolveInitialTab(): DashboardTabKey {
  if (typeof window === 'undefined') return 'operativa';
  const param = new URLSearchParams(window.location.search).get('tab');
  if (param === 'hotspots' || param === 'cad' || param === 'bi' || param === 'operativa') {
    return param;
  }
  return 'operativa';
}

export const OperationalDashboardView: React.FC<OperationalDashboardViewProps> = ({
  stations,
  analyticalRecords = [],
  rawAudits = [],
  rawTickets = [],
  plants = [],
  areas = [],
  plantShifts = [],
  reportExportPolicy = DEFAULT_EXPORT_POLICY,
  nextConsecutiveId = 'ESD-0007',
  prescriptiveRecommendations = [],
  predictiveRisks = [],
  onSelectStation,
  onStartInspection,
  onSaveCoordinates,
  onSaveFloorplanConfig,
  onSaveHotspotTheme,
  onPersistBiConfig,
  onQuickExportDataset,
  onNavigateDataHub,
  onRefreshDashboard,
  onExportSegmentedReport,
  onActionRecommendation,
  onDismissRecommendation,
  onOpenAssetLifecycle,
}) => {
  const { brandingTheme } = useEnterpriseContext();
  const savedHotspotBgUrl = String(
    (brandingTheme?.ui as Record<string, unknown> | undefined)?.hotspot_bg_url || ''
  );
  const [activeTab, setActiveTab] = useState<DashboardTabKey>(resolveInitialTab);
  const [drawerStation, setDrawerStation] = useState<DashboardStationSummary | null>(null);
  const [paretoSlice, setParetoSlice] = useState<ParetoSliceKey>('ESTACION');
  const [heatmapMode, setHeatmapMode] = useState<HeatmapModeKey>('ZONA_FECHA');
  const [drillDown, setDrillDown] = useState<DrillDownFilter | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Filtros en cascada en Visión Operativa
  const [opPlantFilter, setOpPlantFilter] = useState<string>('TODAS');
  const [opAreaFilter, setOpAreaFilter] = useState<string>('TODAS');
  const [opProtocolFilter, setOpProtocolFilter] = useState<string>('TODOS');
  const [stripeKpiFilter, setStripeKpiFilter] = useState<StripeKpiFilterKey | null>(null);

  const predictiveRiskIds = useMemo(
    () =>
      new Set(
        predictiveRisks
          .filter((r) => r.probabilidad_falla_30d >= 0.35 || (r.dias_estimados_ttf !== null && r.dias_estimados_ttf <= 45))
          .map((r) => r.id_activo)
      ),
    [predictiveRisks]
  );

  const uniqueProtocols = useMemo(
    () => Array.from(new Set(stations.map((s) => s.protocolo || 'ANSI/ESD S20.20'))),
    [stations]
  );

  const cascadingAreasOp = useMemo(() => {
    if (opPlantFilter === 'TODAS') return areas;
    return areas.filter((ar) => ar.id_planta === opPlantFilter);
  }, [areas, opPlantFilter]);

  const baseScopedStationsOp = useMemo(() => {
    return stations.filter((s) => {
      if (opPlantFilter !== 'TODAS' && s.id_planta !== opPlantFilter) return false;
      if (opAreaFilter !== 'TODAS' && s.id_area !== opAreaFilter) return false;
      if (opProtocolFilter !== 'TODOS' && (s.protocolo || 'ANSI/ESD S20.20') !== opProtocolFilter) return false;
      return true;
    });
  }, [stations, opPlantFilter, opAreaFilter, opProtocolFilter]);

  const opFilteredStations = useMemo(() => {
    if (!stripeKpiFilter) return baseScopedStationsOp;
    return baseScopedStationsOp.filter((s) => {
      if (stripeKpiFilter === 'CUMPLIMIENTO') return s.estado_auditoria === 'CUMPLE';
      if (stripeKpiFilter === 'CAPA') return (s.tickets_abiertos || 0) > 0 || s.estado_auditoria === 'FALLA';
      if (stripeKpiFilter === 'CICLO') return s.estado_auditoria !== 'SIN_AUDITORIA';
      if (stripeKpiFilter === 'RUL') return predictiveRiskIds.has(s.id_activo) || s.estado_auditoria === 'POR_VENCER';
      return true;
    });
  }, [baseScopedStationsOp, stripeKpiFilter, predictiveRiskIds]);

  // Dynamic percentage subtitles on operational KPI cards
  const dashboardKpiCards = useMemo<ReadonlyArray<KpiCardDescriptor<DashboardKpiKey>>>(() => {
    const total = Math.max(1, opFilteredStations.length);
    const pct = (fn: (s: DashboardStationSummary) => boolean) =>
      Math.round((opFilteredStations.filter(fn).length / total) * 100);
    return [
      { key: 'CUMPLE', label: 'En Norma', subtitle: `${pct(DASHBOARD_PREDICATES.CUMPLE)}% dentro de S20.20`, icon: 'check', statusColor: 'emerald' },
      { key: 'POR_VENCER', label: 'Por Vencer', subtitle: `${pct(DASHBOARD_PREDICATES.POR_VENCER)}% recalibración ≤ 7d`, icon: 'clock', statusColor: 'amber' },
      { key: 'VENCIDO', label: 'Vencidas', subtitle: `${pct(DASHBOARD_PREDICATES.VENCIDO)}% vigencia expirada`, icon: 'alert', statusColor: 'rose' },
      { key: 'FALLA', label: 'Falla ESD', subtitle: `${pct(DASHBOARD_PREDICATES.FALLA)}% fuera de umbral ESD`, icon: 'flame', statusColor: 'rose' },
      { key: 'CAPA_OPEN', label: 'CAPA Abiertos', subtitle: `${opFilteredStations.filter(DASHBOARD_PREDICATES.CAPA_OPEN).length} estaciones bloqueadas`, icon: 'wrench', statusColor: 'blue' },
      { key: 'SIN_AUDITORIA', label: 'Sin Auditar', subtitle: `${pct(DASHBOARD_PREDICATES.SIN_AUDITORIA)}% pendientes de auditar`, icon: 'clipboardCheck', statusColor: 'gray' },
    ];
  }, [opFilteredStations]);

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

  const handleShareDeepLink = () => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('tab', activeTab);
    window.history.replaceState(null, '', url.toString());
    navigator.clipboard?.writeText(url.toString());
    toast.success('Enlace directo (Deep-Link) copiado', {
      description: `Vista compartible: ${activeTab.toUpperCase()}`,
    });
  };

  const handleRefresh = async () => {
    if (!onRefreshDashboard || refreshing) return;
    setRefreshing(true);
    try {
      await onRefreshDashboard();
      toast.success('Indicadores sincronizados');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="mwg-module-scope space-y-4">
      {/* CABECERA CON LAS 4 PESTAÑAS + COMPARTIR VISTA + REFRESCAR */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--token-text-secondary)]">
          <span className="font-bold text-sm text-[var(--token-text-primary)]">
            Centro de Control ESD
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white border border-[var(--token-border-subtle)] text-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>
              Próx. ID:{' '}
              <strong className="font-mono text-[var(--token-text-primary)]">{nextConsecutiveId}</strong>
            </span>
            <span className="text-slate-300">·</span>
            <span className="tabular-nums">
              Total: <strong className="text-[var(--token-text-primary)]">{stations.length}</strong>
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex flex-wrap items-center bg-[var(--token-surface-subtle)] p-0.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)]"
            role="tablist"
            aria-label="Modo del Centro de Control"
          >
            {([
              ['operativa', 'Visión Operativa', 'layers'],
              ['hotspots', 'Piso en Vivo (Hotspots)', 'sparkles'],
              ['cad', 'Plano CAD 2D/3D', 'globe'],
              ['bi', 'Inteligencia BI', 'barChart'],
            ] as const).map(([key, label, icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                className={`px-3 py-1 rounded-[var(--token-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === key
                    ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                    : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
                }`}
              >
                <BrandIcon name={icon} size={13} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleShareDeepLink}
            title="Copiar enlace directo a esta vista"
            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>🔗 Compartir Vista</span>
          </button>

          {onRefreshDashboard && (
            <button
              type="button"
              disabled={refreshing}
              onClick={handleRefresh}
              title="Actualizar indicadores"
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              {refreshing ? '…' : '⟳'}
            </button>
          )}
        </div>
      </div>

      {/* PESTAÑA 1: VISIÓN OPERATIVA (STRIPE ANALYTICS + TABLA FILTRADA EN VIVO) */}
      {activeTab === 'operativa' && (() => {
        const scopedIds = new Set(baseScopedStationsOp.map((s) => s.id_activo));
        const scopedAnalytics = analyticalRecords.filter((r) => scopedIds.has(r.id_activo));
        const scopedTickets = rawTickets.filter((t) => scopedIds.has(t.id_activo));
        const scopedRisks = predictiveRisks.filter((r) => scopedIds.has(r.id_activo));
        return (
        <div className="space-y-4 w-full">
          <StripeOperationalAnalytics
            stations={baseScopedStationsOp}
            analyticalRecords={scopedAnalytics}
            rawTickets={scopedTickets}
            plantShifts={plantShifts}
            predictiveRisks={scopedRisks}
            activeKpiFilter={stripeKpiFilter}
            onToggleKpiFilter={(k) => setStripeKpiFilter((prev) => (prev === k ? null : k))}
          />

          {stripeKpiFilter && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-sky-50 border border-sky-200 text-xs">
              <span className="font-bold text-[#0f4c81]">
                Filtro KPI activo: {stripeKpiFilter} ({opFilteredStations.length} estaciones mostradas)
              </span>
              <button
                type="button"
                onClick={() => setStripeKpiFilter(null)}
                className="px-2.5 py-1 rounded-md bg-white border border-sky-200 font-bold text-[#0f4c81] hover:bg-sky-100 cursor-pointer"
              >
                Mostrar todas
              </button>
            </div>
          )}

          <ModuleCollectionScaffold
            containerClassName="space-y-4"
            items={opFilteredStations}
          predicates={DASHBOARD_PREDICATES}
          kpiCards={dashboardKpiCards}
          kpiLabels={KPI_LABELS}
          defaultTitle="Monitoreo Operativo de Estaciones"
          subtitle="Haz clic sobre cualquier estación para abrir su expediente técnico, lecturas y exportación."
          disclosureTitle="Filtros y Exportación"
          searchPlaceholder="Buscar ID, estación, área..."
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
            <Card className="p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Planta Industrial</label>
                  <EnterpriseSelect
                    value={opPlantFilter}
                    onChange={(v) => {
                      setOpPlantFilter(v);
                      setOpAreaFilter('TODAS');
                    }}
                    options={[
                      { value: 'TODAS', label: `Todas las Plantas (${plants.length})` },
                      ...plants.map((pl) => ({ value: pl.id_planta, label: pl.nombre_planta, meta: pl.id_planta })),
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Área / Cuadrante EPA</label>
                  <EnterpriseSelect
                    value={opAreaFilter}
                    onChange={(v) => setOpAreaFilter(v)}
                    options={[
                      { value: 'TODAS', label: `Todas las Áreas (${cascadingAreasOp.length})` },
                      ...cascadingAreasOp.map((ar) => ({ value: ar.id_area, label: ar.nombre_area })),
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Protocolo Normativo</label>
                  <EnterpriseSelect
                    value={opProtocolFilter}
                    onChange={(v) => setOpProtocolFilter(v)}
                    options={[
                      { value: 'TODOS', label: 'Todos los Protocolos' },
                      ...uniqueProtocols.map((p) => ({ value: p, label: p })),
                    ]}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {onQuickExportDataset && (
                    <>
                      <button
                        type="button"
                        onClick={() => onQuickExportDataset('ASSETS_INVENTORY', 'CSV_DOWNLOAD')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                      >
                        Exportar Censo CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickExportDataset('MASTER_EAV_PIVOT', 'CSV_DOWNLOAD')}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                      >
                        Exportar Auditorías S20.20
                      </button>
                    </>
                  )}
                </div>
                {(hasFilter || searchQuery || opPlantFilter !== 'TODAS' || opAreaFilter !== 'TODAS' || opProtocolFilter !== 'TODOS') && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpPlantFilter('TODAS');
                      setOpAreaFilter('TODAS');
                      setOpProtocolFilter('TODOS');
                      clearAll();
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                  >
                    Limpiar todos los filtros
                  </button>
                )}
              </div>
            </Card>
          )}
          renderContent={({ visibleItems, layout }) =>
            visibleItems.length === 0 ? (
              <Card className="p-8 text-center">
                <p className="text-sm font-medium text-[var(--token-text-secondary)]">
                  No se encontraron estaciones para este filtro.
                </p>
              </Card>
            ) : layout === 'grid' ? (
              <div className="mwg-subgrid-cards">
                {visibleItems.map((st) => {
                  const catMeta = getEsdAssetCategoryMeta(st.tipo_activo, st.descripcion);
                  return (
                  <button
                    key={st.id_activo}
                    type="button"
                    onClick={() => openStationDrawer(st)}
                    title={`Abrir expediente técnico de ${st.id_activo} (${catMeta.label})`}
                    className="mwg-subgrid-item group text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--token-border-focus)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${catMeta.accentBg} ${catMeta.accentText}`}>
                          <EsdAssetIcon tipoActivo={st.tipo_activo} descripcion={st.descripcion} size={15} />
                        </span>
                        <div className="min-w-0">
                          <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)] truncate block">
                            {st.descripcion}
                          </span>
                          <span className="text-[10px] font-semibold text-[var(--token-text-muted)]">
                            {catMeta.shortLabel}
                          </span>
                        </div>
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
                  );
                })}
              </div>
            ) : (
              <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
                {visibleItems.map((st) => {
                  const catMeta = getEsdAssetCategoryMeta(st.tipo_activo, st.descripcion);
                  return (
                  <button
                    key={st.id_activo}
                    type="button"
                    onClick={() => openStationDrawer(st)}
                    title={`Abrir expediente técnico y telemetría de ${st.id_activo} (${catMeta.label})`}
                    className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--token-surface-hover)] transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--token-border-focus)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <span className={`w-8 h-8 rounded-lg border flex items-center justify-center ${catMeta.accentBg} ${catMeta.accentText}`}>
                          <EsdAssetIcon tipoActivo={st.tipo_activo} descripcion={st.descripcion} size={16} />
                        </span>
                        <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${STATUS_DOT[st.estado_auditoria]}`} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)] truncate">
                            {st.descripcion}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs tabular-nums">
                            {st.id_activo}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${catMeta.accentBg} ${catMeta.accentText}`}>
                            {catMeta.shortLabel}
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
                  );
                })}
              </Card>
            )
          }
          />
        </div>
        );
      })()}

      {/* PESTAÑA 2: PISO EN VIVO (HOTSPOTS) */}
      {activeTab === 'hotspots' && (
        <HotspotsLiveTab
          stations={stations}
          plantShifts={plantShifts}
          plantBadge={(plants[0]?.nombre_planta || 'AZTECA').split('·')[0].replace(/planta/i, '').trim().toUpperCase() || 'AZTECA'}
          initialBackgroundUrl={savedHotspotBgUrl || undefined}
          onOpenStation={openStationDrawer}
          onSaveCoordinates={onSaveCoordinates}
          onSaveHotspotTheme={onSaveHotspotTheme}
        />
      )}

      {/* PESTAÑA 3: PLANO CAD 2D / 3D ISOMÉTRICO */}
      {activeTab === 'cad' && (
        <FloorplanCad2DTab
          stations={stations}
          plants={plants}
          areas={areas}
          onSelectStation={openStationDrawer}
          onSaveCoordinates={onSaveCoordinates}
          onSaveFloorplanConfig={onSaveFloorplanConfig}
        />
      )}

      {/* PESTAÑA 4: INTELIGENCIA BI EXPERTA + CONSTRUCTOR BI */}
      {activeTab === 'bi' && (
        <DashboardBiTab
          analyticalRecords={analyticalRecords}
          stations={stations}
          rawAudits={rawAudits}
          rawTickets={rawTickets}
          plants={plants}
          plantShifts={plantShifts}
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
          onQuickExportDataset={onQuickExportDataset}
          onNavigateDataHub={onNavigateDataHub}
          onPersistBiConfig={onPersistBiConfig}
        />
      )}

      <StationInspectorDrawer
        station={drawerStation}
        stationAudits={
          drawerStation ? rawAudits.filter((a) => a.id_activo === drawerStation.id_activo) : []
        }
        stationTickets={
          drawerStation ? rawTickets.filter((t) => t.id_activo === drawerStation.id_activo) : []
        }
        reportExportPolicy={reportExportPolicy}
        onClose={() => setDrawerStation(null)}
        onStartInspection={onStartInspection}
        onExportSegmentedReport={onExportSegmentedReport}
        onOpenAssetLifecycle={onOpenAssetLifecycle}
      />
    </div>
  );
};
