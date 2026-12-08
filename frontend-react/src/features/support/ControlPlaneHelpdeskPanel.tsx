import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  SupportAgentAssistResponse,
  SupportFormFieldSchemaDto,
  SupportFormFieldType,
  SupportFormSchemaDto,
  SupportJitAuditLogEntryDto,
  SupportJitConfigAssistAction,
  SupportJitDiagnosticSnapshotDto,
  SupportSlaPolicyDto,
  SupportTicketCategory,
  SupportTicketDto,
  SupportTicketSeverity,
  SupportTicketStatus,
  TenantSupportJitGrantDto,
} from '../../core/types/domain';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  SmartFilterExportBar,
  buildDynamicFacetOptions,
} from '../../shared/ui/SmartFilterExportBar';
import { openRevisionLedgerDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';
import {
  exportTabularDatasetReport,
  type OperationalExportFormat,
} from '../../shared/utils/multiFormatReportExporter';
import {
  canSaasRolePerform,
  normalizeControlPlaneRole,
} from '../../../../src/domain/services/SaasOrchestrationService';
import {
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_SEVERITIES,
} from '../../../../src/domain/services/SupportUxOrchestrationService';
import { SupportAiActivationQueuePanel } from './SupportAiActivationQueuePanel';

type HelpdeskSubTab = 'queue' | 'ai_activations' | 'sla_forms';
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

const SEVERITY_STYLES: Record<string, string> = {
  CRITICA: 'bg-rose-100 text-rose-800 border-rose-200',
  ALTA: 'bg-amber-100 text-amber-900 border-amber-200',
  MEDIA: 'bg-sky-50 text-sky-800 border-sky-200',
  BAJA: 'bg-slate-100 text-slate-700 border-slate-200',
};

function resolveSlaBarTone(slaStatus: string, elapsedPct: number): string {
  if (slaStatus === 'BREACHED' || elapsedPct >= 100) return 'bg-rose-600';
  if (slaStatus === 'AT_RISK' || elapsedPct >= 75) return 'bg-amber-500';
  if (slaStatus === 'MET') return 'bg-[#0078D4]';
  return 'bg-emerald-600';
}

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
  const [pendingAiActivations, setPendingAiActivations] = useState<number>(0);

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

  // Filtro Inteligente Dinámico (reglas SLA + pods + campos dinámicos de formSchemas)
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketFacets, setTicketFacets] = useState<Record<string, string>>({
    pod: 'ALL',
    sla: 'ALL',
    severidad: 'ALL',
    estado: 'ALL',
    categoria: 'ALL',
    tier: 'ALL',
    plan: 'ALL',
  });
  const [ticketDateFrom, setTicketDateFrom] = useState('');
  const [ticketDateTo, setTicketDateTo] = useState('');

  // Mensaje de soporte
  const [msgBody, setMsgBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);

  // JIT Action Form & Live Diagnostic Console (Ola C5)
  const [jitDetail, setJitDetail] = useState('Verificación de salud RTLS, webhooks, SSO y cuotas de plan');
  const [jitRemediation, setJitRemediation] = useState<SupportJitConfigAssistAction>('VERIFY_TOPOLOGY_SYNC');
  const [jitSnapshot, setJitSnapshot] = useState<SupportJitDiagnosticSnapshotDto | null>(null);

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

  // Descubrimiento automático de facetas para campos dinámicos de formSchemas / custom_fields_json
  const dynamicCustomTicketFacets = useMemo(() => {
    const labelByKey = new Map<string, string>();
    for (const sc of formSchemas) {
      for (const f of sc.fields || []) {
        if (f.field_key) labelByKey.set(f.field_key, f.label || f.field_key);
      }
    }
    const valsByKey = new Map<string, Set<string>>();
    for (const t of tickets) {
      const cf = t.form_answers_json;
      if (!cf || typeof cf !== 'object') continue;
      for (const [k, rawV] of Object.entries(cf)) {
        const s = String(rawV ?? '').trim();
        if (!s) continue;
        const set = valsByKey.get(k) || new Set<string>();
        set.add(s);
        valsByKey.set(k, set);
      }
    }
    return Array.from(valsByKey.entries()).map(([key, set]) => ({
      key: `cf_${key}`,
      rawKey: key,
      label: labelByKey.get(key) || key.replace(/[_-]+/g, ' '),
      options: buildDynamicFacetOptions(Array.from(set)),
    }));
  }, [tickets, formSchemas]);

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketFacets.pod !== 'ALL' && t.pod_code !== ticketFacets.pod) return false;
      if (ticketFacets.sla !== 'ALL' && t.sla_status !== ticketFacets.sla) return false;
      if (ticketFacets.severidad !== 'ALL' && t.severidad !== ticketFacets.severidad) return false;
      if (ticketFacets.estado !== 'ALL' && t.estado !== ticketFacets.estado) return false;
      if (ticketFacets.categoria !== 'ALL' && t.categoria !== ticketFacets.categoria) return false;
      if (ticketFacets.tier !== 'ALL' && t.assigned_tier !== ticketFacets.tier) return false;
      if (ticketFacets.plan !== 'ALL' && t.plan_codigo !== ticketFacets.plan) return false;
      for (const df of dynamicCustomTicketFacets) {
        const wanted = ticketFacets[df.key];
        if (wanted && wanted !== 'ALL') {
          if (String(t.form_answers_json?.[df.rawKey] ?? '') !== wanted) return false;
        }
      }
      const day = String(t.created_at || '').slice(0, 10);
      if (ticketDateFrom && day && day < ticketDateFrom) return false;
      if (ticketDateTo && day && day > ticketDateTo) return false;
      if (!q) return true;
      return `${t.id_ticket_soporte} ${t.asunto} ${t.tenant_id} ${t.pod_code} ${t.categoria} ${t.descripcion || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, ticketSearch, ticketFacets, dynamicCustomTicketFacets, ticketDateFrom, ticketDateTo]);

  const handleExportTickets = async (format: OperationalExportFormat) => {
    const customCols = dynamicCustomTicketFacets.map((f) => f.label);
    const cols = [
      'Folio',
      'Asunto',
      'Empresa',
      'Equipo Regional',
      'Plan',
      'Categoría',
      'Severidad',
      'Nivel',
      'Estado',
      'SLA',
      'Fecha',
      ...customCols,
    ];
    const rows = filteredTickets.map((t) => [
      t.id_ticket_soporte,
      t.asunto,
      t.tenant_id,
      t.pod_code,
      t.plan_codigo,
      t.categoria,
      t.severidad,
      t.assigned_tier,
      t.estado,
      `${t.sla_status} (${Math.round(Number(t.sla_elapsed_pct || 0))}%)`,
      String(t.created_at || '').slice(0, 10),
      ...dynamicCustomTicketFacets.map((f) => String(t.form_answers_json?.[f.rawKey] ?? '—')),
    ]);
    const breached = filteredTickets.filter((t) => t.sla_status === 'BREACHED').length;
    const atRisk = filteredTickets.filter((t) => t.sla_status === 'AT_RISK').length;
    const res = await exportTabularDatasetReport(format, {
      filePrefix: 'ESD_Mesa_Soporte_Tickets',
      title: 'Bandeja de Mesa de Soporte y Cumplimiento SLA',
      filterSummary: Object.entries(ticketFacets)
        .filter(([, v]) => v && v !== 'ALL')
        .map(([k, v]) => `${k.replace(/^cf_/, '').toUpperCase()}: ${v}`)
        .join(' · ') || 'Todos los tickets regionales',
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: cols,
      rows,
      kpis: [
        { label: 'Tickets Filtrados', value: filteredTickets.length, accent: 'indigo' },
        { label: 'SLA Incumplido', value: breached, accent: 'rose' },
        { label: 'SLA En Riesgo', value: atRisk, accent: 'amber' },
        { label: 'Escalados a Especialista', value: filteredTickets.filter((t) => t.auto_escalated_l2).length, accent: 'blue' },
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ${res.fileName} exportado`, { description: res.hint });
    }
  };

  const selectedTicket = useMemo(
    () =>
      filteredTickets.find((t) => t.id_ticket_soporte === selectedTicketId) ||
      tickets.find((t) => t.id_ticket_soporte === selectedTicketId) ||
      null,
    [filteredTickets, tickets, selectedTicketId]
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

  const visibleJitGrants = useMemo(() => {
    if (focusSection === 'remote' || !selectedTicket) return activeJitGrants;
    return activeJitGrants.filter((g) => g.tenant_id === selectedTicket.tenant_id);
  }, [activeJitGrants, focusSection, selectedTicket]);

  const handleRunJitAction = async (grant: TenantSupportJitGrantDto, actionCode: 'READ_ONLY_DIAG' | 'CONFIG_ASSIST') => {
    const res = await repositories.support.executeJitAction({
      grant_id: grant.grant_id,
      action_code: actionCode,
      target_resource: selectedTicket?.categoria || 'tenant_diagnostics',
      detail: jitDetail.trim() || `Acción ${actionCode} sobre ${grant.tenant_id}`,
      remediation_code: actionCode === 'CONFIG_ASSIST' ? jitRemediation : undefined,
    });
    if (res?.success) {
      if (res.diagnostic_snapshot) setJitSnapshot(res.diagnostic_snapshot);
      toast.success(`Acción de soporte remoto registrada con respaldo legal de autorización`);
      await loadQueue();
    } else {
      toast.error(res?.error || 'Acción remota rechazada.');
    }
  };

  const handleRevokeJitGrant = async (grantId: string) => {
    const res = await repositories.support.revokeJitToken(grantId);
    if (res?.success) {
      if (jitSnapshot) setJitSnapshot(null);
      toast.success(`Acceso Temporal ${grantId} revocado inmediatamente`);
      await loadQueue();
    } else {
      toast.error(res?.error || 'No se pudo revocar el acceso temporal.');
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
    <div className="w-full space-y-4">
      {/* Encabezado de Consola ServiceNow */}
      <Card className="p-4 border-t-[3px] border-t-[#0F4C81] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <BrandIcon name="ticket" size={18} duotone badged />
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {FOCUS_TITLES[focusSection].title}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">{FOCUS_TITLES[focusSection].subtitle}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1">
            {assignedPods.map((p) => (
              <span
                key={p}
                className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[#0F4C81] font-mono text-[10px] font-bold"
              >
                Región {p}
              </span>
            ))}
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-bold">
            <button
              type="button"
              onClick={() => setSubTab('queue')}
              className={`px-3 py-1 rounded-md cursor-pointer ${
                subTab === 'queue' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Bandeja y Asistente
            </button>
            <button
              type="button"
              onClick={() => setSubTab('ai_activations')}
              className={`px-3 py-1 rounded-md cursor-pointer flex items-center gap-1.5 ${
                subTab === 'ai_activations' ? 'bg-indigo-700 text-white' : 'text-slate-700 hover:bg-white'
              }`}
            >
              <span>⚡ Órdenes de Activación IA</span>
              {pendingAiActivations > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                  {pendingAiActivations}
                </span>
              )}
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={() => setSubTab('sla_forms')}
                className={`px-3 py-1 rounded-md cursor-pointer ${
                  subTab === 'sla_forms' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                Tiempos de Respuesta y Formularios
              </button>
            )}
          </div>
        </div>
      </Card>

      {subTab === 'ai_activations' && (
        <SupportAiActivationQueuePanel onPendingCountChange={setPendingAiActivations} />
      )}

      {focusSection === 'remote' && subTab === 'queue' && (
        <Card className="p-3.5 border-indigo-200 bg-indigo-50/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <BrandIcon name="shieldCheck" size={16} duotone />
            <span className="font-extrabold text-indigo-950">
              Accesos Remotos Temporales Activos: {activeJitGrants.length}
            </span>
            <span className="text-indigo-700">
              · {jitAuditLogs.length} acción(es) auditadas con respaldo legal de autorización del cliente.
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 font-mono text-[10px] font-bold text-indigo-800">
            Expiración automática 24h
          </span>
        </Card>
      )}

      {focusSection === 'assist' && subTab === 'queue' && (
        <Card className="p-3.5 border-emerald-200 bg-emerald-50/40 flex items-center gap-2 text-xs text-emerald-950">
          <BrandIcon name="sparkles" size={16} duotone />
          <span>
            <strong className="font-extrabold">Asistente de Solución Activo:</strong> selecciona cualquier solicitud en la bandeja izquierda para visualizar diagnóstico guiado, pasos de resolución y respuesta sugerida en 1 clic.
          </span>
        </Card>
      )}

      {subTab === 'queue' && (
        <div className="space-y-3">
          <SmartFilterExportBar
            title="Filtro Inteligente de Soporte"
            subtitle="Filtra solicitudes por Equipo Regional, tiempo de respuesta, prioridad, categoría, plan y fechas."
            searchValue={ticketSearch}
            onSearchChange={setTicketSearch}
            searchPlaceholder="Buscar folio, asunto, empresa o descripción..."
            facets={[
              { key: 'pod', label: 'Región / Pod', value: ticketFacets.pod, options: buildDynamicFacetOptions([...assignedPods, ...tickets.map((t) => t.pod_code)]) },
              { key: 'sla', label: 'Estado SLA', value: ticketFacets.sla, options: buildDynamicFacetOptions(['BREACHED', 'AT_RISK', 'ON_TRACK', 'MET', ...tickets.map((t) => t.sla_status)]) },
              { key: 'severidad', label: 'Severidad', value: ticketFacets.severidad, options: buildDynamicFacetOptions([...SUPPORT_TICKET_SEVERITIES.map((s) => s.code), ...tickets.map((t) => t.severidad)]) },
              { key: 'estado', label: 'Estado Ticket', value: ticketFacets.estado, options: buildDynamicFacetOptions(tickets.map((t) => t.estado)) },
              { key: 'categoria', label: 'Categoría', value: ticketFacets.categoria, options: buildDynamicFacetOptions([...SUPPORT_TICKET_CATEGORIES.map((c) => c.code), ...tickets.map((t) => t.categoria)]) },
              { key: 'tier', label: 'Nivel Atención', value: ticketFacets.tier, options: buildDynamicFacetOptions(['L1', 'L2', ...tickets.map((t) => t.assigned_tier)]) },
              { key: 'plan', label: 'Plan Comercial', value: ticketFacets.plan, options: buildDynamicFacetOptions(tickets.map((t) => t.plan_codigo)) },
              ...dynamicCustomTicketFacets.map((df) => ({
                key: df.key,
                label: df.label,
                value: ticketFacets[df.key] || 'ALL',
                options: df.options,
              })),
            ]}
            onFacetChange={(k, v) => setTicketFacets((prev) => ({ ...prev, [k]: v }))}
            enableDateRange
            dateLabel="Fecha Ticket"
            dateFrom={ticketDateFrom}
            dateTo={ticketDateTo}
            onDateFromChange={setTicketDateFrom}
            onDateToChange={setTicketDateTo}
            totalCount={tickets.length}
            filteredCount={filteredTickets.length}
            onClearAll={() => {
              setTicketSearch('');
              setTicketFacets({ pod: 'ALL', sla: 'ALL', severidad: 'ALL', estado: 'ALL', categoria: 'ALL', tier: 'ALL', plan: 'ALL' });
              setTicketDateFrom('');
              setTicketDateTo('');
            }}
            onExport={handleExportTickets}
            compact
          />

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* ================================================================= */}
          {/* COLUMNA IZQUIERDA (3 cols): COLA REGIONAL CON BARRA SLA MINI      */}
          {/* ================================================================= */}
          <Card className="xl:col-span-3 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-100">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                Solicitudes en tu Región ({filteredTickets.length})
              </span>
              <button
                type="button"
                onClick={loadQueue}
                className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer"
              >
                Refrescar
              </button>
            </div>
            {loading ? (
              <div className="text-xs text-slate-500 p-3">Cargando bandeja regional...</div>
            ) : filteredTickets.length === 0 ? (
              <div className="text-xs text-slate-500 p-3">Sin solicitudes que coincidan con el filtro.</div>
            ) : (
              <div className="space-y-2 max-h-[640px] overflow-y-auto pr-0.5">
                {filteredTickets.map((t) => {
                  const active = t.id_ticket_soporte === selectedTicketId;
                  const slaPct = Math.max(0, Math.min(100, Number(t.sla_elapsed_pct || 0)));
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
                        <span className="font-mono font-bold text-slate-900">{t.id_ticket_soporte}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded border font-mono text-[9px] font-bold ${
                            SLA_STYLES[t.sla_status] || ''
                          }`}
                        >
                          {t.sla_status} {slaPct}%
                        </span>
                      </div>
                      <div className="font-semibold text-slate-800 line-clamp-2">{t.asunto}</div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${resolveSlaBarTone(t.sla_status, slaPct)}`}
                          style={{ width: `${slaPct}%` }}
                        />
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 flex flex-wrap items-center gap-1">
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 text-[#0F4C81] font-bold">
                          {t.pod_code}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 font-bold text-slate-700">
                          {t.assigned_tier}
                        </span>
                        <span className="font-bold">{t.severidad}</span>
                        {t.auto_escalated_l2 && <span className="text-rose-700 font-bold">AUTO-L2</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* ================================================================= */}
          {/* ESPACIO PRINCIPAL SERVICENOW (9 cols): HEADER + 2 COLUMNAS        */}
          {/* ================================================================= */}
          <div className="xl:col-span-9 space-y-4">
            {selectedTicket ? (
              <>
                {/* Encabezado Estructurado ServiceNow (2 filas: Folio/Acciones + Metadata + SLA en Vivo) */}
                <Card className="p-4 space-y-3">
                  {/* Fila 1: Folio Monospace + Asunto + Acciones */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-xs font-bold">
                          {selectedTicket.id_ticket_soporte}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border font-mono text-[10px] font-extrabold ${
                            SEVERITY_STYLES[selectedTicket.severidad] || ''
                          }`}
                        >
                          {selectedTicket.severidad}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                          {selectedTicket.estado} · {selectedTicket.assigned_tier}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        {selectedTicket.asunto}
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          openRevisionLedgerDrawer({
                            entityType: 'SUPPORT_TICKET',
                            entityId: selectedTicket.id_ticket_soporte,
                            entityLabel: `${selectedTicket.id_ticket_soporte} · ${selectedTicket.asunto}`,
                            fallbackSnapshot: selectedTicket as unknown as Record<string, unknown>,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] font-mono font-extrabold cursor-pointer"
                      >
                        Rev/Diff
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateTicket({ assigned_tier: 'L2', estado: 'ESCALADO_L2' })
                        }
                        className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold cursor-pointer"
                      >
                        Escalar a L2
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateTicket({ estado: 'RESUELTO' })}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                      >
                        Marcar Resuelto
                      </button>
                    </div>
                  </div>

                  {/* Fila 2: Franja de Metadatos ServiceNow + Barra SLA en Vivo */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Empresa</div>
                      <div className="font-extrabold text-slate-900 truncate mt-0.5">
                        {selectedTicket.razon_social}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {selectedTicket.created_by_email}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Región (Pod)</div>
                      <div className="font-mono font-extrabold text-[#0F4C81] mt-0.5">
                        {selectedTicket.pod_code}
                      </div>
                      <div className="text-[10px] text-slate-500">Nivel {selectedTicket.assigned_tier}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Plan Comercial</div>
                      <div className="font-mono font-extrabold text-slate-900 mt-0.5">
                        {selectedTicket.plan_codigo}
                      </div>
                      <div className="text-[10px] text-slate-500">SLA Garantizado</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Categoría</div>
                      <div className="font-bold text-slate-900 mt-0.5 truncate">
                        {selectedTicket.categoria.replace(/_/g, ' ')}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Vence {String(selectedTicket.resolution_due_at).slice(11, 16)} UTC
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-3 lg:col-span-1 p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col justify-between">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                        <span className="text-slate-500">SLA en Vivo</span>
                        <span className="font-mono font-extrabold text-slate-900">
                          {selectedTicket.sla_elapsed_pct}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden my-1.5">
                        <div
                          className={`h-full rounded-full transition-all ${resolveSlaBarTone(
                            selectedTicket.sla_status,
                            selectedTicket.sla_elapsed_pct
                          )}`}
                          style={{
                            width: `${Math.max(4, Math.min(100, selectedTicket.sla_elapsed_pct))}%`,
                          }}
                        />
                      </div>
                      <div className="font-mono text-[10px] font-bold text-slate-600">
                        {selectedTicket.sla_status}
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Cuerpo ServiceNow de 2 Columnas (7 cols Timeline + 5 cols Asistente & JIT) */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                  {/* COLUMNA PRINCIPAL (7 cols): DESCRIPCIÓN + TIMELINE UNIFICADO + COMPOSITOR */}
                  <Card className="xl:col-span-7 p-4 space-y-4">
                    <div className="space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        Contexto Reportado por el Cliente
                      </div>
                      <p className="text-xs text-slate-800 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-3">
                        {selectedTicket.descripcion}
                      </p>
                    </div>

                    {/* Respuestas Dinámicas JSONB */}
                    {Object.keys(selectedTicket.form_answers_json || {}).length > 0 && (
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 text-[11px] space-y-1.5">
                        <div className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                          <BrandIcon name="clipboardCheck" size={13} duotone />
                          <span>Datos Técnicos del Formulario Dinámico</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {Object.entries(selectedTicket.form_answers_json).map(([k, v]) => (
                            <div
                              key={k}
                              className="rounded-lg bg-white/90 border border-indigo-100 px-2.5 py-1.5 font-mono text-[11px] text-slate-700"
                            >
                              <span className="text-slate-500">{k}:</span>{' '}
                              <strong className="text-slate-900">{String(v)}</strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Línea de Tiempo Unificada */}
                    <div className="space-y-2.5 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                          Línea de Tiempo de Actividad ({(selectedTicket.messages || []).length})
                        </span>
                        <span className="text-[10px] text-slate-500">
                          Notas internas aisladas automáticamente del cliente
                        </span>
                      </div>
                      <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
                        {(selectedTicket.messages || []).length === 0 ? (
                          <div className="text-xs text-slate-400 italic py-4 text-center">
                            Sin actividad registrada aún en esta solicitud.
                          </div>
                        ) : (
                          (selectedTicket.messages || []).map((m) => (
                            <div
                              key={m.message_id}
                              className={`rounded-xl border p-3 text-xs ${
                                m.is_internal_note
                                  ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                                  : 'bg-white border-slate-200 text-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                                <span className="inline-flex items-center gap-1.5 font-bold">
                                  <BrandIcon
                                    name={m.is_internal_note ? 'lock' : 'userCheck'}
                                    size={12}
                                  />
                                  {m.is_internal_note ? (
                                    <span className="text-amber-900">
                                      NOTA INTERNA (AISLADA) · {m.author_email}
                                    </span>
                                  ) : (
                                    <span className="text-slate-700">
                                      {m.author_email} ({m.author_role})
                                    </span>
                                  )}
                                </span>
                                <span className="text-slate-500">
                                  {String(m.created_at).slice(11, 16)} UTC
                                </span>
                              </div>
                              <p className="mt-1.5 whitespace-pre-line leading-relaxed">{m.body}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Compositor con Conmutador Explícito Respuesta al Cliente vs Nota Interna */}
                    <form
                      onSubmit={handlePostMessage}
                      className="space-y-2.5 pt-3 border-t border-slate-200 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                          <button
                            type="button"
                            onClick={() => setIsInternalNote(false)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer transition ${
                              !isInternalNote
                                ? 'bg-[#0F4C81] text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <BrandIcon name="userCheck" size={12} />
                            <span>Respuesta al Cliente</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsInternalNote(true)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer transition ${
                              isInternalNote
                                ? 'bg-amber-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <BrandIcon name="lock" size={12} />
                            <span>Nota Interna (Aislada del Cliente)</span>
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={3}
                        value={msgBody}
                        onChange={(e) => setMsgBody(e.target.value)}
                        placeholder={
                          isInternalNote
                            ? 'Escribe una nota técnica interna para L1/L2 (nunca visible al cliente)...'
                            : 'Escribe una respuesta oficial visible para el cliente...'
                        }
                        className={`w-full rounded-xl border px-3 py-2 outline-none transition ${
                          isInternalNote
                            ? 'border-amber-300 bg-amber-50/50 focus:border-amber-500'
                            : 'border-slate-300 bg-white focus:border-[#0078D4]'
                        }`}
                      />

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={sendingMsg || !msgBody.trim()}
                          className={`px-4 py-2 rounded-lg text-white font-bold cursor-pointer disabled:opacity-50 ${
                            isInternalNote
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : 'bg-[#0F4C81] hover:bg-[#0B3B64]'
                          }`}
                        >
                          {isInternalNote ? 'Guardar Nota Interna' : 'Enviar Respuesta al Cliente'}
                        </button>
                      </div>
                    </form>
                  </Card>

                  {/* COLUMNA DERECHA (5 cols): ASISTENTE DE SOLUCIÓN + ACCESO REMOTO 24h */}
                  <div className="xl:col-span-5 space-y-4">
                    {/* Tarjeta 1: Asistente de Solución */}
                    <Card className="p-4 space-y-3 border-t-[3px] border-t-indigo-600">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <BrandIcon name="sparkles" size={16} duotone badged />
                          <h3 className="text-sm font-extrabold text-slate-900">
                            Asistente de Solución
                          </h3>
                        </div>
                        {assist && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono text-[10px] font-bold">
                            Confianza {assist.confidence_pct}%
                          </span>
                        )}
                      </div>

                      {assist ? (
                        <div className="space-y-3 text-xs">
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                            <div className="text-[10px] font-extrabold uppercase text-slate-500">
                              Diagnóstico Guiado
                            </div>
                            <p className="text-slate-800 leading-relaxed">{assist.probable_diagnosis}</p>
                          </div>

                          <div
                            className={`rounded-xl border p-2.5 text-[11px] font-semibold ${
                              assist.recommended_escalation === 'ESCALATE_L2'
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            }`}
                          >
                            Recomendación: <strong>{assist.recommended_escalation}</strong> —{' '}
                            {assist.escalation_reason}
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-[11px] font-extrabold uppercase text-slate-600">
                              Runbook de Resolución
                            </div>
                            <ol className="list-decimal list-inside space-y-1 text-slate-700">
                              {assist.guided_steps.map((st, idx) => (
                                <li key={idx}>{st}</li>
                              ))}
                            </ol>
                          </div>

                          {assist.product_docs_citations.length > 0 && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-extrabold uppercase text-slate-600">
                                Guías Oficiales Citadas
                              </div>
                              {assist.product_docs_citations.map((doc) => (
                                <div
                                  key={doc.doc_id}
                                  className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5"
                                >
                                  <div className="font-mono text-[10px] font-bold text-[#0F4C81]">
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
                              toast.success('Respuesta sugerida insertada en el editor para el cliente');
                            }}
                            className="w-full py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold cursor-pointer"
                          >
                            Insertar Respuesta Sugerida
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">
                          Selecciona una solicitud para recibir diagnóstico guiado y respuesta sugerida en 1 clic.
                        </div>
                      )}
                    </Card>

                    {/* Tarjeta 2: Consola Remota JIT Autorizada (24h) + Diagnóstico Vivo + Auditoría Legal */}
                    <Card className="p-4 space-y-3 border-t-[3px] border-t-emerald-600">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <BrandIcon name="shieldCheck" size={16} duotone badged />
                          <div>
                            <h3 className="text-sm font-extrabold text-slate-900">
                              Consola Remota JIT (24h)
                            </h3>
                            <p className="text-[10px] text-slate-500">
                              Grants activos {focusSection !== 'remote' && selectedTicket ? `para ${selectedTicket.tenant_id}` : 'en tus Pods'}: {visibleJitGrants.length}
                            </p>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 font-mono text-[10px] font-bold text-emerald-800">
                          ZERO STANDING
                        </span>
                      </div>

                      {visibleJitGrants.length === 0 ? (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600">
                          El cliente no ha otorgado un token temporal JIT activo
                          {focusSection !== 'remote' && selectedTicket ? ` para ${selectedTicket.tenant_id}` : ''}. Solicítalo al{' '}
                          <strong className="font-mono">CLIENT_ADMIN</strong> desde su portal si requieres diagnóstico directo.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <input
                            type="text"
                            value={jitDetail}
                            onChange={(e) => setJitDetail(e.target.value)}
                            placeholder="Detalle técnico a registrar en bitácora inmutable..."
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                          {canConfigAssist && (
                            <EnterpriseSelect
                              searchable={false}
                              size="xs"
                              value={jitRemediation}
                              onChange={(v) => setJitRemediation(v as SupportJitConfigAssistAction)}
                              options={[
                                { value: 'VERIFY_TOPOLOGY_SYNC', label: 'Asistencia L2: Sincronizar Topología Única' },
                                { value: 'RESET_WEBHOOK_FAILURES', label: 'Asistencia L2: Depurar Cola Fallida Webhooks' },
                                { value: 'CLEAR_EXPIRED_READ_ONLY', label: 'Asistencia L2: Liberar Read-Only Vigente' },
                                { value: 'RECOMPUTE_PREDICTIVE_RUL', label: 'Asistencia L2: Auditar Alertas RUL/MTBF' },
                              ]}
                            />
                          )}
                          {visibleJitGrants.map((g) => (
                            <div
                              key={g.grant_id}
                              className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs space-y-2"
                            >
                              <div>
                                <div className="font-mono font-bold text-emerald-950">
                                  {g.grant_id} · {g.tenant_id}
                                </div>
                                <div className="text-[10px] font-mono text-emerald-800">
                                  Alcance: {g.access_scope} · Expira:{' '}
                                  {String(g.expires_at_utc).slice(0, 16).replace('T', ' ')} UTC
                                </div>
                                <div className="text-[11px] text-slate-700 mt-0.5">{g.reason}</div>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleRunJitAction(g, 'READ_ONLY_DIAG')}
                                  className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Diagnóstico L1/L2
                                </button>
                                {canConfigAssist && g.access_scope === 'CONFIG_ASSIST' && (
                                  <button
                                    type="button"
                                    onClick={() => handleRunJitAction(g, 'CONFIG_ASSIST')}
                                    className="px-2.5 py-1 rounded-md bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Ejecutar Asistencia L2
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRevokeJitGrant(g.grant_id)}
                                  className="px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer"
                                >
                                  Revocar JIT
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {jitSnapshot && (
                        <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3 space-y-2 text-[11px]">
                          <div className="flex items-center justify-between font-mono font-bold text-[#0F4C81]">
                            <span>TELEMETRÍA SANITIZADA · {jitSnapshot.tenant_id}</span>
                            <span>{jitSnapshot.plan_codigo} ({jitSnapshot.estado_suscripcion})</span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px] text-slate-700">
                            <div className="bg-white rounded p-1.5 border border-slate-200">
                              <strong>RTLS:</strong> {jitSnapshot.rtls_health.gateways_online}/{jitSnapshot.rtls_health.gateways_total} online · {jitSnapshot.rtls_health.open_geofence_alerts} alertas
                            </div>
                            <div className="bg-white rounded p-1.5 border border-slate-200">
                              <strong>Webhooks:</strong> {jitSnapshot.webhooks_health.active_endpoints} activos · {jitSnapshot.webhooks_health.recent_failures} fallos
                            </div>
                            <div className="bg-white rounded p-1.5 border border-slate-200">
                              <strong>SSO/QR:</strong> {jitSnapshot.sso_health.mappings_count} mapeos · QR SSO: {jitSnapshot.sso_health.require_sso_for_qr_report ? 'ON' : 'OFF'}
                            </div>
                            <div className="bg-white rounded p-1.5 border border-slate-200">
                              <strong>Planta:</strong> {jitSnapshot.operations_health.open_capas} CAPAs · {jitSnapshot.operations_health.expired_instruments} inst. venc.
                            </div>
                            <div className="col-span-2 bg-white rounded p-1.5 border border-slate-200">
                              <strong>Cuotas:</strong> Sitios {jitSnapshot.quotas_usage.sites.used}/{jitSnapshot.quotas_usage.sites.max ?? '∞'} · Activos {jitSnapshot.quotas_usage.assets.used}/{jitSnapshot.quotas_usage.assets.max ?? '∞'} · Usuarios {jitSnapshot.quotas_usage.users.used}/{jitSnapshot.quotas_usage.users.max ?? '∞'}
                            </div>
                          </div>
                          {jitSnapshot.config_assist_diff && (
                            <div className="rounded bg-indigo-50 border border-indigo-200 p-2 font-mono text-[10px] text-indigo-900">
                              <div className="font-bold">DIFF CONFIG_ASSIST: {jitSnapshot.config_assist_diff.remediation_code}</div>
                              <div>{jitSnapshot.config_assist_diff.summary}</div>
                              <div>Antes: {JSON.stringify(jitSnapshot.config_assist_diff.before)} → Después: {JSON.stringify(jitSnapshot.config_assist_diff.after)}</div>
                            </div>
                          )}
                        </div>
                      )}

                      {jitAuditLogs.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 space-y-1">
                          <div className="text-[10px] font-extrabold uppercase text-slate-500">
                            Bitácora Legal Inmutable ({jitAuditLogs.length})
                          </div>
                          {jitAuditLogs.slice(0, 4).map((a) => (
                            <div
                              key={a.audit_id}
                              className="text-[10px] font-mono text-slate-600 bg-slate-50 rounded px-2 py-1 border border-slate-200"
                            >
                              [{a.grant_id}] <strong>{a.staff_email}</strong> · {a.action_code} ({a.detail})
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>
                  </div>
                </div>
              </>
            ) : (
              <Card className="p-8 text-center text-xs text-slate-400">
                Selecciona una solicitud de la bandeja regional izquierda para abrir su consola ServiceNow.
              </Card>
            )}
          </div>
        </div>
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
                <input
                  type="number"
                  min="5"
                  value={slaFrMin}
                  onChange={(e) => setSlaFrMin(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Resolución (min)</label>
                <input
                  type="number"
                  min="15"
                  value={slaResMin}
                  onChange={(e) => setSlaResMin(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                />
              </div>
              <div className="col-span-2 flex items-end gap-2">
                <div className="flex-1">
                  <label className="block font-bold text-slate-700 mb-1">
                    Umbral Auto-Escalamiento L1 → L2 (%)
                  </label>
                  <input
                    type="number"
                    min="50"
                    max="99"
                    value={slaEscPct}
                    onChange={(e) => setSlaEscPct(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white font-bold cursor-pointer"
                >
                  Guardar SLA
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden text-xs">
              {slaPolicies.map((p) => (
                <div
                  key={p.policy_id}
                  className="px-3 py-2 flex items-center justify-between bg-white"
                >
                  <span className="font-mono font-bold text-slate-900">
                    {p.plan_codigo} · {p.severidad}
                  </span>
                  <span className="font-mono text-[11px] text-slate-600">
                    1ª resp: {p.first_response_minutes}m · Res: {p.resolution_minutes}m · Escala L2 ≥{' '}
                    {p.auto_escalate_l2_pct}%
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

            <form
              onSubmit={handleAddDynamicField}
              className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200"
            >
              <div>
                <label className="block font-bold text-slate-600 mb-1">Clave Campo (JSONB) *</label>
                <input
                  type="text"
                  required
                  value={newFieldKey}
                  onChange={(e) => setNewFieldKey(e.target.value)}
                  placeholder="ej. firmware_version"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                />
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
                <label className="block font-bold text-slate-600 mb-1">
                  Pregunta Visible al Cliente *
                </label>
                <input
                  type="text"
                  required
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  placeholder="Ej. Versión de firmware de la antena"
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
              {newFieldType === 'SELECT' && (
                <div className="col-span-2">
                  <label className="block font-bold text-slate-600 mb-1">
                    Opciones (separadas por coma)
                  </label>
                  <input
                    type="text"
                    value={newFieldOptions}
                    onChange={(e) => setNewFieldOptions(e.target.value)}
                    placeholder="Opción 1, Opción 2, Opción 3"
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </div>
              )}
              <div className="col-span-2 flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newFieldReq}
                    onChange={(e) => setNewFieldReq(e.target.checked)}
                  />
                  <span>Obligatorio</span>
                </label>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white font-bold cursor-pointer"
                >
                  + Agregar Pregunta
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden text-xs">
              {editingSchema.fields.map((f) => (
                <div
                  key={f.field_key}
                  className="px-3 py-2 flex items-center justify-between gap-2 bg-white"
                >
                  <div>
                    <span className="font-bold text-slate-900">{f.label}</span>{' '}
                    <span className="font-mono text-[10px] text-slate-500">
                      ({f.field_key} · {f.field_type}
                      {f.required ? ' · REQ' : ''})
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
