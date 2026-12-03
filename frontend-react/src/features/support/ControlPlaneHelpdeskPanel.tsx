import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  SupportAgentAssistResponse,
  SupportFormFieldSchemaDto,
  SupportFormFieldType,
  SupportFormSchemaDto,
  SupportJitAuditLogEntryDto,
  SupportSlaPolicyDto,
  SupportTicketCategory,
  SupportTicketDto,
  SupportTicketSeverity,
  SupportTicketStatus,
  TenantSupportJitGrantDto,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  canSaasRolePerform,
  normalizeControlPlaneRole,
} from '../../../../src/domain/services/SaasOrchestrationService';
import {
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_SEVERITIES,
} from '../../../../src/domain/services/SupportUxOrchestrationService';

type HelpdeskSubTab = 'queue' | 'sla_forms';
export type HelpdeskExecutiveFocus = 'inbox' | 'assist' | 'remote' | 'sla_forms';

const FOCUS_TITLES: Record<HelpdeskExecutiveFocus, { title: string; subtitle: string }> = {
  inbox: {
    title: 'Bandeja de Soporte por Región',
    subtitle: 'Atención de solicitudes de clientes con relojes de respuesta por plan y severidad.',
  },
  assist: {
    title: 'Asistente de Solución para Soporte',
    subtitle: 'Selecciona una solicitud para ver pasos sugeridos, guías de configuración y respuesta rápida.',
  },
  remote: {
    title: 'Accesos Remotos Autorizados por el Cliente',
    subtitle: 'Sesiones temporales (máx. 24h) autorizadas por el administrador del cliente con registro de auditoría.',
  },
  sla_forms: {
    title: 'Tiempos de Respuesta (SLA) y Formularios de Soporte',
    subtitle: 'Define metas de atención por plan y las preguntas que responde el cliente al levantar una solicitud.',
  },
};

const SLA_STYLES: Record<string, string> = {
  ON_TRACK: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AT_RISK: 'bg-amber-50 text-amber-800 border-amber-200',
  BREACHED: 'bg-rose-50 text-rose-700 border-rose-200',
  MET: 'bg-sky-50 text-sky-700 border-sky-200',
};

export const ControlPlaneHelpdeskPanel: React.FC<{
  initialSubTab?: HelpdeskSubTab;
  focusSection?: HelpdeskExecutiveFocus;
}> = ({ initialSubTab = 'queue', focusSection = 'inbox' }) => {
  const { repositories, session } = useEnterpriseContext();
  const canonicalRole = normalizeControlPlaneRole(session?.rol);
  const isOwner = canonicalRole === 'SAAS_OWNER';
  const canConfigAssist = canSaasRolePerform(session?.rol, 'JIT_CONFIG_ASSIST');

  const [subTab, setSubTab] = useState<HelpdeskSubTab>(
    focusSection === 'sla_forms' ? 'sla_forms' : initialSubTab
  );

  useEffect(() => {
    setSubTab(focusSection === 'sla_forms' ? 'sla_forms' : initialSubTab);
  }, [focusSection, initialSubTab]);
  const [assignedPods, setAssignedPods] = useState<string[]>([]);
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [slaPolicies, setSlaPolicies] = useState<SupportSlaPolicyDto[]>([]);
  const [formSchemas, setFormSchemas] = useState<SupportFormSchemaDto[]>([]);
  const [activeJitGrants, setActiveJitGrants] = useState<TenantSupportJitGrantDto[]>([]);
  const [jitAuditLogs, setJitAuditLogs] = useState<SupportJitAuditLogEntryDto[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string>('');
  const [assist, setAssist] = useState<SupportAgentAssistResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Mensaje de soporte
  const [msgBody, setMsgBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);

  // JIT Action Form
  const [jitDetail, setJitDetail] = useState('Verificación de logs de gateway RTLS y claims OIDC');

  // Editor SLA (SAAS_OWNER)
  const [slaPlan, setSlaPlan] = useState('ENTERPRISE_AI');
  const [slaSev, setSlaSev] = useState<SupportTicketSeverity>('ALTA');
  const [slaFrMin, setSlaFrMin] = useState('30');
  const [slaResMin, setSlaResMin] = useState('240');
  const [slaEscPct, setSlaEscPct] = useState('75');

  // Editor Formulario Dinámico (SAAS_OWNER)
  const [schemaCat, setSchemaCat] = useState<SupportTicketCategory>('RTLS_HARDWARE');
  const [newFieldKey, setNewFieldKey] = useState('');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<SupportFormFieldType>('TEXT');
  const [newFieldOptions, setNewFieldOptions] = useState('');
  const [newFieldReq, setNewFieldReq] = useState(true);

  const loadQueue = async () => {
    setLoading(true);
    try {
      const res = await repositories.support.getControlPlaneQueue();
      if (res?.success) {
        setAssignedPods(res.assigned_pods || []);
        setTickets(res.tickets || []);
        setSlaPolicies(res.sla_policies || []);
        setFormSchemas(res.form_schemas || []);
        setActiveJitGrants(res.active_jit_grants || []);
        setJitAuditLogs(res.jit_audit_logs || []);
        if (!selectedTicketId && res.tickets?.length > 0) {
          setSelectedTicketId(res.tickets[0].id_ticket_soporte);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueue();
  }, [repositories]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id_ticket_soporte === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  useEffect(() => {
    if (!selectedTicketId) {
      setAssist(null);
      return;
    }
    repositories.support
      .getAgentAssist(selectedTicketId)
      .then((res) => {
        if (res?.success) setAssist(res);
      })
      .catch(() => {});
  }, [selectedTicketId, repositories]);

  const handlePostMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !msgBody.trim()) return;
    setSendingMsg(true);
    try {
      const res = await repositories.support.postTicketMessage({
        id_ticket_soporte: selectedTicket.id_ticket_soporte,
        body: msgBody.trim(),
        is_internal_note: isInternalNote,
      });
      if (res?.success) {
        toast.success(isInternalNote ? 'Nota interna de soporte guardada' : 'Respuesta enviada al cliente');
        setMsgBody('');
        await loadQueue();
      } else {
        toast.error(res?.error || 'No se pudo publicar el mensaje.');
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleUpdateTicket = async (patch: { estado?: SupportTicketStatus; assigned_tier?: 'L1' | 'L2' }) => {
    if (!selectedTicket) return;
    const res = await repositories.support.updateTicketStatus({
      id_ticket_soporte: selectedTicket.id_ticket_soporte,
      ...patch,
    });
    if (res?.success) {
      toast.success(`Ticket ${selectedTicket.id_ticket_soporte} actualizado`);
      await loadQueue();
    } else {
      toast.error(res?.error || 'Error actualizando ticket.');
    }
  };

  const handleRunJitAction = async (grant: TenantSupportJitGrantDto, actionCode: 'READ_ONLY_DIAG' | 'CONFIG_ASSIST') => {
    const res = await repositories.support.executeJitAction({
      grant_id: grant.grant_id,
      action_code: actionCode,
      target_resource: selectedTicket?.categoria || 'tenant_diagnostics',
      detail: jitDetail.trim() || `Acción ${actionCode} sobre ${grant.tenant_id}`,
    });
    if (res?.success) {
      toast.success(`Acción JIT (${actionCode}) registrada en bitácora inmutable`);
      await loadQueue();
    } else {
      toast.error(res?.error || 'Acción JIT rechazada.');
    }
  };

  const handleSaveSla = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await repositories.support.saveSlaPolicy({
      plan_codigo: slaPlan,
      severidad: slaSev,
      first_response_minutes: Number(slaFrMin || 30),
      resolution_minutes: Number(slaResMin || 240),
      auto_escalate_l2_pct: Number(slaEscPct || 75),
      activo: true,
    });
    if (res?.success) {
      toast.success(`Política SLA ${slaPlan} / ${slaSev} actualizada`);
      await loadQueue();
    } else {
      toast.error(res?.error || 'Error guardando SLA.');
    }
  };

  const editingSchema = useMemo(
    () =>
      formSchemas.find((s) => s.categoria === schemaCat) || {
        categoria: schemaCat,
        titulo: `Formulario ${schemaCat}`,
        fields: [],
      },
    [formSchemas, schemaCat]
  );

  const handleAddDynamicField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldKey.trim() || !newFieldLabel.trim()) return;
    const nextField: SupportFormFieldSchemaDto = {
      field_key: newFieldKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
      label: newFieldLabel.trim(),
      field_type: newFieldType,
      required: newFieldReq,
      options:
        newFieldType === 'SELECT'
          ? newFieldOptions
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
    };
    const nextFields = [
      ...editingSchema.fields.filter((f) => f.field_key !== nextField.field_key),
      nextField,
    ];
    const res = await repositories.support.saveFormSchema({
      ...editingSchema,
      fields: nextFields,
    });
    if (res?.success) {
      toast.success(`Pregunta "${nextField.label}" agregada a ${schemaCat}`);
      setNewFieldKey('');
      setNewFieldLabel('');
      setNewFieldOptions('');
      await loadQueue();
    } else {
      toast.error(res?.error || 'Error guardando pregunta dinámica.');
    }
  };

  const handleRemoveDynamicField = async (fieldKey: string) => {
    const res = await repositories.support.saveFormSchema({
      ...editingSchema,
      fields: editingSchema.fields.filter((f) => f.field_key !== fieldKey),
    });
    if (res?.success) {
      toast.success('Pregunta eliminada del formulario');
      await loadQueue();
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">
            {FOCUS_TITLES[focusSection].title}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">{FOCUS_TITLES[focusSection].subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1">
            {assignedPods.map((p) => (
              <span key={p} className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-mono text-[10px] font-bold">
                Región {p}
              </span>
            ))}
          </div>
          {isOwner && (
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => setSubTab('queue')}
                className={`px-3 py-1 rounded-md cursor-pointer ${subTab === 'queue' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
              >
                Bandeja y Asistente
              </button>
              <button
                type="button"
                onClick={() => setSubTab('sla_forms')}
                className={`px-3 py-1 rounded-md cursor-pointer ${subTab === 'sla_forms' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
              >
                Tiempos de Respuesta y Formularios
              </button>
            </div>
          )}
        </div>
      </Card>

      {focusSection === 'remote' && subTab === 'queue' && (
        <Card className="p-3.5 border-indigo-200 bg-indigo-50/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-extrabold text-indigo-900">
              Accesos Remotos Temporales Activos: {activeJitGrants.length}
            </span>
            <span className="text-indigo-700 ml-2">
              · {jitAuditLogs.length} acción(es) auditadas con respaldo legal de autorización del cliente.
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-[10px] font-bold text-indigo-800">
            Expiración automática 24h
          </span>
        </Card>
      )}

      {focusSection === 'assist' && subTab === 'queue' && (
        <Card className="p-3.5 border-emerald-200 bg-emerald-50/40 text-xs text-emerald-900">
          <span className="font-extrabold">Asistente de Solución Activo:</span> selecciona cualquier solicitud en la bandeja izquierda para visualizar diagnóstico guiado, pasos de resolución y respuesta sugerida en 1 clic.
        </Card>
      )}

      {subTab === 'queue' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Lista de solicitudes por región */}
          <Card className="xl:col-span-3 p-3 space-y-2">
            <div className="text-xs font-bold text-slate-700 px-1">
              Solicitudes en tu Región ({tickets.length})
            </div>
            {loading ? (
              <div className="text-xs text-slate-500 p-3">Cargando bandeja regional...</div>
            ) : tickets.length === 0 ? (
              <div className="text-xs text-slate-500 p-3">Sin solicitudes abiertas en tu región.</div>
            ) : (
              <div className="space-y-1.5 max-h-[540px] overflow-y-auto">
                {tickets.map((t) => {
                  const active = t.id_ticket_soporte === selectedTicketId;
                  return (
                    <button
                      key={t.id_ticket_soporte}
                      type="button"
                      onClick={() => setSelectedTicketId(t.id_ticket_soporte)}
                      className={`w-full text-left p-2.5 rounded-lg border text-xs cursor-pointer ${
                        active ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono font-bold text-slate-900">{t.id_ticket_soporte}</span>
                        <span className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${SLA_STYLES[t.sla_status] || ''}`}>
                          {t.sla_status} ({t.sla_elapsed_pct}%)
                        </span>
                      </div>
                      <div className="font-semibold text-slate-800 line-clamp-2 mt-0.5">{t.asunto}</div>
                      <div className="text-[10px] font-mono text-slate-500 mt-1 flex flex-wrap gap-1">
                        <span className="px-1 rounded bg-sky-50 text-sky-700 font-bold">{t.pod_code}</span>
                        <span className="px-1 rounded bg-slate-100">{t.assigned_tier}</span>
                        <span>{t.severidad}</span>
                        {t.auto_escalated_l2 && <span className="text-rose-700 font-bold">AUTO-L2</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Detalle del Ticket + Conversación + JIT */}
          <Card className="xl:col-span-5 p-4 space-y-3">
            {selectedTicket ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-slate-200">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{selectedTicket.asunto}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {selectedTicket.razon_social} · Pod {selectedTicket.pod_code} · Plan {selectedTicket.plan_codigo} · {selectedTicket.created_by_email}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleUpdateTicket({ assigned_tier: 'L2', estado: 'ESCALADO_L2' })}
                      className="px-2 py-1 rounded border border-amber-300 bg-amber-50 text-amber-800 font-bold cursor-pointer"
                    >
                      Escalar L2
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateTicket({ estado: 'RESUELTO' })}
                      className="px-2 py-1 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 font-bold cursor-pointer"
                    >
                      Marcar Resuelto
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-700">{selectedTicket.descripcion}</p>

                {/* Respuestas Dinámicas JSONB */}
                {Object.keys(selectedTicket.form_answers_json || {}).length > 0 && (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-2.5 text-[11px] space-y-1">
                    <div className="font-bold text-indigo-900">Respuestas del Formulario Dinámico (JSONB):</div>
                    {Object.entries(selectedTicket.form_answers_json).map(([k, v]) => (
                      <div key={k} className="font-mono text-slate-700">
                        • <strong>{k}</strong>: {String(v)}
                      </div>
                    ))}
                  </div>
                )}

                {/* Hilo de Mensajes */}
                <div className="space-y-2 max-h-[210px] overflow-y-auto pt-1">
                  {(selectedTicket.messages || []).map((m) => (
                    <div
                      key={m.message_id}
                      className={`rounded-lg border p-2.5 text-xs ${
                        m.is_internal_note
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                        <span>
                          {m.is_internal_note ? '🔒 NOTA INTERNA (oculta al cliente) · ' : '💬 '}
                          {m.author_email} ({m.author_role})
                        </span>
                        <span>{String(m.created_at).slice(11, 16)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-line">{m.body}</p>
                    </div>
                  ))}
                </div>

                <form onSubmit={handlePostMessage} className="space-y-2 pt-2 border-t border-slate-200 text-xs">
                  <textarea
                    rows={3}
                    value={msgBody}
                    onChange={(e) => setMsgBody(e.target.value)}
                    placeholder={isInternalNote ? 'Escribe una nota interna para L1/L2...' : 'Escribe una respuesta visible para el cliente...'}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isInternalNote}
                        onChange={(e) => setIsInternalNote(e.target.checked)}
                      />
                      <span>Nota Interna de Soporte (invisible al cliente)</span>
                    </label>
                    <button
                      type="submit"
                      disabled={sendingMsg || !msgBody.trim()}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isInternalNote ? 'Guardar Nota Interna' : 'Responder al Cliente'}
                    </button>
                  </div>
                </form>

                {/* Sesiones JIT Activas para este Tenant */}
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <div className="text-xs font-bold text-slate-800">
                    Tokens JIT 24h Activos en tus Pods ({activeJitGrants.length})
                  </div>
                  {activeJitGrants.length === 0 ? (
                    <div className="text-[11px] text-slate-500">
                      El cliente no ha otorgado un pase JIT activo. Solicítalo al CLIENT_ADMIN si necesitas diagnóstico directo.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={jitDetail}
                        onChange={(e) => setJitDetail(e.target.value)}
                        placeholder="Detalle técnico a registrar en la bitácora inmutable JIT..."
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      {activeJitGrants.map((g) => (
                        <div key={g.grant_id} className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-mono font-bold text-emerald-900">
                              {g.grant_id} · {g.tenant_id} ({g.access_scope})
                            </div>
                            <div className="text-[11px] text-slate-600">{g.reason}</div>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRunJitAction(g, 'READ_ONLY_DIAG')}
                              className="px-2 py-1 rounded bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Diagnóstico L1/L2
                            </button>
                            {canConfigAssist && g.access_scope === 'CONFIG_ASSIST' && (
                              <button
                                type="button"
                                onClick={() => handleRunJitAction(g, 'CONFIG_ASSIST')}
                                className="px-2 py-1 rounded bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Asistencia Config L2
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {jitAuditLogs.length > 0 && (
                    <div className="text-[10px] font-mono text-slate-500 pt-1">
                      Última auditoría JIT: [{jitAuditLogs[0].grant_id}] {jitAuditLogs[0].staff_email} · {jitAuditLogs[0].action_code} ({jitAuditLogs[0].detail})
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-400">Selecciona un ticket de la cola regional.</div>
            )}
          </Card>

          {/* Copiloto del Ingeniero de Soporte (Support Agent Assist) */}
          <Card className="xl:col-span-4 p-4 space-y-3 border-indigo-200 bg-indigo-50/30">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-indigo-950">
                🤖 Support Agent Assist (Copiloto Soporte)
              </h3>
              {assist && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-mono text-[10px] font-bold">
                  Confianza {assist.confidence_pct}%
                </span>
              )}
            </div>
            {assist ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg bg-white border border-indigo-200 p-3 space-y-1">
                  <div className="font-bold text-slate-900">Diagnóstico Probable</div>
                  <p className="text-slate-700">{assist.probable_diagnosis}</p>
                </div>

                <div className={`rounded-lg border p-2.5 font-semibold ${
                  assist.recommended_escalation === 'ESCALATE_L2'
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}>
                  Recomendación: {assist.recommended_escalation} — {assist.escalation_reason}
                </div>

                <div className="space-y-1.5">
                  <div className="font-bold text-slate-900">Runbook Guiado de Resolución</div>
                  <ol className="list-decimal list-inside space-y-1 text-slate-700">
                    {assist.guided_steps.map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ol>
                </div>

                {assist.product_docs_citations.length > 0 && (
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900">Guías Oficiales `PRODUCT_DOCS` Citadas</div>
                    {assist.product_docs_citations.map((doc) => (
                      <div key={doc.doc_id} className="rounded bg-white border border-slate-200 p-2">
                        <div className="font-mono text-[10px] font-bold text-indigo-700">
                          {doc.doc_id} · {doc.modulo.toUpperCase()}
                        </div>
                        <div className="font-semibold text-slate-800">{doc.titulo}</div>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsInternalNote(false);
                    setMsgBody(assist.draft_client_reply);
                    toast.success('Borrador copiado al editor de respuesta al cliente');
                  }}
                  className="w-full py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold cursor-pointer"
                >
                  Insertar Borrador de Respuesta al Cliente
                </button>
              </div>
            ) : (
              <div className="text-xs text-slate-500">
                Abre cualquier ticket para recibir diagnóstico asistido, citas PRODUCT_DOCS y borrador de respuesta.
              </div>
            )}
          </Card>
        </div>
      )}

      {subTab === 'sla_forms' && isOwner && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Motor de SLAs Configurables */}
          <Card className="lg:col-span-6 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Políticas SLA Configurables (`support_sla_policies`)
              </h3>
              <p className="text-xs text-slate-500">
                Define tiempos objetivo de Primera Respuesta, Resolución y umbral de escalamiento automático `L1 → L2`.
              </p>
            </div>
            <form onSubmit={handleSaveSla} className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Plan Comercial</label>
                <EnterpriseSelect
                  searchable={false}
                  value={slaPlan}
                  onChange={setSlaPlan}
                  options={[
                    { value: 'ENTERPRISE_AI', label: 'ENTERPRISE_AI' },
                    { value: 'PRO_MULTI_SITE', label: 'PRO_MULTI_SITE' },
                    { value: 'STARTER_EPA', label: 'STARTER_EPA' },
                  ]}
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Severidad</label>
                <EnterpriseSelect
                  searchable={false}
                  value={slaSev}
                  onChange={(v) => setSlaSev(v as SupportTicketSeverity)}
                  options={SUPPORT_TICKET_SEVERITIES.map((s) => ({ value: s.code, label: s.code }))}
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">1.ª Respuesta (min)</label>
                <input type="number" min="5" value={slaFrMin} onChange={(e) => setSlaFrMin(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Resolución (min)</label>
                <input type="number" min="15" value={slaResMin} onChange={(e) => setSlaResMin(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono" />
              </div>
              <div className="col-span-2 flex items-end gap-2">
                <div className="flex-1">
                  <label className="block font-bold text-slate-700 mb-1">Umbral Auto-Escalamiento L1 → L2 (%)</label>
                  <input type="number" min="50" max="99" value={slaEscPct} onChange={(e) => setSlaEscPct(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono" />
                </div>
                <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 text-white font-bold cursor-pointer">
                  Guardar SLA
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden text-xs">
              {slaPolicies.map((p) => (
                <div key={p.policy_id} className="px-3 py-2 flex items-center justify-between bg-white">
                  <span className="font-mono font-bold text-slate-900">
                    {p.plan_codigo} · {p.severidad}
                  </span>
                  <span className="font-mono text-[11px] text-slate-600">
                    1ª resp: {p.first_response_minutes}m · Res: {p.resolution_minutes}m · Escala L2 ≥ {p.auto_escalate_l2_pct}%
                  </span>
                </div>
              ))}
            </div>
          </Card>

          {/* Constructor Dinámico de Formularios de Ticket */}
          <Card className="lg:col-span-6 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Constructor Dinámico de Preguntas (`support_form_schemas`)
              </h3>
              <p className="text-xs text-slate-500">
                Edita en caliente los campos estructurados que se solicitan al cliente según la categoría del ticket (almacenados en JSONB).
              </p>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">Categoría a Editar</label>
              <EnterpriseSelect
                searchable={false}
                value={schemaCat}
                onChange={(v) => setSchemaCat(v as SupportTicketCategory)}
                options={SUPPORT_TICKET_CATEGORIES.map((c) => ({ value: c.code, label: c.label }))}
              />
            </div>

            <form onSubmit={handleAddDynamicField} className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Clave Campo (JSONB) *</label>
                <input type="text" required value={newFieldKey} onChange={(e) => setNewFieldKey(e.target.value)} placeholder="ej. firmware_version" className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Tipo de Campo</label>
                <EnterpriseSelect
                  searchable={false}
                  value={newFieldType}
                  onChange={(v) => setNewFieldType(v as SupportFormFieldType)}
                  options={[
                    { value: 'TEXT', label: 'Texto corto' },
                    { value: 'TEXTAREA', label: 'Texto largo' },
                    { value: 'SELECT', label: 'Lista de opciones' },
                    { value: 'NUMBER', label: 'Numérico' },
                    { value: 'BOOLEAN', label: 'Sí / No' },
                  ]}
                />
              </div>
              <div className="col-span-2">
                <label className="block font-bold text-slate-600 mb-1">Pregunta Visible al Cliente *</label>
                <input type="text" required value={newFieldLabel} onChange={(e) => setNewFieldLabel(e.target.value)} placeholder="Ej. Versión de firmware de la antena" className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5" />
              </div>
              {newFieldType === 'SELECT' && (
                <div className="col-span-2">
                  <label className="block font-bold text-slate-600 mb-1">Opciones (separadas por coma)</label>
                  <input type="text" value={newFieldOptions} onChange={(e) => setNewFieldOptions(e.target.value)} placeholder="Opción 1, Opción 2, Opción 3" className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5" />
                </div>
              )}
              <div className="col-span-2 flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={newFieldReq} onChange={(e) => setNewFieldReq(e.target.checked)} />
                  <span>Obligatorio</span>
                </label>
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer">
                  + Agregar Pregunta
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden text-xs">
              {editingSchema.fields.map((f) => (
                <div key={f.field_key} className="px-3 py-2 flex items-center justify-between gap-2 bg-white">
                  <div>
                    <span className="font-bold text-slate-900">{f.label}</span>{' '}
                    <span className="font-mono text-[10px] text-slate-500">
                      ({f.field_key} · {f.field_type}{f.required ? ' · REQ' : ''})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveDynamicField(f.field_key)}
                    className="px-2 py-0.5 rounded border border-rose-200 text-rose-600 text-[11px] font-semibold cursor-pointer"
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
