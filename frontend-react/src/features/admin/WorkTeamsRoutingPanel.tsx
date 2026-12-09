import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  OrgHierarchyNodeDto,
  PlantShiftDto,
  RbacRoleTemplateDto,
  TeamRoutingSeverity,
  TeamRoutingTriggerSource,
  TenantIamUserDto,
  TenantWorkTeamDto,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  resolveUniquePlantShifts,
  resolveUniqueScopedOrgNodes,
} from '../../shared/utils/catalogDedupHelpers';
import { buildPlainSpanishRoutingSentence } from '../../../../src/domain/services/AuditPlanScheduleEngine';

const FAILURE_TRIGGER_OPTIONS: Array<{ value: TeamRoutingTriggerSource; label: string }> = [
  { value: 'AUDIT_FAIL', label: 'Hallazgo o falla en Inspección / Auditoría' },
  { value: 'TRIAJE_QR', label: 'Reporte rápido mediante escaneo QR' },
  { value: 'CAPA_OVERDUE', label: 'Acción Correctiva (CAPA) vencida sin cierre' },
  { value: 'SOP_GAP', label: 'Brecha en Procedimientos (SOP) o documentación' },
  { value: 'RTLS_ALERT', label: 'Salida de activo fuera de zona autorizada' },
];

const URGENCY_OPTIONS: Array<{ value: TeamRoutingSeverity; label: string }> = [
  { value: 'BAJA', label: 'Cualquier urgencia (Baja o mayor)' },
  { value: 'MEDIA', label: 'Urgencia Media o mayor' },
  { value: 'ALTA', label: 'Solo Alta o Crítica' },
  { value: 'CRITICA', label: 'Únicamente Crítica' },
];

export const WorkTeamsRoutingPanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  orgNodes: OrgHierarchyNodeDto[];
  shifts: PlantShiftDto[];
  onTeamsChanged?: () => Promise<void> | void;
}> = ({ plants, orgNodes, shifts, onTeamsChanged }) => {
  const { repositories } = useEnterpriseContext();
  const [teams, setTeams] = useState<TenantWorkTeamDto[]>([]);
  const [users, setUsers] = useState<TenantIamUserDto[]>([]);
  const [roleProfiles, setRoleProfiles] = useState<RbacRoleTemplateDto[]>([]);

  // Paso 1: Nombre y cobertura de áreas
  const [editingId, setEditingId] = useState('');
  const [nombre, setNombre] = useState('');
  const [especialidad, setEspecialidad] = useState('');
  const [plantId, setPlantId] = useState(plants[0]?.id_planta || '');
  const [shiftId, setShiftId] = useState(shifts[0]?.id_turno || '');
  const [coverAllPlant, setCoverAllPlant] = useState(true);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);

  // Paso 2: Responsables por Perfil/Puesto y/o Persona
  const [selectedProfileIds, setSelectedProfileIds] = useState<string[]>(['TPL-SUPERVISOR']);
  const [liderEmp, setLiderEmp] = useState('');
  const [liderNombre, setLiderNombre] = useState('');

  // Paso 3: Qué fallas atiende y en cuánto tiempo
  const [triggerSource, setTriggerSource] = useState<TeamRoutingTriggerSource>('AUDIT_FAIL');
  const [severityMin, setSeverityMin] = useState<TeamRoutingSeverity>('MEDIA');
  const [slaHoras, setSlaHoras] = useState('8');
  const [escalationTarget, setEscalationTarget] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    const res = await repositories.iamOrg.getOverview();
    if (res?.success) {
      setTeams(res.work_teams || []);
      setUsers(res.iam_users || []);
      setRoleProfiles((res.role_templates || []).filter((t) => !t.is_no_access));
    }
  };

  useEffect(() => {
    loadData();
  }, [repositories]);

  const toggleNodeId = (id: string) => {
    setSelectedNodeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleProfileId = (id: string) => {
    setSelectedProfileIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const resetForm = () => {
    setEditingId('');
    setNombre('');
    setEspecialidad('');
    setCoverAllPlant(true);
    setSelectedNodeIds([]);
    setSelectedProfileIds(['TPL-SUPERVISOR']);
    setLiderEmp('');
    setLiderNombre('');
    setSlaHoras('8');
    setEscalationTarget('');
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    setSaving(true);
    try {
      const matchedLeader = users.find((u) => u.employee_number === liderEmp);
      const profileNames = roleProfiles
        .filter((p) => selectedProfileIds.includes(p.template_id))
        .map((p) => p.nombre);
      const derivedLeaderLabel =
        liderNombre.trim() ||
        matchedLeader?.nombre ||
        (profileNames.length > 0 ? `Puesto: ${profileNames.join(', ')}` : 'Responsable de Turno');

      const res = await repositories.iamOrg.saveWorkTeam({
        team_id: editingId || undefined,
        nombre: nombre.trim(),
        especialidad_libre: especialidad.trim() || 'Atención en Planta',
        lider_employee_number: liderEmp || null,
        lider_nombre: derivedLeaderLabel,
        lider_email: matchedLeader?.email || null,
        assigned_plant_ids: plantId ? [plantId] : [],
        assigned_shift_ids: shiftId ? [shiftId] : [],
        cover_all_plant: coverAllPlant,
        assigned_node_ids: coverAllPlant ? [] : selectedNodeIds,
        responsible_role_template_ids: selectedProfileIds,
        sla_horas_objetivo: Number(slaHoras || 8),
        routing_rules: [
          {
            rule_id: `RT-${Date.now()}`,
            trigger_source: triggerSource,
            severity_min: severityMin,
            org_node_id: coverAllPlant ? null : selectedNodeIds[0] || null,
            primary_team_id: editingId || `TEAM-${nombre.slice(0, 10).toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
            escalate_after_hours: Number(slaHoras || 8),
            escalation_target_team_id: escalationTarget || null,
            notify_leader_immediately: true,
          },
        ],
      });
      if (res?.success) {
        toast.success(`Equipo de trabajo '${res.team?.nombre}' guardado`);
        resetForm();
        await loadData();
        await onTeamsChanged?.();
      } else {
        toast.error(res?.error || 'No se pudo guardar el equipo');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (teamId: string) => {
    if (!window.confirm('¿Eliminar este equipo de trabajo?')) return;
    const res = await repositories.iamOrg.deleteWorkTeam(teamId);
    if (res?.success) {
      toast.success('Equipo eliminado');
      await loadData();
      await onTeamsChanged?.();
    }
  };

  const plantNodes = resolveUniqueScopedOrgNodes(orgNodes, plantId);
  const scopedShifts = resolveUniquePlantShifts(shifts, plantId);
  const triggerLabelMap = new Map(FAILURE_TRIGGER_OPTIONS.map((o) => [o.value, o.label]));
  const profileNameMap = new Map(roleProfiles.map((p) => [p.template_id, p.nombre]));
  const nodeNameMap = new Map(orgNodes.map((n) => [n.node_id, n.nombre]));

  return (
    <Card className="p-5 space-y-4">
      <div className="border-b border-slate-200 pb-3">
        <h3 className="text-sm font-bold text-slate-900">
          Equipos Operativos y Matriz de Atención ({teams.length})
        </h3>
        <p className="text-xs text-slate-500">
          Estructura los equipos responsables en 3 pasos: alcance físico por sede o áreas, responsables por perfil de puesto o titular, y reglas de tiempo límite y escalamiento.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <form onSubmit={handleSaveTeam} className="lg:col-span-6 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          {/* PASO 1 */}
          <div className="space-y-2 pb-3 border-b border-slate-200">
            <div className="font-bold text-slate-900">1. Identificación del Equipo y Cobertura Operativa</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Mantenimiento Líneas SMT *"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
              <input
                type="text"
                value={especialidad}
                onChange={(e) => setEspecialidad(e.target.value)}
                placeholder="Especialidad (ej. Tierras e Ionizadores)"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <EnterpriseSelect
                value={plantId}
                onChange={setPlantId}
                options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta }))}
              />
              <EnterpriseSelect
                value={shiftId}
                onChange={setShiftId}
                options={[
                  { value: '', label: 'Todos los turnos' },
                  ...scopedShifts.map((s) => ({ value: s.id_turno, label: `${s.codigo_turno} · ${s.nombre_turno}` })),
                ]}
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCoverAllPlant(true)}
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                  coverAllPlant ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Cubre toda la planta
              </button>
              <button
                type="button"
                onClick={() => setCoverAllPlant(false)}
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                  !coverAllPlant ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Elegir áreas / líneas específicas ({selectedNodeIds.length})
              </button>
            </div>
            {!coverAllPlant && (
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">
                {plantNodes.length === 0 ? (
                  <span className="text-[11px] text-slate-500">Primero agrega ubicaciones en Estructura de la Empresa.</span>
                ) : (
                  plantNodes.map((n) => {
                    const active = selectedNodeIds.includes(n.node_id);
                    return (
                      <button
                        key={n.node_id}
                        type="button"
                        onClick={() => toggleNodeId(n.node_id)}
                        className={`px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                          active ? 'bg-sky-700 text-white border-sky-700' : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {n.nombre}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* PASO 2 */}
          <div className="space-y-2 pb-3 border-b border-slate-200">
            <div className="font-bold text-slate-900">2. Responsables Asignados (Por Perfil de Puesto y/o Titular)</div>
            <p className="text-[11px] text-slate-500">
              Si asignas Perfiles/Puestos, aunque el personal rote de turno el sistema avisa automáticamente a quien esté cubriendo ese puesto.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {roleProfiles.map((prof) => {
                const picked = selectedProfileIds.includes(prof.template_id);
                return (
                  <button
                    key={prof.template_id}
                    type="button"
                    onClick={() => toggleProfileId(prof.template_id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      picked ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {picked ? '✓ ' : '+ '}
                    {prof.nombre}
                  </button>
                );
              })}
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Responsable directo específico (Opcional)</label>
              <EnterpriseSelect
                value={liderEmp}
                onChange={(v) => {
                  setLiderEmp(v);
                  const found = users.find((u) => u.employee_number === v);
                  setLiderNombre(found?.nombre || '');
                }}
                searchable
                options={[
                  { value: '', label: 'Automático según Puesto/Perfil asignado arriba' },
                  ...users
                    .filter((u) => u.status === 'ACTIVE')
                    .map((u) => ({ value: u.employee_number, label: `${u.nombre} (${u.employee_number})` })),
                ]}
              />
            </div>
          </div>

          {/* PASO 3 */}
          <div className="space-y-2">
            <div className="font-bold text-slate-900">3. Reglas de Atención, Tiempo Objetivo y Escalamiento</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <EnterpriseSelect
                value={triggerSource}
                onChange={(v) => setTriggerSource(v as TeamRoutingTriggerSource)}
                options={FAILURE_TRIGGER_OPTIONS}
              />
              <EnterpriseSelect
                value={severityMin}
                onChange={(v) => setSeverityMin(v as TeamRoutingSeverity)}
                options={URGENCY_OPTIONS}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Tiempo límite de atención (horas)</label>
                <input
                  type="number"
                  min={1}
                  value={slaHoras}
                  onChange={(e) => setSlaHoras(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Si no se resuelve a tiempo, avisar a:</label>
                <EnterpriseSelect
                  value={escalationTarget}
                  onChange={setEscalationTarget}
                  options={[
                    { value: '', label: 'Gerencia de Calidad / Planta' },
                    ...teams.map((t) => ({ value: t.team_id, label: `Escalar a: ${t.nombre}` })),
                  ]}
                />
              </div>
            </div>

            {/* Vista previa en frase natural (estilo MaintainX) */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-[11px] text-indigo-950 leading-relaxed">
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 mb-1">
                Regla activa en lenguaje claro
              </div>
              {buildPlainSpanishRoutingSentence({
                triggerLabel: triggerLabelMap.get(triggerSource) || triggerSource,
                urgencyLabel: URGENCY_OPTIONS.find((u) => u.value === severityMin)?.label || severityMin,
                scopeLabel: coverAllPlant
                  ? 'toda la planta'
                  : selectedNodeIds.length > 0
                    ? selectedNodeIds.map((id) => nodeNameMap.get(id) || id).join(', ')
                    : 'las áreas seleccionadas',
                teamLabel: nombre.trim() || 'este equipo',
                hoursLimit: Number(slaHoras || 8),
                escalateToLabel: escalationTarget
                  ? teams.find((t) => t.team_id === escalationTarget)?.nombre || 'Gerencia de Calidad / Planta'
                  : 'Gerencia de Calidad / Planta',
              })}
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingId ? 'Actualizar Equipo' : 'Guardar Equipo de Trabajo'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>

        <div className="lg:col-span-6 space-y-2.5">
          {teams.map((t) => {
            const areaSummary =
              t.cover_all_plant !== false || !t.assigned_node_ids?.length
                ? 'Toda la planta'
                : t.assigned_node_ids.map((id) => nodeNameMap.get(id) || id).join(', ');
            const roleBadges = (t.responsible_role_template_ids || [])
              .map((id) => profileNameMap.get(id) || id)
              .filter(Boolean);
            return (
              <div key={t.team_id} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 text-xs">{t.nombre}</div>
                    <div className="text-[11px] text-slate-500">
                      Cobertura: <strong className="text-slate-700">{areaSummary}</strong> · Tiempo límite:{' '}
                      <strong className="text-slate-700">{t.sla_horas_objetivo} horas</strong>
                    </div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(t.team_id);
                        setNombre(t.nombre);
                        setEspecialidad(t.especialidad_libre);
                        setCoverAllPlant(t.cover_all_plant !== false && !(t.assigned_node_ids?.length > 0));
                        setSelectedNodeIds(t.assigned_node_ids || []);
                        setSelectedProfileIds(t.responsible_role_template_ids || []);
                        setLiderEmp(t.lider_employee_number || '');
                        setLiderNombre(t.lider_nombre);
                        setSlaHoras(String(t.sla_horas_objetivo));
                      }}
                      className="px-2.5 py-1 rounded border border-slate-300 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(t.team_id)}
                      className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 text-[11px] font-semibold hover:bg-rose-50 cursor-pointer"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
                <div className="text-[11px] text-slate-600">
                  Responsable: <strong>{t.lider_nombre}</strong>
                  {roleBadges.length > 0 && (
                    <span className="ml-2 text-indigo-700 font-semibold">· Puestos: {roleBadges.join(', ')}</span>
                  )}
                </div>
                {t.routing_rules.length > 0 && (
                  <div className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                    {t.routing_rules
                      .map(
                        (r) =>
                          `${triggerLabelMap.get(r.trigger_source) || r.trigger_source} → atender en ${r.escalate_after_hours}h`
                      )
                      .join(' · ')}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
};
