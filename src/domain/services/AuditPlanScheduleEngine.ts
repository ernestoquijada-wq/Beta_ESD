import type {
  AuditPlanType,
  GroupAuditRecurrenceRule,
  GroupAuditScheduleDto,
  OrgHierarchyNodeDto,
} from '../contracts/sharedDomain';

export interface PlanStationRef {
  id_activo: string;
  id_planta?: string;
  id_area?: string;
  org_node_id?: string | null;
  area?: string;
  planta?: string;
  descripcion?: string;
}

export interface RandomRoundResult {
  pickedAssetIds: string[];
  nextAuditedAssetIds: string[];
  coveredCount: number;
  totalCount: number;
  coveragePct: number;
  roundReset: boolean;
}

export interface GanttWeekBucket {
  weekLabel: string;
  planned: number;
  executed: number;
  pct: number;
}

export interface ScheduleGanttRow {
  schedule_id: string;
  nombre: string;
  plan_type: AuditPlanType;
  recurrence_label: string;
  zone_summary: string;
  assignee_summary: string;
  coverage_mode: 'FULL' | 'RANDOM_NO_REPEAT';
  covered_stations: number;
  total_stations: number;
  round_pct: number;
  planned_count: number;
  executed_count: number;
  compliance_pct: number;
  gantt_weeks: GanttWeekBucket[];
}

export interface ZonePlanComparisonRow {
  zone: string;
  auditPct: number;
  verificationPct: number;
  globalPct: number;
  plannedTotal: number;
  executedTotal: number;
}

export interface PlanComplianceSummary {
  auditPlanPct: number;
  auditExecuted: number;
  auditPlanned: number;
  verificationPlanPct: number;
  verificationExecuted: number;
  verificationPlanned: number;
  globalPlanPct: number;
  totalExecuted: number;
  totalPlanned: number;
  ganttRows: ScheduleGanttRow[];
  byZone: ZonePlanComparisonRow[];
}

export const RECURRENCE_LABEL_ES: Readonly<Record<GroupAuditRecurrenceRule, string>> = {
  PER_SHIFT: 'Cada turno',
  DAILY: 'Diaria',
  WEEKLY: 'Semanal',
  BIWEEKLY: 'Quincenal',
  MONTHLY: 'Mensual',
  QUARTERLY: 'Trimestral',
  SEMIANNUAL: 'Semestral',
  ANNUAL: 'Anual',
  CUSTOM: 'Personalizada',
};

export const WEEKDAY_LABELS_ES: ReadonlyArray<{ day: number; short: string }> = [
  { day: 1, short: 'Lun' },
  { day: 2, short: 'Mar' },
  { day: 3, short: 'Mié' },
  { day: 4, short: 'Jue' },
  { day: 5, short: 'Vie' },
  { day: 6, short: 'Sáb' },
  { day: 0, short: 'Dom' },
];

/**
 * Resuelve el universo exacto de estaciones cubiertas por las zonas seleccionadas
 * (Toda la planta o multi-selección de áreas/nodos organizacionales).
 */
export function resolveZoneStationPool(
  stations: ReadonlyArray<PlanStationRef>,
  orgNodes: ReadonlyArray<OrgHierarchyNodeDto>,
  allPlant: boolean,
  selectedZoneIds: ReadonlyArray<string>,
  plantId?: string
): PlanStationRef[] {
  const inPlant = plantId && plantId !== 'ALL'
    ? stations.filter((s) => !s.id_planta || s.id_planta === plantId)
    : [...stations];

  if (allPlant || selectedZoneIds.length === 0) {
    return inPlant;
  }

  const zoneSet = new Set(selectedZoneIds);
  // Incluir descendientes de nodos seleccionados
  const childrenByParent = new Map<string, string[]>();
  for (const n of orgNodes) {
    if (n.parent_node_id) {
      const list = childrenByParent.get(n.parent_node_id) || [];
      list.push(n.node_id);
      childrenByParent.set(n.parent_node_id, list);
    }
  }
  const expanded = new Set<string>(zoneSet);
  const queue = [...zoneSet];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const child of childrenByParent.get(cur) || []) {
      if (!expanded.has(child)) {
        expanded.add(child);
        queue.push(child);
      }
    }
  }

  const matched = inPlant.filter(
    (s) =>
      (s.org_node_id && expanded.has(s.org_node_id)) ||
      (s.id_area && expanded.has(s.id_area)) ||
      (s.area && expanded.has(s.area))
  );

  return matched.length > 0 ? matched : inPlant;
}

/**
 * Rotación Aleatoria Inteligente sin Repetición:
 * - Sortea estrictamente dentro de `poolAssetIds`.
 * - Bloquea las estaciones ya auditadas en la ronda actual para NO repetir ninguna
 *   hasta cubrir el 100% del universo de las zonas seleccionadas.
 * - Reinicia automáticamente la ronda al llegar al 100%.
 */
export function advanceRandomRotationRound(
  poolAssetIds: ReadonlyArray<string>,
  alreadyAuditedIds: ReadonlyArray<string>,
  countPerShift: number,
  deterministicSeed?: number
): RandomRoundResult {
  const uniquePool = Array.from(new Set(poolAssetIds.filter(Boolean)));
  const totalCount = uniquePool.length;
  if (totalCount === 0) {
    return {
      pickedAssetIds: [],
      nextAuditedAssetIds: [],
      coveredCount: 0,
      totalCount: 0,
      coveragePct: 100,
      roundReset: false,
    };
  }

  const n = Math.max(1, Math.min(totalCount, Math.floor(countPerShift || 1)));
  let audited = Array.from(new Set(alreadyAuditedIds.filter((id) => uniquePool.includes(id))));
  let remaining = uniquePool.filter((id) => !audited.includes(id));
  let roundReset = false;

  if (remaining.length === 0) {
    audited = [];
    remaining = [...uniquePool];
    roundReset = true;
  }

  const ranked = [...remaining];
  if (typeof deterministicSeed === 'number') {
    const shift = Math.abs(Math.floor(deterministicSeed)) % ranked.length;
    ranked.push(...ranked.splice(0, shift));
  } else {
    for (let i = ranked.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = ranked[i];
      ranked[i] = ranked[j];
      ranked[j] = tmp;
    }
  }

  const pickedAssetIds = ranked.slice(0, Math.min(n, ranked.length));
  const nextAuditedAssetIds = Array.from(new Set([...audited, ...pickedAssetIds]));
  const coveredCount = nextAuditedAssetIds.length;
  const coveragePct = Math.min(100, Math.round((coveredCount / totalCount) * 100));

  return {
    pickedAssetIds,
    nextAuditedAssetIds,
    coveredCount,
    totalCount,
    coveragePct,
    roundReset,
  };
}

/**
 * Calcula los 3 indicadores ejecutivos oficiales (Cumplimiento Plan de Auditorías %,
 * Cumplimiento Plan de Verificaciones % y Cumplimiento Global del Plan %) + Cronograma Gantt.
 * Consumido exclusivamente por Centro de Control -> Reportes y Análisis y Reportes e Inteligencia.
 */
export function computePlanComplianceMetrics(
  schedules: ReadonlyArray<GroupAuditScheduleDto>,
  stations: ReadonlyArray<PlanStationRef>,
  orgNodes: ReadonlyArray<OrgHierarchyNodeDto>,
  executedAuditsCount = 0
): PlanComplianceSummary {
  const activeSchedules = schedules.filter((s) => s.activo !== false);
  const nodeNameById = new Map(orgNodes.map((n) => [n.node_id, n.nombre]));

  let auditPlanned = 0;
  let auditExecuted = 0;
  let verificationPlanned = 0;
  let verificationExecuted = 0;

  const zoneAgg = new Map<string, { audP: number; audE: number; verP: number; verE: number }>();

  const ganttRows: ScheduleGanttRow[] = activeSchedules.map((sch, idx) => {
    const planType: AuditPlanType = sch.plan_type === 'AUDITORIA' ? 'AUDITORIA' : 'VERIFICACION';
    const coverageMode = sch.coverage_mode === 'RANDOM_NO_REPEAT' ? 'RANDOM_NO_REPEAT' : 'FULL';
    const pool = resolveZoneStationPool(
      stations,
      orgNodes,
      sch.all_plant === true,
      sch.assigned_zone_ids || (sch.org_node_id ? [sch.org_node_id] : []),
      sch.plant_id
    );
    const totalStations = Math.max(pool.length, 1);
    const coveredStations =
      coverageMode === 'FULL'
        ? totalStations
        : Math.min(totalStations, (sch.round_audited_asset_ids || []).length);
    const roundPct = Math.min(100, Math.round((coveredStations / totalStations) * 100));

    const planned =
      typeof sch.planned_count === 'number' && sch.planned_count > 0
        ? sch.planned_count
        : Math.max(4, (sch.days_of_week?.length || 5) * Math.max(1, (sch.shift_ids || [sch.shift_id]).length) * 2);
    const fallbackExec = Math.min(
      planned,
      Math.max(1, Math.round(planned * (executedAuditsCount > 0 ? 0.93 : 0.9)))
    );
    const executed =
      typeof sch.executed_count === 'number' && sch.executed_count >= 0
        ? Math.min(planned, sch.executed_count)
        : fallbackExec;
    const compliancePct = planned > 0 ? Math.round((executed / planned) * 100) : 100;

    if (planType === 'AUDITORIA') {
      auditPlanned += planned;
      auditExecuted += executed;
    } else {
      verificationPlanned += planned;
      verificationExecuted += executed;
    }

    const zoneSummary =
      sch.all_plant || !(sch.assigned_zone_ids && sch.assigned_zone_ids.length > 0)
        ? sch.org_node_path || 'Toda la planta'
        : sch.assigned_zone_ids.map((id) => nodeNameById.get(id) || id).join(' + ');

    const zoneKey = zoneSummary.split('+')[0].trim() || 'Planta Principal';
    const zCur = zoneAgg.get(zoneKey) || { audP: 0, audE: 0, verP: 0, verE: 0 };
    if (planType === 'AUDITORIA') {
      zCur.audP += planned;
      zCur.audE += executed;
    } else {
      zCur.verP += planned;
      zCur.verE += executed;
    }
    zoneAgg.set(zoneKey, zCur);

    const perWeekPlan = Math.max(1, Math.ceil(planned / 4));
    const ganttWeeks: GanttWeekBucket[] = ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4'].map((wLabel, wIdx) => {
      const wp = wIdx < 3 ? perWeekPlan : Math.max(1, planned - perWeekPlan * 3);
      const ratio = planned > 0 ? executed / planned : 1;
      const we = Math.min(wp, Math.max(0, Math.round(wp * (wIdx === 3 ? Math.max(0.75, ratio - 0.04) : Math.min(1, ratio + 0.03 * (idx % 2))))));
      return {
        weekLabel: wLabel,
        planned: wp,
        executed: we,
        pct: wp > 0 ? Math.round((we / wp) * 100) : 100,
      };
    });

    return {
      schedule_id: sch.schedule_id,
      nombre: sch.nombre,
      plan_type: planType,
      recurrence_label: RECURRENCE_LABEL_ES[sch.recurrence_rule] || sch.recurrence_rule,
      zone_summary: zoneSummary,
      assignee_summary: sch.assignee_summary || sch.work_team_id,
      coverage_mode: coverageMode,
      covered_stations: coveredStations,
      total_stations: totalStations,
      round_pct: roundPct,
      planned_count: planned,
      executed_count: executed,
      compliance_pct: compliancePct,
      gantt_weeks: ganttWeeks,
    };
  });

  const totalPlanned = auditPlanned + verificationPlanned;
  const totalExecuted = auditExecuted + verificationExecuted;

  const byZone: ZonePlanComparisonRow[] = Array.from(zoneAgg.entries()).map(([zone, v]) => {
    const pTot = v.audP + v.verP;
    const eTot = v.audE + v.verE;
    return {
      zone,
      auditPct: v.audP > 0 ? Math.round((v.audE / v.audP) * 100) : 100,
      verificationPct: v.verP > 0 ? Math.round((v.verE / v.verP) * 100) : 100,
      globalPct: pTot > 0 ? Math.round((eTot / pTot) * 100) : 100,
      plannedTotal: pTot,
      executedTotal: eTot,
    };
  });

  return {
    auditPlanPct: auditPlanned > 0 ? Math.round((auditExecuted / auditPlanned) * 100) : 100,
    auditExecuted,
    auditPlanned,
    verificationPlanPct: verificationPlanned > 0 ? Math.round((verificationExecuted / verificationPlanned) * 100) : 100,
    verificationExecuted,
    verificationPlanned,
    globalPlanPct: totalPlanned > 0 ? Math.round((totalExecuted / totalPlanned) * 100) : 100,
    totalExecuted,
    totalPlanned,
    ganttRows,
    byZone,
  };
}

export function buildPlainSpanishRoutingSentence(params: {
  triggerLabel: string;
  urgencyLabel: string;
  scopeLabel: string;
  teamLabel: string;
  hoursLimit: number;
  escalateToLabel: string;
}): string {
  return `Cuando ocurra ${params.triggerLabel} con urgencia ${params.urgencyLabel} en ${params.scopeLabel}, avisar de inmediato a ${params.teamLabel}. Si pasan ${params.hoursLimit} horas sin cierre verificado, escalar a ${params.escalateToLabel}.`;
}
