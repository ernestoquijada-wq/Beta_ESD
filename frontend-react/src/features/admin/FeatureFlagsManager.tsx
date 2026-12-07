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
import type { ReportExportPolicy } from '../../core/types/domain';

export interface SubFeatureConfig {
  key: string;
  label: string;
  enabled: boolean;
}

export interface TenantModuleFlagConfig {
  id: string;
  label: string;
  description: string;
  icon?: string;
  enabled: boolean;
  locked?: boolean;
  subFeatures: SubFeatureConfig[];
}

type ModuleKpiKey = 'ACTIVOS' | 'INACTIVOS' | 'CORE' | 'CON_SUBFUNCIONES';

const MODULE_KPI_LABELS: Record<ModuleKpiKey, string> = {
  ACTIVOS: 'Módulos Activos',
  INACTIVOS: 'Módulos Pausados',
  CORE: 'Módulos Core (Núcleo)',
  CON_SUBFUNCIONES: 'Con Sub-Funciones Granulares',
};

export interface FeatureFlagsManagerProps {
  modules: TenantModuleFlagConfig[];
  /** @deprecated Centralizado ahora en DataHub ETL -> Política Reportes PDF/Excel */
  reportExportPolicy?: ReportExportPolicy;
  isSaving?: boolean;
  onToggleModule: (moduleId: string) => void;
  onToggleSubFeature: (moduleId: string, subFeatureKey: string) => void;
  /** @deprecated Centralizado ahora en DataHub ETL -> Política Reportes PDF/Excel */
  onUpdateReportPolicy?: (nextPolicy: ReportExportPolicy) => void;
  onNavigateToDataHub?: () => void;
  onSaveChanges: () => Promise<void> | void;
}

export const FeatureFlagsManager: React.FC<FeatureFlagsManagerProps> = ({
  modules,
  isSaving = false,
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
      INACTIVOS: (m) => !m.enabled,
      CORE: (m) => Boolean(m.locked),
      CON_SUBFUNCIONES: (m) => m.subFeatures.length > 0,
    }),
    []
  );

  const { activeFilter, toggleFilter, clearFilter, filteredItems, counts } =
    useKpiFilter<TenantModuleFlagConfig, ModuleKpiKey>(modules, predicates);

  const hasFilter = activeFilter !== null;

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
    <section className="mwg-module-scope space-y-3.5">
      <KpiGrid count={4}>
        <MetricCard
          label="Activos"
          value={counts.ACTIVOS}
          subtitle="Rutas habilitadas en menú"
          icon="fa-toggle-on"
          statusColor="emerald"
          active={activeFilter === 'ACTIVOS'}
          dimmed={hasFilter && activeFilter !== 'ACTIVOS'}
          onClick={() => toggleFilter('ACTIVOS')}
        />
        <MetricCard
          label="Pausados"
          value={counts.INACTIVOS}
          subtitle="Ocultos para la planta"
          icon="fa-toggle-off"
          statusColor="slate"
          active={activeFilter === 'INACTIVOS'}
          dimmed={hasFilter && activeFilter !== 'INACTIVOS'}
          onClick={() => toggleFilter('INACTIVOS')}
        />
        <MetricCard
          label="Núcleo Core"
          value={counts.CORE}
          subtitle="Protegidos por sistema"
          icon="fa-shield-halved"
          statusColor="blue"
          active={activeFilter === 'CORE'}
          dimmed={hasFilter && activeFilter !== 'CORE'}
          onClick={() => toggleFilter('CORE')}
        />
        <MetricCard
          label="Granulares"
          value={counts.CON_SUBFUNCIONES}
          subtitle="Con switches internos"
          icon="fa-sliders"
          statusColor="amber"
          active={activeFilter === 'CON_SUBFUNCIONES'}
          dimmed={hasFilter && activeFilter !== 'CON_SUBFUNCIONES'}
          onClick={() => toggleFilter('CON_SUBFUNCIONES')}
        />
      </KpiGrid>

      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-[var(--token-border-subtle)]">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-[var(--token-text-primary)]">
            Módulos Activos de tu Empresa
          </span>
          <span className="px-2 py-0.5 rounded-[var(--token-radius-md)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] text-xs font-semibold tabular-nums">
            {filteredItems.length} de {modules.length}
          </span>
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
              title="La política de reportes PDF/Excel y el BI Builder viven ahora en DataHub ETL"
            >
              Reportes &amp; BI en DataHub →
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

      <div
        className={
          layout === 'grid'
            ? 'mwg-subgrid-cards'
            : 'mwg-card divide-y divide-[var(--token-border-subtle)] overflow-hidden'
        }
      >
        {filteredItems.map((mod) => {
          const isExpanded = Boolean(expandedMap[mod.id]) && mod.enabled;
          const activeSubsCount = mod.subFeatures.filter((s) => s.enabled).length;
          const totalSubsCount = mod.subFeatures.length;

          return (
            <div
              key={mod.id}
              className={
                layout === 'grid'
                  ? `mwg-card overflow-hidden flex flex-col justify-between ${
                      !mod.enabled ? 'opacity-75 bg-[var(--token-surface-subtle)]' : ''
                    }`
                  : `transition-colors ${mod.enabled ? '' : 'bg-[var(--token-surface-subtle)] opacity-80'}`
              }
            >
              <div className="px-4 py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-[var(--token-radius-md)] flex items-center justify-center shrink-0 transition-colors bg-[var(--token-surface-subtle)] ${
                      mod.enabled
                        ? 'text-[var(--token-text-primary)]'
                        : 'text-[var(--token-text-muted)]'
                    }`}
                  >
                    <BrandIcon name={mod.icon || 'fa-cube'} size={14} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3
                        className={`text-sm font-semibold truncate ${
                          mod.enabled
                            ? 'text-[var(--token-text-primary)]'
                            : 'text-[var(--token-text-muted)]'
                        }`}
                      >
                        {mod.label}
                      </h3>
                      {mod.locked && (
                        <span
                          className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-muted)] text-xs font-medium"
                          title="Módulo núcleo requerido por el sistema"
                        >
                          Core
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--token-text-muted)] truncate mt-0.5">
                      {mod.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {totalSubsCount > 0 && (
                    <DisclosureTrigger
                      expanded={isExpanded}
                      disabled={!mod.enabled}
                      onClick={() => handleToggleExpand(mod)}
                      label={mod.enabled ? `${activeSubsCount}/${totalSubsCount}` : '—'}
                      title="Configurar funciones granulares del módulo"
                    />
                  )}

                  <Switch
                    checked={mod.enabled}
                    disabled={mod.locked}
                    onChange={() => handleToggleModule(mod)}
                    title={
                      mod.locked
                        ? 'Módulo núcleo requerido'
                        : mod.enabled
                        ? 'Desactivar módulo'
                        : 'Activar módulo'
                    }
                  />
                </div>
              </div>

              <DisclosurePanel
                expanded={mod.enabled && isExpanded && totalSubsCount > 0}
                title="Funciones granulares del módulo"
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
        })}
      </div>
    </section>
  );
};
