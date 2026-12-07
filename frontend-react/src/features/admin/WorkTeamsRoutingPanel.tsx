import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  OrgHierarchyNodeDto,
  PlantShiftDto,
  TeamRoutingSeverity,
  TeamRoutingTriggerSource,
  TenantIamUserDto,
  TenantWorkTeamDto,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';

const TRIGGER_OPTIONS: Array<{ value: TeamRoutingTriggerSource; label: string }> = [
  { value: 'AUDIT_FAIL', label: 'Falla en Auditoría Kiosco' },
  { value: 'TRIAJE_QR', label: 'Hallazgo QR Público (/report)' },
  { value: 'CAPA_OVERDUE', label: 'CAPA Vencido / SLA Incumplido' },
  { value: 'SOP_GAP', label: 'Brecha de SOP / Conocimiento' },
  { value: 'RTLS_ALERT', label: 'Alerta RTLS / Salida de Zona' },
];

const SEVERITY_OPTIONS: Array<{ value: TeamRoutingSeverity; label: string }> = [
  { value: 'BAJA', label: 'Baja o superior' },
  { value: 'MEDIA', label: 'Media o superior' },
  { value: 'ALTA', label: 'Alta o Crítica' },
  { value: 'CRITICA', label: 'Solo Crítica' },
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
  const [editingId, setEditingId] = useState('');
  const [teamCode, setTeamCode] = useState('');
  const [nombre, setNombre] = useState('');
  const [especialidad, setEspecialidad] = useState('');
  const [liderEmp, setLiderEmp] = useState('');
  const [liderNombre, setLiderNombre] = useState('');
  const [plantId, setPlantId] = useState(plants[0]?.id_planta || '');
  const [shiftId, setShiftId] = useState(shifts[0]?.id_turno || '');
  const [slaHoras, setSlaHoras] = useState('8');
  const [triggerSource, setTriggerSource] = useState<TeamRoutingTriggerSource>('AUDIT_FAIL');
  const [severityMin, setSeverityMin] = useState<TeamRoutingSeverity>('MEDIA');
  const [escalateHours, setEscalateHours] = useState('8');
  const [escalationTarget, setEscalationTarget] = useState('');
  const [nodeId, setNodeId] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    const res = await repositories.iamOrg.getOverview();
    if (res?.success) {
      setTeams(res.work_teams || []);
      setUsers(res.iam_users || []);
    }
  };

  useEffect(() => {
    loadData();
  }, [repositories]);

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    setSaving(true);
    try {
      const matchedLeader = users.find((u) => u.employee_number === liderEmp);
      const res = await repositories.iamOrg.saveWorkTeam({
        team_id: editingId || undefined,
        team_code: teamCode.trim() || undefined,
        nombre: nombre.trim(),
        especialidad_libre: especialidad.trim() || 'Operación EPA',
        lider_employee_number: liderEmp || null,
        lider_nombre: liderNombre.trim() || matchedLeader?.nombre || 'Líder de Equipo',
        lider_email: matchedLeader?.email || null,
        assigned_plant_ids: plantId ? [plantId] : [],
        assigned_shift_ids: shiftId ? [shiftId] : [],
        assigned_node_ids: nodeId ? [nodeId] : [],
        sla_horas_objetivo: Number(slaHoras || 8),
        routing_rules: [
          {
            rule_id: `RT-${Date.now()}`,
            trigger_source: triggerSource,
            severity_min: severityMin,
            org_node_id: nodeId || null,
            primary_team_id: editingId || `TEAM-${(teamCode || nombre.slice(0, 8)).toUpperCase()}`,
            escalate_after_hours: Number(escalateHours || 8),
            escalation_target_team_id: escalationTarget || null,
            notify_leader_immediately: true,
          },
        ],
      });
      if (res?.success) {
        toast.success(`Grupo operativo '${res.team?.nombre}' guardado con matriz de escalamiento`);
        setEditingId('');
        setTeamCode('');
        setNombre('');
        setEspecialidad('');
        await loadData();
        await onTeamsChanged?.();
      } else {
        toast.error(res?.error || 'No se pudo guardar el grupo operativo');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (teamId: string) => {
    if (!window.confirm('¿Eliminar este grupo operativo?')) return;
    const res = await repositories.iamOrg.deleteWorkTeam(teamId);
    if (res?.success) {
      toast.success('Grupo operativo eliminado');
      await loadData();
      await onTeamsChanged?.();
    }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="border-b border-slate-200 pb-3">
        <h3 className="text-sm font-bold text-slate-900">
          Equipos / Grupos Operativos Libres y Matriz de Enrutamiento CAPA ({teams.length})
        </h3>
        <p className="text-xs text-slate-500">
          Crea tantos equipos como requiera tu planta (2 o 5+), vincula líder por Número de Empleado, turnos y reglas de escalamiento automático para hallazgos y handover de bajas.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <form onSubmit={handleSaveTeam} className="lg:col-span-5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="font-bold text-slate-800">{editingId ? `Editando ${editingId}` : 'Nuevo Grupo Operativo'}</div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Código</label>
              <input
                type="text"
                value={teamCode}
                onChange={(e) => setTeamCode(e.target.value.toUpperCase())}
                placeholder="SMT_A"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase"
              />
            </div>
            <div className="col-span-2">
              <label className="block font-semibold text-slate-600 mb-1">Nombre del Grupo *</label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Célula SMT Turno Nocturno"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Especialidad Libre</label>
              <input
                type="text"
                value={especialidad}
                onChange={(e) => setEspecialidad(e.target.value)}
                placeholder="Ej. Ionizadores / Metrología"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">SLA Objetivo (horas)</label>
              <input
                type="number"
                min={1}
                value={slaHoras}
                onChange={(e) => setSlaHoras(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Líder (ID Empleado)</label>
              <EnterpriseSelect
                value={liderEmp}
                onChange={(v) => {
                  setLiderEmp(v);
                  const found = users.find((u) => u.employee_number === v);
                  if (found) setLiderNombre(found.nombre);
                }}
                searchable
                options={[
                  { value: '', label: 'Sin asignar' },
                  ...users
                    .filter((u) => u.status === 'ACTIVE')
                    .map((u) => ({ value: u.employee_number, label: `${u.employee_number} · ${u.nombre}` })),
                ]}
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Planta / Turno</label>
              <EnterpriseSelect
                value={plantId}
                onChange={setPlantId}
                options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Turno Vinculado</label>
              <EnterpriseSelect
                value={shiftId}
                onChange={setShiftId}
                options={[
                  { value: '', label: 'Todos los turnos' },
                  ...shifts.map((s) => ({ value: s.id_turno, label: `${s.codigo_turno} · ${s.nombre_turno}` })),
                ]}
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Nodo / Cuadrante</label>
              <EnterpriseSelect
                value={nodeId}
                onChange={setNodeId}
                searchable
                options={[
                  { value: '', label: 'Toda la planta' },
                  ...orgNodes.map((n) => ({ value: n.node_id, label: `N${n.level_depth} · ${n.nombre}`, meta: n.path_materialized })),
                ]}
              />
            </div>
          </div>

          <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-2.5 space-y-2">
            <div className="font-bold text-indigo-900 text-[11px]">Regla de Enrutamiento y Escalamiento CAPA</div>
            <div className="grid grid-cols-2 gap-2">
              <EnterpriseSelect value={triggerSource} onChange={(v) => setTriggerSource(v as TeamRoutingTriggerSource)} options={TRIGGER_OPTIONS} />
              <EnterpriseSelect value={severityMin} onChange={(v) => setSeverityMin(v as TeamRoutingSeverity)} options={SEVERITY_OPTIONS} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={escalateHours}
                onChange={(e) => setEscalateHours(e.target.value)}
                placeholder="Escalar tras (h)"
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
              />
              <EnterpriseSelect
                value={escalationTarget}
                onChange={setEscalationTarget}
                options={[
                  { value: '', label: 'Escalar a Gerencia Calidad' },
                  ...teams.map((t) => ({ value: t.team_id, label: `Escalar → ${t.nombre}` })),
                ]}
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingId ? 'Actualizar Grupo' : 'Crear Grupo Operativo'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId('');
                  setNombre('');
                  setTeamCode('');
                }}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>

        <div className="lg:col-span-7 space-y-2">
          {teams.map((t) => (
            <div key={t.team_id} className="rounded-xl border border-slate-200 bg-white p-3 flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">{t.team_code}</span>
                  <span className="font-bold text-slate-900">{t.nombre}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-semibold">
                    {t.especialidad_libre}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">
                  Líder: <strong>{t.lider_nombre}</strong> {t.lider_employee_number ? `(${t.lider_employee_number})` : ''} · SLA: {t.sla_horas_objetivo}h
                </div>
                {t.routing_rules.length > 0 && (
                  <div className="text-[10px] text-indigo-700 font-mono">
                    Enrutamiento: {t.routing_rules.map((r) => `${r.trigger_source} [>=${r.severity_min}] → escala ${r.escalate_after_hours}h`).join(' | ')}
                  </div>
                )}
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(t.team_id);
                    setTeamCode(t.team_code);
                    setNombre(t.nombre);
                    setEspecialidad(t.especialidad_libre);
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
          ))}
        </div>
      </div>
    </Card>
  );
};
