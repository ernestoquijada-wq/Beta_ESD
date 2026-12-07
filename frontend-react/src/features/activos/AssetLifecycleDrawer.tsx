import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AnchoredPopover,
  BrandIcon,
  Card,
  DrawerDialog,
} from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { ReportExportMenuContent } from '../../shared/ui/ReportExportMenuContent';
import { RevisionDiffViewer } from '../../shared/ui/revision/RevisionDiffViewer';
import {
  exportTabularDatasetReport,
  type OperationalExportFormat,
} from '../../shared/utils/multiFormatReportExporter';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AssetLifecycleProfileDto,
  AssetLifecycleRiskLevel,
  EntityRevisionHistoryResponse,
  RevisionDiffResultDto,
  RevisionRecordDto,
} from '../../core/types/domain';

export interface AssetLifecycleDrawerProps {
  assetId: string | null;
  onClose: () => void;
  /** Propiedad opcional mantenida por compatibilidad con invocadores existentes. */
  onOpenReportUrl?: (url: string) => void;
}

const RISK_STYLE: Record<AssetLifecycleRiskLevel, { label: string; className: string }> = {
  OPTIMO: { label: 'Óptimo', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  VIGILANCIA: { label: 'En vigilancia', className: 'bg-sky-50 text-sky-800 border-sky-200' },
  PREVENTIVO_PROXIMO: {
    label: 'Preventivo próximo',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  REEMPLAZO_INMINENTE: {
    label: 'Reemplazo urgente',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

const ASSET_FIELD_LABEL_ES: Record<string, string> = {
  id_activo: 'ID Activo',
  descripcion: 'Descripción',
  tipo_activo: 'Categoría ESD',
  id_planta: 'Planta',
  id_area: 'Área EPA',
  org_node_id: 'Nodo Organizacional',
  org_node_path: 'Ubicación / Cuadrante',
  estado: 'Estado',
  frecuencia_dias: 'Frecuencia de verificación (días)',
  id_formulario_default: 'Protocolo asignado',
  coord_x: 'Coordenada X (%)',
  coord_y: 'Coordenada Y (%)',
  custom_attributes: 'Atributos adicionales',
};

type LifecycleTab = 'historial' | 'cambios' | 'ficha';
type HistoryCategory = 'ALL' | 'AUDITORIA' | 'CAMBIO_FICHA' | 'MANTENIMIENTO' | 'HALLAZGO' | 'CALIBRACION';

interface UnifiedAssetRecord {
  id: string;
  date: string;
  category: Exclude<HistoryCategory, 'ALL'>;
  badgeLabel: string;
  badgeClass: string;
  dotClass: string;
  title: string;
  detail: string;
  actor?: string;
  reading?: string;
  highlights?: string[];
  comparePair?: { fromCode: string; toCode: string };
}

function formatShortDate(raw?: string | null): string {
  const txt = String(raw || '').trim();
  if (!txt) return '—';
  return txt.slice(0, 10);
}

function formatRecordPointShort(rev: RevisionRecordDto, idx: number, total: number): string {
  const date = formatShortDate(rev.changed_at);
  if (idx === 0) return `Alta inicial (${date})`;
  if (idx === total - 1) return `Actual (${date})`;
  return `Cambio #${idx} (${date})`;
}

function formatFieldLabel(key: string): string {
  if (ASSET_FIELD_LABEL_ES[key]) return ASSET_FIELD_LABEL_ES[key];
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatSnapshotValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Sí' : 'No';
  if (typeof val === 'number' || typeof val === 'string') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export const AssetLifecycleDrawer: React.FC<AssetLifecycleDrawerProps> = ({
  assetId,
  onClose,
}) => {
  const { repositories } = useEnterpriseContext();
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<AssetLifecycleProfileDto | null>(null);
  const [history, setHistory] = useState<EntityRevisionHistoryResponse | null>(null);
  const [activeTab, setActiveTab] = useState<LifecycleTab>('historial');
  const [categoryFilter, setCategoryFilter] = useState<HistoryCategory>('ALL');
  const [fromCode, setFromCode] = useState<string>('');
  const [toCode, setToCode] = useState<string>('');
  const [activeDiff, setActiveDiff] = useState<RevisionDiffResultDto | null>(null);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [scheduling, setScheduling] = useState(false);

  const fetchAssetData = async (id: string) => {
    setLoading(true);
    try {
      const [profRes, histRes] = await Promise.all([
        repositories.assets.getLifecycleProfile(id),
        repositories.revisions.getEntityHistory('ASSET', id).catch(() => null),
      ]);

      if (profRes?.success && profRes.profile) {
        setProfile(profRes.profile);
      } else {
        setProfile(null);
      }

      if (histRes?.success) {
        setHistory(histRes);
        setActiveDiff(histRes.latest_diff || null);
        const revs = [...(histRes.revisions || [])].sort(
          (a, b) => a.revision_number - b.revision_number
        );
        if (revs.length >= 2) {
          setFromCode(revs[revs.length - 2].revision_code);
          setToCode(revs[revs.length - 1].revision_code);
        } else if (revs.length === 1) {
          setFromCode(revs[0].revision_code);
          setToCode(revs[0].revision_code);
        } else {
          setFromCode('');
          setToCode('');
        }
      } else {
        setHistory(null);
        setActiveDiff(null);
      }
    } catch (err: unknown) {
      toast.error('Error al cargar la Hoja de Vida del activo', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (assetId) {
      setActiveTab('historial');
      setCategoryFilter('ALL');
      void fetchAssetData(assetId);
    } else {
      setProfile(null);
      setHistory(null);
      setActiveDiff(null);
    }
  }, [assetId]);

  const orderedRevisions = useMemo(
    () =>
      [...(history?.revisions || [])].sort((a, b) => a.revision_number - b.revision_number),
    [history]
  );

  const revisionLabelByCode = useMemo(() => {
    const map = new Map<string, string>();
    orderedRevisions.forEach((rev, idx) => {
      map.set(rev.revision_code, formatRecordPointShort(rev, idx, orderedRevisions.length));
    });
    return map;
  }, [orderedRevisions]);

  const revisionOptions = useMemo(
    () =>
      orderedRevisions.map((rev, idx) => {
        const shortLbl = formatRecordPointShort(rev, idx, orderedRevisions.length);
        const reasonSnippet =
          rev.change_reason && rev.change_reason.length > 48
            ? `${rev.change_reason.slice(0, 48)}…`
            : rev.change_reason;
        return {
          value: rev.revision_code,
          label: reasonSnippet ? `${shortLbl} · ${reasonSnippet}` : shortLbl,
        };
      }),
    [orderedRevisions]
  );

  const unifiedRecords = useMemo<UnifiedAssetRecord[]>(() => {
    if (!profile) return [];
    const items: UnifiedAssetRecord[] = [];

    // 1. Eventos operativos del activo (Auditorías, CAPAs, Preventivos, Hallazgos)
    for (const ev of profile.timeline || []) {
      if (ev.tipo === 'AUDITORIA') {
        items.push({
          id: ev.id,
          date: ev.fecha,
          category: 'AUDITORIA',
          badgeLabel: 'Auditoría ESD',
          badgeClass:
            ev.severity === 'CRITICAL'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200',
          dotClass: ev.severity === 'CRITICAL' ? 'bg-rose-500' : 'bg-emerald-500',
          title: ev.titulo,
          detail: ev.detalle,
          actor: ev.actor,
          reading:
            typeof ev.lectura_log10 === 'number'
              ? `10^${ev.lectura_log10.toFixed(1)} Ω`
              : undefined,
        });
      } else if (ev.tipo === 'CAPA_ABIERTO' || ev.tipo === 'CAPA_CERRADO') {
        items.push({
          id: ev.id,
          date: ev.fecha,
          category: 'MANTENIMIENTO',
          badgeLabel: ev.tipo === 'CAPA_CERRADO' ? 'CAPA Cerrado' : 'CAPA Abierto',
          badgeClass:
            ev.tipo === 'CAPA_CERRADO'
              ? 'bg-sky-50 text-[#0F4C81] border-sky-200'
              : 'bg-rose-50 text-rose-800 border-rose-200',
          dotClass: ev.tipo === 'CAPA_CERRADO' ? 'bg-sky-500' : 'bg-rose-500',
          title: ev.titulo,
          detail: ev.detalle,
          actor: ev.actor,
          reading:
            typeof ev.lectura_log10 === 'number'
              ? `10^${ev.lectura_log10.toFixed(1)} Ω`
              : undefined,
        });
      } else if (ev.tipo === 'PREVENTIVO') {
        items.push({
          id: ev.id,
          date: ev.fecha,
          category: 'MANTENIMIENTO',
          badgeLabel: 'Preventivo',
          badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
          dotClass: ev.severity === 'OK' ? 'bg-emerald-500' : 'bg-amber-500',
          title: ev.titulo,
          detail: ev.detalle,
          actor: ev.actor,
        });
      } else {
        items.push({
          id: ev.id,
          date: ev.fecha,
          category: 'HALLAZGO',
          badgeLabel: 'Hallazgo QR',
          badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
          dotClass: ev.severity === 'OK' ? 'bg-emerald-500' : 'bg-amber-500',
          title: ev.titulo,
          detail: ev.detalle,
          actor: ev.actor,
        });
      }
    }

    // 2. Calibraciones vinculadas (si existen y no están ya en el timeline operativo)
    const calibrations = (history?.storytelling?.integrated_events || []).filter(
      (ev) => ev.kind === 'CALIBRATION'
    );
    for (const cal of calibrations) {
      items.push({
        id: `CAL-${cal.event_id}`,
        date: cal.date,
        category: 'CALIBRACION',
        badgeLabel: 'Calibración',
        badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        dotClass: 'bg-indigo-500',
        title: cal.title,
        detail: cal.detail,
        actor: cal.actor,
      });
    }

    // 3. Registros de ficha del activo (Alta inicial y actualizaciones, sin etiquetas "Rev A/B/C")
    const chapterByCode = new Map(
      (history?.storytelling?.chronological_chapters || []).map((c) => [c.revision_code, c])
    );
    orderedRevisions.forEach((rev, idx) => {
      const isInitial = idx === 0;
      const chapter = chapterByCode.get(rev.revision_code);
      const rawHighlights = (chapter?.highlights || []).filter(
        (hl) => hl && hl !== rev.change_reason
      );

      items.push({
        id: `FICHA-${rev.revision_id}`,
        date: rev.changed_at,
        category: 'CAMBIO_FICHA',
        badgeLabel: isInitial ? 'Alta del activo' : 'Cambio en ficha',
        badgeClass: isInitial
          ? 'bg-slate-100 text-slate-700 border-slate-300'
          : 'bg-indigo-50 text-indigo-800 border-indigo-200',
        dotClass: isInitial ? 'bg-slate-500' : 'bg-indigo-500',
        title: isInitial
          ? 'Alta inicial del activo'
          : rev.change_reason || 'Actualización de datos del activo',
        detail: isInitial
          ? rev.change_reason || 'Registro inicial de la estación en el sistema.'
          : rev.diff_summary || 'Se actualizaron atributos del equipo.',
        actor: rev.actor_email,
        highlights: isInitial ? undefined : rawHighlights,
        comparePair:
          idx > 0
            ? {
                fromCode: orderedRevisions[idx - 1].revision_code,
                toCode: rev.revision_code,
              }
            : undefined,
      });
    });

    items.sort((a, b) => (Date.parse(b.date || '') || 0) - (Date.parse(a.date || '') || 0));
    return items;
  }, [profile, history, orderedRevisions]);

  const filteredRecords = useMemo(() => {
    if (categoryFilter === 'ALL') return unifiedRecords;
    return unifiedRecords.filter((r) => r.category === categoryFilter);
  }, [unifiedRecords, categoryFilter]);

  const categoryCounts = useMemo(() => {
    const counts: Record<HistoryCategory, number> = {
      ALL: unifiedRecords.length,
      AUDITORIA: 0,
      CAMBIO_FICHA: 0,
      MANTENIMIENTO: 0,
      HALLAZGO: 0,
      CALIBRACION: 0,
    };
    for (const r of unifiedRecords) {
      counts[r.category] += 1;
    }
    return counts;
  }, [unifiedRecords]);

  const fichaUpdatesCount = Math.max(0, orderedRevisions.length - 1);

  const currentSnapshotEntries = useMemo(() => {
    const latest = orderedRevisions[orderedRevisions.length - 1];
    const snap = latest?.snapshot_json;
    if (!snap || typeof snap !== 'object') return [];
    return Object.entries(snap)
      .filter(([, val]) => val !== null && val !== undefined && val !== '')
      .map(([key, val]) => ({
        key,
        label: formatFieldLabel(key),
        value: formatSnapshotValue(val),
      }));
  }, [orderedRevisions]);

  const handleCompare = async (nextFrom: string, nextTo: string) => {
    setFromCode(nextFrom);
    setToCode(nextTo);
    if (!assetId || !nextFrom || !nextTo) return;
    setLoadingDiff(true);
    try {
      const res = await repositories.revisions.compareRevisions('ASSET', assetId, nextFrom, nextTo);
      if (res?.success && res.diff) {
        setActiveDiff(res.diff);
      }
    } finally {
      setLoadingDiff(false);
    }
  };

  const handleInspectChange = (pair: { fromCode: string; toCode: string }) => {
    setActiveTab('cambios');
    void handleCompare(pair.fromCode, pair.toCode);
  };

  const handleSchedulePreventive = async () => {
    if (!profile) return;
    setScheduling(true);
    try {
      const res = await repositories.assets.schedulePreventiveOrder({
        id_activo: profile.id_activo,
        componente_objetivo: profile.componente_critico_top || 'VERIFICACION_GENERAL_EPA',
        motivo_predictivo:
          profile.alerta_preventiva_sugerida ||
          `Mantenimiento preventivo (${profile.rul_dias_estimados ?? 'N/D'} d) para ${profile.descripcion}`,
      });
      if (res?.success && res.order) {
        toast.success(`Orden preventiva ${res.order.id_orden} programada`);
        await fetchAssetData(profile.id_activo);
      } else {
        throw new Error(res?.error || 'No se pudo programar la orden preventiva.');
      }
    } catch (err: unknown) {
      toast.error('Error al programar preventivo', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setScheduling(false);
    }
  };

  const handleExportReport = async (format: OperationalExportFormat) => {
    if (!profile) return;
    const rows =
      unifiedRecords.length > 0
        ? unifiedRecords.map((rec) => [
            formatShortDate(rec.date),
            rec.badgeLabel,
            rec.title,
            rec.reading ? `${rec.detail} (Lectura: ${rec.reading})` : rec.detail,
            rec.actor || 'Sistema',
          ])
        : [
            [
              formatShortDate(profile.calculado_en),
              'Resumen',
              profile.descripcion,
              `Estado ${profile.estado_operativo} · Cumplimiento ${profile.tasa_cumplimiento_pct}%`,
              'Sistema',
            ],
          ];

    try {
      const res = await exportTabularDatasetReport(format, {
        filePrefix: `Hoja_de_Vida_${profile.id_activo}`,
        title: `Hoja de Vida del Activo · ${profile.descripcion} (${profile.id_activo})`,
        filterSummary: `${profile.nombre_planta || profile.id_planta} · ${profile.nombre_area || profile.id_area} · Estado: ${profile.estado_operativo} · Salud: ${RISK_STYLE[profile.riesgo_vida_util].label}`,
        generatedAt: new Date().toLocaleString('es-MX'),
        columns: ['Fecha', 'Tipo de Registro', 'Evento', 'Detalle / Resultado', 'Responsable'],
        rows,
        kpis: [
          { label: 'Cumplimiento', value: `${profile.tasa_cumplimiento_pct}%`, accent: 'emerald' },
          {
            label: 'Vida Útil',
            value:
              profile.rul_dias_estimados !== null ? `${profile.rul_dias_estimados} días` : 'Estable',
            accent: 'blue',
          },
          {
            label: 'MTBF',
            value: profile.mtbf_dias !== null ? `${profile.mtbf_dias} días` : 'Sin fallas',
            accent: 'indigo',
          },
          { label: 'Auditorías', value: profile.total_auditorias, accent: 'slate' },
          {
            label: 'Fallas CAPA',
            value: profile.total_fallas_capa,
            accent: profile.total_fallas_capa > 0 ? 'rose' : 'emerald',
          },
          { label: 'Registros', value: unifiedRecords.length, accent: 'amber' },
        ],
      });
      if (!res.requiresGoogleSetup) {
        toast.success(`Reporte ${res.fileName} generado`, { description: res.hint });
      }
    } catch (err: unknown) {
      toast.error('No se pudo exportar el reporte', {
        description: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const firstRecordDate = orderedRevisions[0]?.changed_at
    ? formatShortDate(orderedRevisions[0].changed_at)
    : null;
  const lastUpdateDate =
    orderedRevisions.length > 1
      ? formatShortDate(orderedRevisions[orderedRevisions.length - 1].changed_at)
      : null;

  const slopeIsStable = profile ? Math.abs(profile.tasa_deriva_log10_dia) < 0.0005 : true;

  return (
    <DrawerDialog
      open={Boolean(assetId)}
      onClose={onClose}
      widthClassName="max-w-3xl"
      title={
        <span className="inline-flex items-center gap-2">
          <BrandIcon name="activity" size={16} className="text-[var(--token-brand-primary)]" />
          <span>Hoja de Vida del Activo {assetId ? `(${assetId})` : ''}</span>
        </span>
      }
      subtitle={
        profile
          ? `${profile.descripcion} · ${profile.nombre_area || profile.id_area} (${profile.nombre_planta || profile.id_planta})`
          : 'Historial completo de registros, auditorías y cambios del activo'
      }
    >
      {loading ? (
        <div className="py-12 text-center text-xs text-[var(--token-text-muted)]">
          Cargando registros e historial del activo...
        </div>
      ) : !profile ? (
        <div className="py-12 text-center text-xs text-[var(--token-text-muted)]">
          No se encontró información de Hoja de Vida para este activo.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Barra superior: Estado del activo + Exportar Reporte */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                  RISK_STYLE[profile.riesgo_vida_util].className
                }`}
              >
                Salud: {RISK_STYLE[profile.riesgo_vida_util].label}
              </span>
              <span className="px-2.5 py-0.5 rounded-full border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] text-[11px] font-semibold text-[var(--token-text-secondary)]">
                Estado: {profile.estado_operativo}
              </span>
              <span className="px-2.5 py-0.5 rounded-full border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] text-[11px] font-semibold text-[var(--token-text-secondary)]">
                Cumplimiento: {profile.tasa_cumplimiento_pct}%
              </span>
            </div>

            <AnchoredPopover
              className="w-72"
              renderTrigger={(triggerProps) => (
                <button
                  type="button"
                  {...triggerProps}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0c3c66] text-white text-xs font-bold cursor-pointer shadow-xs transition-colors shrink-0"
                >
                  <BrandIcon name="download" size={13} />
                  <span>Exportar Reporte</span>
                  <BrandIcon name="chevronDown" size={11} />
                </button>
              )}
            >
              {(closePopover) => (
                <ReportExportMenuContent
                  countLabel={`Hoja de Vida · ${profile.id_activo}`}
                  subtitle={`${unifiedRecords.length} registro(s) en el historial`}
                  onSelectFormat={(fmt) => {
                    closePopover();
                    void handleExportReport(fmt);
                  }}
                />
              )}
            </AnchoredPopover>
          </div>

          {/* 4 Indicadores clave en lenguaje sencillo */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <Card className="p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--token-text-muted)]">
                Vida Útil Estimada
              </span>
              <span className="text-lg font-extrabold text-[var(--token-text-primary)]">
                {profile.rul_dias_estimados !== null ? `${profile.rul_dias_estimados} d` : 'Estable'}
              </span>
              <span className="block text-[10px] text-[var(--token-text-muted)]">
                {profile.rul_dias_estimados !== null
                  ? 'Días antes de requerir acción'
                  : 'Sin señales de desgaste'}
              </span>
            </Card>

            <Card className="p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--token-text-muted)]">
                Confiabilidad (MTBF)
              </span>
              <span className="text-lg font-extrabold text-[var(--token-text-primary)]">
                {profile.mtbf_dias !== null ? `${profile.mtbf_dias} d` : 'Sin fallas'}
              </span>
              <span className="block text-[10px] text-[var(--token-text-muted)]">
                {profile.total_fallas_capa} falla{profile.total_fallas_capa === 1 ? '' : 's'} CAPA
              </span>
            </Card>

            <Card className="p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--token-text-muted)]">
                Tendencia de Lectura
              </span>
              <span className="text-lg font-extrabold text-[var(--token-text-primary)]">
                {slopeIsStable
                  ? 'Estable'
                  : `${profile.tasa_deriva_log10_dia >= 0 ? '+' : ''}${profile.tasa_deriva_log10_dia.toFixed(4)}`}
              </span>
              <span className="block text-[10px] text-[var(--token-text-muted)]">
                Límite norma: 10^{profile.umbral_norma_log10} Ω
              </span>
            </Card>

            <Card className="p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--token-text-muted)]">
                Registros Totales
              </span>
              <span className="text-lg font-extrabold text-[var(--token-text-primary)]">
                {unifiedRecords.length}
              </span>
              <span className="block text-[10px] text-[var(--token-text-muted)]">
                {profile.total_auditorias} auditoría{profile.total_auditorias === 1 ? '' : 's'} ·{' '}
                {fichaUpdatesCount} cambio{fichaUpdatesCount === 1 ? '' : 's'}
              </span>
            </Card>
          </div>

          {/* Alerta Predictiva (si aplica) */}
          {profile.alerta_preventiva_sugerida && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs text-amber-950">
                <div className="font-extrabold flex items-center gap-1.5">
                  <BrandIcon name="alert" size={14} className="text-amber-700" />
                  <span>Mantenimiento Preventivo Sugerido</span>
                </div>
                <p className="text-[11px] text-amber-900">{profile.alerta_preventiva_sugerida}</p>
              </div>
              <button
                type="button"
                disabled={scheduling}
                onClick={handleSchedulePreventive}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
              >
                {scheduling ? 'Programando...' : 'Programar Preventivo'}
              </button>
            </div>
          )}

          {/* Navegación principal por pestañas claras */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--token-border-subtle)] pb-2.5">
            <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 border border-slate-200 text-xs font-bold gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('historial')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition ${
                  activeTab === 'historial'
                    ? 'bg-[#0F4C81] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                Historial del Activo ({unifiedRecords.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('cambios')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition ${
                  activeTab === 'cambios'
                    ? 'bg-[#0F4C81] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                Comparar Cambios ({fichaUpdatesCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ficha')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition ${
                  activeTab === 'ficha'
                    ? 'bg-[#0F4C81] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                Ficha y Mantenimiento
              </button>
            </div>

            {history && (
              <span
                title={
                  history.chain_verified
                    ? 'Integridad verificada con huella criptográfica SHA-256 sin alteraciones'
                    : `Se detectó una alteración en el registro ${history.broken_at_revision || ''}`
                }
                className={`px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 ${
                  history.chain_verified
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                <BrandIcon name={history.chain_verified ? 'shieldCheck' : 'alert'} size={12} />
                <span>{history.chain_verified ? 'Historial íntegro' : 'Revisar integridad'}</span>
              </span>
            )}
          </div>

          {/* ================================================================
              PESTAÑA 1: HISTORIAL UNIFICADO DEL ACTIVO
              ================================================================ */}
          {activeTab === 'historial' && (
            <div className="space-y-3.5">
              {/* Resumen ejecutivo breve en lenguaje natural */}
              <div className="rounded-xl border border-sky-200/80 bg-sky-50/50 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                {firstRecordDate ? (
                  <>
                    Alta registrada el <strong className="text-slate-900">{firstRecordDate}</strong>
                    {lastUpdateDate ? (
                      <>
                        {' '}
                        · Último cambio en ficha el{' '}
                        <strong className="text-slate-900">{lastUpdateDate}</strong>
                      </>
                    ) : null}
                    . Cuenta con{' '}
                    <strong className="text-slate-900">
                      {profile.total_auditorias} auditoría{profile.total_auditorias === 1 ? '' : 's'}
                    </strong>
                    ,{' '}
                    <strong className="text-slate-900">
                      {fichaUpdatesCount} cambio{fichaUpdatesCount === 1 ? '' : 's'} de datos
                    </strong>{' '}
                    y{' '}
                    <strong className="text-slate-900">
                      {profile.total_fallas_capa} evento{profile.total_fallas_capa === 1 ? '' : 's'}{' '}
                      CAPA
                    </strong>
                    .
                  </>
                ) : (
                  <>
                    Expediente cronológico consolidado con{' '}
                    <strong className="text-slate-900">{unifiedRecords.length} registro(s)</strong>{' '}
                    de actividad del activo.
                  </>
                )}
              </div>

              {/* Filtros rápidos por tipo de registro */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {(
                  [
                    ['ALL', 'Todos', categoryCounts.ALL],
                    ['AUDITORIA', 'Auditorías', categoryCounts.AUDITORIA],
                    ['CAMBIO_FICHA', 'Cambios en ficha', categoryCounts.CAMBIO_FICHA],
                    ['MANTENIMIENTO', 'Mantenimiento / CAPA', categoryCounts.MANTENIMIENTO],
                    ...(categoryCounts.HALLAZGO > 0
                      ? ([['HALLAZGO', 'Hallazgos QR', categoryCounts.HALLAZGO]] as const)
                      : []),
                    ...(categoryCounts.CALIBRACION > 0
                      ? ([['CALIBRACION', 'Calibraciones', categoryCounts.CALIBRACION]] as const)
                      : []),
                  ] as ReadonlyArray<readonly [HistoryCategory, string, number]>
                ).map(([cat, label, count]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-full border font-semibold cursor-pointer transition ${
                      categoryFilter === cat
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {label} ({count})
                  </button>
                ))}
              </div>

              {/* Línea de tiempo única, limpia y cronológica */}
              <Card className="p-4">
                {filteredRecords.length === 0 ? (
                  <p className="text-xs text-center py-6 text-[var(--token-text-muted)]">
                    No hay registros en esta categoría todavía.
                  </p>
                ) : (
                  <ol className="space-y-4 border-l-2 border-slate-200 pl-4">
                    {filteredRecords.map((rec) => (
                      <li key={rec.id} className="relative text-xs">
                        <span
                          className={`absolute -left-[22px] top-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${rec.dotClass}`}
                        />
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${rec.badgeClass}`}
                            >
                              {rec.badgeLabel}
                            </span>
                            <span className="font-bold text-slate-900">{rec.title}</span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-500 shrink-0">
                            {formatShortDate(rec.date)}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                          {rec.detail}
                        </p>

                        {rec.highlights && rec.highlights.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {rec.highlights.map((hl, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 font-mono text-[10px] text-slate-700"
                              >
                                {hl}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5">
                          <div className="text-[10px] text-slate-500">
                            {rec.actor ? `Responsable: ${rec.actor}` : ''}
                            {rec.actor && rec.reading ? ' · ' : ''}
                            {rec.reading ? `Lectura: ${rec.reading}` : ''}
                          </div>

                          {rec.comparePair && (
                            <button
                              type="button"
                              onClick={() => handleInspectChange(rec.comparePair!)}
                              className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer inline-flex items-center gap-1"
                            >
                              <span>Ver qué cambió</span>
                              <BrandIcon name="chevronRight" size={11} />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
            </div>
          )}

          {/* ================================================================
              PESTAÑA 2: COMPARAR CAMBIOS (DIFF SIN "REV A/B/C")
              ================================================================ */}
          {activeTab === 'cambios' && (
            <div className="space-y-3">
              {orderedRevisions.length < 2 ? (
                <Card className="p-6 text-center space-y-1.5">
                  <div className="text-xs font-bold text-slate-800">
                    Este activo aún no tiene modificaciones posteriores a su alta
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Cuando se edite algún dato del equipo (ubicación, frecuencia, protocolo o estado),
                    aquí podrás comparar exactamente qué cambió antes y después.
                  </p>
                </Card>
              ) : (
                <>
                  <Card className="p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        Elige dos fechas del historial para comparar
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            void handleCompare(
                              orderedRevisions[orderedRevisions.length - 2].revision_code,
                              orderedRevisions[orderedRevisions.length - 1].revision_code
                            )
                          }
                          className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                        >
                          Último cambio
                        </button>
                        {orderedRevisions.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCompare(
                                orderedRevisions[0].revision_code,
                                orderedRevisions[orderedRevisions.length - 1].revision_code
                              )
                            }
                            className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                          >
                            Alta inicial vs. Actual
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Estado anterior (Antes)
                        </label>
                        <EnterpriseSelect
                          searchable={false}
                          value={fromCode}
                          onChange={(v) => void handleCompare(v, toCode)}
                          options={revisionOptions}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Estado posterior (Después)
                        </label>
                        <EnterpriseSelect
                          searchable={false}
                          value={toCode}
                          onChange={(v) => void handleCompare(fromCode, v)}
                          options={revisionOptions}
                        />
                      </div>
                    </div>
                  </Card>

                  {loadingDiff ? (
                    <Card className="p-6 text-center text-xs text-slate-500">
                      Comparando cambios campo por campo...
                    </Card>
                  ) : (
                    <RevisionDiffViewer
                      diff={activeDiff}
                      fromLabel={revisionLabelByCode.get(fromCode) || fromCode}
                      toLabel={revisionLabelByCode.get(toCode) || toCode}
                    />
                  )}
                </>
              )}
            </div>
          )}

          {/* ================================================================
              PESTAÑA 3: FICHA ACTUAL Y MANTENIMIENTO
              ================================================================ */}
          {activeTab === 'ficha' && (
            <div className="space-y-3.5">
              {/* Ficha actual del activo */}
              <Card className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Datos Vigentes del Activo
                  </h4>
                  {lastUpdateDate && (
                    <span className="text-[10px] text-slate-500">
                      Actualizado el {lastUpdateDate}
                    </span>
                  )}
                </div>

                {currentSnapshotEntries.length === 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2">
                      <div className="text-[10px] text-slate-500">Descripción</div>
                      <div className="font-semibold text-slate-900">{profile.descripcion}</div>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2">
                      <div className="text-[10px] text-slate-500">Categoría ESD</div>
                      <div className="font-semibold text-slate-900">{profile.tipo_activo}</div>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2">
                      <div className="text-[10px] text-slate-500">Planta</div>
                      <div className="font-semibold text-slate-900">
                        {profile.nombre_planta || profile.id_planta}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2">
                      <div className="text-[10px] text-slate-500">Área EPA</div>
                      <div className="font-semibold text-slate-900">
                        {profile.nombre_area || profile.id_area}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {currentSnapshotEntries.map((entry) => (
                      <div
                        key={entry.key}
                        className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2"
                      >
                        <div className="text-[10px] text-slate-500">{entry.label}</div>
                        <div className="font-semibold text-slate-900 break-words">
                          {entry.value}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Desglose de fallas por componente (MTBF) */}
              <Card className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Fallas por Componente (CAPA / MTBF)
                  </h4>
                  <button
                    type="button"
                    disabled={scheduling}
                    onClick={handleSchedulePreventive}
                    className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {scheduling ? 'Programando...' : '+ Programar preventivo manual'}
                  </button>
                </div>

                {profile.componentes_mtbf.length === 0 ? (
                  <p className="text-xs text-[var(--token-text-muted)]">
                    Sin fallas ni intervenciones CAPA registradas en este equipo.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--token-border-subtle)] text-xs">
                    {profile.componentes_mtbf.map((comp) => (
                      <div
                        key={comp.componente}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono font-bold text-[var(--token-text-primary)]">
                            {comp.componente}
                          </span>
                          {comp.ultima_intervencion && (
                            <span className="ml-2 text-[11px] text-[var(--token-text-muted)]">
                              Última: {comp.ultima_intervencion}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px]">
                          <span className="text-rose-700 font-bold">{comp.total_fallas} fallas</span>
                          <span className="px-2 py-0.5 rounded bg-[var(--token-surface-subtle)] border border-[var(--token-border-subtle)] font-bold">
                            MTBF: {comp.mtbf_dias !== null ? `${comp.mtbf_dias} d` : '1 evento'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Órdenes Preventivas Activas */}
              <Card className="p-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Órdenes Preventivas Programadas ({profile.ordenes_preventivas.length})
                </h4>
                {profile.ordenes_preventivas.length === 0 ? (
                  <p className="text-xs text-[var(--token-text-muted)]">
                    No hay órdenes preventivas programadas para este equipo.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {profile.ordenes_preventivas.map((ord) => (
                      <div
                        key={ord.id_orden}
                        className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-3 py-2 text-xs flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-[var(--token-text-primary)]">
                            {ord.id_orden} · {ord.componente_objetivo}
                          </div>
                          <div className="text-[11px] text-[var(--token-text-muted)]">
                            {ord.motivo_predictivo}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-800 shrink-0">
                          {ord.estado} · {formatShortDate(ord.fecha_programada)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}
        </div>
      )}
    </DrawerDialog>
  );
};
