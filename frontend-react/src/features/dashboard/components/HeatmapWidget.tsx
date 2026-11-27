import React from 'react';
import { Card } from '../../../shared/ui/EnterpriseDesignSystem';
import type { HeatmapModeKey } from '../../../core/types/domain';
import type { HeatmapMatrixModel } from '../types';

export interface HeatmapWidgetProps {
  heatmapMode: HeatmapModeKey;
  onModeChange: (mode: HeatmapModeKey) => void;
  matrix: HeatmapMatrixModel;
  onDrillDownCell: (row: string, col: string) => void;
}

export const HeatmapWidget: React.FC<HeatmapWidgetProps> = React.memo(
  ({ heatmapMode, onModeChange, matrix, onDrillDownCell }) => {
    return (
      <Card className="p-4 flex flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--token-text-primary)]">
                Mapa de Calor Dinámico (Heatmaps)
              </h3>
              <p className="text-xs text-[var(--token-text-muted)]">
                Densidad de fallas por cuadrante — clic en cualquier celda roja para aislar registros
              </p>
            </div>
            <div
              className="inline-flex bg-[var(--token-surface-subtle)] p-0.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)]"
              role="group"
              aria-label="Modo de mapa de calor"
            >
              <button
                type="button"
                aria-pressed={heatmapMode === 'ZONA_FECHA'}
                onClick={() => onModeChange('ZONA_FECHA')}
                className={`px-2 py-1 rounded-[var(--token-radius-sm)] text-[11px] font-medium transition-colors cursor-pointer ${
                  heatmapMode === 'ZONA_FECHA'
                    ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                    : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
                }`}
              >
                Zona × Fecha
              </button>
              <button
                type="button"
                aria-pressed={heatmapMode === 'PLANTA_TURNO'}
                onClick={() => onModeChange('PLANTA_TURNO')}
                className={`px-2 py-1 rounded-[var(--token-radius-sm)] text-[11px] font-medium transition-colors cursor-pointer ${
                  heatmapMode === 'PLANTA_TURNO'
                    ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                    : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
                }`}
              >
                Planta × Turno
              </button>
            </div>
          </div>

          {matrix.rows.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--token-text-muted)]">
              Sin historial analítico suficiente para generar matriz de densidad.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-1 text-xs">
                <thead>
                  <tr>
                    <th className="text-left text-[11px] font-medium text-[var(--token-text-muted)] py-1 pr-2">
                      {heatmapMode === 'ZONA_FECHA' ? 'Área / Zona' : 'Planta'}
                    </th>
                    {matrix.cols.map((col) => (
                      <th
                        key={col}
                        className="text-center text-[11px] font-medium text-[var(--token-text-muted)] py-1 px-1 whitespace-nowrap"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrix.rows.map((row, rIdx) => (
                    <tr key={row}>
                      <td className="text-xs font-semibold text-[var(--token-text-primary)] py-1 pr-2 whitespace-nowrap">
                        {row}
                      </td>
                      {matrix.cells[rIdx].map((cell) => {
                        if (cell.total === 0) {
                          return (
                            <td key={cell.col} className="text-center">
                              <span className="inline-flex items-center justify-center w-full min-w-[56px] py-2 rounded-[var(--token-radius-md)] bg-[var(--token-surface-subtle)] border border-[var(--token-border-subtle)] text-[var(--token-text-muted)] text-[11px]">
                                —
                              </span>
                            </td>
                          );
                        }

                        return (
                          <td key={cell.col} className="text-center">
                            <button
                              type="button"
                              onClick={() => onDrillDownCell(cell.row, cell.col)}
                              title={`Ver ${cell.total} registro(s) (${cell.fails} fallas) en ${cell.row} · ${cell.col}`}
                              className={`w-full min-w-[56px] py-1.5 px-2 rounded-[var(--token-radius-md)] border text-[11px] font-semibold tabular-nums transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--token-border-focus)] ${cell.toneClass}`}
                            >
                              {cell.fails}/{cell.total}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
    );
  }
);

HeatmapWidget.displayName = 'HeatmapWidget';
