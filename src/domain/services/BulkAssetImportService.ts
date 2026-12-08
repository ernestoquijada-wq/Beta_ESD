import type {
  BulkAssetImportRowInput,
  BulkAssetPreviewRowDto,
  CustomFieldDefinitionDto,
  GroupAuditScheduleDto,
  OrgHierarchyNodeDto,
  QualityProtocolPayload,
  TopologyLevelSpecDto,
} from '../contracts/sharedDomain';
import { TOPOLOGY_PRESET_LEVELS } from './EnterpriseIamOrgService';

export interface BulkAssetTemplateColumn {
  key: string;
  header: string;
  kind: 'core' | 'level' | 'custom';
  depth?: number;
  required?: boolean;
  customKey?: string;
}

export interface BulkAssetWorksheetSpec {
  name: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function resolveActiveLevels(levels?: TopologyLevelSpecDto[]): TopologyLevelSpecDto[] {
  if (levels && levels.length >= 2) {
    return [...levels].sort((a, b) => a.depth - b.depth);
  }
  return TOPOLOGY_PRESET_LEVELS.INDUSTRIAL_5;
}

function resolveAssetCustomFields(
  customFieldDefs?: CustomFieldDefinitionDto[]
): CustomFieldDefinitionDto[] {
  return (customFieldDefs || []).filter(
    (f) => f.activo !== false && (f.entity_scope === 'ASSET' || f.entity_scope === 'BOTH')
  );
}

/**
 * Construye dinámicamente las columnas de la plantilla Excel/CSV según los 2..10 niveles
 * configurados por la empresa más los campos base del activo y atributos personalizados.
 */
export function buildBulkAssetTemplateColumns(
  levels?: TopologyLevelSpecDto[],
  customFieldDefs?: CustomFieldDefinitionDto[]
): BulkAssetTemplateColumn[] {
  const activeLevels = resolveActiveLevels(levels);
  const customFields = resolveAssetCustomFields(customFieldDefs);

  const cols: BulkAssetTemplateColumn[] = [
    { key: 'id_activo', header: 'ID Activo (Opcional = Auto)', kind: 'core' },
    ...activeLevels.map((lvl) => ({
      key: `level_${lvl.depth}`,
      header: `N${lvl.depth}: ${lvl.label}`,
      kind: 'level' as const,
      depth: lvl.depth,
      required: lvl.depth === 1,
    })),
    { key: 'descripcion', header: 'Descripción *', kind: 'core', required: true },
    { key: 'tipo_activo', header: 'Categoría ESD', kind: 'core' },
    { key: 'protocolo', header: 'Protocolo / Checklist', kind: 'core' },
    { key: 'frecuencia_dias', header: 'Frecuencia (días)', kind: 'core' },
    { key: 'estado', header: 'Estado', kind: 'core' },
    { key: 'standard_pack_code', header: 'Estándar', kind: 'core' },
    { key: 'coord_x', header: 'Coord X', kind: 'core' },
    { key: 'coord_y', header: 'Coord Y', kind: 'core' },
    ...customFields.map((cf) => ({
      key: `custom_${cf.field_key}`,
      header: cf.required ? `${cf.label} *` : cf.label,
      kind: 'custom' as const,
      customKey: cf.field_key,
      required: cf.required,
    })),
  ];

  return cols;
}

function buildExampleLevelChain(
  activeLevels: TopologyLevelSpecDto[],
  orgNodes: OrgHierarchyNodeDto[]
): string[] {
  const byId = new Map(orgNodes.map((n) => [n.node_id, n]));
  const anchorDepths = new Set(activeLevels.filter((l) => l.anchor_assets).map((l) => l.depth));
  const candidate =
    orgNodes.find((n) => n.activo !== false && anchorDepths.has(n.level_depth)) ||
    orgNodes.find((n) => n.activo !== false) ||
    null;

  const byDepth = new Map<number, string>();
  if (candidate) {
    let cur: OrgHierarchyNodeDto | undefined = candidate;
    let guard = 0;
    while (cur && guard < 12) {
      byDepth.set(cur.level_depth, cur.codigo_unico || cur.nombre);
      cur = cur.parent_node_id ? byId.get(cur.parent_node_id) : undefined;
      guard++;
    }
  }
  return activeLevels.map((lvl, idx) => byDepth.get(lvl.depth) || (idx === 0 ? 'AZT-01' : ''));
}

/**
 * Construye las 3 hojas de la Plantilla Inteligente Excel (.xlsx):
 * 1) Activos (columnas dinámicas + fila de ejemplo real)
 * 2) Catálogo_Ubicaciones (árbol jerárquico actual de la empresa)
 * 3) Protocolos_y_Planes (checklists y planes de auditoría activos)
 */
export function buildBulkAssetTemplateSheets(params: {
  levels?: TopologyLevelSpecDto[];
  orgNodes?: OrgHierarchyNodeDto[];
  protocols?: QualityProtocolPayload[];
  schedules?: GroupAuditScheduleDto[];
  customFieldDefs?: CustomFieldDefinitionDto[];
}): BulkAssetWorksheetSpec[] {
  const activeLevels = resolveActiveLevels(params.levels);
  const orgNodes = params.orgNodes || [];
  const protocols = params.protocols || [];
  const schedules = (params.schedules || []).filter((s) => s.activo !== false);
  const cols = buildBulkAssetTemplateColumns(activeLevels, params.customFieldDefs);
  const exampleLevels = buildExampleLevelChain(activeLevels, orgNodes);
  const firstProtocol = protocols[0];

  const exampleRow: Array<string | number> = cols.map((col) => {
    if (col.kind === 'level' && col.depth !== undefined) {
      return exampleLevels[col.depth - 1] || '';
    }
    switch (col.key) {
      case 'id_activo':
        return '';
      case 'descripcion':
        return 'Banco Pick & Place SMT-05 (Ejemplo)';
      case 'tipo_activo':
        return 'MESA_EPA';
      case 'protocolo':
        return firstProtocol?.id_formulario || '';
      case 'frecuencia_dias':
        return 7;
      case 'estado':
        return 'ACTIVO';
      case 'standard_pack_code':
        return 'ANSI_ESD_S2020';
      case 'coord_x':
        return '';
      case 'coord_y':
        return '';
      default:
        return '';
    }
  });

  const levelSpecMap = new Map(activeLevels.map((l) => [l.depth, l]));
  const locationRows: Array<Array<string | number>> = orgNodes
    .filter((n) => n.activo !== false)
    .sort((a, b) => (a.path_materialized || '').localeCompare(b.path_materialized || ''))
    .map((n) => {
      const spec = levelSpecMap.get(n.level_depth);
      return [
        `Nivel ${n.level_depth}`,
        spec?.label || n.level_type_label,
        n.codigo_unico,
        n.nombre,
        n.path_materialized,
        spec?.anchor_assets ? 'SI (Permite activos)' : 'NO (Solo agrupador)',
      ];
    });

  const protocolRows: Array<Array<string | number>> = [
    ...protocols.map((pr) => [
      'PROTOCOLO',
      pr.id_formulario || '',
      pr.nombre_formulario,
      pr.frecuencia_dias ? `Cada ${pr.frecuencia_dias} días` : 'Según plan',
      'Usar ID o Nombre en columna Protocolo / Checklist',
    ]),
    ...schedules.map((sch) => [
      sch.plan_type === 'AUDITORIA' ? 'PLAN AUDITORÍA' : 'PLAN VERIFICACIÓN',
      sch.schedule_id,
      sch.nombre,
      sch.checklist_id,
      sch.all_plant ? 'Toda la planta' : (sch.assigned_zone_ids || []).join(', ') || 'Por zona',
    ]),
  ];

  return [
    {
      name: '1. Activos',
      headers: cols.map((c) => c.header),
      rows: [exampleRow],
    },
    {
      name: '2. Catalogo_Ubicaciones',
      headers: ['Nivel', 'Tipo de Nivel', 'Código Corto', 'Nombre', 'Ruta Completa', 'Permite Activos'],
      rows: locationRows.length > 0 ? locationRows : [['Nivel 1', 'Planta', 'AZT-01', 'Planta Principal', '/AZT-01', 'NO']],
    },
    {
      name: '3. Protocolos_y_Planes',
      headers: ['Tipo', 'Código / ID', 'Nombre', 'Checklist / Frecuencia', 'Cobertura / Uso'],
      rows: protocolRows.length > 0 ? protocolRows : [['PROTOCOLO', 'FRM-S2020-DIARIO', 'Verificación Diaria EPA', 'Cada 7 días', 'Estándar S20.20']],
    },
  ];
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildBulkAssetTemplateCsv(params: {
  levels?: TopologyLevelSpecDto[];
  orgNodes?: OrgHierarchyNodeDto[];
  protocols?: QualityProtocolPayload[];
  schedules?: GroupAuditScheduleDto[];
  customFieldDefs?: CustomFieldDefinitionDto[];
}): string {
  const [activosSheet] = buildBulkAssetTemplateSheets(params);
  const lines = [
    activosSheet.headers.map(escapeCsvCell).join(','),
    ...activosSheet.rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\n');
}

/**
 * Mapea una matriz de celdas (de CSV o Excel) a `BulkAssetImportRowInput[]`
 * reconociendo dinámicamente las columnas de 2 a 10 niveles y campos personalizados.
 */
export function mapMatrixToBulkAssetRows(
  matrix: string[][],
  levels?: TopologyLevelSpecDto[],
  customFieldDefs?: CustomFieldDefinitionDto[]
): BulkAssetImportRowInput[] {
  if (!matrix || matrix.length < 2) return [];
  const activeLevels = resolveActiveLevels(levels);
  const customFields = resolveAssetCustomFields(customFieldDefs);
  const rawHeaders = matrix[0].map((h) => String(h || '').trim());
  const normHeaders = rawHeaders.map(normalizeHeaderKey);

  const levelColIndices = new Map<number, number>();
  for (const lvl of activeLevels) {
    const labelNorm = normalizeHeaderKey(lvl.label);
    const codeNorm = normalizeHeaderKey(lvl.code);
    const idx = normHeaders.findIndex(
      (nh) =>
        nh === `n${lvl.depth}` ||
        nh === `nivel_${lvl.depth}` ||
        nh === `level_${lvl.depth}` ||
        nh.startsWith(`n${lvl.depth}_`) ||
        (labelNorm.length >= 3 && (nh === labelNorm || nh.includes(labelNorm))) ||
        (codeNorm.length >= 3 && nh === codeNorm)
    );
    if (idx >= 0) levelColIndices.set(lvl.depth, idx);
  }

  const findCol = (matchers: string[]): number =>
    normHeaders.findIndex((nh) => matchers.some((m) => nh === m || nh.includes(m)));

  const idxId = findCol(['id_activo', 'folio', 'codigo_activo', 'asset_id']);
  const idxDesc = findCol(['descripcion', 'nombre_activo', 'equipo', 'estacion', 'description']);
  const idxCat = findCol(['categoria_esd', 'tipo_activo', 'categoria', 'category']);
  const idxProto = findCol(['protocolo', 'checklist', 'id_formulario']);
  const idxFreq = findCol(['frecuencia', 'frequency', 'dias']);
  const idxEstado = findCol(['estado', 'status']);
  const idxStd = findCol(['estandar', 'norma', 'standard_pack']);
  const idxPath = findCol(['ruta', 'org_node_path', 'path_materialized']);
  const idxX = findCol(['coord_x', 'pos_x', 'x']);
  const idxY = findCol(['coord_y', 'pos_y', 'y']);

  const customColIndices = new Map<string, number>();
  for (const cf of customFields) {
    const kNorm = normalizeHeaderKey(cf.field_key);
    const lNorm = normalizeHeaderKey(cf.label);
    const idx = normHeaders.findIndex((nh) => nh === kNorm || nh === lNorm);
    if (idx >= 0) customColIndices.set(cf.field_key, idx);
  }

  const rows: BulkAssetImportRowInput[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const line = matrix[r] || [];
    if (!line.some((cell) => String(cell || '').trim().length > 0)) continue;

    const read = (idx: number): string => (idx >= 0 ? String(line[idx] || '').trim() : '');
    const levelValues: Record<string, string> = {};
    for (const [depth, colIdx] of levelColIndices.entries()) {
      const val = read(colIdx);
      if (val) levelValues[String(depth)] = val;
    }

    const customAttributes: Record<string, string> = {};
    for (const [fieldKey, colIdx] of customColIndices.entries()) {
      const val = read(colIdx);
      if (val) customAttributes[fieldKey] = val;
    }

    const rawCells: Record<string, string> = {};
    rawHeaders.forEach((h, i) => {
      if (h) rawCells[h] = String(line[i] || '').trim();
    });

    rows.push({
      row_number: r + 1,
      id_activo: read(idxId),
      descripcion: read(idxDesc),
      tipo_activo: read(idxCat),
      level_values: levelValues,
      org_node_path: read(idxPath),
      protocolo: read(idxProto),
      frecuencia_dias: read(idxFreq),
      estado: read(idxEstado),
      standard_pack_code: read(idxStd),
      coord_x: read(idxX),
      coord_y: read(idxY),
      custom_attributes: Object.keys(customAttributes).length > 0 ? customAttributes : undefined,
      raw_cells: rawCells,
    });
  }

  return rows;
}

/**
 * Construye una hoja Excel lista para descarga conteniendo ÚNICAMENTE las filas con error
 * más la columna `Motivo_Error` para que el usuario corrija y vuelva a subir el archivo.
 */
export function buildBulkAssetErrorWorkbookSheets(
  errorRows: BulkAssetPreviewRowDto[],
  levels?: TopologyLevelSpecDto[],
  customFieldDefs?: CustomFieldDefinitionDto[]
): BulkAssetWorksheetSpec[] {
  const cols = buildBulkAssetTemplateColumns(levels, customFieldDefs);
  const headers = [...cols.map((c) => c.header), 'Motivo_Error'];
  const rows: Array<Array<string | number>> = errorRows.map((row) => {
    const raw = row.raw_row || {};
    const cells: Array<string | number> = cols.map((col) => {
      if (col.kind === 'level' && col.depth !== undefined) {
        return raw.level_values?.[String(col.depth)] || '';
      }
      if (col.kind === 'custom' && col.customKey) {
        const val = raw.custom_attributes?.[col.customKey];
        return val !== undefined && val !== null ? String(val) : '';
      }
      switch (col.key) {
        case 'id_activo':
          return raw.id_activo || row.input_id_activo || '';
        case 'descripcion':
          return raw.descripcion || row.descripcion || '';
        case 'tipo_activo':
          return raw.tipo_activo || row.tipo_activo || '';
        case 'protocolo':
          return raw.protocolo || raw.id_formulario_default || '';
        case 'frecuencia_dias':
          return raw.frecuencia_dias !== undefined && raw.frecuencia_dias !== '' ? String(raw.frecuencia_dias) : '';
        case 'estado':
          return raw.estado || '';
        case 'standard_pack_code':
          return raw.standard_pack_code || '';
        case 'coord_x':
          return raw.coord_x !== undefined && raw.coord_x !== '' ? String(raw.coord_x) : '';
        case 'coord_y':
          return raw.coord_y !== undefined && raw.coord_y !== '' ? String(raw.coord_y) : '';
        default:
          return '';
      }
    });
    cells.push((row.errors || []).join(' | ') || 'Error de validación');
    return cells;
  });

  return [
    {
      name: 'Filas_Con_Error',
      headers,
      rows,
    },
  ];
}
