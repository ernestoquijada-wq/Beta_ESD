import React, { useCallback, useMemo, useState } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import type {
  CapaTicketDto,
  PlantShiftDto,
  PredictiveAssetRisk,
} from '../../core/types/domain';
import type {
  AnalyticalAuditRecord,
  DashboardStationSummary,
} from '../../features/dashboard/types';
import { BrandIcon, Card } from '../ui/EnterpriseDesignSystem';
import {
  buildAutomaticInsights,
  resolveCauseLabel,
  type AreaSummaryRow,
  type CrossFilterSelection,
  type FilteredExecutiveDataset,
} from './analyticsFilterModel';
import {
  HighResEChartCard,
  type ChartCaptureRegistry,
  type SummaryTableRow,
} from './HighResEChartCard';

export interface ExecutiveAnalyticsSuiteProps {
  dataset: FilteredExecutiveDataset;
  plantShifts: PlantShiftDto[];
  predictiveRisks?: PredictiveAssetRisk[];
  activeCrossFilter: CrossFilterSelection | null;
  onToggleCrossFilter: (next: CrossFilterSelection | null) => void;
  captureRegistry?: ChartCaptureRegistry;
  goalPct?: number;
  showInsightsBanner?: boolean;
}

type AreaChartView = 'bar_vertical' | 'bar_horizontal' | 'heatmap';
type TimeChartView = 'line' | 'area' | 'stacked_bar';
type DistChartView = 'donut' | 'progress_ring' | 'summary_table';
type CauseChartView = 'donut' | 'bar_horizontal' | 'summary_table';

const AREA_VIEW_OPTIONS = [
  { key: 'bar_vertical' as const, label: 'Barras verticales' },
  { key: 'bar_horizontal' as const, label: 'Barras horizontales' },
  { key: 'heatmap' as const, label: 'Mapa de calor' },
];

const TIME_VIEW_OPTIONS = [
  { key: 'area' as const, label: 'Área suavizada' },
  { key: 'line' as const, label: 'Línea de tendencia' },
  { key: 'stacked_bar' as const, label: 'Barras apiladas' },
];

const DIST_VIEW_OPTIONS = [
  { key: 'donut' as const, label: 'Dona' },
  { key: 'progress_ring' as const, label: 'Anillo de progreso' },
  { key: 'summary_table' as const, label: 'Tabla resumen' },
];

const CAUSE_VIEW_OPTIONS = [
  { key: 'donut' as const, label: 'Dona' },
  { key: 'bar_horizontal' as const, label: 'Barras horizontales' },
  { key: 'summary_table' as const, label: 'Tabla resumen' },
];

const STATUS_BUCKETS: ReadonlyArray<{
  code: DashboardStationSummary['estado_auditoria'];
  label: string;
  color: string;
}> = [
  { code: 'CUMPLE', label: 'En norma', color: '#059669' },
  { code: 'POR_VENCER', label: 'Por vencer', color: '#d97706' },
  { code: 'VENCIDO', label: 'Vencido', color: '#ea580c' },
  { code: 'FALLA', label: 'Falla crítica', color: '#e11d48' },
  { code: 'SIN_AUDITORIA', label: 'Sin verificar', color: '#64748b' },
];

const CAUSE_PALETTE = ['#0F4C81', '#d97706', '#4f46e5', '#059669', '#0891b2', '#e11d48'];

/**
 * Suite analítica ejecutiva 100% reactiva a filtros:
 * - 4 tarjetas KPI interactivas + conclusiones automáticas
 * - 4 gráficas Canvas HD (Apache ECharts, 3x) con selector dinámico de tipo de gráfica y cross-filtering
 */
export const ExecutiveAnalyticsSuite: React.FC<ExecutiveAnalyticsSuiteProps> = ({
  dataset,
  plantShifts,
  predictiveRisks = [],
  activeCrossFilter,
  onToggleCrossFilter,
  captureRegistry,
  goalPct = 95,
  showInsightsBanner = true,
}) => {
  const [areaView, setAreaView] = useState<AreaChartView>('bar_vertical');
  const [timeView, setTimeView] = useState<TimeChartView>('area');
  const [distView, setDistView] = useState<DistChartView>('donut');
  const [causeView, setCauseView] = useState<CauseChartView>('donut');

  const { stations, audits, tickets, areaSummary } = dataset;

  const toggleCross = useCallback(
    (selection: CrossFilterSelection) => {
      if (
        activeCrossFilter &&
        activeCrossFilter.dimension === selection.dimension &&
        activeCrossFilter.value === selection.value
      ) {
        onToggleCrossFilter(null);
      } else {
        onToggleCrossFilter(selection);
      }
    },
    [activeCrossFilter, onToggleCrossFilter]
  );

  // KPIs ejecutivos reactivos
  const kpis = useMemo(() => {
    const totalStations = stations.length;
    const inNorm = stations.filter((s) => s.estado_auditoria === 'CUMPLE').length;
    const compliancePct = totalStations > 0 ? Number(((inNorm / totalStations) * 100).toFixed(1)) : 0;
    const openCapas = tickets.filter((t) => t.estado !== 'CERRADO').length;
    const avgCycleMin =
      audits.length > 0
        ? Number(
            (
              audits.reduce((acc, r) => acc + Math.max(0.5, Number(r.minutos_ciclo || 2.4)), 0) /
              audits.length
            ).toFixed(1)
          )
        : 0;
    const scopedIds = new Set(stations.map((s) => s.id_activo));
    const atRiskPredictive = predictiveRisks.filter(
      (r) =>
        scopedIds.has(r.id_activo) &&
        (r.probabilidad_falla_30d >= 0.35 ||
          (r.dias_estimados_ttf !== null && r.dias_estimados_ttf <= 45))
    ).length;
    const alertStations = stations.filter(
      (s) => s.estado_auditoria === 'FALLA' || s.estado_auditoria === 'VENCIDO'
    ).length;

    return {
      totalStations,
      inNorm,
      compliancePct,
      openCapas,
      avgCycleMin,
      riskCount: Math.max(alertStations, atRiskPredictive),
      alertStations,
    };
  }, [stations, audits, tickets, predictiveRisks]);

  const insights = useMemo(() => buildAutomaticInsights(dataset, goalPct), [dataset, goalPct]);

  // 1. Datos: Comparativa por Cuadrante / Área + Matriz Área × Turno para Heatmap
  const topAreas = useMemo<AreaSummaryRow[]>(() => areaSummary.slice(0, 8), [areaSummary]);

  const areaShiftHeatmap = useMemo(() => {
    const shiftLabels =
      plantShifts.length > 0
        ? Array.from(
            new Set(
              plantShifts
                .filter((sh) => sh.activo !== false)
                .map((sh) => sh.nombre_turno || sh.codigo_turno)
            )
          ).slice(0, 4)
        : ['Matutino', 'Vespertino', 'Nocturno'];
    const areaNames = topAreas.map((a) => a.area).slice(0, 6);
    const points: Array<[number, number, number | '-', number, number]> = [];
    areaNames.forEach((areaName, yIdx) => {
      shiftLabels.forEach((shiftName, xIdx) => {
        const matched = audits.filter(
          (r) =>
            r.area === areaName &&
            (r.turno.toLowerCase().includes(shiftName.toLowerCase().slice(0, 4)) ||
              shiftName.toLowerCase().includes(r.turno.toLowerCase().slice(0, 4)))
        );
        if (matched.length > 0) {
          const ok = matched.filter((m) => m.dictamen === 'CUMPLE').length;
          points.push([xIdx, yIdx, Math.round((ok / matched.length) * 100), matched.length, matched.length - ok]);
        } else {
          points.push([xIdx, yIdx, '-', 0, 0]);
        }
      });
    });
    return { shiftLabels, areaNames, points };
  }, [topAreas, audits, plantShifts]);

  const buildAreaOption = useCallback(
    (view: AreaChartView): EChartsCoreOption | null => {
      if (topAreas.length === 0) return null;

      if (view === 'heatmap') {
        return {
          animationDuration: 450,
          tooltip: {
            position: 'top',
            formatter: (params: unknown) => {
              const p = params as { value?: [number, number, number | '-', number, number] };
              const v = p.value;
              if (!v) return '';
              const shift = areaShiftHeatmap.shiftLabels[v[0]] || '';
              const area = areaShiftHeatmap.areaNames[v[1]] || '';
              if (v[2] === '-') {
                return `<strong>${area}</strong><br/>Turno: ${shift}<br/>Sin verificaciones registradas`;
              }
              return `<strong>${area}</strong><br/>Turno: ${shift}<br/>Cumplimiento: <strong>${v[2]}%</strong> (${v[3]} verificaciones, ${v[4]} fallas)`;
            },
          },
          grid: { top: 16, bottom: 48, left: 118, right: 20 },
          xAxis: {
            type: 'category',
            data: areaShiftHeatmap.shiftLabels,
            splitArea: { show: true },
            axisLabel: { color: '#475569', fontSize: 11, fontWeight: 600 },
          },
          yAxis: {
            type: 'category',
            data: areaShiftHeatmap.areaNames,
            splitArea: { show: true },
            axisLabel: {
              color: '#334155',
              fontSize: 11,
              width: 108,
              overflow: 'truncate',
            },
          },
          visualMap: {
            min: 0,
            max: 100,
            calculable: false,
            orient: 'horizontal',
            left: 'center',
            bottom: 2,
            itemWidth: 12,
            itemHeight: 110,
            text: ['100% En norma', '0% Falla'],
            textStyle: { color: '#64748b', fontSize: 10 },
            inRange: {
              color: ['#e11d48', '#f59e0b', '#10b981'],
            },
          },
          series: [
            {
              name: 'Cumplimiento por Área y Turno',
              type: 'heatmap',
              data: areaShiftHeatmap.points,
              label: {
                show: true,
                formatter: (p: unknown) => {
                  const val = (p as { value?: [number, number, number | '-'] }).value?.[2];
                  return val === '-' || val === undefined ? '—' : `${val}%`;
                },
                fontSize: 11,
                fontWeight: 700,
              },
              emphasis: {
                itemStyle: { shadowBlur: 8, shadowColor: 'rgba(15, 76, 129, 0.35)' },
              },
            },
          ],
        };
      }

      const labels = topAreas.map((a) => a.area);
      const isHorizontal = view === 'bar_horizontal';

      return {
        animationDuration: 450,
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
        },
        legend: {
          top: 0,
          right: 4,
          textStyle: { color: '#475569', fontSize: 11 },
          itemWidth: 10,
          itemHeight: 10,
        },
        grid: isHorizontal
          ? { top: 30, left: 124, right: 20, bottom: 24 }
          : { top: 32, left: 36, right: 16, bottom: 52 },
        xAxis: isHorizontal
          ? {
              type: 'value',
              minInterval: 1,
              axisLabel: { color: '#64748b', fontSize: 10 },
              splitLine: { lineStyle: { color: '#f1f5f9' } },
            }
          : {
              type: 'category',
              data: labels,
              axisLabel: {
                color: '#475569',
                fontSize: 10,
                rotate: labels.length > 4 ? 18 : 0,
                width: 90,
                overflow: 'truncate',
              },
            },
        yAxis: isHorizontal
          ? {
              type: 'category',
              data: labels,
              axisLabel: {
                color: '#334155',
                fontSize: 11,
                width: 114,
                overflow: 'truncate',
              },
            }
          : {
              type: 'value',
              minInterval: 1,
              axisLabel: { color: '#64748b', fontSize: 10 },
              splitLine: { lineStyle: { color: '#f1f5f9' } },
            },
        series: [
          {
            name: 'En norma',
            type: 'bar',
            stack: 'estado',
            barMaxWidth: 26,
            itemStyle: { color: '#059669', borderRadius: [0, 0, 0, 0] },
            data: topAreas.map((a) => a.inNorm),
          },
          {
            name: 'Por vencer / Pend.',
            type: 'bar',
            stack: 'estado',
            barMaxWidth: 26,
            itemStyle: { color: '#f59e0b' },
            data: topAreas.map((a) => a.warning),
          },
          {
            name: 'Falla / Vencida',
            type: 'bar',
            stack: 'estado',
            barMaxWidth: 26,
            itemStyle: { color: '#e11d48', borderRadius: isHorizontal ? [0, 4, 4, 0] : [4, 4, 0, 0] },
            data: topAreas.map((a) => a.failed),
          },
        ],
      };
    },
    [topAreas, areaShiftHeatmap]
  );

  // 2. Datos: Evolución en el Tiempo (Línea de tendencia / Área suavizada / Barras apiladas)
  const timeSeries = useMemo(() => {
    const byDay = new Map<string, { day: string; ok: number; fail: number; total: number }>();
    for (const r of audits) {
      const day = String(r.fecha || '').slice(0, 10);
      if (!day) continue;
      const prev = byDay.get(day) || { day, ok: 0, fail: 0, total: 0 };
      prev.total += 1;
      if (r.dictamen === 'CUMPLE') prev.ok += 1;
      else prev.fail += 1;
      byDay.set(day, prev);
    }
    const sorted = Array.from(byDay.values())
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(-14);

    if (sorted.length === 0 && stations.length > 0) {
      return [
        {
          day: new Date().toISOString().slice(0, 10),
          label: 'Actual',
          ok: kpis.inNorm,
          fail: Math.max(0, stations.length - kpis.inNorm),
          total: stations.length,
          pct: kpis.compliancePct,
        },
      ];
    }

    return sorted.map((d) => ({
      ...d,
      label: d.day.slice(5),
      pct: d.total > 0 ? Number(((d.ok / d.total) * 100).toFixed(1)) : 0,
    }));
  }, [audits, stations.length, kpis.inNorm, kpis.compliancePct]);

  const buildTimeOption = useCallback(
    (view: TimeChartView): EChartsCoreOption | null => {
      if (timeSeries.length === 0) return null;
      const labels = timeSeries.map((d) => d.label);

      if (view === 'stacked_bar') {
        return {
          animationDuration: 450,
          tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
          },
          legend: {
            top: 0,
            right: 4,
            textStyle: { color: '#475569', fontSize: 11 },
            itemWidth: 10,
            itemHeight: 10,
          },
          grid: { top: 32, left: 36, right: 16, bottom: 32 },
          xAxis: {
            type: 'category',
            data: labels,
            axisLabel: { color: '#475569', fontSize: 10 },
          },
          yAxis: {
            type: 'value',
            minInterval: 1,
            axisLabel: { color: '#64748b', fontSize: 10 },
            splitLine: { lineStyle: { color: '#f1f5f9' } },
          },
          series: [
            {
              name: 'Conformes',
              type: 'bar',
              stack: 'audits',
              barMaxWidth: 28,
              itemStyle: { color: '#059669' },
              data: timeSeries.map((d) => d.ok),
            },
            {
              name: 'Hallazgos / Fallas',
              type: 'bar',
              stack: 'audits',
              barMaxWidth: 28,
              itemStyle: { color: '#e11d48', borderRadius: [4, 4, 0, 0] },
              data: timeSeries.map((d) => d.fail),
            },
          ],
        };
      }

      const isArea = view === 'area';
      return {
        animationDuration: 450,
        tooltip: {
          trigger: 'axis',
          formatter: (params: unknown) => {
            const list = Array.isArray(params) ? params : [params];
            const first = list[0] as { dataIndex?: number } | undefined;
            const item = timeSeries[Number(first?.dataIndex ?? 0)];
            if (!item) return '';
            return `<strong>${item.day}</strong><br/>Cumplimiento: <strong>${item.pct}%</strong><br/>Conformes: ${item.ok} · Fallas: ${item.fail}`;
          },
        },
        grid: { top: 28, left: 42, right: 20, bottom: 30 },
        xAxis: {
          type: 'category',
          boundaryGap: !isArea,
          data: labels,
          axisLabel: { color: '#475569', fontSize: 10 },
        },
        yAxis: {
          type: 'value',
          min: 0,
          max: 100,
          axisLabel: { color: '#64748b', fontSize: 10, formatter: '{value}%' },
          splitLine: { lineStyle: { color: '#f1f5f9' } },
        },
        series: [
          {
            name: '% Cumplimiento',
            type: 'line',
            smooth: isArea,
            symbol: 'circle',
            symbolSize: 7,
            lineStyle: { color: '#0F4C81', width: 2.5 },
            itemStyle: { color: '#0F4C81', borderColor: '#ffffff', borderWidth: 2 },
            areaStyle: isArea
              ? {
                  color: {
                    type: 'linear',
                    x: 0,
                    y: 0,
                    x2: 0,
                    y2: 1,
                    colorStops: [
                      { offset: 0, color: 'rgba(15, 76, 129, 0.28)' },
                      { offset: 1, color: 'rgba(15, 76, 129, 0.02)' },
                    ],
                  },
                }
              : undefined,
            data: timeSeries.map((d) => d.pct),
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { color: '#059669', type: 'dashed', width: 1.5 },
              label: {
                formatter: `Meta ${goalPct}%`,
                color: '#059669',
                fontSize: 10,
                fontWeight: 700,
                position: 'insideEndTop',
              },
              data: [{ yAxis: goalPct }],
            },
          },
        ],
      };
    },
    [timeSeries, goalPct]
  );

  // 3. Datos: Distribución de Cumplimiento (Dona / Anillo de progreso / Tabla resumen)
  const statusDistribution = useMemo<SummaryTableRow[]>(() => {
    const total = Math.max(1, stations.length);
    return STATUS_BUCKETS.map((b) => {
      const value = stations.filter((s) => s.estado_auditoria === b.code).length;
      return {
        key: b.code,
        label: b.label,
        value,
        pct: Math.round((value / total) * 100),
        color: b.color,
        secondaryText: `${value} estación${value === 1 ? '' : 'es'}`,
      };
    }).filter((r) => r.value > 0);
  }, [stations]);

  const buildDistOption = useCallback(
    (view: DistChartView): EChartsCoreOption | null => {
      if (stations.length === 0) return null;

      if (view === 'progress_ring') {
        const ringColor =
          kpis.compliancePct >= goalPct
            ? '#059669'
            : kpis.compliancePct >= 75
              ? '#d97706'
              : '#e11d48';
        return {
          animationDuration: 550,
          tooltip: {
            formatter: () =>
              `Cumplimiento actual: <strong>${kpis.compliancePct}%</strong><br/>${kpis.inNorm} de ${kpis.totalStations} estaciones en norma (Meta ${goalPct}%)`,
          },
          series: [
            {
              type: 'gauge',
              startAngle: 90,
              endAngle: -270,
              min: 0,
              max: 100,
              radius: '88%',
              pointer: { show: false },
              progress: {
                show: true,
                overlap: false,
                roundCap: true,
                clip: false,
                itemStyle: { color: ringColor },
              },
              axisLine: {
                lineStyle: { width: 18, color: [[1, '#e2e8f0']] },
              },
              splitLine: { show: false },
              axisTick: { show: false },
              axisLabel: { show: false },
              data: [
                {
                  value: kpis.compliancePct,
                  name: `${kpis.inNorm} de ${kpis.totalStations} en norma · Meta ${goalPct}%`,
                  title: { offsetCenter: ['0%', '26%'], fontSize: 11, color: '#64748b' },
                  detail: {
                    offsetCenter: ['0%', '-8%'],
                    fontSize: 30,
                    fontWeight: 800,
                    color: '#0f172a',
                    formatter: '{value}%',
                  },
                },
              ],
            },
          ],
        };
      }

      return {
        animationDuration: 450,
        tooltip: {
          trigger: 'item',
          formatter: '{b}: <strong>{c}</strong> ({d}%)',
        },
        legend: {
          bottom: 0,
          textStyle: { color: '#475569', fontSize: 11 },
          itemWidth: 10,
          itemHeight: 10,
        },
        series: [
          {
            name: 'Estado de cumplimiento',
            type: 'pie',
            radius: ['52%', '76%'],
            center: ['50%', '44%'],
            avoidLabelOverlap: true,
            itemStyle: { borderRadius: 6, borderColor: '#ffffff', borderWidth: 2 },
            label: {
              show: true,
              formatter: '{d}%',
              fontSize: 11,
              fontWeight: 700,
              color: '#334155',
            },
            data: statusDistribution.map((s) => ({
              value: s.value,
              name: s.label,
              itemStyle: { color: s.color },
            })),
          },
        ],
      };
    },
    [stations.length, statusDistribution, kpis, goalPct]
  );

  // 4. Datos: Distribución por Causas de Hallazgos (o por Norma / Protocolo si no hay tickets)
  const causeOrProtocolData = useMemo(() => {
    if (tickets.length > 0) {
      const counts = new Map<string, number>();
      for (const tk of tickets) {
        const lbl = resolveCauseLabel(tk);
        counts.set(lbl, (counts.get(lbl) || 0) + 1);
      }
      const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
      const total = entries.reduce((acc, [, c]) => acc + c, 0) || 1;
      const rows: SummaryTableRow[] = entries.map(([label, count], idx) => ({
        key: label,
        label,
        value: count,
        pct: Math.round((count / total) * 100),
        color: CAUSE_PALETTE[idx % CAUSE_PALETTE.length],
        secondaryText: `${count} hallazgo${count === 1 ? '' : 's'}`,
      }));
      return {
        mode: 'CAUSE' as const,
        title: 'Causas Principales de Hallazgos',
        subtitle: `${tickets.length} acciones correctivas registradas en el alcance filtrado`,
        rows,
      };
    }

    // Fallback informativo real: distribución por Norma / Protocolo de las estaciones filtradas
    const counts = new Map<string, number>();
    for (const s of stations) {
      const prot = s.protocolo || 'ANSI/ESD S20.20';
      counts.set(prot, (counts.get(prot) || 0) + 1);
    }
    const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const total = entries.reduce((acc, [, c]) => acc + c, 0) || 1;
    const rows: SummaryTableRow[] = entries.map(([label, count], idx) => ({
      key: label,
      label,
      value: count,
      pct: Math.round((count / total) * 100),
      color: CAUSE_PALETTE[idx % CAUSE_PALETTE.length],
      secondaryText: `${count} estación${count === 1 ? '' : 'es'}`,
    }));
    return {
      mode: 'PROTOCOL' as const,
      title: 'Distribución por Norma / Protocolo',
      subtitle: 'Sin hallazgos abiertos · Cobertura de estaciones por protocolo activo',
      rows,
    };
  }, [tickets, stations]);

  const buildCauseOption = useCallback(
    (view: CauseChartView): EChartsCoreOption | null => {
      if (causeOrProtocolData.rows.length === 0) return null;

      if (view === 'bar_horizontal') {
        return {
          animationDuration: 450,
          tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'shadow' },
          },
          grid: { top: 14, left: 136, right: 24, bottom: 24 },
          xAxis: {
            type: 'value',
            minInterval: 1,
            axisLabel: { color: '#64748b', fontSize: 10 },
            splitLine: { lineStyle: { color: '#f1f5f9' } },
          },
          yAxis: {
            type: 'category',
            data: causeOrProtocolData.rows.map((r) => r.label),
            axisLabel: { color: '#334155', fontSize: 11, width: 126, overflow: 'truncate' },
          },
          series: [
            {
              name: causeOrProtocolData.mode === 'CAUSE' ? 'Casos' : 'Estaciones',
              type: 'bar',
              barMaxWidth: 22,
              data: causeOrProtocolData.rows.map((r) => ({
                value: r.value,
                itemStyle: { color: r.color, borderRadius: [0, 5, 5, 0] },
              })),
            },
          ],
        };
      }

      return {
        animationDuration: 450,
        tooltip: {
          trigger: 'item',
          formatter: '{b}: <strong>{c}</strong> ({d}%)',
        },
        legend: {
          bottom: 0,
          textStyle: { color: '#475569', fontSize: 11 },
          itemWidth: 10,
          itemHeight: 10,
        },
        series: [
          {
            name: causeOrProtocolData.title,
            type: 'pie',
            radius: ['50%', '75%'],
            center: ['50%', '43%'],
            itemStyle: { borderRadius: 6, borderColor: '#ffffff', borderWidth: 2 },
            label: { show: true, formatter: '{d}%', fontSize: 11, fontWeight: 700, color: '#334155' },
            data: causeOrProtocolData.rows.map((r) => ({
              value: r.value,
              name: r.label,
              itemStyle: { color: r.color },
            })),
          },
        ],
      };
    },
    [causeOrProtocolData]
  );

  return (
    <div className="space-y-4">
      {/* 4 Tarjetas KPI Ejecutivas Reactivas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() =>
            toggleCross({ dimension: 'STATUS', value: 'CUMPLE', label: 'Estado: En norma' })
          }
          className={`text-left rounded-xl border p-3.5 bg-white transition cursor-pointer border-t-[3px] border-t-emerald-500 ${
            activeCrossFilter?.dimension === 'STATUS' && activeCrossFilter.value === 'CUMPLE'
              ? 'ring-2 ring-emerald-500/40 border-emerald-400'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500">Cumplimiento Global</span>
            <BrandIcon name="checkCircle" size={15} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {kpis.compliancePct}%
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {kpis.inNorm} de {kpis.totalStations} en norma · Meta {goalPct}%
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            toggleCross({ dimension: 'STATUS', value: 'FALLA', label: 'Estado: Falla crítica' })
          }
          className={`text-left rounded-xl border p-3.5 bg-white transition cursor-pointer border-t-[3px] border-t-rose-500 ${
            activeCrossFilter?.dimension === 'STATUS' && activeCrossFilter.value === 'FALLA'
              ? 'ring-2 ring-rose-500/40 border-rose-400'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500">Acciones Correctivas Abiertas</span>
            <BrandIcon name="wrench" size={15} className="text-rose-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {kpis.openCapas}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {kpis.alertStations} estación{kpis.alertStations === 1 ? '' : 'es'} en falla o vencida
          </div>
        </button>

        <Card className="p-3.5 border-t-[3px] border-t-sky-600">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500">Verificaciones en Alcance</span>
            <BrandIcon name="clipboardCheck" size={15} className="text-sky-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {audits.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {kpis.avgCycleMin > 0
              ? `Tiempo promedio: ${kpis.avgCycleMin} min`
              : 'Sin verificaciones en período'}
          </div>
        </Card>

        <button
          type="button"
          onClick={() =>
            toggleCross({ dimension: 'STATUS', value: 'POR_VENCER', label: 'Estado: Por vencer' })
          }
          className={`text-left rounded-xl border p-3.5 bg-white transition cursor-pointer border-t-[3px] border-t-amber-500 ${
            activeCrossFilter?.dimension === 'STATUS' && activeCrossFilter.value === 'POR_VENCER'
              ? 'ring-2 ring-amber-500/40 border-amber-400'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500">Estaciones en Atención</span>
            <BrandIcon name="alert" size={15} className="text-amber-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {kpis.riskCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Requieren seguimiento preventivo o correctivo
          </div>
        </button>
      </div>

      {/* Resumen automático de conclusiones */}
      {showInsightsBanner && insights.length > 0 && (
        <div className="rounded-xl border border-sky-200/80 bg-gradient-to-r from-sky-50/70 via-white to-white px-4 py-2.5 flex flex-wrap items-start gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-extrabold text-[#0F4C81] shrink-0">
            <BrandIcon name="sparkles" size={13} />
            <span>Lectura ejecutiva:</span>
          </span>
          <div className="text-slate-700 leading-relaxed flex-1 min-w-[220px]">
            {insights.join(' ')}
          </div>
        </div>
      )}

      {/* Grid 2×2 de Gráficas Canvas HD con Selector Dinámico de Visualización */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* 1. Comparativa por Cuadrante / Área */}
        <HighResEChartCard<AreaChartView>
          chartId="area_comparison"
          title="Comparativa por Área / Cuadrante"
          subtitle="Estado de cumplimiento agrupado por zona operativa"
          viewOptions={AREA_VIEW_OPTIONS}
          defaultView="bar_vertical"
          activeView={areaView}
          onViewChange={setAreaView}
          buildOption={buildAreaOption}
          isEmpty={topAreas.length === 0}
          captureRegistry={captureRegistry}
          summaryHighlight={
            topAreas[0]
              ? `Foco principal: ${topAreas[0].area} (${topAreas[0].compliancePct}% en norma)`
              : undefined
          }
          crossFilterHint="Clic en una barra o celda para filtrar por área"
          onChartClick={(p) => {
            if (areaView === 'heatmap') {
              const val = p.value as [number, number, number | '-'] | undefined;
              const areaName = val ? areaShiftHeatmap.areaNames[val[1]] : '';
              if (areaName) {
                toggleCross({ dimension: 'AREA', value: areaName, label: `Área: ${areaName}` });
              }
              return;
            }
            if (p.name) {
              toggleCross({ dimension: 'AREA', value: p.name, label: `Área: ${p.name}` });
            }
          }}
        />

        {/* 2. Evolución en el Tiempo */}
        <HighResEChartCard<TimeChartView>
          chartId="time_evolution"
          title="Evolución del Cumplimiento en el Tiempo"
          subtitle={`Tendencia histórica frente a meta operativa (${goalPct}%)`}
          viewOptions={TIME_VIEW_OPTIONS}
          defaultView="area"
          activeView={timeView}
          onViewChange={setTimeView}
          buildOption={buildTimeOption}
          isEmpty={timeSeries.length === 0}
          captureRegistry={captureRegistry}
          summaryHighlight={`Promedio en período: ${kpis.compliancePct}% (${audits.length} verificaciones)`}
          crossFilterHint="Clic en un punto o barra para filtrar por fecha"
          onChartClick={(p) => {
            const point = timeSeries[p.dataIndex];
            if (point && point.day) {
              toggleCross({
                dimension: 'DATE',
                value: point.day,
                label: `Fecha: ${point.day}`,
              });
            }
          }}
        />

        {/* 3. Distribución y Cumplimiento */}
        <HighResEChartCard<DistChartView>
          chartId="compliance_distribution"
          title="Distribución de Cumplimiento"
          subtitle="Proporción de estaciones por estado operativo actual"
          viewOptions={DIST_VIEW_OPTIONS}
          defaultView="donut"
          activeView={distView}
          onViewChange={setDistView}
          buildOption={buildDistOption}
          summaryTableRows={statusDistribution}
          isEmpty={stations.length === 0}
          captureRegistry={captureRegistry}
          summaryHighlight={`${kpis.compliancePct}% en norma (${kpis.inNorm} de ${kpis.totalStations} estaciones)`}
          crossFilterHint="Clic en un segmento o fila para filtrar por estado"
          onChartClick={(p) => {
            const found = STATUS_BUCKETS.find((b) => b.label === p.name);
            if (found) {
              toggleCross({
                dimension: 'STATUS',
                value: found.code,
                label: `Estado: ${found.label}`,
              });
            }
          }}
          onSummaryRowClick={(row) => {
            toggleCross({
              dimension: 'STATUS',
              value: row.key,
              label: `Estado: ${row.label}`,
            });
          }}
        />

        {/* 4. Causas de Hallazgos o Distribución por Norma */}
        <HighResEChartCard<CauseChartView>
          chartId="causes_or_protocols"
          title={causeOrProtocolData.title}
          subtitle={causeOrProtocolData.subtitle}
          viewOptions={CAUSE_VIEW_OPTIONS}
          defaultView="donut"
          activeView={causeView}
          onViewChange={setCauseView}
          buildOption={buildCauseOption}
          summaryTableRows={causeOrProtocolData.rows}
          isEmpty={causeOrProtocolData.rows.length === 0}
          captureRegistry={captureRegistry}
          summaryHighlight={
            causeOrProtocolData.rows[0]
              ? `Principal: ${causeOrProtocolData.rows[0].label} (${causeOrProtocolData.rows[0].pct}%)`
              : undefined
          }
          crossFilterHint={
            causeOrProtocolData.mode === 'CAUSE'
              ? 'Clic en una causa para filtrar las estaciones afectadas'
              : 'Clic en una norma para filtrar por protocolo'
          }
          onChartClick={(p) => {
            if (!p.name) return;
            toggleCross(
              causeOrProtocolData.mode === 'CAUSE'
                ? { dimension: 'CAUSE', value: p.name, label: `Causa: ${p.name}` }
                : { dimension: 'PROTOCOL', value: p.name, label: `Norma: ${p.name}` }
            );
          }}
          onSummaryRowClick={(row) => {
            toggleCross(
              causeOrProtocolData.mode === 'CAUSE'
                ? { dimension: 'CAUSE', value: row.key, label: `Causa: ${row.label}` }
                : { dimension: 'PROTOCOL', value: row.key, label: `Norma: ${row.label}` }
            );
          }}
        />
      </div>
    </div>
  );
};
