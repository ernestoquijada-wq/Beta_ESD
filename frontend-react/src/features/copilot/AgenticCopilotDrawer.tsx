import React, { useState } from 'react';
import { toast } from 'sonner';
import {
  BrandIcon,
  Card,
  DrawerDialog,
} from '../../shared/ui/EnterpriseDesignSystem';
import type {
  B2BQuoteRequestInput,
  CopilotStructuredResponse,
  ModuleId,
} from '../../core/types/domain';

export interface AgenticCopilotDrawerProps {
  open: boolean;
  onClose: () => void;
  activeModule: ModuleId | string;
  activeAssetId?: string;
  activeAssetType?: string;
  onAskCopilot: (payload: {
    pregunta: string;
    modulo_contexto: string;
    id_activo?: string;
    tipo_activo?: string;
  }) => Promise<CopilotStructuredResponse>;
  onSubmitQuoteRequest?: (
    quote: B2BQuoteRequestInput
  ) => Promise<{ success: boolean; id_solicitud?: string; error?: string }>;
}

const SEVERITY_BADGE: Record<CopilotStructuredResponse['severity_badge'], string> = {
  INFO: 'bg-sky-50 text-sky-700 border-sky-200',
  BAJO: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  MEDIO: 'bg-amber-50 text-amber-700 border-amber-200',
  ALTO: 'bg-rose-50 text-rose-700 border-rose-200',
  CRITICO: 'bg-rose-100 text-rose-800 border-rose-300',
};

const TIER_LABEL: Record<1 | 2 | 3, string> = {
  1: 'SOP Interno (Prioridad 1)',
  2: 'Norma Global (Prioridad 2)',
  3: 'CAPA Validado (Prioridad 3)',
};

export const AgenticCopilotDrawer: React.FC<AgenticCopilotDrawerProps> = ({
  open,
  onClose,
  activeModule,
  activeAssetId,
  activeAssetType,
  onAskCopilot,
  onSubmitQuoteRequest,
}) => {
  const [question, setQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSendingLead, setIsSendingLead] = useState(false);
  const [response, setResponse] = useState<CopilotStructuredResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = question.trim();
    if (!clean || isLoading) return;
    setIsLoading(true);
    try {
      const res = await onAskCopilot({
        pregunta: clean,
        modulo_contexto: String(activeModule),
        id_activo: activeAssetId,
        tipo_activo: activeAssetType,
      });
      setResponse(res);
    } catch (err: unknown) {
      toast.error('Error al consultar al Copiloto Agéntico', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleLeadCapture = async () => {
    if (!response?.b2b_recommendation || !onSubmitQuoteRequest || isSendingLead) return;
    setIsSendingLead(true);
    try {
      const res = await onSubmitQuoteRequest({
        id_solucion: response.b2b_recommendation.id_solucion,
        origen_disparo: 'COPILOTO_IA',
        id_activo_origen: activeAssetId,
        contexto_tecnico_json: {
          tipo_activo: activeAssetType,
          sintoma_detectado: question.trim(),
          similitud_catalogo: response.b2b_recommendation.match_score,
        },
      });
      if (res.success) {
        toast.success('Solicitud enviada a Ingeniería / Ventas B2B', {
          description: `Folio ${res.id_solicitud || 'registrado'} con contexto técnico adjunto.`,
        });
      } else {
        throw new Error(res.error || 'No se pudo registrar la solicitud.');
      }
    } catch (err: unknown) {
      toast.error('Error al enviar solicitud B2B', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsSendingLead(false);
    }
  };

  return (
    <DrawerDialog
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <BrandIcon name="bot" size={16} className="text-[var(--token-brand-primary)]" />
          <span>Copiloto Técnico Agéntico (RAG v2 + Live Tools)</span>
        </span>
      }
      subtitle={`Contexto: ${String(activeModule).toUpperCase()}${
        activeAssetId ? ` · Estación ${activeAssetId}` : ''
      }`}
    >
      <div className="space-y-4">
        <form onSubmit={handleSubmit} className="space-y-2">
          <label className="block text-xs font-semibold text-[var(--token-text-secondary)]">
            Consulta normativa, diagnóstico de falla o lectura en tiempo real
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ej. ¿Cómo proceder si ESD-0042 marca 4.2E9 Ohms en tapete?"
              className="flex-1 rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-3 py-2 text-xs text-[var(--token-text-primary)] focus:outline-none focus:border-[var(--token-border-focus)]"
            />
            <button
              type="submit"
              disabled={isLoading || !question.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--token-brand-primary)] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <BrandIcon name="sparkles" size={14} />
              <span>{isLoading ? 'Analizando...' : 'Consultar'}</span>
            </button>
          </div>
        </form>

        {response && (
          <div className="space-y-3">
            <Card className="p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                    SEVERITY_BADGE[response.severity_badge]
                  }`}
                >
                  Nivel {response.severity_badge}
                </span>
                <div className="flex items-center gap-2 text-[10px] text-[var(--token-text-muted)]">
                  {response.cache_hit && (
                    <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 font-semibold text-emerald-700">
                      Semantic Cache Hit
                    </span>
                  )}
                  {response.tools_executed.length > 0 && (
                    <span className="font-mono">
                      Tools: {response.tools_executed.join(', ')}
                    </span>
                  )}
                </div>
              </div>

              {response.is_knowledge_gap && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  Respaldo documental limitado: esta consulta fue registrada anónimamente como
                  brecha de conocimiento para fortalecer los SOPs.
                </div>
              )}

              <p className="text-xs leading-relaxed text-[var(--token-text-primary)] whitespace-pre-line">
                {response.summary_markdown}
              </p>

              {response.live_metrics_cards.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {response.live_metrics_cards.map((m, idx) => (
                    <div
                      key={`${m.label}-${idx}`}
                      className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-2.5 py-2"
                    >
                      <div className="text-[10px] uppercase tracking-wider text-[var(--token-text-muted)]">
                        {m.label}
                      </div>
                      <div className="text-xs font-bold text-[var(--token-text-primary)]">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {response.procedure_steps.length > 0 && (
                <div className="pt-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--token-text-secondary)] mb-1">
                    Pasos de Procedimiento Sugeridos
                  </div>
                  <ol className="list-decimal pl-4 space-y-1 text-xs text-[var(--token-text-primary)]">
                    {response.procedure_steps.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}

              {response.citations.length > 0 && (
                <div className="pt-2 border-t border-[var(--token-border-subtle)]">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--token-text-muted)] mb-1.5">
                    Citas Jerárquicas Verificadas
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {response.citations.map((cit, i) => (
                      <span
                        key={`${cit.citation_ref}-${i}`}
                        title={TIER_LABEL[cit.priority_tier]}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--token-text-secondary)]"
                      >
                        <strong className="text-[var(--token-brand-primary)]">
                          T{cit.priority_tier}
                        </strong>
                        <span>{cit.citation_ref}</span>
                        <span className="font-mono text-[9px] text-[var(--token-text-muted)]">
                          {Math.round(cit.similitud_coseno * 100)}%
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            {response.b2b_recommendation && (
              <Card className="p-3 bg-[var(--token-surface-subtle)]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--token-brand-primary)]">
                      Solución Certificada B2B · {Math.round(response.b2b_recommendation.match_score * 100)}% coincidencia
                    </div>
                    <div className="text-xs font-bold text-[var(--token-text-primary)]">
                      {response.b2b_recommendation.titulo_prescriptivo}
                    </div>
                  </div>
                  {onSubmitQuoteRequest && (
                    <button
                      type="button"
                      disabled={isSendingLead}
                      onClick={handleLeadCapture}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--token-brand-primary)] px-3 py-1.5 text-xs font-semibold text-white shrink-0"
                    >
                      <BrandIcon name="check" size={13} />
                      <span>
                        {isSendingLead
                          ? 'Enviando...'
                          : response.b2b_recommendation.cta_label ||
                            'Solicitar Cotización / Asesoría Técnica'}
                      </span>
                    </button>
                  )}
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    </DrawerDialog>
  );
};
