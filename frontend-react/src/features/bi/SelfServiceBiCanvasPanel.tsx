import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  BiCustomDashboardDto,
  BiDatasetKey,
  BiDimensionKey,
  BiMetricKey,
  BiQueryExecutionResult,
  BiReadOnlyTokenDto,
  BiWidgetConfigDto,
  BiWidgetType,
  PlaneScope,
  StandardPackCode,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { STANDARD_PACK_CATALOG } from '../../../../src/domain/services/OrgBiOrchestrationService';

const BASE_DATASET_LABELS: Record<string, string> = {
  AUDITS: 'Auditorías EPA (S20.20 / LPA)',
  CAPA: 'Tickets y Resoluciones CAPA',
  RUL_MTBF: 'Vida Útil Predictiva (RUL / MTBF)',
  RTLS: 'Telemetría RTLS IoT & Geocercas',
  UX_FRICTION: 'Experiencia y Adopción del Producto',
  COMMERCIAL_RADAR: 'Oportunidades Comerciales B2B',
};

const METRIC_LABELS: Record<BiMetricKey, string> = {
  COUNT: 'Conteo de Eventos',
  COMPLIANCE_PCT: '% Cumplimiento',
  FAILURE_RATE_PCT: 'Tasa de Falla (%)',
  MTBF_DAYS: 'MTBF Promedio (días)',
  AVG_CYCLE_MIN: 'Ciclo Promedio (min)',
};

const DIMENSION_LABELS: Record<BiDimensionKey, string> = {
  ORG_NODE: 'Nodo Organizacional / Área',
  SHIFT: 'Turno Operativo',
  ASSET_CATEGORY: 'Categoría de Activo',
  SEVERITY: 'Severidad / Prioridad',
  COMPONENT: 'Componente / Módulo',
  PLANT: 'Planta / Vertical',
  STANDARD_PACK: 'Estándar Normativo (Pack)',
};

const WIDGET_TYPE_LABELS: Record<BiWidgetType, string> = {
  HEATMAP_MATRIX: 'Mapa de Calor Matricial',
  BAR_SERIES: 'Gráfica de Barras',
  BAR_VERTICAL: 'Barras Verticales',
  BAR_HORIZONTAL: 'Barras Horizontales',
  LINE_TREND: 'Línea de Tendencia',
  AREA_TREND: 'Área de Tendencia',
  DONUT_CHART: 'Gráfica de Dona',
  SCIENTIFIC_LIMITS: 'Límites Científicos',
  KPI_SUMMARY: 'Tarjeta KPI Ejecutiva',
  KPI_SPARKLINE: 'Indicador con Tendencia',
  PIVOT_TABLE: 'Tabla Dinámica Pivot',
};

function heatCellBg(intensity: number, metric: BiMetricKey): string {
  const isPositive = metric === 'COMPLIANCE_PCT' || metric === 'MTBF_DAYS';
  if (intensity <= 0) return 'bg-slate-50 text-slate-400';
  if (isPositive) {
    if (intensity >= 0.75) return 'bg-emerald-600 text-white';
    if (intensity >= 0.45) return 'bg-emerald-300 text-emerald-950';
    return 'bg-emerald-100 text-emerald-900';
  }
  if (intensity >= 0.75) return 'bg-rose-600 text-white';
  if (intensity >= 0.45) return 'bg-amber-300 text-amber-950';
  return 'bg-sky-100 text-sky-900';
}

export const SelfServiceBiCanvasPanel: React.FC<{
  planeScope: PlaneScope;
}> = ({ planeScope }) => {
  const { repositories, session } = useEnterpriseContext();
  const [allowedDatasets, setAllowedDatasets] = useState<BiDatasetKey[]>([]);
  const [dynamicDatasetLabels, setDynamicDatasetLabels] = useState<Record<string, string>>({});
  const getDatasetLabel = (ds: BiDatasetKey): string =>
    dynamicDatasetLabels[ds] || BASE_DATASET_LABELS[ds] || ds;
  const [dashboards, setDashboards] = useState<BiCustomDashboardDto[]>([]);
  const [activeDashboardId, setActiveDashboardId] = useState<string>('');
  const [dashName, setDashName] = useState('Mi Tablero Ejecutivo');
  const [dashPack, setDashPack] = useState<StandardPackCode | 'ALL'>('ALL');
  const [widgets, setWidgets] = useState<BiWidgetConfigDto[]>([]);
  const [resultsByWidget, setResultsByWidget] = useState<Record<string, BiQueryExecutionResult>>({});
  const [loading, setLoading] = useState(true);
  const [savingDash, setSavingDash] = useState(false);

  // Composer de nuevo widget
  const [wTitle, setWTitle] = useState('Mapa de Calor Transversal');
  const [wType, setWType] = useState<BiWidgetType>('HEATMAP_MATRIX');
  const [wDataset, setWDataset] = useState<BiDatasetKey>('AUDITS');
  const [wMetric, setWMetric] = useState<BiMetricKey>('COMPLIANCE_PCT');
  const [wRowDim, setWRowDim] = useState<BiDimensionKey>('ORG_NODE');
  const [wColDim, setWColDim] = useState<string>('SHIFT');
  const [wPackFilter, setWPackFilter] = useState<StandardPackCode | 'ALL'>('ALL');

  // BI Read-Only Tokens (solo Tenant Plane + CLIENT_ADMIN / SAAS_OWNER)
  const canManageBiTokens =
    planeScope === 'TENANT' &&
    ['CLIENT_ADMIN', 'ADMIN', 'SAAS_OWNER'].includes(String(session?.rol || '').toUpperCase());
  const [tokens, setTokens] = useState<BiReadOnlyTokenDto[]>([]);
  const [tokenLabel, setTokenLabel] = useState('Power BI Corporativo');
  const [tokenDatasets, setTokenDatasets] = useState<BiDatasetKey[]>(['AUDITS', 'CAPA', 'RUL_MTBF']);
  const [tokenDays, setTokenDays] = useState('90');
  const [freshRawToken, setFreshRawToken] = useState<{ secret: string; endpoint: string } | null>(null);
  const [creatingToken, setCreatingToken] = useState(false);

  const runWidgets = async (list: BiWidgetConfigDto[]) => {
    if (!repositories.datahub.executeBiCanvasQuery) return;
    const entries = await Promise.all(
      list.map(async (w) => {
        const res = await repositories.datahub.executeBiCanvasQuery!({
          plane_scope: planeScope,
          dataset: w.dataset,
          metric: w.metric,
          row_dimension: w.row_dimension,
          col_dimension: w.col_dimension || null,
          standard_pack_filter: w.standard_pack_filter || 'ALL',
        }).catch(() => null);
        return [w.widget_id, res] as const;
      })
    );
    const nextMap: Record<string, BiQueryExecutionResult> = {};
    for (const [id, res] of entries) {
      if (res) nextMap[id] = res;
    }
    setResultsByWidget(nextMap);
  };

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const [ws, tokRes] = await Promise.all([
        repositories.datahub.getBiCanvasWorkspace?.(planeScope),
        canManageBiTokens ? repositories.datahub.listBiReadOnlyTokens?.() : Promise.resolve(null),
      ]);
      if (ws?.success) {
        const ds = ws.allowed_datasets || [];
        setAllowedDatasets(ds);
        setDynamicDatasetLabels(ws.dynamic_dataset_labels || {});
        if (ds.length > 0 && !ds.includes(wDataset)) {
          setWDataset(ds[0]);
        }
        const loadedDashes = ws.dashboards || [];
        setDashboards(loadedDashes);
        if (loadedDashes.length > 0) {
          const first = loadedDashes[0];
          setActiveDashboardId(first.dashboard_id);
          setDashName(first.nombre);
          setDashPack(first.standard_pack_code || 'ALL');
          setWidgets(first.widgets || []);
          await runWidgets(first.widgets || []);
        }
      }
      if (tokRes?.success) {
        setTokens(tokRes.tokens || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [planeScope, repositories]);

  const handleSelectDashboard = async (dashId: string) => {
    const found = dashboards.find((d) => d.dashboard_id === dashId);
    if (!found) return;
    setActiveDashboardId(found.dashboard_id);
    setDashName(found.nombre);
    setDashPack(found.standard_pack_code || 'ALL');
    setWidgets(found.widgets || []);
    await runWidgets(found.widgets || []);
  };

  const handleAddWidget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowedDatasets.includes(wDataset)) {
      toast.error('Dataset no autorizado para tu rol.');
      return;
    }
    const newWidget: BiWidgetConfigDto = {
      widget_id: `w-${Date.now().toString(36)}`,
      title: wTitle.trim() || `${getDatasetLabel(wDataset)} · ${METRIC_LABELS[wMetric]}`,
      widget_type: wType,
      dataset: wDataset,
      metric: wMetric,
      row_dimension: wRowDim,
      col_dimension: wColDim ? (wColDim as BiDimensionKey) : null,
      standard_pack_filter: wPackFilter,
    };
    const next = [...widgets, newWidget];
    setWidgets(next);
    await runWidgets(next);
    toast.success(`Widget "${newWidget.title}" añadido al lienzo`);
  };

  const handleRemoveWidget = (widgetId: string) => {
    setWidgets((prev) => prev.filter((w) => w.widget_id !== widgetId));
  };

  const handleSaveDashboard = async () => {
    if (!repositories.datahub.saveBiCustomDashboard || widgets.length === 0) return;
    setSavingDash(true);
    try {
      const res = await repositories.datahub.saveBiCustomDashboard({
        dashboard_id: activeDashboardId || undefined,
        plane_scope: planeScope,
        nombre: dashName.trim() || 'Tablero Ejecutivo',
        is_shared_org: true,
        standard_pack_code: dashPack,
        widgets,
      });
      if (res?.success && res.dashboard) {
        toast.success(`Tablero "${res.dashboard.nombre}" guardado`);
        setActiveDashboardId(res.dashboard.dashboard_id);
        await loadWorkspace();
      } else {
        toast.error(res?.error || 'Error guardando tablero.');
      }
    } finally {
      setSavingDash(false);
    }
  };

  const handleDeleteDashboard = async () => {
    if (!activeDashboardId || !repositories.datahub.deleteBiCustomDashboard) return;
    if (!window.confirm('¿Eliminar este tablero BI guardado?')) return;
    const res = await repositories.datahub.deleteBiCustomDashboard(activeDashboardId, planeScope);
    if (res?.success) {
      toast.success('Tablero eliminado');
      setActiveDashboardId('');
      setWidgets([]);
      await loadWorkspace();
    }
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repositories.datahub.createBiReadOnlyToken || !tokenLabel.trim()) return;
    setCreatingToken(true);
    try {
      const res = await repositories.datahub.createBiReadOnlyToken({
        label: tokenLabel.trim(),
        allowed_datasets: tokenDatasets,
        expires_in_days: Number(tokenDays || 90),
      });
      if (res?.success && res.raw_bearer_token) {
        setFreshRawToken({
          secret: res.raw_bearer_token,
          endpoint: res.endpoint_url_template || '/v1/bi/export?dataset=AUDITS',
        });
        toast.success('BI Read-Only Token generado (copia la credencial ahora, no se volverá a mostrar)');
        const refreshed = await repositories.datahub.listBiReadOnlyTokens?.();
        if (refreshed?.success) setTokens(refreshed.tokens || []);
      } else {
        toast.error(res?.error || 'No se pudo generar el token.');
      }
    } finally {
      setCreatingToken(false);
    }
  };

  const handleRevokeToken = async (tokenId: string) => {
    if (!repositories.datahub.revokeBiReadOnlyToken) return;
    const res = await repositories.datahub.revokeBiReadOnlyToken(tokenId);
    if (res?.success) {
      toast.success('Token BI revocado');
      const refreshed = await repositories.datahub.listBiReadOnlyTokens?.();
      if (refreshed?.success) setTokens(refreshed.tokens || []);
    }
  };

  if (loading) {
    return (
      <Card className="p-6 text-xs text-slate-500">
        Cargando tablero analítico personalizable...
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barra superior de tableros guardados */}
      <Card className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-extrabold text-slate-900">
              Tablero Analítico Personalizable
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
              {allowedDatasets.length} fuentes disponibles
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Diseña tus propias vistas combinando áreas, turnos, categorías, severidad y componentes, y guarda tus tableros favoritos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {dashboards.length > 0 && (
            <div className="min-w-[230px]">
              <EnterpriseSelect
                searchable={false}
                value={activeDashboardId}
                onChange={handleSelectDashboard}
                options={dashboards.map((d) => ({
                  value: d.dashboard_id,
                  label: d.nombre,
                  badge: `${d.widgets.length}w`,
                }))}
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setActiveDashboardId('');
              setDashName('Nuevo Tablero Personalizado');
              setWidgets([]);
              setResultsByWidget({});
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-bold cursor-pointer"
          >
            + Nuevo Tablero
          </button>
          <button
            type="button"
            disabled={savingDash || widgets.length === 0}
            onClick={handleSaveDashboard}
            className="px-3.5 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {savingDash ? 'Guardando...' : 'Guardar Tablero'}
          </button>
          {activeDashboardId && (
            <button
              type="button"
              onClick={handleDeleteDashboard}
              className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold cursor-pointer"
            >
              Eliminar
            </button>
          )}
        </div>
      </Card>

      {/* Panel de configuración del tablero + Constructor de widgets */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs pb-3 border-b border-slate-200">
          <div className="md:col-span-8">
            <label className="block font-bold text-slate-700 mb-1">Nombre del Tablero</label>
            <input
              type="text"
              value={dashName}
              onChange={(e) => setDashName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-semibold"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block font-bold text-slate-700 mb-1">Filtro Estándar (`standard_pack_code`)</label>
            <EnterpriseSelect
              searchable={false}
              value={dashPack}
              onChange={(v) => setDashPack(v as StandardPackCode | 'ALL')}
              options={[
                { value: 'ALL', label: 'Todos los Estándares' },
                ...STANDARD_PACK_CATALOG.map((p) => ({ value: p.code, label: p.code })),
              ]}
            />
          </div>
        </div>

        <form onSubmit={handleAddWidget} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 text-xs items-end">
          <div className="lg:col-span-3">
            <label className="block font-bold text-slate-600 mb-1">Título del Widget</label>
            <input
              type="text"
              value={wTitle}
              onChange={(e) => setWTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block font-bold text-slate-600 mb-1">Fuente de Datos</label>
            <EnterpriseSelect
              searchable={false}
              value={wDataset}
              onChange={(v) => setWDataset(v as BiDatasetKey)}
              options={allowedDatasets.map((ds) => ({ value: ds, label: getDatasetLabel(ds) }))}
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block font-bold text-slate-600 mb-1">Métrica / Agregación</label>
            <EnterpriseSelect
              searchable={false}
              value={wMetric}
              onChange={(v) => setWMetric(v as BiMetricKey)}
              options={(Object.keys(METRIC_LABELS) as BiMetricKey[]).map((m) => ({
                value: m,
                label: METRIC_LABELS[m],
              }))}
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block font-bold text-slate-600 mb-1">Visualización</label>
            <EnterpriseSelect
              searchable={false}
              value={wType}
              onChange={(v) => setWType(v as BiWidgetType)}
              options={(Object.keys(WIDGET_TYPE_LABELS) as BiWidgetType[]).map((t) => ({
                value: t,
                label: WIDGET_TYPE_LABELS[t],
              }))}
            />
          </div>
          <div className="lg:col-span-3 grid grid-cols-2 gap-1.5">
            <div>
              <label className="block font-bold text-slate-600 mb-1">Dimensión Filas</label>
              <EnterpriseSelect
                searchable={false}
                value={wRowDim}
                onChange={(v) => setWRowDim(v as BiDimensionKey)}
                options={(Object.keys(DIMENSION_LABELS) as BiDimensionKey[]).map((d) => ({
                  value: d,
                  label: DIMENSION_LABELS[d],
                }))}
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Cruce Columnas</label>
              <EnterpriseSelect
                searchable={false}
                value={wColDim}
                onChange={setWColDim}
                options={[
                  { value: '', label: 'Ninguna (1D)' },
                  ...(Object.keys(DIMENSION_LABELS) as BiDimensionKey[]).map((d) => ({
                    value: d,
                    label: DIMENSION_LABELS[d],
                  })),
                ]}
              />
            </div>
          </div>

          <div className="lg:col-span-9 flex flex-wrap items-center gap-2 pt-1">
            <span className="font-bold text-slate-600">Pack Estándar del Widget:</span>
            <div className="w-56">
              <EnterpriseSelect
                searchable={false}
                value={wPackFilter}
                onChange={(v) => setWPackFilter(v as StandardPackCode | 'ALL')}
                options={[
                  { value: 'ALL', label: 'Todos los Estándares' },
                  ...STANDARD_PACK_CATALOG.map((p) => ({ value: p.code, label: p.label })),
                ]}
              />
            </div>
          </div>
          <div className="lg:col-span-3">
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
            >
              + Agregar Widget al Lienzo
            </button>
          </div>
        </form>
      </Card>

      {/* Lienzo Renderizado de Widgets */}
      {widgets.length === 0 ? (
        <Card className="p-8 text-center text-xs text-slate-500">
          El lienzo está vacío. Usa el constructor superior para añadir Mapas de Calor, Barras, KPIs o Tablas Dinámicas.
        </Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {widgets.map((w) => {
            const res = resultsByWidget[w.widget_id];
            return (
              <Card key={w.widget_id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{w.title}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {getDatasetLabel(w.dataset)} · {METRIC_LABELS[w.metric]} · {w.row_dimension}
                      {w.col_dimension ? ` × ${w.col_dimension}` : ''} · pack:{w.standard_pack_filter || 'ALL'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveWidget(w.widget_id)}
                    className="px-2 py-0.5 rounded border border-slate-200 text-[11px] text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    Quitar
                  </button>
                </div>

                {!res ? (
                  <div className="text-xs text-slate-400 py-4">Calculando consulta analítica...</div>
                ) : !res.success ? (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                    {res.error}
                  </div>
                ) : w.widget_type === 'KPI_SUMMARY' ? (
                  <div className="grid grid-cols-2 gap-3 py-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">{res.metric_label}</div>
                      <div className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
                        {res.summary_value}
                        {res.unit ? ` ${res.unit}` : ''}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">Registros Evaluados</div>
                      <div className="text-3xl font-extrabold text-[var(--token-brand-primary)] mt-1 tabular-nums">
                        {res.total_records}
                      </div>
                    </div>
                  </div>
                ) : w.widget_type === 'HEATMAP_MATRIX' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr>
                          <th className="text-left p-2 bg-slate-50 border border-slate-200 font-bold text-slate-700">
                            {DIMENSION_LABELS[w.row_dimension]}
                          </th>
                          {res.col_keys.map((ck) => (
                            <th key={ck} className="p-2 bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-700">
                              {ck}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {res.row_keys.map((rk) => (
                          <tr key={rk}>
                            <td className="p-2 border border-slate-200 font-semibold text-slate-800 whitespace-nowrap">
                              {rk}
                            </td>
                            {res.col_keys.map((ck) => {
                              const cell = res.cells.find((c) => c.row_key === rk && c.col_key === ck);
                              const val = cell?.value ?? 0;
                              const intensity = cell?.intensity ?? 0;
                              return (
                                <td
                                  key={`${rk}-${ck}`}
                                  className={`p-2 border border-slate-200 text-center font-mono font-bold ${heatCellBg(
                                    intensity,
                                    w.metric
                                  )}`}
                                  title={`${rk} × ${ck}: ${val}${res.unit} (${cell?.count ?? 0} registros)`}
                                >
                                  {val}
                                  {res.unit}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : w.widget_type === 'BAR_SERIES' ? (
                  <div className="space-y-2">
                    {res.series.map((row) => {
                      const maxSeries = Math.max(1, ...res.series.map((s) => s.value));
                      const pct = Math.max(4, Math.round((row.value / maxSeries) * 100));
                      return (
                        <div key={row.label} className="space-y-1 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-800 truncate">{row.label}</span>
                            <span className="font-mono font-bold text-slate-900">
                              {row.value}
                              {res.unit} ({row.count})
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--token-brand-primary)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900 text-white">
                        <tr>
                          <th className="px-3 py-1.5">{DIMENSION_LABELS[w.row_dimension]}</th>
                          <th className="px-3 py-1.5 text-right">{res.metric_label}</th>
                          <th className="px-3 py-1.5 text-right">Registros</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {res.series.map((s) => (
                          <tr key={s.label}>
                            <td className="px-3 py-1.5 font-sans font-semibold">{s.label}</td>
                            <td className="px-3 py-1.5 text-right font-bold">
                              {s.value}
                              {res.unit}
                            </td>
                            <td className="px-3 py-1.5 text-right text-slate-500">{s.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Conector Externo BI Read-Only Token (Power BI / Looker Studio) */}
      {canManageBiTokens && (
        <Card className="p-4 space-y-3 border-emerald-200 bg-emerald-50/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Conector Externo BI (`BI Read-Only Token` · Power BI / Looker Studio)
              </h3>
              <p className="text-xs text-slate-600">
                Genera tokens de solo lectura con hash SHA-256 estrictamente aislados a tu `tenant_id` (`FORCE RLS`) para conectar Power BI o Looker Studio vía `GET /v1/bi/export`.
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold">
              READ-ONLY · FORCE RLS
            </span>
          </div>

          <form onSubmit={handleCreateToken} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs items-end">
            <div className="md:col-span-4">
              <label className="block font-bold text-slate-700 mb-1">Etiqueta del Conector *</label>
              <input
                type="text"
                required
                value={tokenLabel}
                onChange={(e) => setTokenLabel(e.target.value)}
                placeholder="Ej. Power BI Dirección Calidad"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block font-bold text-slate-700 mb-1">Datasets Permitidos</label>
              <div className="flex flex-wrap gap-1">
                {(['AUDITS', 'CAPA', 'RUL_MTBF', 'RTLS'] as BiDatasetKey[]).map((ds) => {
                  const sel = tokenDatasets.includes(ds);
                  return (
                    <button
                      key={ds}
                      type="button"
                      onClick={() =>
                        setTokenDatasets((prev) =>
                          sel ? prev.filter((x) => x !== ds) : [...prev, ds]
                        )
                      }
                      className={`px-2 py-1 rounded border font-mono text-[10px] font-bold cursor-pointer ${
                        sel ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      {sel ? '✓ ' : ''}
                      {ds}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Vigencia (días)</label>
              <input
                type="number"
                min="1"
                max="365"
                value={tokenDays}
                onChange={(e) => setTokenDays(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={creatingToken}
                className="w-full py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {creatingToken ? '...' : 'Generar Token'}
              </button>
            </div>
          </form>

          {freshRawToken && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs space-y-1.5">
              <div className="font-bold text-amber-900">
                Credencial generada (cópiala ahora — solo se muestra una vez):
              </div>
              <div className="font-mono text-[11px] bg-white border border-amber-200 rounded px-2.5 py-1.5 break-all">
                Authorization: Bearer {freshRawToken.secret}
              </div>
              <div className="font-mono text-[11px] text-slate-700">
                Endpoint REST: <strong>GET {freshRawToken.endpoint}</strong>
              </div>
            </div>
          )}

          {tokens.length > 0 && (
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white overflow-hidden">
              {tokens.map((t) => (
                <div key={t.token_id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-slate-900 mr-2">{t.label}</span>
                    <span className="font-mono text-[11px] text-slate-500">{t.token_prefix}</span>
                    <span className="ml-2 text-[10px] font-mono text-slate-500">
                      [{t.allowed_datasets.join(', ')}]
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        t.revoked_at_utc
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {t.revoked_at_utc ? 'REVOCADO' : 'ACTIVO'}
                    </span>
                    {!t.revoked_at_utc && (
                      <button
                        type="button"
                        onClick={() => handleRevokeToken(t.token_id)}
                        className="px-2 py-0.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                      >
                        Revocar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
