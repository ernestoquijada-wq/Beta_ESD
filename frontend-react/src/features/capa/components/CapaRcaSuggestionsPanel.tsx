import React from 'react';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import type { CapaRcaSuggestion } from '../../../core/types/domain';

export interface CapaRcaSuggestionsPanelProps {
  ticketId: string;
  suggestions: CapaRcaSuggestion[];
  onApplySuggestion?: (ticketId: string, suggestion: CapaRcaSuggestion) => void;
}

/**
 * Sugerencias semánticas de Causa Raíz (RCA) recuperadas exclusivamente
 * desde resoluciones verificadas del mismo tenant (`search_similar_capa_rca`).
 */
export const CapaRcaSuggestionsPanel: React.FC<CapaRcaSuggestionsPanelProps> = ({
  ticketId,
  suggestions,
  onApplySuggestion,
}) => {
  if (!suggestions || suggestions.length === 0) return null;

  return (
    <Card className="mt-2 p-3 bg-[var(--token-surface-subtle)] border-[var(--token-border-subtle)]">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
        <div className="flex items-center gap-1.5">
          <BrandIcon
            name="bot"
            size={14}
            className="text-[var(--token-brand-primary)]"
          />
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--token-text-primary)]">
            Correlación Histórica RCA (pgvector)
          </span>
        </div>
        <span className="text-[10px] font-medium text-[var(--token-text-muted)]">
          Top {suggestions.length} resoluciones validadas de planta
        </span>
      </div>

      <div className="mt-2 space-y-2">
        {suggestions.map((sug) => {
          const pct = Math.round((sug.similitud_coseno || 0) * 100);
          return (
            <div
              key={`${ticketId}-${sug.id_ticket}`}
              className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-elevated)] p-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="font-mono font-bold text-[var(--token-text-primary)]">
                    {sug.id_ticket}
                  </span>
                  <span className="text-[var(--token-text-muted)]">·</span>
                  <span className="font-medium text-[var(--token-text-secondary)]">
                    {sug.tipo_activo_snapshot}
                  </span>
                  <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    {pct}% similitud
                  </span>
                  {typeof sug.medicion_cierre_log10 === 'number' && (
                    <span className="rounded bg-[var(--token-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--token-text-secondary)]">
                      log10={sug.medicion_cierre_log10.toFixed(2)}
                    </span>
                  )}
                </div>

                {onApplySuggestion && (
                  <button
                    type="button"
                    onClick={() => onApplySuggestion(ticketId, sug)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--token-text-primary)] hover:border-[var(--token-brand-primary)]"
                  >
                    <BrandIcon name="check" size={12} />
                    <span>Aplicar solución</span>
                  </button>
                )}
              </div>

              <p className="mt-1.5 text-xs text-[var(--token-text-primary)]">
                <span className="font-semibold">Causa Raíz:</span> {sug.causa_raiz}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--token-text-secondary)]">
                <span className="font-semibold">Acción Efectiva:</span>{' '}
                {sug.acciones_correctivas}
              </p>
            </div>
          );
        })}
      </div>
    </Card>
  );
};
