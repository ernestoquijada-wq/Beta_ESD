import type {
  OrgHierarchyNodeDto,
  PlantShiftDto,
  TenantWorkTeamDto,
  WorkspaceAreaCatalogItem,
} from '../../core/types/domain';

function normalizeKey(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function isSpecificPlant(plantId?: string | null): boolean {
  const clean = String(plantId || '').trim().toUpperCase();
  return Boolean(clean && clean !== 'ALL' && clean !== 'GLOBAL' && clean !== 'TODAS');
}

/**
 * Filtra los turnos por planta seleccionada (cuando aplica) y elimina duplicados
 * por código/nombre de turno para que jamás aparezcan "T1 · Matutino" repetidos.
 */
export function resolveUniquePlantShifts(
  shifts: readonly PlantShiftDto[],
  plantId?: string | null
): PlantShiftDto[] {
  const active = shifts.filter((s) => s.activo !== false);
  const scoped = isSpecificPlant(plantId)
    ? active.filter((s) => s.id_planta === plantId)
    : active;
  const source = scoped.length > 0 ? scoped : active;

  const sorted = [...source].sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
  const seen = new Set<string>();
  const unique: PlantShiftDto[] = [];

  for (const sh of sorted) {
    const codeKey = normalizeKey(sh.codigo_turno);
    const nameKey = normalizeKey(sh.nombre_turno);
    const dedupeKey = codeKey || nameKey || sh.id_turno;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    unique.push(sh);
  }

  return unique;
}

/**
 * Construye opciones únicas de filtro de turno (para barras de analítica y filtros)
 * evitando mezclar "Matutino (T1)" con "Matutino".
 */
export function resolveUniqueShiftFilterOptions(
  shifts: readonly PlantShiftDto[],
  plantId?: string | null
): Array<{ value: string; label: string }> {
  const uniqueShifts = resolveUniquePlantShifts(shifts, plantId);
  if (uniqueShifts.length > 0) {
    return uniqueShifts.map((s) => {
      const label = s.codigo_turno
        ? `${s.nombre_turno} (${s.codigo_turno})`
        : s.nombre_turno;
      return { value: s.nombre_turno || label, label };
    });
  }
  return [
    { value: 'Matutino', label: 'Matutino' },
    { value: 'Vespertino', label: 'Vespertino' },
    { value: 'Nocturno', label: 'Nocturno' },
  ];
}

/**
 * Filtra áreas por planta seleccionada y elimina duplicados por ID o nombre en la misma planta.
 */
export function resolveUniqueScopedAreas(
  areas: readonly WorkspaceAreaCatalogItem[],
  plantId?: string | null
): WorkspaceAreaCatalogItem[] {
  const scoped = isSpecificPlant(plantId)
    ? areas.filter((a) => a.id_planta === plantId)
    : areas;
  const seenIds = new Set<string>();
  const seenPlantName = new Set<string>();
  const unique: WorkspaceAreaCatalogItem[] = [];

  for (const ar of scoped) {
    const pNameKey = `${normalizeKey(ar.id_planta)}::${normalizeKey(ar.nombre_area)}`;
    if (seenIds.has(ar.id_area) || seenPlantName.has(pNameKey)) continue;
    seenIds.add(ar.id_area);
    seenPlantName.add(pNameKey);
    unique.push(ar);
  }

  return unique;
}

/**
 * Filtra nodos jerárquicos por planta seleccionada y elimina duplicados por ID o ruta.
 */
export function resolveUniqueScopedOrgNodes(
  orgNodes: readonly OrgHierarchyNodeDto[],
  plantId?: string | null
): OrgHierarchyNodeDto[] {
  const scoped = isSpecificPlant(plantId)
    ? orgNodes.filter((n) => !n.id_planta_ref || n.id_planta_ref === plantId)
    : orgNodes;
  const seenIds = new Set<string>();
  const seenPaths = new Set<string>();
  const unique: OrgHierarchyNodeDto[] = [];

  for (const node of scoped) {
    const pathKey = normalizeKey(node.path_materialized || `${node.level_depth}::${node.nombre}`);
    if (seenIds.has(node.node_id) || (pathKey && seenPaths.has(pathKey))) continue;
    seenIds.add(node.node_id);
    if (pathKey) seenPaths.add(pathKey);
    unique.push(node);
  }

  return unique;
}

/**
 * Deduplica equipos de trabajo activos por ID y nombre normalizado,
 * priorizando los asignados a la planta seleccionada cuando aplica.
 */
export function resolveUniqueWorkTeams(
  teams: readonly TenantWorkTeamDto[],
  plantId?: string | null
): TenantWorkTeamDto[] {
  const active = teams.filter((t) => t.activo !== false);
  const scoped = isSpecificPlant(plantId)
    ? active.filter(
        (t) =>
          t.cover_all_plant ||
          !t.assigned_plant_ids?.length ||
          t.assigned_plant_ids.includes(plantId!)
      )
    : active;
  const source = scoped.length > 0 ? scoped : active;
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const unique: TenantWorkTeamDto[] = [];

  for (const tm of source) {
    const nameKey = normalizeKey(tm.nombre);
    if (seenIds.has(tm.team_id) || (nameKey && seenNames.has(nameKey))) continue;
    seenIds.add(tm.team_id);
    if (nameKey) seenNames.add(nameKey);
    unique.push(tm);
  }

  return unique;
}
