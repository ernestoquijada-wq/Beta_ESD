import React, { useEffect, useMemo, useState } from 'react';
import {
  ActiveFilterChip,
  BrandIcon,
  Card,
  DisclosurePanel,
  DisclosureTrigger,
  KpiGrid,
  MetricCard,
  Switch,
  ViewToggle,
  useKpiFilter,
} from '../../shared/ui/EnterpriseDesignSystem';
import type {
  ReportExportFormat,
  ReportExportPolicy,
  ReportExportTimeScope,
} from '../../core/types/domain';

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

const DEFAULT_REPORT_POLICY: ReportExportPolicy = {
  default_format: 'PDF',
  time_scope: 'LAST_90_DAYS',
  max_records_per_section: 25,
  allow_user_override_in_drawer: true,
  include_compliance_kpi_header: true,
  sections: {
    general_info: true,
    technical_readings: true,
    capa_resolutions: true,
  },
};

export interface FeatureFlagsManagerProps {
  modules: TenantModuleFlagConfig[];
  reportExportPolicy?: ReportExportPolicy;
  isSaving?: boolean;
  onToggleModule: (moduleId: string) => void;
  onToggleSubFeature: (moduleId: string, subFeatureKey: string) => void;
  onUpdateReportPolicy?: (nextPolicy: ReportExportPolicy) => void;
  onSaveChanges: () => Promise<void> | void;
}

export const FeatureFlagsManager: React.FC<FeatureFlagsManagerProps> = ({
  modules,
  reportExportPolicy,
  isSaving = false,
  onToggleModule,
  onToggleSubFeature,
  onUpdateReportPolicy,
  onSaveChanges,
}) => {
  const [adminSubView, setAdminSubView] = useState<'modulos' | 'reportes'>('modulos');
  const [layout, setLayout] = useState<'list' | 'grid'>('list');
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [localPolicy, setLocalPolicy] = useState<ReportExportPolicy>(
    reportExportPolicy || DEFAULT_REPORT_POLICY
  );

  // Sincronización reactiva cuando la política del servidor llega asíncronamente
  useEffect(() => {
    if (reportExportPolicy) {
      setLocalPolicy(reportExportPolicy);
    }
  }, [reportExportPolicy]);

  const activePolicy = reportExportPolicy || localPolicy;

  const updatePolicy = (patch: Partial<ReportExportPolicy>) => {
    const next: ReportExportPolicy = {
      ...activePolicy,
      ...patch,
      sections: {
        ...activePolicy.sections,
        ...(patch.sections || {}),
      },
    };
    setLocalPolicy(next);
    if (onUpdateReportPolicy) {
      onUpdateReportPolicy(next);
    }
  };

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
  const enabledSegmentsCount = [
    activePolicy.sections.general_info,
    activePolicy.sections.technical_readings,
    activePolicy.sections.capa_resolutions,
  ].filter(Boolean).length;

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
      <KpiGrid count={5}>
        <MetricCard
          label="Activos"
          value={counts.ACTIVOS}
          subtitle="Rutas habilitadas en menú"
          icon="fa-toggle-on"
          statusColor="emerald"
          active={adminSubView === 'modulos' && activeFilter === 'ACTIVOS'}
          dimmed={hasFilter && activeFilter !== 'ACTIVOS'}
          onClick={() => {
            setAdminSubView('modulos');
            toggleFilter('ACTIVOS');
          }}
        />
        <MetricCard
          label="Pausados"
          value={counts.INACTIVOS}
          subtitle="Ocultos para la planta"
          icon="fa-toggle-off"
          statusColor="slate"
          active={adminSubView === 'modulos' && activeFilter === 'INACTIVOS'}
          dimmed={hasFilter && activeFilter !== 'INACTIVOS'}
          onClick={() => {
            setAdminSubView('modulos');
            toggleFilter('INACTIVOS');
          }}
        />
        <MetricCard
          label="Núcleo Core"
          value={counts.CORE}
          subtitle="Protegidos por sistema"
          icon="fa-shield-halved"
          statusColor="blue"
          active={adminSubView === 'modulos' && activeFilter === 'CORE'}
          dimmed={hasFilter && activeFilter !== 'CORE'}
          onClick={() => {
            setAdminSubView('modulos');
            toggleFilter('CORE');
          }}
        />
        <MetricCard
          label="Granulares"
          value={counts.CON_SUBFUNCIONES}
          subtitle="Con switches internos"
          icon="fa-sliders"
          statusColor="amber"
          active={adminSubView === 'modulos' && activeFilter === 'CON_SUBFUNCIONES'}
          dimmed={hasFilter && activeFilter !== 'CON_SUBFUNCIONES'}
          onClick={() => {
            setAdminSubView('modulos');
            toggleFilter('CON_SUBFUNCIONES');
          }}
        />
        <MetricCard
          label="Motor Reportes"
          value={`${enabledSegmentsCount}/3`}
          subtitle={`${activePolicy.default_format} · ${activePolicy.time_scope}`}
          icon="fa-file-export"
          statusColor="emerald"
          active={adminSubView === 'reportes'}
          dimmed={false}
          onClick={() =>
            setAdminSubView((prev) => (prev === 'reportes' ? 'modulos' : 'reportes'))
          }
        />
      </KpiGrid>

      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-[var(--token-border-subtle)]">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center bg-[var(--token-surface-subtle)] p-0.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)]">
            <button
              type="button"
              onClick={() => setAdminSubView('modulos')}
              className={`px-3 py-1 rounded-[var(--token-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                adminSubView === 'modulos'
                  ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                  : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
              }`}
            >
              Módulos SaaS
            </button>
            <button
              type="button"
              onClick={() => setAdminSubView('reportes')}
              className={`px-3 py-1 rounded-[var(--token-radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                adminSubView === 'reportes'
                  ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                  : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
              }`}
            >
              Motor de Reportes
            </button>
          </div>

          {adminSubView === 'modulos' && (
            <>
              <span className="px-2 py-0.5 rounded-[var(--token-radius-md)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] text-xs font-semibold tabular-nums">
                {filteredItems.length} de {modules.length}
              </span>
              <ActiveFilterChip
                label={activeFilter ? MODULE_KPI_LABELS[activeFilter] : null}
                onClear={clearFilter}
              />
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {adminSubView === 'modulos' && (
            <ViewToggle mode={layout} onChange={setLayout} />
          )}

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

      {adminSubView === 'reportes' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-5 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--token-text-primary)]">
                Alcance y Formato Corporativo
              </h3>
              <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                Evita lecturas innecesarias a la base de datos acotando los expedientes técnicos.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--token-text-secondary)] mb-1">
                Formato por defecto
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['PDF', 'XLSX'] as ReportExportFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => updatePolicy({ default_format: fmt })}
                    className={`px-3 py-2 rounded-[var(--token-radius-md)] border text-xs font-medium transition-colors cursor-pointer ${
                      activePolicy.default_format === fmt
                        ? 'bg-[var(--token-brand-primary)] text-[var(--token-brand-primary-fg)] border-[var(--token-brand-primary)]'
                        : 'bg-[var(--token-surface-card)] text-[var(--token-text-secondary)] border-[var(--token-border-subtle)] hover:bg-[var(--token-surface-hover)]'
                    }`}
                  >
                    {fmt === 'PDF' ? 'PDF Ejecutivo' : 'Excel (.xlsx)'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--token-text-secondary)] mb-1">
                Ventana histórica
              </label>
              <select
                value={activePolicy.time_scope}
                onChange={(e) =>
                  updatePolicy({
                    time_scope: e.target.value as ReportExportTimeScope,
                  })
                }
                className="w-full bg-[var(--token-surface-card)] border border-[var(--token-border-subtle)] rounded-[var(--token-radius-md)] px-3 py-2 text-xs text-[var(--token-text-primary)]"
              >
                <option value="LAST_30_DAYS">Últimos 30 días</option>
                <option value="LAST_90_DAYS">Últimos 90 días (Trimestral)</option>
                <option value="LAST_10_AUDITS">Últimas 10 auditorías</option>
                <option value="LAST_12_MONTHS">Últimos 12 meses</option>
                <option value="ALL_HISTORY">Historial completo</option>
              </select>
            </div>

            <div className="pt-2 border-t border-[var(--token-border-subtle)] flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--token-text-primary)]">
                  Permitir ajuste rápido en Drawer
                </p>
                <p className="text-[11px] text-[var(--token-text-muted)]">
                  Autoriza elegir segmentos puntuales al descargar.
                </p>
              </div>
              <Switch
                checked={activePolicy.allow_user_override_in_drawer}
                onChange={(next) =>
                  updatePolicy({ allow_user_override_in_drawer: next })
                }
              />
            </div>
          </Card>

          <Card className="lg:col-span-7 divide-y divide-[var(--token-border-subtle)] overflow-hidden">
            <div className="px-5 py-4 bg-[var(--token-surface-subtle)]">
              <h3 className="text-sm font-semibold text-[var(--token-text-primary)]">
                Trazabilidad Segmentada del Expediente ({enabledSegmentsCount}/3 activas)
              </h3>
            </div>

            <div className="px-5 py-4 flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-medium text-[var(--token-text-primary)]">
                  1. Información General y Vigencia
                </h4>
                <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                  Identidad del activo, zona EPA, protocolo ANSI/ESD S20.20 y % cumplimiento.
                </p>
              </div>
              <Switch
                checked={activePolicy.sections.general_info}
                onChange={(next) =>
                  updatePolicy({
                    sections: { ...activePolicy.sections, general_info: next },
                  })
                }
              />
            </div>

            <div className="px-5 py-4 flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-medium text-[var(--token-text-primary)]">
                  2. Lecturas Técnicas (Magnitudes Científicas)
                </h4>
                <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                  Mediciones cuantitativas (Ohms / Volts) e iteraciones por auditoría.
                </p>
              </div>
              <Switch
                checked={activePolicy.sections.technical_readings}
                onChange={(next) =>
                  updatePolicy({
                    sections: {
                      ...activePolicy.sections,
                      technical_readings: next,
                    },
                  })
                }
              />
            </div>

            <div className="px-5 py-4 flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-medium text-[var(--token-text-primary)]">
                  3. Historial de Resoluciones y CAPA
                </h4>
                <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                  Causa raíz (RCA), acciones correctivas y lecturas post-reparación.
                </p>
              </div>
              <Switch
                checked={activePolicy.sections.capa_resolutions}
                onChange={(next) =>
                  updatePolicy({
                    sections: {
                      ...activePolicy.sections,
                      capa_resolutions: next,
                    },
                  })
                }
              />
            </div>
          </Card>
        </div>
      ) : (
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
      )}
    </section>
  );
};
