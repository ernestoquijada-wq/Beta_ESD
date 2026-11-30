import React, { useMemo, useState } from 'react';
import {
  ActiveFilterChip,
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

export interface ModuleCollectionScaffoldProps<T, K extends string> {
  items: T[];
  predicates: Record<K, (item: T) => boolean>;
  kpiCards: ReadonlyArray<KpiCardDescriptor<K>>;
  kpiLabels: Record<K, string>;
  defaultTitle: string;
  subtitle?: string;
  defaultStatusDotColor?: string;
  searchPlaceholder: string;
  getSearchableFields: (item: T) => ReadonlyArray<string | undefined | null>;
  renderBetweenKpisAndHeader?: React.ReactNode;
  renderDisclosureContent?: (helpers: {
    hasFilter: boolean;
    searchQuery: string;
    clearAll: () => void;
  }) => React.ReactNode;
  disclosureTitle?: string;
  renderContent: (helpers: {
    visibleItems: T[];
    layout: 'list' | 'grid';
    activeFilter: K | null;
  }) => React.ReactNode;
  containerClassName?: string;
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
  getSearchableFields,
  renderBetweenKpisAndHeader,
  renderDisclosureContent,
  disclosureTitle,
  renderContent,
  containerClassName = 'mwg-module-scope space-y-3.5',
}: ModuleCollectionScaffoldProps<T, K>) {
  const [layout, setLayout] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const { activeFilter, toggleFilter, clearFilter, filteredItems, counts } =
    useKpiFilter<T, K>(items, predicates);

  const visibleItems = useMemo(
    () => filterCollectionByQuery(filteredItems, searchQuery, getSearchableFields),
    [filteredItems, searchQuery, getSearchableFields]
  );

  const hasFilter = activeFilter !== null;
  const clearAll = () => {
    clearFilter();
    setSearchQuery('');
  };

  const kpiGridCount: 4 | 5 | 6 =
    kpiCards.length <= 4 ? 4 : kpiCards.length === 5 ? 5 : 6;

  return (
    <section className={containerClassName}>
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

      {renderBetweenKpisAndHeader}

      <ModuleCollectionHeader
        title={activeFilter ? kpiLabels[activeFilter] : defaultTitle}
        subtitle={subtitle}
        statusDotColor={hasFilter ? 'bg-[var(--token-brand-primary)]' : defaultStatusDotColor}
        countLabel={`${visibleItems.length} de ${items.length}`}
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
              label="Filtros"
              title={disclosureTitle}
            />
          ) : undefined
        }
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={searchPlaceholder}
        viewToggle={<ViewToggle mode={layout} onChange={setLayout} />}
      />

      {renderDisclosureContent && (
        <DisclosureSection expanded={showFilters}>
          {renderDisclosureContent({ hasFilter, searchQuery, clearAll })}
        </DisclosureSection>
      )}

      {renderContent({ visibleItems, layout, activeFilter })}
    </section>
  );
}
