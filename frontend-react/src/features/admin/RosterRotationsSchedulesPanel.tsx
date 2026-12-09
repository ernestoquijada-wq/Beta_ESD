import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  GroupAuditRecurrenceRule,
  GroupAuditScheduleDto,
  OrgHierarchyNodeDto,
  PlantShiftDto,
  QualityProtocolPayload,
  RbacRoleTemplateDto,
  ResolvedEmployeeAuditTaskDto,
  RosterRotationDto,
  TenantIamUserDto,
  TenantWorkTeamDto,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  resolveUniquePlantShifts,
  resolveUniqueScopedOrgNodes,
  resolveUniqueWorkTeams,
} from '../../shared/utils/catalogDedupHelpers';
import {
  buildBulkRotationsTemplateCsv,
  parseBulkRotationsCsv,
} from '../../../../src/domain/services/EnterpriseIamOrgService';

export const RosterRotationsSchedulesPanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  orgNodes: OrgHierarchyNodeDto[];
  shifts: PlantShiftDto[];
  protocols: QualityProtocolPayload[];
  rotationsOnly?: boolean;
  onOpenQualityCalendar?: () => void;
}> = ({ plants, orgNodes, shifts, protocols, rotationsOnly = false, onOpenQualityCalendar }) => {
  const { repositories } = useEnterpriseContext();
  const [users, setUsers] = useState<TenantIamUserDto[]>([]);
  const [teams, setTeams] = useState<TenantWorkTeamDto[]>([]);
  const [templates, setTemplates] = useState<RbacRoleTemplateDto[]>([]);
  const [rotations, setRotations] = useState<RosterRotationDto[]>([]);
  const [schedules, setSchedules] = useState<GroupAuditScheduleDto[]>([]);

  // Form Rotación Temporal
  const defaultPlant = plants[0]?.id_planta || 'PLT-AZT-01';
  const [selectedEmps, setSelectedEmps] = useState<string[]>([]);
  const [targetPlant, setTargetPlant] = useState(defaultPlant);
  const [targetTeam, setTargetTeam] = useState('');
  const [targetShift, setTargetShift] = useState(shifts[0]?.id_turno || '');
  const [targetTpl, setTargetTpl] = useState('TPL-FLOOR-AUDITOR');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10));
  const [reason, setReason] = useState('Apoyo temporal línea SMT');
  const [bulkRotCsv, setBulkRotCsv] = useState(() => buildBulkRotationsTemplateCsv(defaultPlant));

  // Form Programador de Auditorías por Grupo (Ease-style)
  const [schName, setSchName] = useState('');
  const [schChecklist, setSchChecklist] = useState(protocols[0]?.id_formulario || '');
  const [schNode, setSchNode] = useState('');
  const [schTeam, setSchTeam] = useState('');
  const [schShift, setSchShift] = useState(shifts[0]?.id_turno || '');
  const [schRule, setSchRule] = useState<GroupAuditRecurrenceRule>('PER_SHIFT');

  // Vista previa herencia por empleado
  const [previewEmp, setPreviewEmp] = useState('');
  const [inheritedTasks, setInheritedTasks] = useState<ResolvedEmployeeAuditTaskDto[]>([]);

  const plantScopedShifts = useMemo(
    () => resolveUniquePlantShifts(shifts, targetPlant),
    [shifts, targetPlant]
  );
  const plantScopedTeams = useMemo(
    () => resolveUniqueWorkTeams(teams, targetPlant),
    [teams, targetPlant]
  );
  const plantScopedNodes = useMemo(
    () => resolveUniqueScopedOrgNodes(orgNodes, targetPlant),
    [orgNodes, targetPlant]
  );

  useEffect(() => {
    if (plantScopedShifts.length > 0 && !plantScopedShifts.some((s) => s.id_turno === targetShift)) {
      setTargetShift(plantScopedShifts[0].id_turno);
    }
    if (plantScopedShifts.length > 0 && !plantScopedShifts.some((s) => s.id_turno === schShift)) {
      setSchShift(plantScopedShifts[0].id_turno);
    }
  }, [plantScopedShifts, targetShift, schShift]);

  const loadAll = async () => {
    const res = await repositories.iamOrg.getOverview();
    if (res?.success) {
      setUsers(res.iam_users || []);
      setTeams(res.work_teams || []);
      setTemplates(res.role_templates || []);
      setRotations(res.roster_rotations || []);
      setSchedules(res.group_audit_schedules || []);
      if (!targetTeam && res.work_teams?.[0]) setTargetTeam(res.work_teams[0].team_id);
      if (!schTeam && res.work_teams?.[0]) setSchTeam(res.work_teams[0].team_id);
      if (!previewEmp && res.iam_users?.[0]) setPreviewEmp(res.iam_users[0].employee_number);
    }
  };

  useEffect(() => {
    loadAll();
  }, [repositories]);

  useEffect(() => {
    if (!previewEmp) return;
    repositories.iamOrg
      .getResolvedAuditsForEmployee(previewEmp)
      .then((res) => {
        if (res?.success) setInheritedTasks(res.audits || []);
      })
      .catch(() => {});
  }, [previewEmp, rotations, schedules]);

  const toggleEmp = (emp: string) => {
    setSelectedEmps((prev) => (prev.includes(emp) ? prev.filter((x) => x !== emp) : [...prev, emp]));
  };

  const handleCreateRotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedEmps.length === 0) {
      toast.warning('Selecciona al menos un colaborador para rotar.');
      return;
    }
    const res = await repositories.iamOrg.createRosterRotation({
      employee_numbers: selectedEmps,
      target_plant_id: targetPlant,
      target_work_team_id: targetTeam,
      target_shift_id: targetShift,
      target_role_template_id: targetTpl,
      start_date: `${startDate}T00:00:00.000Z`,
      end_date: `${endDate}T23:59:59.000Z`,
      reason,
    });
    if (res?.success) {
      toast.success(`Rotación creada (${selectedEmps.length} colaboradores) con auto-retorno el ${endDate}`);
      setSelectedEmps([]);
      await loadAll();
    } else {
      toast.error(res?.error || 'Error creando rotación');
    }
  };

  const handleBulkRotationsImport = async () => {
    const items = parseBulkRotationsCsv(bulkRotCsv);
    if (items.length === 0) {
      toast.warning('No se detectaron rotaciones válidas en el CSV.');
      return;
    }
    const res = await repositories.iamOrg.bulkImportRosterRotations(items);
    if (res?.success) {
      toast.success(`${res.created_count} rotaciones semanales cargadas y sincronizadas con Kiosco`);
      await loadAll();
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schName.trim() || !schChecklist || !schTeam || !schShift) return;
    const res = await repositories.iamOrg.saveGroupAuditSchedule({
      nombre: schName.trim(),
      checklist_id: schChecklist,
      plant_id: targetPlant,
      org_node_id: schNode || null,
      work_team_id: schTeam,
      shift_id: schShift,
      recurrence_rule: schRule,
    });
    if (res?.success) {
      toast.success('Programación de auditoría por grupo guardada');
      setSchName('');
      await loadAll();
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Rotación Temporal entre Turnos, Proyectos y Sedes (Con Restitución Automática)
            </h3>
            <p className="text-xs text-slate-500">
              Programa asignaciones temporales con fecha de inicio y término. Al concluir la vigencia, el sistema restituye automáticamente el turno, equipo y alcance base del colaborador.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await repositories.iamOrg.reconcileRosterRotationsNow();
              toast.info(`Reconciliación ejecutada: ${res.activated_ids?.length || 0} activadas, ${res.restored_ids?.length || 0} restauradas`);
              await loadAll();
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-bold cursor-pointer"
          >
            Reconciliar Vigencias Ahora
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={handleCreateRotation} className="lg:col-span-6 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="font-bold text-slate-800">Rotación Masiva en 1 Clic</div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Colaboradores a Rotar ({selectedEmps.length})</label>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1.5 rounded-lg border border-slate-200 bg-white">
                {users
                  .filter((u) => u.status === 'ACTIVE')
                  .map((u) => {
                    const picked = selectedEmps.includes(u.employee_number);
                    return (
                      <button
                        key={u.employee_number}
                        type="button"
                        onClick={() => toggleEmp(u.employee_number)}
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                          picked ? 'bg-sky-700 text-white border-sky-700' : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {u.employee_number} · {u.nombre.split(' ')[0]}
                      </button>
                    );
                  })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <EnterpriseSelect value={targetPlant} onChange={setTargetPlant} options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta }))} />
              <EnterpriseSelect value={targetTeam} onChange={setTargetTeam} options={plantScopedTeams.map((t) => ({ value: t.team_id, label: t.nombre }))} />
              <EnterpriseSelect value={targetShift} onChange={setTargetShift} options={plantScopedShifts.map((s) => ({ value: s.id_turno, label: `${s.codigo_turno} · ${s.nombre_turno}` }))} />
              <EnterpriseSelect value={targetTpl} onChange={setTargetTpl} options={templates.filter((t) => !t.is_no_access).map((t) => ({ value: t.template_id, label: t.nombre }))} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Inicio</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-0.5">Fin (Auto-Retorno)</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5" />
              </div>
            </div>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Motivo / Proyecto temporal"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <button type="submit" className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer">
              Programar Rotación Temporal
            </button>
          </form>

          <div className="lg:col-span-6 space-y-3">
            <div className="rounded-xl border border-slate-200 p-3 space-y-2">
              <div className="font-bold text-slate-800">Carga Semanal de Rotaciones (CSV / Excel)</div>
              <textarea
                rows={3}
                value={bulkRotCsv}
                onChange={(e) => setBulkRotCsv(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-2 font-mono text-[10px]"
              />
              <button
                type="button"
                onClick={handleBulkRotationsImport}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
              >
                Importar Rotaciones Semanales
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {rotations.map((r) => (
                <div key={r.rotation_id} className="rounded-xl border border-slate-200 bg-white p-2.5 flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{r.label}</div>
                    <div className="text-[11px] text-slate-600">
                      {r.employee_numbers.join(', ')} → <strong>{r.target_plant_id}</strong> · {r.target_work_team_id} · {r.target_shift_id}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {r.start_date.slice(0, 10)} → {r.end_date.slice(0, 10)} · Estado: <strong>{r.status}</strong>
                    </div>
                  </div>
                  {(r.status === 'ACTIVE' || r.status === 'SCHEDULED') && (
                    <button
                      type="button"
                      onClick={async () => {
                        await repositories.iamOrg.cancelRosterRotation(r.rotation_id);
                        toast.info('Rotación finalizada y asignación base restaurada');
                        await loadAll();
                      }}
                      className="px-2 py-1 rounded border border-rose-200 text-rose-700 text-[10px] font-bold cursor-pointer"
                    >
                      Restaurar Base
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {rotationsOnly ? (
        <Card className="p-5 flex flex-wrap items-center justify-between gap-4 border-sky-200 bg-sky-50/40">
          <div className="space-y-1 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-700 bg-white border border-sky-200 px-2 py-0.5 rounded-full">
              Programación Centralizada en Calidad
            </div>
            <h3 className="text-sm font-bold text-slate-900">
              ¿Buscas programar Auditorías o Verificaciones en Calendario?
            </h3>
            <p className="text-xs text-slate-600">
              La programación por fechas, zonas, frecuencias y rotación aleatoria sin repetición vive ahora en{' '}
              <strong>Calidad y Documentación → Protocolos y Criterios → 3. Calendario y Programación</strong>. Las
              rotaciones temporales de personal que configures arriba se heredan automáticamente en ese calendario.
            </p>
          </div>
          {onOpenQualityCalendar && (
            <button
              type="button"
              onClick={onOpenQualityCalendar}
              className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] hover:opacity-95 text-white text-xs font-bold cursor-pointer shrink-0"
            >
              Ir a 3. Calendario y Programación →
            </button>
          )}
        </Card>
      ) : (
      <Card className="p-5 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Programación de Inspecciones por Equipo Operativo y Turno
          </h3>
          <p className="text-xs text-slate-500">
            Vincula un Protocolo de Inspección a una Ubicación, Equipo y Turno. Las altas, bajas y rotaciones heredan o transfieren automáticamente las inspecciones asignadas.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={handleSaveSchedule} className="lg:col-span-5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <input
              type="text"
              required
              value={schName}
              onChange={(e) => setSchName(e.target.value)}
              placeholder="Nombre de la ronda (ej. Ronda SMT Turno 1)"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <EnterpriseSelect
              value={schChecklist}
              onChange={setSchChecklist}
              options={protocols.map((p) => ({ value: p.id_formulario || '', label: p.nombre_formulario }))}
            />
            <EnterpriseSelect
              value={schNode}
              onChange={setSchNode}
              searchable
              options={[{ value: '', label: 'Toda la planta' }, ...plantScopedNodes.map((n) => ({ value: n.node_id, label: `N${n.level_depth} · ${n.nombre}`, meta: n.path_materialized }))]}
            />
            <div className="grid grid-cols-2 gap-2">
              <EnterpriseSelect value={schTeam} onChange={setSchTeam} options={plantScopedTeams.map((t) => ({ value: t.team_id, label: t.nombre }))} />
              <EnterpriseSelect value={schShift} onChange={setSchShift} options={plantScopedShifts.map((s) => ({ value: s.id_turno, label: `${s.codigo_turno} · ${s.nombre_turno}` }))} />
            </div>
            <EnterpriseSelect
              value={schRule}
              onChange={(v) => setSchRule(v as GroupAuditRecurrenceRule)}
              options={[
                { value: 'PER_SHIFT', label: 'Cada Turno (Per Shift)' },
                { value: 'DAILY', label: 'Diaria' },
                { value: 'WEEKLY', label: 'Semanal' },
                { value: 'BIWEEKLY', label: 'Quincenal' },
                { value: 'MONTHLY', label: 'Mensual' },
              ]}
            />
            <button type="submit" className="w-full py-2 rounded-lg bg-slate-900 text-white font-bold cursor-pointer">
              + Vincular Auditoría al Grupo
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="space-y-1.5">
              {schedules.map((s) => (
                <div key={s.schedule_id} className="rounded-xl border border-slate-200 bg-white p-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{s.nombre}</div>
                    <div className="text-[11px] text-slate-600">
                      Checklist: <strong>{s.checklist_nombre || s.checklist_id}</strong> · Grupo: {s.work_team_id} · Turno: {s.shift_id} · {s.recurrence_rule}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await repositories.iamOrg.deleteGroupAuditSchedule(s.schedule_id);
                      await loadAll();
                    }}
                    className="px-2 py-1 rounded border border-rose-200 text-rose-700 text-[10px] font-bold cursor-pointer"
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sky-950">Rondas asignadas actualmente a esta persona</span>
                <div className="w-56">
                  <EnterpriseSelect
                    size="xs"
                    value={previewEmp}
                    onChange={setPreviewEmp}
                    options={users.filter((u) => u.status === 'ACTIVE').map((u) => ({ value: u.employee_number, label: `${u.employee_number} · ${u.nombre}` }))}
                  />
                </div>
              </div>
              {inheritedTasks.length === 0 ? (
                <div className="text-[11px] text-slate-500">Sin rondas heredadas para el grupo/turno actual de este colaborador.</div>
              ) : (
                <div className="space-y-1">
                  {inheritedTasks.map((t) => (
                    <div key={t.schedule_id} className="rounded-lg bg-white border border-sky-200 px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                      <span>
                        <strong>{t.schedule_name}</strong> ({t.checklist_id})
                      </span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">
                        {t.inherited_via === 'ACTIVE_ROTATION' ? 'HEREDADA POR ROTACIÓN' : 'GRUPO BASE'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>
      )}
    </div>
  );
};
