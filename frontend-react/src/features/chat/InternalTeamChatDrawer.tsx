import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  InternalChatAttachmentDto,
  InternalChatChannelType,
  InternalChatThreadDto,
  RbacRoleTemplateDto,
  TenantWorkTeamDto,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { BrandIcon } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';

export interface InternalTeamChatDrawerProps {
  open: boolean;
  initialChannel?: InternalChatChannelType;
  initialTicketId?: string;
  plants: WorkspacePlantCatalogItem[];
  areas: WorkspaceAreaCatalogItem[];
  onClose: () => void;
  onAccessResolved?: () => Promise<void> | void;
}

const CHANNEL_TABS: ReadonlyArray<{ id: InternalChatChannelType; label: string }> = [
  { id: 'ADMIN_DIRECT', label: 'Administrador' },
  { id: 'WORK_TEAM', label: 'Equipos de Trabajo' },
  { id: 'CORRECTIVE_ACTION', label: 'Acciones Correctivas' },
];

function renderMessageWithMentions(body: string): React.ReactNode {
  const parts = body.split(/(@[A-Za-z0-9._-]{2,40})/g);
  return parts.map((part, idx) =>
    part.startsWith('@') ? (
      <span
        key={idx}
        className="px-1 py-0.5 rounded bg-sky-100 text-sky-900 font-semibold"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const InternalTeamChatDrawer: React.FC<InternalTeamChatDrawerProps> = ({
  open,
  initialChannel = 'ADMIN_DIRECT',
  initialTicketId,
  plants,
  areas,
  onClose,
  onAccessResolved,
}) => {
  const { repositories, session, canManageBilling } = useEnterpriseContext();
  const [activeChannel, setActiveChannel] = useState<InternalChatChannelType>(initialChannel);
  const [threads, setThreads] = useState<InternalChatThreadDto[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [roleTemplates, setRoleTemplates] = useState<RbacRoleTemplateDto[]>([]);
  const [workTeams, setWorkTeams] = useState<TenantWorkTeamDto[]>([]);
  const [loading, setLoading] = useState(false);

  // Composer state
  const [messageText, setMessageText] = useState('');
  const [attachments, setAttachments] = useState<InternalChatAttachmentDto[]>([]);
  const [sending, setSending] = useState(false);

  // Admin quick resolution inside thread
  const [resolvePlantId, setResolvePlantId] = useState('');
  const [resolveAreaId, setResolveAreaId] = useState('');
  const [resolveProfileId, setResolveProfileId] = useState('TPL-FLOOR-AUDITOR');
  const [resolving, setResolving] = useState(false);

  const isAdmin =
    canManageBilling ||
    ['CLIENT_ADMIN', 'ADMIN', 'ADMIN_SSO_TI', 'SUPERVISOR', 'SAAS_OWNER'].includes(
      String(session?.rol || '').toUpperCase()
    );

  const loadThreads = useCallback(async () => {
    setLoading(true);
    try {
      const [chatRes, orgRes] = await Promise.all([
        repositories.accessChat.listChatThreads().catch(() => null),
        repositories.iamOrg.getOverview().catch(() => null),
      ]);
      if (chatRes?.success) {
        setThreads(chatRes.threads || []);
      }
      if (orgRes?.success) {
        setRoleTemplates(orgRes.role_templates || []);
        setWorkTeams(orgRes.work_teams || []);
      }
    } finally {
      setLoading(false);
    }
  }, [repositories]);

  useEffect(() => {
    if (!open) return;
    setActiveChannel(initialChannel);
    loadThreads();
  }, [open, initialChannel, loadThreads]);

  useEffect(() => {
    if (!open || !initialTicketId) return;
    repositories.accessChat
      .openOrCreateChatThread({
        channel_type: 'CORRECTIVE_ACTION',
        ticket_id: initialTicketId,
        title: `Seguimiento · ${initialTicketId}`,
      })
      .then((res) => {
        if (res?.success && res.thread) {
          setActiveChannel('CORRECTIVE_ACTION');
          setSelectedThreadId(res.thread.thread_id);
          loadThreads();
        }
      })
      .catch(() => {});
  }, [open, initialTicketId, repositories, loadThreads]);

  const channelThreads = useMemo(
    () => threads.filter((t) => t.channel_type === activeChannel),
    [threads, activeChannel]
  );

  const selectedThread = useMemo(() => {
    if (!selectedThreadId) return channelThreads[0] || null;
    return (
      channelThreads.find((t) => t.thread_id === selectedThreadId) ||
      channelThreads[0] ||
      null
    );
  }, [channelThreads, selectedThreadId]);

  useEffect(() => {
    if (!selectedThread) return;
    setResolvePlantId(selectedThread.plant_id || plants[0]?.id_planta || '');
    setResolveAreaId(selectedThread.area_id || areas[0]?.id_area || '');
  }, [selectedThread?.thread_id, plants, areas]);

  if (!open) return null;

  const filteredAreas = areas.filter((a) => !resolvePlantId || a.id_planta === resolvePlantId);
  const selectedResolveArea =
    filteredAreas.find((a) => a.id_area === resolveAreaId) || filteredAreas[0];

  const handleStartAdminChat = async () => {
    const firstPlant = plants[0];
    const firstArea = areas[0];
    const res = await repositories.accessChat.openOrCreateChatThread({
      channel_type: 'ADMIN_DIRECT',
      plant_id: firstPlant?.id_planta || null,
      plant_name: firstPlant?.nombre_planta || null,
      area_id: firstArea?.id_area || null,
      area_name: firstArea?.nombre_area || null,
      subject_employee_number: session?.employee_number || null,
      subject_user_name: session?.email?.split('@')[0] || 'Colaborador',
      subject_user_email: session?.email || null,
    });
    if (res?.success && res.thread) {
      setActiveChannel('ADMIN_DIRECT');
      setSelectedThreadId(res.thread.thread_id);
      await loadThreads();
    }
  };

  const handleStartTeamThread = async (team: TenantWorkTeamDto) => {
    const res = await repositories.accessChat.openOrCreateChatThread({
      channel_type: 'WORK_TEAM',
      team_id: team.team_id,
      title: team.nombre,
      plant_id: team.assigned_plant_ids?.[0] || null,
    });
    if (res?.success && res.thread) {
      setActiveChannel('WORK_TEAM');
      setSelectedThreadId(res.thread.thread_id);
      await loadThreads();
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThread || !messageText.trim()) return;
    setSending(true);
    try {
      const res = await repositories.accessChat.postChatMessage({
        thread_id: selectedThread.thread_id,
        body: messageText.trim(),
        attachments,
      });
      if (res?.success) {
        setMessageText('');
        setAttachments([]);
        await loadThreads();
      }
    } finally {
      setSending(false);
    }
  };

  const handleQuickAttachEvidence = () => {
    const label = `Evidencia_Piso_${new Date().toTimeString().slice(0, 5).replace(':', '')}.jpg`;
    setAttachments((prev) => [
      ...prev,
      { id: `ATT-${Date.now()}`, label, kind: 'IMAGE' },
    ]);
    toast.info(`Evidencia "${label}" adjuntada al mensaje`);
  };

  const handleResolveInsideChat = async () => {
    if (!selectedThread) return;
    setResolving(true);
    try {
      const res = await repositories.accessChat.resolveAccessFromChat({
        thread_id: selectedThread.thread_id,
        plant_id: resolvePlantId || undefined,
        area_id: selectedResolveArea?.id_area || undefined,
        area_name: selectedResolveArea?.nombre_area || undefined,
        role_template_id: resolveProfileId,
      });
      if (res?.success) {
        toast.success('Área corregida, Perfil de Permisos asignado y acceso aprobado');
        await loadThreads();
        if (onAccessResolved) await onAccessResolved();
      } else {
        toast.error(res?.error || 'No se pudo completar la aprobación.');
      }
    } finally {
      setResolving(false);
    }
  };

  const showAdminResolveBar =
    isAdmin &&
    selectedThread &&
    selectedThread.channel_type === 'ADMIN_DIRECT' &&
    selectedThread.status === 'OPEN';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-4xl h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Cabecera estilo Google Chat */}
        <header className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--token-brand-primary)] text-white flex items-center justify-center shrink-0">
              <BrandIcon name="users" size={16} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 truncate">
                Mensajes del Equipo y Administrador
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Conversaciones directas por empresa con contexto operativo y resolución en 1 clic.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleStartAdminChat}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer transition"
            >
              Hablar con el Administrador
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar mensajes"
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        </header>

        {/* Cuerpo de 2 paneles */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
          {/* Panel Izquierdo: Canales e Hilos */}
          <aside className="md:col-span-4 border-r border-slate-200 flex flex-col min-h-0 bg-slate-50/50">
            <div className="p-2.5 border-b border-slate-200 grid grid-cols-3 gap-1">
              {CHANNEL_TABS.map((tab) => {
                const count = threads.filter((t) => t.channel_type === tab.id).length;
                const active = activeChannel === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveChannel(tab.id);
                      setSelectedThreadId(null);
                    }}
                    className={`px-2 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer transition text-center ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label} ({count})
                  </button>
                );
              })}
            </div>

            {activeChannel === 'WORK_TEAM' && workTeams.length > 0 && (
              <div className="px-2.5 py-2 border-b border-slate-200 bg-white space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Abrir canal de equipo
                </div>
                <div className="flex flex-wrap gap-1">
                  {workTeams.slice(0, 4).map((tm) => (
                    <button
                      key={tm.team_id}
                      type="button"
                      onClick={() => handleStartTeamThread(tm)}
                      className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-900 text-[10px] font-semibold hover:bg-sky-100 cursor-pointer"
                    >
                      + {tm.nombre}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70">
              {loading && threads.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">Cargando conversaciones...</div>
              ) : channelThreads.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-500 space-y-2">
                  <p>No hay conversaciones activas en este canal.</p>
                  {activeChannel === 'ADMIN_DIRECT' && (
                    <button
                      type="button"
                      onClick={handleStartAdminChat}
                      className="px-3 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      Enviar mensaje al Administrador
                    </button>
                  )}
                </div>
              ) : (
                channelThreads.map((t) => {
                  const isSelected = selectedThread?.thread_id === t.thread_id;
                  const lastMsg = t.messages[t.messages.length - 1];
                  return (
                    <button
                      key={t.thread_id}
                      type="button"
                      onClick={() => setSelectedThreadId(t.thread_id)}
                      className={`w-full text-left px-3.5 py-3 transition cursor-pointer space-y-1 ${
                        isSelected ? 'bg-sky-50 border-l-4 border-l-[var(--token-brand-primary)]' : 'hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">{t.title}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                            t.status === 'RESOLVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {t.status === 'RESOLVED' ? 'Resuelto' : 'Activo'}
                        </span>
                      </div>
                      {t.subtitle && (
                        <div className="text-[10px] font-semibold text-slate-500 truncate">
                          {t.subtitle}
                        </div>
                      )}
                      {lastMsg && (
                        <div className="text-[11px] text-slate-600 line-clamp-1">
                          <strong>{lastMsg.sender_name}:</strong> {lastMsg.body}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Panel Derecho: Conversación Contextual + Resolución en 1 Clic */}
          <section className="md:col-span-8 flex flex-col min-h-0">
            {!selectedThread ? (
              <div className="flex-1 flex items-center justify-center p-6 text-xs text-slate-500">
                Selecciona una conversación o pulsa <strong className="mx-1">Hablar con el Administrador</strong>.
              </div>
            ) : (
              <>
                {/* Cabecera de contexto automático */}
                <div className="px-4 py-3 border-b border-slate-200 bg-white space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-slate-900">
                        {selectedThread.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                        {selectedThread.subject_employee_number && (
                          <span className="font-mono font-bold text-slate-700">
                            {selectedThread.subject_employee_number}
                          </span>
                        )}
                        {selectedThread.plant_name && <span>Planta: {selectedThread.plant_name}</span>}
                        {selectedThread.area_name && <span>· Área: {selectedThread.area_name}</span>}
                        {selectedThread.request_id && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-semibold text-[10px]">
                            Solicitud: {selectedThread.request_id}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Barra de resolución rápida para Administrador dentro del mismo chat */}
                  {showAdminResolveBar && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 space-y-2 text-xs">
                      <div className="text-[11px] font-bold text-emerald-950">
                        Resolución rápida desde este hilo (sin cambiar de pantalla)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <EnterpriseSelect
                          size="xs"
                          value={resolvePlantId}
                          onChange={setResolvePlantId}
                          options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta }))}
                        />
                        <EnterpriseSelect
                          size="xs"
                          value={selectedResolveArea?.id_area || ''}
                          onChange={setResolveAreaId}
                          options={filteredAreas.map((a) => ({
                            value: a.id_area,
                            label: a.nombre_area,
                          }))}
                        />
                        <EnterpriseSelect
                          size="xs"
                          value={resolveProfileId}
                          onChange={setResolveProfileId}
                          options={
                            roleTemplates.length > 0
                              ? roleTemplates.map((tpl) => ({
                                  value: tpl.template_id,
                                  label: tpl.nombre,
                                }))
                              : [{ value: 'TPL-FLOOR-AUDITOR', label: 'Inspector de Piso' }]
                          }
                        />
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={resolving}
                          onClick={handleResolveInsideChat}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {resolving ? 'Aplicando...' : 'Corregir Área y Aprobar'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Historial de mensajes */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40">
                  {selectedThread.messages.map((msg) =>
                    msg.kind === 'SYSTEM_ACTION' ? (
                      <div
                        key={msg.message_id}
                        className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950 space-y-0.5"
                      >
                        <div className="font-bold flex items-center gap-1.5">
                          <BrandIcon name="checkCircle" size={14} className="text-emerald-700" />
                          <span>Acción completada por {msg.sender_name}</span>
                        </div>
                        <p className="text-[11px]">{msg.body}</p>
                      </div>
                    ) : (
                      <div
                        key={msg.message_id}
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 space-y-1 shadow-2xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900">{msg.sender_name}</span>
                            {msg.sender_employee_number && (
                              <span className="font-mono text-[10px] text-slate-500">
                                ({msg.sender_employee_number})
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {msg.sender_role_label}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-400">
                            {String(msg.created_at || '').slice(11, 16)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-800 leading-relaxed break-words">
                          {renderMessageWithMentions(msg.body)}
                        </p>
                        {msg.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {msg.attachments.map((att) => (
                              <span
                                key={att.id}
                                className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-[10px] font-semibold"
                              >
                                Evidencia: {att.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>

                {/* Caja de respuesta con @menciones y evidencia rápida */}
                <form
                  onSubmit={handleSendMessage}
                  className="p-3 border-t border-slate-200 bg-white space-y-2"
                >
                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {attachments.map((att) => (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold"
                        >
                          <span>{att.label}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                            }
                            className="text-slate-500 hover:text-rose-600 cursor-pointer"
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 text-[10px]">
                    <span className="text-slate-400 font-semibold">Mencionar:</span>
                    {['@Administrador', '@Supervisor', '@Calidad'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setMessageText((prev) => (prev ? `${prev} ${tag} ` : `${tag} `))
                        }
                        className="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-sky-100 text-slate-700 font-semibold cursor-pointer"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleQuickAttachEvidence}
                      title="Adjuntar evidencia rápida"
                      className="px-2.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer shrink-0"
                    >
                      + Evidencia
                    </button>
                    <input
                      type="text"
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Escribe un mensaje... (usa @ para mencionar a alguien)"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[var(--token-brand-primary)]"
                    />
                    <button
                      type="submit"
                      disabled={sending || !messageText.trim()}
                      className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {sending ? 'Enviando...' : 'Enviar'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
