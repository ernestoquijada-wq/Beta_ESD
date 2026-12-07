import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  EntityRevisionHistoryResponse,
  RevisionDiffResultDto,
  RevisionEntityType,
  RevisionRecordDto,
} from '../../../core/types/domain';
import {
  exportTabularDatasetReport,
  type OperationalExportFormat,
} from '../../utils/multiFormatReportExporter';
import { AnchoredPopover, BrandIcon, Card, DrawerDialog } from '../EnterpriseDesignSystem';
import { EnterpriseSelect } from '../EnterpriseSelect';
import { ReportExportMenuContent } from '../ReportExportMenuContent';
import { RevisionDiffViewer } from './RevisionDiffViewer';

export interface RevisionHistoryPanelProps {
  entityType: RevisionEntityType;
  entityId: string;
  entityLabel?: string;
  fallbackSnapshot?: Record<string, unknown>;
  compact?: boolean;
}

const EVENT_STYLE: Record<'AUDIT' | 'CALIBRATION' | 'CAPA', { pill: string; label: string }> = {
  AUDIT: { pill: 'bg-sky-50 text-[#0F4C81] border-sky-200', label: 'Auditoría' },
  CALIBRATION: { pill: 'bg-indigo-50 text-indigo-800 border-indigo-200', label: 'Calibración' },
  CAPA: { pill: 'bg-rose-50 text-rose-800 border-rose-200', label: 'CAPA' },
};

function formatChangePointLabel(rev: RevisionRecordDto, idx: number, total: number): string {
  const date = String(rev.changed_at || '').slice(0, 10) || '—';
  if (idx === 0) return `Alta inicial (${date})`;
  if (idx === total - 1) return `Actual (${date})`;
  return `Cambio #${idx} (${date})`;
}

/**
 * Panel transversal de Historial de Cambios:
 * - Historial cronológico legible por fecha y motivo (sin códigos confusos Rev A/B/C)
 * - Comparador campo por campo (muestra solo cambios por defecto con opción de ver sin cambios)
 * - Exportación multi-formato del historial
 */
export const RevisionHistoryPanel: React.FC<RevisionHistoryPanelProps> = ({
  entityType,
  entityId,
  entityLabel,
  fallbackSnapshot,
  compact = false,
}) => {
  const { repositories } = useEnterpriseContext();
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<EntityRevisionHistoryResponse | null>(null);
  const [activeTab, setActiveTab] = useState<'timeline' | 'diff'>('timeline');
  const [fromRev, setFromRev] = useState<string>('');
  const [toRev, setToRev] = useState<string>('');
  const [activeDiff, setActiveDiff] = useState<RevisionDiffResultDto | null>(null);
  const [loadingDiff, setLoadingDiff] = useState(false);

  const loadHistory = async () => {
    if (!entityId) return;
    setLoading(true);
    try {
      const res = await repositories.revisions.getEntityHistory(entityType, entityId, {
        entityLabel,
        fallbackSnapshot,
      });
      if (res?.success) {
        setHistory(res);
        setActiveDiff(res.latest_diff || null);
        const revs = [...(res.revisions || [])].sort(
          (a, b) => a.revision_number - b.revision_number
        );
        if (revs.length >= 2) {
          setFromRev(revs[revs.length - 2].revision_code);
          setToRev(revs[revs.length - 1].revision_code);
        } else if (revs.length === 1) {
          setFromRev(revs[0].revision_code);
          setToRev(revs[0].revision_code);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, [entityType, entityId]);

  const orderedRevisions = useMemo(
    () =>
      [...(history?.revisions || [])].sort((a, b) => a.revision_number - b.revision_number),
    [history]
  );

  const labelByCode = useMemo(() => {
    const map = new Map<string, string>();
    orderedRevisions.forEach((rev, idx) => {
      map.set(rev.revision_code, formatChangePointLabel(rev, idx, orderedRevisions.length));
    });
    return map;
  }, [orderedRevisions]);

  const revisionOptions = useMemo(
    () =>
      orderedRevisions.map((r, idx) => {
        const base = formatChangePointLabel(r, idx, orderedRevisions.length);
        const reason =
          r.change_reason && r.change_reason.length > 48
            ? `${r.change_reason.slice(0, 48)}…`
            : r.change_reason;
        return {
          value: r.revision_code,
          label: reason ? `${base} · ${reason}` : base,
        };
      }),
    [orderedRevisions]
  );

  const chapterByCode = useMemo(
    () =>
      new Map(
        (history?.storytelling?.chronological_chapters || []).map((c) => [c.revision_code, c])
      ),
    [history]
  );

  const handleCompare = async (nextFrom: string, nextTo: string) => {
    setFromRev(nextFrom);
    setToRev(nextTo);
    if (!nextFrom || !nextTo) return;
    setLoadingDiff(true);
    try {
      const res = await repositories.revisions.compareRevisions(entityType, entityId, nextFrom, nextTo);
      if (res?.success && res.diff) {
        setActiveDiff(res.diff);
      }
    } finally {
      setLoadingDiff(false);
    }
  };

  const handleExportReport = async (fmt: OperationalExportFormat) => {
    if (!history) return;
    const rows = orderedRevisions.map((r, idx) => [
      formatChangePointLabel(r, idx, orderedRevisions.length),
      r.changed_at.slice(0, 19).replace('T', ' '),
      r.actor_email,
      r.change_reason,
      r.diff_summary,
    ]);
    const res = await exportTabularDatasetReport(fmt, {
      filePrefix: `Historial_${entityType}_${entityId}`,
      title: `Historial de Cambios · ${history.entity_label} (${entityId})`,
      filterSummary: `${orderedRevisions.length} registro(s) en historial · Integridad ${history.chain_verified ? 'Verificada' : 'En alerta'}`,
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: ['Registro', 'Fecha', 'Responsable', 'Motivo', 'Detalle de Cambios'],
      rows,
      kpis: [
        { label: 'Total Registros', value: orderedRevisions.length, accent: 'blue' },
        {
          label: 'Modificaciones',
          value: Math.max(0, orderedRevisions.length - 1),
          accent: 'indigo',
        },
        {
          label: 'Integridad',
          value: history.chain_verified ? 'Verificada' : 'Alerta',
          accent: history.chain_verified ? 'emerald' : 'rose',
        },
        {
          label: 'Eventos Operativos',
          value: history.storytelling?.integrated_events.length || 0,
          accent: 'amber',
        },
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ${res.fileName} generado`, { description: res.hint });
    }
  };

  if (loading) {
    return (
      <Card className="p-6 text-center text-xs text-slate-500">
        Cargando historial de cambios...
      </Card>
    );
  }

  if (!history || orderedRevisions.length === 0) {
    return (
      <Card className="p-6 text-center text-xs text-slate-500">
        No existen registros de historial aún para {entityLabel || entityId}.
      </Card>
    );
  }

  const story = history.storytelling;
  const changesCount = Math.max(0, orderedRevisions.length - 1);

  return (
    <div className="space-y-4 text-xs">
      {/* Cabecera de estado + pestañas + exportar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 font-bold text-[11px]">
            <button
              type="button"
              onClick={() => setActiveTab('timeline')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                activeTab === 'timeline' ? 'bg-[#0F4C81] text-white' : 'text-slate-700 hover:bg-white'
              }`}
            >
              Historial ({orderedRevisions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('diff')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                activeTab === 'diff' ? 'bg-[#0F4C81] text-white' : 'text-slate-700 hover:bg-white'
              }`}
            >
              Comparar Cambios ({changesCount})
            </button>
          </div>

          <span
            title={
              history.chain_verified
                ? 'Integridad criptográfica SHA-256 verificada sin alteraciones'
                : `Inconsistencia detectada en ${history.broken_at_revision || 'registro'}`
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
        </div>

        {!compact && (
          <AnchoredPopover
            className="w-72"
            renderTrigger={(triggerProps) => (
              <button
                type="button"
                {...triggerProps}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0c3c66] text-white text-[11px] font-bold cursor-pointer shadow-xs transition-colors shrink-0"
              >
                <BrandIcon name="download" size={12} />
                <span>Exportar Reporte</span>
                <BrandIcon name="chevronDown" size={11} />
              </button>
            )}
          >
            {(closePopover) => (
              <ReportExportMenuContent
                countLabel={`Historial · ${history.entity_label}`}
                subtitle={`${orderedRevisions.length} registro(s) disponibles`}
                onSelectFormat={(fmt) => {
                  closePopover();
                  void handleExportReport(fmt);
                }}
              />
            )}
          </AnchoredPopover>
        )}
      </div>

      {/* TAB 1: HISTORIAL CRONOLÓGICO CLARO */}
      {activeTab === 'timeline' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-sky-200/80 bg-sky-50/50 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
            <strong className="text-slate-900">{history.entity_label}</strong> ({entityId}) cuenta
            con{' '}
            <strong className="text-slate-900">
              {changesCount} actualización{changesCount === 1 ? '' : 'es'}
            </strong>{' '}
            desde su alta el{' '}
            <strong className="text-slate-900">
              {orderedRevisions[0].changed_at.slice(0, 10)}
            </strong>
            {orderedRevisions.length > 1 ? (
              <>
                {' '}
                (última modificación el{' '}
                <strong className="text-slate-900">
                  {orderedRevisions[orderedRevisions.length - 1].changed_at.slice(0, 10)}
                </strong>
                ).
              </>
            ) : (
              '.'
            )}
          </div>

          <div className="space-y-2.5">
            {[...orderedRevisions].reverse().map((rev) => {
              const origIdx = orderedRevisions.findIndex((r) => r.revision_id === rev.revision_id);
              const isInitial = origIdx === 0;
              const label = formatChangePointLabel(rev, origIdx, orderedRevisions.length);
              const chapter = chapterByCode.get(rev.revision_code);
              const highlights = (chapter?.highlights || []).filter(
                (hl) => hl && hl !== rev.change_reason
              );

              return (
                <Card key={rev.revision_id} className="p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                          isInitial
                            ? 'bg-slate-100 text-slate-700 border-slate-300'
                            : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        }`}
                      >
                        {label}
                      </span>
                      <span className="font-bold text-slate-900">{rev.change_reason}</span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500">
                      {rev.changed_at.slice(0, 10)}
                    </span>
                  </div>

                  {!isInitial && rev.diff_summary && (
                    <p className="text-[11px] text-slate-600 leading-relaxed">{rev.diff_summary}</p>
                  )}

                  {!isInitial && highlights.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {highlights.map((hl, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 font-mono text-[10px] text-slate-700"
                        >
                          {hl}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[10px] text-slate-500">
                    <span>
                      Responsable: <strong className="text-slate-700">{rev.actor_email}</strong>
                    </span>
                    {!isInitial && origIdx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('diff');
                          void handleCompare(
                            orderedRevisions[origIdx - 1].revision_code,
                            rev.revision_code
                          );
                        }}
                        className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer inline-flex items-center gap-0.5"
                      >
                        <span>Ver qué cambió</span>
                        <BrandIcon name="chevronRight" size={11} />
                      </button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {story?.integrated_events && story.integrated_events.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                Eventos Operativos Relacionados ({story.integrated_events.length})
              </div>
              <div className="space-y-2">
                {story.integrated_events.map((ev) => {
                  const style = EVENT_STYLE[ev.kind];
                  return (
                    <div
                      key={ev.event_id}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex flex-wrap items-start justify-between gap-2"
                    >
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${style.pill}`}>
                            {style.label}
                          </span>
                          <span className="font-bold text-slate-900">{ev.title}</span>
                        </div>
                        <div className="text-[11px] text-slate-600">{ev.detail}</div>
                      </div>
                      <div className="text-right font-mono text-[10px] text-slate-500 shrink-0">
                        <div>{String(ev.date || '').slice(0, 10)}</div>
                        {ev.actor && <div className="text-slate-600 font-sans font-semibold">{ev.actor}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COMPARADOR DE CAMBIOS */}
      {activeTab === 'diff' && (
        <div className="space-y-3">
          {orderedRevisions.length < 2 ? (
            <Card className="p-5 text-center text-xs text-slate-500">
              Solo existe el registro inicial. Cuando haya cambios posteriores podrás compararlos aquí.
            </Card>
          ) : (
            <>
              <Card className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Estado anterior (Antes)
                  </label>
                  <EnterpriseSelect
                    searchable={false}
                    value={fromRev}
                    onChange={(v) => void handleCompare(v, toRev)}
                    options={revisionOptions}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Estado posterior (Después)
                  </label>
                  <EnterpriseSelect
                    searchable={false}
                    value={toRev}
                    onChange={(v) => void handleCompare(fromRev, v)}
                    options={revisionOptions}
                  />
                </div>
              </Card>
              {loadingDiff ? (
                <Card className="p-5 text-center text-xs text-slate-500">
                  Comparando cambios campo por campo...
                </Card>
              ) : (
                <RevisionDiffViewer
                  diff={activeDiff}
                  fromLabel={labelByCode.get(fromRev) || fromRev}
                  toLabel={labelByCode.get(toRev) || toRev}
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export interface RevisionLedgerTarget {
  entityType: RevisionEntityType;
  entityId: string;
  entityLabel?: string;
  fallbackSnapshot?: Record<string, unknown>;
}

export const REVISION_LEDGER_OPEN_EVENT = 'esd:open-revision-ledger';

export function openRevisionLedgerDrawer(target: RevisionLedgerTarget): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<RevisionLedgerTarget>(REVISION_LEDGER_OPEN_EVENT, { detail: target })
  );
}

export const GlobalRevisionLedgerHost: React.FC = () => {
  const [target, setTarget] = useState<RevisionLedgerTarget | null>(null);

  useEffect(() => {
    const handler = (ev: Event) => {
      const customEv = ev as CustomEvent<RevisionLedgerTarget>;
      if (customEv.detail?.entityId) {
        setTarget(customEv.detail);
      }
    };
    window.addEventListener(REVISION_LEDGER_OPEN_EVENT, handler);
    return () => window.removeEventListener(REVISION_LEDGER_OPEN_EVENT, handler);
  }, []);

  return <RevisionHistoryDrawer target={target} onClose={() => setTarget(null)} />;
};

export interface RevisionHistoryDrawerProps {
  target: RevisionLedgerTarget | null;
  onClose: () => void;
}

export const RevisionHistoryDrawer: React.FC<RevisionHistoryDrawerProps> = ({
  target,
  onClose,
}) => {
  return (
    <DrawerDialog
      open={Boolean(target)}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <BrandIcon name="history" size={16} className="text-[#0F4C81]" />
          <span>Historial de Cambios · {target?.entityId || ''}</span>
        </span>
      }
      subtitle={
        target
          ? `${target.entityLabel || target.entityId} · Registro cronológico y comparador de cambios`
          : undefined
      }
      widthClassName="max-w-3xl"
    >
      {target && (
        <RevisionHistoryPanel
          entityType={target.entityType}
          entityId={target.entityId}
          entityLabel={target.entityLabel}
          fallbackSnapshot={target.fallbackSnapshot}
        />
      )}
    </DrawerDialog>
  );
};
