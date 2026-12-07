import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  AuditPlanAssignMode,
  AuditPlanCoverageMode,
  AuditPlanDeadlineMode,
  AuditPlanDurationUnit,
  AuditPlanExpiryPolicy,
  AuditPlanNotifyChannel,
  AuditPlanType,
  AuditPlanWindowStatus,
  GroupAuditRecurrenceRule,
  GroupAuditScheduleDto,
  OrgHierarchyNodeDto,
  PlantShiftDto,
  QualityProtocolPayload,
  RbacRoleTemplateDto,
  TenantIamUserDto,
  TenantWorkTeamDto,
  WorkspacePlantCatalogItem,
} from '../../../core/types/domain';
import {
  advanceRandomRotationRound,
  computePlanComplianceMetrics,
  DEADLINE_MODE_OPTIONS_ES,
  evaluateScheduleWindowState,
  EXPIRY_POLICY_OPTIONS_ES,
  RECURRENCE_LABEL_ES,
  resolveZoneStationPool,
  WARNING_BEFORE_OPTIONS_ES,
  WEEKDAY_LABELS_ES,
  type PlanStationRef,
} from '../../../../../src/domain/services/AuditPlanScheduleEngine';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';

export interface QualityCalendarSplitViewProps {
  protocols: QualityProtocolPayload[];
  plants?: WorkspacePlantCatalogItem[];
  orgNodes?: OrgHierarchyNodeDto[];
  shifts?: PlantShiftDto[];
  stations?: PlanStationRef[];
  onGoToChecklists: () => void;
  onNavigateControlCenterAnalysis?: () => void;
}

type CalendarViewMode = 'gantt' | 'month' | 'week' | 'shift' | 'list';

const FREQUENCY_OPTIONS: ReadonlyArray<{ value: GroupAuditRecurrenceRule; label: string }> = [
  { value: 'PER_SHIFT', label: 'Cada turno' },
  { value: 'DAILY', label: 'Diaria' },
  { value: 'WEEKLY', label: 'Semanal' },
  { value: 'BIWEEKLY', label: 'Quincenal' },
  { value: 'MONTHLY', label: 'Mensual' },
  { value: 'QUARTERLY', label: 'Trimestral' },
  { value: 'SEMIANNUAL', label: 'Semestral' },
  { value: 'ANNUAL', label: 'Anual' },
  { value: 'CUSTOM', label: 'Personalizada (cada N días)' },
];

export const QualityCalendarSplitView: React.FC<QualityCalendarSplitViewProps> = ({
  protocols,
  plants = [],
  orgNodes = [],
  shifts = [],
  stations = [],
  onGoToChecklists,
  onNavigateControlCenterAnalysis,
}) => {
  const { repositories } = useEnterpriseContext();
  const [schedules, setSchedules] = useState<GroupAuditScheduleDto[]>([]);
  const [teams, setTeams] = useState<TenantWorkTeamDto[]>([]);
  const [roleTemplates, setRoleTemplates] = useState<RbacRoleTemplateDto[]>([]);
  const [iamUsers, setIamUsers] = useState<TenantIamUserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Layout horizontal completo: Cronograma/Calendario 100% arriba + Programador horizontal en 3 columnas abajo
  const [editorOpen, setEditorOpen] = useState(true);
  const editorSectionRef = useRef<HTMLDivElement | null>(null);
  const [calView, setCalView] = useState<CalendarViewMode>('gantt');
  const [planTypeFilter, setPlanTypeFilter] = useState<'ALL' | AuditPlanType>('ALL');
  const [selectedDay, setSelectedDay] = useState<number>(9);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Estado del formulario horizontal de 3 columnas
  const [planType, setPlanType] = useState<AuditPlanType>('VERIFICACION');
  const [name, setName] = useState('');
  const [checklistId, setChecklistId] = useState(protocols[0]?.id_formulario || '');
  const [plantId, setPlantId] = useState(plants[0]?.id_planta || 'PLT-AZT-01');
  const [recurrence, setRecurrence] = useState<GroupAuditRecurrenceRule>('DAILY');
  const [customDays, setCustomDays] = useState<number>(10);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 2, 3, 4, 5]);
  const [excludeHolidays, setExcludeHolidays] = useState<boolean>(true);
  const [selectedShiftIds, setSelectedShiftIds] = useState<string[]>(
    shifts[0]?.id_turno ? [shifts[0].id_turno] : []
  );
  const [assignMode, setAssignMode] = useState<AuditPlanAssignMode>('EQUIPO');
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [selectedEmps, setSelectedEmps] = useState<string[]>([]);
  const [allPlant, setAllPlant] = useState<boolean>(false);
  const [selectedZoneIds, setSelectedZoneIds] = useState<string[]>([]);
  const [coverageMode, setCoverageMode] = useState<AuditPlanCoverageMode>('RANDOM_NO_REPEAT');
  const [randomPerShift, setRandomPerShift] = useState<number>(3);
  const [roundAuditedIds, setRoundAuditedIds] = useState<string[]>([]);
  const [currentDrawIds, setCurrentDrawIds] = useState<string[]>([]);

  // Ventana de Cumplimiento y Vencimiento
  const [deadlineMode, setDeadlineMode] = useState<AuditPlanDeadlineMode>('END_OF_SHIFT');
  const [deadlineDurationValue, setDeadlineDurationValue] = useState<number>(4);
  const [deadlineDurationUnit, setDeadlineDurationUnit] = useState<AuditPlanDurationUnit>('HOURS');
  const [deadlineCutoffTime, setDeadlineCutoffTime] = useState<string>('10:00');
  const [warningBeforeMinutes, setWarningBeforeMinutes] = useState<number>(60);
  const [notifyChannels, setNotifyChannels] = useState<AuditPlanNotifyChannel[]>(['BELL', 'INTERNAL_CHAT']);
  const [expiryPolicy, setExpiryPolicy] = useState<AuditPlanExpiryPolicy>('ALLOW_LATE');

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const res = await repositories.iamOrg?.getOverview();
      if (res?.success) {
        setSchedules(res.group_audit_schedules || []);
        setTeams(res.work_teams || []);
        setRoleTemplates(res.role_templates || []);
        setIamUsers(res.iam_users || []);
        if (!selectedTeamId && res.work_teams?.[0]) {
          setSelectedTeamId(res.work_teams[0].team_id);
        }
        if (selectedRoleIds.length === 0 && res.role_templates?.[0]) {
          setSelectedRoleIds([res.role_templates[0].template_id]);
        }
        if (selectedEmps.length === 0 && res.iam_users?.[0]) {
          setSelectedEmps([res.iam_users[0].employee_number]);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWorkspace();
  }, [repositories]);

  useEffect(() => {
    if (!checklistId && protocols[0]?.id_formulario) {
      setChecklistId(protocols[0].id_formulario);
    }
  }, [protocols, checklistId]);

  const plantScopedShifts = useMemo(() => {
    const matched = shifts.filter((s) => !plantId || !s.id_planta || s.id_planta === plantId);
    const list = matched.length > 0 ? matched : shifts;
    const seen = new Set<string>();
    return list.filter((s) => {
      const key = `${s.codigo_turno}|${s.nombre_turno}`.toUpperCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [shifts, plantId]);

  useEffect(() => {
    if (selectedShiftIds.length === 0 && plantScopedShifts[0]?.id_turno) {
      setSelectedShiftIds([plantScopedShifts[0].id_turno]);
    }
  }, [plantScopedShifts, selectedShiftIds.length]);

  const selectableZones = useMemo(() => {
    const scopedNodes = orgNodes.filter(
      (n) => n.activo !== false && n.level_depth >= 2 && (!plantId || !n.id_planta_ref || n.id_planta_ref === plantId)
    );
    if (scopedNodes.length > 0) {
      return scopedNodes.map((n) => ({
        id: n.node_id,
        label: n.nombre,
        count: resolveZoneStationPool(stations, orgNodes, false, [n.node_id], plantId).length,
      }));
    }
    const uniqueAreas = Array.from(new Set(stations.map((s) => s.area || 'General'))).filter(Boolean);
    return uniqueAreas.map((areaName) => ({
      id: areaName,
      label: areaName,
      count: stations.filter((s) => (s.area || 'General') === areaName).length,
    }));
  }, [orgNodes, stations, plantId]);

  useEffect(() => {
    if (!allPlant && selectedZoneIds.length === 0 && selectableZones[0]) {
      setSelectedZoneIds([selectableZones[0].id]);
    }
  }, [allPlant, selectedZoneIds.length, selectableZones]);

  const activeZoneStationPool = useMemo(
    () => resolveZoneStationPool(stations, orgNodes, allPlant, selectedZoneIds, plantId),
    [stations, orgNodes, allPlant, selectedZoneIds, plantId]
  );

  const poolAssetIds = useMemo(
    () => activeZoneStationPool.map((s) => s.id_activo),
    [activeZoneStationPool]
  );

  const roundProgress = useMemo(() => {
    const total = Math.max(1, poolAssetIds.length);
    const audited = roundAuditedIds.filter((id) => poolAssetIds.includes(id));
    return {
      covered: audited.length,
      total: poolAssetIds.length,
      pct: poolAssetIds.length > 0 ? Math.min(100, Math.round((audited.length / total) * 100)) : 0,
    };
  }, [poolAssetIds, roundAuditedIds]);

  const filteredSchedules = useMemo(
    () =>
      schedules.filter((s) => {
        const pt: AuditPlanType = s.plan_type === 'AUDITORIA' ? 'AUDITORIA' : 'VERIFICACION';
        return planTypeFilter === 'ALL' || pt === planTypeFilter;
      }),
    [schedules, planTypeFilter]
  );

  const ganttRows = useMemo(
    () => computePlanComplianceMetrics(filteredSchedules, stations, orgNodes, 0, shifts).ganttRows,
    [filteredSchedules, stations, orgNodes, shifts]
  );

  const windowEvalByScheduleId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateScheduleWindowState>>();
    for (const s of filteredSchedules) {
      map.set(s.schedule_id, evaluateScheduleWindowState(s, shifts));
    }
    return map;
  }, [filteredSchedules, shifts]);

  const statusBadgeClasses = (status: AuditPlanWindowStatus): string => {
    if (status === 'EXPIRED') return 'bg-rose-100 text-rose-800 border-rose-200';
    if (status === 'DUE_SOON') return 'bg-amber-100 text-amber-900 border-amber-200';
    if (status === 'ACTIVE') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPlanType('VERIFICACION');
    setCoverageMode('RANDOM_NO_REPEAT');
    setRoundAuditedIds([]);
    setCurrentDrawIds([]);
    setDeadlineMode('END_OF_SHIFT');
    setDeadlineDurationValue(4);
    setDeadlineDurationUnit('HOURS');
    setDeadlineCutoffTime('10:00');
    setWarningBeforeMinutes(60);
    setNotifyChannels(['BELL', 'INTERNAL_CHAT']);
    setExpiryPolicy('ALLOW_LATE');
  };

  const loadScheduleIntoForm = (sch: GroupAuditScheduleDto) => {
    setEditingId(sch.schedule_id);
    setEditorOpen(true);
    setPlanType(sch.plan_type === 'AUDITORIA' ? 'AUDITORIA' : 'VERIFICACION');
    setName(sch.nombre);
    setChecklistId(sch.checklist_id);
    setPlantId(sch.plant_id || plants[0]?.id_planta || 'PLT-AZT-01');
    setRecurrence(sch.recurrence_rule || 'DAILY');
    setCustomDays(sch.custom_interval_days || 10);
    setDaysOfWeek(sch.days_of_week?.length ? sch.days_of_week : [1, 2, 3, 4, 5]);
    setExcludeHolidays(sch.exclude_holidays !== false);
    setSelectedShiftIds(
      sch.shift_ids?.length ? sch.shift_ids : sch.shift_id ? [sch.shift_id] : []
    );
    setAssignMode(sch.assign_mode || 'EQUIPO');
    if (sch.work_team_id) setSelectedTeamId(sch.work_team_id);
    if (sch.assigned_role_template_ids?.length) setSelectedRoleIds(sch.assigned_role_template_ids);
    if (sch.assigned_employee_numbers?.length) setSelectedEmps(sch.assigned_employee_numbers);
    setAllPlant(sch.all_plant === true);
    setSelectedZoneIds(
      sch.assigned_zone_ids?.length ? sch.assigned_zone_ids : sch.org_node_id ? [sch.org_node_id] : []
    );
    setCoverageMode(sch.coverage_mode === 'RANDOM_NO_REPEAT' ? 'RANDOM_NO_REPEAT' : 'FULL');
    setRandomPerShift(sch.random_stations_per_shift || 3);
    setRoundAuditedIds(sch.round_audited_asset_ids || []);
    setCurrentDrawIds(sch.current_draw_asset_ids || []);
    setDeadlineMode(sch.deadline_mode || 'END_OF_SHIFT');
    setDeadlineDurationValue(sch.deadline_duration_value || 4);
    setDeadlineDurationUnit(sch.deadline_duration_unit === 'BUSINESS_DAYS' ? 'BUSINESS_DAYS' : 'HOURS');
    setDeadlineCutoffTime(sch.deadline_cutoff_time || '10:00');
    setWarningBeforeMinutes(sch.warning_before_minutes || 60);
    setNotifyChannels(
      sch.notify_channels && sch.notify_channels.length > 0
        ? sch.notify_channels
        : ['BELL', 'INTERNAL_CHAT']
    );
    setExpiryPolicy(sch.expiry_policy === 'BLOCK_AND_ESCALATE' ? 'BLOCK_AND_ESCALATE' : 'ALLOW_LATE');
    window.setTimeout(() => {
      editorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const handleSimulateNextShiftDraw = () => {
    if (poolAssetIds.length === 0) {
      toast.warning('No hay estaciones registradas en las zonas seleccionadas.');
      return;
    }
    const next = advanceRandomRotationRound(poolAssetIds, roundAuditedIds, randomPerShift);
    setRoundAuditedIds(next.nextAuditedAssetIds);
    setCurrentDrawIds(next.pickedAssetIds);
    if (next.roundReset) {
      toast.success('Ronda 100% completada: se reinició el ciclo automáticamente sin repeticiones.');
    } else {
      toast.info(
        `Sorteo generado (${next.pickedAssetIds.join(', ')}) · Cobertura de ronda: ${next.coveredCount}/${next.totalCount} (${next.coveragePct}%)`
      );
    }
  };

  const buildAssigneeSummary = (): string => {
    if (assignMode === 'PERFIL') {
      const names = selectedRoleIds
        .map((id) => roleTemplates.find((r) => r.template_id === id)?.nombre || id)
        .filter(Boolean);
      return names.join(' + ') || 'Perfil de puesto';
    }
    if (assignMode === 'PERSONA') {
      const names = selectedEmps
        .map((emp) => {
          const u = iamUsers.find((x) => x.employee_number === emp);
          return u ? `${u.nombre} (${u.employee_number})` : emp;
        })
        .filter(Boolean);
      return names.join(', ') || 'Colaborador específico';
    }
    return teams.find((t) => t.team_id === selectedTeamId)?.nombre || 'Equipo Operativo';
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repositories.iamOrg?.saveGroupAuditSchedule) return;
    const effectiveShiftIds =
      selectedShiftIds.length > 0
        ? selectedShiftIds
        : plantScopedShifts[0]
          ? [plantScopedShifts[0].id_turno]
          : ['SH-T1'];
    const effectiveTeamId = selectedTeamId || teams[0]?.team_id || 'TEAM-GENERAL';

    const initialDraw =
      coverageMode === 'RANDOM_NO_REPEAT' && currentDrawIds.length === 0 && poolAssetIds.length > 0
        ? advanceRandomRotationRound(poolAssetIds, roundAuditedIds, randomPerShift)
        : null;

    const finalAudited = initialDraw ? initialDraw.nextAuditedAssetIds : roundAuditedIds;
    const finalDraw = initialDraw ? initialDraw.pickedAssetIds : currentDrawIds;

    setSaving(true);
    try {
      const protoName =
        protocols.find((p) => p.id_formulario === checklistId)?.nombre_formulario || 'Lista de Verificación';
      const res = await repositories.iamOrg.saveGroupAuditSchedule({
        schedule_id: editingId || undefined,
        nombre:
          name.trim() ||
          `${planType === 'AUDITORIA' ? 'Auditoría' : 'Verificación'} · ${protoName}`,
        plan_type: planType,
        checklist_id: checklistId,
        plant_id: plantId,
        org_node_id: allPlant ? null : selectedZoneIds[0] || null,
        all_plant: allPlant,
        assigned_zone_ids: allPlant ? [] : selectedZoneIds,
        work_team_id: effectiveTeamId,
        assign_mode: assignMode,
        assigned_role_template_ids: assignMode === 'PERFIL' ? selectedRoleIds : [],
        assigned_employee_numbers: assignMode === 'PERSONA' ? selectedEmps : [],
        assignee_summary: buildAssigneeSummary(),
        shift_id: effectiveShiftIds[0],
        shift_ids: effectiveShiftIds,
        recurrence_rule: recurrence,
        custom_interval_days: recurrence === 'CUSTOM' ? customDays : undefined,
        days_of_week: daysOfWeek.length > 0 ? daysOfWeek : [1, 2, 3, 4, 5],
        exclude_holidays: excludeHolidays,
        coverage_mode: coverageMode,
        random_stations_per_shift: randomPerShift,
        round_audited_asset_ids: coverageMode === 'FULL' ? poolAssetIds : finalAudited,
        current_draw_asset_ids: coverageMode === 'FULL' ? poolAssetIds : finalDraw,
        deadline_mode: deadlineMode,
        deadline_duration_value: deadlineDurationValue,
        deadline_duration_unit: deadlineDurationUnit,
        deadline_cutoff_time: deadlineCutoffTime,
        warning_before_minutes: warningBeforeMinutes,
        notify_channels: notifyChannels.length > 0 ? notifyChannels : ['BELL'],
        expiry_policy: expiryPolicy,
        activo: true,
      });

      if (res?.success) {
        toast.success(
          editingId
            ? 'Programación actualizada en el calendario'
            : 'Programación activada en el calendario y enviada a piso'
        );
        if (res.schedule?.schedule_id) setEditingId(res.schedule.schedule_id);
        setRoundAuditedIds(finalAudited);
        setCurrentDrawIds(finalDraw);
        await loadWorkspace();
      } else {
        toast.error(res?.error || 'No se pudo guardar la programación.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSchedule = async (scheduleId: string) => {
    if (!repositories.iamOrg?.deleteGroupAuditSchedule) return;
    const res = await repositories.iamOrg.deleteGroupAuditSchedule(scheduleId);
    if (res?.success) {
      toast.success('Programación eliminada del calendario');
      if (editingId === scheduleId) resetForm();
      await loadWorkspace();
    }
  };

  // Candado secuencial suave: requiere al menos 1 Lista de Verificación creada en el Paso 2
  if (protocols.length === 0) {
    return (
      <Card className="p-8 text-center space-y-3 border-dashed border-amber-300 bg-amber-50/40">
        <span className="inline-flex px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
          Prerrequisito del Paso 2 pendiente
        </span>
        <h3 className="text-base font-extrabold text-slate-900">
          Primero crea al menos una Lista de Verificación en el Paso 2
        </h3>
        <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
          Para agendar auditorías o verificaciones en el calendario, agrupa primero los criterios del Paso 1 en una Lista de Verificación (Checklist).
        </p>
        <div>
          <button
            type="button"
            onClick={onGoToChecklists}
            className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer"
          >
            Ir al Paso 2: Crear Lista de Verificación →
          </button>
        </div>
      </Card>
    );
  }

  const daysInMonth = Array.from({ length: 28 }, (_, i) => i + 1);
  const shiftMap = new Map(shifts.map((s) => [s.id_turno, `${s.codigo_turno} · ${s.nombre_turno}`]));
  const scheduleRunsOnDay = (sch: GroupAuditScheduleDto, dayNum: number) => {
    const weekday = dayNum % 7;
    return (sch.days_of_week || [1, 2, 3, 4, 5]).includes(weekday);
  };
  const selectedDayPlans = filteredSchedules.filter((s) => scheduleRunsOnDay(s, selectedDay));

  return (
    <div className="space-y-4 w-full">
      {/* Nota operativa limpia (cero dashboards duplicados aquí) */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-600">
          Gestión operativa de agendas, frecuencias, tiempos límite y rondas sin repetición. Los indicadores de cumplimiento del plan se consultan en{' '}
          <strong className="text-slate-900">Centro de Control → Reportes y Análisis</strong>.
        </span>
        {onNavigateControlCenterAnalysis && (
          <button
            type="button"
            onClick={onNavigateControlCenterAnalysis}
            className="font-bold text-[var(--token-brand-primary)] hover:underline cursor-pointer shrink-0"
          >
            Ver indicadores de cumplimiento en Centro de Control →
          </button>
        )}
      </div>

      {/* SECCIÓN 1 (100% HORIZONTAL): CRONOGRAMA / CALENDARIO VISUAL COMPLETO */}
      <div className="space-y-3 w-full">
        <Card className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!editorOpen) {
                  setEditorOpen(true);
                  window.setTimeout(() => {
                    editorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }, 60);
                } else {
                  setEditorOpen(false);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
                editorOpen
                  ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  : 'bg-[#0F4C81] text-white hover:bg-[#0c3c66]'
              }`}
            >
              <BrandIcon name={editorOpen ? 'chevronDown' : 'plus'} size={12} />
              <span>{editorOpen ? 'Ocultar Programador' : 'Programar Plan'}</span>
            </button>
            <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5 border border-slate-200 gap-0.5 font-bold">
              {(
                [
                  ['gantt', 'Cronograma (Gantt)'],
                  ['month', 'Mensual'],
                  ['week', 'Semanal'],
                  ['shift', 'Por Turno'],
                  ['list', `Lista (${filteredSchedules.length})`],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCalView(id)}
                  className={`px-2.5 py-1.5 rounded-md cursor-pointer transition ${
                    calView === id ? 'bg-[#0F4C81] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 gap-0.5 font-bold">
            {(
              [
                ['ALL', 'Todos'],
                ['AUDITORIA', 'Auditorías'],
                ['VERIFICACION', 'Verificaciones'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPlanTypeFilter(id)}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  planTypeFilter === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </Card>

        {loading ? (
          <Card className="p-8 text-center text-xs text-slate-500">Cargando calendario operativo...</Card>
        ) : calView === 'gantt' ? (
          <Card className="overflow-hidden text-xs">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-extrabold text-slate-900">
                  Cronograma Operativo del Plan (Gantt)
                </div>
                <div className="text-[11px] text-slate-500">
                  Haz clic en cualquier plan para editar sus reglas, zonas y tiempos límite en el programador horizontal inferior.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold text-slate-600">
                <span className="px-2 py-0.5 rounded-full border bg-slate-100 text-slate-700 border-slate-200">Programada</span>
                <span className="px-2 py-0.5 rounded-full border bg-emerald-100 text-emerald-800 border-emerald-200">Activa</span>
                <span className="px-2 py-0.5 rounded-full border bg-amber-100 text-amber-900 border-amber-200">Por Vencer</span>
                <span className="px-2 py-0.5 rounded-full border bg-rose-100 text-rose-800 border-rose-200">Vencida</span>
              </div>
            </div>
            {ganttRows.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                No hay planes configurados aún. Crea uno en el programador horizontal inferior.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-slate-500">
                      <th className="px-4 py-2.5 font-bold min-w-[300px]">Plan / Zonas</th>
                      <th className="px-3 py-2.5 font-bold min-w-[165px]">Estado / Tiempo</th>
                      <th className="px-2.5 py-2.5 text-center font-bold min-w-[100px]">Sem 1</th>
                      <th className="px-2.5 py-2.5 text-center font-bold min-w-[100px]">Sem 2</th>
                      <th className="px-2.5 py-2.5 text-center font-bold min-w-[100px]">Sem 3</th>
                      <th className="px-2.5 py-2.5 text-center font-bold min-w-[100px]">Sem 4</th>
                      <th className="px-4 py-2.5 text-right font-bold min-w-[110px]">Ronda</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {ganttRows.map((row) => {
                      const raw = filteredSchedules.find((s) => s.schedule_id === row.schedule_id);
                      const isAudit = row.plan_type === 'AUDITORIA';
                      const barCls = isAudit ? 'bg-indigo-600' : 'bg-[#0F4C81]';
                      return (
                        <tr
                          key={row.schedule_id}
                          onClick={() => raw && loadScheduleIntoForm(raw)}
                          className={`cursor-pointer transition hover:bg-slate-50 ${
                            editingId === row.schedule_id ? 'bg-sky-50/70' : ''
                          }`}
                        >
                          <td className="px-4 py-3 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold text-white shrink-0 ${barCls}`}>
                                {isAudit ? 'Auditoría' : 'Verificación'}
                              </span>
                              <span className="font-extrabold text-slate-900">{row.nombre}</span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {row.zone_summary} · {row.recurrence_label} · {row.deadline_summary}
                            </div>
                          </td>
                          <td className="px-3 py-3 space-y-1">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${statusBadgeClasses(row.window_status)}`}
                            >
                              {row.window_label}
                            </span>
                            <div className="text-[11px] font-mono font-semibold text-slate-600">
                              {row.remaining_label}
                            </div>
                          </td>
                          {row.gantt_weeks.map((gw) => (
                            <td key={gw.weekLabel} className="px-2 py-3">
                              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1">
                                <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold text-slate-700">
                                  <span>
                                    {gw.executed}/{gw.planned}
                                  </span>
                                  <span>{gw.pct}%</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
                                  <div className={`h-full rounded-full ${barCls}`} style={{ width: `${gw.pct}%` }} />
                                </div>
                              </div>
                            </td>
                          ))}
                          <td className="px-4 py-3 text-right font-mono font-bold text-[#0F4C81] whitespace-nowrap">
                            {row.coverage_mode === 'RANDOM_NO_REPEAT'
                              ? `${row.covered_stations}/${row.total_stations} (${row.round_pct}%)`
                              : '100%'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        ) : calView === 'list' ? (
          <div className="space-y-2.5 text-xs">
            {filteredSchedules.map((sch) => {
              const isAudit = sch.plan_type === 'AUDITORIA';
              const win = windowEvalByScheduleId.get(sch.schedule_id);
              return (
                <Card
                  key={sch.schedule_id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 hover:border-[#0F4C81] transition"
                >
                  <button
                    type="button"
                    onClick={() => loadScheduleIntoForm(sch)}
                    className="text-left space-y-1 flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold text-white ${
                          isAudit ? 'bg-indigo-600' : 'bg-[#0F4C81]'
                        }`}
                      >
                        {isAudit ? 'Auditoría de Proceso' : 'Verificación Técnica'}
                      </span>
                      {win && (
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${statusBadgeClasses(win.status)}`}
                        >
                          {win.label} · {win.remainingLabel}
                        </span>
                      )}
                      <span className="font-extrabold text-slate-900">{sch.nombre}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {RECURRENCE_LABEL_ES[sch.recurrence_rule] || sch.recurrence_rule} ·{' '}
                      {sch.assignee_summary || sch.work_team_id} ·{' '}
                      {win?.deadlineSummary || 'Antes de terminar el turno'} ·{' '}
                      {sch.expiry_policy === 'BLOCK_AND_ESCALATE'
                        ? 'Bloquear y escalar al vencer'
                        : 'Permite entrega fuera de tiempo'}
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => loadScheduleIntoForm(sch)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSchedule(sch.schedule_id)}
                      className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold cursor-pointer"
                    >
                      Eliminar
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : calView === 'shift' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {(plantScopedShifts.length > 0
              ? plantScopedShifts
              : [{ id_turno: 'T1', codigo_turno: 'T1', nombre_turno: 'Matutino' }]
            ).map((sh) => {
              const items = filteredSchedules.filter((s) =>
                (s.shift_ids || [s.shift_id]).includes(sh.id_turno)
              );
              return (
                <Card key={sh.id_turno} className="p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-extrabold text-slate-900">
                      {sh.codigo_turno} · {sh.nombre_turno}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">{items.length}</span>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-[11px] text-slate-400 py-4 text-center">Sin planes en este turno.</p>
                  ) : (
                    items.map((s) => {
                      const win = windowEvalByScheduleId.get(s.schedule_id);
                      return (
                        <button
                          key={s.schedule_id}
                          type="button"
                          onClick={() => loadScheduleIntoForm(s)}
                          className="w-full text-left rounded-lg border border-slate-200 bg-slate-50/70 hover:border-[#0F4C81] p-2.5 space-y-1 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-bold text-slate-900 truncate">{s.nombre}</span>
                            {win && (
                              <span
                                className={`px-1.5 py-0.5 rounded-full border text-[9px] font-extrabold shrink-0 ${statusBadgeClasses(win.status)}`}
                              >
                                {win.label}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {s.plan_type === 'AUDITORIA' ? 'Auditoría' : 'Verificación'} ·{' '}
                            {win?.remainingLabel || 'En turno'}
                          </div>
                        </button>
                      );
                    })
                  )}
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="p-4 space-y-3 text-xs">
            <div className="grid grid-cols-7 gap-1.5 text-center font-bold text-slate-500 text-[11px]">
              <div>Lun</div>
              <div>Mar</div>
              <div>Mié</div>
              <div>Jue</div>
              <div>Vie</div>
              <div>Sáb</div>
              <div>Dom</div>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {(calView === 'week' ? [7, 8, 9, 10, 11, 12, 13] : daysInMonth).map((day) => {
                const hits = filteredSchedules.filter((s) => scheduleRunsOnDay(s, day));
                const isSel = day === selectedDay;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`min-h-[68px] text-left p-1.5 rounded-xl border flex flex-col justify-between cursor-pointer transition ${
                      isSel
                        ? 'border-[#0F4C81] ring-2 ring-[#0F4C81]/20 bg-sky-50/60'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                    }`}
                  >
                    <span className="font-mono font-bold text-slate-700">{day}</span>
                    <div className="space-y-0.5 w-full">
                      {hits.slice(0, 2).map((h) => (
                        <div
                          key={h.schedule_id}
                          className={`truncate px-1 py-0.5 rounded text-[10px] font-bold text-white ${
                            h.plan_type === 'AUDITORIA' ? 'bg-indigo-600' : 'bg-[#0F4C81]'
                          }`}
                        >
                          {h.plan_type === 'AUDITORIA' ? 'Aud.' : 'Verif.'}
                        </div>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
              <div className="font-extrabold text-slate-900">
                Agenda del día {selectedDay} ({selectedDayPlans.length} planes activos)
              </div>
              {selectedDayPlans.length === 0 ? (
                <div className="text-[11px] text-slate-500">Día inhábil o sin ejecuciones programadas.</div>
              ) : (
                selectedDayPlans.map((s) => {
                  const win = windowEvalByScheduleId.get(s.schedule_id);
                  return (
                    <div
                      key={s.schedule_id}
                      className="flex flex-wrap items-center justify-between gap-2 py-1 border-t border-slate-200/70 text-[11px]"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-slate-900">{s.nombre}</strong>
                        <span className="text-slate-500">· {shiftMap.get(s.shift_id) || s.shift_id}</span>
                        {win && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full border text-[10px] font-extrabold ${statusBadgeClasses(win.status)}`}
                          >
                            {win.label} · {win.remainingLabel}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => loadScheduleIntoForm(s)}
                        className="font-bold text-[#0F4C81] hover:underline cursor-pointer"
                      >
                        Editar
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        )}
      </div>

      {/* SECCIÓN 2 (100% HORIZONTAL): PROGRAMADOR EN 3 COLUMNAS PARALELAS */}
      {editorOpen && (
        <div ref={editorSectionRef} className="w-full">
          <Card className="p-4 sm:p-5 space-y-4 text-xs border-slate-200/90 bg-white">
            <form onSubmit={handleSaveSchedule} className="space-y-4">
              {/* Barra superior de acciones */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {editingId ? 'Editar Plan Seleccionado' : 'Programar Auditoría o Verificación'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Configuración horizontal en 3 bloques: Agenda y Responsables · Alcance y Cobertura · Tiempo Límite y Vencimiento.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
                    >
                      + Nuevo Plan
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-bold text-slate-600 cursor-pointer"
                  >
                    Ocultar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0c3c66] text-white font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {saving
                      ? 'Guardando...'
                      : editingId
                        ? 'Actualizar Plan en el Calendario'
                        : 'Guardar y Activar en el Calendario'}
                  </button>
                </div>
              </div>

              {/* 3 COLUMNAS HORIZONTALES EQUILIBRADAS */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                {/* COLUMNA 1: AGENDA Y RESPONSABLES */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    A · Agenda y Responsables
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-extrabold text-slate-800">Tipo de Plan</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPlanType('AUDITORIA')}
                        className={`px-2.5 py-2 rounded-lg border font-bold cursor-pointer transition ${
                          planType === 'AUDITORIA'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        Auditoría de Proceso
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlanType('VERIFICACION')}
                        className={`px-2.5 py-2 rounded-lg border font-bold cursor-pointer transition ${
                          planType === 'VERIFICACION'
                            ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        Verificación Técnica
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Nombre del Plan</label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ej. Verificación Diaria Línea SMT + Ensamble"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-900"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Lista del Paso 2</label>
                        <EnterpriseSelect
                          size="xs"
                          value={checklistId}
                          onChange={setChecklistId}
                          options={protocols.map((p) => ({
                            value: p.id_formulario || '',
                            label: p.nombre_formulario,
                          }))}
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Frecuencia</label>
                        <EnterpriseSelect
                          size="xs"
                          searchable={false}
                          value={recurrence}
                          onChange={(v) => setRecurrence(v as GroupAuditRecurrenceRule)}
                          options={FREQUENCY_OPTIONS.map((f) => ({ value: f.value, label: f.label }))}
                        />
                      </div>
                    </div>
                    {recurrence === 'CUSTOM' && (
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-600">Repetir cada</span>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={customDays}
                          onChange={(e) => setCustomDays(Math.max(1, Number(e.target.value) || 1))}
                          className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono font-bold text-center"
                        />
                        <span className="text-slate-500">días</span>
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-800">Días hábiles y Turnos</span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={excludeHolidays}
                          onChange={(e) => setExcludeHolidays(e.target.checked)}
                        />
                        Excluir festivos
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {WEEKDAY_LABELS_ES.map((d) => {
                        const active = daysOfWeek.includes(d.day);
                        return (
                          <button
                            key={d.day}
                            type="button"
                            onClick={() =>
                              setDaysOfWeek((prev) =>
                                active ? prev.filter((x) => x !== d.day) : [...prev, d.day]
                              )
                            }
                            className={`px-2 py-1 rounded-md border font-bold cursor-pointer ${
                              active
                                ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            {d.short}
                          </button>
                        );
                      })}
                    </div>
                    {plantScopedShifts.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1.5 border-t border-slate-100">
                        {plantScopedShifts.map((sh) => {
                          const active = selectedShiftIds.includes(sh.id_turno);
                          return (
                            <button
                              key={sh.id_turno}
                              type="button"
                              onClick={() =>
                                setSelectedShiftIds((prev) =>
                                  active
                                    ? prev.length > 1
                                      ? prev.filter((x) => x !== sh.id_turno)
                                      : prev
                                    : [...prev, sh.id_turno]
                                )
                              }
                              className={`px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                active
                                  ? 'border-[#0F4C81] bg-sky-50 text-[#0F4C81]'
                                  : 'border-slate-200 bg-slate-50 text-slate-600'
                              }`}
                            >
                              {active ? '✓ ' : ''}
                              {sh.codigo_turno} · {sh.nombre_turno}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2">
                    <div className="font-extrabold text-slate-800">Responsables Asignados</div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ['PERFIL', 'Perfiles'],
                          ['EQUIPO', 'Equipo'],
                          ['PERSONA', 'Colaborador'],
                        ] as const
                      ).map(([mode, lbl]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setAssignMode(mode)}
                          className={`py-1.5 rounded-md border text-[11px] font-bold cursor-pointer ${
                            assignMode === mode
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    {assignMode === 'PERFIL' ? (
                      <div className="flex flex-wrap gap-1.5">
                        {roleTemplates.map((rt) => {
                          const active = selectedRoleIds.includes(rt.template_id);
                          return (
                            <button
                              key={rt.template_id}
                              type="button"
                              onClick={() =>
                                setSelectedRoleIds((prev) =>
                                  active
                                    ? prev.length > 1
                                      ? prev.filter((x) => x !== rt.template_id)
                                      : prev
                                    : [...prev, rt.template_id]
                                )
                              }
                              className={`px-2 py-1 rounded-full border text-[11px] font-semibold cursor-pointer ${
                                active
                                  ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                                  : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {rt.nombre}
                            </button>
                          );
                        })}
                      </div>
                    ) : assignMode === 'EQUIPO' ? (
                      <EnterpriseSelect
                        size="xs"
                        value={selectedTeamId}
                        onChange={setSelectedTeamId}
                        options={teams.map((t) => ({
                          value: t.team_id,
                          label: `${t.nombre} (hereda rotaciones)`,
                        }))}
                      />
                    ) : (
                      <EnterpriseSelect
                        size="xs"
                        searchable
                        value={selectedEmps[0] || ''}
                        onChange={(v) => setSelectedEmps(v ? [v] : [])}
                        options={iamUsers.map((u) => ({
                          value: u.employee_number,
                          label: `${u.nombre} (${u.employee_number})`,
                        }))}
                      />
                    )}
                  </div>
                </div>

                {/* COLUMNA 2: ALCANCE Y COBERTURA */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    B · Alcance y Cobertura de Estaciones
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-800">
                        1. ¿Qué áreas o zonas cubre este plan?
                      </span>
                      <span className="font-mono font-bold text-[#0F4C81]">
                        {poolAssetIds.length} estación{poolAssetIds.length === 1 ? '' : 'es'}
                      </span>
                    </div>
                    {plants.length > 1 && (
                      <EnterpriseSelect
                        size="xs"
                        value={plantId}
                        onChange={(v) => {
                          setPlantId(v);
                          setSelectedZoneIds([]);
                        }}
                        options={plants.map((pl) => ({ value: pl.id_planta, label: pl.nombre_planta }))}
                      />
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAllPlant((v) => !v)}
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer ${
                          allPlant
                            ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {allPlant ? '✓ ' : ''}Toda la planta
                      </button>
                      {selectableZones.map((z) => {
                        const active = !allPlant && selectedZoneIds.includes(z.id);
                        return (
                          <button
                            key={z.id}
                            type="button"
                            onClick={() => {
                              setAllPlant(false);
                              setSelectedZoneIds((prev) =>
                                active
                                  ? prev.length > 1
                                    ? prev.filter((x) => x !== z.id)
                                    : prev
                                  : [...prev, z.id]
                              );
                            }}
                            className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer ${
                              active
                                ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            {active ? '✓ ' : '+ '}
                            {z.label} ({z.count})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                    <div className="font-extrabold text-slate-800">
                      2. ¿Cómo se cubren las estaciones de esas zonas?
                    </div>
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setCoverageMode('FULL')}
                        className={`w-full text-left p-2.5 rounded-lg border cursor-pointer transition ${
                          coverageMode === 'FULL'
                            ? 'border-[#0F4C81] bg-sky-50/70'
                            : 'border-slate-200 bg-slate-50/40'
                        }`}
                      >
                        <div className="font-extrabold text-slate-900">
                          {coverageMode === 'FULL' ? '● ' : '○ '}Barrido Completo (100% en cada ciclo)
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Audita las {poolAssetIds.length} estaciones seleccionadas en cada fecha programada.
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCoverageMode('RANDOM_NO_REPEAT')}
                        className={`w-full text-left p-2.5 rounded-lg border cursor-pointer transition ${
                          coverageMode === 'RANDOM_NO_REPEAT'
                            ? 'border-[#0F4C81] bg-sky-50/70'
                            : 'border-slate-200 bg-slate-50/40'
                        }`}
                      >
                        <div className="font-extrabold text-slate-900">
                          {coverageMode === 'RANDOM_NO_REPEAT' ? '● ' : '○ '}Rotación Aleatoria Inteligente sin Repetición
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Bloquea las ya auditadas hasta cubrir el 100% de las zonas elegidas y reinicia automáticamente.
                        </div>
                      </button>
                    </div>

                    {coverageMode === 'RANDOM_NO_REPEAT' && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="font-bold text-slate-700">Estaciones al azar por turno/día:</label>
                          <input
                            type="number"
                            min={1}
                            max={Math.max(1, poolAssetIds.length)}
                            value={randomPerShift}
                            onChange={(e) => setRandomPerShift(Math.max(1, Number(e.target.value) || 1))}
                            className="w-16 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono font-bold text-center"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between font-bold text-[11px]">
                            <span className="text-slate-600">Cobertura de ronda actual</span>
                            <span className="font-mono text-[#0F4C81]">
                              {roundProgress.covered}/{roundProgress.total} estaciones · {roundProgress.pct}%
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-white overflow-hidden border border-slate-200">
                            <div
                              className="h-full bg-emerald-600 transition-all"
                              style={{ width: `${roundProgress.pct}%` }}
                            />
                          </div>
                        </div>
                        {currentDrawIds.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {currentDrawIds.map((stId) => (
                              <span
                                key={stId}
                                className="px-2 py-0.5 rounded bg-[#0F4C81] text-white font-mono text-[10px] font-bold"
                              >
                                {stId}
                              </span>
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={handleSimulateNextShiftDraw}
                          className="w-full py-1.5 rounded-lg border border-[#0F4C81] bg-white text-[#0F4C81] hover:bg-sky-50 font-bold cursor-pointer"
                        >
                          Simular siguiente turno (avanzar ronda sin repetir)
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* COLUMNA 3: TIEMPO LÍMITE Y VENCIMIENTO */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    C · Tiempo Límite y Vencimiento
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5">
                    <div className="font-extrabold text-slate-800">
                      3. Tiempo Límite de Ejecución y Vencimiento
                    </div>
                    <div className="space-y-1.5">
                      {DEADLINE_MODE_OPTIONS_ES.map((opt) => {
                        const active = deadlineMode === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setDeadlineMode(opt.value)}
                            className={`w-full text-left p-2 rounded-lg border cursor-pointer transition ${
                              active ? 'border-[#0F4C81] bg-sky-50/70' : 'border-slate-200 bg-slate-50/40'
                            }`}
                          >
                            <div className="font-bold text-slate-900 text-[11px]">
                              {active ? '● ' : '○ '}
                              {opt.label}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">{opt.hint}</div>
                          </button>
                        );
                      })}
                    </div>

                    {deadlineMode === 'DURATION_FROM_START' && (
                      <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-1">Duración</label>
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={deadlineDurationValue}
                            onChange={(e) => setDeadlineDurationValue(Math.max(1, Number(e.target.value) || 1))}
                            className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono font-bold text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-1">Unidad</label>
                          <EnterpriseSelect
                            size="xs"
                            searchable={false}
                            value={deadlineDurationUnit}
                            onChange={(v) => setDeadlineDurationUnit(v as AuditPlanDurationUnit)}
                            options={[
                              { value: 'HOURS', label: 'Horas' },
                              { value: 'BUSINESS_DAYS', label: 'Días hábiles' },
                            ]}
                          />
                        </div>
                      </div>
                    )}

                    {deadlineMode === 'FIXED_CUTOFF_TIME' && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                        <label className="text-[11px] font-bold text-slate-700">Hora límite de corte:</label>
                        <input
                          type="time"
                          value={deadlineCutoffTime}
                          onChange={(e) => setDeadlineCutoffTime(e.target.value || '10:00')}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono font-bold text-xs"
                        />
                      </div>
                    )}

                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <div className="text-[11px] font-bold text-slate-700">
                        Recordatorio Preventivo (Por Vencer)
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {WARNING_BEFORE_OPTIONS_ES.map((w) => (
                          <button
                            key={w.minutes}
                            type="button"
                            onClick={() => setWarningBeforeMinutes(w.minutes)}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              warningBeforeMinutes === w.minutes
                                ? 'bg-amber-100 border-amber-400 text-amber-950'
                                : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            {w.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(
                          [
                            { id: 'BELL', label: 'Avisar en Campana' },
                            { id: 'INTERNAL_CHAT', label: 'Avisar en Chat Interno' },
                          ] as const
                        ).map((ch) => {
                          const active = notifyChannels.includes(ch.id);
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() =>
                                setNotifyChannels((prev) =>
                                  active
                                    ? prev.length > 1
                                      ? prev.filter((x) => x !== ch.id)
                                      : prev
                                    : [...prev, ch.id]
                                )
                              }
                              className={`px-2.5 py-1 rounded-full border text-[10px] font-bold cursor-pointer ${
                                active
                                  ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                                  : 'bg-white text-slate-600 border-slate-200'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {ch.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <div className="text-[11px] font-bold text-slate-700">Política al Vencer</div>
                      {EXPIRY_POLICY_OPTIONS_ES.map((pol) => {
                        const active = expiryPolicy === pol.value;
                        return (
                          <button
                            key={pol.value}
                            type="button"
                            onClick={() => setExpiryPolicy(pol.value)}
                            className={`w-full text-left p-2 rounded-lg border cursor-pointer transition ${
                              active
                                ? pol.value === 'BLOCK_AND_ESCALATE'
                                  ? 'border-rose-400 bg-rose-50/70'
                                  : 'border-amber-400 bg-amber-50/70'
                                : 'border-slate-200 bg-slate-50/40'
                            }`}
                          >
                            <div className="font-bold text-slate-900 text-[11px]">
                              {active ? '● ' : '○ '}
                              {pol.label}
                            </div>
                            <div className="text-[10px] text-slate-600 mt-0.5">{pol.description}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};
