import type {
  AssetSequenceScopeConfigDto,
  BiDatasetKey,
  BiDimensionKey,
  BiHeatmapMatrixCell,
  BiMetricKey,
  BiQueryExecutionRequest,
  BiQueryExecutionResult,
  CorporateRole,
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  OrgHierarchyTreeNode,
  PlaneScope,
  PlantShiftDto,
  StandardPackCode,
} from '../contracts/sharedDomain';
import { canSaasRolePerform, isControlPlaneRole } from './SaasOrchestrationService';

/**
 * ============================================================================
 * 🏛️ ORG & BI ORCHESTRATION SERVICE — OLA 5 SPRINT 2
 * ============================================================================
 * Servicio isomórfico puro (cero `any`, cero dependencias Node):
 * 1. Jerarquía organizacional dinámica de hasta 5 niveles (recursiva y libre de ciclos).
 * 2. Generador de folios por sede/nodo: SEQUENTIAL (GDL-ESD-0001) y ALPHANUM_RANDOM (GDL-8F2A).
 * 3. Validación de turnos enriquecidos con responsable, correo, celular/WhatsApp y extensión.
 * 4. Motor analítico Self-Service BI 360° (Mapas de Calor matriciales, KPIs, series, pivots)
 *    con permisos por rol/plano y propagación multi-estándar (`standard_pack_code`).
 */

export const STANDARD_PACK_CATALOG: ReadonlyArray<{
  code: StandardPackCode;
  label: string;
  description: string;
  readyStatus: 'ACTIVE' | 'WAVE6_PLUG_READY';
}> = [
  {
    code: 'ANSI_ESD_S2020',
    label: 'ANSI/ESD S20.20 (Control Electrostático)',
    description: 'Estándar principal activo para auditorías EPA, CAPA, RAG y RUL/MTBF.',
    readyStatus: 'ACTIVE',
  },
  {
    code: 'LPA_LAYERED_AUDIT',
    label: 'LPA — Layered Process Audits (Auditorías por Capas)',
    description: 'Enchufe estructural listo para escalamiento multi-capa en Ola 6.',
    readyStatus: 'WAVE6_PLUG_READY',
  },
  {
    code: 'ISO_9001_IATF',
    label: 'ISO 9001 / IATF 16949 (Calidad Automotriz)',
    description: 'Soporte estructural para protocolos de manufactura automotriz.',
    readyStatus: 'WAVE6_PLUG_READY',
  },
  {
    code: 'CUSTOM_INDUSTRIAL',
    label: 'Estándar Industrial Personalizado',
    description: 'Protocolos corporativos privados aislados por Tenant (FORCE RLS).',
    readyStatus: 'WAVE6_PLUG_READY',
  },
];

export const DEFAULT_ORG_LEVEL_LABELS: OrgHierarchyLevelLabelsConfig = {
  level_1: 'Planta / Sede',
  level_2: 'Nave / Edificio',
  level_3: 'Línea / Proyecto',
  level_4: 'Celda / Zona EPA',
  level_5: 'Estación / Equipo',
};

const VALID_STANDARD_PACKS = new Set<string>(STANDARD_PACK_CATALOG.map((p) => p.code));

export function normalizeStandardPackCode(raw?: string | null): StandardPackCode {
  const upper = String(raw || '').trim().toUpperCase();
  if (VALID_STANDARD_PACKS.has(upper)) {
    return upper as StandardPackCode;
  }
  return 'ANSI_ESD_S2020';
}

export function getOrgLevelLabel(
  labels: OrgHierarchyLevelLabelsConfig,
  depth: number
): string {
  switch (depth) {
    case 1:
      return labels.level_1 || DEFAULT_ORG_LEVEL_LABELS.level_1;
    case 2:
      return labels.level_2 || DEFAULT_ORG_LEVEL_LABELS.level_2;
    case 3:
      return labels.level_3 || DEFAULT_ORG_LEVEL_LABELS.level_3;
    case 4:
      return labels.level_4 || DEFAULT_ORG_LEVEL_LABELS.level_4;
    case 5:
      return labels.level_5 || DEFAULT_ORG_LEVEL_LABELS.level_5;
    default:
      return `Nivel ${depth}`;
  }
}

export function computeOrgMaterializedPath(
  node: Pick<OrgHierarchyNodeDto, 'node_id' | 'parent_node_id' | 'codigo_unico'>,
  allNodes: readonly Pick<OrgHierarchyNodeDto, 'node_id' | 'parent_node_id' | 'codigo_unico'>[]
): string {
  const byId = new Map(allNodes.map((n) => [n.node_id, n]));
  const segments: string[] = [];
  const visited = new Set<string>();
  let current: Pick<OrgHierarchyNodeDto, 'node_id' | 'parent_node_id' | 'codigo_unico'> | undefined = node;

  while (current && !visited.has(current.node_id) && segments.length < 12) {
    visited.add(current.node_id);
    segments.unshift(String(current.codigo_unico || current.node_id).trim().toUpperCase());
    current = current.parent_node_id ? byId.get(current.parent_node_id) : undefined;
  }
  return `/${segments.join('/')}`;
}

export function buildOrgHierarchyTree(nodes: readonly OrgHierarchyNodeDto[]): OrgHierarchyTreeNode[] {
  const map = new Map<string, OrgHierarchyTreeNode>();
  for (const n of nodes) {
    map.set(n.node_id, {
      ...n,
      path_materialized: n.path_materialized || computeOrgMaterializedPath(n, nodes),
      children: [],
    });
  }

  const roots: OrgHierarchyTreeNode[] = [];
  for (const item of map.values()) {
    if (item.parent_node_id && item.parent_node_id !== item.node_id && map.has(item.parent_node_id)) {
      map.get(item.parent_node_id)!.children.push(item);
    } else {
      roots.push(item);
    }
  }

  const sortRecursive = (list: OrgHierarchyTreeNode[]) => {
    list.sort((a, b) => a.level_depth - b.level_depth || a.nombre.localeCompare(b.nombre));
    for (const child of list) sortRecursive(child.children);
  };
  sortRecursive(roots);
  return roots;
}

const SAFE_ALPHANUM_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function deterministicHashStep(seed: string, attempt: number): string {
  let h1 = 0x811c9dc5 ^ attempt;
  for (let i = 0; i < seed.length; i++) {
    h1 ^= seed.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  let out = '';
  let state = (h1 >>> 0) || 1337;
  for (let i = 0; i < 10; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out += SAFE_ALPHANUM_ALPHABET[state % SAFE_ALPHANUM_ALPHABET.length];
  }
  return out;
}

/**
 * Genera el siguiente ID de activo para una sede o nodo específico.
 * - SEQUENTIAL: `GDL-ESD-0001` (nunca colisiona aunque existan registros manuales).
 * - ALPHANUM_RANDOM: `GDL-8F2A` (alfanumérico no secuencial sin caracteres ambiguos O/0/I/1).
 */
export function generateScopedAssetId(
  scope: Pick<AssetSequenceScopeConfigDto, 'id_mode' | 'prefix' | 'padding_digits' | 'ultimo_consecutivo' | 'random_length'>,
  existingAssetIds: readonly string[],
  entropySeed?: string
): { nextId: string; nextCounter: number } {
  const existingSet = new Set(existingAssetIds.map((id) => String(id || '').trim().toUpperCase()));
  const rawPrefix = String(scope.prefix || 'ESD-').trim().toUpperCase();
  const normalizedPrefix = rawPrefix.endsWith('-') ? rawPrefix : `${rawPrefix}-`;

  if (scope.id_mode === 'ALPHANUM_RANDOM') {
    const length = Math.max(4, Math.min(8, Number(scope.random_length || 4)));
    const baseSeed = entropySeed || `${normalizedPrefix}|${existingSet.size}|${Date.now()}`;
    for (let attempt = 0; attempt < 500; attempt++) {
      const token = deterministicHashStep(baseSeed, attempt).slice(0, length);
      const candidate = `${normalizedPrefix}${token}`;
      if (!existingSet.has(candidate)) {
        return { nextId: candidate, nextCounter: Math.max(0, Number(scope.ultimo_consecutivo || 0)) + 1 };
      }
    }
    throw new Error('No fue posible generar un folio alfanumérico único tras 500 intentos.');
  }

  const padding = Math.max(3, Math.min(8, Number(scope.padding_digits || 4)));
  let maxExisting = Math.max(0, Number(scope.ultimo_consecutivo || 0));
  const escapedPrefix = normalizedPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const seqRegex = new RegExp(`^${escapedPrefix}(\\d+)$`);

  for (const id of existingSet) {
    const match = id.match(seqRegex);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxExisting) {
        maxExisting = n;
      }
    }
  }

  let candidateNum = maxExisting + 1;
  let candidateId = `${normalizedPrefix}${String(candidateNum).padStart(padding, '0')}`;
  while (existingSet.has(candidateId)) {
    candidateNum += 1;
    candidateId = `${normalizedPrefix}${String(candidateNum).padStart(padding, '0')}`;
  }
  return { nextId: candidateId, nextCounter: candidateNum };
}

export function collectOrgSubtreeNodeIds(
  nodes: readonly OrgHierarchyNodeDto[],
  rootNodeId: string | null | undefined
): Set<string> | null {
  const cleanRoot = String(rootNodeId || '').trim();
  if (!cleanRoot || cleanRoot === 'ALL' || cleanRoot === 'TODOS') return null;
  const ids = new Set<string>([cleanRoot]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const node of nodes) {
      if (node.parent_node_id && ids.has(node.parent_node_id) && !ids.has(node.node_id)) {
        ids.add(node.node_id);
        expanded = true;
      }
    }
  }
  return ids;
}

export function validateShiftContactPayload(
  shift: Pick<PlantShiftDto, 'responsable_email' | 'responsable_telefono' | 'responsable_extension'>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const email = String(shift.responsable_email || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push('El correo del responsable de turno no tiene un formato válido.');
  }
  const phone = String(shift.responsable_telefono || '').trim();
  if (phone && !/^[+\d()\s-]{7,22}$/.test(phone)) {
    errors.push('El celular/WhatsApp debe tener entre 7 y 22 caracteres numéricos válidos.');
  }
  const ext = String(shift.responsable_extension || '').trim();
  if (ext && !/^[\dA-Za-z-]{1,10}$/.test(ext)) {
    errors.push('La extensión telefónica debe tener máximo 10 caracteres.');
  }
  return { valid: errors.length === 0, errors };
}

export const TENANT_BI_DATASETS: ReadonlyArray<BiDatasetKey> = [
  'AUDITS',
  'CAPA',
  'RUL_MTBF',
  'RTLS',
];

/**
 * Aplica gobernanza RBAC sobre las fuentes de datos disponibles en el Self-Service BI Canvas.
 */
export function resolveAllowedBiDatasetsForRole(
  role: CorporateRole | string | null | undefined,
  planeScope: PlaneScope
): BiDatasetKey[] {
  if (planeScope === 'TENANT') {
    return [...TENANT_BI_DATASETS];
  }
  if (!isControlPlaneRole(role)) {
    return [];
  }
  const allowed: BiDatasetKey[] = [];
  if (canSaasRolePerform(role, 'RADAR_B2B') || canSaasRolePerform(role, 'CORPORATE_FINANCE_DEMAND')) {
    allowed.push('COMMERCIAL_RADAR');
  }
  if (canSaasRolePerform(role, 'UX_FRICTION_ANALYTICS')) {
    allowed.push('UX_FRICTION');
  }
  if (canSaasRolePerform(role, 'STAFF_PODS_ADMIN')) {
    // SAAS_OWNER puede inspeccionar además los datasets operativos de su tenant activo
    allowed.push('AUDITS', 'CAPA', 'RUL_MTBF', 'RTLS');
  }
  return Array.from(new Set(allowed));
}

export interface BiFlatDataRecord {
  org_node: string;
  shift: string;
  asset_category: string;
  severity: string;
  component: string;
  plant: string;
  standard_pack: StandardPackCode;
  passed?: boolean;
  failed?: boolean;
  cycle_minutes?: number;
  mtbf_days?: number;
  weight?: number;
}

function readDimensionValue(record: BiFlatDataRecord, dim: BiDimensionKey): string {
  switch (dim) {
    case 'ORG_NODE':
      return record.org_node || 'Sin Nodo';
    case 'SHIFT':
      return record.shift || 'Sin Turno';
    case 'ASSET_CATEGORY':
      return record.asset_category || 'General';
    case 'SEVERITY':
      return record.severity || 'MEDIA';
    case 'COMPONENT':
      return record.component || 'N/A';
    case 'PLANT':
      return record.plant || 'Global';
    case 'STANDARD_PACK':
      return record.standard_pack || 'ANSI_ESD_S2020';
  }
}

const METRIC_META: Record<BiMetricKey, { label: string; unit: string }> = {
  COUNT: { label: 'Conteo de Eventos', unit: '' },
  AVG_CYCLE_MIN: { label: 'Ciclo Promedio', unit: 'min' },
  COMPLIANCE_PCT: { label: '% Cumplimiento', unit: '%' },
  MTBF_DAYS: { label: 'MTBF Promedio', unit: 'días' },
  FAILURE_RATE_PCT: { label: 'Tasa de Falla', unit: '%' },
};

function aggregateMetricBucket(bucket: readonly BiFlatDataRecord[], metric: BiMetricKey): number {
  if (bucket.length === 0) return 0;
  switch (metric) {
    case 'COUNT':
      return bucket.reduce((acc, r) => acc + (typeof r.weight === 'number' ? r.weight : 1), 0);
    case 'AVG_CYCLE_MIN': {
      const vals = bucket.map((r) => Number(r.cycle_minutes ?? 0));
      return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
    }
    case 'COMPLIANCE_PCT': {
      const passedCount = bucket.filter((r) => r.passed === true || r.failed === false).length;
      return Number(((passedCount / bucket.length) * 100).toFixed(1));
    }
    case 'MTBF_DAYS': {
      const vals = bucket.map((r) => Number(r.mtbf_days ?? 0)).filter((v) => v > 0);
      if (vals.length === 0) return 0;
      return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
    }
    case 'FAILURE_RATE_PCT': {
      const failedCount = bucket.filter((r) => r.failed === true || r.passed === false).length;
      return Number(((failedCount / bucket.length) * 100).toFixed(1));
    }
  }
}

/**
 * Motor analítico matricial para el Self-Service BI Canvas (Mapas de Calor, Series, Tablas Dinámicas).
 */
export function computeBiPivotMatrix(
  records: readonly BiFlatDataRecord[],
  request: BiQueryExecutionRequest
): BiQueryExecutionResult {
  const packFilter = request.standard_pack_filter || 'ALL';
  const filtered =
    packFilter === 'ALL'
      ? records
      : records.filter((r) => normalizeStandardPackCode(r.standard_pack) === packFilter);

  const meta = METRIC_META[request.metric] || METRIC_META.COUNT;
  const colDim = request.col_dimension || null;

  const rowKeySet = new Set<string>();
  const colKeySet = new Set<string>();
  const cellBuckets = new Map<string, BiFlatDataRecord[]>();
  const rowBuckets = new Map<string, BiFlatDataRecord[]>();

  for (const rec of filtered) {
    const rKey = readDimensionValue(rec, request.row_dimension);
    const cKey = colDim ? readDimensionValue(rec, colDim) : 'TOTAL';
    rowKeySet.add(rKey);
    colKeySet.add(cKey);

    const cellKey = `${rKey}\u0000${cKey}`;
    if (!cellBuckets.has(cellKey)) cellBuckets.set(cellKey, []);
    cellBuckets.get(cellKey)!.push(rec);

    if (!rowBuckets.has(rKey)) rowBuckets.set(rKey, []);
    rowBuckets.get(rKey)!.push(rec);
  }

  const rowKeys = Array.from(rowKeySet).sort((a, b) => a.localeCompare(b));
  const colKeys = Array.from(colKeySet).sort((a, b) => a.localeCompare(b));

  const rawCells: Array<{ row_key: string; col_key: string; value: number; count: number }> = [];
  let maxVal = 0;

  for (const rKey of rowKeys) {
    for (const cKey of colKeys) {
      const bucket = cellBuckets.get(`${rKey}\u0000${cKey}`) || [];
      const value = aggregateMetricBucket(bucket, request.metric);
      if (value > maxVal) maxVal = value;
      rawCells.push({ row_key: rKey, col_key: cKey, value, count: bucket.length });
    }
  }

  const cells: BiHeatmapMatrixCell[] = rawCells.map((c) => ({
    ...c,
    intensity: maxVal > 0 ? Number((c.value / maxVal).toFixed(2)) : 0,
  }));

  const series = rowKeys
    .map((rKey) => {
      const bucket = rowBuckets.get(rKey) || [];
      return {
        label: rKey,
        value: aggregateMetricBucket(bucket, request.metric),
        count: bucket.length,
      };
    })
    .sort((a, b) => b.value - a.value);

  return {
    success: true,
    dataset: request.dataset,
    metric: request.metric,
    metric_label: meta.label,
    unit: meta.unit,
    total_records: filtered.length,
    summary_value: aggregateMetricBucket(filtered, request.metric),
    row_keys: rowKeys,
    col_keys: colKeys,
    cells,
    series,
  };
}
