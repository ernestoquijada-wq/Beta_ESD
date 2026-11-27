import React from 'react';
import { Card } from '../../../shared/ui/EnterpriseDesignSystem';
import type { ParetoSliceKey } from '../../../core/types/domain';
import { PARETO_SLICES } from '../hooks/useBiAnalytics';
import type { ParetoBarItem } from '../types';

export interface ParetoWidgetProps {
  paretoSlice: ParetoSliceKey;
  onSliceChange: (slice: ParetoSliceKey) => void;
  paretoBars: ParetoBarItem[];
  onDrillDownBar: (barKey: string) => void;
}

export const ParetoWidget: React.FC<ParetoWidgetProps> = React.memo(
  ({ paretoSlice, onSliceChange, paretoBars, onDrillDownBar }) => {
    const activeTitle = PARETO_SLICES.find((s) => s.key === paretoSlice)?.title;

    return (
      <Card className="p-4 flex flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--token-text-primary)]">
                Gráfico de Pareto (80/20)
              </h3>
              <p className="text-xs text-[var(--token-text-muted)]">
                {activeTitle} — clic en cualquier barra para drill-down
              </p>
            </div>
            <div
              className="inline-flex bg-[var(--token-surface-subtle)] p-0.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)]"
              role="group"
              aria-label="Selector de corte de Pareto"
            >
              {PARETO_SLICES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={paretoSlice === s.key}
                  onClick={() => onSliceChange(s.key)}
                  className={`px-2 py-1 rounded-[var(--token-radius-sm)] text-[11px] font-medium transition-colors cursor-pointer ${
                    paretoSlice === s.key
                      ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                      : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {paretoBars.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--token-text-muted)]">
              Sin incidentes fuera de norma para graficar en este corte.
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 items-end h-44 pt-4 px-2 border-b border-[var(--token-border-subtle)]">
                {paretoBars.map((bar, idx) => (
                  <button
                    key={bar.key}
                    type="button"
                    onClick={() => onDrillDownBar(bar.key)}
                    title={`Filtrar tabla por ${bar.key}`}
                    className="group flex flex-col items-center justify-end h-full min-w-0 text-center rounded-[var(--token-radius-sm)] focus-visible:outline-2 focus-visible:outline-[var(--token-border-focus)] cursor-pointer"
                  >
                    <span className="text-[10px] font-semibold text-[var(--token-text-secondary)] tabular-nums mb-1">
                      {bar.value}
                      {paretoSlice === 'CICLO' ? 'm' : ''} · {bar.cumPct}%
                    </span>
                    <div className="mwg-bar-track h-28 px-1">
                      <div
                        className={`mwg-bar-gpu rounded-t-[var(--token-radius-sm)] ${
                          idx === 0
                            ? 'bg-rose-600 group-hover:bg-rose-700'
                            : idx === 1
                            ? 'bg-amber-500 group-hover:bg-amber-600'
                            : 'bg-sky-600 group-hover:bg-sky-700'
                        }`}
                        style={{ '--bar-ratio': bar.ratio } as React.CSSProperties}
                      />
                    </div>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 px-2">
                {paretoBars.map((bar) => (
                  <button
                    key={`lbl-${bar.key}`}
                    type="button"
                    onClick={() => onDrillDownBar(bar.key)}
                    className="text-[10px] font-medium text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)] truncate text-center cursor-pointer"
                    title={bar.key}
                  >
                    {bar.key}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>
    );
  }
);

ParetoWidget.displayName = 'ParetoWidget';
