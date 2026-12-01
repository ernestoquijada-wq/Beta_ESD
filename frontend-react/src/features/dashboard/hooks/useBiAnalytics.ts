import { useCallback, useMemo } from 'react';
import type { HeatmapModeKey, ParetoSliceKey } from '../../../core/types/domain';
import type {
  AnalyticalAuditRecord,
  DrillDownFilter,
  HeatmapMatrixModel,
  ParetoBarItem,
} from '../types';
import {
  PARETO_SLICES,
  computeHeatmapMatrix,
  computeParetoBars,
  getCycleBucket,
  getParetoBucketKey,
} from './biAnalyticsCore';

export { PARETO_SLICES, getCycleBucket };

export function useBiAnalytics(
  analyticalRecords: AnalyticalAuditRecord[],
  paretoSlice: ParetoSliceKey,
  heatmapMode: HeatmapModeKey,
  drillDown: DrillDownFilter | null,
  configuredShiftColumns?: string[]
) {
  const paretoBars = useMemo<ParetoBarItem[]>(
    () => computeParetoBars(analyticalRecords, paretoSlice),
    [analyticalRecords, paretoSlice]
  );

  const heatmapMatrix = useMemo<HeatmapMatrixModel>(
    () => computeHeatmapMatrix(analyticalRecords, heatmapMode, configuredShiftColumns),
    [analyticalRecords, heatmapMode, configuredShiftColumns]
  );

  const drillDownRecords = useMemo(() => {
    if (!drillDown) return analyticalRecords;
    return analyticalRecords.filter(drillDown.predicate);
  }, [analyticalRecords, drillDown]);

  const makeParetoDrillFilter = useCallback(
    (barKey: string): DrillDownFilter => ({
      source: 'PARETO',
      label: `Pareto ${paretoSlice}: ${barKey}`,
      predicate: (r) => getParetoBucketKey(r, paretoSlice) === barKey,
    }),
    [paretoSlice]
  );

  const makeHeatmapDrillFilter = useCallback(
    (row: string, col: string): DrillDownFilter => ({
      source: 'HEATMAP',
      label: `Heatmap: ${row} · ${col}`,
      predicate: (r) =>
        heatmapMode === 'ZONA_FECHA'
          ? r.area === row && r.fecha.slice(0, 10) === col
          : r.planta === row && r.turno === col,
    }),
    [heatmapMode]
  );

  return {
    paretoBars,
    heatmapMatrix,
    drillDownRecords,
    makeParetoDrillFilter,
    makeHeatmapDrillFilter,
  };
}
