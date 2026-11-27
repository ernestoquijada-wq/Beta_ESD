import React, { useMemo, useState } from 'react';
import {
  ActiveFilterChip,
  BrandIcon,
  Card,
  KpiGrid,
  MetricCard,
  ModuleCollectionHeader,
  useKpiFilter,
} from '../../shared/ui/EnterpriseDesignSystem';
import type {
  B2BCommercialLead,
  B2BSolutionCatalogItem,
  CommercialLeadCrmStatus,
  GlobalPainTelemetryCluster,
  RadarSaludTenant,
  TelemetrySignalType,
} from '../../core/types/domain';
import { CustomerSuccessRadarPanel } from './CustomerSuccessRadarPanel';
import { SaaSSolutionCatalogEditor } from './SaaSSolutionCatalogEditor';

type TelemetryKpiKey = TelemetrySignalType | 'ALL_HIGH_FREQ';

const SIGNAL_LABELS: Record<TelemetryKpiKey, string> = {
  CAPA_CLUSTER: 'Clústeres CAPA Recurrentes',
  PREDICTIVE_DRIFT: 'Derivas Predictivas log10',
  KNOWLEDGE_GAP: 'Brechas de Conocimiento (RAG)',
  ALL_HIGH_FREQ: 'Alta Frecuencia (>= 10 eventos)',
};

export interface SaaSGlobalPainDashboardProps {
  clusters: GlobalPainTelemetryCluster[];
  solutionsCatalog: B2BSolutionCatalogItem[];
  radarEntries?: RadarSaludTenant[];
  commercialLeads?: B2BCommercialLead[];
  onCreateSolutionFromGap?: (cluster: GlobalPainTelemetryCluster) => void;
  onSaveSolutionCatalog?: (solution: B2BSolutionCatalogItem) => Promise<void> | void;
  onUpdateLeadStatus?: (idSolicitud: string, nextStatus: CommercialLeadCrmStatus) => void;
}

/**
 * Vista exclusiva del SaaS Owner (Control Plane).
 * Consume exclusivamente `v_superadmin_mapa_dolor_global` (Zero-PII + k >= 3 clientes),
 * Radar CS por Organización/Site y Catálogo B2B Auto-Embedding.
 */
export const SaaSGlobalPainDashboard: React.FC<SaaSGlobalPainDashboardProps> = ({
  clusters,
  solutionsCatalog,
  radarEntries = [],
  commercialLeads = [],
  onCreateSolutionFromGap,
  onSaveSolutionCatalog,
  onUpdateLeadStatus,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const predicates = useMemo<
    Record<TelemetryKpiKey, (c: GlobalPainTelemetryCluster) => boolean>
  >(
    () => ({
      CAPA_CLUSTER: (c) => c.tipo_senal === 'CAPA_CLUSTER',
      PREDICTIVE_DRIFT: (c) => c.tipo_senal === 'PREDICTIVE_DRIFT',
      KNOWLEDGE_GAP: (c) => c.tipo_senal === 'KNOWLEDGE_GAP',
      ALL_HIGH_FREQ: (c) => c.frecuencia_eventos >= 10,
    }),
    []
  );

  const { activeFilter, toggleFilter, clearFilter, filteredItems, counts } =
    useKpiFilter<GlobalPainTelemetryCluster, TelemetryKpiKey>(clusters, predicates);

  const visibleClusters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return filteredItems
      .filter((c) => c.conteo_clientes_unicos >= 3)
      .filter((c) => {
        if (!q) return true;
        return (
          c.etiqueta_canonica.toLowerCase().includes(q) ||
          c.tipo_activo.toLowerCase().includes(q) ||
          c.industria_vertical.toLowerCase().includes(q) ||
          c.norma_referencia.toLowerCase().includes(q)
        );
      });
  }, [filteredItems, searchQuery]);

  const hasFilter = activeFilter !== null;

  return (
    <section className="mwg-module-scope space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--token-border-subtle)] bg-[var(--token-surface-elevated)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <BrandIcon name="globe" size={16} className="text-[var(--token-brand-primary)]" />
          <div>
            <h2 className="text-sm font-bold text-[var(--token-text-primary)]">
              Inteligencia de Mercado B2B · Mapa Global Zero-PII
            </h2>
            <p className="text-[11px] text-[var(--token-text-muted)]">
              Agregación anónima protegida por k-Anonimato (solo patrones en 3 o más empresas).
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-700">
          <BrandIcon name="shieldCheck" size={13} />
          Zero-PII · k &ge; 3 Verificado
        </span>
      </div>

      <KpiGrid count={4}>
        <MetricCard
          label="Clústeres CAPA"
          value={counts.CAPA_CLUSTER}
          subtitle="Fallas canónicas frecuentes"
          icon="wrench"
          statusColor="rose"
          active={activeFilter === 'CAPA_CLUSTER'}
          dimmed={hasFilter && activeFilter !== 'CAPA_CLUSTER'}
          onClick={() => toggleFilter('CAPA_CLUSTER')}
        />
        <MetricCard
          label="Deriva Predictiva"
          value={counts.PREDICTIVE_DRIFT}
          subtitle="Tendencias log10 anómalas"
          icon="activity"
          statusColor="amber"
          active={activeFilter === 'PREDICTIVE_DRIFT'}
          dimmed={hasFilter && activeFilter !== 'PREDICTIVE_DRIFT'}
          onClick={() => toggleFilter('PREDICTIVE_DRIFT')}
        />
        <MetricCard
          label="Knowledge Gaps"
          value={counts.KNOWLEDGE_GAP}
          subtitle="Consultas Copiloto sin SOP"
          icon="bot"
          statusColor="blue"
          active={activeFilter === 'KNOWLEDGE_GAP'}
          dimmed={hasFilter && activeFilter !== 'KNOWLEDGE_GAP'}
          onClick={() => toggleFilter('KNOWLEDGE_GAP')}
        />
        <MetricCard
          label="Alta Frecuencia"
          value={counts.ALL_HIGH_FREQ}
          subtitle=">= 10 eventos semanales"
          icon="flame"
          statusColor="slate"
          active={activeFilter === 'ALL_HIGH_FREQ'}
          dimmed={hasFilter && activeFilter !== 'ALL_HIGH_FREQ'}
          onClick={() => toggleFilter('ALL_HIGH_FREQ')}
        />
      </KpiGrid>

      <Card className="overflow-hidden">
        <div className="px-4 pt-3">
          <ModuleCollectionHeader
            title="Mapa de Calor Operativo & Brechas Documentales"
            subtitle={`${visibleClusters.length} clústeres globales anonimizados`}
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Buscar por tipo de activo, vertical o patrón técnico..."
            filterChip={
              <ActiveFilterChip
                label={activeFilter ? SIGNAL_LABELS[activeFilter] : null}
                onClear={clearFilter}
              />
            }
          />
        </div>

        <div className="divide-y divide-[var(--token-border-subtle)]">
          {visibleClusters.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--token-text-muted)]">
              No hay clústeres globales que superen el filtro o el umbral de k-anonimato.
            </div>
          ) : (
            visibleClusters.map((cluster) => (
              <div
                key={cluster.id_registro}
                className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--token-surface-subtle)] transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-bold uppercase tracking-wider text-[var(--token-brand-primary)]">
                      {cluster.tipo_senal.replace(/_/g, ' ')}
                    </span>
                    <span className="rounded bg-[var(--token-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--token-text-secondary)]">
                      {cluster.tipo_activo}
                    </span>
                    <span className="text-[var(--token-text-muted)]">
                      {cluster.industria_vertical} · {cluster.region_macro}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[var(--token-text-primary)]">
                    {cluster.etiqueta_canonica}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--token-text-muted)]">
                    Semana {cluster.periodo_semana} · Norma {cluster.norma_referencia}
                    {typeof cluster.metricas_json?.mttr_horas_avg === 'number' &&
                      ` · MTTR promedio ${cluster.metricas_json.mttr_horas_avg}h`}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-sm font-bold text-[var(--token-text-primary)]">
                      {cluster.frecuencia_eventos} eventos
                    </div>
                    <div className="text-[11px] text-[var(--token-text-muted)]">
                      en {cluster.conteo_clientes_unicos} empresas
                    </div>
                  </div>
                  {onCreateSolutionFromGap && (
                    <button
                      type="button"
                      onClick={() => onCreateSolutionFromGap(cluster)}
                      className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--token-text-primary)] hover:border-[var(--token-brand-primary)]"
                    >
                      Crear Solución B2B
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      {(radarEntries.length > 0 || commercialLeads.length > 0) && (
        <CustomerSuccessRadarPanel
          radarEntries={radarEntries}
          commercialLeads={commercialLeads}
          onUpdateLeadStatus={onUpdateLeadStatus}
        />
      )}

      {onSaveSolutionCatalog ? (
        <SaaSSolutionCatalogEditor
          solutions={solutionsCatalog}
          onSaveSolution={onSaveSolutionCatalog}
        />
      ) : (
        <Card className="p-3">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--token-border-subtle)]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-primary)]">
              Catálogo Prescriptivo B2B Activo ({solutionsCatalog.length})
            </h3>
          </div>
          <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {solutionsCatalog.map((sol) => (
              <div
                key={sol.id_solucion}
                className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-[var(--token-text-primary)]">
                    {sol.id_solucion}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      sol.activo
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {sol.activo ? 'ACTIVA' : 'PAUSADA'}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-[var(--token-text-primary)]">
                  {sol.titulo_prescriptivo}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--token-text-secondary)]">
                  Trigger: {sol.trigger_rules_json?.tipo_activo || 'TODOS'} · Min{' '}
                  {sol.trigger_rules_json?.min_fallas_30d || 3} fallas/30d · Sim &ge;{' '}
                  {Math.round(sol.similitud_minima * 100)}%
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </section>
  );
};
