import React from 'react';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import type { PredictiveAssetRisk } from '../../../core/types/domain';

export interface DashboardPredictiveBannerProps {
  predictiveRisks: PredictiveAssetRisk[];
}

export const DashboardPredictiveBanner: React.FC<DashboardPredictiveBannerProps> = ({
  predictiveRisks,
}) => {
  if (predictiveRisks.length === 0) return null;

  return (
    <Card className="p-3 bg-[var(--token-surface-elevated)]">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
        <div className="flex items-center gap-1.5">
          <BrandIcon name="activity" size={14} className="text-amber-600" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--token-text-primary)]">
            Alertas Predictivas de Deriva log10 ({predictiveRisks.length})
          </span>
        </div>
        <span className="text-[10px] text-[var(--token-text-muted)]">
          Tendencia regresiva antes de cruce normativo
        </span>
      </div>
      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {predictiveRisks.slice(0, 6).map((risk) => (
          <div
            key={`${risk.id_activo}-${risk.id_pregunta}`}
            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-2.5 py-2 text-xs"
          >
            <div className="min-w-0">
              <div className="font-semibold text-[var(--token-text-primary)] truncate">
                {risk.descripcion || risk.id_activo}
              </div>
              <div className="font-mono text-[10px] text-[var(--token-text-muted)]">
                log10={risk.ultima_lectura_log10.toFixed(2)} · Prob.{' '}
                {Math.round(risk.probabilidad_falla_30d * 100)}%
              </div>
            </div>
            <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 tabular-nums">
              {risk.dias_estimados_ttf !== null
                ? `TTF ${risk.dias_estimados_ttf}d`
                : risk.nivel_riesgo}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
};
