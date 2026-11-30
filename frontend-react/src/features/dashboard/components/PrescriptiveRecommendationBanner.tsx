import React, { useState } from 'react';
import { toast } from 'sonner';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import type { PrescriptiveRecommendation } from '../../../core/types/domain';

export interface PrescriptiveRecommendationBannerProps {
  recommendations: PrescriptiveRecommendation[];
  onAction?: (rec: PrescriptiveRecommendation) => Promise<void> | void;
  onDismiss?: (rec: PrescriptiveRecommendation) => void;
}

/**
 * Muestra recomendaciones prescriptivas B2B contextuales materializadas bajo RLS
 * con captura de cotización In-App sin abandonar la pantalla operativa.
 */
export const PrescriptiveRecommendationBanner: React.FC<
  PrescriptiveRecommendationBannerProps
> = ({ recommendations, onAction, onDismiss }) => {
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const activeList = recommendations.filter((r) => r.estado_ux !== 'DESCARTADA');
  if (activeList.length === 0) return null;

  const handleActionClick = async (rec: PrescriptiveRecommendation) => {
    if (!onAction || submittingId) return;
    setSubmittingId(rec.id_recomendacion);
    try {
      await onAction(rec);
      toast.success('Solicitud de Cotización / Asesoría enviada', {
        description: `${rec.titulo_prescriptivo} registrado con el contexto técnico del área.`,
      });
    } catch (err: unknown) {
      toast.error('No se pudo enviar la solicitud', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="space-y-2">
      {activeList.map((rec) => {
        const count = rec.contexto_disparo_json?.conteo_fallas_30d;
        const sim = rec.contexto_disparo_json?.similitud_semantica;

        return (
          <Card
            key={rec.id_recomendacion}
            className="p-3 bg-[var(--token-surface-elevated)]"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--token-surface-subtle)] border border-[var(--token-border-subtle)] text-[var(--token-brand-primary)]">
                  <BrandIcon name="sparkles" size={16} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--token-brand-primary)]">
                      Recomendación Prescriptiva · {rec.categoria.replace(/_/g, ' ')}
                    </span>
                    {typeof count === 'number' && count > 0 && (
                      <span className="rounded-md bg-[var(--token-surface-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--token-text-secondary)]">
                        {count} incidencias (30d)
                      </span>
                    )}
                    {typeof sim === 'number' && (
                      <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        {Math.round(sim * 100)}% match patrón
                      </span>
                    )}
                  </div>
                  <h4 className="mt-0.5 text-xs font-bold text-[var(--token-text-primary)]">
                    {rec.titulo_prescriptivo}
                  </h4>
                  <p className="mt-0.5 text-[11px] text-[var(--token-text-secondary)] leading-relaxed">
                    {rec.mensaje_renderizado}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onAction && (
                  <button
                    type="button"
                    disabled={submittingId === rec.id_recomendacion}
                    onClick={() => handleActionClick(rec)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--token-brand-primary)] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <BrandIcon name="check" size={13} />
                    <span>
                      {submittingId === rec.id_recomendacion
                        ? 'Enviando...'
                        : rec.cta_label || 'Solicitar Cotización / Asesoría Técnica'}
                    </span>
                  </button>
                )}
                {onDismiss && (
                  <button
                    type="button"
                    onClick={() => onDismiss(rec)}
                    aria-label="Descartar recomendación"
                    className="inline-flex items-center justify-center rounded-lg border border-[var(--token-border-subtle)] px-2 py-1.5 text-xs font-semibold text-[var(--token-text-secondary)] hover:bg-[var(--token-surface-subtle)]"
                  >
                    <BrandIcon name="x" size={13} />
                  </button>
                )}
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
};
