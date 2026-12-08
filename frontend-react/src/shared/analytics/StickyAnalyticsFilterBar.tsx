import React, { useMemo, useState } from 'react';
import type {
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  PlantShiftDto,
  TenantWorkTeamDto,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { AnchoredPopover, BrandIcon } from '../ui/EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from '../ui/EnterpriseSelect';
import {
  buildAppliedFilterChips,
  buildCascadingOrgLevelSelectors,
  DATE_PRESET_LABELS,
  INITIAL_EXECUTIVE_FILTERS,
  type ExecutiveAnalyticsFilters,
  type ExecutiveDatePreset,
} from './analyticsFilterModel';

export type ExecutiveExportAction =
  | 'EXCEL_XLSX'
  | 'GOOGLE_SHEETS'
  | 'PPTX_DECK'
  | 'GOOGLE_SLIDES';

export interface StickyAnalyticsFilterBarProps {
  filters: ExecutiveAnalyticsFilters;
  onChange: (next: ExecutiveAnalyticsFilters) => void;
  totalCount: number;
  filteredCount: number;
  countUnitLabel?: string;
  plants: WorkspacePlantCatalogItem[];
  areas: WorkspaceAreaCatalogItem[];
  orgNodes: OrgHierarchyNodeDto[];
  orgLevelLabels?: OrgHierarchyLevelLabelsConfig;
  shifts: PlantShiftDto[];
  workTeams: TenantWorkTeamDto[];
  protocols: string[];
  onExportAnalysis?: (action: ExecutiveExportAction) => void | Promise<void>;
  exporting?: boolean;
  capturedChartsCount?: number;
}

const DEFAULT_TEAM_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'CALIDAD', label: 'Calidad y Metrología' },
  { value: 'MANTENIMIENTO', label: 'Mantenimiento Eléctrico / Tierras' },
  { value: 'INGENIERIA', label: 'Ingeniería de Procesos' },
  { value: 'PRODUCCION', label: 'Producción / Piso' },
];

const STATUS_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'ALL', label: 'Todos los estados' },
  { value: 'CUMPLE', label: 'En norma', badge: 'OK', badgeTone: 'emerald' },
  { value: 'POR_VENCER', label: 'Por vencer (≤ 7 días)', badge: 'PRÓX', badgeTone: 'amber' },
  { value: 'VENCIDO', label: 'Vencido', badge: 'VENC', badgeTone: 'rose' },
  { value: 'FALLA', label: 'Falla crítica', badge: 'FALLA', badgeTone: 'rose' },
  { value: 'SIN_AUDITORIA', label: 'Sin verificar', badge: 'PEND', badgeTone: 'slate' },
  { value: 'CRITICA', label: 'Severidad crítica (Acción Correctiva)', badge: 'CRÍT', badgeTone: 'rose' },
  { value: 'ALTA', label: 'Severidad alta (Acción Correctiva)', badge: 'ALTA', badgeTone: 'amber' },
];

const DATE_PRESETS: ReadonlyArray<ExecutiveDatePreset> = [
  'ALL',
  'TODAY',
  '7D',
  'MONTH',
  'QUARTER',
  'CUSTOM',
];

/**
 * Barra superior fija (Sticky Top Filter Bar) de filtros inteligentes en cascada,
 * cross-filtering activo con chips limpiables en 1 clic y exportación dual (Excel/Sheets + PPTX/Slides).
 */
export const StickyAnalyticsFilterBar: React.FC<StickyAnalyticsFilterBarProps> = ({
  filters,
  onChange,
  totalCount,
  filteredCount,
  countUnitLabel = 'estaciones',
  plants,
  areas,
  orgNodes,
  orgLevelLabels,
  shifts,
  workTeams,
  protocols,
  onExportAnalysis,
  exporting = false,
  capturedChartsCount = 0,
}) => {
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const cascadingAreas = useMemo(() => {
    if (filters.plantId === 'ALL') return areas;
    return areas.filter((a) => a.id_planta === filters.plantId);
  }, [areas, filters.plantId]);

  const orgSelectors = useMemo(
    () =>
      buildCascadingOrgLevelSelectors(orgNodes, filters.plantId, filters.orgLevels, orgLevelLabels),
    [orgNodes, filters.plantId, filters.orgLevels, orgLevelLabels]
  );

  // Mostrar niveles intermedios de jerarquía (Nave / Cuadrante / Línea) sin duplicar Planta (N1) si ya hay selector de Planta
  const visibleOrgSelectors = useMemo(() => {
    if (plants.length > 0) {
      return orgSelectors.filter((s) => s.depth >= 2 && s.nodes.length > 0);
    }
    return orgSelectors.filter((s) => s.nodes.length > 0);
  }, [orgSelectors, plants.length]);

  const shiftOptions = useMemo<EnterpriseSelectOption[]>(() => {
    const names = Array.from(
      new Set([
        ...shifts
          .filter((s) => s.activo !== false)
          .map((s) => (s.codigo_turno ? `${s.nombre_turno} (${s.codigo_turno})` : s.nombre_turno)),
        'Matutino',
        'Vespertino',
        'Nocturno',
      ])
    ).filter(Boolean);
    return [{ value: 'ALL', label: 'Todos los turnos' }, ...names.map((n) => ({ value: n, label: n }))];
  }, [shifts]);

  const teamOptions = useMemo<EnterpriseSelectOption[]>(() => {
    const configured = workTeams
      .filter((t) => t.activo !== false)
      .map((t) => ({
        value: t.team_id,
        label: t.nombre,
        meta: t.especialidad_libre || undefined,
      }));
    const list = configured.length > 0 ? configured : DEFAULT_TEAM_OPTIONS;
    return [{ value: 'ALL', label: 'Todos los equipos' }, ...list];
  }, [workTeams]);

  const protocolOptions = useMemo<EnterpriseSelectOption[]>(() => {
    const unique = Array.from(new Set(protocols.filter(Boolean))).sort();
    return [
      { value: 'ALL', label: 'Todas las normas / protocolos' },
      ...unique.map((p) => ({ value: p, label: p })),
    ];
  }, [protocols]);

  const appliedChips = useMemo(
    () =>
      buildAppliedFilterChips(filters, {
        plants,
        areas,
        orgNodes,
        orgLevelLabels,
        workTeams,
      }),
    [filters, plants, areas, orgNodes, orgLevelLabels, workTeams]
  );

  const hasAnyFilter = appliedChips.length > 0;

  const activeAdvancedCount =
    (filters.plantId !== 'ALL' ? 1 : 0) +
    (filters.areaId !== 'ALL' ? 1 : 0) +
    (filters.shift !== 'ALL' ? 1 : 0) +
    (filters.team !== 'ALL' ? 1 : 0) +
    (filters.status !== 'ALL' ? 1 : 0) +
    (filters.protocol !== 'ALL' ? 1 : 0) +
    Object.keys(filters.orgLevels).length;

  return (
    <div className="sticky top-0 z-20 -mx-1 px-1 py-1 bg-[var(--token-surface-canvas)]/92 backdrop-blur-md">
      <div className="rounded-xl border border-slate-200/90 bg-white shadow-xs px-3.5 py-2.5 space-y-2.5">
        {/* Fila única Lean: Buscador + Periodo + Botón Filtros Avanzados + Contador + Exportar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1 min-w-[200px] max-w-[340px]">
              <BrandIcon
                name="search"
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={filters.searchQuery}
                onChange={(e) => onChange({ ...filters, searchQuery: e.target.value })}
                placeholder="Buscar por folio, estación o área..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div className="w-40 shrink-0">
              <EnterpriseSelect
                size="xs"
                searchable={false}
                ariaLabel="Periodo de fechas"
                value={filters.datePreset}
                onChange={(v) => {
                  const preset = v as ExecutiveDatePreset;
                  onChange({
                    ...filters,
                    datePreset: preset,
                    ...(preset !== 'CUSTOM' ? { dateFrom: '', dateTo: '' } : {}),
                  });
                }}
                options={DATE_PRESETS.map((preset) => ({
                  value: preset,
                  label: preset === 'ALL' ? 'Periodo: Todo' : DATE_PRESET_LABELS[preset],
                }))}
              />
            </div>

            {filters.datePreset === 'CUSTOM' && (
              <div className="inline-flex items-center gap-1.5 text-xs">
                <input
                  type="date"
                  aria-label="Fecha desde"
                  value={filters.dateFrom}
                  onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#0078d4]"
                />
                <span className="text-slate-400">→</span>
                <input
                  type="date"
                  aria-label="Fecha hasta"
                  value={filters.dateTo}
                  onChange={(e) => onChange({ ...filters, dateTo: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#0078d4]"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowMoreFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                showMoreFilters || activeAdvancedCount > 0
                  ? 'bg-[#eef4fb] border-[#0F4C81]/30 text-[#0F4C81]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <BrandIcon name="layers" size={12} />
              <span>Filtros avanzados</span>
              {activeAdvancedCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#0F4C81] text-white text-[10px] font-extrabold tabular-nums">
                  {activeAdvancedCount}
                </span>
              )}
              <BrandIcon name={showMoreFilters ? 'chevronDown' : 'chevronRight'} size={11} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold tabular-nums">
              {filteredCount} de {totalCount} {countUnitLabel}
            </span>

            {onExportAnalysis && (
              <AnchoredPopover
                className="w-80"
                renderTrigger={(triggerProps) => (
                  <button
                    type="button"
                    disabled={exporting}
                    {...triggerProps}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0c3c66] text-white text-xs font-bold cursor-pointer shadow-xs transition-colors disabled:opacity-60 shrink-0"
                  >
                    <BrandIcon name="download" size={13} />
                    <span>{exporting ? 'Generando...' : 'Exportar Análisis'}</span>
                    <BrandIcon name="chevronDown" size={11} />
                  </button>
                )}
              >
                {(closePopover) => (
                  <div className="p-2 space-y-2 text-xs">
                    <div className="px-2 py-1 border-b border-slate-100">
                      <div className="font-extrabold text-slate-900">
                        Exportar con filtros actuales
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {filteredCount} {countUnitLabel} en alcance
                        {capturedChartsCount > 0 ? ` · ${capturedChartsCount} gráficas activas` : ''}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Exportar a Excel / Sheets
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          closePopover();
                          void onExportAnalysis('EXCEL_XLSX');
                        }}
                        className="w-full flex items-start gap-2.5 px-2 py-2 rounded-lg hover:bg-emerald-50/70 text-left cursor-pointer transition-colors"
                      >
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[10px] font-extrabold shrink-0">
                          XLSX
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold text-slate-900">
                            Exportar a Excel (.xlsx)
                          </span>
                          <span className="block text-[10px] text-slate-500">
                            Portada con filtros activos, resumen por ubicación y registros filtrados
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closePopover();
                          void onExportAnalysis('GOOGLE_SHEETS');
                        }}
                        className="w-full flex items-start gap-2.5 px-2 py-2 rounded-lg hover:bg-emerald-50/70 text-left cursor-pointer transition-colors"
                      >
                        <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-mono text-[10px] font-extrabold shrink-0">
                          GS
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold text-slate-900">
                            Exportar a Google Sheets
                          </span>
                          <span className="block text-[10px] text-slate-500">
                            Crea una hoja de cálculo directa en tu Google Drive con lo filtrado
                          </span>
                        </span>
                      </button>
                    </div>

                    <div className="space-y-1 pt-1.5 border-t border-slate-100">
                      <div className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Generar Presentación
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          closePopover();
                          void onExportAnalysis('PPTX_DECK');
                        }}
                        className="w-full flex items-start gap-2.5 px-2 py-2 rounded-lg hover:bg-orange-50/70 text-left cursor-pointer transition-colors"
                      >
                        <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 font-mono text-[10px] font-extrabold shrink-0">
                          PPTX
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold text-slate-900">
                            Generar Presentación (.pptx)
                          </span>
                          <span className="block text-[10px] text-slate-500">
                            Diapositivas con indicadores y capturas HD de las gráficas filtradas
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closePopover();
                          void onExportAnalysis('GOOGLE_SLIDES');
                        }}
                        className="w-full flex items-start gap-2.5 px-2 py-2 rounded-lg hover:bg-amber-50/70 text-left cursor-pointer transition-colors"
                      >
                        <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white font-mono text-[10px] font-extrabold shrink-0">
                          SL
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold text-slate-900">
                            Generar en Google Slides
                          </span>
                          <span className="block text-[10px] text-slate-500">
                            Publica la presentación ejecutiva directo en tu Google Drive
                          </span>
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </AnchoredPopover>
            )}
          </div>
        </div>

        {/* Panel colapsable Lean: Filtros avanzados bajo demanda (Planta, Área, Turno, Equipo, Estado, Norma + niveles dinámicos) */}
        {showMoreFilters && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-2 border-t border-slate-100 text-xs">
          <EnterpriseSelect
            size="xs"
            searchable
            value={filters.plantId}
            onChange={(v) =>
              onChange({
                ...filters,
                plantId: v,
                areaId: 'ALL',
                orgLevels: {},
              })
            }
            options={[
              {
                value: 'ALL',
                label: `${orgLevelLabels?.level_1 || 'Planta'}: Todas (${plants.length})`,
              },
              ...plants.map((pl) => ({ value: pl.id_planta, label: pl.nombre_planta })),
            ]}
          />

          <EnterpriseSelect
            size="xs"
            searchable
            value={filters.areaId}
            onChange={(v) => onChange({ ...filters, areaId: v })}
            options={[
              {
                value: 'ALL',
                label: `${orgLevelLabels?.level_2 || 'Área'}: Todas (${cascadingAreas.length})`,
              },
              ...cascadingAreas.map((ar) => ({ value: ar.id_area, label: ar.nombre_area })),
            ]}
          />

          <EnterpriseSelect
            size="xs"
            searchable={false}
            value={filters.shift}
            onChange={(v) => onChange({ ...filters, shift: v })}
            options={shiftOptions}
          />

          <EnterpriseSelect
            size="xs"
            searchable
            value={filters.team}
            onChange={(v) => onChange({ ...filters, team: v })}
            options={teamOptions}
          />

          <EnterpriseSelect
            size="xs"
            searchable={false}
            value={filters.status}
            onChange={(v) => onChange({ ...filters, status: v })}
            options={STATUS_OPTIONS}
          />

          <EnterpriseSelect
            size="xs"
            searchable
            value={filters.protocol}
            onChange={(v) => onChange({ ...filters, protocol: v })}
            options={protocolOptions}
          />
        </div>
        )}

        {/* Fila opcional: Niveles dinámicos de ubicación configurados por la empresa (Nave -> Cuadrante -> Línea) */}
        {showMoreFilters && visibleOrgSelectors.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-xs">
            {visibleOrgSelectors.map((lvl) => (
              <div key={`sticky-org-${lvl.depth}`}>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  {lvl.label}
                </label>
                <EnterpriseSelect
                  size="xs"
                  searchable
                  value={lvl.selectedValue}
                  onChange={(nextId) => {
                    const nextLevels: Record<number, string> = {};
                    for (const [k, v] of Object.entries(filters.orgLevels)) {
                      if (Number(k) < lvl.depth) nextLevels[Number(k)] = v;
                    }
                    if (nextId && nextId !== 'ALL') {
                      nextLevels[lvl.depth] = nextId;
                    }
                    onChange({ ...filters, orgLevels: nextLevels });
                  }}
                  options={[
                    { value: 'ALL', label: `Todos (${lvl.nodes.length})` },
                    ...lvl.nodes.map((n) => ({
                      value: n.node_id,
                      label: n.nombre,
                      meta: n.path_materialized,
                    })),
                  ]}
                />
              </div>
            ))}
          </div>
        )}

        {/* Fila de chips activos (incluye Cross-Filter de gráficas con limpieza en 1 clic) */}
        {hasAnyFilter && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mr-0.5">
              Filtros activos:
            </span>
            {appliedChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => onChange(chip.onClear())}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-bold cursor-pointer transition-colors ${
                  chip.isCrossFilter
                    ? 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'
                    : 'bg-sky-50 text-[#0F4C81] border-sky-200 hover:bg-sky-100'
                }`}
              >
                <span>{chip.label}</span>
                <BrandIcon name="x" size={11} />
              </button>
            ))}
            <button
              type="button"
              onClick={() => onChange(INITIAL_EXECUTIVE_FILTERS)}
              className="ml-auto px-2.5 py-0.5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold cursor-pointer transition-colors"
            >
              Limpiar todo
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
