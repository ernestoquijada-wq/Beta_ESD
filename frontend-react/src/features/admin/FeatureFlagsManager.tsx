import React, { useMemo, useState } from 'react';
import {
  ActiveFilterChip,
  BrandIcon,
  DisclosurePanel,
  DisclosureTrigger,
  KpiGrid,
  MetricCard,
  Switch,
  ViewToggle,
  useKpiFilter,
} from '../../shared/ui/EnterpriseDesignSystem';
import {
  CLIENT_MODULE_CATEGORIES,
  type ClientModuleCategoryId,
  type ClientModuleFlagItem,
  type ClientSubFeatureItem,
} from '../../core/catalog/clientModuleCatalog';
import type { ReportExportPolicy } from '../../core/types/domain';

export type SubFeatureConfig = ClientSubFeatureItem;
export type TenantModuleFlagConfig = ClientModuleFlagItem;

type ModuleKpiKey = 'ACTIVOS' | 'PAUSADOS' | 'ESENCIALES' | 'CORPORATIVOS';

const MODULE_KPI_LABELS: Record<ModuleKpiKey, string> = {
  ACTIVOS: 'Módulos Activos',
  PAUSADOS: 'Módulos Pausados',
  ESENCIALES: 'Módulos Esenciales',
  CORPORATIVOS: 'Módulos Adicionales',
};

export interface FeatureFlagsManagerProps {
  modules: TenantModuleFlagConfig[];
  /** @deprecated Centralizado en Reportes e Inteligencia */
  reportExportPolicy?: ReportExportPolicy;
  isSaving?: boolean;
  hasUnsavedChanges?: boolean;
  onToggleModule: (moduleId: string) => void;
  onToggleSubFeature: (moduleId: string, subFeatureKey: string) => void;
  /** @deprecated Centralizado en Reportes e Inteligencia */
  onUpdateReportPolicy?: (nextPolicy: ReportExportPolicy) => void;
  onNavigateToDataHub?: () => void;
  onSaveChanges: () => Promise<void> | void;
}

interface ModuleRowProps {
  mod: TenantModuleFlagConfig;
  layout: 'list' | 'grid';
  isExpanded: boolean;
  onToggleExpand: (mod: TenantModuleFlagConfig) => void;
  onToggleModule: (mod: TenantModuleFlagConfig) => void;
  onToggleSubFeature: (moduleId: string, subFeatureKey: string) => void;
}

const ModuleFlagRow: React.FC<ModuleRowProps> = ({
  mod,
  layout,
  isExpanded,
  onToggleExpand,
  onToggleModule,
  onToggleSubFeature,
}) => {
  const activeSubsCount = mod.subFeatures.filter((s) => s.enabled).length;
  const totalSubsCount = mod.subFeatures.length;

  const containerClass =
    layout === 'grid'
      ? `mwg-card overflow-hidden flex flex-col justify-between ${
          !mod.enabled ? 'opacity-75 bg-[var(--token-surface-subtle)]' : ''
        }`
      : `transition-colors ${mod.enabled ? '' : 'bg-[var(--token-surface-subtle)] opacity-80'}`;

  return (
    <div className={containerClass}>
      <div className="px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-8 h-8 rounded-[var(--token-radius-md)] flex items-center justify-center shrink-0 transition-colors bg-[var(--token-surface-subtle)] ${
              mod.enabled
                ? 'text-[var(--token-brand-primary)]'
                : 'text-[var(--token-text-muted)]'
            }`}
          >
            <BrandIcon name={mod.icon || 'layers'} size={15} duotone />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3
                className={`text-sm font-semibold leading-snug break-words ${
                  mod.enabled
                    ? 'text-[var(--token-text-primary)]'
                    : 'text-[var(--token-text-muted)]'
                }`}
              >
                {mod.label}
              </h3>
              {mod.locked && (
                <span
                  className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] border border-[var(--token-border-subtle)] text-[var(--token-text-secondary)] text-[11px] font-semibold"
                  title="Módulo esencial requerido para la operación"
                >
                  Esencial
                </span>
              )}
              {mod.isDynamic && (
                <span
                  className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-semibold"
                  title="Módulo adicional habilitado para tu organización"
                >
                  Corporativo
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--token-text-muted)] mt-0.5 leading-relaxed break-words">
              {mod.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {totalSubsCount > 0 && (
            <DisclosureTrigger
              expanded={isExpanded}
              disabled={!mod.enabled}
              onClick={() => onToggleExpand(mod)}
              label={mod.enabled ? `${activeSubsCount}/${totalSubsCount}` : '—'}
              title="Configurar opciones internas del módulo"
            />
          )}

          <Switch
            checked={mod.enabled}
            disabled={mod.locked}
            onChange={() => onToggleModule(mod)}
            title={
              mod.locked
                ? 'Módulo esencial requerido'
                : mod.enabled
                ? 'Pausar módulo en el menú lateral'
                : 'Activar módulo en el menú lateral'
            }
          />
        </div>
      </div>

      <DisclosurePanel
        expanded={mod.enabled && isExpanded && totalSubsCount > 0}
        title="Opciones internas del módulo"
      >
        <div className="divide-y divide-[var(--token-border-subtle)]">
          {mod.subFeatures.map((sf) => (
            <div
              key={`${mod.id}-sf-${sf.key}`}
              className="py-2 flex items-center justify-between gap-3"
            >
              <span
                className={`text-xs truncate ${
                  sf.enabled
                    ? 'text-[var(--token-text-primary)] font-medium'
                    : 'text-[var(--token-text-muted)]'
                }`}
              >
                {sf.label}
              </span>
              <Switch
                size="sm"
                activeColor="dark"
                checked={sf.enabled}
                onChange={() => onToggleSubFeature(mod.id, sf.key)}
              />
            </div>
          ))}
        </div>
      </DisclosurePanel>
    </div>
  );
};

export const FeatureFlagsManager: React.FC<FeatureFlagsManagerProps> = ({
  modules,
  isSaving = false,
  hasUnsavedChanges = false,
  onToggleModule,
  onToggleSubFeature,
  onNavigateToDataHub,
  onSaveChanges,
}) => {
  const [layout, setLayout] = useState<'list' | 'grid'>('list');
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

  const predicates = useMemo<
    Record<ModuleKpiKey, (m: TenantModuleFlagConfig) => boolean>
  >(
    () => ({
      ACTIVOS: (m) => m.enabled,
      PAUSADOS: (m) => !m.enabled,
      ESENCIALES: (m) => Boolean(m.locked),
      CORPORATIVOS: (m) => Boolean(m.isDynamic),
    }),
    []
  );

  const { activeFilter, toggleFilter, clearFilter, filteredItems, counts } =
    useKpiFilter<TenantModuleFlagConfig, ModuleKpiKey>(modules, predicates);

  const hasFilter = activeFilter !== null;

  const groupedSections = useMemo(() => {
    const byCategory = new Map<ClientModuleCategoryId, TenantModuleFlagConfig[]>();
    for (const item of filteredItems) {
      const bucket = byCategory.get(item.category);
      if (bucket) {
        bucket.push(item);
      } else {
        byCategory.set(item.category, [item]);
      }
    }
    return CLIENT_MODULE_CATEGORIES.map((cat) => ({
      id: cat.id,
      label: cat.label,
      items: byCategory.get(cat.id) || [],
    })).filter((section) => section.items.length > 0);
  }, [filteredItems]);

  const handleToggleExpand = (mod: TenantModuleFlagConfig) => {
    if (!mod.enabled) return;
    setExpandedMap((prev) => ({
      ...prev,
      [mod.id]: !prev[mod.id],
    }));
  };

  const handleToggleModule = (mod: TenantModuleFlagConfig) => {
    if (mod.locked) return;
    if (mod.enabled) {
      setExpandedMap((prev) => ({ ...prev, [mod.id]: false }));
    }
    onToggleModule(mod.id);
  };

  return (
    <section className="mwg-module-scope space-y-4">
      <KpiGrid count={4}>
        <MetricCard
          label="Activos"
          value={counts.ACTIVOS}
          subtitle="Visibles en el menú lateral"
          icon="fa-toggle-on"
          statusColor="emerald"
          active={activeFilter === 'ACTIVOS'}
          dimmed={hasFilter && activeFilter !== 'ACTIVOS'}
          onClick={() => toggleFilter('ACTIVOS')}
        />
        <MetricCard
          label="Pausados"
          value={counts.PAUSADOS}
          subtitle="Ocultos para la organización"
          icon="fa-toggle-off"
          statusColor="slate"
          active={activeFilter === 'PAUSADOS'}
          dimmed={hasFilter && activeFilter !== 'PAUSADOS'}
          onClick={() => toggleFilter('PAUSADOS')}
        />
        <MetricCard
          label="Esenciales"
          value={counts.ESENCIALES}
          subtitle="Requeridos para la operación"
          icon="fa-shield-halved"
          statusColor="blue"
          active={activeFilter === 'ESENCIALES'}
          dimmed={hasFilter && activeFilter !== 'ESENCIALES'}
          onClick={() => toggleFilter('ESENCIALES')}
        />
        <MetricCard
          label="Corporativos"
          value={counts.CORPORATIVOS}
          subtitle="Módulos adicionales habilitados"
          icon="fa-layers"
          statusColor="amber"
          active={activeFilter === 'CORPORATIVOS'}
          dimmed={hasFilter && activeFilter !== 'CORPORATIVOS'}
          onClick={() => toggleFilter('CORPORATIVOS')}
        />
      </KpiGrid>

      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-[var(--token-border-subtle)]">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-[var(--token-text-primary)]">
            Módulos de la Plataforma
          </span>
          <span className="px-2 py-0.5 rounded-[var(--token-radius-md)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] text-xs font-semibold tabular-nums">
            {filteredItems.length} de {modules.length}
          </span>
          {hasUnsavedChanges && (
            <span className="px-2 py-0.5 rounded-[var(--token-radius-md)] bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
              Cambios pendientes por guardar
            </span>
          )}
          <ActiveFilterChip
            label={activeFilter ? MODULE_KPI_LABELS[activeFilter] : null}
            onClear={clearFilter}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {onNavigateToDataHub && (
            <button
              type="button"
              onClick={onNavigateToDataHub}
              className="px-2.5 py-1.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] hover:bg-[var(--token-surface-hover)] text-[var(--token-text-secondary)] text-xs font-medium cursor-pointer"
              title="Configura formatos de exportación, expedientes y tableros en Reportes e Inteligencia"
            >
              Ir a Reportes e Inteligencia →
            </button>
          )}
          <ViewToggle mode={layout} onChange={setLayout} />
          <button
            type="button"
            disabled={isSaving}
            onClick={onSaveChanges}
            className="px-3.5 py-1.5 rounded-[var(--token-radius-md)] bg-[var(--token-brand-primary)] text-[var(--token-brand-primary-fg)] hover:opacity-90 text-xs font-medium transition-opacity inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <span>{isSaving ? 'Guardando...' : 'Guardar cambios'}</span>
          </button>
        </div>
      </header>

      {groupedSections.length === 0 ? (
        <div className="mwg-card px-5 py-8 text-center text-xs text-[var(--token-text-muted)]">
          No hay módulos que coincidan con el filtro seleccionado.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedSections.map((section) => {
            const activeInSection = section.items.filter((m) => m.enabled).length;
            return (
              <div key={section.id} className="space-y-2">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-[var(--token-text-muted)]">
                    {section.label}
                  </h2>
                  <span className="text-[11px] font-medium text-[var(--token-text-muted)] tabular-nums">
                    {activeInSection} de {section.items.length} activos
                  </span>
                </div>

                <div
                  className={
                    layout === 'grid'
                      ? 'mwg-subgrid-cards'
                      : 'mwg-card divide-y divide-[var(--token-border-subtle)] overflow-hidden'
                  }
                >
                  {section.items.map((mod) => (
                    <ModuleFlagRow
                      key={mod.id}
                      mod={mod}
                      layout={layout}
                      isExpanded={Boolean(expandedMap[mod.id]) && mod.enabled}
                      onToggleExpand={handleToggleExpand}
                      onToggleModule={handleToggleModule}
                      onToggleSubFeature={onToggleSubFeature}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
