import type {
  AiModelProviderType,
  AiModelRegistryEntryDto,
  AiModelTaskTier,
  AiPlatformPolicyDto,
  AiQuotaOrderActionType,
  CanonicalControlPlaneRole,
  ControlPlaneCapability,
  ControlPlaneRole,
  CorporateRole,
  SaasStaffMemberDto,
  TenantAiGovernancePolicyDto,
  TenantAiGovernanceSavePayload,
  TenantPlaneRole,
} from '../contracts/sharedDomain';

/**
 * ============================================================================
 * 🛡️ SAAS ORCHESTRATION SERVICE — RBAC DEPARTAMENTAL, PODS & IA EN 2 CAPAS
 * ============================================================================
 * Isomórfico (cero `any`, cero dependencias Node, cero modelos LLM hardcodeados):
 * 1. Normalización y matriz RBAC de los 6 roles departamentales SaaS
 *    (+ alias retrocompatibles SAAS_SUPPORT / SAAS_CS_ANALYST).
 * 2. Guardia Fail-Closed: ningún usuario del Tenant Plane (ni CLIENT_ADMIN)
 *    puede visualizar, crear o asignar roles del Control Plane.
 * 3. Segmentación regional por Pods (MX-NORTE, MX-BAJIO, LATAM, NA-EU).
 * 4. Resolución dinámica Multi-Modelo (ai_model_registry) + BYOM del cliente
 *    con validación SSRF/HTTPS.
 */

export const CANONICAL_SAAS_ROLES: ReadonlyArray<CanonicalControlPlaneRole> = [
  'SAAS_OWNER',
  'SAAS_CORPORATE_DIRECTOR',
  'SAAS_SALES_B2B',
  'SAAS_MARKETING_GROWTH',
  'SAAS_SUPPORT_L1',
  'SAAS_SUPPORT_L2',
  'SAAS_PRODUCT_ANALYST',
];

export const TENANT_ASSIGNABLE_ROLES: ReadonlyArray<TenantPlaneRole> = [
  'CLIENT_ADMIN',
  'SUPERVISOR',
  'TECNICO_CAPA',
  'AUDITOR',
];

export const TENANT_MODULE_CONFIG_ROLES: ReadonlyArray<TenantPlaneRole> = [
  'ADMIN_SSO_TI',
  'ADMIN_REPORTES',
  'ADMIN_CALIDAD',
  'ADMIN_PLANTA',
  'AUDITOR_EXTERNO',
];

export const ALL_TENANT_ASSIGNABLE_ROLES: ReadonlyArray<TenantPlaneRole> = [
  ...TENANT_ASSIGNABLE_ROLES,
  ...TENANT_MODULE_CONFIG_ROLES,
];

export const TENANT_ROLE_METADATA: Record<
  string,
  { label: string; scope: string; allowedAdminTabs: ReadonlyArray<string> }
> = {
  CLIENT_ADMIN: {
    label: 'CLIENT_ADMIN · Administrador General Empresa',
    scope: 'Acceso total a los módulos de configuración de la empresa y suscripción',
    allowedAdminTabs: ['flags', 'jerarquia', 'equipos_instrumentos', 'turnos', 'rotaciones', 'usuarios', 'audit', 'branding', 'reportes', 'ia', 'sso'],
  },
  ADMIN: {
    label: 'ADMIN · Administrador Corporativo',
    scope: 'Acceso completo a configuración, accesos corporativos, plantillas, usuarios y operación',
    allowedAdminTabs: ['flags', 'jerarquia', 'equipos_instrumentos', 'turnos', 'rotaciones', 'usuarios', 'audit', 'branding', 'reportes', 'ia', 'sso'],
  },
  ADMIN_SSO_TI: {
    label: 'ADMIN_SSO_TI · Admin TI, SSO & Seguridad',
    scope: 'Configura SSO Entra ID, Google Workspace OAuth, BYOS, Feature Flags y Usuarios RBAC',
    allowedAdminTabs: ['sso', 'flags', 'usuarios', 'audit'],
  },
  ADMIN_REPORTES: {
    label: 'ADMIN_REPORTES · Admin Plantillas y BI',
    scope: 'Configura Plantillas de Reportes, Branding y DataHub ETL (sin acceso a SSO)',
    allowedAdminTabs: ['reportes', 'branding'],
  },
  ADMIN_CALIDAD: {
    label: 'ADMIN_CALIDAD · Admin Calidad S20.20',
    scope: 'Configura Protocolos, Banco de Preguntas, Instrumentos NIST, SOPs y cierres CAPA',
    allowedAdminTabs: ['equipos_instrumentos', 'audit'],
  },
  ADMIN_PLANTA: {
    label: 'ADMIN_PLANTA · Admin Planta y Topología',
    scope: 'Configura Jerarquía, Secuencias por Sede, Turnos, Rotaciones, Inventario y Etiquetas N-Up',
    allowedAdminTabs: ['jerarquia', 'turnos', 'rotaciones', 'equipos_instrumentos'],
  },
  AUDITOR_EXTERNO: {
    label: 'AUDITOR_EXTERNO · Auditor ISO / ANSI (Solo Lectura)',
    scope: 'Consulta Audit Trail ISO y UniversalRevisionLedger (Git Diff + Narrativa) sin edición',
    allowedAdminTabs: ['audit'],
  },
  SUPERVISOR: {
    label: 'SUPERVISOR · Supervisor Operativo EPA',
    scope: 'Operación en planta, inventario, calidad, CAPA y reportes',
    allowedAdminTabs: [],
  },
  TECNICO_CAPA: {
    label: 'TECNICO_CAPA · Especialista CAPA',
    scope: 'Resolución de tickets CAPA, verificaciones y SOPs',
    allowedAdminTabs: [],
  },
  AUDITOR: {
    label: 'AUDITOR · Auditor de Piso (Kiosco)',
    scope: 'Ejecución de auditorías y verificaciones en piso',
    allowedAdminTabs: [],
  },
};

export function resolveAllowedAdminTabsForRole(role: string | null | undefined): ReadonlyArray<string> {
  const upper = String(role || '').trim().toUpperCase();
  if (upper === 'SAAS_OWNER' || upper === 'CLIENT_ADMIN' || upper === 'ADMIN') {
    return ['flags', 'jerarquia', 'equipos_instrumentos', 'turnos', 'rotaciones', 'usuarios', 'audit', 'branding', 'reportes', 'ia', 'sso'];
  }
  return TENANT_ROLE_METADATA[upper]?.allowedAdminTabs || [];
}

export const AI_PROVIDER_CATALOG: ReadonlyArray<{
  provider: AiModelProviderType;
  label: string;
  requiresEndpointUrl: boolean;
}> = [
  { provider: 'GOOGLE_GEMINI', label: 'Google Gemini API / Vertex AI', requiresEndpointUrl: false },
  { provider: 'OPENAI', label: 'OpenAI API', requiresEndpointUrl: false },
  { provider: 'ANTHROPIC', label: 'Anthropic Claude API', requiresEndpointUrl: false },
  { provider: 'AZURE_OPENAI', label: 'Microsoft Azure OpenAI', requiresEndpointUrl: true },
  { provider: 'AWS_BEDROCK', label: 'AWS Bedrock Runtime', requiresEndpointUrl: false },
  { provider: 'OPENAI_COMPATIBLE', label: 'Endpoint OpenAI-Compatible (Privado / vLLM / LiteLLM)', requiresEndpointUrl: true },
];

const CONTROL_PLANE_ROLE_SET = new Set<string>([
  ...CANONICAL_SAAS_ROLES,
  'SAAS_CS_ANALYST',
  'SAAS_SUPPORT',
  'SAAS_OPS',
  'SAAS_MARKETING',
]);

export function isControlPlaneRole(role: string | null | undefined): role is ControlPlaneRole {
  return CONTROL_PLANE_ROLE_SET.has(String(role || '').trim().toUpperCase());
}

export function isTenantPlaneRole(role: string | null | undefined): role is TenantPlaneRole {
  const upper = String(role || '').trim().toUpperCase();
  return (
    upper === 'CLIENT_ADMIN' ||
    upper === 'ADMIN' ||
    upper === 'SUPERVISOR' ||
    upper === 'TECNICO_CAPA' ||
    upper === 'AUDITOR' ||
    upper === 'ADMIN_SSO_TI' ||
    upper === 'ADMIN_REPORTES' ||
    upper === 'ADMIN_CALIDAD' ||
    upper === 'ADMIN_PLANTA' ||
    upper === 'AUDITOR_EXTERNO'
  );
}

/**
 * Normaliza alias históricos sin romper sesiones ni pruebas heredadas:
 * - SAAS_SUPPORT     -> SAAS_SUPPORT_L1
 * - SAAS_CS_ANALYST  -> SAAS_PRODUCT_ANALYST
 */
export function normalizeControlPlaneRole(
  role: CorporateRole | string | null | undefined
): CanonicalControlPlaneRole | null {
  const upper = String(role || '').trim().toUpperCase();
  if (upper === 'SAAS_SUPPORT') return 'SAAS_SUPPORT_L1';
  if (upper === 'SAAS_OPS') return 'SAAS_SUPPORT_L2';
  if (upper === 'SAAS_MARKETING') return 'SAAS_MARKETING_GROWTH';
  if (upper === 'SAAS_CS_ANALYST') return 'SAAS_PRODUCT_ANALYST';
  if ((CANONICAL_SAAS_ROLES as readonly string[]).includes(upper)) {
    return upper as CanonicalControlPlaneRole;
  }
  return null;
}

const ROLE_CAPABILITIES: Record<CanonicalControlPlaneRole, ReadonlySet<ControlPlaneCapability>> = {
  SAAS_OWNER: new Set<ControlPlaneCapability>([
    'RADAR_B2B',
    'CORPORATE_FINANCE_DEMAND',
    'CMS_STUDIO',
    'PRICING_PLANS',
    'AI_PLATFORM_REGISTRY',
    'HELPDESK_REGIONAL',
    'JIT_DIAG_READ',
    'JIT_CONFIG_ASSIST',
    'UX_FRICTION_ANALYTICS',
    'STAFF_PODS_ADMIN',
  ]),
  SAAS_CORPORATE_DIRECTOR: new Set<ControlPlaneCapability>([
    'CORPORATE_FINANCE_DEMAND',
    'UX_FRICTION_ANALYTICS',
  ]),
  SAAS_SALES_B2B: new Set<ControlPlaneCapability>(['RADAR_B2B']),
  SAAS_MARKETING_GROWTH: new Set<ControlPlaneCapability>(['CMS_STUDIO', 'PRICING_PLANS']),
  SAAS_SUPPORT_L1: new Set<ControlPlaneCapability>(['HELPDESK_REGIONAL', 'JIT_DIAG_READ']),
  SAAS_SUPPORT_L2: new Set<ControlPlaneCapability>([
    'HELPDESK_REGIONAL',
    'JIT_DIAG_READ',
    'JIT_CONFIG_ASSIST',
  ]),
  SAAS_PRODUCT_ANALYST: new Set<ControlPlaneCapability>(['UX_FRICTION_ANALYTICS']),
};

export function canSaasRolePerform(
  role: CorporateRole | string | null | undefined,
  capability: ControlPlaneCapability
): boolean {
  const canonical = normalizeControlPlaneRole(role);
  if (!canonical) return false;
  return ROLE_CAPABILITIES[canonical].has(capability);
}

/**
 * Blindaje Fail-Closed del Tenant Plane:
 * Un CLIENT_ADMIN / ADMIN jamás puede ver, crear ni asignar un rol del Control Plane.
 */
export function assertTenantCannotManageSaasRole(
  actorRole: CorporateRole | string,
  targetRole: CorporateRole | string
): void {
  const actorIsControl = isControlPlaneRole(actorRole);
  const targetIsControl = isControlPlaneRole(targetRole);
  if (!actorIsControl && targetIsControl) {
    throw new Error(
      'TENANT_ISOLATION_VIOLATION: Un administrador de cliente no puede ver ni asignar roles internos del SaaS.'
    );
  }
}

/**
 * Filtra un directorio para que el Tenant Plane jamás reciba usuarios internos del SaaS.
 */
export function filterDirectoryForTenantPlane<T extends { rol: string }>(
  users: readonly T[]
): T[] {
  return users.filter((u) => !isControlPlaneRole(u.rol));
}

/**
 * Segmentación regional de soporte (Pods):
 * SAAS_OWNER accede a todos los Pods; L1/L2 solo acceden a los Pods que tienen asignados.
 */
export function canSupportStaffAccessPod(
  staff: Pick<SaasStaffMemberDto, 'saas_role' | 'assigned_pods' | 'activo'>,
  targetPodCode: string
): boolean {
  if (!staff.activo) return false;
  const canonical = normalizeControlPlaneRole(staff.saas_role);
  if (canonical === 'SAAS_OWNER') return true;
  if (canonical !== 'SAAS_SUPPORT_L1' && canonical !== 'SAAS_SUPPORT_L2') return false;
  const cleanTarget = String(targetPodCode || '').trim().toUpperCase();
  return staff.assigned_pods.some((p) => String(p).trim().toUpperCase() === cleanTarget);
}

function isBlockedPrivateUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return true;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    );
  } catch {
    return true;
  }
}

export function validateAiModelRegistryEntry(
  entry: Partial<AiModelRegistryEntryDto>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const validProviders = new Set(AI_PROVIDER_CATALOG.map((p) => p.provider));
  if (!entry.provider_type || !validProviders.has(entry.provider_type)) {
    errors.push('Proveedor de IA no soportado.');
  }
  if (!String(entry.model_id || '').trim() || String(entry.model_id).trim().length < 2) {
    errors.push('El identificador dinámico model_id es obligatorio.');
  }
  if (!String(entry.display_name || '').trim()) {
    errors.push('El nombre visible (display_name) es obligatorio.');
  }
  if (
    entry.task_tier !== 'LIGHT_GATEKEEPER' &&
    entry.task_tier !== 'DEEP_REASONING' &&
    entry.task_tier !== 'EMBEDDING'
  ) {
    errors.push('Selecciona un nivel de tarea válido (LIGHT_GATEKEEPER, DEEP_REASONING o EMBEDDING).');
  }
  if (entry.endpoint_base_url && isBlockedPrivateUrl(entry.endpoint_base_url)) {
    errors.push('El endpoint_base_url debe ser HTTPS público válido (protección anti-SSRF).');
  }
  return { valid: errors.length === 0, errors };
}

export function validateTenantByomConfig(
  payload: Pick<
    TenantAiGovernanceSavePayload,
    'byom_enabled' | 'byom_provider_type' | 'byom_endpoint_url' | 'byom_model_id'
  >
): { valid: boolean; errors: string[] } {
  if (!payload.byom_enabled) return { valid: true, errors: [] };
  const errors: string[] = [];
  const providerMeta = AI_PROVIDER_CATALOG.find((p) => p.provider === payload.byom_provider_type);
  if (!providerMeta) {
    errors.push('Selecciona un proveedor válido para BYOM.');
  }
  if (!String(payload.byom_model_id || '').trim()) {
    errors.push('Especifica el model_id de tu endpoint BYOM.');
  }
  if (providerMeta?.requiresEndpointUrl && !String(payload.byom_endpoint_url || '').trim()) {
    errors.push(`El proveedor ${providerMeta.label} requiere una URL de endpoint HTTPS.`);
  }
  if (payload.byom_endpoint_url && isBlockedPrivateUrl(payload.byom_endpoint_url)) {
    errors.push('La URL del endpoint BYOM debe ser HTTPS válido y no apuntar a direcciones privadas/loopback.');
  }
  return { valid: errors.length === 0, errors };
}

export interface ResolvedAiRuntimeModel {
  source: 'TENANT_BYOM' | 'PLATFORM_REGISTRY' | 'FALLBACK_REGISTRY';
  provider_type: AiModelProviderType;
  model_id: string;
  endpoint_base_url: string | null;
  registry_id: string | null;
}

/**
 * Resuelve en tiempo de ejecución el modelo IA efectivo para un tenant + tipo de tarea
 * sin ningún nombre de modelo hardcodeado:
 * 1. Si el cliente activó BYOM válido, usa su endpoint/modelo propio (respetando FORCE RLS).
 * 2. Si no, resuelve `light_model_registry_id` o `reasoning_model_registry_id` en `ai_model_registry`.
 * 3. Si el primario está inactivo, recorre `fallback_registry_ids` dinámicamente.
 */
export function resolveEffectiveAiModelForTenant(params: {
  taskTier: Exclude<AiModelTaskTier, 'EMBEDDING'>;
  platformPolicy: AiPlatformPolicyDto;
  registry: readonly AiModelRegistryEntryDto[];
  tenantPolicy?: TenantAiGovernancePolicyDto | null;
}): ResolvedAiRuntimeModel | null {
  const { taskTier, platformPolicy, registry, tenantPolicy } = params;

  if (
    tenantPolicy?.byom_enabled &&
    tenantPolicy.byom_provider_type &&
    tenantPolicy.byom_model_id
  ) {
    return {
      source: 'TENANT_BYOM',
      provider_type: tenantPolicy.byom_provider_type,
      model_id: tenantPolicy.byom_model_id,
      endpoint_base_url: tenantPolicy.byom_endpoint_url || null,
      registry_id: null,
    };
  }

  const byId = new Map(registry.map((r) => [r.registry_id, r]));
  const primaryId =
    taskTier === 'LIGHT_GATEKEEPER'
      ? platformPolicy.light_model_registry_id
      : platformPolicy.reasoning_model_registry_id;

  if (primaryId) {
    const primary = byId.get(primaryId);
    if (primary && primary.activo) {
      return {
        source: 'PLATFORM_REGISTRY',
        provider_type: primary.provider_type,
        model_id: primary.model_id,
        endpoint_base_url: primary.endpoint_base_url || null,
        registry_id: primary.registry_id,
      };
    }
  }

  for (const fbId of platformPolicy.fallback_registry_ids || []) {
    const fb = byId.get(fbId);
    if (fb && fb.activo) {
      return {
        source: 'FALLBACK_REGISTRY',
        provider_type: fb.provider_type,
        model_id: fb.model_id,
        endpoint_base_url: fb.endpoint_base_url || null,
        registry_id: fb.registry_id,
      };
    }
  }

  const anyActiveForTier = registry.find((r) => r.activo && r.task_tier === taskTier);
  if (anyActiveForTier) {
    return {
      source: 'FALLBACK_REGISTRY',
      provider_type: anyActiveForTier.provider_type,
      model_id: anyActiveForTier.model_id,
      endpoint_base_url: anyActiveForTier.endpoint_base_url || null,
      registry_id: anyActiveForTier.registry_id,
    };
  }

  return null;
}

/**
 * Reglas de gobierno de Órdenes de Activación IA (Ventas -> Soporte -> Admin Maestro):
 * - Los paquetes estándar de catálogo (`TOPUP_500`, `TOPUP_2500`, `UPGRADE_PLAN`) pueden aplicarse
 *   en 1 clic desde Mesa de Soporte (`SAAS_SUPPORT_L1`, `SAAS_SUPPORT_L2`) o `SAAS_OWNER`.
 * - Las excepciones fuera de catálogo (`CUSTOM_QUOTA_OVERRIDE`) requieren autorización
 *   exclusiva del Administrador Maestro (`SAAS_OWNER`).
 */
export function isCatalogExceptionQuotaAction(action: AiQuotaOrderActionType | string): boolean {
  return String(action || '').toUpperCase() === 'CUSTOM_QUOTA_OVERRIDE';
}

export function canRoleResolveActivationOrder(
  role: CorporateRole | string | null | undefined,
  isCatalogException: boolean
): boolean {
  const canonical = normalizeControlPlaneRole(role);
  if (!canonical) return false;
  if (canonical === 'SAAS_OWNER') return true;
  if (isCatalogException) return false;
  return canonical === 'SAAS_SUPPORT_L1' || canonical === 'SAAS_SUPPORT_L2';
}
