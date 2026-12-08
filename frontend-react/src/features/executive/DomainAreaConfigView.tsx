import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  ControlPlaneGovernanceDomain,
  DomainAccessProfileDto,
  DomainAreaConfigWorkspaceResponse,
  DomainPermissionAction,
  DomainStaffMemberDto,
  DomainWorkGroupDto,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { openRevisionLedgerDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';
import { DomainAreaRulesSubpanel } from './DomainAreaRulesSubpanel';
import { CommercialAiRadarPanel } from './CommercialAiRadarPanel';
import { AiFinOpsQuotaMonitorPanel } from './AiFinOpsQuotaMonitorPanel';

type AreaTabKey = 'members' | 'profiles' | 'groups' | 'rules' | 'ai_radar' | 'ai_finops';

const PERM_ACTION_LABELS: ReadonlyArray<{ action: DomainPermissionAction; label: string }> = [
  { action: 'VIEW', label: 'Ver' },
  { action: 'CREATE_EDIT', label: 'Crear / Editar' },
  { action: 'APPROVE', label: 'Aprobar' },
  { action: 'EXPORT', label: 'Exportar' },
];

const DOMAIN_META: Record<
  ControlPlaneGovernanceDomain,
  { title: string; subtitle: string; regionLabel: string; groupNoun: string }
> = {
  COMMERCIAL: {
    title: 'Configuración del Área · Comercial y Ventas',
    subtitle: 'Administra tu equipo de ventas, perfiles comerciales, zonas de atención y políticas de cotización de forma autónoma.',
    regionLabel: 'Región o Cartera Asignada',
    groupNoun: 'Equipo de Ventas / Zona',
  },
  SUPPORT: {
    title: 'Configuración del Área · Operativo y Mesa de Soporte',
    subtitle: 'Administra agentes y especialistas, perfiles de atención, equipos regionales de guardia y tiempos límite de servicio.',
    regionLabel: 'Región de Atención',
    groupNoun: 'Equipo Regional de Soporte',
  },
  CORPORATE: {
    title: 'Configuración del Área · Corporativo y Dirección',
    subtitle: 'Administra directores y analistas, perfiles de consulta ejecutiva, comités internos y metas financieras.',
    regionLabel: 'Comité o Responsabilidad',
    groupNoun: 'Comité o Área Ejecutiva',
  },
  MASTER: {
    title: 'Panel Maestro de Plataforma · Gobierno Transversal',
    subtitle: 'Supervisión integral de Comercial, Soporte y Corporativo, encendido de módulos globales, catálogo base e historial de cambios.',
    regionLabel: 'Alcance Global',
    groupNoun: 'Área',
  },
};

export interface DomainAreaConfigViewProps {
  initialDomain: ControlPlaneGovernanceDomain;
  onNavigateExecutiveView?: (viewId: string) => void;
}

export const DomainAreaConfigView: React.FC<DomainAreaConfigViewProps> = ({
  initialDomain,
  onNavigateExecutiveView,
}) => {
  const { repositories } = useEnterpriseContext();
  const [activeDomain, setActiveDomain] = useState<ControlPlaneGovernanceDomain>(initialDomain);
  const [activeTab, setActiveTab] = useState<AreaTabKey>('members');
  const [workspace, setWorkspace] = useState<DomainAreaConfigWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Tab 1: Colaborador
  const [editingMemberId, setEditingMemberId] = useState('');
  const [memName, setMemName] = useState('');
  const [memEmail, setMemEmail] = useState('');
  const [memProfileId, setMemProfileId] = useState('');
  const [memRegion, setMemRegion] = useState('');
  const [memGroupId, setMemGroupId] = useState('');

  // Tab 2: Perfil de Acceso
  const [editingProfileId, setEditingProfileId] = useState('');
  const [profName, setProfName] = useState('');
  const [profDesc, setProfDesc] = useState('');
  const [profPerms, setProfPerms] = useState<Record<string, DomainPermissionAction[]>>({});

  // Tab 3: Grupo / Zona
  const [editingGroupId, setEditingGroupId] = useState('');
  const [grpName, setGrpName] = useState('');
  const [grpDesc, setGrpDesc] = useState('');
  const [grpLeaderId, setGrpLeaderId] = useState('');
  const [grpRegionsCsv, setGrpRegionsCsv] = useState('');
  const [grpRule, setGrpRule] = useState('');
  const [grpShift, setGrpShift] = useState('');
  const [grpEscTarget, setGrpEscTarget] = useState('');

  useEffect(() => {
    setActiveDomain(initialDomain);
  }, [initialDomain]);

  const loadWorkspace = async (domainToLoad: ControlPlaneGovernanceDomain) => {
    setLoading(true);
    try {
      const res = await repositories.executive.getDomainAreaConfig(domainToLoad);
      if (res?.success) {
        setWorkspace(res);
        if (res.profiles?.[0] && !memProfileId) setMemProfileId(res.profiles[0].profile_id);
        if (res.submodules?.length && Object.keys(profPerms).length === 0) {
          const defaults: Record<string, DomainPermissionAction[]> = {};
          res.submodules.forEach((s) => {
            defaults[s.key] = ['VIEW'];
          });
          setProfPerms(defaults);
        }
      } else {
        toast.error(res?.error || 'No tienes permiso para acceder a esta área.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setEditingMemberId('');
    setEditingProfileId('');
    setEditingGroupId('');
    setProfPerms({});
    loadWorkspace(activeDomain);
  }, [activeDomain, repositories]);

  const operationalDomain = activeDomain === 'MASTER' ? null : activeDomain;
  const meta = DOMAIN_META[activeDomain];

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operationalDomain || !memName.trim() || !memEmail.trim()) return;
    setSaving(true);
    try {
      const res = await repositories.executive.saveDomainStaffMember({
        member_id: editingMemberId || undefined,
        domain: operationalDomain,
        nombre: memName.trim(),
        email: memEmail.trim().toLowerCase(),
        profile_id: memProfileId || workspace?.profiles?.[0]?.profile_id,
        region_or_portfolio: memRegion.trim() || 'Cobertura General',
        group_id: memGroupId || null,
        status: 'ACTIVE',
        corporate_access_active: true,
      });
      if (res?.success) {
        toast.success(`Colaborador ${res.member?.nombre} guardado en ${meta.title}`);
        setEditingMemberId('');
        setMemName('');
        setMemEmail('');
        setMemRegion('');
        await loadWorkspace(activeDomain);
      } else {
        toast.error(res?.error || 'Error guardando colaborador');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMemberStatus = async (m: DomainStaffMemberDto) => {
    const nextStatus = m.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const res = await repositories.executive.saveDomainStaffMember({
      ...m,
      status: nextStatus,
      corporate_access_active: nextStatus === 'ACTIVE',
    });
    if (res?.success) {
      toast.info(nextStatus === 'ACTIVE' ? `Acceso reactivado para ${m.nombre}` : `Acceso suspendido para ${m.nombre}`);
      await loadWorkspace(activeDomain);
    }
  };

  const toggleSubmoduleAction = (subKey: string, action: DomainPermissionAction) => {
    setProfPerms((prev) => {
      const current = prev[subKey] || [];
      const next = current.includes(action) ? current.filter((a) => a !== action) : [...current, action];
      return { ...prev, [subKey]: next };
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operationalDomain || !profName.trim()) return;
    setSaving(true);
    try {
      const res = await repositories.executive.saveDomainAccessProfile({
        profile_id: editingProfileId || undefined,
        domain: operationalDomain,
        nombre: profName.trim(),
        descripcion: profDesc.trim(),
        submodule_permissions: profPerms,
      });
      if (res?.success) {
        toast.success(`Perfil de Acceso '${res.profile?.nombre}' guardado`);
        setEditingProfileId('');
        setProfName('');
        setProfDesc('');
        await loadWorkspace(activeDomain);
      } else {
        toast.error(res?.error || 'Error guardando perfil');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operationalDomain || !grpName.trim()) return;
    setSaving(true);
    try {
      const res = await repositories.executive.saveDomainWorkGroup({
        group_id: editingGroupId || undefined,
        domain: operationalDomain,
        nombre: grpName.trim(),
        descripcion: grpDesc.trim(),
        leader_member_id: grpLeaderId || null,
        regions_or_segments: grpRegionsCsv
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        auto_assignment_rule: grpRule.trim() || 'Asignación automática por zona',
        on_call_shift: grpShift.trim() || null,
        escalation_target_group_id: grpEscTarget || null,
      });
      if (res?.success) {
        toast.success(`${meta.groupNoun} '${res.group?.nombre}' guardado`);
        setEditingGroupId('');
        setGrpName('');
        setGrpDesc('');
        setGrpRegionsCsv('');
        setGrpRule('');
        setGrpShift('');
        await loadWorkspace(activeDomain);
      } else {
        toast.error(res?.error || 'Error guardando grupo');
      }
    } finally {
      setSaving(false);
    }
  };

  const openEntityHistory = (entityId: string, label: string) => {
    openRevisionLedgerDrawer({
      entityType: 'DOMAIN_AREA_CONFIG',
      entityId,
      entityLabel: label,
    });
  };

  if (loading && !workspace) {
    return <Card className="p-6 text-xs text-slate-500">Cargando Configuración del Área...</Card>;
  }

  const members = workspace?.members || [];
  const profiles = workspace?.profiles || [];
  const groups = workspace?.groups || [];
  const submodules = workspace?.submodules || [];
  const profileNameMap = new Map(profiles.map((p) => [p.profile_id, p.nombre]));
  const groupNameMap = new Map(groups.map((g) => [g.group_id, g.nombre]));
  const isSuperadminMultiDomain = (workspace?.allowed_domains?.length || 0) > 1;

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">{meta.title}</h2>
            <p className="text-xs text-slate-500">{meta.subtitle}</p>
          </div>
          {isSuperadminMultiDomain && (
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {(
                [
                  { id: 'MASTER', label: 'Panel Maestro' },
                  { id: 'COMMERCIAL', label: 'Comercial y Ventas' },
                  { id: 'SUPPORT', label: 'Soporte Operativo' },
                  { id: 'CORPORATE', label: 'Corporativo y Dirección' },
                ] as Array<{ id: ControlPlaneGovernanceDomain; label: string }>
              ).map((dom) => (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => setActiveDomain(dom.id)}
                  className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer transition ${
                    activeDomain === dom.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {dom.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {activeDomain !== 'MASTER' && (
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 text-xs">
            {(
              [
                ...(activeDomain === 'COMMERCIAL'
                  ? [{ id: 'ai_radar' as AreaTabKey, label: '⚡ Radar de Oportunidades IA' }]
                  : []),
                ...(activeDomain === 'CORPORATE'
                  ? [{ id: 'ai_finops' as AreaTabKey, label: '⚡ Monitor FinOps IA' }]
                  : []),
                { id: 'members' as AreaTabKey, label: `Equipo y Colaboradores (${members.length})` },
                { id: 'profiles' as AreaTabKey, label: `Perfiles de Acceso (${profiles.length})` },
                { id: 'groups' as AreaTabKey, label: `Grupos y Zonas de Atención (${groups.length})` },
                { id: 'rules' as AreaTabKey, label: 'Reglas del Módulo' },
              ]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
                  activeTab === t.id
                    ? 'bg-[var(--token-brand-primary)] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* VISTA MAESTRA TRANSVERSAL EXCLUSIVA SUPERADMIN GENERAL */}
      {activeDomain === 'MASTER' && workspace?.master_summary && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                { key: 'COMMERCIAL', label: 'Comercial y Ventas', accent: 'border-sky-200 bg-sky-50/40' },
                { key: 'SUPPORT', label: 'Operativo y Mesa de Soporte', accent: 'border-emerald-200 bg-emerald-50/40' },
                { key: 'CORPORATE', label: 'Corporativo y Dirección', accent: 'border-indigo-200 bg-indigo-50/40' },
              ] as const
            ).map((card) => (
              <Card key={card.key} className={`p-4 space-y-2.5 ${card.accent}`}>
                <div className="font-bold text-slate-900 text-sm">{card.label}</div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-white border border-slate-200 p-2">
                    <div className="text-lg font-extrabold text-slate-900">
                      {workspace.master_summary!.total_members_by_domain[card.key]}
                    </div>
                    <div className="text-[10px] text-slate-500">Colaboradores</div>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200 p-2">
                    <div className="text-lg font-extrabold text-slate-900">
                      {workspace.master_summary!.total_profiles_by_domain[card.key]}
                    </div>
                    <div className="text-[10px] text-slate-500">Perfiles</div>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200 p-2">
                    <div className="text-lg font-extrabold text-slate-900">
                      {workspace.master_summary!.total_groups_by_domain[card.key]}
                    </div>
                    <div className="text-[10px] text-slate-500">Grupos/Zonas</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDomain(card.key)}
                  className="w-full py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                >
                  Administrar {card.label} →
                </button>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-900">Módulos Globales de la Plataforma</div>
                <div className="text-[11px] text-slate-500">
                  {workspace.master_summary.global_modules_enabled} de {workspace.master_summary.global_modules_count} módulos habilitados globalmente.
                </div>
              </div>
              {onNavigateExecutiveView && (
                <button
                  type="button"
                  onClick={() => onNavigateExecutiveView('cp_nocode_orchestrator')}
                  className="px-3 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer shrink-0"
                >
                  Encender / Apagar Módulos
                </button>
              )}
            </Card>
            <Card className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-900">Catálogo Base, Precios y Proveedores</div>
                <div className="text-[11px] text-slate-500">
                  {workspace.master_summary.catalog_items_count} artículos y servicios en el catálogo maestro.
                </div>
              </div>
              {onNavigateExecutiveView && (
                <button
                  type="button"
                  onClick={() => onNavigateExecutiveView('cp_master_catalog')}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer shrink-0"
                >
                  Administrar Catálogo Base
                </button>
              )}
            </Card>
          </div>

          <Card className="p-4 space-y-2.5">
            <div className="font-bold text-slate-900">
              Historial de Cambios de Toda la Organización ({workspace.recent_revisions.length})
            </div>
            {workspace.recent_revisions.length === 0 ? (
              <div className="text-slate-500 py-3">Aún no se registran modificaciones en las configuraciones de área.</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {workspace.recent_revisions.map((rev) => (
                  <div key={rev.revision_id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 mr-1.5">{rev.revision_code}</span>
                      <span className="font-bold text-slate-900">{rev.entity_label}</span>
                      <div className="text-[11px] text-slate-500">
                        {rev.change_reason} · Por {rev.actor_email}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEntityHistory(rev.entity_id, rev.entity_label)}
                      className="px-2.5 py-1 rounded border border-slate-300 text-[11px] font-bold hover:bg-slate-50 cursor-pointer"
                    >
                      Comparar (Antes vs. Después)
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* PESTAÑA 1: EQUIPO Y COLABORADORES */}
      {operationalDomain && activeTab === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <Card className="lg:col-span-5 p-4 space-y-3">
            <div className="font-bold text-slate-900">
              {editingMemberId ? 'Editar Colaborador del Área' : 'Registrar Colaborador en esta Área'}
            </div>
            <form onSubmit={handleSaveMember} className="space-y-2.5">
              <input
                type="text"
                required
                value={memName}
                onChange={(e) => setMemName(e.target.value)}
                placeholder="Nombre completo *"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                type="email"
                required
                value={memEmail}
                onChange={(e) => setMemEmail(e.target.value)}
                placeholder="Correo corporativo *"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Perfil de Acceso</label>
                <EnterpriseSelect
                  value={memProfileId || profiles[0]?.profile_id || ''}
                  onChange={setMemProfileId}
                  options={profiles.map((p) => ({ value: p.profile_id, label: p.nombre }))}
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">{meta.regionLabel}</label>
                <input
                  type="text"
                  value={memRegion}
                  onChange={(e) => setMemRegion(e.target.value)}
                  placeholder="Ej. México Norte / Cartera Automotriz"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">{meta.groupNoun}</label>
                <EnterpriseSelect
                  value={memGroupId}
                  onChange={setMemGroupId}
                  options={[
                    { value: '', label: 'Sin grupo asignado' },
                    ...groups.map((g) => ({ value: g.group_id, label: g.nombre })),
                  ]}
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer"
                >
                  {saving ? 'Guardando...' : editingMemberId ? 'Actualizar Colaborador' : 'Dar de Alta y Activar Acceso'}
                </button>
                {editingMemberId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMemberId('');
                      setMemName('');
                      setMemEmail('');
                      setMemRegion('');
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-300 font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>
          </Card>

          <Card className="lg:col-span-7 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">
              Colaboradores de {workspace?.domain_label} ({members.length})
            </div>
            <div className="divide-y divide-slate-100">
              {members.map((m) => (
                <div key={m.member_id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{m.nombre}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          m.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {m.status === 'ACTIVE' ? 'Acceso Activo' : 'Suspendido'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {m.email} · Perfil: <strong className="text-slate-700">{profileNameMap.get(m.profile_id) || m.profile_id}</strong>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {meta.regionLabel}: <strong>{m.region_or_portfolio}</strong>
                      {m.group_id && ` · ${groupNameMap.get(m.group_id) || m.group_id}`}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMemberId(m.member_id);
                        setMemName(m.nombre);
                        setMemEmail(m.email);
                        setMemProfileId(m.profile_id);
                        setMemRegion(m.region_or_portfolio);
                        setMemGroupId(m.group_id || '');
                      }}
                      className="px-2.5 py-1 rounded border border-slate-300 text-[11px] font-semibold cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleMemberStatus(m)}
                      className="px-2.5 py-1 rounded border border-amber-300 text-amber-800 text-[11px] font-semibold cursor-pointer"
                    >
                      {m.status === 'ACTIVE' ? 'Suspender' : 'Reactivar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEntityHistory(`${operationalDomain}:${m.member_id}`, m.nombre)}
                      className="px-2.5 py-1 rounded border border-slate-200 text-slate-600 text-[11px] font-semibold cursor-pointer"
                    >
                      Historial
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* PESTAÑA 2: PERFILES DE ACCESO */}
      {operationalDomain && activeTab === 'profiles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <Card className="lg:col-span-6 p-4 space-y-3">
            <div className="font-bold text-slate-900">
              {editingProfileId ? 'Editar Perfil de Acceso' : 'Crear o Personalizar Perfil de Acceso'}
            </div>
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <input
                type="text"
                required
                value={profName}
                onChange={(e) => setProfName(e.target.value)}
                placeholder="Nombre del Perfil (ej. Supervisor Regional) *"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                type="text"
                value={profDesc}
                onChange={(e) => setProfDesc(e.target.value)}
                placeholder="Descripción breve de responsabilidades..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />

              <div className="space-y-2">
                <div className="font-bold text-slate-700">Permisos por Submódulo (marca las casillas):</div>
                {submodules.map((sub) => {
                  const selectedActions = profPerms[sub.key] || [];
                  return (
                    <div key={sub.key} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                      <div className="font-bold text-slate-800">{sub.label}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {PERM_ACTION_LABELS.map((item) => {
                          const checked = selectedActions.includes(item.action);
                          return (
                            <button
                              key={item.action}
                              type="button"
                              onClick={() => toggleSubmoduleAction(sub.key, item.action)}
                              className={`px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer ${
                                checked ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-300'
                              }`}
                            >
                              {checked ? '✓ ' : '+ '}
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Guardar Perfil de Acceso'}
              </button>
            </form>
          </Card>

          <Card className="lg:col-span-6 p-4 space-y-2.5">
            <div className="font-bold text-slate-900">Perfiles Configurados en el Área ({profiles.length})</div>
            <div className="space-y-2">
              {profiles.map((p: DomainAccessProfileDto) => (
                <div key={p.profile_id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{p.nombre}</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProfileId(p.profile_id);
                          setProfName(p.nombre);
                          setProfDesc(p.descripcion);
                          setProfPerms({ ...p.submodule_permissions });
                        }}
                        className="px-2 py-0.5 rounded border border-slate-300 text-[10px] font-bold cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => openEntityHistory(`${operationalDomain}:${p.profile_id}`, `Perfil: ${p.nombre}`)}
                        className="px-2 py-0.5 rounded border border-slate-200 text-slate-600 text-[10px] font-bold cursor-pointer"
                      >
                        Historial
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500">{p.descripcion}</div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {Object.entries(p.submodule_permissions || {}).map(([subKey, acts]) => (
                      <span key={subKey} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {submodules.find((s) => s.key === subKey)?.label || subKey}:{' '}
                        {(acts || []).map((a) => PERM_ACTION_LABELS.find((x) => x.action === a)?.label || a).join(', ')}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* PESTAÑA 3: GRUPOS Y ZONAS DE ATENCIÓN */}
      {operationalDomain && activeTab === 'groups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <Card className="lg:col-span-5 p-4 space-y-3">
            <div className="font-bold text-slate-900">
              {editingGroupId ? `Editar ${meta.groupNoun}` : `Nuevo ${meta.groupNoun}`}
            </div>
            <form onSubmit={handleSaveGroup} className="space-y-2.5">
              <input
                type="text"
                required
                value={grpName}
                onChange={(e) => setGrpName(e.target.value)}
                placeholder={`Nombre del ${meta.groupNoun} *`}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                type="text"
                value={grpDesc}
                onChange={(e) => setGrpDesc(e.target.value)}
                placeholder="Descripción de cobertura o alcance..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Responsable / Coordinador</label>
                <EnterpriseSelect
                  value={grpLeaderId}
                  onChange={setGrpLeaderId}
                  options={[
                    { value: '', label: 'Seleccionar colaborador...' },
                    ...members.map((m) => ({ value: m.member_id, label: m.nombre })),
                  ]}
                />
              </div>
              <input
                type="text"
                value={grpRegionsCsv}
                onChange={(e) => setGrpRegionsCsv(e.target.value)}
                placeholder="Zonas, industrias o segmentos separados por coma"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                type="text"
                value={grpRule}
                onChange={(e) => setGrpRule(e.target.value)}
                placeholder="Regla de asignación automática"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
              {operationalDomain === 'SUPPORT' && (
                <>
                  <input
                    type="text"
                    value={grpShift}
                    onChange={(e) => setGrpShift(e.target.value)}
                    placeholder="Horario o turno de guardia (ej. Lun-Sáb 07:00-21:00)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                  <EnterpriseSelect
                    value={grpEscTarget}
                    onChange={setGrpEscTarget}
                    options={[
                      { value: '', label: 'Sin escalamiento adicional' },
                      ...groups.map((g) => ({ value: g.group_id, label: `Escalar a: ${g.nombre}` })),
                    ]}
                  />
                </>
              )}
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer"
              >
                {saving ? 'Guardando...' : `Guardar ${meta.groupNoun}`}
              </button>
            </form>
          </Card>

          <Card className="lg:col-span-7 p-4 space-y-2.5">
            <div className="font-bold text-slate-900">Grupos y Zonas Configuradas ({groups.length})</div>
            <div className="space-y-2">
              {groups.map((g: DomainWorkGroupDto) => (
                <div key={g.group_id} className="rounded-xl border border-slate-200 p-3 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{g.nombre}</div>
                      <div className="text-[11px] text-slate-500">{g.descripcion}</div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGroupId(g.group_id);
                          setGrpName(g.nombre);
                          setGrpDesc(g.descripcion);
                          setGrpLeaderId(g.leader_member_id || '');
                          setGrpRegionsCsv((g.regions_or_segments || []).join(', '));
                          setGrpRule(g.auto_assignment_rule);
                          setGrpShift(g.on_call_shift || '');
                          setGrpEscTarget(g.escalation_target_group_id || '');
                        }}
                        className="px-2 py-0.5 rounded border border-slate-300 text-[10px] font-bold cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await repositories.executive.deleteDomainWorkGroup(operationalDomain, g.group_id);
                          await loadWorkspace(activeDomain);
                        }}
                        className="px-2 py-0.5 rounded border border-rose-200 text-rose-700 text-[10px] font-bold cursor-pointer"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Responsable: <strong>{g.leader_name}</strong> · Regla: {g.auto_assignment_rule}
                  </div>
                  {g.on_call_shift && <div className="text-[11px] text-sky-800 font-semibold">Guardia: {g.on_call_shift}</div>}
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {(g.regions_or_segments || []).map((seg) => (
                      <span key={seg} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {seg}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* PESTAÑA 4: REGLAS DEL MÓDULO */}
      {operationalDomain && activeTab === 'rules' && (
        <DomainAreaRulesSubpanel
          domain={operationalDomain}
          commercialRules={workspace?.commercial_rules}
          supportRules={workspace?.support_rules}
          corporateRules={workspace?.corporate_rules}
          onSaved={() => loadWorkspace(activeDomain)}
        />
      )}

      {/* PESTAÑA RADAR DE OPORTUNIDADES IA (COMERCIAL Y VENTAS) */}
      {operationalDomain === 'COMMERCIAL' && activeTab === 'ai_radar' && (
        <CommercialAiRadarPanel
          onNavigateOrders={() => onNavigateExecutiveView?.('cp_orders')}
        />
      )}

      {/* PESTAÑA MONITOR FINOPS IA (DIRECCIÓN CORPORATIVA) */}
      {operationalDomain === 'CORPORATE' && activeTab === 'ai_finops' && (
        <AiFinOpsQuotaMonitorPanel mode="executive" />
      )}

      {/* MONITOR FINOPS Y CUOTAS PERSONALIZADAS EN PANEL MAESTRO */}
      {activeDomain === 'MASTER' && (
        <AiFinOpsQuotaMonitorPanel mode="master" />
      )}
    </div>
  );
};
