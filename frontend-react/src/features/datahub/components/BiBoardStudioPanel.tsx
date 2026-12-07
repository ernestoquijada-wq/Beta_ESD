import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  BiCustomDashboardDto,
  BiKpiMetricKind,
  BiWidgetConfigDto,
  BiWidgetGroupByKey,
  BiWidgetType,
  DashboardAuditRecordDto,
  PlantShiftDto,
  PredictiveAssetRisk,
} from '../../../core/types/domain';
import type { FilteredExecutiveDataset } from '../../../shared/analytics/analyticsFilterModel';
import {
  ACCENT_PALETTE,
  AUDIENCE_ROLE_OPTIONS,
  GROUP_BY_OPTIONS,
  isKpiWidgetType,
  KPI_METRIC_OPTIONS,
  NORMATIVE_BOARD_TEMPLATES,
  normalizeBoardLayout,
  resolveWidgetGroupBy,
  WIDGET_TYPE_CATALOG,
} from '../../../shared/analytics/biDashboardEngine';
import { ConfigurableBoardGrid } from '../../../shared/analytics/ConfigurableBoardGrid';
import type { ChartCaptureRegistry } from '../../../shared/analytics/HighResEChartCard';
import { AnchoredPopover, BrandIcon, Card, Switch } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';

export const PUBLISHED_BOARDS_UPDATED_EVENT = 'esd:published-boards-updated';

export interface BiBoardStudioPanelProps {
  dataset: FilteredExecutiveDataset;
  plantShifts: PlantShiftDto[];
  rawAudits?: DashboardAuditRecordDto[];
  predictiveRisks?: PredictiveAssetRisk[];
  captureRegistry?: ChartCaptureRegistry;
  onOpenControlCenterAnalysis?: () => void;
}

function mapGroupByToDimension(groupBy: BiWidgetGroupByKey): BiWidgetConfigDto['row_dimension'] {
  switch (groupBy) {
    case 'PLANT':
      return 'PLANT';
    case 'SHIFT':
      return 'SHIFT';
    case 'PROTOCOL':
      return 'STANDARD_PACK';
    case 'STATUS':
      return 'SEVERITY';
    case 'TEAM':
      return 'COMPONENT';
    default:
      return 'ORG_NODE';
  }
}

export const BiBoardStudioPanel: React.FC<BiBoardStudioPanelProps> = ({
  dataset,
  plantShifts,
  rawAudits = [],
  predictiveRisks = [],
  captureRegistry,
  onOpenControlCenterAnalysis,
}) => {
  const { repositories } = useEnterpriseContext();

  const [dashboards, setDashboards] = useState<BiCustomDashboardDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [activeDashboardId, setActiveDashboardId] = useState<string>('');
  const [boardName, setBoardName] = useState('Resumen Ejecutivo de Cumplimiento');
  const [boardDescription, setBoardDescription] = useState('');
  const [isPublished, setIsPublished] = useState<boolean>(true);
  const [targetRoles, setTargetRoles] = useState<string[]>(['ALL']);
  const [templateCategory, setTemplateCategory] = useState<
    'EJECUTIVO' | 'NORMATIVO' | 'CAPA' | 'OPERACION' | 'PERSONALIZADO'
  >('EJECUTIVO');
  const [widgets, setWidgets] = useState<BiWidgetConfigDto[]>([]);
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [showAudienceDrawer, setShowAudienceDrawer] = useState(false);

  const hydrateBoard = (board: BiCustomDashboardDto) => {
    setActiveDashboardId(board.dashboard_id);
    setBoardName(board.nombre || 'Tablero Ejecutivo');
    setBoardDescription(board.descripcion || '');
    setIsPublished(board.published_to_control_center === true);
    setTargetRoles(
      Array.isArray(board.target_roles) && board.target_roles.length > 0
        ? board.target_roles
        : ['ALL']
    );
    setTemplateCategory(board.template_category || 'PERSONALIZADO');
    setWidgets(board.widgets || []);
    setSelectedWidgetId(null);
  };

  const loadDashboards = async (preferId?: string) => {
    setLoading(true);
    try {
      const ws = await repositories.datahub.getBiCanvasWorkspace?.('TENANT');
      const loaded = ws?.success ? ws.dashboards || [] : [];
      setDashboards(loaded);
      if (loaded.length > 0) {
        const picked =
          (preferId && loaded.find((d) => d.dashboard_id === preferId)) || loaded[0];
        hydrateBoard(picked);
      } else {
        const fallbackTpl = NORMATIVE_BOARD_TEMPLATES[0];
        setBoardName(fallbackTpl.nombre);
        setBoardDescription(fallbackTpl.descripcion);
        setWidgets(fallbackTpl.widgets.map((w) => ({ ...w })));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboards();
  }, [repositories]);

  const selectedWidget = useMemo(
    () => widgets.find((w) => w.widget_id === selectedWidgetId) || null,
    [widgets, selectedWidgetId]
  );

  const handleCreateNewBoard = () => {
    setActiveDashboardId('');
    setBoardName('Nuevo Tablero Operativo');
    setBoardDescription('Tablero personalizado listo para publicar en el Centro de Control.');
    setIsPublished(false);
    setTargetRoles(['ALL']);
    setTemplateCategory('PERSONALIZADO');
    setWidgets([]);
    setSelectedWidgetId(null);
    toast.info('Tablero en blanco creado. Agrega tarjetas o carga una plantilla normativa.');
  };

  const handleLoadTemplate = (templateId: string) => {
    const tpl = NORMATIVE_BOARD_TEMPLATES.find((t) => t.templateId === templateId);
    if (!tpl) return;
    const stamp = Date.now().toString(36).slice(-4);
    const clonedWidgets = tpl.widgets.map((w, idx) => ({
      ...w,
      widget_id: `w-${stamp}-${idx + 1}`,
      layout: w.layout ? { ...w.layout } : undefined,
    }));
    setActiveDashboardId('');
    setBoardName(tpl.nombre);
    setBoardDescription(tpl.descripcion);
    setTemplateCategory(tpl.category);
    setWidgets(clonedWidgets);
    setSelectedWidgetId(null);
    toast.success(`Plantilla "${tpl.nombre}" cargada. Puedes ajustarla y publicarla.`);
  };

  const handleAddWidget = (type: BiWidgetType) => {
    const meta = WIDGET_TYPE_CATALOG.find((c) => c.type === type);
    const size = meta?.defaultSize || { w: 6, h: 6, minW: 4, minH: 5 };
    const currentLayout = normalizeBoardLayout(widgets);
    const maxY = currentLayout.reduce((acc, item) => Math.max(acc, item.y + item.h), 0);
    const isKpi = isKpiWidgetType(type);

    const defaultGroupBy: BiWidgetGroupByKey =
      type === 'AREA_TREND' || type === 'LINE_TREND' || type === 'SCIENTIFIC_LIMITS'
        ? 'DATE'
        : type === 'DONUT_CHART'
          ? 'STATUS'
          : 'AREA';

    const newWidget: BiWidgetConfigDto = {
      widget_id: `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      title: meta?.label || 'Nueva Visualización',
      subtitle: meta?.description || '',
      widget_type: type,
      dataset: 'AUDITS',
      metric: isKpi || type === 'AREA_TREND' || type === 'HEATMAP_MATRIX' ? 'COMPLIANCE_PCT' : 'COUNT',
      row_dimension: mapGroupByToDimension(defaultGroupBy),
      col_dimension: type === 'HEATMAP_MATRIX' ? 'SHIFT' : null,
      group_by: defaultGroupBy,
      kpi_metric_kind: isKpi ? 'COMPLIANCE_PCT' : undefined,
      goal_pct: 95,
      accent_color: isKpi ? '#059669' : '#0F4C81',
      allow_live_chart_switch: !isKpi,
      standard_pack_filter: 'ALL',
      layout: { x: 0, y: maxY, w: size.w, h: size.h, minW: size.minW, minH: size.minH },
    };

    setWidgets((prev) => [...prev, newWidget]);
    setSelectedWidgetId(newWidget.widget_id);
    toast.success(`"${newWidget.title}" añadido al tablero`);
  };

  const handleDuplicateWidget = (widgetId: string) => {
    const src = widgets.find((w) => w.widget_id === widgetId);
    if (!src) return;
    const currentLayout = normalizeBoardLayout(widgets);
    const maxY = currentLayout.reduce((acc, item) => Math.max(acc, item.y + item.h), 0);
    const copy: BiWidgetConfigDto = {
      ...src,
      widget_id: `w-${Date.now().toString(36)}`,
      title: `${src.title} (Copia)`,
      layout: {
        ...(src.layout || { x: 0, y: maxY, w: 6, h: 6 }),
        x: 0,
        y: maxY,
      },
    };
    setWidgets((prev) => [...prev, copy]);
    setSelectedWidgetId(copy.widget_id);
  };

  const handleRemoveWidget = (widgetId: string) => {
    setWidgets((prev) => prev.filter((w) => w.widget_id !== widgetId));
    if (selectedWidgetId === widgetId) setSelectedWidgetId(null);
  };

  const updateSelectedWidget = (patch: Partial<BiWidgetConfigDto>) => {
    if (!selectedWidgetId) return;
    setWidgets((prev) =>
      prev.map((w) => (w.widget_id === selectedWidgetId ? { ...w, ...patch } : w))
    );
  };

  const handleToggleAudienceRole = (roleCode: string) => {
    if (roleCode === 'ALL') {
      setTargetRoles(['ALL']);
      return;
    }
    setTargetRoles((prev) => {
      const withoutAll = prev.filter((r) => r !== 'ALL');
      if (withoutAll.includes(roleCode)) {
        const next = withoutAll.filter((r) => r !== roleCode);
        return next.length === 0 ? ['ALL'] : next;
      }
      return [...withoutAll, roleCode];
    });
  };

  const handlePersistBoard = async (publishToControlCenter: boolean) => {
    if (!repositories.datahub.saveBiCustomDashboard) return;
    if (!boardName.trim()) {
      toast.error('Escribe un nombre para el tablero antes de guardar.');
      return;
    }
    if (widgets.length === 0) {
      toast.error('Agrega al menos una tarjeta o gráfica al tablero.');
      return;
    }

    setSaving(true);
    try {
      const res = await repositories.datahub.saveBiCustomDashboard({
        dashboard_id: activeDashboardId || undefined,
        plane_scope: 'TENANT',
        nombre: boardName.trim(),
        descripcion: boardDescription.trim(),
        is_shared_org: true,
        published_to_control_center: publishToControlCenter,
        target_roles: targetRoles,
        template_category: templateCategory,
        standard_pack_code: 'ALL',
        widgets,
      });

      if (res?.success && res.dashboard) {
        setActiveDashboardId(res.dashboard.dashboard_id);
        setIsPublished(publishToControlCenter);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(PUBLISHED_BOARDS_UPDATED_EVENT));
        }
        toast.success(
          publishToControlCenter
            ? `Tablero "${res.dashboard.nombre}" publicado en Centro de Control`
            : `Borrador "${res.dashboard.nombre}" guardado`,
          publishToControlCenter && onOpenControlCenterAnalysis
            ? {
                action: {
                  label: 'Ver en Centro de Control',
                  onClick: () => onOpenControlCenterAnalysis(),
                },
              }
            : undefined
        );
        await loadDashboards(res.dashboard.dashboard_id);
      } else {
        toast.error(res?.error || 'No se pudo guardar el tablero.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBoard = async () => {
    if (!activeDashboardId || !repositories.datahub.deleteBiCustomDashboard) return;
    if (!window.confirm(`¿Eliminar el tablero "${boardName}"?`)) return;
    const res = await repositories.datahub.deleteBiCustomDashboard(activeDashboardId, 'TENANT');
    if (res?.success) {
      toast.success('Tablero eliminado');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PUBLISHED_BOARDS_UPDATED_EVENT));
      }
      await loadDashboards();
    }
  };

  if (loading) {
    return (
      <Card className="p-8 text-center text-xs text-slate-500">
        Cargando constructor de tableros...
      </Card>
    );
  }

  const audienceSummary = targetRoles.includes('ALL')
    ? 'Todos los perfiles'
    : `${targetRoles.length} perfil${targetRoles.length === 1 ? '' : 'es'} seleccionado${targetRoles.length === 1 ? '' : 's'}`;

  return (
    <div className="space-y-4">
      {/* 1. BARRA PRINCIPAL DEL CONSTRUCTOR DE TABLEROS */}
      <Card className="p-4 space-y-3.5 border-slate-200/90 bg-white">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="min-w-[250px] flex-1 sm:flex-none">
              <EnterpriseSelect
                size="sm"
                searchable={false}
                value={activeDashboardId || '__NEW__'}
                onChange={(val) => {
                  if (val === '__NEW__') return;
                  const found = dashboards.find((d) => d.dashboard_id === val);
                  if (found) hydrateBoard(found);
                }}
                options={[
                  ...(activeDashboardId
                    ? []
                    : [{ value: '__NEW__', label: `${boardName} (sin guardar)`, badge: 'NUEVO' }]),
                  ...dashboards.map((d) => ({
                    value: d.dashboard_id,
                    label: d.nombre,
                    badge: d.published_to_control_center ? 'Publicado' : 'Borrador',
                    badgeTone: (d.published_to_control_center ? 'emerald' : 'slate') as 'emerald' | 'slate',
                  })),
                ]}
              />
            </div>

            <button
              type="button"
              onClick={handleCreateNewBoard}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              + Nuevo Tablero
            </button>

            <AnchoredPopover
              className="w-80"
              renderTrigger={(triggerProps) => (
                <button
                  type="button"
                  {...triggerProps}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <BrandIcon name="layers" size={13} />
                  <span>Plantillas Normativas</span>
                  <BrandIcon name="chevronDown" size={11} />
                </button>
              )}
            >
              {(close) => (
                <div className="p-2 space-y-1 text-xs">
                  <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Comenzar desde una plantilla lista
                  </div>
                  {NORMATIVE_BOARD_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.templateId}
                      type="button"
                      onClick={() => {
                        close();
                        handleLoadTemplate(tpl.templateId);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-sky-50/70 transition-colors cursor-pointer"
                    >
                      <div className="font-bold text-slate-900">{tpl.nombre}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {tpl.descripcion}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </AnchoredPopover>
          </div>

          {/* Acciones de guardado y publicación */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAudienceDrawer((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                showAudienceDrawer
                  ? 'border-[#0F4C81] bg-sky-50 text-[#0F4C81]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <BrandIcon name="users" size={13} />
              <span>Acceso: {audienceSummary}</span>
            </button>

            <button
              type="button"
              disabled={saving || widgets.length === 0}
              onClick={() => void handlePersistBoard(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer disabled:opacity-50"
            >
              Guardar Borrador
            </button>

            <button
              type="button"
              disabled={saving || widgets.length === 0}
              onClick={() => void handlePersistBoard(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0c3c66] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              <BrandIcon name="checkCircle" size={13} />
              <span>{saving ? 'Publicando...' : 'Publicar en Centro de Control'}</span>
            </button>

            {activeDashboardId && dashboards.length > 1 && (
              <button
                type="button"
                onClick={() => void handleDeleteBoard()}
                className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer"
              >
                Eliminar
              </button>
            )}
          </div>
        </div>

        {/* Nombre, descripción y estado de publicación */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-3 border-t border-slate-100 text-xs">
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Nombre del Tablero
            </label>
            <input
              type="text"
              value={boardName}
              onChange={(e) => setBoardName(e.target.value)}
              placeholder="Ej. Resumen Ejecutivo de Planta"
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white px-3 py-1.5 font-bold text-slate-900 focus:outline-none focus:border-[#0078d4]"
            />
          </div>
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Descripción para los usuarios del Centro de Control
            </label>
            <input
              type="text"
              value={boardDescription}
              onChange={(e) => setBoardDescription(e.target.value)}
              placeholder="Ej. Seguimiento semanal de cumplimiento y hallazgos abiertos"
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white px-3 py-1.5 text-slate-700 focus:outline-none focus:border-[#0078d4]"
            />
          </div>
          <div className="lg:col-span-2 flex flex-col justify-end">
            <div
              className={`rounded-lg border px-3 py-1.5 flex items-center justify-between text-[11px] font-bold ${
                isPublished
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              <span>{isPublished ? 'Visible en Centro de Control' : 'Solo borrador'}</span>
              {isPublished && onOpenControlCenterAnalysis && (
                <button
                  type="button"
                  onClick={onOpenControlCenterAnalysis}
                  className="underline hover:opacity-80 cursor-pointer ml-1.5 shrink-0"
                >
                  Abrir
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Selector de Perfiles de Acceso (expandible) */}
        {showAudienceDrawer && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-slate-800">
                  Perfiles con acceso en Centro de Control → Reportes y Análisis
                </div>
                <p className="text-[11px] text-slate-500">
                  Elige qué perfiles podrán consultar este tablero una vez publicado.
                </p>
              </div>
              <span className="text-[11px] font-bold text-[#0F4C81]">{audienceSummary}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {AUDIENCE_ROLE_OPTIONS.map((roleOpt) => {
                const active = targetRoles.includes(roleOpt.code);
                return (
                  <button
                    key={roleOpt.code}
                    type="button"
                    onClick={() => handleToggleAudienceRole(roleOpt.code)}
                    title={roleOpt.description}
                    className={`px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {active ? '✓ ' : ''}
                    {roleOpt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Paleta rápida para agregar widgets en 1 clic */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-extrabold text-slate-500 mr-1">
            Agregar al tablero:
          </span>
          {WIDGET_TYPE_CATALOG.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => handleAddWidget(item.type)}
              title={item.description}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-[#0F4C81] hover:bg-sky-50/50 text-[11px] font-bold text-slate-700 hover:text-[#0F4C81] cursor-pointer transition-colors"
            >
              <BrandIcon name="plus" size={11} />
              <span>{item.shortLabel}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* 2. LIENZO DE CONSTRUCCIÓN (react-grid-layout + ECharts) + INSPECTOR LATERAL */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className={selectedWidget ? 'xl:col-span-9' : 'xl:col-span-12'}>
          <ConfigurableBoardGrid
            mode="studio"
            widgets={widgets}
            dataset={dataset}
            plantShifts={plantShifts}
            rawAudits={rawAudits}
            predictiveRisks={predictiveRisks}
            captureRegistry={captureRegistry}
            selectedWidgetId={selectedWidgetId}
            onSelectWidget={(id) =>
              setSelectedWidgetId((prev) => (prev === id ? null : id))
            }
            onDuplicateWidget={handleDuplicateWidget}
            onRemoveWidget={handleRemoveWidget}
            onWidgetsLayoutChange={setWidgets}
          />
        </div>

        {/* Inspector limpio del widget seleccionado */}
        {selectedWidget && (
          <Card className="xl:col-span-3 p-4 space-y-3.5 border-[#0F4C81]/30 bg-white sticky top-20 text-xs">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div>
                <h3 className="text-xs font-extrabold text-slate-900">
                  Configurar Elemento
                </h3>
                <p className="text-[11px] text-slate-500">
                  Los cambios se ven reflejados al instante en el tablero.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWidgetId(null)}
                className="p-1 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-500 cursor-pointer"
                aria-label="Cerrar panel de configuración"
              >
                <BrandIcon name="x" size={12} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Título
                </label>
                <input
                  type="text"
                  value={selectedWidget.title}
                  onChange={(e) => updateSelectedWidget({ title: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Subtítulo explicativo
                </label>
                <input
                  type="text"
                  value={selectedWidget.subtitle || ''}
                  onChange={(e) => updateSelectedWidget({ subtitle: e.target.value })}
                  placeholder="Descripción breve para los lectores"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-700"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Tipo de Visualización
                </label>
                <EnterpriseSelect
                  size="xs"
                  searchable={false}
                  value={selectedWidget.widget_type}
                  onChange={(nextType) => {
                    const typed = nextType as BiWidgetType;
                    updateSelectedWidget({
                      widget_type: typed,
                      kpi_metric_kind: isKpiWidgetType(typed)
                        ? selectedWidget.kpi_metric_kind || 'COMPLIANCE_PCT'
                        : undefined,
                    });
                  }}
                  options={WIDGET_TYPE_CATALOG.map((c) => ({
                    value: c.type,
                    label: c.label,
                  }))}
                />
              </div>

              {isKpiWidgetType(selectedWidget.widget_type) ? (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Indicador a Mostrar
                  </label>
                  <EnterpriseSelect
                    size="xs"
                    searchable={false}
                    value={selectedWidget.kpi_metric_kind || 'COMPLIANCE_PCT'}
                    onChange={(v) => {
                      const chosen = KPI_METRIC_OPTIONS.find((k) => k.key === v);
                      updateSelectedWidget({
                        kpi_metric_kind: v as BiKpiMetricKind,
                        accent_color: chosen?.accent || selectedWidget.accent_color,
                      });
                    }}
                    options={KPI_METRIC_OPTIONS.map((k) => ({
                      value: k.key,
                      label: k.label,
                    }))}
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Agrupar Datos Por
                  </label>
                  <EnterpriseSelect
                    size="xs"
                    searchable={false}
                    value={resolveWidgetGroupBy(selectedWidget)}
                    onChange={(v) => {
                      const nextGroup = v as BiWidgetGroupByKey;
                      updateSelectedWidget({
                        group_by: nextGroup,
                        row_dimension: mapGroupByToDimension(nextGroup),
                        dataset: nextGroup === 'CAUSE' || nextGroup === 'TEAM' ? 'CAPA' : 'AUDITS',
                      });
                    }}
                    options={GROUP_BY_OPTIONS.map((g) => ({
                      value: g.key,
                      label: g.label,
                    }))}
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Meta de Cumplimiento (%)
                </label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={selectedWidget.goal_pct ?? 95}
                  onChange={(e) =>
                    updateSelectedWidget({
                      goal_pct: Math.max(50, Math.min(100, Number(e.target.value) || 95)),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                  Color Principal
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_PALETTE.map((c) => {
                    const isPicked = (selectedWidget.accent_color || '#0F4C81') === c.hex;
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => updateSelectedWidget({ accent_color: c.hex })}
                        className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                          isPicked ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.hex }}
                        aria-label={c.label}
                      />
                    );
                  })}
                </div>
              </div>

              {!isKpiWidgetType(selectedWidget.widget_type) && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div>
                    <div className="font-bold text-slate-700">Cambio rápido de gráfica</div>
                    <div className="text-[10px] text-slate-500">
                      Permite alternar Barras, Línea, Dona o Mapa de Calor en el visor
                    </div>
                  </div>
                  <Switch
                    checked={selectedWidget.allow_live_chart_switch !== false}
                    onChange={(next) =>
                      updateSelectedWidget({ allow_live_chart_switch: next })
                    }
                  />
                </div>
              )}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};
