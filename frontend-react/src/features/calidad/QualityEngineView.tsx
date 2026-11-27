import React from 'react';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import {
  ModuleCollectionScaffold,
  type KpiCardDescriptor,
} from '../../shared/ui/ModuleCollectionScaffold';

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

const QUALITY_KPI_CARDS: ReadonlyArray<KpiCardDescriptor<QualityKpiKey>> = [
  { key: 'CUANTITATIVAS', label: 'Científicas / Num.', subtitle: 'Magnitudes resistivas y V', icon: 'fa-wave-square', statusColor: 'blue' },
  { key: 'BOOLEANA', label: 'Inspección Visual', subtitle: 'Evaluación Pasa / Falla', icon: 'fa-check', statusColor: 'emerald' },
  { key: 'CON_CANDADO', label: 'Con Candado', subtitle: 'Disparan regla normativa', icon: 'fa-shield-halved', statusColor: 'amber' },
  { key: 'STRICT_BLOCK', label: 'Bloqueo Estricto', subtitle: 'Impiden envío fuera de norma', icon: 'fa-lock', statusColor: 'rose' },
];

const QUALITY_PREDICATES: Record<QualityKpiKey, (p: QualityParameterItem) => boolean> = {
  CUANTITATIVAS: (p) => p.tipo_respuesta === 'CIENTIFICA' || p.tipo_respuesta === 'NUMERICA',
  BOOLEANA: (p) => p.tipo_respuesta === 'BOOLEANA' || p.tipo_respuesta === 'OPCION_MULTIPLE',
  CON_CANDADO: (p) => Boolean(p.tiene_candado),
  STRICT_BLOCK: (p) => Boolean(p.bloqueo_estricto),
};

const getQualitySearchFields = (p: QualityParameterItem) => [
  p.enunciado,
  p.id_pregunta,
  p.tipo_respuesta,
];

export const QualityEngineView: React.FC<QualityEngineViewProps> = ({
  parameters,
  onEditParameter,
}) => (
  <ModuleCollectionScaffold
    items={parameters}
    predicates={QUALITY_PREDICATES}
    kpiCards={QUALITY_KPI_CARDS}
    kpiLabels={QUALITY_KPI_LABELS}
    defaultTitle="Catálogo de Parámetros Normativos"
    defaultStatusDotColor="bg-sky-500"
    searchPlaceholder="Buscar parámetro o ID..."
    getSearchableFields={getQualitySearchFields}
    renderContent={({ visibleItems: visibleParams, layout }) =>
      layout === 'grid' ? (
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
      )
    }
  />
);
