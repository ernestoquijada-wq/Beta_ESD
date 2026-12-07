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
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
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

  const activeJitCount = useMemo(
    () =>
      jitGrants.filter(
        (g) => !g.revoked_at_utc && new Date(g.expires_at_utc).getTime() > Date.now()
      ).length,
    [jitGrants]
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
        toast.success(`Solicitud ${res.ticket.id_ticket_soporte} enviada al Equipo Regional ${res.ticket.pod_code}`);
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
        toast.success(
          `Acceso Temporal Autorizado (${jitHours}h · Equipo Regional ${res.grant.allowed_pod_code})`
        );
        setJitReason('');
        await loadWorkspace();
      } else {
        toast.error(res?.error || 'No se pudo otorgar el acceso temporal.');
      }
    } finally {
      setGrantingJit(false);
    }
  };

  const handleRevokeJit = async (grantId: string) => {
    const res = await repositories.support.revokeJitToken(grantId);
    if (res?.success) {
      toast.success(`Acceso Temporal ${grantId} revocado inmediatamente`);
      await loadWorkspace();
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Encabezado Portal Cliente estilo ServiceNow */}
      <Card className="p-4 border-t-[3px] border-t-[#0F4C81] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <BrandIcon name="ticket" size={18} duotone badged />
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Soporte Técnico y Solicitudes (Mesa de Ayuda Regional)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Atención directa con tu Equipo Regional de Soporte, tiempos de respuesta en vivo y control total sobre Accesos Temporales Autorizados (máx. 24h).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-[#0F4C81] font-mono text-xs font-bold">
            Equipo Regional: {podCode}
          </span>
          {canManageJit && (
            <span
              className={`px-3 py-1 rounded-full border font-mono text-xs font-bold ${
                activeJitCount > 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              Accesos Temporales (24h) Activos: {activeJitCount}
            </span>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* 1. Formulario Dinámico de Nuevo Ticket */}
        <Card className="xl:col-span-4 p-4 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <BrandIcon name="plus" size={15} duotone badged />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Abrir Nuevo Ticket de Soporte</h3>
              <p className="text-[11px] text-slate-500">
                Preguntas adaptadas por categoría + contexto técnico automático.
              </p>
            </div>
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
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2.5">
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
                            setDynamicAnswers((prev) => ({
                              ...prev,
                              [f.field_key]: e.target.checked,
                            }))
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

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[10px] font-mono text-slate-600">
              Contexto automático: rol={session?.rol} · planta=
              {activeSiteId || session?.id_planta || 'GLOBAL'} · plan=
              {entitlements?.plan_codigo || 'ENTERPRISE_AI'}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Enviando ticket...' : 'Crear Ticket de Soporte'}
            </button>
          </form>
        </Card>

        {/* 2. Mis Tickets y Conversación estilo ServiceNow */}
        <Card className="xl:col-span-8 p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <BrandIcon name="list" size={15} duotone badged />
              <h3 className="text-sm font-extrabold text-slate-900">
                Tickets de Mi Organización ({tickets.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={loadWorkspace}
              className="text-xs font-bold text-[#0F4C81] hover:underline cursor-pointer"
            >
              Refrescar
            </button>
          </div>
          {loading ? (
            <div className="text-xs text-slate-500 py-4">Cargando tickets...</div>
          ) : tickets.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">No hay tickets registrados.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-5 space-y-2 max-h-[460px] overflow-y-auto pr-0.5">
                {tickets.map((t) => {
                  const active = t.id_ticket_soporte === selectedTicketId;
                  const pct = Math.max(0, Math.min(100, Number(t.sla_elapsed_pct || 0)));
                  const barTone =
                    t.sla_status === 'BREACHED' || pct >= 100
                      ? 'bg-rose-600'
                      : t.sla_status === 'AT_RISK' || pct >= 75
                        ? 'bg-amber-500'
                        : 'bg-emerald-600';
                  return (
                    <button
                      key={t.id_ticket_soporte}
                      type="button"
                      onClick={() => setSelectedTicketId(t.id_ticket_soporte)}
                      className={`w-full text-left p-2.5 rounded-xl border text-xs cursor-pointer transition space-y-1.5 ${
                        active
                          ? 'border-[#0078D4] bg-[#EFF6FF]/70 ring-1 ring-[#0078D4]/25'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono font-bold text-slate-900">
                          {t.id_ticket_soporte}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border font-mono text-[9px] font-bold ${
                            SLA_BADGE_STYLES[t.sla_status] || ''
                          }`}
                        >
                          SLA {t.sla_status}
                        </span>
                      </div>
                      <div className="font-semibold text-slate-800 line-clamp-1">{t.asunto}</div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div className={`h-full rounded-full ${barTone}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {t.categoria} · {t.severidad} · {t.estado} ({t.assigned_tier})
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="md:col-span-7 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 flex flex-col justify-between gap-3">
                {selectedTicket ? (
                  <>
                    <div className="space-y-3 text-xs">
                      {/* ServiceNow Client Header */}
                      <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold">
                            {selectedTicket.id_ticket_soporte}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[#0F4C81] font-mono text-[10px] font-bold">
                            {selectedTicket.estado} · Nivel {selectedTicket.assigned_tier}
                          </span>
                        </div>
                        <div className="font-extrabold text-sm text-slate-900">
                          {selectedTicket.asunto}
                        </div>
                        <p className="text-slate-600 leading-relaxed">{selectedTicket.descripcion}</p>
                        <div className="pt-2 border-t border-slate-100 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-600">
                            <span>
                              SLA consumido: <strong>{selectedTicket.sla_elapsed_pct}%</strong>
                            </span>
                            <span>
                              Vence:{' '}
                              {String(selectedTicket.resolution_due_at)
                                .slice(0, 16)
                                .replace('T', ' ')}{' '}
                              UTC
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                selectedTicket.sla_status === 'BREACHED' ||
                                selectedTicket.sla_elapsed_pct >= 100
                                  ? 'bg-rose-600'
                                  : selectedTicket.sla_status === 'AT_RISK' ||
                                      selectedTicket.sla_elapsed_pct >= 75
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-600'
                              }`}
                              style={{
                                width: `${Math.max(4, Math.min(100, selectedTicket.sla_elapsed_pct))}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Línea de Tiempo */}
                      <div className="space-y-2 max-h-[210px] overflow-y-auto pr-0.5">
                        {(selectedTicket.messages || []).length === 0 ? (
                          <div className="text-[11px] text-slate-400 italic text-center py-3">
                            Sin mensajes en el hilo aún.
                          </div>
                        ) : (
                          (selectedTicket.messages || []).map((m) => (
                            <div
                              key={m.message_id}
                              className="rounded-xl bg-white border border-slate-200 p-2.5"
                            >
                              <div className="flex justify-between text-[10px] font-mono text-slate-500">
                                <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                                  <BrandIcon name="userCheck" size={11} />
                                  {m.author_email} ({m.author_role})
                                </span>
                                <span>{String(m.created_at).slice(11, 16)} UTC</span>
                              </div>
                              <p className="text-slate-800 mt-1 whitespace-pre-line">{m.body}</p>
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
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply || !replyText.trim()}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Enviar
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="text-xs text-slate-400">
                    Selecciona un ticket para ver su línea de tiempo y estado de SLA.
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* 3. Control Exclusivo CLIENT_ADMIN: Acceso Temporal de Soporte JIT (máx. 24h) */}
      {canManageJit && (
        <Card className="p-4 space-y-3 border-t-[3px] border-t-amber-500">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <BrandIcon name="shieldCheck" size={17} duotone badged />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Acceso Temporal Autorizado para Soporte (Máx. 24h · Exclusivo Administrador)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Ningún ingeniero SaaS puede inspeccionar tu planta sin un pase explícito emitido aquí. Puedes revocarlo en 1 clic y revisar cada acción en la bitácora inmutable.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-mono text-[10px] font-bold">
              SOLO CON TU AUTORIZACIÓN · REGIÓN {podCode}
            </span>
          </div>

          <form
            onSubmit={handleGrantJit}
            className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs items-end bg-slate-50/70 p-3 rounded-xl border border-slate-200"
          >
            <div className="md:col-span-3">
              <label className="block font-bold text-slate-700 mb-1">Tipo de Permiso Temporal</label>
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
              <label className="block font-bold text-slate-700 mb-1">
                Motivo / Alcance de la Autorización *
              </label>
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
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
              {jitGrants.map((g) => {
                const active =
                  !g.revoked_at_utc && new Date(g.expires_at_utc).getTime() > Date.now();
                return (
                  <div
                    key={g.grant_id}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900 mr-2">{g.grant_id}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px] font-bold mr-2">
                        {g.access_scope}
                      </span>
                      <span className="text-slate-700">{g.reason}</span>
                      <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                        Pod {g.allowed_pod_code} · Expira:{' '}
                        {String(g.expires_at_utc).slice(0, 16).replace('T', ' ')} UTC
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
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
              <div className="text-xs font-extrabold text-slate-800">
                Bitácora Inmutable de Acciones Ejecutadas bajo Token JIT ({jitAuditLogs.length})
              </div>
              {jitAuditLogs.slice(0, 8).map((a) => (
                <div
                  key={a.audit_id}
                  className="text-[11px] font-mono text-slate-600 flex flex-wrap justify-between gap-2 border-t border-slate-200/70 pt-1"
                >
                  <span>
                    [{a.grant_id}] <strong>{a.staff_email}</strong> ({a.staff_role}) →{' '}
                    {a.action_code} en {a.target_resource}: {a.detail}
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
