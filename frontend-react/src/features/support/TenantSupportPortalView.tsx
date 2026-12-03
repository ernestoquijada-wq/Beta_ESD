import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  SupportFormSchemaDto,
  SupportJitAuditLogEntryDto,
  SupportTicketCategory,
  SupportTicketDto,
  SupportTicketSeverity,
  TenantSupportJitGrantDto,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_SEVERITIES,
} from '../../../../src/domain/services/SupportUxOrchestrationService';

const SLA_BADGE_STYLES: Record<string, string> = {
  ON_TRACK: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  AT_RISK: 'bg-amber-50 text-amber-800 border-amber-200',
  BREACHED: 'bg-rose-50 text-rose-700 border-rose-200',
  MET: 'bg-sky-50 text-sky-700 border-sky-200',
};

export const TenantSupportPortalView: React.FC = () => {
  const { repositories, session, activeSiteId, entitlements } = useEnterpriseContext();
  const [podCode, setPodCode] = useState('MX-BAJIO');
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [schemas, setSchemas] = useState<SupportFormSchemaDto[]>([]);
  const [jitGrants, setJitGrants] = useState<TenantSupportJitGrantDto[]>([]);
  const [jitAuditLogs, setJitAuditLogs] = useState<SupportJitAuditLogEntryDto[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Nuevo Ticket
  const [categoria, setCategoria] = useState<SupportTicketCategory>('RTLS_HARDWARE');
  const [severidad, setSeveridad] = useState<SupportTicketSeverity>('MEDIA');
  const [asunto, setAsunto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [dynamicAnswers, setDynamicAnswers] = useState<Record<string, string | number | boolean>>({});
  const [submitting, setSubmitting] = useState(false);

  // Respuesta del cliente en hilo
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // JIT 24h (solo CLIENT_ADMIN / SAAS_OWNER)
  const canManageJit = ['CLIENT_ADMIN', 'ADMIN', 'SAAS_OWNER'].includes(
    String(session?.rol || '').toUpperCase()
  );
  const [jitScope, setJitScope] = useState<'READ_ONLY_DIAG' | 'CONFIG_ASSIST'>('READ_ONLY_DIAG');
  const [jitHours, setJitHours] = useState('4');
  const [jitReason, setJitReason] = useState('');
  const [grantingJit, setGrantingJit] = useState(false);

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const res = await repositories.support.getTenantWorkspace();
      if (res?.success) {
        setPodCode(res.pod_code || 'MX-BAJIO');
        setTickets(res.tickets || []);
        setSchemas(res.form_schemas || []);
        setJitGrants(res.jit_grants || []);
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
    loadWorkspace();
  }, [repositories]);

  const activeSchema = useMemo(
    () => schemas.find((s) => s.categoria === categoria) || null,
    [schemas, categoria]
  );

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id_ticket_soporte === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asunto.trim() || !descripcion.trim()) return;
    setSubmitting(true);
    try {
      const res = await repositories.support.createTicket({
        categoria,
        severidad,
        asunto: asunto.trim(),
        descripcion: descripcion.trim(),
        form_answers_json: dynamicAnswers,
        session_context_json: {
          modulo_origen: 'soporte_portal',
          id_planta: activeSiteId || session?.id_planta || 'GLOBAL',
          rol_usuario: session?.rol || 'USER',
          plan_codigo: entitlements?.plan_codigo || 'ENTERPRISE_AI',
          user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'web',
        },
      });
      if (res?.success && res.ticket) {
        toast.success(`Ticket ${res.ticket.id_ticket_soporte} enviado al Pod ${res.ticket.pod_code}`);
        setAsunto('');
        setDescripcion('');
        setDynamicAnswers({});
        setSelectedTicketId(res.ticket.id_ticket_soporte);
        await loadWorkspace();
      } else {
        toast.error(res?.error || 'No se pudo crear el ticket.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await repositories.support.postTicketMessage({
        id_ticket_soporte: selectedTicket.id_ticket_soporte,
        body: replyText.trim(),
        is_internal_note: false,
      });
      if (res?.success) {
        setReplyText('');
        toast.success('Mensaje enviado a tu ingeniero de soporte');
        await loadWorkspace();
      }
    } finally {
      setSendingReply(false);
    }
  };

  const handleGrantJit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jitReason.trim()) return;
    setGrantingJit(true);
    try {
      const res = await repositories.support.grantJitToken({
        id_ticket_soporte: selectedTicket?.id_ticket_soporte || null,
        access_scope: jitScope,
        duration_hours: Math.max(1, Math.min(24, Number(jitHours || 4))),
        reason: jitReason.trim(),
      });
      if (res?.success && res.grant) {
        toast.success(`Token JIT ${res.grant.grant_id} autorizado (${jitHours}h · Pod ${res.grant.allowed_pod_code})`);
        setJitReason('');
        await loadWorkspace();
      } else {
        toast.error(res?.error || 'No se pudo otorgar el Token JIT.');
      }
    } finally {
      setGrantingJit(false);
    }
  };

  const handleRevokeJit = async (grantId: string) => {
    const res = await repositories.support.revokeJitToken(grantId);
    if (res?.success) {
      toast.success(`Token JIT ${grantId} revocado inmediatamente`);
      await loadWorkspace();
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">
            Soporte Técnico y Solicitudes (Mesa de Ayuda Regional)
          </h2>
          <p className="text-xs text-slate-500">
            Atención directa con tu Pod Regional asignado, contexto técnico automático, SLA en vivo y control total sobre Acceso Temporal JIT (máx. 24h).
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-mono text-xs font-bold shrink-0">
          Pod Regional: {podCode}
        </span>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 1. Formulario Dinámico de Nuevo Ticket */}
        <Card className="lg:col-span-5 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Abrir Nuevo Ticket de Soporte</h3>
            <p className="text-xs text-slate-500">
              El formulario adapta sus preguntas automáticamente según la categoría seleccionada y adjunta el contexto técnico de tu sesión.
            </p>
          </div>
          <form onSubmit={handleCreateTicket} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Categoría *</label>
                <EnterpriseSelect
                  searchable={false}
                  value={categoria}
                  onChange={(v) => {
                    setCategoria(v as SupportTicketCategory);
                    setDynamicAnswers({});
                  }}
                  options={SUPPORT_TICKET_CATEGORIES.map((c) => ({ value: c.code, label: c.label }))}
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Severidad *</label>
                <EnterpriseSelect
                  searchable={false}
                  value={severidad}
                  onChange={(v) => setSeveridad(v as SupportTicketSeverity)}
                  options={SUPPORT_TICKET_SEVERITIES.map((s) => ({ value: s.code, label: s.label }))}
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Asunto *</label>
              <input
                type="text"
                required
                value={asunto}
                onChange={(e) => setAsunto(e.target.value)}
                placeholder="Ej. Antena Impinj R700 no refleja cruces en Plano 2D"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Descripción Técnica *</label>
              <textarea
                required
                rows={3}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Describe qué estabas realizando, el mensaje observado y el impacto en planta..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>

            {/* Preguntas Dinámicas desde support_form_schemas */}
            {activeSchema && activeSchema.fields.length > 0 && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-2.5">
                <div className="font-bold text-indigo-900 text-[11px]">
                  Preguntas Específicas · {activeSchema.titulo}
                </div>
                {activeSchema.fields.map((f) => (
                  <div key={f.field_key}>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {f.label} {f.required ? '*' : ''}
                    </label>
                    {f.field_type === 'SELECT' && Array.isArray(f.options) ? (
                      <EnterpriseSelect
                        searchable={false}
                        value={String(dynamicAnswers[f.field_key] || '')}
                        placeholder="Selecciona una opción..."
                        onChange={(v) => setDynamicAnswers((prev) => ({ ...prev, [f.field_key]: v }))}
                        options={f.options.map((opt) => ({ value: opt, label: opt }))}
                      />
                    ) : f.field_type === 'BOOLEAN' ? (
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(dynamicAnswers[f.field_key])}
                          onChange={(e) =>
                            setDynamicAnswers((prev) => ({ ...prev, [f.field_key]: e.target.checked }))
                          }
                        />
                        <span>Sí / Confirmado</span>
                      </label>
                    ) : f.field_type === 'TEXTAREA' ? (
                      <textarea
                        rows={2}
                        required={f.required}
                        value={String(dynamicAnswers[f.field_key] || '')}
                        onChange={(e) =>
                          setDynamicAnswers((prev) => ({ ...prev, [f.field_key]: e.target.value }))
                        }
                        placeholder={f.placeholder || ''}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                    ) : (
                      <input
                        type={f.field_type === 'NUMBER' ? 'number' : 'text'}
                        required={f.required}
                        value={String(dynamicAnswers[f.field_key] || '')}
                        onChange={(e) =>
                          setDynamicAnswers((prev) => ({ ...prev, [f.field_key]: e.target.value }))
                        }
                        placeholder={f.placeholder || ''}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-mono text-slate-600">
              Contexto adjunto automáticamente: rol={session?.rol} · planta={activeSiteId || session?.id_planta || 'GLOBAL'} · plan={entitlements?.plan_codigo || 'ENTERPRISE_AI'}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Enviando ticket...' : 'Crear Ticket de Soporte'}
            </button>
          </form>
        </Card>

        {/* 2. Mis Tickets y Conversación */}
        <Card className="lg:col-span-7 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Tickets de Mi Organización ({tickets.length})
            </h3>
            <button type="button" onClick={loadWorkspace} className="text-xs font-semibold text-[var(--token-brand-primary)] hover:underline cursor-pointer">
              Refrescar
            </button>
          </div>
          {loading ? (
            <div className="text-xs text-slate-500 py-4">Cargando tickets...</div>
          ) : tickets.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">No hay tickets registrados.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 space-y-1.5 max-h-[380px] overflow-y-auto">
                {tickets.map((t) => {
                  const active = t.id_ticket_soporte === selectedTicketId;
                  return (
                    <button
                      key={t.id_ticket_soporte}
                      type="button"
                      onClick={() => setSelectedTicketId(t.id_ticket_soporte)}
                      className={`w-full text-left p-2.5 rounded-lg border text-xs cursor-pointer transition ${
                        active ? 'border-[var(--token-brand-primary)] bg-[var(--token-brand-tint)]' : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono font-bold text-slate-900">{t.id_ticket_soporte}</span>
                        <span className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${SLA_BADGE_STYLES[t.sla_status] || ''}`}>
                          SLA {t.sla_status}
                        </span>
                      </div>
                      <div className="font-semibold text-slate-800 line-clamp-1 mt-0.5">{t.asunto}</div>
                      <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                        {t.categoria} · {t.severidad} · {t.estado} ({t.assigned_tier})
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="md:col-span-7 rounded-xl border border-slate-200 bg-slate-50/60 p-3 flex flex-col justify-between gap-3">
                {selectedTicket ? (
                  <>
                    <div className="space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-bold text-slate-900">{selectedTicket.asunto}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                          {selectedTicket.estado} · {selectedTicket.assigned_tier}
                        </span>
                      </div>
                      <p className="text-slate-600">{selectedTicket.descripcion}</p>
                      <div className="text-[11px] font-mono text-slate-500">
                        SLA consumido: <strong>{selectedTicket.sla_elapsed_pct}%</strong> · Vence resolución:{' '}
                        {String(selectedTicket.resolution_due_at).slice(0, 16).replace('T', ' ')} UTC
                      </div>
                      <div className="space-y-1.5 pt-2 border-t border-slate-200 max-h-[190px] overflow-y-auto">
                        {(selectedTicket.messages || []).length === 0 ? (
                          <div className="text-[11px] text-slate-400 italic">Sin mensajes en el hilo aún.</div>
                        ) : (
                          (selectedTicket.messages || []).map((m) => (
                            <div key={m.message_id} className="rounded-lg bg-white border border-slate-200 p-2">
                              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                                <span>{m.author_email} ({m.author_role})</span>
                                <span>{String(m.created_at).slice(11, 16)}</span>
                              </div>
                              <p className="text-slate-800 mt-0.5 whitespace-pre-line">{m.body}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <form onSubmit={handleSendReply} className="flex gap-2">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Responder al ingeniero de soporte..."
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply || !replyText.trim()}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Enviar
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="text-xs text-slate-400">Selecciona un ticket para ver su conversación.</div>
                )}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* 3. Control Exclusivo CLIENT_ADMIN: Acceso Temporal de Soporte JIT (máx. 24h) */}
      {canManageJit && (
        <Card className="p-4 space-y-3 border-amber-200 bg-amber-50/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Acceso Temporal de Soporte Auditado — Token JIT (Máx. 24h · Exclusivo CLIENT_ADMIN)
              </h3>
              <p className="text-xs text-slate-600">
                Ningún ingeniero SaaS puede inspeccionar tu planta sin un pase explícito emitido aquí. Puedes revocarlo en 1 clic y revisar cada acción en la bitácora inmutable.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-mono text-[10px] font-bold">
              ZERO STANDING ACCESS · POD {podCode}
            </span>
          </div>

          <form onSubmit={handleGrantJit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs items-end">
            <div className="md:col-span-3">
              <label className="block font-bold text-slate-700 mb-1">Nivel de Permiso JIT</label>
              <EnterpriseSelect
                searchable={false}
                value={jitScope}
                onChange={(v) => setJitScope(v as 'READ_ONLY_DIAG' | 'CONFIG_ASSIST')}
                options={[
                  { value: 'READ_ONLY_DIAG', label: 'READ_ONLY_DIAG (Solo Lectura L1/L2)' },
                  { value: 'CONFIG_ASSIST', label: 'CONFIG_ASSIST (Asistencia Config L2)' },
                ]}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Vigencia (1–24h)</label>
              <input
                type="number"
                min="1"
                max="24"
                value={jitHours}
                onChange={(e) => setJitHours(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
            <div className="md:col-span-5">
              <label className="block font-bold text-slate-700 mb-1">Motivo / Alcance de la Autorización *</label>
              <input
                type="text"
                required
                value={jitReason}
                onChange={(e) => setJitReason(e.target.value)}
                placeholder="Ej. Diagnosticar error 401 en antena Zebra GW-SMT-RFID-02"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={grantingJit}
                className="w-full py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {grantingJit ? '...' : 'Otorgar Token JIT'}
              </button>
            </div>
          </form>

          {jitGrants.length > 0 && (
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white overflow-hidden">
              {jitGrants.map((g) => {
                const active = !g.revoked_at_utc && new Date(g.expires_at_utc).getTime() > Date.now();
                return (
                  <div key={g.grant_id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono font-bold text-slate-900 mr-2">{g.grant_id}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px] font-bold mr-2">
                        {g.access_scope}
                      </span>
                      <span className="text-slate-700">{g.reason}</span>
                      <div className="text-[10px] font-mono text-slate-500">
                        Pod {g.allowed_pod_code} · Expira: {String(g.expires_at_utc).slice(0, 16).replace('T', ' ')} UTC
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {active ? 'ACTIVO' : g.revoked_at_utc ? 'REVOCADO' : 'EXPIRADO'}
                      </span>
                      {active && (
                        <button
                          type="button"
                          onClick={() => handleRevokeJit(g.grant_id)}
                          className="px-2.5 py-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-bold cursor-pointer"
                        >
                          Revocar ahora
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {jitAuditLogs.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5">
              <div className="text-xs font-bold text-slate-800">
                Bitácora Inmutable de Acciones Ejecutadas bajo Token JIT ({jitAuditLogs.length})
              </div>
              {jitAuditLogs.slice(0, 8).map((a) => (
                <div key={a.audit_id} className="text-[11px] font-mono text-slate-600 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-1">
                  <span>
                    [{a.grant_id}] <strong>{a.staff_email}</strong> ({a.staff_role}) → {a.action_code} en {a.target_resource}: {a.detail}
                  </span>
                  <span>{String(a.created_at).slice(0, 19).replace('T', ' ')}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
