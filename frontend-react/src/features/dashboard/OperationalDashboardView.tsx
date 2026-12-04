import React, { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import { AnchoredPopover, BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { ReportExportMenuContent } from '../../shared/ui/ReportExportMenuContent';
import {
  EsdAssetIcon,
  getEsdAssetCategoryMeta,
  normalizeEsdAssetCategory,
} from '../../shared/ui/EsdAssetIcon';
import {
  exportOperationalReport,
  type OperationalExportFormat,
} from '../../shared/utils/multiFormatReportExporter';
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
import { collectOrgSubtreeNodeIds } from '../../../../src/domain/services/OrgBiOrchestrationService';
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

  // Filtros Inteligentes adaptables y dinámicos (Jerarquía 1..5 niveles + atributos personalizados)
  const [opPlantFilter, setOpPlantFilter] = useState<string>('TODAS');
  const [opAreaFilter, setOpAreaFilter] = useState<string>('TODAS');
  const [orgLevelSelections, setOrgLevelSelections] = useState<Record<number, string>>({});
  const [customAttrFilters, setCustomAttrFilters] = useState<Record<string, string>>({});
  const [opCategoryFilter, setOpCategoryFilter] = useState<string>('TODAS');
  const [opStatusFilter, setOpStatusFilter] = useState<string>('TODOS');
  const [opProtocolFilter, setOpProtocolFilter] = useState<string>('TODOS');
  const [opDateFrom, setOpDateFrom] = useState<string>('');
  const [opDateTo, setOpDateTo] = useState<string>('');
  const [stripeKpiFilter, setStripeKpiFilter] = useState<StripeKpiFilterKey | null>(null);
  const [showPredictiveAlerts, setShowPredictiveAlerts] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem('esd_control_predictive_expanded') !== '0';
    } catch {
      return true;
    }
  });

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
    setOpPlantFilter('TODAS');
    setOpAreaFilter('TODAS');
    setOrgLevelSelections({});
    setCustomAttrFilters({});
    setOpCategoryFilter('TODAS');
    setOpStatusFilter('TODOS');
    setOpProtocolFilter('TODOS');
    setOpDateFrom('');
    setOpDateTo('');
    setStripeKpiFilter(null);
  }, []);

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

  const uniqueCategoryOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of stations) {
      const cat = normalizeEsdAssetCategory(s.tipo_activo, s.descripcion);
      if (!seen.has(cat)) {
        seen.set(cat, getEsdAssetCategoryMeta(cat).label);
      }
    }
    return Array.from(seen.entries()).map(([value, label]) => ({ value, label }));
  }, [stations]);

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

  const cascadingAreasOp = useMemo(() => {
    if (opPlantFilter === 'TODAS') return areas;
    return areas.filter((ar) => ar.id_planta === opPlantFilter);
  }, [areas, opPlantFilter]);

  // Selectores dinámicos y adaptables para TODOS los niveles de la jerarquía organizacional (1..5)
  const dynamicOrgLevelSelectors = useMemo(() => {
    const plantScopedNodes = orgNodes.filter(
      (n) => opPlantFilter === 'TODAS' || !n.id_planta_ref || n.id_planta_ref === opPlantFilter
    );
    const depths = Array.from(new Set(plantScopedNodes.map((n) => Number(n.level_depth || 1))))
      .filter((d) => d >= 1 && d <= 5)
      .sort((a, b) => a - b);

    const levelLabelMap: Record<number, string> = {
      1: orgLevelLabels?.level_1 || 'Planta / Sede (N1)',
      2: orgLevelLabels?.level_2 || 'Nave / Edificio (N2)',
      3: orgLevelLabels?.level_3 || 'Línea / Proyecto (N3)',
      4: orgLevelLabels?.level_4 || 'Celda / Zona EPA (N4)',
      5: orgLevelLabels?.level_5 || 'Estación / Nodo (N5)',
    };

    return depths.map((depth) => {
      // Buscar el ancestro más profundo seleccionado en niveles superiores (< depth)
      let parentSelectedId: string | null = null;
      for (let prevD = depth - 1; prevD >= 1; prevD--) {
        const val = orgLevelSelections[prevD];
        if (val && val !== 'TODOS') {
          parentSelectedId = val;
          break;
        }
      }
      const allowedSubtree = parentSelectedId
        ? collectOrgSubtreeNodeIds(plantScopedNodes, parentSelectedId)
        : null;

      const nodesAtDepth = plantScopedNodes.filter(
        (n) =>
          Number(n.level_depth || 1) === depth &&
          (!allowedSubtree || allowedSubtree.has(n.node_id))
      );

      return {
        depth,
        label: levelLabelMap[depth] || `Nivel ${depth}`,
        selectedValue: orgLevelSelections[depth] || 'TODOS',
        nodes: nodesAtDepth,
      };
    });
  }, [orgNodes, opPlantFilter, orgLevelLabels, orgLevelSelections]);

  const deepestSelectedOrgNodeId = useMemo(() => {
    for (let d = 5; d >= 1; d--) {
      const val = orgLevelSelections[d];
      if (val && val !== 'TODOS') return val;
    }
    return 'TODOS';
  }, [orgLevelSelections]);

  const opOrgSubtree = useMemo(
    () => collectOrgSubtreeNodeIds(orgNodes, deepestSelectedOrgNodeId),
    [orgNodes, deepestSelectedOrgNodeId]
  );

  // Facetas dinámicas autodetectadas de atributos personalizados (custom_attributes) del tenant
  const dynamicCustomAttributeFacets = useMemo(() => {
    const byKey = new Map<string, Set<string>>();
    for (const s of stations) {
      const attrs = s.custom_attributes;
      if (!attrs || typeof attrs !== 'object') continue;
      for (const [k, rawVal] of Object.entries(attrs)) {
        if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') continue;
        const set = byKey.get(k) || new Set<string>();
        set.add(String(rawVal));
        byKey.set(k, set);
      }
    }
    return Array.from(byKey.entries())
      .filter(([, vals]) => vals.size > 0)
      .map(([key, vals]) => ({
        key,
        label: key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        values: Array.from(vals).sort(),
      }));
  }, [stations]);

  const activeSmartFilterCount = useMemo(() => {
    let count = 0;
    if (opPlantFilter !== 'TODAS') count += 1;
    if (opAreaFilter !== 'TODAS') count += 1;
    for (const val of Object.values(orgLevelSelections)) {
      if (val && val !== 'TODOS') count += 1;
    }
    for (const val of Object.values(customAttrFilters)) {
      if (val && val !== 'TODOS') count += 1;
    }
    if (opCategoryFilter !== 'TODAS') count += 1;
    if (opStatusFilter !== 'TODOS') count += 1;
    if (opProtocolFilter !== 'TODOS') count += 1;
    if (opDateFrom || opDateTo) count += 1;
    return count;
  }, [
    opPlantFilter,
    opAreaFilter,
    orgLevelSelections,
    customAttrFilters,
    opCategoryFilter,
    opStatusFilter,
    opProtocolFilter,
    opDateFrom,
    opDateTo,
  ]);

  const smartFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (opPlantFilter !== 'TODAS') {
      const pl = plants.find((p) => p.id_planta === opPlantFilter);
      parts.push(`Planta: ${pl?.nombre_planta || opPlantFilter}`);
    }
    if (opAreaFilter !== 'TODAS') {
      const ar = areas.find((a) => a.id_area === opAreaFilter);
      parts.push(`Área: ${ar?.nombre_area || opAreaFilter}`);
    }
    for (const sel of dynamicOrgLevelSelectors) {
      if (sel.selectedValue && sel.selectedValue !== 'TODOS') {
        const nd = orgNodes.find((n) => n.node_id === sel.selectedValue);
        parts.push(`${sel.label}: ${nd?.nombre || sel.selectedValue}`);
      }
    }
    for (const [k, v] of Object.entries(customAttrFilters)) {
      if (v && v !== 'TODOS') parts.push(`${k}: ${v}`);
    }
    if (opCategoryFilter !== 'TODAS') parts.push(`Categoría: ${opCategoryFilter}`);
    if (opStatusFilter !== 'TODOS') parts.push(`Estado: ${opStatusFilter}`);
    if (opProtocolFilter !== 'TODOS') parts.push(`Protocolo: ${opProtocolFilter}`);
    if (opDateFrom || opDateTo) parts.push(`Fechas: ${opDateFrom || 'Inicio'} → ${opDateTo || 'Hoy'}`);
    if (stripeKpiFilter) parts.push(`KPI BI: ${stripeKpiFilter}`);
    return parts.length > 0 ? parts.join(' · ') : 'Todas las estaciones del alcance actual';
  }, [
    opPlantFilter,
    opAreaFilter,
    dynamicOrgLevelSelectors,
    customAttrFilters,
    opCategoryFilter,
    opStatusFilter,
    opProtocolFilter,
    opDateFrom,
    opDateTo,
    stripeKpiFilter,
    plants,
    areas,
    orgNodes,
  ]);

  const baseScopedStationsOp = useMemo(() => {
    return stations.filter((s) => {
      if (opPlantFilter !== 'TODAS' && s.id_planta !== opPlantFilter) return false;
      if (opAreaFilter !== 'TODAS' && s.id_area !== opAreaFilter) return false;
      if (opOrgSubtree && (!s.org_node_id || !opOrgSubtree.has(s.org_node_id))) return false;
      for (const [attrKey, attrVal] of Object.entries(customAttrFilters)) {
        if (!attrVal || attrVal === 'TODOS') continue;
        if (String(s.custom_attributes?.[attrKey] ?? '') !== attrVal) return false;
      }
      if (opCategoryFilter !== 'TODAS') {
        const cat = normalizeEsdAssetCategory(s.tipo_activo, s.descripcion);
        if (cat !== opCategoryFilter) return false;
      }
      if (opStatusFilter !== 'TODOS' && s.estado_auditoria !== opStatusFilter) return false;
      if (opProtocolFilter !== 'TODOS' && (s.protocolo || 'ANSI/ESD S20.20') !== opProtocolFilter) return false;
      if (opDateFrom || opDateTo) {
        const candidateDates = [
          String(s.proxima_auditoria || '').slice(0, 10),
          ...(auditDatesByAsset.get(s.id_activo) || []),
        ].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
        if (candidateDates.length === 0) return false;
        const matchesRange = candidateDates.some((d) => {
          if (opDateFrom && d < opDateFrom) return false;
          if (opDateTo && d > opDateTo) return false;
          return true;
        });
        if (!matchesRange) return false;
      }
      return true;
    });
  }, [
    stations,
    opPlantFilter,
    opAreaFilter,
    opOrgSubtree,
    customAttrFilters,
    opCategoryFilter,
    opStatusFilter,
    opProtocolFilter,
    opDateFrom,
    opDateTo,
    auditDatesByAsset,
  ]);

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
              ['operativa', 'Monitoreo de Estaciones', 'layers'],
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

      {/* PESTAÑA 1: MONITOREO DE ESTACIONES (OPERACIÓN DE PISO ENFOCADA + TARJETAS COLAPSABLES) */}
      {activeTab === 'operativa' && (
        <div className="space-y-4 w-full">
          {stripeKpiFilter && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-sky-50 border border-sky-200 text-xs">
              <span className="font-bold text-[#0f4c81]">
                Filtro KPI desde Inteligencia BI: {stripeKpiFilter} ({opFilteredStations.length} estaciones mostradas)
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
            collapsibleKpis
            kpiStorageKey="esd_control_status_kpis_expanded"
            kpiSectionTitle="Indicadores de Cumplimiento ESD (clic para filtrar activos)"
            requireSelectionToShowItems
            hasExternalFilter={activeSmartFilterCount > 0 || Boolean(stripeKpiFilter)}
            onClearExternalFilters={resetSmartFilters}
            disclosureLabel={
              activeSmartFilterCount > 0
                ? `Filtro Inteligente (${activeSmartFilterCount})`
                : 'Filtro Inteligente'
            }
            items={opFilteredStations}
            predicates={DASHBOARD_PREDICATES}
            kpiCards={dashboardKpiCards}
            kpiLabels={KPI_LABELS}
            defaultTitle="Monitoreo Operativo de Estaciones"
            subtitle="Selecciona una tarjeta, usa el Filtro Inteligente o busca por ID/área para consultar y exportar reportes."
            disclosureTitle="Filtro Inteligente por Planta, Área, Categoría, Estado y Fecha"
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
                        <span>⚡ Alertas Predictivas de Deriva Log10</span>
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
          renderDisclosureContent={({ hasFilter, searchQuery, clearAll }) => (
            <Card className="p-4 space-y-3.5 border-sky-200/80 bg-gradient-to-br from-sky-50/35 via-white to-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold text-[#0f4c81] uppercase tracking-wider">
                    Filtro Inteligente Multi-Concepto
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Combina ubicación, categoría de equipo, estado normativo, protocolo y rango de fechas para ubicar activos al instante.
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[11px] font-mono font-bold text-[#0f4c81]">
                  {opFilteredStations.length} coincidencias
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {orgLevelLabels?.level_1 || 'Planta Industrial'}
                  </label>
                  <EnterpriseSelect
                    searchable
                    value={opPlantFilter}
                    onChange={(v) => {
                      setOpPlantFilter(v);
                      setOpAreaFilter('TODAS');
                      setOrgLevelSelections({});
                    }}
                    options={[
                      { value: 'TODAS', label: `Todas las Plantas (${plants.length})` },
                      ...plants.map((pl) => ({ value: pl.id_planta, label: pl.nombre_planta, meta: pl.id_planta })),
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Área / Zona EPA</label>
                  <EnterpriseSelect
                    searchable
                    value={opAreaFilter}
                    onChange={(v) => setOpAreaFilter(v)}
                    options={[
                      { value: 'TODAS', label: `Todas las Áreas (${cascadingAreasOp.length})` },
                      ...cascadingAreasOp.map((ar) => ({ value: ar.id_area, label: ar.nombre_area })),
                    ]}
                  />
                </div>
                {dynamicOrgLevelSelectors.map((lvl) => (
                  <div key={`org-lvl-${lvl.depth}`}>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {lvl.label}
                    </label>
                    <EnterpriseSelect
                      searchable
                      value={lvl.selectedValue}
                      onChange={(nextNodeId) => {
                        setOrgLevelSelections((prev) => {
                          const updated: Record<number, string> = {};
                          for (const [k, v] of Object.entries(prev)) {
                            const d = Number(k);
                            if (d < lvl.depth) updated[d] = v;
                          }
                          if (nextNodeId && nextNodeId !== 'TODOS') {
                            updated[lvl.depth] = nextNodeId;
                          }
                          return updated;
                        });
                      }}
                      options={[
                        { value: 'TODOS', label: `Todos · ${lvl.label} (${lvl.nodes.length})` },
                        ...lvl.nodes.map((n) => ({
                          value: n.node_id,
                          label: n.nombre,
                          badge: n.codigo_unico,
                          meta: n.path_materialized,
                        })),
                      ]}
                    />
                  </div>
                ))}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Categoría de Activo ESD</label>
                  <EnterpriseSelect
                    searchable
                    value={opCategoryFilter}
                    onChange={(v) => setOpCategoryFilter(v)}
                    options={[
                      { value: 'TODAS', label: `Todas las Categorías (${uniqueCategoryOptions.length})` },
                      ...uniqueCategoryOptions,
                    ]}
                  />
                </div>
                {dynamicCustomAttributeFacets.map((facet) => (
                  <div key={`attr-${facet.key}`}>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {facet.label}
                    </label>
                    <EnterpriseSelect
                      searchable
                      value={customAttrFilters[facet.key] || 'TODOS'}
                      onChange={(val) =>
                        setCustomAttrFilters((prev) => ({
                          ...prev,
                          [facet.key]: val,
                        }))
                      }
                      options={[
                        { value: 'TODOS', label: `Todos (${facet.values.length})` },
                        ...facet.values.map((v) => ({ value: v, label: v })),
                      ]}
                    />
                  </div>
                ))}

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Estado Normativo</label>
                  <EnterpriseSelect
                    value={opStatusFilter}
                    onChange={(v) => setOpStatusFilter(v)}
                    options={[
                      { value: 'TODOS', label: 'Todos los Estados' },
                      { value: 'CUMPLE', label: 'En Norma (CUMPLE)', badge: 'OK', badgeTone: 'emerald' },
                      { value: 'POR_VENCER', label: 'Por Vencer (≤ 7d)', badge: 'WARN', badgeTone: 'amber' },
                      { value: 'VENCIDO', label: 'Vencidas', badge: 'EXP', badgeTone: 'rose' },
                      { value: 'FALLA', label: 'Falla ESD', badge: 'FAIL', badgeTone: 'rose' },
                      { value: 'SIN_AUDITORIA', label: 'Sin Auditar', badge: 'NEW', badgeTone: 'slate' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Protocolo Normativo</label>
                  <EnterpriseSelect
                    searchable
                    value={opProtocolFilter}
                    onChange={(v) => setOpProtocolFilter(v)}
                    options={[
                      { value: 'TODOS', label: 'Todos los Protocolos' },
                      ...uniqueProtocols.map((p) => ({ value: p, label: p })),
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Fecha Auditoría / Vigencia (Desde)</label>
                  <input
                    type="date"
                    value={opDateFrom}
                    onChange={(e) => setOpDateFrom(e.target.value)}
                    className="w-full rounded-lg border border-[var(--token-border-strong)] bg-white px-3 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#0078d4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Fecha Auditoría / Vigencia (Hasta)</label>
                  <input
                    type="date"
                    value={opDateTo}
                    onChange={(e) => setOpDateTo(e.target.value)}
                    className="w-full rounded-lg border border-[var(--token-border-strong)] bg-white px-3 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#0078d4]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Exportación rápida:</span>
                  {([
                    ['XLSX', 'Excel'],
                    ['PDF', 'PDF'],
                    ['PPTX', 'PowerPoint'],
                    ['HTML', 'HTML'],
                    ['GOOGLE_SHEETS', 'Google Sheets'],
                    ['GOOGLE_SLIDES', 'Google Slides'],
                    ['GOOGLE_DOCS', 'Google Docs'],
                  ] as const).map(([fmt, lbl]) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => void handleExportMultiFormat(fmt, opFilteredStations, null)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-[#0078d4] hover:text-[#0f4c81] text-[11px] font-bold text-slate-700 cursor-pointer transition-colors"
                    >
                      {lbl}
                    </button>
                  ))}
                  {onQuickExportDataset && (
                    <button
                      type="button"
                      onClick={() => onQuickExportDataset('MASTER_EAV_PIVOT', 'CSV_DOWNLOAD')}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                    >
                      CSV Auditorías EAV
                    </button>
                  )}
                </div>
                {(hasFilter || searchQuery || activeSmartFilterCount > 0 || stripeKpiFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      resetSmartFilters();
                      clearAll();
                    }}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer"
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
      )}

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

      {/* PESTAÑA 4: INTELIGENCIA BI (ANALÍTICA OPERATIVA STRIPE + BI EXPERTO + CONSTRUCTOR BI) */}
      {activeTab === 'bi' && (
        <div className="space-y-5 w-full">
          <StripeOperationalAnalytics
            stations={stations}
            analyticalRecords={analyticalRecords}
            rawTickets={rawTickets}
            plantShifts={plantShifts}
            predictiveRisks={predictiveRisks}
            activeKpiFilter={stripeKpiFilter}
            onToggleKpiFilter={(k) => {
              const next = stripeKpiFilter === k ? null : k;
              setStripeKpiFilter(next);
              if (next) {
                setActiveTab('operativa');
                toast.info(`Filtro KPI "${next}" aplicado en Monitoreo de Estaciones`);
              }
            }}
          />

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
