import crypto from 'node:crypto';
import { encryptByomSecret } from './vaultStorageEngine.mjs';

/**
 * ============================================================================
 * 🛡️ OLA 5 SPRINT 1 ENGINE — RBAC DEPARTAMENTAL, PODS REGIONALES, IA 2 CAPAS
 * ============================================================================
 * Alineado 100% con los contratos canónicos en `src/domain/contracts/sharedDomain.ts`
 * y la Migración SQL `011_ola5_enterprise_orchestration_cms.sql`.
 */

export const CANONICAL_SAAS_ROLES = [
  'SAAS_OWNER',
  'SAAS_CORPORATE_DIRECTOR',
  'SAAS_SALES_B2B',
  'SAAS_MARKETING_GROWTH',
  'SAAS_SUPPORT_L1',
  'SAAS_SUPPORT_L2',
  'SAAS_PRODUCT_ANALYST'
];

export const CONTROL_PLANE_ROLE_SET = new Set([
  ...CANONICAL_SAAS_ROLES,
  'SAAS_SUPPORT',
  'SAAS_OPS',
  'SAAS_MARKETING',
  'SAAS_CS_ANALYST'
]);

export const TENANT_ASSIGNABLE_ROLE_SET = new Set([
  'CLIENT_ADMIN',
  'ADMIN',
  'SUPERVISOR',
  'TECNICO_CAPA',
  'AUDITOR',
  'ADMIN_SSO_TI',
  'ADMIN_REPORTES',
  'ADMIN_CALIDAD',
  'ADMIN_PLANTA',
  'AUDITOR_EXTERNO'
]);

export const VALID_AI_PROVIDERS = new Set([
  'GOOGLE_GEMINI',
  'OPENAI',
  'ANTHROPIC',
  'AZURE_OPENAI',
  'AWS_BEDROCK',
  'OPENAI_COMPATIBLE'
]);

export const VALID_AI_TIERS = new Set([
  'LIGHT_GATEKEEPER',
  'DEEP_REASONING',
  'EMBEDDING'
]);

export function normalizeControlPlaneRole(role) {
  const upper = String(role || '').trim().toUpperCase();
  if (upper === 'SAAS_SUPPORT') return 'SAAS_SUPPORT_L1';
  if (upper === 'SAAS_OPS') return 'SAAS_SUPPORT_L2';
  if (upper === 'SAAS_MARKETING') return 'SAAS_MARKETING_GROWTH';
  if (upper === 'SAAS_CS_ANALYST') return 'SAAS_PRODUCT_ANALYST';
  if (CANONICAL_SAAS_ROLES.includes(upper)) return upper;
  return null;
}

export function isControlPlaneRole(role) {
  return CONTROL_PLANE_ROLE_SET.has(String(role || '').trim().toUpperCase());
}

export function filterTenantDirectory(personas, tenantId) {
  return (personas || []).filter(
    (p) => p.tenant_id === tenantId && !isControlPlaneRole(p.rol)
  );
}

export function assertTenantUserMutationAllowed(session, targetRole, existingPersona = null) {
  const actorIsControl = isControlPlaneRole(session?.rol);
  const targetIsControl = isControlPlaneRole(targetRole);
  const existingIsControl = existingPersona ? isControlPlaneRole(existingPersona.rol) : false;

  if (!actorIsControl && (targetIsControl || existingIsControl)) {
    throw new Error(
      'TENANT_ISOLATION_VIOLATION: Un administrador de cliente no puede visualizar, asignar ni modificar cuentas del Control Plane SaaS.'
    );
  }
  if (!actorIsControl && targetRole && !TENANT_ASSIGNABLE_ROLE_SET.has(String(targetRole).toUpperCase())) {
    throw new Error(`Rol no permitido en Tenant Plane: '${targetRole}'.`);
  }
}

export function isBlockedEndpointUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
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

export function maskSecretKey(rawKey) {
  const clean = String(rawKey || '').trim();
  if (!clean) return null;
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••••${clean.slice(-4)}`;
}

export function createDefaultRegionalPods() {
  return [
    {
      pod_code: 'MX-NORTE',
      nombre: 'México Norte & Frontera',
      timezone_default: 'America/Monterrey',
      idiomas: ['es-MX', 'en-US'],
      activo: true
    },
    {
      pod_code: 'MX-BAJIO',
      nombre: 'México Bajío & Occidente',
      timezone_default: 'America/Mexico_City',
      idiomas: ['es-MX', 'en-US'],
      activo: true
    },
    {
      pod_code: 'LATAM',
      nombre: 'Latinoamérica & Caribe',
      timezone_default: 'America/Bogota',
      idiomas: ['es-419', 'pt-BR'],
      activo: true
    },
    {
      pod_code: 'NA-EU',
      nombre: 'Norteamérica & Europa',
      timezone_default: 'America/New_York',
      idiomas: ['en-US', 'de-DE', 'es-ES'],
      activo: true
    }
  ];
}

export function createDefaultSaasStaffMembers() {
  const nowIso = new Date().toISOString();
  return [
    {
      staff_id: 'STF-OWNER-01',
      email: 'ernesto.quijada@electrotech-ems.com',
      nombre_completo: 'Ernesto Quijada',
      saas_role: 'SAAS_OWNER',
      assigned_pods: ['MX-NORTE', 'MX-BAJIO', 'LATAM', 'NA-EU'],
      mfa_enforced: true,
      activo: true,
      updated_at: nowIso
    },
    {
      staff_id: 'STF-SALES-01',
      email: 'sofia.ramirez@esdcloud.io',
      nombre_completo: 'Sofía Ramírez (Ventas B2B)',
      saas_role: 'SAAS_SALES_B2B',
      assigned_pods: ['MX-NORTE', 'MX-BAJIO', 'LATAM', 'NA-EU'],
      mfa_enforced: true,
      activo: true,
      updated_at: nowIso
    },
    {
      staff_id: 'STF-MKTG-01',
      email: 'diego.castillo@esdcloud.io',
      nombre_completo: 'Diego Castillo (Marketing & CMS)',
      saas_role: 'SAAS_MARKETING_GROWTH',
      assigned_pods: ['MX-NORTE', 'MX-BAJIO', 'LATAM', 'NA-EU'],
      mfa_enforced: true,
      activo: true,
      updated_at: nowIso
    },
    {
      staff_id: 'STF-SUP-L1-01',
      email: 'valeria.soto@esdcloud.io',
      nombre_completo: 'Valeria Soto (Soporte L1 Bajío)',
      saas_role: 'SAAS_SUPPORT_L1',
      assigned_pods: ['MX-BAJIO'],
      mfa_enforced: true,
      activo: true,
      updated_at: nowIso
    },
    {
      staff_id: 'STF-SUP-L2-01',
      email: 'hector.navarro@esdcloud.io',
      nombre_completo: 'Héctor Navarro (Soporte L2 Norte/LATAM)',
      saas_role: 'SAAS_SUPPORT_L2',
      assigned_pods: ['MX-NORTE', 'LATAM'],
      mfa_enforced: true,
      activo: true,
      updated_at: nowIso
    },
    {
      staff_id: 'STF-SUP-L2-02',
      email: 'marcos.delgado@esdcloud.io',
      nombre_completo: 'Marcos Delgado (Soporte L2 Bajío)',
      saas_role: 'SAAS_SUPPORT_L2',
      assigned_pods: ['MX-BAJIO'],
      mfa_enforced: true,
      activo: true,
      updated_at: nowIso
    },
    {
      staff_id: 'STF-DIR-01',
      email: 'patricia.vega@esdcloud.io',
      nombre_completo: 'Patricia Vega (Dirección Corporativa)',
      saas_role: 'SAAS_CORPORATE_DIRECTOR',
      assigned_pods: ['MX-NORTE', 'MX-BAJIO', 'LATAM', 'NA-EU'],
      mfa_enforced: true,
      activo: true,
      updated_at: nowIso
    },
    {
      staff_id: 'STF-PROD-01',
      email: 'camila.morales@esdcloud.io',
      nombre_completo: 'Camila Morales (Product & UX Analytics)',
      saas_role: 'SAAS_PRODUCT_ANALYST',
      assigned_pods: ['MX-NORTE', 'MX-BAJIO', 'LATAM', 'NA-EU'],
      mfa_enforced: true,
      activo: true,
      updated_at: nowIso
    }
  ];
}

export function createDefaultAiModelRegistry() {
  const nowIso = new Date().toISOString();
  return [
    {
      registry_id: 'REG-LIGHT-PRIMARY',
      provider_type: 'GOOGLE_GEMINI',
      model_id: 'gemini-latest-flash',
      display_name: 'Fast Gatekeeper Tier (Google)',
      task_tier: 'LIGHT_GATEKEEPER',
      endpoint_base_url: null,
      max_context_tokens: 1000000,
      cost_tier_label: 'LOW_COST',
      activo: true,
      updated_by: 'system@esdcloud.io',
      updated_at: nowIso
    },
    {
      registry_id: 'REG-REASONING-PRIMARY',
      provider_type: 'ANTHROPIC',
      model_id: 'claude-latest-sonnet',
      display_name: 'Deep Reasoning Engineering Tier (Anthropic)',
      task_tier: 'DEEP_REASONING',
      endpoint_base_url: null,
      max_context_tokens: 200000,
      cost_tier_label: 'PRO_REASONING',
      activo: true,
      updated_by: 'system@esdcloud.io',
      updated_at: nowIso
    },
    {
      registry_id: 'REG-REASONING-FALLBACK',
      provider_type: 'OPENAI',
      model_id: 'gpt-latest-reasoning',
      display_name: 'Enterprise Reasoning Fallback (OpenAI)',
      task_tier: 'DEEP_REASONING',
      endpoint_base_url: null,
      max_context_tokens: 128000,
      cost_tier_label: 'PRO_REASONING',
      activo: true,
      updated_by: 'system@esdcloud.io',
      updated_at: nowIso
    },
    {
      registry_id: 'REG-EMBED-PRIMARY',
      provider_type: 'GOOGLE_GEMINI',
      model_id: 'text-embedding-latest',
      display_name: 'Vector Indexer 768d (pgvector)',
      task_tier: 'EMBEDDING',
      endpoint_base_url: null,
      max_context_tokens: 8192,
      cost_tier_label: 'EMBEDDING_TIER',
      activo: true,
      updated_by: 'system@esdcloud.io',
      updated_at: nowIso
    }
  ];
}

export function createDefaultAiPlatformPolicies() {
  const nowIso = new Date().toISOString();
  const basePrompt =
    'Eres un Ingeniero Senior ANSI/ESD S20.20. Prioriza siempre N1 (SOP del cliente) > N2 (Normas internacionales) > N3 (Manual OEM) > N4 (Telemetría). Prohibido inventar lecturas o revelar datos cross-tenant.';
  return [
    {
      plan_codigo: 'STARTER_EPA',
      light_model_registry_id: 'REG-LIGHT-PRIMARY',
      reasoning_model_registry_id: 'REG-LIGHT-PRIMARY',
      fallback_registry_ids: ['REG-REASONING-FALLBACK'],
      monthly_token_quota: 500000,
      max_output_tokens: 1024,
      master_system_prompt: basePrompt,
      enable_product_guide: true,
      enable_industry_bp_n4: false,
      updated_at: nowIso,
      updated_by: 'system@esdcloud.io'
    },
    {
      plan_codigo: 'PRO_MULTI_SITE',
      light_model_registry_id: 'REG-LIGHT-PRIMARY',
      reasoning_model_registry_id: 'REG-REASONING-PRIMARY',
      fallback_registry_ids: ['REG-REASONING-FALLBACK', 'REG-LIGHT-PRIMARY'],
      monthly_token_quota: 2500000,
      max_output_tokens: 2048,
      master_system_prompt: basePrompt,
      enable_product_guide: true,
      enable_industry_bp_n4: true,
      updated_at: nowIso,
      updated_by: 'system@esdcloud.io'
    },
    {
      plan_codigo: 'ENTERPRISE_AI',
      light_model_registry_id: 'REG-LIGHT-PRIMARY',
      reasoning_model_registry_id: 'REG-REASONING-PRIMARY',
      fallback_registry_ids: ['REG-REASONING-FALLBACK', 'REG-LIGHT-PRIMARY'],
      monthly_token_quota: 10000000,
      max_output_tokens: 4096,
      master_system_prompt: basePrompt,
      enable_product_guide: true,
      enable_industry_bp_n4: true,
      updated_at: nowIso,
      updated_by: 'system@esdcloud.io'
    }
  ];
}

export function createDefaultReportExportPolicy() {
  return {
    default_format: 'PDF',
    time_scope: 'LAST_90_DAYS',
    max_records_per_section: 25,
    allow_user_override_in_drawer: true,
    include_compliance_kpi_header: true,
    sections: {
      general_info: true,
      technical_readings: true,
      capa_resolutions: true
    }
  };
}

export function ensureOla5ControlPlaneState(db) {
  let dirty = false;
  if (!db.controlPlane) {
    db.controlPlane = {};
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.regionalPods) || db.controlPlane.regionalPods.length === 0) {
    db.controlPlane.regionalPods = createDefaultRegionalPods();
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.saasStaffMembers) || db.controlPlane.saasStaffMembers.length === 0) {
    db.controlPlane.saasStaffMembers = createDefaultSaasStaffMembers();
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.aiModelRegistry) || db.controlPlane.aiModelRegistry.length === 0) {
    db.controlPlane.aiModelRegistry = createDefaultAiModelRegistry();
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.aiPlatformPolicies) || db.controlPlane.aiPlatformPolicies.length === 0) {
    db.controlPlane.aiPlatformPolicies = createDefaultAiPlatformPolicies();
    dirty = true;
  }

  for (const tenant of Object.values(db.tenants || {})) {
    if (!tenant.pod_code) {
      tenant.pod_code = 'MX-BAJIO';
      dirty = true;
    }
    if (!tenant.aiGovernancePolicy) {
      tenant.aiGovernancePolicy = {
        tenant_id: tenant.tenant_id,
        copilot_enabled: true,
        allowed_roles: ['CLIENT_ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR'],
        operational_tone: 'OPERATIVO_CONCISO',
        strict_sop_only_mode: false,
        active_sop_ids: [],
        byom_enabled: false,
        byom_provider_type: null,
        byom_endpoint_url: null,
        byom_model_id: null,
        byom_api_key_encrypted: null,
        byom_api_key_masked: null,
        updated_at: new Date().toISOString(),
        updated_by: 'system@esdcloud.io'
      };
      dirty = true;
    }
    if (!tenant.reportExportPolicy) {
      tenant.reportExportPolicy =
        tenant.brandingTheme?.ui?.report_export_policy || createDefaultReportExportPolicy();
      dirty = true;
    }
  }
  return dirty;
}

export function serializeTenantAiGovernance(tenant) {
  const p = tenant.aiGovernancePolicy;
  return {
    tenant_id: tenant.tenant_id,
    copilot_enabled: Boolean(p.copilot_enabled),
    allowed_roles: Array.isArray(p.allowed_roles) ? p.allowed_roles : ['CLIENT_ADMIN', 'SUPERVISOR'],
    operational_tone: p.operational_tone || 'OPERATIVO_CONCISO',
    strict_sop_only_mode: Boolean(p.strict_sop_only_mode),
    active_sop_ids: Array.isArray(p.active_sop_ids) ? p.active_sop_ids : [],
    byom_enabled: Boolean(p.byom_enabled),
    byom_provider_type: p.byom_provider_type || null,
    byom_endpoint_url: p.byom_endpoint_url || null,
    byom_model_id: p.byom_model_id || null,
    byom_has_api_key: Boolean(p.byom_api_key_encrypted),
    byom_api_key_masked: p.byom_api_key_masked || null,
    updated_at: p.updated_at || new Date().toISOString(),
    updated_by: p.updated_by || null
  };
}

export function saveRegionalPodRecord(db, payload) {
  ensureOla5ControlPlaneState(db);
  const code = String(payload?.pod_code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const nombre = String(payload?.nombre || '').trim();
  if (!code || code.length < 2) {
    return { success: false, error: 'El código de Pod Regional es obligatorio (ej. MX-NORTE).' };
  }
  if (!nombre) {
    return { success: false, error: 'El nombre descriptivo del Pod Regional es obligatorio.' };
  }
  const idiomas = Array.isArray(payload?.idiomas)
    ? payload.idiomas.map((x) => String(x).trim()).filter(Boolean)
    : String(payload?.idiomas || 'es-MX')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);

  const record = {
    pod_code: code,
    nombre,
    timezone_default: String(payload?.timezone_default || 'America/Mexico_City').trim(),
    idiomas: idiomas.length > 0 ? idiomas : ['es-MX'],
    activo: payload?.activo !== false
  };
  const idx = db.controlPlane.regionalPods.findIndex((p) => p.pod_code === code);
  if (idx >= 0) db.controlPlane.regionalPods[idx] = record;
  else db.controlPlane.regionalPods.push(record);
  return { success: true, pod: record };
}

export function saveSaasStaffMemberRecord(db, payload) {
  ensureOla5ControlPlaneState(db);
  const email = String(payload?.email || '').trim().toLowerCase();
  const nombreCompleto = String(payload?.nombre_completo || payload?.nombre || '').trim();
  const canonicalRole = normalizeControlPlaneRole(payload?.saas_role);
  if (!email.includes('@')) return { success: false, error: 'Email corporativo SaaS inválido.' };
  if (!nombreCompleto) return { success: false, error: 'Nombre del colaborador SaaS obligatorio.' };
  if (!canonicalRole) {
    return { success: false, error: `Rol SaaS inválido: '${payload?.saas_role}'.` };
  }
  const validPodCodes = new Set(db.controlPlane.regionalPods.map((p) => p.pod_code));
  const assignedPods = (Array.isArray(payload?.assigned_pods) ? payload.assigned_pods : [])
    .map((p) => String(p).trim().toUpperCase())
    .filter((p) => validPodCodes.has(p));

  const existingIdx = db.controlPlane.saasStaffMembers.findIndex(
    (s) => s.email.toLowerCase() === email || (payload?.staff_id && s.staff_id === payload.staff_id)
  );
  const staffId =
    existingIdx >= 0
      ? db.controlPlane.saasStaffMembers[existingIdx].staff_id
      : `STF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const record = {
    staff_id: staffId,
    email,
    nombre_completo: nombreCompleto,
    saas_role: canonicalRole,
    assigned_pods: canonicalRole === 'SAAS_OWNER' ? Array.from(validPodCodes) : assignedPods,
    mfa_enforced: payload?.mfa_enforced !== false,
    activo: payload?.activo !== false,
    updated_at: new Date().toISOString()
  };
  if (existingIdx >= 0) db.controlPlane.saasStaffMembers[existingIdx] = record;
  else db.controlPlane.saasStaffMembers.push(record);

  const personaIdx = (db.personas || []).findIndex((p) => p.email.toLowerCase() === email);
  const personaRecord = {
    email,
    nombre: `${nombreCompleto} (${canonicalRole})`,
    rol: canonicalRole,
    tenant_id: 'TNT-ELECTRO-01',
    org_id: 'ORG-ELECTRO-GLOBAL',
    id_planta: 'GLOBAL',
    idp: 'MICROSOFT_ENTRA_OIDC',
    activo: record.activo,
    ultimo_acceso: new Date().toISOString()
  };
  if (personaIdx >= 0) db.personas[personaIdx] = { ...db.personas[personaIdx], ...personaRecord };
  else db.personas.push(personaRecord);

  return { success: true, staff: record };
}

export function saveAiModelRegistryEntryRecord(db, payload) {
  ensureOla5ControlPlaneState(db);
  const provider = String(payload?.provider_type || '').trim().toUpperCase();
  const modelId = String(payload?.model_id || '').trim();
  const displayName = String(payload?.display_name || '').trim();
  const taskTier = String(payload?.task_tier || '').trim().toUpperCase();
  const endpoint = payload?.endpoint_base_url ? String(payload.endpoint_base_url).trim() : null;

  if (!VALID_AI_PROVIDERS.has(provider)) {
    return { success: false, error: `Proveedor de IA no soportado: '${provider}'.` };
  }
  if (!modelId || modelId.length < 2) {
    return { success: false, error: 'El identificador dinámico model_id es obligatorio.' };
  }
  if (!displayName) {
    return { success: false, error: 'El nombre visible display_name es obligatorio.' };
  }
  if (!VALID_AI_TIERS.has(taskTier)) {
    return { success: false, error: `Nivel de tarea inválido: '${taskTier}'.` };
  }
  if (endpoint && isBlockedEndpointUrl(endpoint)) {
    return { success: false, error: 'endpoint_base_url debe ser HTTPS público válido (anti-SSRF).' };
  }

  const registryId =
    String(payload?.registry_id || '').trim() ||
    `REG-${provider.slice(0, 4)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const record = {
    registry_id: registryId,
    provider_type: provider,
    model_id: modelId,
    display_name: displayName,
    task_tier: taskTier,
    endpoint_base_url: endpoint,
    max_context_tokens: Math.max(1024, Number(payload?.max_context_tokens || 128000)),
    cost_tier_label: String(payload?.cost_tier_label || 'STANDARD').trim().toUpperCase(),
    activo: payload?.activo !== false,
    updated_by: String(payload?.updated_by || 'saas-owner@esdcloud.io'),
    updated_at: new Date().toISOString()
  };

  const idx = db.controlPlane.aiModelRegistry.findIndex((r) => r.registry_id === registryId);
  if (idx >= 0) db.controlPlane.aiModelRegistry[idx] = record;
  else db.controlPlane.aiModelRegistry.unshift(record);
  return { success: true, entry: record };
}

export function deleteAiModelRegistryEntryRecord(db, registryId) {
  ensureOla5ControlPlaneState(db);
  const id = String(registryId || '').trim();
  const inUse = db.controlPlane.aiPlatformPolicies.some(
    (p) => p.light_model_registry_id === id || p.reasoning_model_registry_id === id
  );
  if (inUse) {
    return {
      success: false,
      error: 'Este modelo está asignado como primario en un plan comercial. Reasigna el plan antes de eliminarlo.'
    };
  }
  const before = db.controlPlane.aiModelRegistry.length;
  db.controlPlane.aiModelRegistry = db.controlPlane.aiModelRegistry.filter((r) => r.registry_id !== id);
  if (db.controlPlane.aiModelRegistry.length === before) {
    return { success: false, error: `Modelo '${id}' no encontrado en el registro.` };
  }
  for (const pol of db.controlPlane.aiPlatformPolicies) {
    pol.fallback_registry_ids = (pol.fallback_registry_ids || []).filter((fid) => fid !== id);
  }
  return { success: true, message: `Modelo ${id} eliminado del registro.` };
}

export function saveAiPlatformPolicyRecord(db, session, payload) {
  ensureOla5ControlPlaneState(db);
  const planCode = String(payload?.plan_codigo || '').trim().toUpperCase();
  if (!planCode) return { success: false, error: 'plan_codigo es obligatorio.' };

  const regIds = new Set(db.controlPlane.aiModelRegistry.map((r) => r.registry_id));
  const lightId = payload?.light_model_registry_id || null;
  const reasonId = payload?.reasoning_model_registry_id || null;
  if (lightId && !regIds.has(lightId)) {
    return { success: false, error: `light_model_registry_id '${lightId}' no existe en ai_model_registry.` };
  }
  if (reasonId && !regIds.has(reasonId)) {
    return { success: false, error: `reasoning_model_registry_id '${reasonId}' no existe en ai_model_registry.` };
  }
  const fallbacks = (Array.isArray(payload?.fallback_registry_ids) ? payload.fallback_registry_ids : []).filter(
    (id) => regIds.has(id)
  );

  const record = {
    plan_codigo: planCode,
    light_model_registry_id: lightId,
    reasoning_model_registry_id: reasonId,
    fallback_registry_ids: fallbacks,
    monthly_token_quota: Math.max(10000, Number(payload?.monthly_token_quota || 1000000)),
    max_output_tokens: Math.max(256, Math.min(32768, Number(payload?.max_output_tokens || 2048))),
    master_system_prompt: String(payload?.master_system_prompt || '').trim(),
    enable_product_guide: payload?.enable_product_guide !== false,
    enable_industry_bp_n4: Boolean(payload?.enable_industry_bp_n4),
    updated_at: new Date().toISOString(),
    updated_by: session?.email || 'saas-owner@esdcloud.io'
  };

  const idx = db.controlPlane.aiPlatformPolicies.findIndex((p) => p.plan_codigo === planCode);
  if (idx >= 0) db.controlPlane.aiPlatformPolicies[idx] = record;
  else db.controlPlane.aiPlatformPolicies.push(record);
  return { success: true, policy: record };
}

export function saveTenantAiGovernanceRecord(tenant, session, payload) {
  const validTones = new Set(['TECNICO_AUDITOR', 'OPERATIVO_CONCISO', 'DIDACTICO_PISO']);
  const tone = validTones.has(payload?.operational_tone) ? payload.operational_tone : 'OPERATIVO_CONCISO';
  const allowedRoles = (Array.isArray(payload?.allowed_roles) ? payload.allowed_roles : [])
    .map((r) => String(r).trim().toUpperCase())
    .filter((r) => TENANT_ASSIGNABLE_ROLE_SET.has(r));

  const byomEnabled = Boolean(payload?.byom_enabled);
  let byomProvider = payload?.byom_provider_type ? String(payload.byom_provider_type).trim().toUpperCase() : null;
  let byomEndpoint = payload?.byom_endpoint_url ? String(payload.byom_endpoint_url).trim() : null;
  let byomModelId = payload?.byom_model_id ? String(payload.byom_model_id).trim() : null;

  if (byomEnabled) {
    if (!byomProvider || !VALID_AI_PROVIDERS.has(byomProvider)) {
      return { success: false, error: 'Selecciona un proveedor BYOM válido.' };
    }
    if (!byomModelId) {
      return { success: false, error: 'Especifica el model_id para tu endpoint BYOM.' };
    }
    if ((byomProvider === 'AZURE_OPENAI' || byomProvider === 'OPENAI_COMPATIBLE') && !byomEndpoint) {
      return { success: false, error: `El proveedor ${byomProvider} requiere una URL de endpoint HTTPS.` };
    }
    if (byomEndpoint && isBlockedEndpointUrl(byomEndpoint)) {
      return {
        success: false,
        error: 'URL de endpoint BYOM rechazada: debe ser HTTPS público (protección anti-SSRF).'
      };
    }
  } else {
    byomProvider = byomProvider && VALID_AI_PROVIDERS.has(byomProvider) ? byomProvider : null;
  }

  const prev = tenant.aiGovernancePolicy || {};
  let encryptedKey = prev.byom_api_key_encrypted || null;
  let maskedKey = prev.byom_api_key_masked || null;
  const incomingRawKey = String(payload?.byom_api_key_raw || '').trim();
  if (incomingRawKey && !incomingRawKey.includes('••••')) {
    encryptedKey = encryptByomSecret(incomingRawKey);
    maskedKey = maskSecretKey(incomingRawKey);
  }

  tenant.aiGovernancePolicy = {
    tenant_id: tenant.tenant_id,
    copilot_enabled: payload?.copilot_enabled !== false,
    allowed_roles: allowedRoles.length > 0 ? allowedRoles : ['CLIENT_ADMIN', 'SUPERVISOR'],
    operational_tone: tone,
    strict_sop_only_mode: Boolean(payload?.strict_sop_only_mode),
    active_sop_ids: Array.isArray(payload?.active_sop_ids) ? payload.active_sop_ids : prev.active_sop_ids || [],
    byom_enabled: byomEnabled,
    byom_provider_type: byomProvider,
    byom_endpoint_url: byomEndpoint,
    byom_model_id: byomModelId,
    byom_api_key_encrypted: encryptedKey,
    byom_api_key_masked: maskedKey,
    updated_at: new Date().toISOString(),
    updated_by: session?.email || 'client-admin@local'
  };

  return { success: true, policy: serializeTenantAiGovernance(tenant) };
}

export function getReportExportPolicyRecord(tenant) {
  if (!tenant.reportExportPolicy) {
    tenant.reportExportPolicy =
      tenant.brandingTheme?.ui?.report_export_policy || createDefaultReportExportPolicy();
  }
  return { success: true, policy: tenant.reportExportPolicy };
}

export function saveReportExportPolicyRecord(tenant, payload) {
  const current = tenant.reportExportPolicy || createDefaultReportExportPolicy();
  const validFormats = new Set(['PDF', 'XLSX']);
  const validScopes = new Set([
    'LAST_30_DAYS',
    'LAST_90_DAYS',
    'LAST_10_AUDITS',
    'LAST_12_MONTHS',
    'ALL_HISTORY'
  ]);
  const next = {
    default_format: validFormats.has(payload?.default_format)
      ? payload.default_format
      : current.default_format || 'PDF',
    time_scope: validScopes.has(payload?.time_scope)
      ? payload.time_scope
      : current.time_scope || 'LAST_90_DAYS',
    max_records_per_section: Math.max(
      5,
      Math.min(200, Number(payload?.max_records_per_section || current.max_records_per_section || 25))
    ),
    allow_user_override_in_drawer:
      typeof payload?.allow_user_override_in_drawer === 'boolean'
        ? payload.allow_user_override_in_drawer
        : current.allow_user_override_in_drawer !== false,
    include_compliance_kpi_header:
      typeof payload?.include_compliance_kpi_header === 'boolean'
        ? payload.include_compliance_kpi_header
        : current.include_compliance_kpi_header !== false,
    sections: {
      general_info:
        typeof payload?.sections?.general_info === 'boolean'
          ? payload.sections.general_info
          : current.sections?.general_info !== false,
      technical_readings:
        typeof payload?.sections?.technical_readings === 'boolean'
          ? payload.sections.technical_readings
          : current.sections?.technical_readings !== false,
      capa_resolutions:
        typeof payload?.sections?.capa_resolutions === 'boolean'
          ? payload.sections.capa_resolutions
          : current.sections?.capa_resolutions !== false
    }
  };
  tenant.reportExportPolicy = next;
  if (tenant.brandingTheme?.ui) {
    tenant.brandingTheme.ui.report_export_policy = next;
  }
  return { success: true, policy: next };
}
