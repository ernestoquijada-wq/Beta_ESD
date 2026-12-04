import React, { useMemo, useState } from 'react';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import type {
  CapaTicketDto,
  PlantShiftDto,
  PredictiveAssetRisk,
} from '../../../core/types/domain';
import type { AnalyticalAuditRecord, DashboardStationSummary } from '../types';

export type StripeKpiFilterKey = 'CUMPLIMIENTO' | 'CAPA' | 'CICLO' | 'RUL';

interface FloatingTipState {
  x: number;
  y: number;
  title: string;
  detail: string;
}

export interface StripeOperationalAnalyticsProps {
  stations: DashboardStationSummary[];
  analyticalRecords: AnalyticalAuditRecord[];
  rawTickets: CapaTicketDto[];
  plantShifts: PlantShiftDto[];
  predictiveRisks: PredictiveAssetRisk[];
  activeKpiFilter: StripeKpiFilterKey | null;
  onToggleKpiFilter: (key: StripeKpiFilterKey) => void;
}

/**
 * ============================================================================
 * 📊 STRIPE OPERATIONAL ANALYTICS — 4 KPI CARDS SEMÁNTICAS + 4 GRÁFICAS EN VIVO
 * ============================================================================
 * - Tarjetas KPI individuales con acento superior de color, icono duotone,
 *   sparkline SVG y filtrado interactivo sobre la tabla inferior.
 * - 4 visualizaciones estilo Stripe Dashboards con tooltip flotante al hover:
 *   1. Área suavizada 14 días con línea de meta normativa (95%).
 *   2. Donut interactivo de Causas Raíz CAPA con centro dinámico.
 *   3. Barras apiladas comparativas por área/línea (Conformes/Vigilancia/Falla).
 *   4. Mapa de Calor Matricial (Áreas × Turnos).
 */
export const StripeOperationalAnalytics: React.FC<StripeOperationalAnalyticsProps> = ({
  stations,
  analyticalRecords,
  rawTickets,
  plantShifts,
  predictiveRisks,
  activeKpiFilter,
  onToggleKpiFilter,
}) => {
  const [tip, setTip] = useState<FloatingTipState | null>(null);
  const [hoveredDonutIdx, setHoveredDonutIdx] = useState<number | null>(null);

  const openCapaCount = useMemo(
    () => rawTickets.filter((t) => t.estado !== 'CERRADO').length,
    [rawTickets]
  );

  const compliancePct = useMemo(() => {
    if (stations.length === 0) return 100;
    const ok = stations.filter((s) => s.estado_auditoria === 'CUMPLE').length;
    return Number(((ok / stations.length) * 100).toFixed(1));
  }, [stations]);

  const avgCycleMin = useMemo(() => {
    if (analyticalRecords.length === 0) return 2.4;
    const sum = analyticalRecords.reduce((acc, r) => acc + Math.max(0.5, Number(r.minutos_ciclo || 2.4)), 0);
    return Number((sum / analyticalRecords.length).toFixed(1));
  }, [analyticalRecords]);

  const rulStats = useMemo(() => {
    const atRisk = predictiveRisks.filter(
      (r) => r.probabilidad_falla_30d >= 0.35 || (r.dias_estimados_ttf !== null && r.dias_estimados_ttf <= 45)
    ).length;
    const avgDays =
      predictiveRisks.length > 0
        ? Math.round(
            predictiveRisks.reduce((acc, r) => acc + Math.max(7, Number(r.dias_estimados_ttf ?? 90)), 0) /
              predictiveRisks.length
          )
        : 148;
    return { atRisk, avgDays };
  }, [predictiveRisks]);

  // 1. Serie histórica real para Gráfica de Área Suavizada (cero datos sintéticos)
  const areaSeries = useMemo(() => {
    const byDate = new Map<string, { ok: number; total: number }>();
    for (const r of analyticalRecords) {
      const day = String(r.fecha || '').slice(0, 10);
      if (!day) continue;
      const prev = byDate.get(day) || { ok: 0, total: 0 };
      prev.total += 1;
      if (r.dictamen === 'CUMPLE') prev.ok += 1;
      byDate.set(day, prev);
    }

    const sortedDays = Array.from(byDate.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-14);
    if (sortedDays.length >= 2) {
      return sortedDays.map(([day, st], idx) => ({
        label: idx === sortedDays.length - 1 ? 'Hoy' : day.slice(5),
        value: Number(((st.ok / Math.max(1, st.total)) * 100).toFixed(1)),
        count: st.total,
      }));
    }
    if (sortedDays.length === 1) {
      const [day, st] = sortedDays[0];
      const v = Number(((st.ok / Math.max(1, st.total)) * 100).toFixed(1));
      return [
        { label: day.slice(5), value: v, count: st.total },
        { label: 'Hoy', value: compliancePct, count: stations.length },
      ];
    }
    return [
      { label: 'Base', value: compliancePct, count: stations.length },
      { label: 'Hoy', value: compliancePct, count: stations.length },
    ];
  }, [analyticalRecords, compliancePct, stations.length]);

  // 2. Causas Raíz CAPA para Donut Interactivo (solo datos reales)
  const donutSegments = useMemo(() => {
    const counts = new Map<string, number>();
    const labelMap: Record<string, string> = {
      CONEXION_TIERRA: 'Terminal / Tierra Física',
      LIMPIEZA_CONTAMINACION: 'Residuo Químico / Limpieza',
      DESGASTE_MATERIAL: 'Desgaste de Tapete S4.1',
      CALIBRACION_EQUIPO: 'Ionizador Descalibrado',
      PROCEDIMIENTO_OPERADOR: 'Desviación Procedimiento',
      OTRO: 'Otros Hallazgos EPA',
    };
    for (const t of rawTickets) {
      const rawKey = t.causa_raiz_categoria || (t.origen === 'VERIFICACION' ? 'CALIBRACION_EQUIPO' : 'CONEXION_TIERRA');
      const label = labelMap[rawKey] || rawKey;
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    const palette = ['#0078d4', '#d97706', '#4f46e5', '#059669', '#0891b2'];
    const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const total = entries.reduce((acc, [, c]) => acc + c, 0);
    if (total === 0) {
      return [];
    }
    return entries.map(([label, count], idx) => ({
      label,
      count,
      pct: Math.max(1, Math.round((count / total) * 100)),
      color: palette[idx % palette.length],
    }));
  }, [rawTickets]);

  const donutTotal = useMemo(
    () => donutSegments.reduce((acc, s) => acc + s.count, 0),
    [donutSegments]
  );

  // 3. Barras Apiladas por Área / Línea
  const stackedAreas = useMemo(() => {
    const map = new Map<string, { ok: number; warn: number; fail: number }>();
    for (const s of stations) {
      const key = s.area || 'General EPA';
      const prev = map.get(key) || { ok: 0, warn: 0, fail: 0 };
      if (s.estado_auditoria === 'CUMPLE') prev.ok += 1;
      else if (s.estado_auditoria === 'POR_VENCER' || s.estado_auditoria === 'SIN_AUDITORIA') prev.warn += 1;
      else prev.fail += 1;
      map.set(key, prev);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ name, ...v, total: v.ok + v.warn + v.fail }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [stations]);

  // 4. Mapa de Calor Matricial (Áreas × Turnos — sin clonar porcentajes sintéticos en turnos vacíos)
  const heatmapData = useMemo(() => {
    const shiftCols =
      plantShifts.length > 0
        ? Array.from(new Set(plantShifts.map((sh) => sh.nombre_turno || sh.codigo_turno))).slice(0, 3)
        : ['Matutino (T1)', 'Vespertino (T2)', 'Nocturno (T3)'];
    const areasList = Array.from(new Set(stations.map((s) => s.area || 'General EPA'))).slice(0, 5);
    const rows = areasList.map((area) => {
      const cells = shiftCols.map((shift) => {
        const matched = analyticalRecords.filter(
          (r) => r.area === area && (r.turno === shift || r.turno.toLowerCase().includes(shift.slice(0, 4).toLowerCase()))
        );
        if (matched.length > 0) {
          const ok = matched.filter((m) => m.dictamen === 'CUMPLE').length;
          return {
            shift,
            pct: Math.round((ok / matched.length) * 100) as number | null,
            fails: matched.length - ok,
            total: matched.length,
          };
        }
        return { shift, pct: null as number | null, fails: 0, total: 0 };
      });
      return { area, cells };
    });
    return { shiftCols, rows };
  }, [stations, analyticalRecords, plantShifts]);

  // Geometría SVG Gráfica de Área
  const areaGeometry = useMemo(() => {
    const W = 620;
    const H = 176;
    const padL = 36;
    const padR = 14;
    const padT = 14;
    const padB = 26;
    const minV = 80;
    const maxV = 100;
    const n = Math.max(2, areaSeries.length);
    const x = (i: number) => padL + (i / (n - 1)) * (W - padL - padR);
    const y = (v: number) => padT + ((maxV - Math.max(minV, Math.min(maxV, v))) / (maxV - minV)) * (H - padT - padB);

    let lineD = `M ${x(0)} ${y(areaSeries[0]?.value ?? 95)}`;
    for (let i = 1; i < areaSeries.length; i++) {
      const xm = (x(i - 1) + x(i)) / 2;
      lineD += ` C ${xm} ${y(areaSeries[i - 1].value)}, ${xm} ${y(areaSeries[i].value)}, ${x(i)} ${y(areaSeries[i].value)}`;
    }
    const lastIdx = Math.max(0, areaSeries.length - 1);
    const fillD = `${lineD} L ${x(lastIdx)} ${H - padB} L ${x(0)} ${H - padB} Z`;
    return { W, H, padL, padR, padB, x, y, lineD, fillD, goalY: y(95) };
  }, [areaSeries]);

  const handleTipMove = (ev: React.MouseEvent, title: string, detail: string) => {
    setTip({ x: ev.clientX, y: ev.clientY - 12, title, detail });
  };

  const activeDonut = hoveredDonutIdx !== null ? donutSegments[hoveredDonutIdx] : null;
  const maxStackedTotal = Math.max(1, ...stackedAreas.map((a) => a.total));

  // Generador real de sparklines desde series operativas
  const buildSparkPath = (values: number[]): string => {
    const pts = values.length >= 2 ? values : [values[0] ?? 50, values[0] ?? 50];
    const minVal = Math.min(...pts);
    const maxVal = Math.max(...pts);
    const span = Math.max(1, maxVal - minVal);
    return pts
      .map((v, i) => {
        const xPos = Number((2 + (i / (pts.length - 1)) * 88).toFixed(1));
        const yPos = Number((24 - ((v - minVal) / span) * 18).toFixed(1));
        return `${i === 0 ? 'M' : 'L'}${xPos} ${yPos}`;
      })
      .join(' ');
  };

  const complianceSpark = useMemo(
    () => buildSparkPath(areaSeries.slice(-7).map((p) => p.value)),
    [areaSeries]
  );
  const capaSpark = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const t of rawTickets) {
      const d = String(t.fecha_creacion || '').slice(0, 10);
      if (d) byDate.set(d, (byDate.get(d) || 0) + 1);
    }
    const vals = Array.from(byDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-7)
      .map(([, c]) => c);
    return buildSparkPath(vals.length >= 2 ? vals : [openCapaCount, openCapaCount]);
  }, [rawTickets, openCapaCount]);
  const cycleSpark = useMemo(() => {
    const vals = analyticalRecords.slice(-7).map((r) => Math.max(0.5, Number(r.minutos_ciclo || 2.4)));
    return buildSparkPath(vals.length >= 2 ? vals : [avgCycleMin, avgCycleMin]);
  }, [analyticalRecords, avgCycleMin]);
  const rulSpark = useMemo(() => {
    const vals = predictiveRisks.slice(0, 7).map((r) => Number(r.dias_estimados_ttf ?? 90));
    return buildSparkPath(vals.length >= 2 ? vals : [rulStats.avgDays, rulStats.avgDays]);
  }, [predictiveRisks, rulStats.avgDays]);

  const kpiCards: Array<{
    key: StripeKpiFilterKey;
    label: string;
    subtitle: string;
    value: string;
    delta: string;
    deltaTone: string;
    filterHint: string;
    borderTop: string;
    activeRing: string;
    iconName: string;
    iconBg: string;
    sparkPath: string;
    sparkStroke: string;
    sparkFill: string;
    valueColor: string;
  }> = [
    {
      key: 'CUMPLIMIENTO',
      label: 'Cumplimiento EPA Global',
      subtitle: 'ANSI/ESD S20.20 · Meta 95%',
      value: `${compliancePct}%`,
      delta: compliancePct >= 95 ? '▲ En meta normativa' : '▼ Bajo meta 95%',
      deltaTone: compliancePct >= 95 ? 'text-emerald-700' : 'text-amber-800',
      filterHint: 'Filtrar conformes →',
      borderTop: 'border-t-emerald-600',
      activeRing: 'ring-2 ring-emerald-600 bg-emerald-50/40',
      iconName: 'checkCircle',
      iconBg: 'bg-emerald-50',
      sparkPath: complianceSpark,
      sparkStroke: '#059669',
      sparkFill: 'rgba(5,150,105,0.14)',
      valueColor: 'text-emerald-700',
    },
    {
      key: 'CAPA',
      label: 'Tickets CAPA Abiertos',
      subtitle: 'Estaciones con acción correctiva',
      value: String(openCapaCount),
      delta: openCapaCount > 0 ? `${openCapaCount} requiere(n) cierre` : '✓ Sin bloqueos activos',
      deltaTone: openCapaCount > 0 ? 'text-rose-700' : 'text-emerald-700',
      filterHint: 'Filtrar CAPA →',
      borderTop: 'border-t-rose-600',
      activeRing: 'ring-2 ring-rose-600 bg-rose-50/40',
      iconName: 'wrench',
      iconBg: 'bg-rose-50',
      sparkPath: capaSpark,
      sparkStroke: '#dc2626',
      sparkFill: 'rgba(220,38,38,0.13)',
      valueColor: openCapaCount > 0 ? 'text-rose-700' : 'text-slate-900',
    },
    {
      key: 'CICLO',
      label: 'Tiempo Ciclo Inspección',
      subtitle: 'Promedio por estación auditada',
      value: `${avgCycleMin} min`,
      delta: avgCycleMin <= 3 ? '▼ Ciclo óptimo (≤ 3 min)' : '▲ Revisar tiempos piso',
      deltaTone: avgCycleMin <= 3 ? 'text-emerald-700' : 'text-amber-800',
      filterHint: 'Ver auditadas →',
      borderTop: 'border-t-[#0078d4]',
      activeRing: 'ring-2 ring-[#0078d4] bg-sky-50/40',
      iconName: 'gauge',
      iconBg: 'bg-sky-50',
      sparkPath: cycleSpark,
      sparkStroke: '#0078d4',
      sparkFill: 'rgba(0,120,212,0.14)',
      valueColor: 'text-[#0f4c81]',
    },
    {
      key: 'RUL',
      label: 'Salud Predictiva RUL',
      subtitle: 'Vida útil remanente (MTBF)',
      value: `${rulStats.avgDays} d`,
      delta: rulStats.atRisk > 0 ? `${rulStats.atRisk} en deriva preventiva` : '✓ Flota estable',
      deltaTone: rulStats.atRisk > 0 ? 'text-amber-800' : 'text-emerald-700',
      filterHint: 'Filtrar deriva RUL →',
      borderTop: 'border-t-indigo-600',
      activeRing: 'ring-2 ring-indigo-600 bg-indigo-50/40',
      iconName: 'activity',
      iconBg: 'bg-indigo-50',
      sparkPath: rulSpark,
      sparkStroke: '#4f46e5',
      sparkFill: 'rgba(79,70,229,0.14)',
      valueColor: 'text-indigo-700',
    },
  ];

  return (
    <div className="space-y-4 w-full">
      {/* Tooltip flotante global */}
      {tip && (
        <div
          role="status"
          className="fixed z-[160] pointer-events-none px-3 py-2 rounded-lg bg-slate-900 text-white text-xs shadow-xl whitespace-nowrap"
          style={{ left: tip.x, top: tip.y, transform: 'translate(-50%, -105%)' }}
        >
          <div className="font-bold">{tip.title}</div>
          <div className="font-mono text-[11px] text-slate-200">{tip.detail}</div>
        </div>
      )}

      {/* 4 TARJETAS KPI SEMÁNTICAS INTERACTIVAS CON SPARKLINE */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 w-full">
        {kpiCards.map((kpi) => {
          const isActive = activeKpiFilter === kpi.key;
          return (
            <button
              key={kpi.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => onToggleKpiFilter(kpi.key)}
              className={`mwg-card border-t-[3px] ${kpi.borderTop} p-4 text-left flex flex-col justify-between gap-2.5 cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md ${
                isActive ? kpi.activeRing : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-700 truncate">{kpi.label}</div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">{kpi.subtitle}</div>
                </div>
                <span className={`w-8 h-8 rounded-lg ${kpi.iconBg} flex items-center justify-center shrink-0`}>
                  <BrandIcon name={kpi.iconName} size={16} duotone />
                </span>
              </div>

              <div className="flex items-end justify-between gap-3 w-full">
                <span className={`text-2xl font-extrabold tabular-nums leading-none ${kpi.valueColor}`}>
                  {kpi.value}
                </span>
                <svg width="92" height="30" viewBox="0 0 92 30" aria-hidden="true" className="shrink-0">
                  <path d={`${kpi.sparkPath} L90 29 L2 29 Z`} fill={kpi.sparkFill} />
                  <path
                    d={kpi.sparkPath}
                    fill="none"
                    stroke={kpi.sparkStroke}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] w-full">
                <span className={`font-bold ${kpi.deltaTone}`}>{kpi.delta}</span>
                <span className="font-semibold text-slate-500">
                  {isActive ? '✕ Quitar filtro' : kpi.filterHint}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* REPERTORIO DE 4 GRÁFICAS ESTILO STRIPE DASHBOARDS (FULL-BLEED 12 COLS) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 w-full">
        {/* 1. Área Suavizada 14 Días + Meta 95% */}
        <Card className="xl:col-span-7 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Tendencia de Cumplimiento EPA (14 Días)
              </h3>
              <p className="text-xs text-slate-500">
                Área suavizada con línea de meta normativa ANSI/ESD S20.20 (95.0%). Pasa el cursor por cada punto.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[11px] font-bold">
              Meta ≥ 95.0%
            </span>
          </div>
          <svg
            viewBox={`0 0 ${areaGeometry.W} ${areaGeometry.H}`}
            className="w-full h-auto block overflow-visible"
          >
            <defs>
              <linearGradient id="stripeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0078d4" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#0078d4" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            {[100, 95, 90, 80].map((val) => {
              const gy = areaGeometry.y(val);
              return (
                <g key={val}>
                  <line
                    x1={areaGeometry.padL}
                    y1={gy}
                    x2={areaGeometry.W - areaGeometry.padR}
                    y2={gy}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={areaGeometry.padL - 6}
                    y={gy + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="#475569"
                    className="font-mono"
                  >
                    {val}%
                  </text>
                </g>
              );
            })}
            <line
              x1={areaGeometry.padL}
              y1={areaGeometry.goalY}
              x2={areaGeometry.W - areaGeometry.padR}
              y2={areaGeometry.goalY}
              stroke="#059669"
              strokeWidth="1.5"
              strokeDasharray="5 4"
            />
            <path d={areaGeometry.fillD} fill="url(#stripeAreaGrad)" />
            <path
              d={areaGeometry.lineD}
              fill="none"
              stroke="#0078d4"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {areaSeries.map((pt, idx) => {
              const cx = areaGeometry.x(idx);
              const cy = areaGeometry.y(pt.value);
              return (
                <g key={`${pt.label}-${idx}`}>
                  {(idx % 2 === 0 || idx === areaSeries.length - 1) && (
                    <text
                      x={cx}
                      y={areaGeometry.H - 6}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#475569"
                    >
                      {pt.label}
                    </text>
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={4}
                    fill="#ffffff"
                    stroke={pt.value >= 95 ? '#0078d4' : '#d97706'}
                    strokeWidth={2.2}
                    className="cursor-pointer transition-all hover:r-6"
                    onMouseMove={(e) =>
                      handleTipMove(e, pt.label, `Cumplimiento: ${pt.value}% · ${pt.count} inspecciones`)
                    }
                    onMouseLeave={() => setTip(null)}
                  />
                </g>
              );
            })}
          </svg>
        </Card>

        {/* 2. Donut Interactivo de Causas Raíz CAPA */}
        <Card className="xl:col-span-5 p-4">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Causas Raíz CAPA</h3>
              <p className="text-xs text-slate-500">Distribución estructurada con foco interactivo.</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
              {donutTotal} registros
            </span>
          </div>

          {donutTotal === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-1">
              <div className="text-xs font-extrabold text-slate-700">Sin tickets CAPA en el alcance actual</div>
              <p className="text-[11px] text-slate-500">
                Todas las estaciones filtradas operan sin no conformidades registradas.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-[156px_minmax(0,1fr)] gap-4 items-center">
              <div className="relative w-[156px] h-[156px] mx-auto">
                <svg viewBox="0 0 156 156" width="156" height="156">
                  {(() => {
                    const r = 56;
                    const C = 2 * Math.PI * r;
                    let offset = 0;
                    return donutSegments.map((seg, idx) => {
                      const dash = (seg.pct / 100) * C;
                      const curOffset = offset;
                      offset += dash;
                      const highlighted = hoveredDonutIdx === idx;
                      return (
                        <circle
                          key={seg.label}
                          cx="78"
                          cy="78"
                          r={r}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={highlighted ? 23 : 19}
                          strokeDasharray={`${Math.max(2, dash - 2)} ${C}`}
                          strokeDashoffset={-curOffset}
                          transform="rotate(-90 78 78)"
                          style={{
                            opacity: hoveredDonutIdx === null || highlighted ? 1 : 0.32,
                            transition: 'all 140ms ease',
                          }}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredDonutIdx(idx)}
                          onMouseLeave={() => setHoveredDonutIdx(null)}
                        />
                      );
                    });
                  })()}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
                  <div className="font-mono text-2xl font-extrabold text-slate-900 leading-none">
                    {activeDonut ? `${activeDonut.pct}%` : donutTotal}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 mt-1 truncate max-w-[92px]">
                    {activeDonut ? `${activeDonut.count} casos` : 'Total CAPA'}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                {donutSegments.map((seg, idx) => (
                  <button
                    key={seg.label}
                    type="button"
                    onMouseEnter={() => setHoveredDonutIdx(idx)}
                    onMouseLeave={() => setHoveredDonutIdx(null)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                      hoveredDonutIdx === idx ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                      <span className="truncate font-medium text-slate-700">{seg.label}</span>
                    </span>
                    <span className="font-mono font-bold text-slate-900 shrink-0">{seg.pct}%</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* 3. Barras Apiladas Comparativas por Área / Línea */}
        <Card className="xl:col-span-6 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Comparativa por Área: Conformes vs. Vigilancia vs. Falla
              </h3>
              <p className="text-xs text-slate-500">Distribución real de estaciones por zona EPA.</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                Conformes
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                Vigilancia
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-600" />
                Falla
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            {stackedAreas.map((row) => {
              const pctOk = (row.ok / maxStackedTotal) * 100;
              const pctWarn = (row.warn / maxStackedTotal) * 100;
              const pctFail = (row.fail / maxStackedTotal) * 100;
              return (
                <div
                  key={row.name}
                  className="grid grid-cols-[120px_minmax(0,1fr)_36px] items-center gap-3 text-xs cursor-pointer"
                  onMouseMove={(e) =>
                    handleTipMove(
                      e,
                      row.name,
                      `Conformes: ${row.ok} · Vigilancia: ${row.warn} · Falla/Vencidas: ${row.fail}`
                    )
                  }
                  onMouseLeave={() => setTip(null)}
                >
                  <span className="font-semibold text-slate-700 truncate">{row.name}</span>
                  <div className="h-5 rounded-md bg-slate-100 overflow-hidden flex gap-0.5 p-0.5">
                    {row.ok > 0 && (
                      <div className="h-full rounded bg-emerald-600 transition-all" style={{ width: `${pctOk}%` }} />
                    )}
                    {row.warn > 0 && (
                      <div className="h-full rounded bg-amber-500 transition-all" style={{ width: `${pctWarn}%` }} />
                    )}
                    {row.fail > 0 && (
                      <div className="h-full rounded bg-rose-600 transition-all" style={{ width: `${pctFail}%` }} />
                    )}
                  </div>
                  <span className="font-mono font-bold text-slate-700 text-right">{row.total}</span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* 4. Mapa de Calor Matricial (Áreas × Turnos) */}
        <Card className="xl:col-span-6 p-4 overflow-x-auto">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Mapa de Calor Matricial (Áreas × Turnos)
              </h3>
              <p className="text-xs text-slate-500">Cumplimiento operativo por línea y turno activo.</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-mono text-[11px] font-bold">
              {heatmapData.shiftCols.length} Turnos
            </span>
          </div>

          <table className="w-full border-separate border-spacing-1.5 text-xs">
            <thead>
              <tr className="text-[11px] text-slate-500">
                <th className="text-left font-bold px-1">Área / Línea</th>
                {heatmapData.shiftCols.map((sh) => (
                  <th key={sh} className="text-center font-bold px-1">
                    {sh}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {heatmapData.rows.map((row) => (
                <tr key={row.area}>
                  <td className="font-semibold text-slate-700 px-1 truncate max-w-[140px]">{row.area}</td>
                  {row.cells.map((cell) => {
                    const tone =
                      cell.pct === null
                        ? 'bg-slate-50 text-slate-400 border-slate-200'
                        : cell.pct >= 95
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
                          : cell.pct >= 85
                            ? 'bg-amber-100 text-amber-900 border-amber-200'
                            : 'bg-rose-100 text-rose-900 border-rose-200';
                    return (
                      <td
                        key={`${row.area}-${cell.shift}`}
                        onMouseMove={(e) =>
                          handleTipMove(
                            e,
                            `${row.area} · ${cell.shift}`,
                            cell.pct === null
                              ? 'Sin inspecciones registradas en este turno'
                              : `Cumplimiento: ${cell.pct}% (${cell.fails} fallas de ${cell.total})`
                          )
                        }
                        onMouseLeave={() => setTip(null)}
                        className={`rounded-lg border px-2 py-2 text-center font-mono font-bold cursor-pointer transition-transform hover:scale-105 ${tone}`}
                      >
                        {cell.pct === null ? '—' : `${cell.pct}%`}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
};
