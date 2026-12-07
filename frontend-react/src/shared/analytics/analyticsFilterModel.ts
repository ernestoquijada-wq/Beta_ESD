import { collectOrgSubtreeNodeIds } from '../../../../src/domain/services/OrgBiOrchestrationService';
import type {
  CapaTicketDto,
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  TenantWorkTeamDto,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import type {
  AnalyticalAuditRecord,
  DashboardStationSummary,
} from '../../features/dashboard/types';

export type ExecutiveDatePreset = 'ALL' | 'TODAY' | '7D' | 'MONTH' | 'QUARTER' | 'CUSTOM';

export type CrossFilterDimension =
  | 'AREA'
  | 'SHIFT'
  | 'STATUS'
  | 'PROTOCOL'
  | 'DATE'
  | 'CAUSE'
  | 'AUDITOR';

export interface CrossFilterSelection {
  dimension: CrossFilterDimension;
  value: string;
  label: string;
}

export interface ExecutiveAnalyticsFilters {
  plantId: string;
  orgLevels: Record<number, string>;
  areaId: string;
  shift: string;
  team: string;
  status: string;
  protocol: string;
  datePreset: ExecutiveDatePreset;
  dateFrom: string;
  dateTo: string;
  searchQuery: string;
  crossFilter: CrossFilterSelection | null;
}

export const INITIAL_EXECUTIVE_FILTERS: ExecutiveAnalyticsFilters = {
  plantId: 'ALL',
  orgLevels: {},
  areaId: 'ALL',
  shift: 'ALL',
  team: 'ALL',
  status: 'ALL',
  protocol: 'ALL',
  datePreset: 'ALL',
  dateFrom: '',
  dateTo: '',
  searchQuery: '',
  crossFilter: null,
};

export interface ScopedStationRecord extends DashboardStationSummary {
  id_planta?: string;
  id_area?: string;
}

export interface AppliedFilterChip {
  key: string;
  label: string;
  isCrossFilter?: boolean;
  onClear: () => ExecutiveAnalyticsFilters;
}

export interface DynamicOrgLevelOption {
  depth: number;
  label: string;
  selectedValue: string;
  nodes: OrgHierarchyNodeDto[];
}

export interface AreaSummaryRow {
  area: string;
  planta: string;
  totalStations: number;
  inNorm: number;
  warning: number;
  failed: number;
  compliancePct: number;
  auditsCount: number;
  auditFails: number;
  openCapas: number;
}

export const DATE_PRESET_LABELS: Readonly<Record<ExecutiveDatePreset, string>> = {
  ALL: 'Todo el período',
  TODAY: 'Hoy',
  '7D': 'Últimos 7 días',
  MONTH: 'Mes actual',
  QUARTER: 'Trimestre',
  CUSTOM: 'Personalizado',
};

export const STATUS_LABEL_ES: Readonly<Record<string, string>> = {
  CUMPLE: 'En norma',
  POR_VENCER: 'Por vencer',
  VENCIDO: 'Vencido',
  FALLA: 'Falla crítica',
  SIN_AUDITORIA: 'Sin verificar',
  CRITICA: 'Severidad crítica',
  ALTA: 'Severidad alta',
  MEDIA: 'Severidad media',
  BAJA: 'Severidad baja',
};

export const CAUSE_LABEL_ES: Readonly<Record<string, string>> = {
  CONEXION_TIERRA: 'Terminal / Tierra física',
  LIMPIEZA_CONTAMINACION: 'Residuo químico / Limpieza',
  DESGASTE_MATERIAL: 'Desgaste de tapete',
  CALIBRACION_EQUIPO: 'Equipo descalibrado',
  PROCEDIMIENTO_OPERADOR: 'Desviación de procedimiento',
  OTRO: 'Otros hallazgos',
};

export function resolveCauseLabel(ticket: CapaTicketDto): string {
  const raw =
    ticket.causa_raiz_categoria ||
    (ticket.origen === 'VERIFICACION' ? 'CALIBRACION_EQUIPO' : 'CONEXION_TIERRA');
  return CAUSE_LABEL_ES[raw] || raw.replace(/_/g, ' ');
}

export function resolveDateWindow(
  preset: ExecutiveDatePreset,
  customFrom: string,
  customTo: string,
  referenceDate: Date = new Date()
): { from: string | null; to: string | null } {
  if (preset === 'ALL') return { from: null, to: null };
  const isoDay = (d: Date) => d.toISOString().slice(0, 10);
  const today = new Date(
    Date.UTC(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
  );

  if (preset === 'TODAY') {
    const day = isoDay(today);
    return { from: day, to: day };
  }
  if (preset === '7D') {
    const start = new Date(today.getTime() - 6 * 86400000);
    return { from: isoDay(start), to: isoDay(today) };
  }
  if (preset === 'MONTH') {
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    return { from: isoDay(start), to: isoDay(today) };
  }
  if (preset === 'QUARTER') {
    const start = new Date(today.getTime() - 89 * 86400000);
    return { from: isoDay(start), to: isoDay(today) };
  }
  return {
    from: customFrom && /^\d{4}-\d{2}-\d{2}$/.test(customFrom) ? customFrom : null,
    to: customTo && /^\d{4}-\d{2}-\d{2}$/.test(customTo) ? customTo : null,
  };
}

export function isDateWithinWindow(
  rawDate: string | null | undefined,
  window: { from: string | null; to: string | null }
): boolean {
  if (!window.from && !window.to) return true;
  const day = String(rawDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  if (window.from && day < window.from) return false;
  if (window.to && day > window.to) return false;
  return true;
}

export function getDeepestOrgNodeId(orgLevels: Record<number, string>): string {
  for (let depth = 5; depth >= 1; depth -= 1) {
    const v = orgLevels[depth];
    if (v && v !== 'ALL') return v;
  }
  return 'ALL';
}

export function buildCascadingOrgLevelSelectors(
  orgNodes: OrgHierarchyNodeDto[],
  plantId: string,
  orgLevels: Record<number, string>,
  orgLevelLabels?: OrgHierarchyLevelLabelsConfig
): DynamicOrgLevelOption[] {
  const scoped = orgNodes.filter(
    (n) => plantId === 'ALL' || !n.id_planta_ref || n.id_planta_ref === plantId
  );
  const depths = Array.from(new Set(scoped.map((n) => Number(n.level_depth || 1))))
    .filter((d) => d >= 1 && d <= 5)
    .sort((a, b) => a - b);

  const labelMap: Record<number, string> = {
    1: orgLevelLabels?.level_1 || 'Planta',
    2: orgLevelLabels?.level_2 || 'Nave',
    3: orgLevelLabels?.level_3 || 'Cuadrante',
    4: orgLevelLabels?.level_4 || 'Línea',
    5: orgLevelLabels?.level_5 || 'Estación',
  };

  return depths.map((depth) => {
    let parentId: string | null = null;
    for (let prev = depth - 1; prev >= 1; prev -= 1) {
      const val = orgLevels[prev];
      if (val && val !== 'ALL') {
        parentId = val;
        break;
      }
    }
    const subtree = parentId ? collectOrgSubtreeNodeIds(scoped, parentId) : null;
    const nodes = scoped.filter(
      (n) => Number(n.level_depth || 1) === depth && (!subtree || subtree.has(n.node_id))
    );
    return {
      depth,
      label: labelMap[depth] || `Nivel ${depth}`,
      selectedValue: orgLevels[depth] || 'ALL',
      nodes,
    };
  });
}

function normalizeText(value: string | null | undefined): string {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function matchesShift(recordShift: string | null | undefined, filterShift: string): boolean {
  if (!filterShift || filterShift === 'ALL') return true;
  const a = normalizeText(recordShift);
  const b = normalizeText(filterShift);
  if (!a) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function matchesTeam(
  station: ScopedStationRecord,
  teamFilter: string,
  workTeams: TenantWorkTeamDto[],
  ticketsByAsset: Map<string, CapaTicketDto[]>
): boolean {
  if (!teamFilter || teamFilter === 'ALL') return true;
  const matchedTeam = workTeams.find(
    (t) => t.team_id === teamFilter || normalizeText(t.nombre) === normalizeText(teamFilter)
  );
  if (matchedTeam) {
    const scope = matchedTeam.assigned_node_ids || [];
    if (scope.length > 0 && station.org_node_id && scope.includes(station.org_node_id)) {
      return true;
    }
    const plantScope = matchedTeam.assigned_plant_ids || [];
    if (plantScope.length > 0 && station.id_planta && plantScope.includes(station.id_planta) && scope.length === 0) {
      return true;
    }
  }
  const tickets = ticketsByAsset.get(station.id_activo) || [];
  const normFilter = normalizeText(teamFilter);
  if (
    tickets.some(
      (tk) =>
        normalizeText(tk.disciplina_responsable) === normFilter ||
        normalizeText(tk.asignado_a_nombre).includes(normFilter)
    )
  ) {
    return true;
  }
  // Si el filtro coincide con una disciplina estándar y no hay tickets específicos, revisar metadatos
  const attrTeam = normalizeText(String(station.custom_attributes?.equipo_responsable || ''));
  return Boolean(attrTeam && attrTeam.includes(normFilter));
}

export interface ExecutiveFilterContext {
  plants: WorkspacePlantCatalogItem[];
  areas: WorkspaceAreaCatalogItem[];
  orgNodes: OrgHierarchyNodeDto[];
  workTeams: TenantWorkTeamDto[];
  rawTickets: CapaTicketDto[];
  referenceDate?: Date;
}

export interface FilteredExecutiveDataset {
  stations: ScopedStationRecord[];
  audits: AnalyticalAuditRecord[];
  tickets: CapaTicketDto[];
  areaSummary: AreaSummaryRow[];
}

export function applyExecutiveFilters(
  stations: ScopedStationRecord[],
  audits: AnalyticalAuditRecord[],
  filters: ExecutiveAnalyticsFilters,
  ctx: ExecutiveFilterContext
): FilteredExecutiveDataset {
  const dateWindow = resolveDateWindow(
    filters.datePreset,
    filters.dateFrom,
    filters.dateTo,
    ctx.referenceDate
  );

  const selectedPlantObj =
    filters.plantId !== 'ALL'
      ? ctx.plants.find(
          (p) => p.id_planta === filters.plantId || p.nombre_planta === filters.plantId
        )
      : null;

  const selectedAreaObj =
    filters.areaId !== 'ALL'
      ? ctx.areas.find(
          (a) => a.id_area === filters.areaId || a.nombre_area === filters.areaId
        )
      : null;

  const deepestOrgId = getDeepestOrgNodeId(filters.orgLevels);
  const orgSubtree =
    deepestOrgId !== 'ALL' ? collectOrgSubtreeNodeIds(ctx.orgNodes, deepestOrgId) : null;

  const ticketsByAsset = new Map<string, CapaTicketDto[]>();
  for (const tk of ctx.rawTickets) {
    const list = ticketsByAsset.get(tk.id_activo) || [];
    list.push(tk);
    ticketsByAsset.set(tk.id_activo, list);
  }

  const auditsByAsset = new Map<string, AnalyticalAuditRecord[]>();
  for (const au of audits) {
    const list = auditsByAsset.get(au.id_activo) || [];
    list.push(au);
    auditsByAsset.set(au.id_activo, list);
  }

  const q = normalizeText(filters.searchQuery);
  const cf = filters.crossFilter;

  const filteredStations = stations.filter((st) => {
    if (filters.plantId !== 'ALL') {
      const plantMatches =
        st.id_planta === filters.plantId ||
        (selectedPlantObj && normalizeText(st.planta) === normalizeText(selectedPlantObj.nombre_planta));
      if (!plantMatches) return false;
    }

    if (filters.areaId !== 'ALL') {
      const areaMatches =
        st.id_area === filters.areaId ||
        (selectedAreaObj && normalizeText(st.area) === normalizeText(selectedAreaObj.nombre_area)) ||
        normalizeText(st.area) === normalizeText(filters.areaId);
      if (!areaMatches) return false;
    }

    if (orgSubtree && (!st.org_node_id || !orgSubtree.has(st.org_node_id))) {
      return false;
    }

    if (
      filters.protocol !== 'ALL' &&
      normalizeText(st.protocolo || 'ANSI/ESD S20.20') !== normalizeText(filters.protocol)
    ) {
      return false;
    }

    if (filters.status !== 'ALL') {
      if (['CRITICA', 'ALTA', 'MEDIA', 'BAJA'].includes(filters.status)) {
        const assetTickets = ticketsByAsset.get(st.id_activo) || [];
        if (!assetTickets.some((tk) => String(tk.prioridad || '').toUpperCase() === filters.status)) {
          return false;
        }
      } else if (st.estado_auditoria !== filters.status) {
        return false;
      }
    }

    if (filters.team !== 'ALL' && !matchesTeam(st, filters.team, ctx.workTeams, ticketsByAsset)) {
      return false;
    }

    const assetAudits = auditsByAsset.get(st.id_activo) || [];
    if (filters.shift !== 'ALL') {
      if (assetAudits.length > 0 && !assetAudits.some((au) => matchesShift(au.turno, filters.shift))) {
        return false;
      }
    }

    if (dateWindow.from || dateWindow.to) {
      const dates = [
        st.ultima_auditoria,
        st.proxima_auditoria,
        ...assetAudits.map((au) => au.fecha),
      ].filter(Boolean);
      if (dates.length > 0 && !dates.some((d) => isDateWithinWindow(d, dateWindow))) {
        return false;
      }
    }

    if (q) {
      const hay = `${st.id_activo} ${st.descripcion} ${st.area} ${st.planta} ${st.protocolo || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    // Cross-filtering desde gráficas
    if (cf) {
      if (cf.dimension === 'AREA' && normalizeText(st.area) !== normalizeText(cf.value)) {
        return false;
      }
      if (cf.dimension === 'STATUS' && st.estado_auditoria !== cf.value) {
        return false;
      }
      if (
        cf.dimension === 'PROTOCOL' &&
        normalizeText(st.protocolo || 'ANSI/ESD S20.20') !== normalizeText(cf.value)
      ) {
        return false;
      }
      if (cf.dimension === 'SHIFT') {
        if (assetAudits.length > 0 && !assetAudits.some((au) => matchesShift(au.turno, cf.value))) {
          return false;
        }
      }
      if (cf.dimension === 'CAUSE') {
        const assetTickets = ticketsByAsset.get(st.id_activo) || [];
        if (!assetTickets.some((tk) => normalizeText(resolveCauseLabel(tk)) === normalizeText(cf.value))) {
          return false;
        }
      }
      if (cf.dimension === 'AUDITOR') {
        if (!assetAudits.some((au) => normalizeText(au.auditor) === normalizeText(cf.value))) {
          return false;
        }
      }
      if (cf.dimension === 'DATE') {
        if (
          !assetAudits.some((au) => String(au.fecha || '').slice(0, 10).includes(cf.value)) &&
          !String(st.ultima_auditoria || '').includes(cf.value)
        ) {
          return false;
        }
      }
    }

    return true;
  });

  const allowedAssetIds = new Set(filteredStations.map((s) => s.id_activo));

  const filteredAudits = audits.filter((au) => {
    if (!allowedAssetIds.has(au.id_activo)) return false;
    if (!isDateWithinWindow(au.fecha, dateWindow)) return false;
    if (filters.shift !== 'ALL' && !matchesShift(au.turno, filters.shift)) return false;
    if (cf?.dimension === 'SHIFT' && !matchesShift(au.turno, cf.value)) return false;
    if (cf?.dimension === 'AUDITOR' && normalizeText(au.auditor) !== normalizeText(cf.value)) {
      return false;
    }
    if (cf?.dimension === 'DATE' && !String(au.fecha || '').slice(0, 10).includes(cf.value)) {
      return false;
    }
    if (cf?.dimension === 'AREA' && normalizeText(au.area) !== normalizeText(cf.value)) {
      return false;
    }
    return true;
  });

  const filteredTickets = ctx.rawTickets.filter((tk) => {
    if (allowedAssetIds.size > 0 && !allowedAssetIds.has(tk.id_activo)) return false;
    if (
      ['CRITICA', 'ALTA', 'MEDIA', 'BAJA'].includes(filters.status) &&
      String(tk.prioridad || '').toUpperCase() !== filters.status
    ) {
      return false;
    }
    if (cf?.dimension === 'CAUSE' && normalizeText(resolveCauseLabel(tk)) !== normalizeText(cf.value)) {
      return false;
    }
    if ((dateWindow.from || dateWindow.to) && tk.fecha_creacion) {
      if (!isDateWithinWindow(tk.fecha_creacion, dateWindow)) return false;
    }
    return true;
  });

  // Tabla resumen por Área / Cuadrante
  const areaMap = new Map<string, AreaSummaryRow>();
  for (const st of filteredStations) {
    const key = st.area || 'General';
    const curr = areaMap.get(key) || {
      area: key,
      planta: st.planta || 'Planta Principal',
      totalStations: 0,
      inNorm: 0,
      warning: 0,
      failed: 0,
      compliancePct: 0,
      auditsCount: 0,
      auditFails: 0,
      openCapas: 0,
    };
    curr.totalStations += 1;
    if (st.estado_auditoria === 'CUMPLE') curr.inNorm += 1;
    else if (st.estado_auditoria === 'POR_VENCER' || st.estado_auditoria === 'SIN_AUDITORIA') {
      curr.warning += 1;
    } else {
      curr.failed += 1;
    }
    curr.openCapas += Number(st.tickets_abiertos || 0);
    areaMap.set(key, curr);
  }
  for (const au of filteredAudits) {
    const key = au.area || 'General';
    const curr = areaMap.get(key);
    if (curr) {
      curr.auditsCount += 1;
      if (au.dictamen !== 'CUMPLE') curr.auditFails += 1;
    }
  }
  const areaSummary = Array.from(areaMap.values())
    .map((row) => ({
      ...row,
      compliancePct:
        row.totalStations > 0 ? Math.round((row.inNorm / row.totalStations) * 100) : 0,
    }))
    .sort((a, b) => a.compliancePct - b.compliancePct || b.failed - a.failed);

  return {
    stations: filteredStations,
    audits: filteredAudits,
    tickets: filteredTickets,
    areaSummary,
  };
}

export function buildAppliedFilterChips(
  filters: ExecutiveAnalyticsFilters,
  ctx: {
    plants: WorkspacePlantCatalogItem[];
    areas: WorkspaceAreaCatalogItem[];
    orgNodes: OrgHierarchyNodeDto[];
    orgLevelLabels?: OrgHierarchyLevelLabelsConfig;
    workTeams: TenantWorkTeamDto[];
  }
): AppliedFilterChip[] {
  const chips: AppliedFilterChip[] = [];

  if (filters.datePreset !== 'ALL') {
    const dateLabel =
      filters.datePreset === 'CUSTOM'
        ? `Fechas: ${filters.dateFrom || 'Inicio'} → ${filters.dateTo || 'Hoy'}`
        : `Período: ${DATE_PRESET_LABELS[filters.datePreset]}`;
    chips.push({
      key: 'date',
      label: dateLabel,
      onClear: () => ({ ...filters, datePreset: 'ALL', dateFrom: '', dateTo: '' }),
    });
  }

  if (filters.plantId !== 'ALL') {
    const pl = ctx.plants.find((p) => p.id_planta === filters.plantId);
    chips.push({
      key: 'plant',
      label: `${ctx.orgLevelLabels?.level_1 || 'Planta'}: ${pl?.nombre_planta || filters.plantId}`,
      onClear: () => ({ ...filters, plantId: 'ALL', areaId: 'ALL', orgLevels: {} }),
    });
  }

  for (const [depthKey, nodeId] of Object.entries(filters.orgLevels)) {
    if (!nodeId || nodeId === 'ALL') continue;
    const depth = Number(depthKey);
    const node = ctx.orgNodes.find((n) => n.node_id === nodeId);
    const levelLabels: Record<number, string> = {
      1: ctx.orgLevelLabels?.level_1 || 'Planta',
      2: ctx.orgLevelLabels?.level_2 || 'Nave',
      3: ctx.orgLevelLabels?.level_3 || 'Cuadrante',
      4: ctx.orgLevelLabels?.level_4 || 'Línea',
      5: ctx.orgLevelLabels?.level_5 || 'Estación',
    };
    chips.push({
      key: `org-${depth}`,
      label: `${levelLabels[depth] || `Nivel ${depth}`}: ${node?.nombre || nodeId}`,
      onClear: () => {
        const nextLevels: Record<number, string> = {};
        for (const [k, v] of Object.entries(filters.orgLevels)) {
          if (Number(k) < depth) nextLevels[Number(k)] = v;
        }
        return { ...filters, orgLevels: nextLevels };
      },
    });
  }

  if (filters.areaId !== 'ALL') {
    const ar = ctx.areas.find((a) => a.id_area === filters.areaId);
    chips.push({
      key: 'area',
      label: `Área: ${ar?.nombre_area || filters.areaId}`,
      onClear: () => ({ ...filters, areaId: 'ALL' }),
    });
  }

  if (filters.shift !== 'ALL') {
    chips.push({
      key: 'shift',
      label: `Turno: ${filters.shift}`,
      onClear: () => ({ ...filters, shift: 'ALL' }),
    });
  }

  if (filters.team !== 'ALL') {
    const tm = ctx.workTeams.find((t) => t.team_id === filters.team);
    chips.push({
      key: 'team',
      label: `Equipo: ${tm?.nombre || filters.team}`,
      onClear: () => ({ ...filters, team: 'ALL' }),
    });
  }

  if (filters.status !== 'ALL') {
    chips.push({
      key: 'status',
      label: `Estado: ${STATUS_LABEL_ES[filters.status] || filters.status}`,
      onClear: () => ({ ...filters, status: 'ALL' }),
    });
  }

  if (filters.protocol !== 'ALL') {
    chips.push({
      key: 'protocol',
      label: `Norma: ${filters.protocol}`,
      onClear: () => ({ ...filters, protocol: 'ALL' }),
    });
  }

  if (filters.searchQuery.trim()) {
    chips.push({
      key: 'search',
      label: `Búsqueda: "${filters.searchQuery.trim()}"`,
      onClear: () => ({ ...filters, searchQuery: '' }),
    });
  }

  if (filters.crossFilter) {
    chips.push({
      key: 'cross',
      label: `Filtro de gráfica: ${filters.crossFilter.label}`,
      isCrossFilter: true,
      onClear: () => ({ ...filters, crossFilter: null }),
    });
  }

  return chips;
}

export function buildAutomaticInsights(
  dataset: FilteredExecutiveDataset,
  goalPct: number = 95
): string[] {
  const insights: string[] = [];
  const total = dataset.stations.length;
  const inNorm = dataset.stations.filter((s) => s.estado_auditoria === 'CUMPLE').length;
  const failed = dataset.stations.filter(
    (s) => s.estado_auditoria === 'FALLA' || s.estado_auditoria === 'VENCIDO'
  ).length;
  const pct = total > 0 ? Math.round((inNorm / total) * 100) : 0;

  if (total === 0) {
    return ['No existen estaciones que coincidan con la combinación de filtros actual.'];
  }

  if (pct >= goalPct) {
    insights.push(
      `Cumplimiento operativo sólido en ${pct}% (${inNorm} de ${total} estaciones), por encima de la meta normativa del ${goalPct}%.`
    );
  } else {
    insights.push(
      `El cumplimiento actual se ubica en ${pct}% (${inNorm} de ${total} estaciones), ${goalPct - pct} puntos porcentuales por debajo de la meta (${goalPct}%).`
    );
  }

  const worstArea = dataset.areaSummary.find((a) => a.failed > 0 || a.auditFails > 0);
  if (worstArea) {
    insights.push(
      `Mayor foco de atención en "${worstArea.area}" (${worstArea.compliancePct}% en norma, ${worstArea.failed} estaciones en falla/vencidas y ${worstArea.auditFails} hallazgos recientes).`
    );
  } else if (dataset.areaSummary.length > 0) {
    insights.push(
      `Todas las áreas filtradas (${dataset.areaSummary.length}) operan sin fallas críticas activas.`
    );
  }

  const openTickets = dataset.tickets.filter((t) => t.estado !== 'CERRADO');
  if (openTickets.length > 0) {
    const causeCount = new Map<string, number>();
    for (const tk of openTickets) {
      const c = resolveCauseLabel(tk);
      causeCount.set(c, (causeCount.get(c) || 0) + 1);
    }
    const topCause = Array.from(causeCount.entries()).sort((a, b) => b[1] - a[1])[0];
    insights.push(
      `Existen ${openTickets.length} acciones correctivas abiertas; la causa predominante es "${topCause?.[0] || 'Hallazgo operativo'}" (${topCause?.[1] || 0} casos).`
    );
  } else if (failed === 0) {
    insights.push('Cero acciones correctivas abiertas en el alcance filtrado.');
  }

  return insights;
}
