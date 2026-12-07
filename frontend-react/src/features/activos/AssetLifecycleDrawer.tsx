import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BrandIcon, Card, DrawerDialog } from '../../shared/ui/EnterpriseDesignSystem';
import { RevisionHistoryPanel } from '../../shared/ui/revision/RevisionHistoryPanel';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AssetLifecycleProfileDto,
  AssetLifecycleRiskLevel,
  QrSignedReportLinkDto,
} from '../../core/types/domain';

export interface AssetLifecycleDrawerProps {
  assetId: string | null;
  onClose: () => void;
  onOpenReportUrl?: (url: string) => void;
}

const RISK_STYLE: Record<AssetLifecycleRiskLevel, { label: string; className: string }> = {
  OPTIMO: { label: 'ÓPTIMO', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  VIGILANCIA: { label: 'VIGILANCIA', className: 'bg-sky-50 text-sky-800 border-sky-200' },
  PREVENTIVO_PROXIMO: { label: 'PREVENTIVO PRÓXIMO', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  REEMPLAZO_INMINENTE: { label: 'REEMPLAZO INMINENTE', className: 'bg-rose-50 text-rose-800 border-rose-200' },
};

const TIMELINE_DOT: Record<'OK' | 'WARN' | 'CRITICAL' | 'INFO', string> = {
  OK: 'bg-emerald-500',
  WARN: 'bg-amber-500',
  CRITICAL: 'bg-rose-500',
  INFO: 'bg-sky-500',
};

export const AssetLifecycleDrawer: React.FC<AssetLifecycleDrawerProps> = ({
  assetId,
  onClose,
  onOpenReportUrl,
}) => {
  const { repositories } = useEnterpriseContext();
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<AssetLifecycleProfileDto | null>(null);
  const [signedLink, setSignedLink] = useState<QrSignedReportLinkDto | null>(null);
  const [scheduling, setScheduling] = useState(false);

  const fetchProfile = async (id: string) => {
    setLoading(true);
    try {
      const [profRes, linkRes] = await Promise.all([
        repositories.assets.getLifecycleProfile(id),
        repositories.assets.getSignedTriajeLink(id).catch(() => null),
      ]);
      if (profRes?.success && profRes.profile) {
        setProfile(profRes.profile);
      } else {
        setProfile(null);
      }
      if (linkRes?.success && linkRes.link) {
        setSignedLink(linkRes.link);
      } else {
        setSignedLink(null);
      }
    } catch (err: unknown) {
      toast.error('Error al cargar Hoja de Vida del activo', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (assetId) {
      fetchProfile(assetId);
    } else {
      setProfile(null);
      setSignedLink(null);
    }
  }, [assetId]);

  const handleSchedulePreventive = async () => {
    if (!profile) return;
    setScheduling(true);
    try {
      const res = await repositories.assets.schedulePreventiveOrder({
        id_activo: profile.id_activo,
        componente_objetivo: profile.componente_critico_top || 'VERIFICACION_GENERAL_EPA',
        motivo_predictivo:
          profile.alerta_preventiva_sugerida ||
          `Preventivo RUL/MTBF (${profile.rul_dias_estimados ?? 'N/D'}d) para ${profile.descripcion}`,
      });
      if (res?.success && res.order) {
        toast.success(`Orden preventiva ${res.order.id_orden} programada`);
        await fetchProfile(profile.id_activo);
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

  const handleCopyQrLink = async () => {
    if (!signedLink) return;
    const fullUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${signedLink.report_url}`
        : signedLink.report_url;
    try {
      await navigator.clipboard.writeText(fullUrl);
      toast.success('Enlace QR firmado HMAC copiado al portapapeles');
    } catch {
      toast.info(fullUrl);
    }
  };

  return (
    <DrawerDialog
      open={Boolean(assetId)}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <BrandIcon name="activity" size={16} className="text-[var(--token-brand-primary)]" />
          <span>Hoja de Vida y Vida Útil Estimada {assetId ? `(${assetId})` : ''}</span>
        </span>
      }
      subtitle={
        profile
          ? `${profile.descripcion} · ${profile.nombre_area || profile.id_area} (${profile.nombre_planta || profile.id_planta})`
          : 'Expediente predictivo y línea de tiempo unificada'
      }
    >
      {loading ? (
        <div className="py-10 text-center text-xs text-[var(--token-text-muted)]">
          Calculando historial de desgaste y vida útil estimada por componente...
        </div>
      ) : !profile ? (
        <div className="py-10 text-center text-xs text-[var(--token-text-muted)]">
          No se encontró información de ciclo de vida para esta estación.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Estado + Acceso directo a Triaje QR firmado */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${
                  RISK_STYLE[profile.riesgo_vida_util].className
                }`}
              >
                Vida Útil: {RISK_STYLE[profile.riesgo_vida_util].label}
              </span>
              <span className="px-2 py-0.5 rounded-full border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] text-[10px] font-mono font-bold text-[var(--token-text-secondary)]">
                Estado: {profile.estado_operativo}
              </span>
              <span className="px-2 py-0.5 rounded-full border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] text-[10px] font-semibold text-[var(--token-text-secondary)]">
                Cumplimiento: {profile.tasa_cumplimiento_pct}%
              </span>
            </div>

            {signedLink && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyQrLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--token-border-strong)] bg-white text-[11px] font-semibold text-[var(--token-text-secondary)] cursor-pointer"
                >
                  <BrandIcon name="qr" size={12} />
                  <span>Copiar QR /report</span>
                </button>
                {onOpenReportUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenReportUrl(signedLink.report_url);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--token-brand-primary)] text-white text-[11px] font-bold cursor-pointer"
                  >
                    <span>Probar /report</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 4 KPIs RUL & MTBF */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <Card className="p-3">
              <span className="block text-[10px] uppercase tracking-wider text-[var(--token-text-muted)]">
                Vida Útil Estimada
              </span>
              <span className="text-lg font-extrabold font-mono text-[var(--token-text-primary)]">
                {profile.rul_dias_estimados !== null ? `${profile.rul_dias_estimados} d` : 'Estable'}
              </span>
              <span className="block text-[10px] text-[var(--token-text-muted)]">
                Días antes de falla
              </span>
            </Card>
            <Card className="p-3">
              <span className="block text-[10px] uppercase tracking-wider text-[var(--token-text-muted)]">
                MTBF Global
              </span>
              <span className="text-lg font-extrabold font-mono text-[var(--token-text-primary)]">
                {profile.mtbf_dias !== null ? `${profile.mtbf_dias} d` : 'Sin fallas'}
              </span>
              <span className="block text-[10px] text-[var(--token-text-muted)]">
                {profile.total_fallas_capa} CAPAs históricos
              </span>
            </Card>
            <Card className="p-3">
              <span className="block text-[10px] uppercase tracking-wider text-[var(--token-text-muted)]">
                Deriva log10/día
              </span>
              <span className="text-lg font-extrabold font-mono text-[var(--token-text-primary)]">
                {profile.tasa_deriva_log10_dia >= 0 ? '+' : ''}
                {profile.tasa_deriva_log10_dia.toFixed(4)}
              </span>
              <span className="block text-[10px] text-[var(--token-text-muted)]">
                Límite {profile.umbral_norma_log10.toFixed(1)} (10^{profile.umbral_norma_log10})
              </span>
            </Card>
            <Card className="p-3">
              <span className="block text-[10px] uppercase tracking-wider text-[var(--token-text-muted)]">
                Auditorías / Triaje
              </span>
              <span className="text-lg font-extrabold font-mono text-[var(--token-text-primary)]">
                {profile.total_auditorias} / {profile.total_hallazgos_triaje}
              </span>
              <span className="block text-[10px] text-[var(--token-text-muted)]">
                Historial consolidado
              </span>
            </Card>
          </div>

          {/* Alerta Predictiva y Acción Preventiva */}
          {profile.alerta_preventiva_sugerida && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs text-amber-950">
                <div className="font-extrabold flex items-center gap-1.5">
                  <BrandIcon name="alert" size={14} className="text-amber-700" />
                  <span>Alerta de Mantenimiento Preventivo Programado</span>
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

          {/* Desglose MTBF por Componente */}
          <Card className="p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-secondary)]">
                MTBF por Componente Intervenido (CAPA)
              </h4>
              {!profile.alerta_preventiva_sugerida && (
                <button
                  type="button"
                  disabled={scheduling}
                  onClick={handleSchedulePreventive}
                  className="text-[11px] font-bold text-[var(--token-brand-primary)] hover:underline cursor-pointer"
                >
                  + Programar preventivo manual
                </button>
              )}
            </div>
            {profile.componentes_mtbf.length === 0 ? (
              <p className="text-xs text-[var(--token-text-muted)]">
                Sin intervenciones CAPA registradas en este equipo.
              </p>
            ) : (
              <div className="divide-y divide-[var(--token-border-subtle)] text-xs">
                {profile.componentes_mtbf.map((comp) => (
                  <div key={comp.componente} className="py-2 flex items-center justify-between gap-2">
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
          {profile.ordenes_preventivas.length > 0 && (
            <Card className="p-3.5 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-secondary)]">
                Órdenes Preventivas Programadas ({profile.ordenes_preventivas.length})
              </h4>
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
                      {ord.estado} · {ord.fecha_programada.slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Universal Revision Ledger de Oro (Rev A/B/C + Git Diff + Verificaciones Kiosco/NIST/CAPA) */}
          <Card className="p-3.5 space-y-2.5 border-t-[3px] border-t-[#0F4C81]">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0F4C81] inline-flex items-center gap-1.5">
              <BrandIcon name="history" size={14} />
              <span>Expediente Inmutable de Revisiones (Rev A/B/C) · Git Diff y Auditoría</span>
            </h4>
            <RevisionHistoryPanel
              entityType="ASSET"
              entityId={profile.id_activo}
              entityLabel={profile.descripcion}
              compact
            />
          </Card>

          {/* Línea de Tiempo Unificada */}
          <Card className="p-3.5 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-secondary)]">
              Línea de Tiempo Unificada ({profile.timeline.length} eventos)
            </h4>
            {profile.timeline.length === 0 ? (
              <p className="text-xs text-[var(--token-text-muted)]">
                Sin eventos históricos registrados todavía.
              </p>
            ) : (
              <ol className="space-y-2.5 border-l-2 border-[var(--token-border-subtle)] pl-3.5">
                {profile.timeline.map((ev) => (
                  <li key={ev.id} className="relative text-xs">
                    <span
                      className={`absolute -left-[19px] top-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${TIMELINE_DOT[ev.severity]}`}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-bold text-[var(--token-text-primary)]">{ev.titulo}</span>
                      <span className="font-mono text-[10px] text-[var(--token-text-muted)]">
                        {String(ev.fecha || '').slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--token-text-secondary)] mt-0.5">
                      {ev.detalle}
                    </p>
                    {(ev.actor || typeof ev.lectura_log10 === 'number') && (
                      <div className="text-[10px] text-[var(--token-text-muted)] mt-0.5 font-mono">
                        {ev.actor ? `Actor: ${ev.actor}` : ''}
                        {ev.actor && typeof ev.lectura_log10 === 'number' ? ' · ' : ''}
                        {typeof ev.lectura_log10 === 'number' ? `log10=${ev.lectura_log10.toFixed(2)}` : ''}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      )}
    </DrawerDialog>
  );
};
