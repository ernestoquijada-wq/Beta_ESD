import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import {
  BarChart,
  GaugeChart,
  HeatmapChart,
  LineChart,
  PieChart,
} from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';
import { BrandIcon, Card } from '../ui/EnterpriseDesignSystem';

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  HeatmapChart,
  GaugeChart,
  TitleComponent,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  VisualMapComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

export interface ChartViewOption<T extends string = string> {
  key: T;
  label: string;
}

export interface SummaryTableRow {
  key: string;
  label: string;
  value: number;
  pct: number;
  color: string;
  secondaryText?: string;
}

export interface CapturedChartAsset {
  id: string;
  title: string;
  subtitle?: string;
  viewLabel: string;
  dataUrl: string;
  summaryHighlight?: string;
}

export type ChartCaptureRegistry = Map<string, () => CapturedChartAsset | null>;

export interface HighResEChartCardProps<T extends string = string> {
  chartId: string;
  title: string;
  subtitle?: string;
  viewOptions: ReadonlyArray<ChartViewOption<T>>;
  defaultView: T;
  activeView?: T;
  onViewChange?: (view: T) => void;
  buildOption: (view: T) => EChartsCoreOption | null;
  summaryTableRows?: SummaryTableRow[];
  summaryHighlight?: string;
  isEmpty?: boolean;
  emptyMessage?: string;
  heightClassName?: string;
  fillContainer?: boolean;
  cardClassName?: string;
  crossFilterHint?: string;
  onChartClick?: (params: { name: string; seriesName?: string; dataIndex: number; value?: unknown }) => void;
  onSummaryRowClick?: (row: SummaryTableRow) => void;
  captureRegistry?: ChartCaptureRegistry;
  extraHeaderControl?: React.ReactNode;
}

function renderSummaryTableToHdCanvas(
  title: string,
  subtitle: string | undefined,
  rows: SummaryTableRow[]
): string {
  const scale = 3;
  const width = 920;
  const rowH = 44;
  const headerH = 74;
  const height = Math.max(260, headerH + rows.length * rowH + 30);
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(title, 24, 34);

  if (subtitle) {
    ctx.fillStyle = '#64748b';
    ctx.font = '12px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(subtitle, 24, 54);
  }

  let y = headerH;
  rows.forEach((row) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(24, y, width - 48, rowH - 8);

    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 13px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(row.label.slice(0, 38), 36, y + 22);

    const barX = 350;
    const barW = 390;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(barX, y + 12, barW, 12);

    ctx.fillStyle = row.color || '#0F4C81';
    ctx.fillRect(barX, y + 12, Math.max(6, (Math.min(100, row.pct) / 100) * barW), 12);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${row.value} (${row.pct}%)`, width - 36, y + 22);
    ctx.textAlign = 'left';

    y += rowH;
  });

  return canvas.toDataURL('image/png');
}

function downloadPngDataUrl(dataUrl: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Tarjeta analítica sobre Canvas de Alta Resolución (Apache ECharts, devicePixelRatio: 3)
 * con selector dinámico de tipo de gráfica, cross-filtering por clic, descarga PNG HD
 * y registro automático para captura en presentaciones PowerPoint (.pptx).
 */
export function HighResEChartCard<T extends string = string>({
  chartId,
  title,
  subtitle,
  viewOptions,
  defaultView,
  activeView: controlledView,
  onViewChange,
  buildOption,
  summaryTableRows = [],
  summaryHighlight,
  isEmpty = false,
  emptyMessage = 'Sin datos para los filtros seleccionados.',
  heightClassName = 'h-64',
  fillContainer = false,
  cardClassName = '',
  crossFilterHint = 'Clic en la gráfica para filtrar',
  onChartClick,
  onSummaryRowClick,
  captureRegistry,
  extraHeaderControl,
}: HighResEChartCardProps<T>): React.ReactElement {
  const [internalView, setInternalView] = useState<T>(defaultView);
  const currentView = controlledView ?? internalView;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartInstanceRef = useRef<echarts.ECharts | null>(null);
  const onClickRef = useRef(onChartClick);
  onClickRef.current = onChartClick;

  const isTableView = currentView === 'summary_table';

  const option = useMemo(() => {
    if (isEmpty || isTableView) return null;
    return buildOption(currentView);
  }, [buildOption, currentView, isEmpty, isTableView]);

  const currentViewLabel = useMemo(
    () => viewOptions.find((v) => v.key === currentView)?.label || String(currentView),
    [viewOptions, currentView]
  );

  const handleSelectView = (next: T) => {
    setInternalView(next);
    onViewChange?.(next);
  };

  useEffect(() => {
    if (isEmpty || isTableView || !option) {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.dispose();
        chartInstanceRef.current = null;
      }
      return;
    }

    const el = containerRef.current;
    if (!el) return;

    let chart = chartInstanceRef.current;
    if (!chart) {
      chart = echarts.init(el, undefined, {
        renderer: 'canvas',
        devicePixelRatio: 3,
      });
      chartInstanceRef.current = chart;
      chart.on('click', (params: unknown) => {
        const p = params as {
          name?: string;
          seriesName?: string;
          dataIndex?: number;
          value?: unknown;
        };
        if (onClickRef.current) {
          onClickRef.current({
            name: String(p.name ?? ''),
            seriesName: p.seriesName,
            dataIndex: Number(p.dataIndex ?? 0),
            value: p.value,
          });
        }
      });
    }

    chart.setOption(option, { notMerge: true });

    const observer = new ResizeObserver(() => {
      chartInstanceRef.current?.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [option, isEmpty, isTableView]);

  useEffect(() => {
    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.dispose();
        chartInstanceRef.current = null;
      }
    };
  }, []);

  const captureCurrentImage = (): CapturedChartAsset | null => {
    if (isEmpty) return null;
    if (isTableView) {
      const dataUrl = renderSummaryTableToHdCanvas(title, subtitle, summaryTableRows);
      if (!dataUrl) return null;
      return {
        id: chartId,
        title,
        subtitle,
        viewLabel: currentViewLabel,
        dataUrl,
        summaryHighlight,
      };
    }
    const inst = chartInstanceRef.current;
    if (!inst) return null;
    const dataUrl = inst.getDataURL({
      type: 'png',
      pixelRatio: 3,
      backgroundColor: '#ffffff',
    });
    if (!dataUrl) return null;
    return {
      id: chartId,
      title,
      subtitle,
      viewLabel: currentViewLabel,
      dataUrl,
      summaryHighlight,
    };
  };

  useEffect(() => {
    if (!captureRegistry) return;
    captureRegistry.set(chartId, captureCurrentImage);
    return () => {
      captureRegistry.delete(chartId);
    };
  });

  const handleDownloadHdPng = () => {
    const captured = captureCurrentImage();
    if (!captured) return;
    const safeName = title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    downloadPngDataUrl(captured.dataUrl, `${safeName || chartId}_HD.png`);
  };

  return (
    <Card className={`p-4 flex flex-col gap-3 border-slate-200/90 bg-white ${fillContainer ? 'h-full' : ''} ${cardClassName}`}>
      {/* Cabecera de tarjeta analítica + selector de tipo de gráfica + botón HD PNG */}
      <div className="flex flex-wrap items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h4 className="text-xs font-extrabold text-slate-900 tracking-tight truncate">{title}</h4>
          {subtitle && <p className="text-[11px] text-slate-500 mt-0.5 truncate">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {extraHeaderControl}
          {viewOptions.length > 1 && (
            <div
              className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-[10px] font-bold"
              role="group"
              aria-label={`Tipo de gráfica para ${title}`}
            >
              {viewOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectView(opt.key)}
                  className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                    currentView === opt.key
                      ? 'bg-[#0F4C81] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {!isEmpty && (
            <button
              type="button"
              onClick={handleDownloadHdPng}
              title="Descargar gráfica en imagen PNG de alta resolución"
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[#0F4C81] cursor-pointer transition-colors"
              aria-label={`Descargar imagen HD de ${title}`}
            >
              <BrandIcon name="download" size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Área de visualización */}
      {isEmpty ? (
        <div className={`${fillContainer ? 'flex-1 min-h-[140px]' : heightClassName} flex items-center justify-center text-xs text-slate-400 bg-slate-50/70 rounded-xl border border-dashed border-slate-200`}>
          {emptyMessage}
        </div>
      ) : isTableView ? (
        <div className={`space-y-2.5 py-1 ${fillContainer ? 'flex-1 overflow-y-auto pr-1' : ''}`}>
          {summaryTableRows.map((row) => (
            <button
              key={row.key}
              type="button"
              onClick={() => onSummaryRowClick?.(row)}
              className="w-full text-left group rounded-lg px-2.5 py-2 hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 group-hover:text-[#0F4C81] truncate">
                  {row.label}
                </span>
                <span className="font-mono text-[11px] font-bold text-slate-700 shrink-0 tabular-nums">
                  {row.value} · {row.pct}%
                  {row.secondaryText ? (
                    <span className="text-slate-400 font-sans font-normal ml-1.5">
                      ({row.secondaryText})
                    </span>
                  ) : null}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden mt-1.5">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(4, Math.min(100, row.pct))}%`,
                    backgroundColor: row.color,
                  }}
                />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div ref={containerRef} className={`w-full ${fillContainer ? 'flex-1 min-h-[150px]' : heightClassName}`} />
      )}

      {/* Pie discreto con pista de filtro cruzado */}
      {!isEmpty && (onChartClick || onSummaryRowClick) && (
        <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-100 shrink-0">
          <span>{crossFilterHint}</span>
          <span>Alta resolución</span>
        </div>
      )}
    </Card>
  );
}
