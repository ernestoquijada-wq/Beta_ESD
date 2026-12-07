import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { GridComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import {
  ResponsiveGridLayout,
  useContainerWidth,
  verticalCompactor,
  type Layout,
} from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import type {
  BiWidgetConfigDto,
  DashboardAuditRecordDto,
  PlantShiftDto,
  PredictiveAssetRisk,
} from '../../core/types/domain';
import { BrandIcon } from '../ui/EnterpriseDesignSystem';
import type {
  CrossFilterSelection,
  FilteredExecutiveDataset,
} from './analyticsFilterModel';
import {
  applyGridLayoutToWidgets,
  buildWidgetEChartOption,
  buildWidgetSummaryRows,
  computeKpiCardViewModel,
  getLiveSwitchOptionsForWidget,
  isKpiWidgetType,
  normalizeBoardLayout,
  resolveDefaultLiveView,
  resolveWidgetCrossFilter,
  type LiveChartViewMode,
} from './biDashboardEngine';
import {
  HighResEChartCard,
  type ChartCaptureRegistry,
} from './HighResEChartCard';

echarts.use([LineChart, GridComponent, CanvasRenderer]);

/**
 * Mini Sparkline renderizado en Canvas con Apache ECharts (estética Stripe).
 */
const EChartSparkline: React.FC<{ option: echarts.EChartsCoreOption }> = ({ option }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const instRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (!instRef.current) {
      instRef.current = echarts.init(el, undefined, {
        renderer: 'canvas',
        devicePixelRatio: 2,
      });
    }
    instRef.current.setOption(option, { notMerge: true });
    const ro = new ResizeObserver(() => instRef.current?.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, [option]);

  useEffect(() => {
    return () => {
      instRef.current?.dispose();
      instRef.current = null;
    };
  }, []);

  return <div ref={hostRef} className="w-24 h-10 shrink-0" />;
};

/**
 * Tarjeta de Indicador estilo Stripe con mini-sparkline Apache ECharts y filtro cruzado por clic.
 */
const StripeKpiWidgetCard: React.FC<{
  widget: BiWidgetConfigDto;
  dataset: FilteredExecutiveDataset;
  predictiveRisks: PredictiveAssetRisk[];
  activeCrossFilter: CrossFilterSelection | null;
  onToggleCrossFilter?: (next: CrossFilterSelection | null) => void;
  studioControls?: React.ReactNode;
  selected?: boolean;
}> = ({
  widget,
  dataset,
  predictiveRisks,
  activeCrossFilter,
  onToggleCrossFilter,
  studioControls,
  selected = false,
}) => {
  const vm = useMemo(
    () => computeKpiCardViewModel(widget, dataset, predictiveRisks),
    [widget, dataset, predictiveRisks]
  );

  const isCrossActive = Boolean(
    vm.crossFilterTarget &&
      activeCrossFilter &&
      activeCrossFilter.dimension === vm.crossFilterTarget.dimension &&
      activeCrossFilter.value === vm.crossFilterTarget.value
  );

  const handleClick = () => {
    if (!onToggleCrossFilter || !vm.crossFilterTarget) return;
    onToggleCrossFilter(isCrossActive ? null : vm.crossFilterTarget);
  };

  return (
    <div
      className={`h-full rounded-xl border bg-white p-4 flex flex-col justify-between transition-all ${
        selected
          ? 'border-[#0F4C81] ring-2 ring-[#0F4C81]/20 shadow-sm'
          : isCrossActive
            ? 'border-indigo-400 ring-2 ring-indigo-500/20 shadow-sm'
            : 'border-slate-200/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: vm.accentColor }}
          />
          <span className="text-xs font-bold text-slate-600 truncate">{widget.title}</span>
        </div>
        {studioControls}
      </div>

      <button
        type="button"
        disabled={!onToggleCrossFilter || !vm.crossFilterTarget}
        onClick={handleClick}
        className={`w-full text-left flex items-end justify-between gap-3 mt-1 ${
          onToggleCrossFilter && vm.crossFilterTarget ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <div className="min-w-0">
          <div className="text-[28px] leading-none font-extrabold text-slate-900 tabular-nums tracking-tight">
            {vm.valueText}
          </div>
          <div className="text-[11px] text-slate-500 mt-1.5 truncate">{vm.subtitleText}</div>
        </div>
        <EChartSparkline option={vm.sparklineOption} />
      </button>

      <div className="flex items-center justify-between gap-2 pt-2 mt-1 border-t border-slate-100 text-[11px]">
        <span
          className={`font-semibold ${
            vm.deltaPositive ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          {vm.deltaText}
        </span>
        {onToggleCrossFilter && vm.crossFilterTarget && (
          <span className="text-[10px] font-semibold text-slate-400">
            {isCrossActive ? 'Quitar filtro' : 'Clic para filtrar'}
          </span>
        )}
      </div>
    </div>
  );
};

export interface ConfigurableBoardGridProps {
  mode: 'studio' | 'viewer';
  widgets: BiWidgetConfigDto[];
  dataset: FilteredExecutiveDataset;
  plantShifts: PlantShiftDto[];
  rawAudits?: DashboardAuditRecordDto[];
  predictiveRisks?: PredictiveAssetRisk[];
  activeCrossFilter?: CrossFilterSelection | null;
  onToggleCrossFilter?: (next: CrossFilterSelection | null) => void;
  captureRegistry?: ChartCaptureRegistry;
  selectedWidgetId?: string | null;
  onSelectWidget?: (widgetId: string) => void;
  onDuplicateWidget?: (widgetId: string) => void;
  onRemoveWidget?: (widgetId: string) => void;
  onWidgetsLayoutChange?: (updatedWidgets: BiWidgetConfigDto[]) => void;
}

/**
 * Cuadrícula interactiva sobre react-grid-layout + Apache ECharts.
 * - mode="studio": Arrastrar, redimensionar y configurar cada widget (Reportes e Inteligencia).
 * - mode="viewer": Consumo ejecutivo limpio estilo Stripe con cambio rápido de visualización
 *   en vivo y filtro cruzado al clic (Centro de Control -> Reportes y Análisis).
 */
export const ConfigurableBoardGrid: React.FC<ConfigurableBoardGridProps> = ({
  mode,
  widgets,
  dataset,
  plantShifts,
  rawAudits = [],
  predictiveRisks = [],
  activeCrossFilter = null,
  onToggleCrossFilter,
  captureRegistry,
  selectedWidgetId = null,
  onSelectWidget,
  onDuplicateWidget,
  onRemoveWidget,
  onWidgetsLayoutChange,
}) => {
  const isStudio = mode === 'studio';
  const { width, containerRef, mounted } = useContainerWidth({ initialWidth: 1120 });
  const [liveViewOverrides, setLiveViewOverrides] = useState<Record<string, LiveChartViewMode>>({});

  const normalizedLgLayout = useMemo(() => normalizeBoardLayout(widgets), [widgets]);

  const responsiveLayouts = useMemo(() => {
    const mdLayout = normalizedLgLayout.map((item) => ({
      ...item,
      w: Math.min(10, Math.max(4, Math.round((item.w / 12) * 10))),
      x: Math.min(6, Math.round((item.x / 12) * 10)),
    }));
    const smLayout = normalizedLgLayout.map((item, idx) => ({
      ...item,
      x: 0,
      y: idx * item.h,
      w: 6,
    }));
    return {
      lg: normalizedLgLayout,
      md: mdLayout,
      sm: smLayout,
      xs: smLayout.map((it) => ({ ...it, w: 4 })),
    };
  }, [normalizedLgLayout]);

  const handleLayoutChange = (currentLayout: Layout) => {
    if (!isStudio || !onWidgetsLayoutChange) return;
    // Evitar sobrescribir coordenadas de escritorio si estamos en móvil
    if (width < 996) return;
    const nextWidgets = applyGridLayoutToWidgets(widgets, currentLayout);
    const changed = nextWidgets.some((w, idx) => {
      const prev = widgets[idx]?.layout;
      const cur = w.layout;
      return (
        !prev ||
        !cur ||
        prev.x !== cur.x ||
        prev.y !== cur.y ||
        prev.w !== cur.w ||
        prev.h !== cur.h
      );
    });
    if (changed) {
      onWidgetsLayoutChange(nextWidgets);
    }
  };

  if (widgets.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
        <div className="text-sm font-bold text-slate-800">
          {isStudio
            ? 'Este tablero aún no tiene tarjetas ni gráficas'
            : 'No hay visualizaciones configuradas en este tablero'}
        </div>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          {isStudio
            ? 'Agrega indicadores, gráficas de barras, líneas de tendencia, donas o mapas de calor, o carga una plantilla normativa lista para usar.'
            : 'Publica un tablero desde Reportes e Inteligencia para visualizarlo aquí.'}
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef as React.RefObject<HTMLDivElement>}
      className={`w-full ${isStudio ? 'bi-studio-grid' : 'bi-viewer-grid'}`}
    >
      {mounted && (
        <ResponsiveGridLayout
          width={width}
          layouts={responsiveLayouts}
          breakpoints={{ lg: 1024, md: 768, sm: 480, xs: 0 }}
          cols={{ lg: 12, md: 10, sm: 6, xs: 4 }}
          rowHeight={46}
          margin={[14, 14]}
          containerPadding={[0, 0]}
          compactor={verticalCompactor}
          dragConfig={{
            enabled: isStudio,
            handle: '.bi-drag-handle',
          }}
          resizeConfig={{
            enabled: isStudio,
            handles: ['se', 'e', 's'],
          }}
          onLayoutChange={(layout) => handleLayoutChange(layout)}
        >
          {widgets.map((widget) => {
            const selected = isStudio && selectedWidgetId === widget.widget_id;
            const studioControls = isStudio ? (
              <div className="inline-flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title="Arrastrar para reubicar"
                  className="bi-drag-handle px-1.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-500 cursor-grab active:cursor-grabbing"
                >
                  <BrandIcon name="layers" size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectWidget?.(widget.widget_id)}
                  title="Configurar indicador o gráfica"
                  className={`px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Editar
                </button>
                {onDuplicateWidget && (
                  <button
                    type="button"
                    onClick={() => onDuplicateWidget(widget.widget_id)}
                    title="Duplicar widget"
                    className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <BrandIcon name="plus" size={11} />
                  </button>
                )}
                {onRemoveWidget && (
                  <button
                    type="button"
                    onClick={() => onRemoveWidget(widget.widget_id)}
                    title="Quitar del tablero"
                    className="p-1 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 cursor-pointer"
                  >
                    <BrandIcon name="x" size={11} />
                  </button>
                )}
              </div>
            ) : undefined;

            if (isKpiWidgetType(widget.widget_type)) {
              return (
                <div key={widget.widget_id}>
                  <StripeKpiWidgetCard
                    widget={widget}
                    dataset={dataset}
                    predictiveRisks={predictiveRisks}
                    activeCrossFilter={activeCrossFilter}
                    onToggleCrossFilter={isStudio ? undefined : onToggleCrossFilter}
                    studioControls={studioControls}
                    selected={selected}
                  />
                </div>
              );
            }

            const defaultView = resolveDefaultLiveView(widget.widget_type);
            const activeView = liveViewOverrides[widget.widget_id] || defaultView;
            const switchOptions =
              widget.allow_live_chart_switch === false
                ? [{ key: defaultView, label: 'Vista' }]
                : getLiveSwitchOptionsForWidget(widget);
            const summaryRows = buildWidgetSummaryRows(widget, dataset);
            const isEmpty =
              activeView === 'heatmap'
                ? dataset.areaSummary.length === 0
                : activeView === 'scientific'
                  ? dataset.stations.length === 0 && dataset.audits.length === 0
                  : summaryRows.length === 0;

            return (
              <div key={widget.widget_id}>
                <HighResEChartCard<LiveChartViewMode>
                  chartId={widget.widget_id}
                  title={widget.title}
                  subtitle={widget.subtitle}
                  viewOptions={switchOptions}
                  defaultView={defaultView}
                  activeView={activeView}
                  onViewChange={(next) =>
                    setLiveViewOverrides((prev) => ({ ...prev, [widget.widget_id]: next }))
                  }
                  buildOption={(view) =>
                    buildWidgetEChartOption(widget, view, dataset, plantShifts, rawAudits)
                  }
                  summaryTableRows={summaryRows}
                  summaryHighlight={
                    summaryRows[0]
                      ? `Principal: ${summaryRows[0].label} (${summaryRows[0].value} · ${summaryRows[0].pct}%)`
                      : undefined
                  }
                  isEmpty={isEmpty}
                  emptyMessage="No hay registros en el alcance de los filtros activos."
                  fillContainer
                  cardClassName={
                    selected
                      ? 'border-[#0F4C81] ring-2 ring-[#0F4C81]/20 shadow-sm'
                      : 'shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                  }
                  crossFilterHint={
                    isStudio
                      ? 'Arrastra desde el ícono superior o redimensiona la esquina'
                      : 'Haz clic en una barra, segmento o celda para filtrar'
                  }
                  extraHeaderControl={studioControls}
                  captureRegistry={captureRegistry}
                  onChartClick={
                    isStudio || !onToggleCrossFilter
                      ? undefined
                      : (params) => {
                          const next = resolveWidgetCrossFilter(
                            widget,
                            activeView,
                            params,
                            dataset,
                            plantShifts
                          );
                          if (!next) return;
                          if (
                            activeCrossFilter &&
                            activeCrossFilter.dimension === next.dimension &&
                            activeCrossFilter.value === next.value
                          ) {
                            onToggleCrossFilter(null);
                          } else {
                            onToggleCrossFilter(next);
                          }
                        }
                  }
                  onSummaryRowClick={
                    isStudio || !onToggleCrossFilter
                      ? undefined
                      : (row) => {
                          const next = resolveWidgetCrossFilter(
                            widget,
                            activeView,
                            { name: row.label, dataIndex: summaryRows.findIndex((r) => r.key === row.key) },
                            dataset,
                            plantShifts
                          );
                          if (!next) return;
                          if (
                            activeCrossFilter &&
                            activeCrossFilter.dimension === next.dimension &&
                            activeCrossFilter.value === next.value
                          ) {
                            onToggleCrossFilter(null);
                          } else {
                            onToggleCrossFilter(next);
                          }
                        }
                  }
                />
              </div>
            );
          })}
        </ResponsiveGridLayout>
      )}
    </div>
  );
};
