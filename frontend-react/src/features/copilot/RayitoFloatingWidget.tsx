import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type {
  AgenticB2BRecommendation,
  AgenticLiveMetricCard,
  AgenticSeverityBadge,
  B2BQuoteRequestInput,
  CopilotChatTurn,
  CopilotNavigationActionDto,
  CopilotQuotaSnapshotDto,
  CopilotRagQueryRequest,
  CopilotRoutingTier,
  CopilotStructuredResponse,
  RagCitationChunk,
} from '../../core/types/domain';

export interface RayitoFloatingWidgetProps {
  open: boolean;
  enabled: boolean;
  onToggleOpen: (next: boolean) => void;
  activeModule: string;
  activeAssetId?: string;
  activeAssetType?: string;
  onAskCopilot: (payload: CopilotRagQueryRequest) => Promise<CopilotStructuredResponse>;
  onSubmitQuoteRequest?: (
    quote: B2BQuoteRequestInput
  ) => Promise<{ success: boolean; lead_id?: string; message?: string; error?: string }>;
  onExecuteNavigationAction: (action: CopilotNavigationActionDto) => void;
}

interface RayitoMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  severity?: AgenticSeverityBadge;
  steps?: string[];
  metrics?: AgenticLiveMetricCard[];
  citations?: RagCitationChunk[];
  b2b?: AgenticB2BRecommendation | null;
  suggestedActions?: CopilotNavigationActionDto[];
  modelUsed?: string;
  routingTier?: CopilotRoutingTier;
  cacheHit?: boolean;
  isKnowledgeGap?: boolean;
  quoteSubmitted?: boolean;
}

const MODULE_DISPLAY_LABELS: Record<string, string> = {
  dashboard: 'Centro de Control',
  kiosco: 'Verificaciones y Auditorías',
  capa: 'Acciones Correctivas (CAPA)',
  estructura: 'Inventario de Activos',
  calidad: 'Protocolos y Criterios',
  sops: 'Procedimientos (SOP)',
  datahub: 'Reportes e Inteligencia',
  admin: 'Configuración Organizacional',
  billing: 'Suscripción y Facturación',
  soporte: 'Centro de Soporte',
};

const MODULE_QUICK_PROMPTS: Record<string, string[]> = {
  dashboard: [
    'Resumen de cumplimiento ESD y alertas activas de esta planta',
    '¿Qué acciones correctivas CAPA están abiertas hoy?',
    '¿Cómo programo verificaciones con hora fija de corte?',
  ],
  kiosco: [
    '¿Cuál es el límite de balance de voltaje para ionizadores?',
    '¿Qué hacer si una lectura de tapete EPA sale fuera de 10^9 Ω?',
    '¿Cómo cierro una acción correctiva en CAPA?',
  ],
  capa: [
    'Sugiere causa raíz típica para deriva de resistencia en tapetes',
    '¿Qué evidencias exige ANSI/ESD S20.20 al cerrar un hallazgo?',
    '¿Cómo configuro equipos y reglas de enrutamiento?',
  ],
  estructura: [
    '¿Cómo funciona la carga masiva Excel/CSV e impresión QR?',
    '¿Qué protocolo S20.20 aplica a un ionizador de banco?',
    'Necesito calibración externa NIST para instrumentos vencidos',
  ],
  calidad: [
    '¿Cuál es la frecuencia recomendada por ANSI/ESD S20.20?',
    '¿Cómo funciona el bloqueo automático al vencer un turno?',
    '¿Dónde diseño un tablero ejecutivo de cumplimiento?',
  ],
  sops: [
    '¿Cómo tienen prioridad nuestros SOPs aprobados en tus respuestas?',
    '¿Qué debe incluir un instructivo de verificación diaria EPA?',
    'Ir a Protocolos y Criterios para revisar checklists',
  ],
  datahub: [
    '¿Cómo publico un tablero al Centro de Control?',
    '¿Qué incluye el Expediente de Auditoría certificada?',
    '¿Cómo programo verificaciones con hora de corte a las 10:00 AM?',
  ],
  admin: [
    '¿Cómo configuro niveles de estructura y folios automáticos?',
    '¿Cómo funciona el modo BYOM con llave propia de IA?',
    '¿Dónde veo el historial de reportes y tableros?',
  ],
};

const TIER_LABELS: Record<CopilotRoutingTier, string> = {
  SEMANTIC_CACHE: 'Caché Semántico ✓',
  FAST_TIER: 'Tier Rápido',
  REASONING_TIER: 'Tier Razonamiento',
  BYOM: 'BYOM Cliente',
  LOCAL_ENGINE: 'Motor Normativo S20.20',
};

function renderSafeMarkdown(text: string): React.ReactNode {
  const lines = String(text || '').split('\n');
  return lines.map((line, lineIdx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={lineIdx} className="h-1.5" />;
    const parts = trimmed.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    const rendered = parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-bold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={idx}
            className="px-1 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-[#0F4C81]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
    if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
      return (
        <div key={lineIdx} className="pl-3 relative leading-relaxed">
          <span className="absolute left-0 text-[#0F4C81] font-bold">•</span>
          <span>{rendered.slice(0)}</span>
        </div>
      );
    }
    return (
      <p key={lineIdx} className="leading-relaxed">
        {rendered}
      </p>
    );
  });
}

export const RayitoFloatingWidget: React.FC<RayitoFloatingWidgetProps> = ({
  open,
  enabled,
  onToggleOpen,
  activeModule,
  activeAssetId,
  activeAssetType,
  onAskCopilot,
  onSubmitQuoteRequest,
  onExecuteNavigationAction,
}) => {
  const moduleLabel = MODULE_DISPLAY_LABELS[activeModule] || 'Operación ESD';
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [quota, setQuota] = useState<CopilotQuotaSnapshotDto | null>(null);
  const [messages, setMessages] = useState<RayitoMessage[]>([
    {
      id: 'rayito-welcome',
      role: 'assistant',
      text: `Hola, soy **AgenteESD ⚡**, tu copiloto normativo y operativo. Respondo combinando tus **SOPs aprobados**, la norma **ANSI/ESD S20.20** y los **datos vivos de tu planta**. Si necesitas ir a otro módulo, te doy un acceso directo.`,
      severity: 'INFO',
    },
  ]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, open]);

  const quickPrompts = useMemo(() => {
    const base = MODULE_QUICK_PROMPTS[activeModule] || MODULE_QUICK_PROMPTS.dashboard;
    if (activeAssetId) {
      return [`Diagnóstico técnico y cumplimiento del activo ${activeAssetId}`, ...base.slice(0, 2)];
    }
    return base;
  }, [activeModule, activeAssetId]);

  if (!enabled) return null;

  const sendPrompt = async (promptText: string) => {
    const cleaned = promptText.trim();
    if (!cleaned || loading) return;

    const history: CopilotChatTurn[] = messages
      .filter((m) => m.id !== 'rayito-welcome')
      .slice(-8)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        text: m.text.slice(0, 900),
      }));

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: cleaned },
    ]);
    setInput('');
    setLoading(true);

    try {
      const res = await onAskCopilot({
        pregunta: cleaned,
        modulo_contexto: activeModule,
        id_activo: activeAssetId,
        tipo_activo: activeAssetType,
        history,
      });

      if (!res?.success) {
        toast.error(res?.error || 'AgenteESD no pudo responder en este momento.');
        return;
      }

      if (res.quota_snapshot) {
        setQuota(res.quota_snapshot);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.summary_markdown || 'Sin respuesta generada.',
          severity: res.severity_badge,
          steps: res.procedure_steps,
          metrics: res.live_metrics_cards,
          citations: res.citations,
          b2b: res.b2b_recommendation,
          suggestedActions: res.suggested_actions,
          modelUsed: res.model_used,
          routingTier: res.routing_tier,
          cacheHit: res.cache_hit,
          isKnowledgeGap: res.is_knowledge_gap,
        },
      ]);
    } catch (err: unknown) {
      toast.error('Error al consultar a Rayito', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRequestQuote = async (msgId: string, b2b: AgenticB2BRecommendation) => {
    if (!onSubmitQuoteRequest) return;
    // Zero-Prompt-Leak: nunca enviar el texto literal del chat del usuario a Comercial
    const res = await onSubmitQuoteRequest({
      id_solucion: b2b.id_solucion,
      origen_disparo: 'COPILOTO_IA',
      id_activo_origen: activeAssetId,
      contexto_tecnico_json: {
        tipo_activo: activeAssetType,
        modulo_origen: activeModule,
        categoria_canonica: b2b.categoria,
        sku_o_servicio_ref: b2b.sku_o_servicio_ref,
        titulo_prescriptivo: b2b.titulo_prescriptivo,
      },
    });
    if (res?.success) {
      toast.success(res.message || `Solicitud enviada a Comercial (${res.lead_id || ''})`);
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, quoteSubmitted: true } : m))
      );
    } else {
      toast.error(res?.error || 'No se pudo enviar la solicitud comercial.');
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 print:hidden">
      {open && (
        <section
          aria-label="Rayito Copiloto ESD"
          className={`${
            expanded ? 'w-[540px] h-[680px]' : 'w-[400px] h-[560px]'
          } max-w-[92vw] max-h-[82vh] rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col transition-all`}
        >
          {/* Header AgenteESD ⚡ */}
          <div className="px-4 py-3 bg-gradient-to-r from-[#0F4C81] via-[#155e9e] to-[#0F4C81] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 font-black text-lg grid place-items-center shadow-xs shrink-0">
                ⚡
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold leading-tight flex items-center gap-1.5">
                  <span>AgenteESD</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-white/15 text-[9px] font-bold uppercase">
                    Copiloto Normativo
                  </span>
                </div>
                <div className="text-[11px] text-sky-100 truncate">
                  Contexto: {moduleLabel}
                  {activeAssetId ? ` · ${activeAssetId}` : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                title={expanded ? 'Tamaño compacto' : 'Expandir panel'}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
              >
                {expanded ? '↙' : '↗'}
              </button>
              <button
                type="button"
                onClick={() => onToggleOpen(false)}
                aria-label="Minimizar AgenteESD"
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Medidor de Consultas Inteligentes */}
          {quota && (
            <div className="px-4 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px] shrink-0">
              {quota.billing_mode === 'BYOM_UNLIMITED' ? (
                <>
                  <span className="font-bold text-indigo-800">
                    Consultas Inteligentes: {quota.used_queries.toLocaleString()} (BYOM Ilimitado)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold">
                    Llave Propia
                  </span>
                </>
              ) : (
                <>
                  <span className="font-semibold text-slate-700">
                    Consultas Inteligentes:{' '}
                    <strong
                      className={
                        quota.alert_level === 'LIMIT_100'
                          ? 'text-rose-700'
                          : quota.alert_level === 'WARNING_80'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }
                    >
                      {quota.used_queries.toLocaleString()} / {quota.max_queries.toLocaleString()} ({quota.pct}%)
                    </strong>
                  </span>
                  {quota.alert_level !== 'OK' && (
                    <button
                      type="button"
                      onClick={() =>
                        onExecuteNavigationAction({
                          id: 'quota-billing',
                          label: 'Ver Suscripción',
                          target_module: 'billing',
                          action_kind: 'NAVIGATE',
                        })
                      }
                      className="px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-extrabold cursor-pointer"
                    >
                      {quota.alert_level === 'LIMIT_100' ? 'Recargar cuota' : 'Alerta 80%'}
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Mensajes */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#f8fafc] text-xs">
            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#0F4C81] text-white px-3.5 py-2.5 leading-relaxed shadow-2xs">
                    {msg.text}
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-[94%] rounded-2xl rounded-bl-sm bg-white border border-slate-200 px-3.5 py-2.5 space-y-2 shadow-2xs text-slate-800">
                    <div className="space-y-1">{renderSafeMarkdown(msg.text)}</div>

                    {msg.metrics && msg.metrics.length > 0 && (
                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        {msg.metrics.slice(0, 4).map((mc, i) => (
                          <div
                            key={i}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5"
                          >
                            <div className="text-[10px] text-slate-500 font-semibold">{mc.label}</div>
                            <div className="text-xs font-extrabold text-slate-900 truncate">{mc.value}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.steps && msg.steps.length > 0 && (
                      <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-700 bg-slate-50 rounded-lg p-2 border border-slate-100">
                        {msg.steps.slice(0, 4).map((st, idx) => (
                          <li key={idx}>{st}</li>
                        ))}
                      </ol>
                    )}

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {msg.citations.slice(0, 3).map((c, idx) => (
                          <span
                            key={idx}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              c.priority_tier === 1
                                ? 'bg-emerald-100 text-emerald-800'
                                : c.priority_tier === 2
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            Capa {c.priority_tier} · {c.citation_ref}
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                      <div className="flex flex-col gap-1.5 pt-1 border-t border-slate-100">
                        {msg.suggestedActions.map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => onExecuteNavigationAction(act)}
                            className="w-full text-left px-3 py-1.5 rounded-lg bg-[#eef4fb] hover:bg-blue-100 border border-blue-200 text-[#0F4C81] font-bold text-[11px] cursor-pointer transition-colors"
                          >
                            {act.label} →
                          </button>
                        ))}
                      </div>
                    )}

                    {msg.b2b && onSubmitQuoteRequest && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 space-y-1.5">
                        <div className="text-[11px] font-bold text-amber-950">
                          {msg.b2b.titulo_prescriptivo}
                        </div>
                        {msg.quoteSubmitted ? (
                          <span className="inline-block text-[10px] font-bold text-emerald-800">
                            ✓ Solicitud enviada al equipo comercial
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRequestQuote(msg.id, msg.b2b!)}
                            className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold cursor-pointer"
                          >
                            {msg.b2b.cta_label || 'Solicitar cotización'}
                          </button>
                        )}
                      </div>
                    )}

                    {(msg.routingTier || msg.modelUsed) && (
                      <div className="text-[10px] text-slate-400 font-medium pt-0.5 flex items-center justify-between">
                        <span>
                          {msg.routingTier ? TIER_LABELS[msg.routingTier] : msg.modelUsed}
                        </span>
                        {msg.cacheHit && <span className="text-emerald-700 font-bold">0 tokens</span>}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-white border border-slate-200 px-3.5 py-2 text-xs text-slate-500 font-semibold">
                  ⚡ AgenteESD consultando SOPs, norma ANSI/ESD S20.20 y datos vivos de planta...
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Prompts contextuales + Input */}
          <div className="px-3 py-2.5 border-t border-slate-200 bg-white space-y-2 shrink-0">
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {quickPrompts.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendPrompt(qp)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#eef4fb] hover:text-[#0F4C81] text-slate-700 text-[11px] font-semibold whitespace-nowrap cursor-pointer shrink-0 transition-colors"
                >
                  {qp}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendPrompt(input);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Pregúntale a AgenteESD ⚡ sobre ${moduleLabel}...`}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[#0F4C81]"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="px-3.5 py-2 rounded-xl bg-[#0F4C81] hover:bg-[#0c3d68] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Enviar
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Burbuja Flotante Omnipresente */}
      <button
        type="button"
        onClick={() => onToggleOpen(!open)}
        aria-label="Abrir AgenteESD Copiloto Normativo"
        className="inline-flex items-center gap-2.5 pl-3 pr-4 py-2.5 rounded-full bg-gradient-to-r from-[#0F4C81] to-[#1d6fa5] hover:brightness-110 text-white shadow-xl cursor-pointer transition-all"
      >
        <span className="w-8 h-8 rounded-full bg-amber-400 text-slate-950 font-black text-base grid place-items-center shadow-xs">
          ⚡
        </span>
        <div className="text-left leading-tight">
          <div className="text-xs font-extrabold">AgenteESD · Copiloto</div>
          <div className="text-[10px] text-sky-100 truncate max-w-[160px]">{moduleLabel}</div>
        </div>
      </button>
    </div>
  );
};
