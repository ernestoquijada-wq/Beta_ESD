import React, { useMemo, useState } from 'react';
import {
  ActiveFilterChip,
  BrandIcon,
  Card,
  KpiGrid,
  MetricCard,
  ModuleCollectionHeader,
  ViewToggle,
  useKpiFilter,
} from '../../shared/ui/EnterpriseDesignSystem';

export type QualityResponseType =
  | 'CIENTIFICA'
  | 'NUMERICA'
  | 'BOOLEANA'
  | 'OPCION_MULTIPLE'
  | 'PASA_FALLA'
  | 'MULTIPLE'
  | 'MATRIZ';

export interface QualityParameterItem {
  id_pregunta: string;
  enunciado: string;
  tipo_respuesta: QualityResponseType;
  unidad?: string;
  rango_resumen?: string;
  tiene_candado?: boolean;
  bloqueo_estricto?: boolean;
}

type QualityKpiKey = 'CUANTITATIVAS' | 'BOOLEANA' | 'CON_CANDADO' | 'STRICT_BLOCK';

const QUALITY_KPI_LABELS: Record<QualityKpiKey, string> = {
  CUANTITATIVAS: 'Notación Científica y Numéricas',
  BOOLEANA: 'Inspección Visual (Pasa/Falla)',
  CON_CANDADO: 'Con Candado CAPA Activo',
  STRICT_BLOCK: 'Bloqueo Estricto en Kiosco',
};

export interface QualityEngineViewProps {
  parameters: QualityParameterItem[];
  onEditParameter: (param: QualityParameterItem) => void;
}

export const QualityEngineView: React.FC<QualityEngineViewProps> = ({
  parameters,
  onEditParameter,
}) => {
  const [layout, setLayout] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');

  const predicates = useMemo<
    Record<QualityKpiKey, (p: QualityParameterItem) => boolean>
  >(
    () => ({
      CUANTITATIVAS: (p) =>
        p.tipo_respuesta === 'CIENTIFICA' || p.tipo_respuesta === 'NUMERICA',
      BOOLEANA: (p) =>
        p.tipo_respuesta === 'BOOLEANA' || p.tipo_respuesta === 'OPCION_MULTIPLE',
      CON_CANDADO: (p) => Boolean(p.tiene_candado),
      STRICT_BLOCK: (p) => Boolean(p.bloqueo_estricto),
    }),
    []
  );

  const { activeFilter, toggleFilter, clearFilter, filteredItems, counts } =
    useKpiFilter<QualityParameterItem, QualityKpiKey>(parameters, predicates);

  const visibleParams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return filteredItems;
    return filteredItems.filter(
      (p) =>
        p.enunciado.toLowerCase().includes(q) ||
        p.id_pregunta.toLowerCase().includes(q) ||
        p.tipo_respuesta.toLowerCase().includes(q)
    );
  }, [filteredItems, searchQuery]);

  const hasFilter = activeFilter !== null;

  return (
    <section className="mwg-module-scope space-y-3.5">
      <KpiGrid count={4}>
        <MetricCard
          label="Científicas / Num."
          value={counts.CUANTITATIVAS}
          subtitle="Magnitudes resistivas y V"
          icon="fa-wave-square"
          statusColor="blue"
          active={activeFilter === 'CUANTITATIVAS'}
          dimmed={hasFilter && activeFilter !== 'CUANTITATIVAS'}
          onClick={() => toggleFilter('CUANTITATIVAS')}
        />
        <MetricCard
          label="Inspección Visual"
          value={counts.BOOLEANA}
          subtitle="Evaluación Pasa / Falla"
          icon="fa-check"
          statusColor="emerald"
          active={activeFilter === 'BOOLEANA'}
          dimmed={hasFilter && activeFilter !== 'BOOLEANA'}
          onClick={() => toggleFilter('BOOLEANA')}
        />
        <MetricCard
          label="Con Candado"
          value={counts.CON_CANDADO}
          subtitle="Disparan regla normativa"
          icon="fa-shield-halved"
          statusColor="amber"
          active={activeFilter === 'CON_CANDADO'}
          dimmed={hasFilter && activeFilter !== 'CON_CANDADO'}
          onClick={() => toggleFilter('CON_CANDADO')}
        />
        <MetricCard
          label="Bloqueo Estricto"
          value={counts.STRICT_BLOCK}
          subtitle="Impiden envío fuera de norma"
          icon="fa-lock"
          statusColor="rose"
          active={activeFilter === 'STRICT_BLOCK'}
          dimmed={hasFilter && activeFilter !== 'STRICT_BLOCK'}
          onClick={() => toggleFilter('STRICT_BLOCK')}
        />
      </KpiGrid>

      <ModuleCollectionHeader
        title={
          activeFilter
            ? QUALITY_KPI_LABELS[activeFilter]
            : 'Catálogo de Parámetros Normativos'
        }
        statusDotColor={hasFilter ? 'bg-[var(--token-brand-primary)]' : 'bg-sky-500'}
        countLabel={`${visibleParams.length} de ${parameters.length}`}
        filterChip={
          <ActiveFilterChip
            label={activeFilter ? QUALITY_KPI_LABELS[activeFilter] : null}
            onClear={clearFilter}
          />
        }
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Buscar parámetro o ID..."
        viewToggle={<ViewToggle mode={layout} onChange={setLayout} />}
      />

      {layout === 'grid' ? (
        <div className="mwg-subgrid-cards">
          {visibleParams.map((param) => (
            <button
              key={param.id_pregunta}
              type="button"
              onClick={() => onEditParameter(param)}
              className="mwg-subgrid-item group text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--token-border-focus)]"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)] truncate">
                  {param.enunciado}
                </span>
                <span className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs shrink-0 tabular-nums">
                  {param.id_pregunta}
                </span>
              </div>

              <p className="text-xs text-[var(--token-text-muted)]">
                {param.tipo_respuesta}
                {param.unidad ? ` · ${param.unidad}` : ''}
                {param.rango_resumen ? ` · ${param.rango_resumen}` : ''}
              </p>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--token-border-subtle)]">
                {param.tiene_candado ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                    Candado CAPA
                  </span>
                ) : (
                  <span className="text-[11px] text-[var(--token-text-muted)]">
                    Parámetro estándar
                  </span>
                )}
                <BrandIcon
                  name="chevronRight"
                  size={13}
                  className="text-[var(--token-text-muted)] group-hover:text-[var(--token-text-primary)]"
                />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
          {visibleParams.map((param) => (
            <button
              key={param.id_pregunta}
              type="button"
              onClick={() => onEditParameter(param)}
              className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--token-surface-hover)] transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--token-border-focus)]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)] truncate">
                    {param.enunciado}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs tabular-nums">
                    {param.id_pregunta}
                  </span>
                </div>
                <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                  {param.tipo_respuesta}
                  {param.unidad ? ` · ${param.unidad}` : ''}
                  {param.rango_resumen ? ` · ${param.rango_resumen}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {param.tiene_candado && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                    Candado CAPA
                  </span>
                )}
                <BrandIcon
                  name="chevronRight"
                  size={13}
                  className="text-[var(--token-text-muted)] group-hover:text-[var(--token-text-primary)] group-hover:translate-x-0.5 transition-transform"
                />
              </div>
            </button>
          ))}
        </Card>
      )}
    </section>
  );
};
