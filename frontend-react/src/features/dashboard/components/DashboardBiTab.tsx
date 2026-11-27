import React, { useEffect, useRef } from 'react';
import { ActiveFilterChip, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import type { HeatmapModeKey, ParetoSliceKey } from '../../../core/types/domain';
import type {
  AnalyticalAuditRecord,
  DashboardStationSummary,
  DrillDownFilter,
  HeatmapMatrixModel,
  ParetoBarItem,
} from '../types';
import { HeatmapWidget } from './HeatmapWidget';
import { ParetoWidget } from './ParetoWidget';

export interface DashboardBiTabProps {
  analyticalRecords: AnalyticalAuditRecord[];
  paretoSlice: ParetoSliceKey;
  onParetoSliceChange: (slice: ParetoSliceKey) => void;
  paretoBars: ParetoBarItem[];
  onDrillDownBar: (barKey: string) => void;
  heatmapMode: HeatmapModeKey;
  onHeatmapModeChange: (mode: HeatmapModeKey) => void;
  heatmapMatrix: HeatmapMatrixModel;
  onDrillDownCell: (row: string, col: string) => void;
  drillDown: DrillDownFilter | null;
  onClearDrillDown: () => void;
  drillDownRecords: AnalyticalAuditRecord[];
  stationById: Map<string, DashboardStationSummary>;
  onOpenStation: (station: DashboardStationSummary) => void;
}

export const DashboardBiTab: React.FC<DashboardBiTabProps> = ({
  analyticalRecords,
  paretoSlice,
  onParetoSliceChange,
  paretoBars,
  onDrillDownBar,
  heatmapMode,
  onHeatmapModeChange,
  heatmapMatrix,
  onDrillDownCell,
  drillDown,
  onClearDrillDown,
  drillDownRecords,
  stationById,
  onOpenStation,
}) => {
  const drillDownTableRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!drillDown) return;
    const rafId = window.requestAnimationFrame(() => {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      drillDownTableRef.current?.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'start',
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [drillDown]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ParetoWidget
          paretoSlice={paretoSlice}
          onSliceChange={onParetoSliceChange}
          paretoBars={paretoBars}
          onDrillDownBar={onDrillDownBar}
        />
        <HeatmapWidget
          heatmapMode={heatmapMode}
          onModeChange={onHeatmapModeChange}
          matrix={heatmapMatrix}
          onDrillDownCell={onDrillDownCell}
        />
      </div>

      <div ref={drillDownTableRef} className="space-y-3 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-bold text-[var(--token-text-primary)]">
              Registros de Trazabilidad Analítica
            </h3>
            <span className="px-2 py-0.5 rounded-[var(--token-radius-md)] text-xs font-semibold bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] tabular-nums">
              {drillDownRecords.length} de {analyticalRecords.length}
            </span>
            {drillDown && (
              <ActiveFilterChip label={drillDown.label} onClear={onClearDrillDown} />
            )}
          </div>
          <span className="text-xs text-[var(--token-text-muted)]">
            Clic en una fila para inspeccionar el activo
          </span>
        </div>

        {drillDownRecords.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-sm text-[var(--token-text-muted)]">
              Sin registros analíticos coincidentes con la selección.
            </p>
          </Card>
        ) : (
          <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
            {drillDownRecords.map((rec) => {
              const matchedStation = stationById.get(rec.id_activo);
              const canOpen = Boolean(matchedStation);
              return (
                <button
                  key={rec.id}
                  type="button"
                  disabled={!canOpen}
                  onClick={() => matchedStation && onOpenStation(matchedStation)}
                  className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                    canOpen
                      ? 'hover:bg-[var(--token-surface-hover)] cursor-pointer'
                      : 'opacity-75 cursor-default'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-[var(--token-text-primary)]">
                        {rec.id_activo}
                      </span>
                      <span className="text-xs font-semibold text-[var(--token-text-primary)] truncate">
                        {rec.descripcion_activo}
                      </span>
                      <span className="text-[11px] text-[var(--token-text-muted)]">
                        {rec.planta} · {rec.area} · {rec.turno}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                      {rec.motivo} · Auditor: {rec.auditor} · {rec.fecha.slice(0, 10)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono text-[var(--token-text-muted)] tabular-nums">
                      {rec.minutos_ciclo} min
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                        rec.dictamen === 'CUMPLE'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {rec.dictamen}
                    </span>
                  </div>
                </button>
              );
            })}
          </Card>
        )}
      </div>
    </div>
  );
};
