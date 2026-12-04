import React, { useState } from 'react';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import type { TriajeFindingDto } from '../../core/types/domain';
import { resolveVaultUrl } from '../../core/config/viteEnv';

export interface TriajeFindingsPanelProps {
  findings: TriajeFindingDto[];
  onResolveFinding: (payload: {
    id_hallazgo: string;
    action: 'RETURN_TO_STATION' | 'CONVERT_TO_CAPA' | 'DISMISS';
  }) => Promise<void>;
  onOpenAssetLifecycle?: (idActivo: string) => void;
}

const STATUS_BADGE: Record<TriajeFindingDto['estado_hallazgo'], string> = {
  HALLAZGO_EXTERNO: 'bg-amber-50 text-amber-800 border-amber-200',
  EN_REVISION: 'bg-sky-50 text-sky-800 border-sky-200',
  DEVUELTO_A_ESTACION: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  CONVERTIDO_A_CAPA: 'bg-rose-50 text-rose-800 border-rose-200',
  DESCARTADO: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const TriajeFindingsPanel: React.FC<TriajeFindingsPanelProps> = ({
  findings,
  onResolveFinding,
  onOpenAssetLifecycle,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);

  const openFindings = findings.filter(
    (f) => f.estado_hallazgo === 'HALLAZGO_EXTERNO' || f.estado_hallazgo === 'EN_REVISION'
  );
  const visible = showResolved ? findings : openFindings;

  if (findings.length === 0) return null;

  const triggerAction = async (
    idHallazgo: string,
    action: 'RETURN_TO_STATION' | 'CONVERT_TO_CAPA' | 'DISMISS'
  ) => {
    setBusyId(idHallazgo);
    try {
      await onResolveFinding({ id_hallazgo: idHallazgo, action });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card className="p-3.5 space-y-3 border-amber-200 bg-amber-50/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <BrandIcon name="qr" size={14} />
          </span>
          <div>
            <h3 className="text-xs font-extrabold text-[var(--token-text-primary)]">
              Bandeja de Hallazgos Inter-Áreas (/report Triaje QR) · {openFindings.length} pendientes
            </h3>
            <p className="text-[11px] text-[var(--token-text-muted)]">
              Activos reportados fuera de su zona EPA o con daño físico. Devuélvelos a estación o conviértelos a CAPA en 1 clic.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowResolved((v) => !v)}
          className="px-2.5 py-1 rounded-lg border border-[var(--token-border-strong)] bg-white text-[11px] font-semibold text-[var(--token-text-secondary)] cursor-pointer"
        >
          {showResolved ? `Solo pendientes (${openFindings.length})` : `Ver historial (${findings.length})`}
        </button>
      </div>

      {visible.length === 0 ? (
        <p className="text-xs text-[var(--token-text-muted)] py-1">
          No hay hallazgos de triaje pendientes por atender.
        </p>
      ) : (
        <div className="space-y-2">
          {visible.map((f) => {
            const isPending =
              f.estado_hallazgo === 'HALLAZGO_EXTERNO' || f.estado_hallazgo === 'EN_REVISION';
            const isBusy = busyId === f.id_hallazgo;
            return (
              <div
                key={f.id_hallazgo}
                className="rounded-xl border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className={`px-2 py-0.5 rounded-full border font-extrabold ${STATUS_BADGE[f.estado_hallazgo]}`}>
                      {f.estado_hallazgo.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono font-extrabold text-[var(--token-brand-primary)]">
                      {f.id_activo}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                      {f.motivo.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono text-[var(--token-text-muted)]">
                      {f.id_hallazgo} · {f.origen_acceso === 'QR_HMAC_PUBLIC' ? 'QR HMAC' : 'SSO'}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[var(--token-text-primary)]">
                    {f.descripcion_activo || f.id_activo} — Hallado en:{' '}
                    <span className="text-amber-800">{f.ubicacion_encontrada}</span>
                  </p>
                  <p className="text-[11px] text-[var(--token-text-secondary)]">
                    Reportó: <strong>{f.reportado_por_nombre}</strong> ({f.reportado_por_area || 'Área Externa'})
                    {f.notas ? ` · "${f.notas}"` : ''}
                  </p>
                  {f.id_ticket_capa && (
                    <p className="text-[11px] font-mono font-bold text-rose-700">
                      → Ticket CAPA generado: {f.id_ticket_capa}
                    </p>
                  )}
                  {f.evidencia_foto_url && (
                    <div className="pt-1">
                      {f.evidencia_foto_url.startsWith('data:') ? (
                        <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] p-1.5">
                          <img
                            src={f.evidencia_foto_url}
                            alt={`Evidencia hallazgo ${f.id_hallazgo}`}
                            className="w-12 h-12 rounded object-cover border border-slate-200 bg-white"
                          />
                          <span className="text-[11px] font-semibold text-slate-700 pr-1">
                            Evidencia adjunta (local)
                          </span>
                        </div>
                      ) : (
                        <a
                          href={resolveVaultUrl(f.evidencia_foto_url)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] p-1.5 hover:border-[var(--token-brand-primary)] transition"
                        >
                          <img
                            src={resolveVaultUrl(f.evidencia_foto_url)}
                            alt={`Evidencia hallazgo ${f.id_hallazgo}`}
                            className="w-12 h-12 rounded object-cover border border-slate-200 bg-white"
                          />
                          <span className="text-[11px] font-semibold text-[#0f4c81] pr-1">
                            Ver evidencia en Vault WORM ↗
                          </span>
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {onOpenAssetLifecycle && (
                    <button
                      type="button"
                      onClick={() => onOpenAssetLifecycle(f.id_activo)}
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-subtle)] text-[11px] font-semibold text-[var(--token-text-primary)] cursor-pointer"
                    >
                      Hoja de Vida
                    </button>
                  )}
                  {isPending && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => triggerAction(f.id_hallazgo, 'RETURN_TO_STATION')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-bold text-emerald-800 cursor-pointer disabled:opacity-50"
                      >
                        <BrandIcon name="check" size={12} />
                        <span>Devolver a Estación</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => triggerAction(f.id_hallazgo, 'CONVERT_TO_CAPA')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        <BrandIcon name="wrench" size={12} />
                        <span>Convertir a CAPA (1 Clic)</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => triggerAction(f.id_hallazgo, 'DISMISS')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-600 cursor-pointer disabled:opacity-50"
                      >
                        <span>Descartar</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
