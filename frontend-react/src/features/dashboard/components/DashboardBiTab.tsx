import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActiveFilterChip, BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  CapaTicketDto,
  DashboardAuditRecordDto,
  HeatmapModeKey,
  ParetoSliceKey,
  PlantShiftDto,
  WorkspacePlantCatalogItem,
} from '../../../core/types/domain';
import { useBiAnalytics } from '../hooks/useBiAnalytics';
import type {
  AnalyticalAuditRecord,
  DashboardStationSummary,
  DrillDownFilter,
  HeatmapMatrixModel,
  ParetoBarItem,
} from '../types';
import {
  BiBuilderDrawer,
  DEFAULT_BI_BUILDER_CONFIG,
  type BiBuilderConfig,
} from './BiBuilderDrawer';
import { HeatmapWidget } from './HeatmapWidget';
import { ParetoWidget } from './ParetoWidget';

export interface DashboardBiTabProps {
  analyticalRecords: AnalyticalAuditRecord[];
  stations?: DashboardStationSummary[];
  rawAudits?: DashboardAuditRecordDto[];
  rawTickets?: CapaTicketDto[];
  plants?: WorkspacePlantCatalogItem[];
  plantShifts?: PlantShiftDto[];
  paretoSlice: ParetoSliceKey;
  onParetoSliceChange: (slice: ParetoSliceKey) => void;
  paretoBars: ParetoBarItem[];
  onDrillDownBar: (barKey: string) => void;
  heatmapMode: HeatmapModeKey;
  onHeatmapModeChange: (mode: HeatmapModeKey) => void;
  heatmapMatrix: HeatmapMatrixModel;
  onDrillDownCell: (row: string, col: string) => void;
  drillDown: DrillDownFilter | null;
  onClearDrillDown: () => void;
  drillDownRecords: AnalyticalAuditRecord[];
  stationById: Map<string, DashboardStationSummary>;
  onOpenStation: (station: DashboardStationSummary) => void;
  onQuickExportDataset?: (dataset: string, destination?: 'CSV_DOWNLOAD' | 'JSON_DOWNLOAD') => void;
  onNavigateDataHub?: () => void;
  onPersistBiConfig?: (cfg: BiBuilderConfig) => Promise<void> | void;
}

type PeriodKey = 'TODO' | 'HOY' | '7D' | '30D' | 'MES' | 'RANGO';

function filterRecordsByPeriod(
  records: AnalyticalAuditRecord[],
  period: PeriodKey,
  dateFrom: string,
  dateTo: string
): AnalyticalAuditRecord[] {
  if (period === 'TODO') return records;
  const now = Date.now();
  return records.filter((r) => {
    const ts = new Date(r.fecha).getTime();
    if (!Number.isFinite(ts)) return true;
    const dayStr = r.fecha.slice(0, 10);
    if (period === 'HOY') return dayStr === new Date().toISOString().slice(0, 10);
    if (period === '7D') return now - ts <= 7 * 86400000;
    if (period === '30D') return now - ts <= 30 * 86400000;
    if (period === 'MES') return dayStr.slice(0, 7) === new Date().toISOString().slice(0, 7);
    if (period === 'RANGO') {
      if (dateFrom && dayStr < dateFrom) return false;
      if (dateTo && dayStr > dateTo) return false;
      return true;
    }
    return true;
  });
}

function getBucketKey(isoDate: string, granularity: 'DIA' | 'SEM' | 'MES'): string {
  const clean = String(isoDate || '').slice(0, 10);
  if (!clean) return 'S/F';
  if (granularity === 'DIA') return clean.slice(5); // MM-DD
  if (granularity === 'MES') return clean.slice(0, 7); // YYYY-MM
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return clean.slice(5);
  const start = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - start.getTime()) / 86400000 + start.getDay() + 1) / 7);
  return `S${String(week).padStart(2, '0')}`;
}

export const DashboardBiTab: React.FC<DashboardBiTabProps> = ({
  analyticalRecords,
  stations = [],
  rawAudits = [],
  rawTickets = [],
  plants = [],
  plantShifts = [],
  paretoSlice,
  onParetoSliceChange,
  heatmapMode,
  onHeatmapModeChange,
  drillDown,
  onClearDrillDown,
  stationById,
  onOpenStation,
  onQuickExportDataset,
  onNavigateDataHub,
  onPersistBiConfig,
}) => {
  const drillDownTableRef = useRef<HTMLDivElement | null>(null);

  // Multi-variable filters
  const [period, setPeriod] = useState<PeriodKey>('TODO');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [plantFilter, setPlantFilter] = useState<string>('TODAS');
  const [protocolFilter, setProtocolFilter] = useState<string>('TODOS');
  const [auditorFilter, setAuditorFilter] = useState<string>('TODOS');
  const [shiftFilter, setShiftFilter] = useState<string>('TODOS');
  const [subTab, setSubTab] = useState<'cumplimiento' | 'protocolos' | 'auditores'>('cumplimiento');
  const [granularity, setGranularity] = useState<'DIA' | 'SEM' | 'MES'>('DIA');
  const [localDrill, setLocalDrill] = useState<DrillDownFilter | null>(drillDown);

  // BI Builder state hydrated from persisted tenant branding config
  const { brandingTheme } = useEnterpriseContext();
  const persistedBiConfig = (brandingTheme?.ui as Record<string, unknown> | undefined)?.bi_builder_config as
    | Partial<BiBuilderConfig>
    | undefined;
  const [biConfig, setBiConfig] = useState<BiBuilderConfig>(() => ({
    ...DEFAULT_BI_BUILDER_CONFIG,
    ...(persistedBiConfig || {}),
  }));
  const [builderOpen, setBuilderOpen] = useState(false);

  useEffect(() => {
    if (persistedBiConfig) {
      setBiConfig({ ...DEFAULT_BI_BUILDER_CONFIG, ...persistedBiConfig });
    }
  }, [persistedBiConfig]);

  const uniqueProtocols = useMemo(
    () => Array.from(new Set(stations.map((s) => s.protocolo || 'ANSI/ESD S20.20'))),
    [stations]
  );
  const uniqueAuditors = useMemo(
    () => Array.from(new Set(analyticalRecords.map((r) => r.auditor).filter(Boolean))),
    [analyticalRecords]
  );

  // Filtered dataset
  const filteredRecords = useMemo(() => {
    const byPeriod = filterRecordsByPeriod(analyticalRecords, period, dateFrom, dateTo);
    return byPeriod.filter((r) => {
      if (plantFilter !== 'TODAS' && r.planta !== plantFilter) return false;
      if (auditorFilter !== 'TODOS' && r.auditor !== auditorFilter) return false;
      if (shiftFilter !== 'TODOS' && r.turno !== shiftFilter) return false;
      if (protocolFilter !== 'TODOS') {
        const st = stationById.get(r.id_activo);
        if ((st?.protocolo || 'ANSI/ESD S20.20') !== protocolFilter) return false;
      }
      return true;
    });
  }, [analyticalRecords, period, dateFrom, dateTo, plantFilter, auditorFilter, shiftFilter, protocolFilter, stationById]);

  const filteredStations = useMemo(() => {
    return stations.filter((s) => {
      if (plantFilter !== 'TODAS' && s.planta !== plantFilter) return false;
      if (protocolFilter !== 'TODOS' && (s.protocolo || 'ANSI/ESD S20.20') !== protocolFilter) return false;
      return true;
    });
  }, [stations, plantFilter, protocolFilter]);

  const configuredShiftLabels = useMemo(() => {
    const selectedPlantObj = plantFilter === 'TODAS'
      ? null
      : plants.find((p) => p.nombre_planta === plantFilter || p.id_planta === plantFilter);
    const matchingShifts = plantShifts
      .filter((s) => s.activo !== false && (!selectedPlantObj || s.id_planta === selectedPlantObj.id_planta))
      .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
    const labels = new Set<string>();
    for (const sh of matchingShifts) {
      labels.add(
        sh.nombre_turno.includes(sh.codigo_turno)
          ? sh.nombre_turno
          : `${sh.nombre_turno} (${sh.codigo_turno})`
      );
    }
    for (const r of analyticalRecords) {
      if (r.turno) labels.add(r.turno);
    }
    if (labels.size === 0) {
      return ['Matutino (T1)', 'Vespertino (T2)', 'Nocturno (T3)'];
    }
    return Array.from(labels);
  }, [plantShifts, plants, plantFilter, analyticalRecords]);

  const {
    paretoBars: scopedParetoBars,
    heatmapMatrix: scopedHeatmap,
    drillDownRecords: scopedDrillRecords,
    makeParetoDrillFilter,
    makeHeatmapDrillFilter,
  } = useBiAnalytics(filteredRecords, paretoSlice, heatmapMode, localDrill, configuredShiftLabels);

  useEffect(() => {
    if (!localDrill) return;
    const rafId = window.requestAnimationFrame(() => {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      drillDownTableRef.current?.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'start',
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [localDrill]);

  // 5 Executive KPI Cards
  const execKpis = useMemo(() => {
    const totalAssets = filteredStations.length;
    const inNorm = filteredStations.filter((s) => s.estado_auditoria === 'CUMPLE').length;
    const expired = filteredStations.filter((s) => s.estado_auditoria === 'VENCIDO').length;
    const expiring = filteredStations.filter((s) => s.estado_auditoria === 'POR_VENCER').length;
    const compliancePct = totalAssets > 0 ? Math.round((inNorm / totalAssets) * 100) : 0;
    const totalAudits = filteredRecords.length;
    const passedAudits = filteredRecords.filter((r) => r.dictamen === 'CUMPLE').length;
    const scopedIds = new Set(filteredStations.map((s) => s.id_activo));
    const openTickets = rawTickets.filter(
      (t) => t.estado !== 'CERRADO' && (scopedIds.size === 0 || scopedIds.has(t.id_activo))
    ).length;
    return { totalAssets, inNorm, expired, expiring, compliancePct, totalAudits, passedAudits, openTickets };
  }, [filteredStations, filteredRecords, rawTickets]);

  // Volume & Deviation Trend buckets (SVG Combo Chart)
  const volumeBuckets = useMemo(() => {
    const map = new Map<string, { label: string; total: number; fails: number }>();
    for (const rec of filteredRecords) {
      const k = getBucketKey(rec.fecha, granularity);
      const curr = map.get(k) || { label: k, total: 0, fails: 0 };
      curr.total += 1;
      if (rec.dictamen !== 'CUMPLE') curr.fails += 1;
      map.set(k, curr);
    }
    return Array.from(map.values())
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((b) => ({ ...b, devPct: b.total > 0 ? Math.round((b.fails / b.total) * 100) : 0 }));
  }, [filteredRecords, granularity]);

  // Areas EPA incidence ranking
  const areasRanking = useMemo(() => {
    const map = new Map<string, { area: string; total: number; fails: number }>();
    for (const r of filteredRecords) {
      const curr = map.get(r.area) || { area: r.area, total: 0, fails: 0 };
      curr.total += 1;
      if (r.dictamen !== 'CUMPLE') curr.fails += 1;
      map.set(r.area, curr);
    }
    return Array.from(map.values())
      .map((a) => ({ ...a, failPct: a.total > 0 ? Math.round((a.fails / a.total) * 100) : 0 }))
      .sort((a, b) => b.fails - a.fails || b.total - a.total);
  }, [filteredRecords]);

  // Protocols compliance summary
  const protocolSummary = useMemo(() => {
    const map = new Map<string, { protocol: string; total: number; pass: number; cycleSum: number }>();
    for (const r of filteredRecords) {
      const prot = stationById.get(r.id_activo)?.protocolo || 'ANSI/ESD S20.20';
      const curr = map.get(prot) || { protocol: prot, total: 0, pass: 0, cycleSum: 0 };
      curr.total += 1;
      if (r.dictamen === 'CUMPLE') curr.pass += 1;
      curr.cycleSum += r.minutos_ciclo;
      map.set(prot, curr);
    }
    return Array.from(map.values()).map((p) => ({
      ...p,
      pct: p.total > 0 ? Math.round((p.pass / p.total) * 100) : 0,
      avgCycle: p.total > 0 ? Number((p.cycleSum / p.total).toFixed(1)) : 0,
    }));
  }, [filteredRecords, stationById]);

  // Auditor leaderboard
  const auditorStats = useMemo(() => {
    const map = new Map<string, { auditor: string; total: number; pass: number; fails: number; cycleSum: number }>();
    for (const r of filteredRecords) {
      const curr = map.get(r.auditor) || { auditor: r.auditor, total: 0, pass: 0, fails: 0, cycleSum: 0 };
      curr.total += 1;
      if (r.dictamen === 'CUMPLE') curr.pass += 1;
      else curr.fails += 1;
      curr.cycleSum += r.minutos_ciclo;
      map.set(r.auditor, curr);
    }
    return Array.from(map.values())
      .map((a) => ({
        ...a,
        avgCycle: a.total > 0 ? Number((a.cycleSum / a.total).toFixed(1)) : 0,
        passPct: a.total > 0 ? Math.round((a.pass / a.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [filteredRecords]);

  // Scientific log10 points for resistive readings (4..11 range)
  const log10Points = useMemo(() => {
    const allowedIds = new Set(filteredRecords.map((r) => r.id));
    return rawAudits
      .filter((a) => allowedIds.has(a.id_auditoria) && typeof a.valor_log10 === 'number' && a.valor_log10 >= 4)
      .slice(0, 12)
      .reverse();
  }, [rawAudits, filteredRecords]);

  const maxBucketTotal = Math.max(1, ...volumeBuckets.map((b) => b.total));

  return (
    <div className="space-y-4">
      {/* 1. STICKY BAR DE FILTROS MULTI-VARIABLE + EXPORTACIÓN + CONSTRUCTOR BI */}
      <Card className="p-3.5 space-y-3 bg-white/95 sticky top-0 z-10 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Izquierda: Período + Plantas */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-0.5 text-[11px] font-bold">
              <span className="px-2 text-[10px] uppercase tracking-wider text-slate-400 hidden sm:inline">Período:</span>
              {(['TODO', 'HOY', '7D', '30D', 'MES', 'RANGO'] as PeriodKey[]).map((per) => (
                <button
                  key={per}
                  type="button"
                  onClick={() => setPeriod(per)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                    period === per ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {per}
                </button>
              ))}
            </div>

            {period === 'RANGO' && (
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1 font-mono text-xs"
                />
                <span className="text-slate-400">→</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1 font-mono text-xs"
                />
              </div>
            )}

            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-1 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setPlantFilter('TODAS')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  plantFilter === 'TODAS' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                TODAS
              </button>
              {plants.map((pl, idx) => (
                <button
                  key={pl.id_planta}
                  type="button"
                  onClick={() => setPlantFilter(pl.nombre_planta)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer inline-flex items-center gap-1.5 ${
                    plantFilter === pl.nombre_planta
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${idx % 2 === 0 ? 'bg-cyan-500' : 'bg-purple-500'}`} />
                  <span>{pl.nombre_planta.split('·')[0].trim()}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Derecha: Presets rápidos + Constructor BI */}
          <div className="flex flex-wrap items-center gap-1.5">
            {biConfig.presets.slice(0, 2).map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() => {
                  setPeriod(pr.period as PeriodKey);
                  setPlantFilter(pr.plant);
                  setGranularity(pr.granularity);
                  setSubTab(pr.subTab);
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                ⚡ {pr.nombre}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setBuilderOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-800 cursor-pointer inline-flex items-center gap-1.5"
            >
              <BrandIcon name="settings" size={13} />
              <span>Constructor BI</span>
            </button>
          </div>
        </div>

        {/* Fila 2: Dropdowns + Botones de Exportación Rápida + DataHub */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="min-w-[190px]">
              <EnterpriseSelect
                size="xs"
                value={protocolFilter}
                onChange={(v) => setProtocolFilter(v)}
                options={[
                  { value: 'TODOS', label: 'Todos los Protocolos ESD' },
                  ...uniqueProtocols.map((p) => ({ value: p, label: p })),
                ]}
              />
            </div>
            <div className="min-w-[180px]">
              <EnterpriseSelect
                size="xs"
                value={auditorFilter}
                onChange={(v) => setAuditorFilter(v)}
                options={[
                  { value: 'TODOS', label: 'Todos los Auditores' },
                  ...uniqueAuditors.map((au) => ({ value: au, label: au })),
                ]}
              />
            </div>
            <div className="min-w-[175px]">
              <EnterpriseSelect
                size="xs"
                value={shiftFilter}
                onChange={(v) => setShiftFilter(v)}
                options={[
                  { value: 'TODOS', label: `Todos los Turnos (${configuredShiftLabels.length})` },
                  ...configuredShiftLabels.map((shLabel) => ({ value: shLabel, label: shLabel })),
                ]}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onQuickExportDataset && (
              <>
                <button
                  type="button"
                  onClick={() => onQuickExportDataset('MASTER_EAV_PIVOT', 'CSV_DOWNLOAD')}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  Exportar S20.20 (CSV)
                </button>
                <button
                  type="button"
                  onClick={() => onQuickExportDataset('MASTER_EAV_PIVOT', 'JSON_DOWNLOAD')}
                  className="px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  Power BI / JSON
                </button>
                <button
                  type="button"
                  onClick={() => onQuickExportDataset('ASSETS_INVENTORY', 'CSV_DOWNLOAD')}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  Censo Activos
                </button>
                <button
                  type="button"
                  onClick={() => onQuickExportDataset('CAPA_TICKETS', 'CSV_DOWNLOAD')}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold cursor-pointer"
                >
                  Reporte CAPA
                </button>
              </>
            )}
            {onNavigateDataHub && (
              <button
                type="button"
                onClick={onNavigateDataHub}
                className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 text-[11px] font-extrabold cursor-pointer"
              >
                DataHub
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* 2. 5 MICRO-CARDS KPI EJECUTIVAS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Card className="p-3.5">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 tabular-nums">{execKpis.totalAssets}</span>
            <span className="text-[11px] font-extrabold uppercase text-slate-600">Activos Totales</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">{execKpis.inNorm} en norma</p>
        </Card>
        <Card className="p-3.5">
          <div className="flex items-baseline gap-2">
            <span
              className={`text-2xl font-black tabular-nums ${
                execKpis.compliancePct >= biConfig.targets.compliance_goal_pct
                  ? 'text-emerald-600'
                  : execKpis.compliancePct >= 70
                    ? 'text-amber-600'
                    : 'text-rose-600'
              }`}
            >
              {execKpis.compliancePct}%
            </span>
            <span className="text-[11px] font-extrabold uppercase text-slate-600">Cumplimiento</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Meta S20.20: {biConfig.targets.compliance_goal_pct}%
          </p>
        </Card>
        <Card className="p-3.5">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-600 tabular-nums">{execKpis.expired}</span>
            <span className="text-[11px] font-extrabold uppercase text-slate-600">Est. Vencidas</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">{execKpis.expiring} por vencer</p>
        </Card>
        <Card className="p-3.5">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 tabular-nums">{execKpis.totalAudits}</span>
            <span className="text-[11px] font-extrabold uppercase text-slate-600">Auditorías</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">{execKpis.passedAudits} aprobadas</p>
        </Card>
        <Card className="p-3.5">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-amber-600 tabular-nums">{execKpis.openTickets}</span>
            <span className="text-[11px] font-extrabold uppercase text-slate-600">Tickets Abiertos</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">CAPA pendientes</p>
        </Card>
      </div>

      {/* 3. PESTAÑAS ANALÍTICAS (1. CUMPLIMIENTO Y FALLAS | 2. PROTOCOLOS Y ÁREAS | 3. AUDITORES) */}
      <Card className="p-1.5 flex flex-wrap gap-1.5 w-fit">
        {([
          ['cumplimiento', `1. CUMPLIMIENTO Y FALLAS ESD`, filteredRecords.length],
          ['protocolos', `2. PROTOCOLOS Y ÁREAS EPA`, protocolSummary.length],
          ['auditores', `3. DESEMPEÑO POR AUDITOR`, auditorStats.length],
        ] as const).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition ${
              subTab === key
                ? 'bg-[#c8102e] text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>{label}</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                subTab === key ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {count}
            </span>
          </button>
        ))}
      </Card>

      {/* SUB-TAB 1: CUMPLIMIENTO Y FALLAS ESD */}
      {subTab === 'cumplimiento' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {biConfig.widgets.pareto && (
              <ParetoWidget
                paretoSlice={paretoSlice}
                onSliceChange={onParetoSliceChange}
                paretoBars={scopedParetoBars}
                onDrillDownBar={(k) => setLocalDrill(makeParetoDrillFilter(k))}
              />
            )}
            {biConfig.widgets.heatmap && (
              <HeatmapWidget
                heatmapMode={heatmapMode}
                onModeChange={onHeatmapModeChange}
                matrix={scopedHeatmap}
                onDrillDownCell={(row, col) => setLocalDrill(makeHeatmapDrillFilter(row, col))}
              />
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* VOLUMEN DE AUDITORÍAS Y FALLAS ESD (GRÁFICA COMBO SVG) */}
            {biConfig.widgets.volume_trend && (
              <Card className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                      Volumen de Auditorías y Fallas ESD
                    </h4>
                    <div className="flex items-center gap-3 mt-1 text-[10px] font-bold text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-xs bg-cyan-500" /> AUDITORÍAS
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> FALLAS ESD
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-3 h-0.5 bg-amber-500" /> % DESV.
                      </span>
                    </div>
                  </div>
                  <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-extrabold">
                    {(['DIA', 'SEM', 'MES'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGranularity(g)}
                        className={`px-2 py-1 rounded cursor-pointer ${
                          granularity === g ? 'bg-slate-900 text-white' : 'text-slate-600'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                {volumeBuckets.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Sin registros para los filtros seleccionados.
                  </div>
                ) : (
                  <div className="w-full overflow-x-auto">
                    <svg viewBox="0 0 460 180" className="w-full h-44">
                      {/* Líneas guía */}
                      {[30, 80, 130].map((y) => (
                        <line key={y} x1="24" y1={y} x2="444" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                      ))}
                      {volumeBuckets.map((b, idx) => {
                        const slotW = 410 / Math.max(1, volumeBuckets.length);
                        const x = 30 + idx * slotW + slotW * 0.15;
                        const barW = Math.min(28, slotW * 0.34);
                        const hTotal = Math.max(4, (b.total / maxBucketTotal) * 110);
                        const hFails = b.fails > 0 ? Math.max(4, (b.fails / maxBucketTotal) * 110) : 0;
                        return (
                          <g key={b.label}>
                            <rect
                              x={x}
                              y={140 - hTotal}
                              width={barW}
                              height={hTotal}
                              rx={3}
                              fill="#06b6d4"
                            >
                              <title>{`${b.label}: ${b.total} auditorías`}</title>
                            </rect>
                            {hFails > 0 && (
                              <rect
                                x={x + barW + 3}
                                y={140 - hFails}
                                width={barW}
                                height={hFails}
                                rx={3}
                                fill="#e11d48"
                              >
                                <title>{`${b.label}: ${b.fails} fallas (${b.devPct}%)`}</title>
                              </rect>
                            )}
                            <text
                              x={x + barW}
                              y={162}
                              textAnchor="middle"
                              fontSize="10"
                              fill="#64748b"
                              fontFamily="monospace"
                            >
                              {b.label}
                            </text>
                          </g>
                        );
                      })}
                      {/* Línea de % Desviación */}
                      {volumeBuckets.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="2.5"
                          points={volumeBuckets
                            .map((b, idx) => {
                              const slotW = 410 / volumeBuckets.length;
                              const cx = 30 + idx * slotW + slotW * 0.45;
                              const cy = 140 - (b.devPct / 100) * 110;
                              return `${cx},${cy}`;
                            })
                            .join(' ')}
                        />
                      )}
                      {volumeBuckets.map((b, idx) => {
                        const slotW = 410 / Math.max(1, volumeBuckets.length);
                        const cx = 30 + idx * slotW + slotW * 0.45;
                        const cy = 140 - (b.devPct / 100) * 110;
                        return (
                          <g key={`pt-${b.label}`}>
                            <circle cx={cx} cy={cy} r="4" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
                            <text x={cx} y={Math.max(14, cy - 8)} textAnchor="middle" fontSize="9" fontWeight="700" fill="#b45309">
                              {b.devPct}%
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                )}
              </Card>
            )}

            {/* ÁREAS EPA CON MAYOR INCIDENCIA ESD */}
            {biConfig.widgets.areas_ranking && (
              <Card className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    Áreas EPA con Mayor Incidencia ESD
                  </h4>
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold">
                    {filteredRecords.length} registros
                  </span>
                </div>
                {areasRanking.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Sin registros para clasificar en los filtros actuales.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {areasRanking.map((ar) => (
                      <div key={ar.area} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 truncate">{ar.area}</span>
                          <span className="font-mono text-[11px] text-slate-600 shrink-0">
                            <strong className={ar.fails > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                              {ar.fails} fallas
                            </strong>{' '}
                            / {ar.total} aud. ({ar.failPct}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${ar.fails > 0 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                            style={{ width: `${Math.max(6, ar.fails > 0 ? ar.failPct : 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: PROTOCOLOS Y ÁREAS EPA + TENDENCIA CIENTÍFICA LOG10 */}
      {subTab === 'protocolos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
              Cumplimiento y Tiempo de Ciclo por Protocolo ESD
            </h4>
            <div className="divide-y divide-slate-100 text-xs">
              {protocolSummary.map((p) => (
                <div key={p.protocol} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900">{p.protocol}</div>
                    <div className="text-[11px] text-slate-500">
                      {p.pass}/{p.total} conformes · Ciclo promedio: <strong>{p.avgCycle} min</strong>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full font-mono text-xs font-extrabold border ${
                      p.pct >= biConfig.targets.compliance_goal_pct
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {p.pct}%
                  </span>
                </div>
              ))}
            </div>
          </Card>

          {biConfig.widgets.log10_chart && (
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  Tendencia Científica log10(Ω) vs Límites S20.20 (10⁶–10⁹)
                </h4>
                <span className="font-mono text-[10px] text-slate-500">Escala log10</span>
              </div>
              {log10Points.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">Sin lecturas log10 en este rango.</div>
              ) : (
                <svg viewBox="0 0 460 175" className="w-full h-44">
                  {/* Banda aceptable S20.20: log10 6.0 a 9.0 (rango visual 4..11) */}
                  <rect x="30" y={150 - ((9 - 4) / 7) * 130} width="415" height={((9 - 6) / 7) * 130} fill="#10b98118" />
                  <line x1="30" y1={150 - ((9 - 4) / 7) * 130} x2="445" y2={150 - ((9 - 4) / 7) * 130} stroke="#e11d48" strokeDasharray="4 3" />
                  <text x="34" y={150 - ((9 - 4) / 7) * 130 - 4} fontSize="9" fill="#e11d48" fontFamily="monospace">
                    Lím. Máx 10^9 Ω (9.0)
                  </text>
                  <line x1="30" y1={150 - ((6 - 4) / 7) * 130} x2="445" y2={150 - ((6 - 4) / 7) * 130} stroke="#059669" strokeDasharray="4 3" />
                  <text x="34" y={150 - ((6 - 4) / 7) * 130 + 11} fontSize="9" fill="#059669" fontFamily="monospace">
                    Lím. Mín 10^6 Ω (6.0)
                  </text>
                  {log10Points.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#1e40af"
                      strokeWidth="2"
                      points={log10Points
                        .map((pt, idx) => {
                          const x = 45 + (idx / Math.max(1, log10Points.length - 1)) * 380;
                          const val = Math.min(10.8, Math.max(4.2, Number(pt.valor_log10)));
                          const y = 150 - ((val - 4) / 7) * 130;
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                  )}
                  {log10Points.map((pt, idx) => {
                    const x = 45 + (idx / Math.max(1, log10Points.length - 1)) * 380;
                    const val = Math.min(10.8, Math.max(4.2, Number(pt.valor_log10)));
                    const y = 150 - ((val - 4) / 7) * 130;
                    const bad = val > 9 || val < 6;
                    return (
                      <g key={pt.id_auditoria}>
                        <circle cx={x} cy={y} r="4.5" fill={bad ? '#e11d48' : '#1e40af'} stroke="#ffffff" strokeWidth="1.5">
                          <title>{`${pt.id_activo}: log10=${pt.valor_log10} (${pt.dictamen})`}</title>
                        </circle>
                        <text x={x} y="166" textAnchor="middle" fontSize="9" fill="#64748b" fontFamily="monospace">
                          {pt.id_activo.slice(-4)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </Card>
          )}
        </div>
      )}

      {/* SUB-TAB 3: DESEMPEÑO POR AUDITOR */}
      {subTab === 'auditores' && (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Tablero de Desempeño y Tiempos de Ciclo por Auditor
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-white">
                <tr>
                  <th className="px-4 py-2.5">Auditor</th>
                  <th className="px-4 py-2.5 text-center">Auditorías</th>
                  <th className="px-4 py-2.5 text-center">Conformes</th>
                  <th className="px-4 py-2.5 text-center">Hallazgos / Fallas</th>
                  <th className="px-4 py-2.5 text-center">Tiempo Ciclo Prom.</th>
                  <th className="px-4 py-2.5 text-right">Efectividad SLA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {auditorStats.map((au) => (
                  <tr
                    key={au.auditor}
                    onClick={() => setAuditorFilter(auditorFilter === au.auditor ? 'TODOS' : au.auditor)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{au.auditor}</td>
                    <td className="px-4 py-2.5 text-center font-mono font-bold">{au.total}</td>
                    <td className="px-4 py-2.5 text-center font-mono text-emerald-700 font-bold">{au.pass}</td>
                    <td className="px-4 py-2.5 text-center font-mono text-rose-600 font-bold">{au.fails}</td>
                    <td className="px-4 py-2.5 text-center font-mono">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          au.avgCycle <= biConfig.targets.optimal_cycle_min
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {au.avgCycle} min
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold">{au.passPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 4. TABLA DE TRAZABILIDAD DRILL-DOWN */}
      {biConfig.widgets.drilldown_table && (
        <div ref={drillDownTableRef} className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-[var(--token-text-primary)]">
                Registros de Trazabilidad Analítica
              </h3>
              <span className="px-2 py-0.5 rounded-[var(--token-radius-md)] text-xs font-semibold bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] tabular-nums">
                {scopedDrillRecords.length} de {filteredRecords.length}
              </span>
              {localDrill && (
                <ActiveFilterChip
                  label={localDrill.label}
                  onClear={() => {
                    setLocalDrill(null);
                    onClearDrillDown();
                  }}
                />
              )}
            </div>
            <span className="text-xs text-[var(--token-text-muted)]">
              Clic en una fila para inspeccionar el activo
            </span>
          </div>

          {scopedDrillRecords.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-sm text-[var(--token-text-muted)]">
                Sin registros analíticos coincidentes con la selección.
              </p>
            </Card>
          ) : (
            <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
              {scopedDrillRecords.map((rec) => {
                const matchedStation = stationById.get(rec.id_activo);
                const canOpen = Boolean(matchedStation);
                return (
                  <button
                    key={rec.id}
                    type="button"
                    disabled={!canOpen}
                    onClick={() => matchedStation && onOpenStation(matchedStation)}
                    className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                      canOpen ? 'hover:bg-[var(--token-surface-hover)] cursor-pointer' : 'opacity-75 cursor-default'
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
      )}

      {/* CONSTRUCTOR BI DRAWER */}
      <BiBuilderDrawer
        open={builderOpen}
        config={biConfig}
        currentFilterSummary={{ period, plant: plantFilter, granularity, subTab }}
        onClose={() => setBuilderOpen(false)}
        onChangeConfig={setBiConfig}
        onApplyPreset={(pr) => {
          setPeriod(pr.period as PeriodKey);
          setPlantFilter(pr.plant);
          setGranularity(pr.granularity);
          setSubTab(pr.subTab);
        }}
        onPersistConfig={onPersistBiConfig}
      />
    </div>
  );
};
