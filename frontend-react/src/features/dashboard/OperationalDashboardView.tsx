import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import { AnchoredPopover, BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { ReportExportMenuContent } from '../../shared/ui/ReportExportMenuContent';
import {
  EsdAssetIcon,
  getEsdAssetCategoryMeta,
} from '../../shared/ui/EsdAssetIcon';
import {
  exportOperationalReport,
  type OperationalExportFormat,
} from '../../shared/utils/multiFormatReportExporter';
import {
  applyExecutiveFilters,
  buildAppliedFilterChips,
  INITIAL_EXECUTIVE_FILTERS,
  type ExecutiveAnalyticsFilters,
} from '../../shared/analytics/analyticsFilterModel';
import {
  StickyAnalyticsFilterBar,
  type ExecutiveExportAction,
} from '../../shared/analytics/StickyAnalyticsFilterBar';
import { ExecutiveAnalyticsSuite } from '../../shared/analytics/ExecutiveAnalyticsSuite';
import type { ChartCaptureRegistry } from '../../shared/analytics/HighResEChartCard';
import { exportExecutiveAnalysis } from '../../shared/analytics/executiveAnalyticsExporter';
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
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  ParetoSliceKey,
  PlantShiftDto,
  PredictiveAssetRisk,
  PrescriptiveRecommendation,
  ReportExportPolicy,
  SegmentedStationExportRequest,
  TenantWorkTeamDto,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import type { BiBuilderConfig } from './components/BiBuilderDrawer';
import { DashboardBiTab } from './components/DashboardBiTab';
import { DashboardPredictiveBanner } from './components/DashboardPredictiveBanner';
import { FloorplanCad2DTab } from './components/FloorplanCad2DTab';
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

type DashboardTabKey = 'operativa' | 'piso_vivo' | 'bi';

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
  orgNodes?: OrgHierarchyNodeDto[];
  orgLevelLabels?: OrgHierarchyLevelLabelsConfig;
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
  ALL: () => true,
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
  if (param === 'piso_vivo' || param === 'hotspots' || param === 'cad') {
    return 'piso_vivo';
  }
  if (param === 'bi' || param === 'operativa') {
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
  orgNodes = [],
  orgLevelLabels,
  plantShifts = [],
  reportExportPolicy = DEFAULT_EXPORT_POLICY,
  nextConsecutiveId = 'ESD-0007',
  prescriptiveRecommendations = [],
  predictiveRisks = [],
  onSelectStation,
  onStartInspection,
  onSaveCoordinates,
  onSaveFloorplanConfig,
  onPersistBiConfig,
  onQuickExportDataset,
  onNavigateDataHub,
  onRefreshDashboard,
  onExportSegmentedReport,
  onActionRecommendation,
  onDismissRecommendation,
  onOpenAssetLifecycle,
}) => {
  const { repositories } = useEnterpriseContext();
  const [activeTab, setActiveTab] = useState<DashboardTabKey>(resolveInitialTab);
  const [drawerStation, setDrawerStation] = useState<DashboardStationSummary | null>(null);
  const [paretoSlice, setParetoSlice] = useState<ParetoSliceKey>('ESTACION');
  const [heatmapMode, setHeatmapMode] = useState<HeatmapModeKey>('ZONA_FECHA');
  const [drillDown, setDrillDown] = useState<DrillDownFilter | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [workTeams, setWorkTeams] = useState<TenantWorkTeamDto[]>([]);
  const [executiveFilters, setExecutiveFilters] =
    useState<ExecutiveAnalyticsFilters>(INITIAL_EXECUTIVE_FILTERS);
  const [exportingAnalysis, setExportingAnalysis] = useState(false);
  const chartCaptureRegistryRef = useRef<ChartCaptureRegistry>(new Map());

  const [showPredictiveAlerts, setShowPredictiveAlerts] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem('esd_control_predictive_expanded') !== '0';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    let active = true;
    repositories.iamOrg
      ?.getOverview()
      .then((res) => {
        if (active && res?.success && Array.isArray(res.work_teams)) {
          setWorkTeams(res.work_teams);
        }
      })
      .catch(() => {
        // Fallback automático a disciplinas predeterminadas
      });
    return () => {
      active = false;
    };
  }, [repositories]);

  const togglePredictiveAlerts = () => {
    setShowPredictiveAlerts((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('esd_control_predictive_expanded', next ? '1' : '0');
        } catch {
          // Ignore storage error
        }
      }
      return next;
    });
  };

  const resetSmartFilters = useCallback(() => {
    setExecutiveFilters(INITIAL_EXECUTIVE_FILTERS);
  }, []);

  const uniqueProtocols = useMemo(
    () => Array.from(new Set(stations.map((s) => s.protocolo || 'ANSI/ESD S20.20'))),
    [stations]
  );

  const auditDatesByAsset = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const a of rawAudits) {
      const day = String(a.fecha || '').slice(0, 10);
      if (!day) continue;
      const list = map.get(a.id_activo) || [];
      list.push(day);
      map.set(a.id_activo, list);
    }
    return map;
  }, [rawAudits]);

  const filteredExecutive = useMemo(
    () =>
      applyExecutiveFilters(stations, analyticalRecords, executiveFilters, {
        plants,
        areas,
        orgNodes,
        workTeams,
        rawTickets,
      }),
    [stations, analyticalRecords, executiveFilters, plants, areas, orgNodes, workTeams, rawTickets]
  );

  const appliedFilterChips = useMemo(
    () =>
      buildAppliedFilterChips(executiveFilters, {
        plants,
        areas,
        orgNodes,
        orgLevelLabels,
        workTeams,
      }),
    [executiveFilters, plants, areas, orgNodes, orgLevelLabels, workTeams]
  );

  const activeSmartFilterCount = appliedFilterChips.length;

  const smartFilterSummary = useMemo(
    () =>
      appliedFilterChips.length > 0
        ? appliedFilterChips.map((c) => c.label).join(' · ')
        : 'Todas las estaciones del alcance actual',
    [appliedFilterChips]
  );

  const opFilteredStations = filteredExecutive.stations;

  const handleExportAnalysis = useCallback(
    async (action: ExecutiveExportAction) => {
      setExportingAnalysis(true);
      try {
        const capturedCharts = Array.from(chartCaptureRegistryRef.current.values())
          .map((fn) => fn())
          .filter((item): item is NonNullable<typeof item> => Boolean(item));

        const res = await exportExecutiveAnalysis(action, {
          moduleTitle: 'Centro de Control Operativo · Análisis Ejecutivo',
          filePrefix: 'Centro_de_Control_Analisis',
          appliedFilterLabels: appliedFilterChips.map((c) => c.label),
          dataset: filteredExecutive,
          capturedCharts,
        });
        if (!res.requiresGoogleSetup) {
          toast.success(`Exportación lista: ${res.fileName}`, { description: res.hint });
        }
      } catch (err: unknown) {
        toast.error('No se pudo exportar el análisis', {
          description: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setExportingAnalysis(false);
      }
    },
    [appliedFilterChips, filteredExecutive]
  );

  const handleExportMultiFormat = useCallback(
    async (
      format: OperationalExportFormat,
      targetStations: DashboardStationSummary[],
      activeCardFilter: DashboardKpiKey | null
    ) => {
      const total = targetStations.length;
      const cumple = targetStations.filter(DASHBOARD_PREDICATES.CUMPLE).length;
      const porVencer = targetStations.filter(DASHBOARD_PREDICATES.POR_VENCER).length;
      const vencido = targetStations.filter(DASHBOARD_PREDICATES.VENCIDO).length;
      const falla = targetStations.filter(DASHBOARD_PREDICATES.FALLA).length;
      const capaAbiertos = targetStations.filter(DASHBOARD_PREDICATES.CAPA_OPEN).length;
      const sinAuditoria = targetStations.filter(DASHBOARD_PREDICATES.SIN_AUDITORIA).length;
      const pct = total > 0 ? Math.round((cumple / total) * 100) : 0;

      const filterText = activeCardFilter
        ? `${KPI_LABELS[activeCardFilter]} · ${smartFilterSummary}`
        : smartFilterSummary;

      try {
        const res = await exportOperationalReport(format, {
          title: 'Reporte Operativo de Estaciones ESD',
          filterSummary: filterText,
          generatedAt: new Date().toLocaleString('es-MX'),
          rows: targetStations.map((st) => ({
            id_activo: st.id_activo,
            descripcion: st.descripcion,
            tipo_activo: getEsdAssetCategoryMeta(st.tipo_activo, st.descripcion).label,
            planta: st.planta || 'Planta Principal',
            area: st.area || 'General EPA',
            protocolo: st.protocolo || 'ANSI/ESD S20.20',
            estado_auditoria: st.estado_auditoria,
            ultima_lectura: st.ultima_lectura || 'Sin lectura',
            ultima_auditoria: (auditDatesByAsset.get(st.id_activo) || []).slice().sort().pop() || '',
            proxima_auditoria: String(st.proxima_auditoria || '').slice(0, 10),
            tickets_abiertos: Number(st.tickets_abiertos || 0),
          })),
          kpis: {
            total,
            cumple,
            por_vencer: porVencer,
            vencido,
            falla,
            capa_abiertos: capaAbiertos,
            sin_auditoria: sinAuditoria,
            cumplimiento_pct: pct,
          },
        });
        if (!res.requiresGoogleSetup) {
          toast.success(`Reporte ${res.fileName} generado`, { description: res.hint });
        }
      } catch (err: unknown) {
        toast.error('No se pudo generar el reporte', {
          description: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [smartFilterSummary]
  );

  // Tarjetas KPI: Todos los Activos primero + flujo natural de semáforo (En Norma → Por Vencer → Vencidas → Falla ESD → CAPA → Sin Auditar)
  const dashboardKpiCards = useMemo<ReadonlyArray<KpiCardDescriptor<DashboardKpiKey>>>(() => {
    const total = Math.max(1, opFilteredStations.length);
    const pct = (fn: (s: DashboardStationSummary) => boolean) =>
      Math.round((opFilteredStations.filter(fn).length / total) * 100);
    return [
      { key: 'ALL', label: 'Todos los Activos', subtitle: `${opFilteredStations.length} estaciones en alcance`, icon: 'layers', statusColor: 'indigo' },
      { key: 'CUMPLE', label: 'En Norma', subtitle: `${pct(DASHBOARD_PREDICATES.CUMPLE)}% dentro de S20.20`, icon: 'check', statusColor: 'emerald' },
      { key: 'POR_VENCER', label: 'Por Vencer', subtitle: `${pct(DASHBOARD_PREDICATES.POR_VENCER)}% recalibración ≤ 7d`, icon: 'clock', statusColor: 'amber' },
      { key: 'VENCIDO', label: 'Vencidas', subtitle: `${pct(DASHBOARD_PREDICATES.VENCIDO)}% vigencia expirada`, icon: 'alert', statusColor: 'orange' },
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
  } = useBiAnalytics(filteredExecutive.audits, paretoSlice, heatmapMode, drillDown);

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
      {/* CABECERA CON LAS 3 PESTAÑAS UNIFICADAS + REFRESCAR */}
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
              ['operativa', 'Monitoreo de Estaciones', 'layers'],
              ['piso_vivo', 'Piso en Vivo', 'mapPin'],
              ['bi', 'Reportes y Análisis', 'barChart'],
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

      {/* BARRA SUPERIOR FIJA DE FILTROS INTELIGENTES EN CASCADA + EXPORTACIÓN EJECUTIVA */}
      <StickyAnalyticsFilterBar
        filters={executiveFilters}
        onChange={setExecutiveFilters}
        totalCount={stations.length}
        filteredCount={opFilteredStations.length}
        countUnitLabel="estaciones"
        plants={plants}
        areas={areas}
        orgNodes={orgNodes}
        orgLevelLabels={orgLevelLabels}
        shifts={plantShifts}
        workTeams={workTeams}
        protocols={uniqueProtocols}
        onExportAnalysis={handleExportAnalysis}
        exporting={exportingAnalysis}
        capturedChartsCount={activeTab === 'bi' ? 4 : 0}
      />

      {/* PESTAÑA 1: MONITOREO DE ESTACIONES (OPERACIÓN DE PISO ENFOCADA + TARJETAS COLAPSABLES) */}
      {activeTab === 'operativa' && (
        <div className="space-y-4 w-full">
          <ModuleCollectionScaffold
            containerClassName="space-y-4"
            collapsibleKpis
            kpiStorageKey="esd_control_status_kpis_expanded"
            kpiSectionTitle="Indicadores de Cumplimiento ESD (clic para filtrar activos)"
            requireSelectionToShowItems
            hasExternalFilter={activeSmartFilterCount > 0}
            onClearExternalFilters={resetSmartFilters}
            items={opFilteredStations}
            predicates={DASHBOARD_PREDICATES}
            kpiCards={dashboardKpiCards}
            kpiLabels={KPI_LABELS}
            defaultTitle="Monitoreo Operativo de Estaciones"
            subtitle="Selecciona una tarjeta o utiliza los filtros superiores para consultar y exportar reportes."
            searchPlaceholder="Buscar ID, estación, área..."
            getSearchableFields={getStationSearchFields}
            renderHeaderActions={({ visibleItems: exportTargets, activeFilter: activeCard }) => (
              <AnchoredPopover
                className="w-72"
                renderTrigger={(triggerProps) => (
                  <button
                    type="button"
                    {...triggerProps}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0c3c66] text-white text-xs font-bold cursor-pointer shadow-xs transition-colors"
                  >
                    <BrandIcon name="download" size={13} />
                    <span>Exportar Reporte</span>
                    <BrandIcon name="chevronDown" size={11} />
                  </button>
                )}
              >
                {(close) => (
                  <ReportExportMenuContent
                    countLabel={`Exportar (${exportTargets.length} activos)`}
                    subtitle={activeCard ? KPI_LABELS[activeCard] : smartFilterSummary}
                    onSelectFormat={(fmt) => {
                      close();
                      void handleExportMultiFormat(fmt, exportTargets, activeCard);
                    }}
                  />
                )}
              </AnchoredPopover>
            )}
            renderBetweenKpisAndHeader={
              <>
                {prescriptiveRecommendations.length > 0 && (
                  <PrescriptiveRecommendationBanner
                    recommendations={prescriptiveRecommendations}
                    onAction={onActionRecommendation}
                    onDismiss={onDismissRecommendation}
                  />
                )}
                {predictiveRisks.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 inline-flex items-center gap-1.5">
                        <span>⚡ Alertas Predictivas de Deriva</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-mono text-[10px]">
                          {predictiveRisks.length}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={togglePredictiveAlerts}
                        aria-expanded={showPredictiveAlerts}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 text-[11px] font-bold text-amber-900 cursor-pointer"
                      >
                        <BrandIcon name={showPredictiveAlerts ? 'chevronDown' : 'chevronRight'} size={12} />
                        <span>{showPredictiveAlerts ? 'Ocultar alertas' : 'Mostrar alertas'}</span>
                      </button>
                    </div>
                    {showPredictiveAlerts && (
                      <DashboardPredictiveBanner predictiveRisks={predictiveRisks} />
                    )}
                  </div>
                )}
              </>
            }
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
      )}

      {/* PESTAÑA 2: PISO EN VIVO UNIFICADO */}
      {activeTab === 'piso_vivo' && (
        <FloorplanCad2DTab
          stations={opFilteredStations}
          plants={plants}
          areas={areas}
          orgNodes={orgNodes}
          orgLevelLabels={orgLevelLabels}
          onSelectStation={openStationDrawer}
          onSaveCoordinates={onSaveCoordinates}
          onSaveFloorplanConfig={onSaveFloorplanConfig}
        />
      )}

      {/* PESTAÑA 3: REPORTES Y ANÁLISIS (GRÁFICAS CANVAS HD INTERACTIVAS + ANÁLISIS DETALLADO) */}
      {activeTab === 'bi' && (
        <div className="space-y-5 w-full">
          <ExecutiveAnalyticsSuite
            dataset={filteredExecutive}
            plantShifts={plantShifts}
            predictiveRisks={predictiveRisks}
            activeCrossFilter={executiveFilters.crossFilter}
            onToggleCrossFilter={(nextCross) =>
              setExecutiveFilters((prev) => ({ ...prev, crossFilter: nextCross }))
            }
            captureRegistry={chartCaptureRegistryRef.current}
          />

          <DashboardBiTab
            analyticalRecords={filteredExecutive.audits}
            stations={filteredExecutive.stations}
            rawAudits={rawAudits}
            rawTickets={filteredExecutive.tickets}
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
            hideInternalFilterBar
          />
        </div>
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
