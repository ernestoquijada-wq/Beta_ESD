import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  BrandIcon,
  Card,
  DrawerDialog,
} from '../../shared/ui/EnterpriseDesignSystem';
import type {
  B2BQuoteRequestInput,
  CopilotChatTurn,
  CopilotStructuredResponse,
  ModuleId,
} from '../../core/types/domain';

interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  timestamp: string;
  structured?: CopilotStructuredResponse;
}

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
    history?: CopilotChatTurn[];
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

const TIER_LABEL: Record<1 | 2 | 3 | 4, string> = {
  1: 'N1 · SOP Interno',
  2: 'N2 · Norma S20.20',
  3: 'N3 · CAPA Planta',
  4: 'N4 · Ref. Industria',
};

const TIER_BADGE_STYLE: Record<1 | 2 | 3 | 4, string> = {
  1: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  2: 'border-sky-200 bg-sky-50 text-sky-800',
  3: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  4: 'border-amber-200 bg-amber-50 text-amber-800',
};

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'ai',
  text: '¡Hola! Soy tu Copiloto Técnico ESD conectado a la telemetría en vivo de tu planta. Puedes preguntarme por estaciones específicas, evaluar mediciones científicas (Ω o V), revisar tickets CAPA o consultar límites ANSI/ESD S20.20.',
  timestamp: '',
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
  const [sendingLeadId, setSendingLeadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, open]);

  const quickPrompts = [
    activeAssetId ? `Diagnóstico de ${activeAssetId}` : 'Resumen de estaciones en falla',
    '¿Qué tickets CAPA están abiertos?',
    'Tapete marcó 4.2e9 Ohms, ¿cumple S20.20?',
    'Límites de ionizador ANSI/ESD STM3.1',
  ];

  const sendPrompt = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || isLoading) return;

    const history: CopilotChatTurn[] = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        text: m.text.slice(0, 900),
      }));

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setIsLoading(true);

    try {
      const res = await onAskCopilot({
        pregunta: clean,
        modulo_contexto: String(activeModule),
        id_activo: activeAssetId,
        tipo_activo: activeAssetType,
        history,
      });

      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'ai',
        text: res.summary_markdown || res.error || 'Sin respuesta del motor IA.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        structured: res,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: unknown) {
      const desc = err instanceof Error ? err.message : String(err);
      toast.error('Error al consultar al Copiloto Agéntico', { description: desc });
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'ai',
          text: `No se pudo completar la consulta: ${desc}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendPrompt(question);
  };

  const handleLeadCapture = async (msgId: string, response: CopilotStructuredResponse, promptText: string) => {
    if (!response.b2b_recommendation || !onSubmitQuoteRequest || sendingLeadId) return;
    setSendingLeadId(msgId);
    try {
      const res = await onSubmitQuoteRequest({
        id_solucion: response.b2b_recommendation.id_solucion,
        origen_disparo: 'COPILOTO_IA',
        id_activo_origen: activeAssetId,
        contexto_tecnico_json: {
          tipo_activo: activeAssetType,
          sintoma_detectado: promptText,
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
      setSendingLeadId(null);
    }
  };

  return (
    <DrawerDialog
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <BrandIcon name="bot" size={16} className="text-[var(--token-brand-primary)]" />
          <span>Copiloto Técnico ESD (RAG Híbrido 4 Niveles)</span>
        </span>
      }
      subtitle={`Contexto: ${String(activeModule).toUpperCase()}${
        activeAssetId ? ` · Estación ${activeAssetId}` : ''
      }`}
      headerActions={
        messages.length > 1 ? (
          <button
            type="button"
            onClick={() => setMessages([WELCOME_MESSAGE])}
            className="px-2.5 py-1 rounded-lg border border-[var(--token-border-subtle)] bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600 cursor-pointer"
          >
            Nueva charla
          </button>
        ) : undefined
      }
    >
      <div className="flex flex-col h-full min-h-[70vh] space-y-3">
        {/* Sugerencias rápidas contextuales */}
        <div className="flex flex-wrap gap-1.5">
          {quickPrompts.map((qp) => (
            <button
              key={qp}
              type="button"
              disabled={isLoading}
              onClick={() => sendPrompt(qp)}
              className="px-2.5 py-1 rounded-full border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] hover:border-[var(--token-brand-primary)] hover:text-[var(--token-brand-primary)] text-[11px] font-medium text-[var(--token-text-secondary)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {qp}
            </button>
          ))}
        </div>

        {/* Historial de conversación multi-turno */}
        <div className="flex-1 space-y-3 overflow-y-auto pr-1">
          {messages.map((msg, idx) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--token-brand-primary)] text-white px-3.5 py-2.5 text-xs leading-relaxed shadow-xs">
                    <p className="whitespace-pre-line">{msg.text}</p>
                    <span className="block text-[9px] text-white/70 text-right mt-1">{msg.timestamp}</span>
                  </div>
                </div>
              );
            }

            const resp = msg.structured;
            const prevUserText = idx > 0 ? messages[idx - 1]?.text || '' : '';

            return (
              <div key={msg.id} className="space-y-2">
                <Card className="p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {resp && (
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            SEVERITY_BADGE[resp.severity_badge]
                          }`}
                        >
                          Nivel {resp.severity_badge}
                        </span>
                      )}
                      {resp?.model_used && (
                        <span className="rounded-md bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                          {resp.model_used}
                        </span>
                      )}
                    </div>
                    {msg.timestamp && (
                      <span className="text-[10px] text-[var(--token-text-muted)] tabular-nums">
                        {msg.timestamp}
                      </span>
                    )}
                  </div>

                  {resp?.is_knowledge_gap && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                      Respaldo documental limitado: esta consulta se registró como brecha de conocimiento (Knowledge Gap).
                    </div>
                  )}

                  <p className="text-xs leading-relaxed text-[var(--token-text-primary)] whitespace-pre-line">
                    {msg.text}
                  </p>

                  {resp && resp.live_metrics_cards.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                      {resp.live_metrics_cards.map((m, mIdx) => (
                        <div
                          key={`${m.label}-${mIdx}`}
                          className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-2.5 py-2"
                        >
                          <div className="text-[10px] uppercase tracking-wider text-[var(--token-text-muted)] truncate">
                            {m.label}
                          </div>
                          <div className="text-xs font-bold font-mono text-[var(--token-text-primary)]">
                            {m.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {resp && resp.procedure_steps.length > 0 && (
                    <div className="pt-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--token-text-secondary)] mb-1">
                        Pasos Recomendados
                      </div>
                      <ol className="list-decimal pl-4 space-y-1 text-xs text-[var(--token-text-primary)]">
                        {resp.procedure_steps.map((step, sIdx) => (
                          <li key={sIdx}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {resp && resp.citations.length > 0 && (
                    <div className="pt-2 border-t border-[var(--token-border-subtle)] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--token-text-muted)]">
                          Citas Jerárquicas Verificadas (N1 → N4)
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {resp.citations.map((cit, i) => (
                          <span
                            key={`${cit.citation_ref}-${i}`}
                            title={`${TIER_LABEL[cit.priority_tier]}: ${cit.excerpt_text}`}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                              TIER_BADGE_STYLE[cit.priority_tier] || TIER_BADGE_STYLE[4]
                            }`}
                          >
                            <strong className="font-extrabold">{TIER_LABEL[cit.priority_tier]}</strong>
                            <span className="opacity-70">·</span>
                            <span className="font-semibold">{cit.citation_ref}</span>
                            <span className="font-mono text-[9px] opacity-80">
                              {Math.round(cit.similitud_coseno * 100)}%
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>

                {resp?.b2b_recommendation && (
                  <Card className="p-3 bg-[var(--token-surface-subtle)]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--token-brand-primary)]">
                          Solución Certificada B2B · {Math.round(resp.b2b_recommendation.match_score * 100)}% coincidencia
                        </div>
                        <div className="text-xs font-bold text-[var(--token-text-primary)]">
                          {resp.b2b_recommendation.titulo_prescriptivo}
                        </div>
                      </div>
                      {onSubmitQuoteRequest && (
                        <button
                          type="button"
                          disabled={sendingLeadId === msg.id}
                          onClick={() => handleLeadCapture(msg.id, resp, prevUserText)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--token-brand-primary)] px-3 py-1.5 text-xs font-semibold text-white shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <BrandIcon name="check" size={13} />
                          <span>
                            {sendingLeadId === msg.id
                              ? 'Enviando...'
                              : resp.b2b_recommendation.cta_label || 'Solicitar Asesoría Técnica'}
                          </span>
                        </button>
                      )}
                    </div>
                  </Card>
                )}
              </div>
            );
          })}

          {isLoading && (
            <Card className="p-3 text-xs text-[var(--token-text-muted)] inline-flex items-center gap-2">
              <BrandIcon name="sparkles" size={14} className="text-[var(--token-brand-primary)] animate-pulse" />
              <span>Consultando telemetría de planta y SOPs normativos...</span>
            </Card>
          )}
          <div ref={endRef} />
        </div>

        {/* Input inferior fijo */}
        <form onSubmit={handleSubmit} className="pt-2 border-t border-[var(--token-border-subtle)] space-y-1.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ej. ¿Estado de ESD-0003? o ¿4.2e9 Ω cumple S20.20?"
              className="flex-1 rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs text-[var(--token-text-primary)] focus:outline-none focus:border-[var(--token-border-focus)]"
            />
            <button
              type="submit"
              disabled={isLoading || !question.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--token-brand-primary)] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              <BrandIcon name="sparkles" size={14} />
              <span>{isLoading ? '...' : 'Enviar'}</span>
            </button>
          </div>
          <p className="text-[10px] text-[var(--token-text-muted)]">
            Conecta tu Gemini API Key en <strong>Configuración y SSO → Seguridad IA</strong> para respuestas generativas abiertas (sin llave usa el motor local S20.20 en vivo).
          </p>
        </form>
      </div>
    </DrawerDialog>
  );
};
