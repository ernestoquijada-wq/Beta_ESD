import React, { useMemo, useState } from 'react';
import {
  ActiveFilterChip,
  BrandIcon,
  DisclosureSection,
  DisclosureTrigger,
  KpiGrid,
  MetricCard,
  ModuleCollectionHeader,
  ViewToggle,
  useKpiFilter,
} from './EnterpriseDesignSystem';
import {
  filterCollectionByQuery,
  resolveKpiCardInteraction,
  type KpiCardDescriptor,
} from './collectionFilter';

export type { KpiCardDescriptor };

const COMPACT_PILL_TONE: Record<string, { idle: string; active: string; dot: string }> = {
  indigo: {
    idle: 'bg-gradient-to-r from-indigo-50 to-indigo-100/80 border-indigo-200 text-indigo-800 hover:from-indigo-100 hover:to-indigo-100',
    active: 'bg-gradient-to-r from-indigo-600 to-indigo-700 border-indigo-700 text-white shadow-xs',
    dot: 'bg-indigo-600',
  },
  rose: {
    idle: 'bg-gradient-to-r from-rose-50 to-rose-100/80 border-rose-200 text-rose-800 hover:from-rose-100 hover:to-rose-100',
    active: 'bg-gradient-to-r from-rose-600 to-rose-700 border-rose-700 text-white shadow-xs',
    dot: 'bg-rose-600',
  },
  orange: {
    idle: 'bg-gradient-to-r from-orange-50 to-orange-100/80 border-orange-200 text-orange-900 hover:from-orange-100 hover:to-orange-100',
    active: 'bg-gradient-to-r from-orange-600 to-orange-700 border-orange-700 text-white shadow-xs',
    dot: 'bg-orange-600',
  },
  amber: {
    idle: 'bg-gradient-to-r from-amber-50 to-amber-100/80 border-amber-200 text-amber-900 hover:from-amber-100 hover:to-amber-100',
    active: 'bg-gradient-to-r from-amber-600 to-amber-700 border-amber-700 text-white shadow-xs',
    dot: 'bg-amber-500',
  },
  emerald: {
    idle: 'bg-gradient-to-r from-emerald-50 to-emerald-100/80 border-emerald-200 text-emerald-800 hover:from-emerald-100 hover:to-emerald-100',
    active: 'bg-gradient-to-r from-emerald-600 to-emerald-700 border-emerald-700 text-white shadow-xs',
    dot: 'bg-emerald-600',
  },
  blue: {
    idle: 'bg-gradient-to-r from-sky-50 to-blue-100/80 border-sky-200 text-[#0f4c81] hover:from-sky-100 hover:to-blue-100',
    active: 'bg-gradient-to-r from-[#0f4c81] to-[#0078d4] border-[#0f4c81] text-white shadow-xs',
    dot: 'bg-[#0078d4]',
  },
  slate: {
    idle: 'bg-gradient-to-r from-slate-50 to-slate-100 border-slate-200 text-slate-700 hover:from-slate-100 hover:to-slate-200/70',
    active: 'bg-gradient-to-r from-slate-700 to-slate-900 border-slate-900 text-white shadow-xs',
    dot: 'bg-slate-500',
  },
  gray: {
    idle: 'bg-gradient-to-r from-slate-50 to-slate-100 border-slate-200 text-slate-700 hover:from-slate-100 hover:to-slate-200/70',
    active: 'bg-gradient-to-r from-slate-700 to-slate-900 border-slate-900 text-white shadow-xs',
    dot: 'bg-slate-500',
  },
};

export interface ModuleCollectionScaffoldProps<T, K extends string> {
  items: T[];
  predicates: Record<K, (item: T) => boolean>;
  kpiCards: ReadonlyArray<KpiCardDescriptor<K>>;
  kpiLabels: Record<K, string>;
  defaultTitle: string;
  subtitle?: string;
  defaultStatusDotColor?: string;
  searchPlaceholder: string;
  hideSearch?: boolean;
  getSearchableFields: (item: T) => ReadonlyArray<string | undefined | null>;
  renderBetweenKpisAndHeader?: React.ReactNode;
  renderDisclosureContent?: (helpers: {
    hasFilter: boolean;
    searchQuery: string;
    clearAll: () => void;
  }) => React.ReactNode;
  disclosureTitle?: string;
  disclosureLabel?: React.ReactNode;
  defaultDisclosureOpen?: boolean;
  requireSelectionToShowItems?: boolean;
  hasExternalFilter?: boolean;
  onClearExternalFilters?: () => void;
  renderHeaderActions?: (helpers: {
    visibleItems: T[];
    activeFilter: K | null;
    hasSelection: boolean;
  }) => React.ReactNode;
  renderContent: (helpers: {
    visibleItems: T[];
    layout: 'list' | 'grid';
    activeFilter: K | null;
  }) => React.ReactNode;
  containerClassName?: string;
  collapsibleKpis?: boolean;
  kpiStorageKey?: string;
  kpiSectionTitle?: string;
}

function readPersistedBoolean(key: string | undefined, fallback: boolean): boolean {
  if (!key || typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === '0') return false;
    if (raw === '1') return true;
  } catch {
    // Ignore storage access errors
  }
  return fallback;
}

/**
 * Scaffold DRY reutilizable: unifica KpiGrid + useKpiFilter + Búsqueda + ViewToggle (list/grid)
 * para Dashboard, Calidad, CAPA e Inventario de Activos.
 */
export function ModuleCollectionScaffold<T, K extends string>({
  items,
  predicates,
  kpiCards,
  kpiLabels,
  defaultTitle,
  subtitle,
  defaultStatusDotColor = 'bg-emerald-500',
  searchPlaceholder,
  hideSearch = false,
  getSearchableFields,
  renderBetweenKpisAndHeader,
  renderDisclosureContent,
  disclosureTitle,
  disclosureLabel = 'Filtros',
  defaultDisclosureOpen = false,
  requireSelectionToShowItems = false,
  hasExternalFilter = false,
  onClearExternalFilters,
  renderHeaderActions,
  renderContent,
  containerClassName = 'mwg-module-scope space-y-3.5',
  collapsibleKpis = false,
  kpiStorageKey,
  kpiSectionTitle = 'Indicadores de Estado (prioridad de atención)',
}: ModuleCollectionScaffoldProps<T, K>) {
  const [layout, setLayout] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(defaultDisclosureOpen);
  const [showAllManual, setShowAllManual] = useState(false);
  const [kpisExpanded, setKpisExpanded] = useState<boolean>(() =>
    readPersistedBoolean(kpiStorageKey, true)
  );

  const toggleKpisExpanded = () => {
    setKpisExpanded((prev) => {
      const next = !prev;
      if (kpiStorageKey && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(kpiStorageKey, next ? '1' : '0');
        } catch {
          // Ignore storage access errors
        }
      }
      return next;
    });
  };

  const { activeFilter, toggleFilter, clearFilter, filteredItems, counts } =
    useKpiFilter<T, K>(items, predicates);

  const visibleItems = useMemo(
    () => filterCollectionByQuery(filteredItems, searchQuery, getSearchableFields),
    [filteredItems, searchQuery, getSearchableFields]
  );

  const hasFilter = activeFilter !== null;
  const hasSelection =
    !requireSelectionToShowItems ||
    hasFilter ||
    Boolean(searchQuery.trim()) ||
    hasExternalFilter ||
    showAllManual;

  const clearAll = () => {
    clearFilter();
    setSearchQuery('');
    setShowAllManual(false);
    onClearExternalFilters?.();
  };

  const kpiGridCount: 4 | 5 | 6 | 7 =
    kpiCards.length <= 4
      ? 4
      : kpiCards.length === 5
        ? 5
        : kpiCards.length === 6
          ? 6
          : 7;

  return (
    <section className={containerClassName}>
      {collapsibleKpis ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {kpisExpanded ? (
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--token-text-muted)]">
                {kpiSectionTitle}
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {kpiCards.map((card) => {
                  const { active, dimmed } = resolveKpiCardInteraction(card.key, activeFilter);
                  const tone = COMPACT_PILL_TONE[card.statusColor || 'slate'] || COMPACT_PILL_TONE.slate;
                  return (
                    <button
                      key={card.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleFilter(card.key)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                        active ? tone.active : tone.idle
                      } ${dimmed ? 'opacity-55' : ''}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : tone.dot}`}
                        aria-hidden="true"
                      />
                      <span>{card.label}</span>
                      <span className="font-mono font-extrabold tabular-nums">
                        {counts[card.key]}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={toggleKpisExpanded}
              aria-expanded={kpisExpanded}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--token-border-subtle)] bg-white hover:bg-slate-50 text-[11px] font-bold text-[var(--token-text-secondary)] cursor-pointer transition-colors shrink-0"
            >
              <BrandIcon name={kpisExpanded ? 'chevronDown' : 'chevronRight'} size={12} />
              <span>{kpisExpanded ? 'Ocultar tarjetas' : 'Mostrar tarjetas'}</span>
            </button>
          </div>

          {kpisExpanded && (
            <KpiGrid count={kpiGridCount}>
              {kpiCards.map((card) => {
                const { active, dimmed } = resolveKpiCardInteraction(card.key, activeFilter);
                return (
                  <MetricCard
                    key={card.key}
                    label={card.label}
                    value={counts[card.key]}
                    subtitle={card.subtitle}
                    icon={card.icon}
                    statusColor={card.statusColor}
                    active={active}
                    dimmed={dimmed}
                    onClick={() => toggleFilter(card.key)}
                  />
                );
              })}
            </KpiGrid>
          )}
        </div>
      ) : (
        <KpiGrid count={kpiGridCount}>
          {kpiCards.map((card) => {
            const { active, dimmed } = resolveKpiCardInteraction(card.key, activeFilter);
            return (
              <MetricCard
                key={card.key}
                label={card.label}
                value={counts[card.key]}
                subtitle={card.subtitle}
                icon={card.icon}
                statusColor={card.statusColor}
                active={active}
                dimmed={dimmed}
                onClick={() => toggleFilter(card.key)}
              />
            );
          })}
        </KpiGrid>
      )}

      {renderBetweenKpisAndHeader}

      <ModuleCollectionHeader
        title={activeFilter ? kpiLabels[activeFilter] : defaultTitle}
        subtitle={subtitle}
        statusDotColor={hasFilter ? 'bg-[var(--token-brand-primary)]' : defaultStatusDotColor}
        countLabel={
          hasSelection ? `${visibleItems.length} de ${items.length}` : `${items.length} totales`
        }
        filterChip={
          <ActiveFilterChip
            label={activeFilter ? kpiLabels[activeFilter] : null}
            onClear={clearFilter}
          />
        }
        disclosureTrigger={
          renderDisclosureContent ? (
            <DisclosureTrigger
              expanded={showFilters}
              onClick={() => setShowFilters((v) => !v)}
              label={disclosureLabel}
              title={disclosureTitle}
            />
          ) : undefined
        }
        searchValue={hideSearch ? undefined : searchQuery}
        onSearchChange={hideSearch ? undefined : setSearchQuery}
        searchPlaceholder={hideSearch ? undefined : searchPlaceholder}
        viewToggle={hasSelection ? <ViewToggle mode={layout} onChange={setLayout} /> : undefined}
        actions={renderHeaderActions?.({
          visibleItems: hasSelection ? visibleItems : items,
          activeFilter,
          hasSelection,
        })}
      />

      {renderDisclosureContent && (
        <DisclosureSection expanded={showFilters}>
          {renderDisclosureContent({ hasFilter, searchQuery, clearAll })}
        </DisclosureSection>
      )}

      {hasSelection ? (
        <>
          {requireSelectionToShowItems && showAllManual && !hasFilter && !searchQuery.trim() && !hasExternalFilter && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-600 font-medium">
                Mostrando el catálogo completo ({visibleItems.length} activos). Haz clic en una tarjeta arriba para filtrar.
              </span>
              <button
                type="button"
                onClick={() => setShowAllManual(false)}
                className="px-2 py-0.5 rounded border border-slate-300 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Ocultar listado
              </button>
            </div>
          )}
          {renderContent({ visibleItems, layout, activeFilter })}
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-[var(--token-border-strong)] bg-[var(--token-surface-card)] p-6 text-center space-y-3">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-sky-50 border border-sky-200 text-[#0f4c81] mx-auto">
            <BrandIcon name="search" size={18} />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-extrabold text-[var(--token-text-primary)]">
              Vista despejada — Selecciona un indicador o usa el Filtro Inteligente
            </h4>
            <p className="text-xs text-[var(--token-text-muted)] max-w-xl mx-auto">
              Haz clic en cualquiera de las tarjetas superiores (<strong>En Norma</strong>, <strong>Por Vencer</strong>, <strong>Vencidas</strong>, <strong>Falla ESD</strong>, etc.), escribe en el buscador o elige criterios por área, categoría y fecha para inspeccionar los activos.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {renderDisclosureContent && (
              <button
                type="button"
                onClick={() => setShowFilters(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0c3c66] text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                <BrandIcon name="cog" size={13} />
                <span>Abrir Filtro Inteligente</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAllManual(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
            >
              <BrandIcon name="layers" size={13} />
              <span>Ver todos los activos ({items.length})</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
