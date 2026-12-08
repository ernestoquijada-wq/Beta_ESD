import type {
  ApprovalGuardedFieldKey,
  BulkUserImportRowInput,
  ModuleId,
  OffboardingReasonCode,
  OrgHierarchyLevelLabelsConfig,
  QrOnboardingGateMode,
  RbacPermissionCode,
  RbacRoleTemplateDto,
  RosterRotationCreatePayload,
  SsoGroupMapping,
  TenantIamUserDto,
  TenantPlaneRole,
  TenantTopologySchemaDto,
  TopologyLevelSpecDto,
  UserScopeAssignmentDto,
} from '../contracts/sharedDomain';

/**
 * ============================================================================
 * 🏛️ ENTERPRISE IAM & POLYMORPHIC ORG SERVICE (ISOMÓRFICO · ZERO `any`)
 * ============================================================================
 * Lógica pura compartida entre Tenant Plane React y API Cloud-Native:
 *  1. Presets y validación de Topología Polimórfica (2..N niveles).
 *  2. Plantillas RBAC Multi-Planta + precedencia explícita sobre SSO global.
 *  3. Parser CSV / TSV / XLSX (.xlsx ZIP/XML) sin dependencias externas.
 *  4. Catálogos de motivos de baja, campos con aprobación Diff y QR Gate.
 */

export const TOPOLOGY_PRESET_LEVELS: Record<
  'COMPACT_3' | 'INDUSTRIAL_5' | 'CORPORATE_7',
  TopologyLevelSpecDto[]
> = {
  COMPACT_3: [
    { depth: 1, code: 'PLANTA', label: 'Planta', plural_label: 'Plantas', anchor_assets: false, anchor_audits: false, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#1e40af' },
    { depth: 2, code: 'AREA', label: 'Área', plural_label: 'Áreas', anchor_assets: false, anchor_audits: true, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#0f766e' },
    { depth: 3, code: 'CUADRANTE', label: 'Cuadrante', plural_label: 'Cuadrantes', anchor_assets: true, anchor_audits: true, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#0284c7' },
  ],
  INDUSTRIAL_5: [
    { depth: 1, code: 'PLANTA', label: 'Planta / Sede', plural_label: 'Plantas', anchor_assets: false, anchor_audits: false, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#1e40af' },
    { depth: 2, code: 'NAVE', label: 'Nave / Edificio', plural_label: 'Naves', anchor_assets: false, anchor_audits: false, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#0f766e' },
    { depth: 3, code: 'CUADRANTE', label: 'Cuadrante / Línea', plural_label: 'Cuadrantes', anchor_assets: true, anchor_audits: true, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#0284c7' },
    { depth: 4, code: 'CELDA', label: 'Celda / Zona EPA', plural_label: 'Celdas EPA', anchor_assets: true, anchor_audits: true, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#7c3aed' },
    { depth: 5, code: 'ESTACION', label: 'Estación / Equipo', plural_label: 'Estaciones', anchor_assets: true, anchor_audits: true, show_in_nup_labels: false, show_in_kiosk: true, show_in_bi: true, color_hex: '#b45309' },
  ],
  CORPORATE_7: [
    { depth: 1, code: 'CORP', label: 'Corporación', plural_label: 'Corporaciones', anchor_assets: false, anchor_audits: false, show_in_nup_labels: false, show_in_kiosk: false, show_in_bi: true, color_hex: '#0f172a' },
    { depth: 2, code: 'PLANTA', label: 'Planta', plural_label: 'Plantas', anchor_assets: false, anchor_audits: false, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#1e40af' },
    { depth: 3, code: 'NAVE', label: 'Nave', plural_label: 'Naves', anchor_assets: false, anchor_audits: false, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#0f766e' },
    { depth: 4, code: 'CUADRANTE', label: 'Cuadrante', plural_label: 'Cuadrantes', anchor_assets: false, anchor_audits: true, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#0284c7' },
    { depth: 5, code: 'LINEA', label: 'Línea', plural_label: 'Líneas', anchor_assets: true, anchor_audits: true, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#7c3aed' },
    { depth: 6, code: 'ESTACION', label: 'Estación', plural_label: 'Estaciones', anchor_assets: true, anchor_audits: true, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#b45309' },
    { depth: 7, code: 'ACTIVO', label: 'Activo', plural_label: 'Activos', anchor_assets: true, anchor_audits: true, show_in_nup_labels: true, show_in_kiosk: true, show_in_bi: true, color_hex: '#be123c' },
  ],
};

export const DEFAULT_OFFBOARDING_REASONS: ReadonlyArray<{
  code: OffboardingReasonCode;
  label: string;
  active: boolean;
}> = [
  { code: 'RENUNCIA_VOLUNTARIA', label: 'Renuncia Voluntaria', active: true },
  { code: 'DESPIDO_RESCISION', label: 'Despido / Rescisión Laboral', active: true },
  { code: 'FIN_PROYECTO', label: 'Fin de Proyecto / Contrato Temporal', active: true },
  { code: 'INCAPACIDAD_TEMPORAL', label: 'Incapacidad Temporal / Permiso Prolongado', active: true },
  { code: 'TRANSFERENCIA', label: 'Transferencia Inter-Planta / Filial', active: true },
];

export const APPROVAL_GUARDED_FIELD_CATALOG: ReadonlyArray<{
  key: ApprovalGuardedFieldKey;
  label: string;
  description: string;
}> = [
  { key: 'operational_scopes', label: 'Cambio de Planta / Cuadrante Operativo', description: 'Requiere revisión antes de alterar alcances de plantas.' },
  { key: 'rbac_template', label: 'Cambio de Plantilla RBAC', description: 'Protege escalaciones o reducciones de privilegios.' },
  { key: 'work_team_id', label: 'Cambio de Grupo Operativo', description: 'Valida traspaso de auditorías y cola CAPA.' },
  { key: 'payroll_site_id', label: 'Cambio de Planta de Nómina (AD/RH)', description: 'Notifica cambio administrativo sin revocar operación.' },
  { key: 'base_shift_id', label: 'Cambio de Turno Base', description: 'Afecta la programación de rondas por grupo.' },
  { key: 'status', label: 'Cambio de Estatus (Suspensión / Baja)', description: 'Confirma activaciones o bajas provenientes de sync.' },
];

export const QR_GATE_MODE_CATALOG: ReadonlyArray<{
  mode: QrOnboardingGateMode;
  title: string;
  summary: string;
  badge: string;
}> = [
  {
    mode: 'PRELOADED_PADRON_SSO',
    title: 'Modo 1 · Pre-Cargado en Padrón / SSO (Primer Acceso)',
    summary: 'El colaborador ingresa con su Número de Empleado (o SSO), configura su PIN personal/TOTP al vuelo y entra directo a la auditoría del activo sin perder el contexto del QR.',
    badge: 'Recomendado Corporativo',
  },
  {
    mode: 'FLOOR_SELF_REGISTER_APPROVAL',
    title: 'Modo 2 · Auto-Registro en Piso con Aprobación Previa',
    summary: 'Si el usuario aún no existe, pre-llena Planta/Cuadrante del QR y cae en la Bandeja de Aprobación. Solo permite reportes de triaje mientras espera Plantilla RBAC (sin firmas oficiales).',
    badge: 'Flexible Multi-Sitio',
  },
  {
    mode: 'CLOSED_PLANT_AUTHORIZED_ONLY',
    title: 'Modo 3 · Planta Cerrada (Solo Padrón Autorizado)',
    summary: 'Bloquea el acceso operativo a desconocidos, nunca expone datos sensibles y permite notificar al supervisor del cuadrante con el Número de Empleado y activo escaneado.',
    badge: 'Alta Seguridad / Aero / Defensa',
  },
];

export function createDefaultRbacTemplates(tenantId: string, nowIso = new Date().toISOString()): RbacRoleTemplateDto[] {
  return [
    {
      template_id: 'TPL-QUALITY-ENG',
      tenant_id: tenantId,
      code: 'QUALITY_ENG',
      nombre: 'Ingeniero de Calidad S20.20',
      descripcion: 'Auditorías, cierres CAPA con Step-Up MFA, protocolos S20.20, SOPs y BI 360°.',
      base_role: 'ADMIN_CALIDAD',
      permissions: ['KIOSK_AUDIT', 'TRIAJE_REPORT', 'CAPA_VIEW', 'CAPA_RESOLVE', 'CAPA_CLOSE_MFA', 'ASSETS_VIEW', 'ASSETS_EDIT', 'QUALITY_EDIT', 'SOPS_VIEW', 'SOPS_APPROVE', 'BI_VIEW'],
      default_modules: ['dashboard', 'kiosco', 'estructura', 'calidad', 'sops', 'capa', 'datahub', 'copiloto_ia'],
      can_sign_official: true,
      is_read_only: false,
      is_no_access: false,
      is_system_default: true,
      updated_at: nowIso,
    },
    {
      template_id: 'TPL-FLOOR-AUDITOR',
      tenant_id: tenantId,
      code: 'FLOOR_AUDITOR',
      nombre: 'Auditor de Piso (Kiosco)',
      descripcion: 'Ejecución de verificaciones/auditorías ESD en Kiosco y reporte rápido de hallazgos.',
      base_role: 'AUDITOR',
      permissions: ['KIOSK_AUDIT', 'TRIAJE_REPORT', 'ASSETS_VIEW', 'SOPS_VIEW'],
      default_modules: ['dashboard', 'kiosco', 'sops'],
      can_sign_official: true,
      is_read_only: false,
      is_no_access: false,
      is_system_default: true,
      updated_at: nowIso,
    },
    {
      template_id: 'TPL-SUPERVISOR',
      tenant_id: tenantId,
      code: 'SUPERVISOR_EPA',
      nombre: 'Supervisor Operativo EPA',
      descripcion: 'Supervisión de cuadrante, aprobación de hallazgos, CAPA, activos y BI operativo.',
      base_role: 'SUPERVISOR',
      permissions: ['KIOSK_AUDIT', 'TRIAJE_REPORT', 'CAPA_VIEW', 'CAPA_RESOLVE', 'CAPA_CLOSE_MFA', 'ASSETS_VIEW', 'ASSETS_EDIT', 'SOPS_VIEW', 'BI_VIEW'],
      default_modules: ['dashboard', 'kiosco', 'estructura', 'capa', 'sops', 'datahub', 'copiloto_ia'],
      can_sign_official: true,
      is_read_only: false,
      is_no_access: false,
      is_system_default: true,
      updated_at: nowIso,
    },
    {
      template_id: 'TPL-CAPA-TECH',
      tenant_id: tenantId,
      code: 'CAPA_TECH',
      nombre: 'Técnico Especialista CAPA',
      descripcion: 'Resolución técnica de tickets CAPA, lecturas post-reparación y consulta de SOPs.',
      base_role: 'TECNICO_CAPA',
      permissions: ['KIOSK_AUDIT', 'TRIAJE_REPORT', 'CAPA_VIEW', 'CAPA_RESOLVE', 'CAPA_CLOSE_MFA', 'ASSETS_VIEW', 'SOPS_VIEW'],
      default_modules: ['dashboard', 'kiosco', 'capa', 'sops'],
      can_sign_official: true,
      is_read_only: false,
      is_no_access: false,
      is_system_default: true,
      updated_at: nowIso,
    },
    {
      template_id: 'TPL-PLANT-ADMIN',
      tenant_id: tenantId,
      code: 'PLANT_ADMIN',
      nombre: 'Administrador de Planta',
      descripcion: 'Gobernanza completa de topología, turnos, equipos, activos y personal de su planta.',
      base_role: 'ADMIN_PLANTA',
      permissions: ['KIOSK_AUDIT', 'TRIAJE_REPORT', 'CAPA_VIEW', 'CAPA_RESOLVE', 'CAPA_CLOSE_MFA', 'ASSETS_VIEW', 'ASSETS_EDIT', 'QUALITY_EDIT', 'SOPS_VIEW', 'BI_VIEW', 'ADMIN_CONFIG'],
      default_modules: ['dashboard', 'kiosco', 'estructura', 'calidad', 'capa', 'sops', 'datahub', 'admin', 'copiloto_ia'],
      can_sign_official: true,
      is_read_only: false,
      is_no_access: false,
      is_system_default: true,
      updated_at: nowIso,
    },
    {
      template_id: 'TPL-READ-ONLY',
      tenant_id: tenantId,
      code: 'READ_ONLY',
      nombre: 'Solo Lectura (Consulta / Auditoría Externa)',
      descripcion: 'Visualización de tableros, expedientes y trazabilidad sin permisos de edición ni firma.',
      base_role: 'AUDITOR_EXTERNO',
      permissions: ['ASSETS_VIEW', 'CAPA_VIEW', 'SOPS_VIEW', 'BI_VIEW', 'READ_ONLY'],
      default_modules: ['dashboard', 'datahub', 'admin'],
      can_sign_official: false,
      is_read_only: true,
      is_no_access: false,
      is_system_default: true,
      updated_at: nowIso,
    },
    {
      template_id: 'TPL-NO-ACCESS',
      tenant_id: tenantId,
      code: 'NO_ACCESS',
      nombre: 'Sin Acceso (Bloqueo Explícito de Planta)',
      descripcion: 'Restricción explícita por planta que prevalece incluso sobre grupos globales SSO.',
      base_role: 'AUDITOR_EXTERNO',
      permissions: ['NO_ACCESS'],
      default_modules: [],
      can_sign_official: false,
      is_read_only: true,
      is_no_access: true,
      is_system_default: true,
      updated_at: nowIso,
    },
  ];
}

export function validateTopologySchema(levels: TopologyLevelSpecDto[]): { valid: boolean; error?: string } {
  if (!Array.isArray(levels) || levels.length < 2) {
    return { valid: false, error: 'La topología polimórfica debe definir al menos 2 niveles jerárquicos.' };
  }
  if (levels.length > 10) {
    return { valid: false, error: 'La topología polimórfica admite un máximo de 10 niveles jerárquicos.' };
  }
  const hasAssetAnchor = levels.some((l) => Boolean(l.anchor_assets));
  const hasAuditAnchor = levels.some((l) => Boolean(l.anchor_audits));
  if (!hasAssetAnchor) {
    return { valid: false, error: 'Marca al menos un nivel como ancla de Activos.' };
  }
  if (!hasAuditAnchor) {
    return { valid: false, error: 'Marca al menos un nivel como ancla de Auditorías.' };
  }
  for (const lvl of levels) {
    if (!String(lvl.label || '').trim()) {
      return { valid: false, error: `El nivel ${lvl.depth} requiere un nombre visible.` };
    }
  }
  return { valid: true };
}

export function projectTopologySchemaToLegacyLabels(schema: TenantTopologySchemaDto): OrgHierarchyLevelLabelsConfig {
  const byDepth = new Map(schema.levels.map((l) => [l.depth, l.label]));
  return {
    level_1: byDepth.get(1) || 'Planta / Sede',
    level_2: byDepth.get(2) || 'Nave / Edificio',
    level_3: byDepth.get(3) || 'Cuadrante / Línea',
    level_4: byDepth.get(4) || 'Celda / Zona EPA',
    level_5: byDepth.get(5) || 'Estación / Equipo',
  };
}

export interface EffectivePlantAccessResolution {
  allowed: boolean;
  source: 'EXPLICIT_USER_SCOPE' | 'SSO_GROUP_MAPPING' | 'NO_ACCESS_EXPLICIT' | 'DENIED_UNASSIGNED';
  role: TenantPlaneRole | null;
  template_id: string | null;
  template_code: string | null;
  permissions: RbacPermissionCode[];
  modules: ModuleId[];
  can_sign_official: boolean;
}

/**
 * Resuelve los permisos efectivos de un empleado para una planta dada.
 * Regla de oro IAM: las asignaciones explícitas (`user_scope_assignments`) —
 * incluyendo `NO_ACCESS` o `READ_ONLY` — SIEMPRE prevalecen sobre grupos SSO globales.
 */
export function resolveEffectiveAccessForPlant(
  user: TenantIamUserDto,
  plantId: string,
  templates: ReadonlyArray<RbacRoleTemplateDto>,
  ssoMappings: ReadonlyArray<SsoGroupMapping> = []
): EffectivePlantAccessResolution {
  const tplById = new Map(templates.map((t) => [t.template_id, t]));
  const normalizedPlant = String(plantId || '').trim().toUpperCase();

  const findExplicitScope = (): UserScopeAssignmentDto | null => {
    const scopes = Array.isArray(user.operational_scopes) ? user.operational_scopes : [];
    return (
      scopes.find((s) => String(s.plant_id || '').toUpperCase() === normalizedPlant && s.override_sso !== false) ||
      scopes.find((s) => String(s.plant_id || '').toUpperCase() === normalizedPlant) ||
      scopes.find((s) => String(s.plant_id || '').toUpperCase() === 'GLOBAL') ||
      null
    );
  };

  const explicit = findExplicitScope();
  if (explicit) {
    const tpl = tplById.get(explicit.role_template_id);
    if (tpl?.is_no_access || tpl?.permissions.includes('NO_ACCESS')) {
      return {
        allowed: false,
        source: 'NO_ACCESS_EXPLICIT',
        role: null,
        template_id: tpl.template_id,
        template_code: tpl.code,
        permissions: ['NO_ACCESS'],
        modules: [],
        can_sign_official: false,
      };
    }
    return {
      allowed: user.status === 'ACTIVE',
      source: 'EXPLICIT_USER_SCOPE',
      role: tpl?.base_role || explicit.effective_role,
      template_id: tpl?.template_id || explicit.role_template_id,
      template_code: tpl?.code || null,
      permissions: tpl ? [...tpl.permissions] : ['KIOSK_AUDIT'],
      modules: tpl ? [...tpl.default_modules] : ['dashboard', 'kiosco'],
      can_sign_official: user.status === 'ACTIVE' && Boolean(tpl ? tpl.can_sign_official : true),
    };
  }

  // Fallback a mapeos SSO corporativos si el usuario tiene grupos SSO y no existe override explícito
  const userGroups = new Set((user.sso_groups || []).map((g) => g.toLowerCase()));
  const matchedMappings = ssoMappings
    .filter((m) => {
      if (!m.activo) return false;
      const matchesGroup =
        userGroups.has(String(m.external_group_id || '').toLowerCase()) ||
        userGroups.has(String(m.external_group_label || '').toLowerCase());
      const matchesPlant =
        String(m.mapped_site_id || '').toUpperCase() === 'GLOBAL' ||
        String(m.mapped_site_id || '').toUpperCase() === normalizedPlant;
      return matchesGroup && matchesPlant;
    })
    .sort((a, b) => (a.precedence_order || 99) - (b.precedence_order || 99));

  const topSso = matchedMappings[0];
  if (topSso) {
    const tpl = topSso.role_template_id ? tplById.get(topSso.role_template_id) : undefined;
    return {
      allowed: user.status === 'ACTIVE' && !tpl?.is_no_access,
      source: 'SSO_GROUP_MAPPING',
      role: tpl?.base_role || topSso.mapped_role,
      template_id: tpl?.template_id || null,
      template_code: tpl?.code || null,
      permissions: tpl ? [...tpl.permissions] : ['KIOSK_AUDIT', 'ASSETS_VIEW'],
      modules: tpl ? [...tpl.default_modules] : ['dashboard', 'kiosco'],
      can_sign_official: user.status === 'ACTIVE' && Boolean(tpl ? tpl.can_sign_official : true),
    };
  }

  return {
    allowed: false,
    source: 'DENIED_UNASSIGNED',
    role: null,
    template_id: null,
    template_code: null,
    permissions: [],
    modules: [],
    can_sign_official: false,
  };
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const USER_HEADER_ALIAS: Record<string, keyof BulkUserImportRowInput> = {
  id_empleado: 'employee_number',
  employee_number: 'employee_number',
  num_empleado: 'employee_number',
  numero_empleado: 'employee_number',
  no_empleado: 'employee_number',
  nombre: 'nombre',
  nombre_completo: 'nombre',
  full_name: 'nombre',
  correo: 'email',
  correo_opcional: 'email',
  email: 'email',
  planta_nomina: 'payroll_site_id',
  payroll_site_id: 'payroll_site_id',
  planta_razon_social: 'payroll_site_id',
  plantas_operativas: 'operational_scopes_raw',
  plantas_cuadrantes_operativos: 'operational_scopes_raw',
  operational_scopes: 'operational_scopes_raw',
  operational_scopes_raw: 'operational_scopes_raw',
  plantilla_rbac: 'role_template_code',
  role_template_code: 'role_template_code',
  rol: 'role_template_code',
  grupo_operativo: 'work_team_code',
  equipo: 'work_team_code',
  work_team_code: 'work_team_code',
  turno: 'base_shift_code',
  turno_base: 'base_shift_code',
  base_shift_code: 'base_shift_code',
  pin: 'initial_pin',
  pin_inicial: 'initial_pin',
  initial_pin: 'initial_pin',
  nfc: 'badge_nfc_uid',
  badge_nfc_uid: 'badge_nfc_uid',
  estado: 'status',
  status: 'status',
};

export function parseCsvMatrix(csvText: string): string[][] {
  const clean = String(csvText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = clean.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const headerLine = lines[0];
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const tabCount = (headerLine.match(/\t/g) || []).length;
  const delimiter = tabCount > commaCount && tabCount > semiCount ? '\t' : semiCount > commaCount ? ';' : ',';
  return lines.map((line) => splitDelimitedLine(line, delimiter));
}

export function mapMatrixToBulkUserRows(matrix: string[][]): BulkUserImportRowInput[] {
  if (matrix.length < 2) return [];
  const headers = matrix[0].map((h) => USER_HEADER_ALIAS[normalizeHeaderKey(h)] || null);
  const rows: BulkUserImportRowInput[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const cells = matrix[r];
    if (cells.every((c) => !String(c || '').trim())) continue;
    const item: BulkUserImportRowInput = {
      row_number: r + 1,
      employee_number: '',
      nombre: '',
      payroll_site_id: '',
    };
    headers.forEach((fieldKey, idx) => {
      if (!fieldKey) return;
      const val = String(cells[idx] ?? '').trim();
      if (fieldKey === 'row_number') return;
      item[fieldKey] = val;
    });
    rows.push(item);
  }
  return rows;
}

export function parseBulkUsersCsv(csvText: string): BulkUserImportRowInput[] {
  return mapMatrixToBulkUserRows(parseCsvMatrix(csvText));
}

export function parseBulkRotationsCsv(csvText: string): RosterRotationCreatePayload[] {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) return [];
  const headers = matrix[0].map(normalizeHeaderKey);
  const idxOf = (aliases: string[]): number => headers.findIndex((h) => aliases.includes(h));
  const empIdx = idxOf(['id_empleado', 'employee_number', 'empleados', 'employee_numbers']);
  const plantIdx = idxOf(['planta_destino', 'target_plant_id', 'planta']);
  const nodeIdx = idxOf(['cuadrante_destino', 'nodo_destino', 'target_org_node_id']);
  const teamIdx = idxOf(['grupo_destino', 'equipo_destino', 'target_work_team_id', 'grupo']);
  const shiftIdx = idxOf(['turno_destino', 'target_shift_id', 'turno']);
  const tplIdx = idxOf(['plantilla_rbac', 'target_role_template_id']);
  const startIdx = idxOf(['fecha_inicio', 'start_date', 'inicio']);
  const endIdx = idxOf(['fecha_fin', 'end_date', 'fin']);
  const reasonIdx = idxOf(['motivo', 'reason', 'proyecto']);

  const grouped = new Map<string, RosterRotationCreatePayload>();
  for (let r = 1; r < matrix.length; r++) {
    const row = matrix[r];
    const rawEmp = empIdx >= 0 ? String(row[empIdx] || '').trim() : '';
    const targetPlant = plantIdx >= 0 ? String(row[plantIdx] || '').trim() : '';
    const targetTeam = teamIdx >= 0 ? String(row[teamIdx] || '').trim() : '';
    const targetShift = shiftIdx >= 0 ? String(row[shiftIdx] || '').trim() : '';
    const startDate = startIdx >= 0 ? String(row[startIdx] || '').trim() : '';
    const endDate = endIdx >= 0 ? String(row[endIdx] || '').trim() : '';
    if (!rawEmp || !targetPlant || !startDate || !endDate) continue;

    const emps = rawEmp.split(/[|;]/).map((e) => e.trim().toUpperCase()).filter(Boolean);
    const key = `${targetPlant}|${targetTeam}|${targetShift}|${startDate}|${endDate}`;
    const existing = grouped.get(key);
    if (existing) {
      for (const emp of emps) {
        if (!existing.employee_numbers.includes(emp)) existing.employee_numbers.push(emp);
      }
    } else {
      grouped.set(key, {
        label: `Rotación Excel ${targetPlant} (${startDate} → ${endDate})`,
        employee_numbers: emps,
        target_plant_id: targetPlant,
        target_org_node_id: nodeIdx >= 0 ? String(row[nodeIdx] || '').trim() || null : null,
        target_work_team_id: targetTeam,
        target_shift_id: targetShift,
        target_role_template_id: tplIdx >= 0 ? String(row[tplIdx] || '').trim() || null : null,
        start_date: startDate,
        end_date: endDate,
        reason: reasonIdx >= 0 ? String(row[reasonIdx] || '').trim() || 'Rotación semanal Excel' : 'Rotación semanal Excel',
      });
    }
  }
  return Array.from(grouped.values());
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

async function inflateZipEntry(bytes: Uint8Array, compressionMethod: number): Promise<Uint8Array> {
  if (compressionMethod === 0) return bytes;
  if (compressionMethod === 8 && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const stream = new Blob([copy.buffer]).stream().pipeThrough(ds);
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }
  throw new Error(`Compresión ZIP no soportada (${compressionMethod}). Guarda el archivo como CSV o XLSX estándar.`);
}

function findZipEndOfCentralDirectory(bytes: Uint8Array, view: DataView): number {
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) return i;
  }
  return -1;
}

async function extractZipEntriesFromCentralDirectory(
  bytes: Uint8Array,
  view: DataView,
  decoder: TextDecoder,
  eocdPos: number
): Promise<Map<string, string>> {
  const entries = new Map<string, string>();
  const cdCount = view.getUint16(eocdPos + 10, true);
  const cdOffset = view.getUint32(eocdPos + 16, true);
  let pos = cdOffset;
  for (let i = 0; i < cdCount && pos + 46 <= bytes.length; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);
    const fileName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (!fileName.endsWith('.xml')) continue;
    if (localHeaderOffset + 30 > bytes.length) continue;
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.length) continue;
    const inflated = await inflateZipEntry(bytes.subarray(dataStart, dataEnd), method);
    entries.set(fileName, decoder.decode(inflated));
  }
  return entries;
}

async function extractZipEntries(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder('utf-8');

  // Preferir Central Directory (soporta streaming data descriptors bit-3 de Excel y Google Sheets)
  const eocdPos = findZipEndOfCentralDirectory(bytes, view);
  if (eocdPos >= 0) {
    const cdEntries = await extractZipEntriesFromCentralDirectory(bytes, view, decoder, eocdPos);
    if (cdEntries.size > 0) return cdEntries;
  }

  // Fallback secuencial por Local File Headers
  const entries = new Map<string, string>();
  let offset = 0;
  while (offset + 30 <= bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const fileName = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.length) break;
    if (fileName.endsWith('.xml')) {
      const inflated = await inflateZipEntry(bytes.subarray(dataStart, dataEnd), method);
      entries.set(fileName, decoder.decode(inflated));
    }
    offset = dataEnd;
  }
  return entries;
}

function parseSharedStringsXml(xml: string): string[] {
  const out: string[] = [];
  const siMatches = xml.match(/<si[\s\S]*?<\/si>/g) || [];
  for (const si of siMatches) {
    const tParts = Array.from(si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((m) => decodeXmlEntities(m[1]));
    out.push(tParts.join(''));
  }
  return out;
}

function parseWorksheetXmlMatrix(sheetXml: string, sharedStrings: string[]): string[][] {
  const rows: string[][] = [];
  const rowMatches = sheetXml.match(/<row[^>]*>[\s\S]*?<\/row>/g) || [];
  for (const rowXml of rowMatches) {
    const cells: string[] = [];
    const cellRegex = /<c\s+[^>]*r="([A-Z]+\d+)"([^>]*)>([\s\S]*?)<\/c>/g;
    let m: RegExpExecArray | null;
    while ((m = cellRegex.exec(rowXml)) !== null) {
      const colIdx = colRefToIndex(m[1]);
      const attrs = m[2] || '';
      const inner = m[3] || '';
      const typeMatch = attrs.match(/t="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : '';
      let value = '';
      if (cellType === 'inlineStr') {
        const tMatch = inner.match(/<t[^>]*>([\s\S]*?)<\/t>/);
        value = tMatch ? decodeXmlEntities(tMatch[1]) : '';
      } else {
        const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
        const rawVal = vMatch ? vMatch[1] : '';
        value = cellType === 's' ? sharedStrings[Number(rawVal)] ?? '' : decodeXmlEntities(rawVal);
      }
      cells[colIdx] = value.trim();
    }
    if (cells.some((c) => Boolean(c))) {
      rows.push(Array.from({ length: cells.length }, (_, i) => cells[i] ?? ''));
    }
  }
  return rows;
}

/**
 * Lee un archivo Excel `.xlsx` real (ArrayBuffer) y devuelve su matriz de celdas.
 */
export async function parseXlsxArrayBuffer(buffer: ArrayBuffer): Promise<string[][]> {
  const entries = await extractZipEntries(buffer);
  const sharedXml = entries.get('xl/sharedStrings.xml') || '';
  const sharedStrings = sharedXml ? parseSharedStringsXml(sharedXml) : [];
  const sheetXml =
    entries.get('xl/worksheets/sheet1.xml') ||
    Array.from(entries.entries()).find(([k]) => k.startsWith('xl/worksheets/sheet'))?.[1] ||
    '';
  if (!sheetXml) {
    throw new Error('No se encontró hoja de cálculo válida dentro del archivo .xlsx.');
  }
  return parseWorksheetXmlMatrix(sheetXml, sharedStrings);
}

export function buildBulkUsersTemplateCsv(defaultPlantId = 'PLT-AZT-01'): string {
  return [
    'ID Empleado,Nombre,Correo (Opcional),Planta Nómina,Plantas Operativas,Plantilla RBAC,Grupo Operativo,Turno,PIN Inicial,NFC',
    `EMP-2001,Ana Sofía Morales,ana.morales@empresa.com,${defaultPlantId},${defaultPlantId}:QUALITY_ENG,QUALITY_ENG,TEAM-CALIDAD,T1,4829,NFC-2001`,
    `EMP-2002,Luis Fernando Ortiz,,${defaultPlantId},${defaultPlantId}:FLOOR_AUDITOR,FLOOR_AUDITOR,TEAM-PRODUCCION,T2,7315,NFC-2002`,
  ].join('\n');
}

/**
 * Construye una hoja Excel lista para descarga conteniendo únicamente las filas con error
 * o duplicadas, preservando sus columnas originales + la columna `Motivo_Error`.
 */
export function buildBulkUserErrorWorkbookSheets(
  errorRows: ReadonlyArray<{
    row_number: number;
    employee_number: string;
    nombre: string;
    errors: string[];
    raw_row?: BulkUserImportRowInput;
  }>
): Array<{ name: string; headers: string[]; rows: Array<Array<string | number>> }> {
  const headers = [
    'ID Empleado',
    'Nombre',
    'Correo (Opcional)',
    'Planta Nómina',
    'Plantas Operativas',
    'Plantilla RBAC',
    'Grupo Operativo',
    'Turno',
    'PIN Inicial',
    'NFC',
    'Motivo_Error',
  ];
  const rows = errorRows.map((err) => {
    const raw = err.raw_row;
    return [
      raw?.employee_number ?? (err.employee_number === '(VACÍO)' ? '' : err.employee_number),
      raw?.nombre ?? (err.nombre === '—' ? '' : err.nombre),
      raw?.email ?? '',
      raw?.payroll_site_id ?? '',
      raw?.operational_scopes_raw ?? '',
      raw?.role_template_code ?? '',
      raw?.work_team_code ?? '',
      raw?.base_shift_code ?? '',
      raw?.initial_pin ?? '',
      raw?.badge_nfc_uid ?? '',
      (err.errors || []).join(' | ') || `Fila ${err.row_number}: Revisar datos`,
    ];
  });
  return [{ name: 'Errores_Colaboradores', headers, rows }];
}

export function buildBulkRotationsTemplateCsv(defaultPlantId = 'PLT-AZT-01'): string {
  const start = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  return [
    'ID Empleado,Planta Destino,Grupo Destino,Turno Destino,Fecha Inicio,Fecha Fin,Motivo',
    `EMP-2002,${defaultPlantId},TEAM-MANTENIMIENTO,T2,${start},${end},Apoyo temporal línea SMT-2`,
  ].join('\n');
}
