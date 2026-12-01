import type { HeatmapModeKey, ParetoSliceKey } from '../../../core/types/domain';
import type {
  AnalyticalAuditRecord,
  HeatmapMatrixModel,
  ParetoBarItem,
} from '../types';

export const PARETO_SLICES: { key: ParetoSliceKey; label: string; title: string }[] = [
  { key: 'ESTACION', label: 'Estación', title: 'Fallas por Estación' },
  { key: 'PLANTA', label: 'Planta', title: 'Rechazos por Planta' },
  { key: 'TURNO', label: 'Turno', title: 'Defectos por Turno' },
  { key: 'CICLO', label: 'T. Ciclo', title: 'Tiempos de Ciclo' },
];

export function getCycleBucket(min: number): string {
  if (min <= 3) return '≤ 3 min (Óptimo)';
  if (min <= 7) return '3–7 min (Estándar)';
  if (min <= 15) return '7–15 min (Demora)';
  return '≥ 15 min (Cuello Botella)';
}

export function getParetoBucketKey(r: AnalyticalAuditRecord, slice: ParetoSliceKey): string {
  if (slice === 'ESTACION') return r.id_activo;
  if (slice === 'PLANTA') return r.planta;
  if (slice === 'TURNO') return r.turno;
  return getCycleBucket(r.minutos_ciclo || 0);
}

export function getHeatToneClass(pct: number, fails: number): string {
  if (fails === 0) {
    return 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:border-emerald-300';
  }
  if (pct >= 50 || fails >= 3) {
    return 'bg-rose-600 border-rose-700 text-white hover:bg-rose-700';
  }
  if (pct >= 25 || fails === 2) {
    return 'bg-rose-100 border-rose-300 text-rose-800 hover:bg-rose-200/80';
  }
  return 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100';
}

export function computeParetoBars(
  analyticalRecords: AnalyticalAuditRecord[],
  paretoSlice: ParetoSliceKey
): ParetoBarItem[] {
  const bucket = new Map<string, { fails: number; totalMinutes: number; total: number }>();

  for (const r of analyticalRecords) {
    const k = getParetoBucketKey(r, paretoSlice);
    const cur = bucket.get(k) || { fails: 0, totalMinutes: 0, total: 0 };
    cur.total += 1;
    if (r.dictamen !== 'CUMPLE') cur.fails += 1;
    cur.totalMinutes += Math.max(0, Number(r.minutos_ciclo) || 0);
    bucket.set(k, cur);
  }

  const sorted = Array.from(bucket.entries())
    .map(([key, stat]) => ({
      key,
      value:
        paretoSlice === 'CICLO'
          ? Math.round(stat.totalMinutes * 10) / 10
          : stat.fails,
      totalEvents: stat.total,
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 7);

  const grandTotal = sorted.reduce((acc, s) => acc + s.value, 0) || 1;
  const maxVal = sorted[0]?.value || 1;
  let running = 0;

  return sorted.map((s) => {
    running += s.value;
    return {
      ...s,
      cumPct: Math.round((running / grandTotal) * 100),
      pct: Math.round((s.value / maxVal) * 100),
      ratio: Math.max(0.08, Math.min(1, s.value / maxVal)),
    };
  });
}

export function computeHeatmapMatrix(
  analyticalRecords: AnalyticalAuditRecord[],
  heatmapMode: HeatmapModeKey,
  configuredShiftColumns?: string[]
): HeatmapMatrixModel {
  const rowSet = new Set<string>();
  const colSet = new Set<string>();
  const cellMap = new Map<string, { total: number; fails: number }>();

  if (heatmapMode !== 'ZONA_FECHA' && Array.isArray(configuredShiftColumns)) {
    for (const shiftCol of configuredShiftColumns) {
      if (shiftCol && shiftCol.trim()) colSet.add(shiftCol.trim());
    }
  }

  for (const r of analyticalRecords) {
    const rowKey = heatmapMode === 'ZONA_FECHA' ? r.area : r.planta;
    const colKey = heatmapMode === 'ZONA_FECHA' ? r.fecha.slice(0, 10) : r.turno;
    rowSet.add(rowKey);
    colSet.add(colKey);
    const id = `${rowKey}::${colKey}`;
    const cur = cellMap.get(id) || { total: 0, fails: 0 };
    cur.total += 1;
    if (r.dictamen !== 'CUMPLE') cur.fails += 1;
    cellMap.set(id, cur);
  }

  const rows = Array.from(rowSet);
  const cols =
    heatmapMode !== 'ZONA_FECHA' && Array.isArray(configuredShiftColumns) && configuredShiftColumns.length > 0
      ? Array.from(colSet)
      : Array.from(colSet).sort();

  return {
    rows,
    cols,
    cells: rows.map((row) =>
      cols.map((col) => {
        const stat = cellMap.get(`${row}::${col}`) || { total: 0, fails: 0 };
        const pct = stat.total > 0 ? Math.round((stat.fails / stat.total) * 100) : 0;
        return {
          row,
          col,
          total: stat.total,
          fails: stat.fails,
          pct,
          toneClass: getHeatToneClass(pct, stat.fails),
        };
      })
    ),
  };
}
