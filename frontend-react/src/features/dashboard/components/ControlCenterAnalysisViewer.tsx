import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  BiCustomDashboardDto,
  DashboardAuditRecordDto,
  PlantShiftDto,
  PredictiveAssetRisk,
} from '../../../core/types/domain';
import {
  buildAutomaticInsights,
  type CrossFilterSelection,
  type FilteredExecutiveDataset,
} from '../../../shared/analytics/analyticsFilterModel';
import {
  filterPublishedDashboardsForRole,
  NORMATIVE_BOARD_TEMPLATES,
} from '../../../shared/analytics/biDashboardEngine';
import { ConfigurableBoardGrid } from '../../../shared/analytics/ConfigurableBoardGrid';
import type { ChartCaptureRegistry } from '../../../shared/analytics/HighResEChartCard';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import { PUBLISHED_BOARDS_UPDATED_EVENT } from '../../datahub/components/BiBoardStudioPanel';
import { PlanComplianceAnalyticsBlock } from './PlanComplianceAnalyticsBlock';
import type { PlanComplianceSummary } from '../../../../../src/domain/services/AuditPlanScheduleEngine';

export interface ControlCenterAnalysisViewerProps {
  dataset: FilteredExecutiveDataset;
  plantShifts: PlantShiftDto[];
  rawAudits?: DashboardAuditRecordDto[];
  predictiveRisks?: PredictiveAssetRisk[];
  activeCrossFilter: CrossFilterSelection | null;
  onToggleCrossFilter: (next: CrossFilterSelection | null) => void;
  captureRegistry: ChartCaptureRegistry;
  onNavigateBoardStudio?: () => void;
  onActiveBoardMetaChange?: (meta: { title: string; chartsCount: number }) => void;
  onPlanSummaryReady?: (summary: PlanComplianceSummary) => void;
}

/**
 * Visor Ejecutivo de Interpretación para "Centro de Control -> Reportes y Análisis".
 * Estética minimalista de alta precisión (estilo Stripe), 100% libre de ruido de configuración:
 * consume los tableros publicados desde "Reportes e Inteligencia", soporta cambio rápido de
 * visualización en vivo, filtro cruzado y captura HD para Excel/Sheets y PowerPoint/Slides.
 */
export const ControlCenterAnalysisViewer: React.FC<ControlCenterAnalysisViewerProps> = ({
  dataset,
  plantShifts,
  rawAudits = [],
  predictiveRisks = [],
  activeCrossFilter,
  onToggleCrossFilter,
  captureRegistry,
  onNavigateBoardStudio,
  onActiveBoardMetaChange,
  onPlanSummaryReady,
}) => {
  const { repositories, session } = useEnterpriseContext();
  const [publishedBoards, setPublishedBoards] = useState<BiCustomDashboardDto[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [showLocationTable, setShowLocationTable] = useState(false);

  const loadPublishedBoards = useCallback(async () => {
    setLoading(true);
    try {
      const ws = await repositories.datahub.getBiCanvasWorkspace?.('TENANT');
      const allBoards = ws?.success ? ws.dashboards || [] : [];
      const authorized = filterPublishedDashboardsForRole(allBoards, session?.rol);

      if (authorized.length > 0) {
        setPublishedBoards(authorized);
        setActiveBoardId((prev) =>
          prev && authorized.some((b) => b.dashboard_id === prev)
            ? prev
            : authorized[0].dashboard_id
        );
      } else {
        // Fallback inmediato a la plantilla ejecutiva oficial si el tenant aún no guarda tableros
        const tpl = NORMATIVE_BOARD_TEMPLATES[0];
        const fallbackBoard: BiCustomDashboardDto = {
          dashboard_id: 'default-executive-board',
          plane_scope: 'TENANT',
          owner_email: 'sistema',
          nombre: tpl.nombre,
          descripcion: tpl.descripcion,
          is_shared_org: true,
          published_to_control_center: true,
          target_roles: ['ALL'],
          template_category: 'EJECUTIVO',
          standard_pack_code: 'ALL',
          widgets: tpl.widgets.map((w) => ({ ...w })),
          updated_at: new Date().toISOString(),
        };
        setPublishedBoards([fallbackBoard]);
        setActiveBoardId(fallbackBoard.dashboard_id);
      }
    } finally {
      setLoading(false);
    }
  }, [repositories, session?.rol]);

  useEffect(() => {
    void loadPublishedBoards();
  }, [loadPublishedBoards]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = () => {
      void loadPublishedBoards();
    };
    window.addEventListener(PUBLISHED_BOARDS_UPDATED_EVENT, handler);
    return () => window.removeEventListener(PUBLISHED_BOARDS_UPDATED_EVENT, handler);
  }, [loadPublishedBoards]);

  const activeBoard = useMemo(
    () =>
      publishedBoards.find((b) => b.dashboard_id === activeBoardId) ||
      publishedBoards[0] ||
      null,
    [publishedBoards, activeBoardId]
  );

  useEffect(() => {
    if (!activeBoard || !onActiveBoardMetaChange) return;
    const chartsCount = activeBoard.widgets.filter(
      (w) => w.widget_type !== 'KPI_SPARKLINE' && w.widget_type !== 'KPI_SUMMARY'
    ).length;
    onActiveBoardMetaChange({
      title: activeBoard.nombre,
      chartsCount,
    });
  }, [activeBoard, onActiveBoardMetaChange]);

  const insights = useMemo(() => buildAutomaticInsights(dataset, 95), [dataset]);
  const canOpenStudio =
    Boolean(onNavigateBoardStudio) &&
    String(session?.rol || '').toUpperCase() !== 'AUDITOR_EXTERNO';

  if (loading && !activeBoard) {
    return (
      <Card className="p-8 text-center text-xs text-slate-500">
        Cargando vista de análisis publicada...
      </Card>
    );
  }

  return (
    <div className="space-y-4 w-full">
      {/* Selector limpio de tableros publicados (estética Stripe sin ruido de configuración) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
              {activeBoard?.nombre || 'Vista de Análisis'}
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
              Vista de Análisis
            </span>
          </div>
          {activeBoard?.descripcion && (
            <p className="text-xs text-slate-500 mt-0.5">{activeBoard.descripcion}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {publishedBoards.length > 1 && (
            <div
              className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200 gap-0.5 text-xs font-bold"
              role="tablist"
              aria-label="Tableros publicados"
            >
              {publishedBoards.map((board) => {
                const selected = board.dashboard_id === activeBoard?.dashboard_id;
                return (
                  <button
                    key={board.dashboard_id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveBoardId(board.dashboard_id)}
                    className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                      selected
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {board.nombre}
                  </button>
                );
              })}
            </div>
          )}

          {canOpenStudio && (
            <button
              type="button"
              onClick={onNavigateBoardStudio}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 hover:text-[#0F4C81] cursor-pointer transition-colors"
            >
              <BrandIcon name="barChart" size={13} />
              <span>Constructor de Tableros</span>
            </button>
          )}
        </div>
      </div>

      {/* Síntesis automática discreta */}
      {insights.length > 0 && (
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-slate-700">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#0F4C81] shrink-0">
            <BrandIcon name="sparkles" size={13} />
            <span>Lectura rápida:</span>
          </span>
          {insights.slice(0, 2).map((line, idx) => (
            <span key={idx} className="text-slate-700">
              {line}
            </span>
          ))}
        </div>
      )}

      {/* Cuadrícula limpia en modo Visor (react-grid-layout estático + Apache ECharts HD) */}
      {activeBoard && (
        <ConfigurableBoardGrid
          mode="viewer"
          widgets={activeBoard.widgets}
          dataset={dataset}
          plantShifts={plantShifts}
          rawAudits={rawAudits}
          predictiveRisks={predictiveRisks}
          activeCrossFilter={activeCrossFilter}
          onToggleCrossFilter={onToggleCrossFilter}
          captureRegistry={captureRegistry}
        />
      )}

      {/* Cumplimiento Exclusivo del Plan Programado: Auditorías vs. Verificaciones + Puntualidad + Gantt Ejecutivo */}
      <PlanComplianceAnalyticsBlock
        stations={dataset.stations}
        plantShifts={plantShifts}
        executedAuditsCount={dataset.audits.length}
        onPlanSummaryReady={onPlanSummaryReady}
      />

      {/* Detalle tabular colapsable por Ubicación / Cuadrante (clic para filtro cruzado) */}
      <Card className="overflow-hidden border-slate-200/80">
        <button
          type="button"
          onClick={() => setShowLocationTable((v) => !v)}
          className="w-full px-4 py-3 bg-white hover:bg-slate-50/80 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
        >
          <div>
            <div className="text-xs font-extrabold text-slate-900">
              Detalle de Cumplimiento por Ubicación ({dataset.areaSummary.length})
            </div>
            <div className="text-[11px] text-slate-500">
              Consulta el desglose numérico exacto o haz clic en una fila para filtrar todo el tablero.
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
            <span>{showLocationTable ? 'Ocultar tabla' : 'Ver tabla'}</span>
            <BrandIcon name={showLocationTable ? 'chevronDown' : 'chevronRight'} size={13} />
          </span>
        </button>

        {showLocationTable && (
          <div className="border-t border-slate-100 overflow-x-auto">
            {dataset.areaSummary.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Sin registros para los filtros seleccionados.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">Ubicación / Cuadrante</th>
                    <th className="px-4 py-2.5 font-bold">Planta</th>
                    <th className="px-3 py-2.5 text-center font-bold">Estaciones</th>
                    <th className="px-3 py-2.5 text-center font-bold">En Norma</th>
                    <th className="px-3 py-2.5 text-center font-bold">Falla / Vencida</th>
                    <th className="px-3 py-2.5 text-center font-bold">Acciones Abiertas</th>
                    <th className="px-4 py-2.5 text-right font-bold">% Cumplimiento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {dataset.areaSummary.map((row) => {
                    const active =
                      activeCrossFilter?.dimension === 'AREA' &&
                      activeCrossFilter.value === row.area;
                    return (
                      <tr
                        key={`${row.planta}-${row.area}`}
                        onClick={() =>
                          onToggleCrossFilter(
                            active
                              ? null
                              : { dimension: 'AREA', value: row.area, label: `Ubicación: ${row.area}` }
                          )
                        }
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-2.5 font-bold text-slate-900">{row.area}</td>
                        <td className="px-4 py-2.5 text-slate-600">{row.planta}</td>
                        <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-slate-800">
                          {row.totalStations}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-emerald-700">
                          {row.inNorm}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-rose-600">
                          {row.failed}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-amber-700">
                          {row.openCapas}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-mono text-[11px] font-extrabold tabular-nums border ${
                              row.compliancePct >= 95
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : row.compliancePct >= 75
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {row.compliancePct}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </Card>
    </div>
  );
};
