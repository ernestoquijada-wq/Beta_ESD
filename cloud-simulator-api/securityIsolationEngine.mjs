import crypto from 'node:crypto';
import { isControlPlaneRole, normalizeControlPlaneRole } from './ola5Sprint1Engine.mjs';
export { encryptByomSecret, decryptByomSecret } from './vaultStorageEngine.mjs';

export const PUBLIC_OR_BOOTSTRAP_RPC_OPS = new Set([
  'getUserSession',
  'getInitialWorkspacePayload',
  'refreshCorporateSsoToken',
  'getCommercialPlansCatalog',
  'provisionCommercialTrialSignup',
]);

export class HttpAuthError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.name = 'HttpAuthError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Resuelve el contexto autenticado sin comportamiento fail-open:
 *  - Si viene Bearer JWT, DEBE ser válido y vigente (jamás cae a activePersonaEmail).
 *  - Si no viene Bearer JWT, solo se permiten operaciones de bootstrap/públicas.
 *  - Solo SAAS_OWNER puede seleccionar otro tenant vía X-Tenant-ID o body.tenantId.
 */
export function resolveAuthenticatedRequestContext(
  db,
  req,
  body,
  operation,
  verifyJwtToken,
  issueJwtForPersona
) {
  const authHeader = String(req?.headers?.authorization || '');
  const hasBearer = authHeader.startsWith('Bearer ');
  const bearer = hasBearer ? authHeader.slice(7).trim() : '';

  if (hasBearer) {
    const verified = verifyJwtToken(bearer);
    if (!verified.valid) {
      throw new HttpAuthError(
        401,
        'AUTH_INVALID_TOKEN',
        `Sesión corporativa rechazada (${verified.reason || 'JWT inválido'}). Inicia sesión nuevamente.`
      );
    }
    const email = String(verified.claims?.email || '').toLowerCase();
    const persona = (db.personas || []).find((p) => String(p.email || '').toLowerCase() === email);
    if (!persona) {
      throw new HttpAuthError(401, 'AUTH_UNKNOWN_PRINCIPAL', 'Identidad JWT no registrada en el directorio activo.');
    }
    const canonicalRole = normalizeControlPlaneRole(persona.rol) || String(persona.rol || '').toUpperCase();
    const claimTenantId = String(verified.claims?.['custom:tenant_id'] || persona.tenant_id || '').trim();
    const overrideTenant =
      canonicalRole === 'SAAS_OWNER'
        ? String(req?.headers?.['x-tenant-id'] || body?.tenantId || '').trim()
        : '';
    const effectiveTenantId = overrideTenant || claimTenantId;
    const tenant = db.tenants?.[effectiveTenantId] || db.tenants?.[persona.tenant_id];
    if (!tenant) {
      throw new HttpAuthError(403, 'TENANT_NOT_FOUND', `Empresa '${effectiveTenantId}' no autorizada o inexistente.`);
    }
    return {
      authenticated: true,
      persona,
      tenant,
      claims: verified.claims,
      session: issueJwtForPersona(persona, tenant),
    };
  }

  if (!PUBLIC_OR_BOOTSTRAP_RPC_OPS.has(operation)) {
    throw new HttpAuthError(
      401,
      'AUTH_REQUIRED',
      `Autenticación Bearer JWT obligatoria para invocar '${operation}'.`
    );
  }

  const persona =
    (db.personas || []).find(
      (p) => String(p.email || '').toLowerCase() === String(db.activePersonaEmail || '').toLowerCase()
    ) || db.personas?.[0];
  const tenant = db.tenants?.[persona?.tenant_id] || Object.values(db.tenants || {})[0];
  return {
    authenticated: false,
    persona,
    tenant,
    claims: null,
    session: issueJwtForPersona(persona, tenant),
  };
}

export function assertTenantPlaneAccess(session, tenant, db) {
  const role = String(session?.rol || '').toUpperCase();
  const canonical = normalizeControlPlaneRole(role) || role;
  if (canonical === 'SAAS_OWNER') return;

  if (isControlPlaneRole(role)) {
    const canUseJit = canonical === 'SAAS_SUPPORT_L1' || canonical === 'SAAS_SUPPORT_L2';
    const nowMs = Date.now();
    const activeGrant = canUseJit
      ? (db?.controlPlane?.supportJitGrants || []).find((g) => {
          if (g.tenant_id !== tenant?.tenant_id) return false;
          if (g.revoked_at_utc) return false;
          if (g.status && g.status !== 'ACTIVE') return false;
          const expRaw = g.expires_at_utc || g.expires_at;
          return expRaw ? new Date(expRaw).getTime() > nowMs : false;
        })
      : null;
    if (!activeGrant) {
      throw new HttpAuthError(
        403,
        'TENANT_PLANE_ISOLATION_DENIED',
        `Aislamiento Zero Standing Access: el rol de Control Plane '${canonical}' no puede leer ni operar datos del Tenant '${tenant?.tenant_id}' sin un Token JIT 24h activo.`
      );
    }
    return;
  }

  if (session?.tenant_id && tenant?.tenant_id && session.tenant_id !== tenant.tenant_id) {
    throw new HttpAuthError(
      403,
      'CROSS_TENANT_ACCESS_DENIED',
      `Aislamiento multi-tenant: tu sesión (${session.tenant_id}) no tiene acceso a '${tenant.tenant_id}'.`
    );
  }
}

export function isTrialExpired(tenant, nowDate = new Date()) {
  const status = String(tenant?.entitlements?.estado_suscripcion || 'ACTIVO').toUpperCase();
  if (status !== 'TRIAL') return false;
  const trialEnd = tenant?.entitlements?.trial_ends_at;
  if (!trialEnd) return false;
  const endMs = new Date(trialEnd).getTime();
  return Number.isFinite(endMs) && endMs < nowDate.getTime();
}

export function assertPlanQuotaAllowed(db, tenant, quotaKind) {
  const ent = tenant?.entitlements || {};
  if (quotaKind === 'sites') {
    const limit = Number(ent.max_sites);
    const current = (tenant?.plantas || []).filter((p) => p.activo !== 'BAJA').length;
    if (Number.isFinite(limit) && limit > 0 && current >= limit) {
      throw new HttpAuthError(
        403,
        'PLAN_QUOTA_EXCEEDED',
        `Cuota de plan excedida: máximo ${limit} planta(s) en tu plan ${ent.plan_codigo || ''}. Actualiza tu plan en Suscripción y Facturación.`
      );
    }
  } else if (quotaKind === 'assets') {
    const limit = Number(ent.max_assets);
    const current = (tenant?.activos || []).filter((a) => a.estado !== 'BAJA').length;
    if (Number.isFinite(limit) && limit > 0 && current >= limit) {
      throw new HttpAuthError(
        403,
        'PLAN_QUOTA_EXCEEDED',
        `Cuota de plan excedida: máximo ${limit} estación(es)/activo(s) en tu plan ${ent.plan_codigo || ''}.`
      );
    }
  } else if (quotaKind === 'users') {
    const limit = Number(ent.max_users);
    const current = (db?.personas || []).filter(
      (p) => p.tenant_id === tenant?.tenant_id && !isControlPlaneRole(p.rol) && p.activo !== false
    ).length;
    if (Number.isFinite(limit) && limit > 0 && current >= limit) {
      throw new HttpAuthError(
        403,
        'PLAN_QUOTA_EXCEEDED',
        `Cuota de plan excedida: máximo ${limit} usuario(s) en tu plan ${ent.plan_codigo || ''}.`
      );
    }
  } else if (quotaKind === 'rtls_gateways') {
    const limit = Number(ent.max_rtls_gateways);
    const current = (tenant?.rtlsGateways || []).length;
    if (Number.isFinite(limit) && limit >= 0 && current >= limit) {
      throw new HttpAuthError(
        403,
        'PLAN_QUOTA_EXCEEDED',
        `Cuota de plan excedida: tu plan ${ent.plan_codigo || ''} permite máximo ${limit} gateway(s) RTLS.`
      );
    }
  } else if (quotaKind === 'ai') {
    const limit = Number(ent.ai_monthly_quota);
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const current = (tenant?.iaLogs || []).filter((l) => String(l.fecha || '').startsWith(monthPrefix)).length;
    if (Number.isFinite(limit) && limit > 0 && current >= limit) {
      throw new HttpAuthError(
        403,
        'AI_QUOTA_EXCEEDED',
        `Cuota mensual de Copiloto IA alcanzada (${current}/${limit}). Amplía tu plan o agrega un add-on de tokens.`
      );
    }
  }
}

/**
 * Crea una empresa 100% aislada y limpia (cero herencia de auditorías, tickets,
 * SOPs, gateways RTLS, mapeos SSO o activos de TNT-ELECTRO-01).
 */
export function createCleanIsolatedTenant(baseCatalogTenant, opts) {
  const tenantId = opts.tenantId;
  const orgId = opts.orgId;
  const razonSocial = opts.razonSocial;
  const plantId = opts.plantId || `PLT-${tenantId.replace(/^TNT-/, '')}-01`;
  const areaId = opts.areaId || `AREA-${tenantId.replace(/^TNT-/, '')}-01`;
  const podCode = String(opts.podCode || 'MX-BAJIO').trim().toUpperCase();
  const baseQuestions = JSON.parse(JSON.stringify(baseCatalogTenant?.preguntas || []));
  const baseForms = JSON.parse(JSON.stringify(baseCatalogTenant?.formularios || []));

  return {
    tenant_id: tenantId,
    org_id: orgId,
    razon_social: razonSocial,
    pod_code: podCode,
    brandingTheme: {
      nombre_empresa: razonSocial,
      color_primario: '#0f4c81',
      theme_mode: 'CORPORATE_LIGHT',
      ui: {
        feature_flags: {
          schema_version: 'saas-tenant-config-v3',
          modules: JSON.parse(JSON.stringify(baseCatalogTenant?.brandingTheme?.ui?.feature_flags?.modules || {})),
        },
      },
    },
    entitlements: opts.entitlements,
    clickwrap: opts.clickwrap || null,
    onboardingChecklist: opts.onboardingChecklist || {
      sso_configurado: false,
      sops_cargados: false,
      primera_auditoria: false,
      turnos_definidos: true,
    },
    storageConfig: {
      tenant_id: tenantId,
      storage_provider: 'MANAGED_S3_KMS',
      storage_bucket_uri: `s3://esd-control-managed-worm/${tenantId.toLowerCase()}`,
      regulatory_profile: 'GENERAL_MANUFACTURING',
      worm_retention_days: 1095,
      enforce_sha256_integrity: true,
      require_step_up_mfa_on_capa: false,
      updated_at: new Date().toISOString(),
    },
    triajePolicy: {
      tenant_id: tenantId,
      require_sso_for_qr_report: false,
      rate_limit_max_per_10m: 20,
    },
    plantas: [
      {
        id_planta: plantId,
        nombre_planta: `${razonSocial} · Planta Principal`,
        ubicacion: opts.ubicacion || podCode,
        timezone_iana: 'America/Mexico_City',
        activo: 'ACTIVO',
      },
    ],
    areas: [
      {
        id_area: areaId,
        id_planta: plantId,
        nombre_area: 'Línea EPA Inicial',
        color_etiqueta: '#1e40af',
      },
    ],
    activos: [],
    preguntas: baseQuestions,
    formularios: baseForms,
    auditorias: [],
    tickets: [],
    auditLogs: [],
    sopDocuments: [],
    sopChunks: [],
    rtlsGateways: [],
    rtlsTags: [],
    rtlsEvents: [],
    triajeFindings: [],
    preventiveOrders: [],
    ssoMappings: [],
    recommendations: [],
    predictiveRisks: [],
    webhooks: [],
    webhookDeliveries: [],
    invoices: [],
    notificaciones: [],
    iaLogs: [],
    turnos: [],
    assetSequenceLast: 0,
  };
}

export function issueStepUpMfaChallenge(db, tenant, session, action = 'CAPA_CLOSURE', nowDate = new Date()) {
  db.mfaChallenges = Array.isArray(db.mfaChallenges) ? db.mfaChallenges : [];
  const challengeId = `MFA-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(nowDate.getTime() + 300_000).toISOString();
  const record = {
    challenge_id: challengeId,
    tenant_id: tenant?.tenant_id || 'GLOBAL',
    actor_email: String(session?.email || '').toLowerCase(),
    action,
    code,
    method: 'TOTP',
    issued_at: nowDate.toISOString(),
    expires_at: expiresAt,
    consumed: false,
  };
  db.mfaChallenges.unshift(record);
  if (db.mfaChallenges.length > 200) db.mfaChallenges = db.mfaChallenges.slice(0, 200);
  return record;
}

export function verifyStepUpMfaChallenge(db, tenant, session, mfaPayload, nowDate = new Date()) {
  const challengeId = String(mfaPayload?.challenge_id || '').trim();
  if (!challengeId) return { checked: false, ok: true };
  const record = (db.mfaChallenges || []).find(
    (c) => c.challenge_id === challengeId && c.tenant_id === tenant?.tenant_id
  );
  if (!record) {
    return { checked: true, ok: false, code: 'STEP_UP_MFA_INVALID_CHALLENGE', error: 'Desafío Step-Up MFA no encontrado.' };
  }
  if (record.consumed) {
    return { checked: true, ok: false, code: 'STEP_UP_MFA_REPLAY', error: 'El código Step-Up MFA ya fue utilizado.' };
  }
  if (record.actor_email !== String(session?.email || '').toLowerCase()) {
    return { checked: true, ok: false, code: 'STEP_UP_MFA_ACTOR_MISMATCH', error: 'El desafío MFA pertenece a otro usuario.' };
  }
  if (new Date(record.expires_at).getTime() < nowDate.getTime()) {
    return { checked: true, ok: false, code: 'STEP_UP_MFA_EXPIRED', error: 'El desafío Step-Up MFA expiró (ventana 300s).' };
  }
  if (String(mfaPayload?.challenge_code || '').trim() !== record.code) {
    return { checked: true, ok: false, code: 'STEP_UP_MFA_INVALID_CODE', error: 'Código Step-Up MFA de 6 dígitos incorrecto.' };
  }
  record.consumed = true;
  record.consumed_at = nowDate.toISOString();
  return { checked: true, ok: true, method: record.method, verified_at_utc: record.consumed_at };
}

export function chunkSopMarkdownText(rawText, meta) {
  const paragraphs = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const chunks = [];
  let secIdx = 1;
  for (const para of paragraphs) {
    const lines = para.split('\n');
    const firstLine = lines[0].trim();
    const isHeading = /^(#{1,4}\s+|§|\d+\.\d*\s+)/.test(firstLine);
    const sectionRef = isHeading ? firstLine.replace(/^#+\s*/, '§').slice(0, 80) : `§${secIdx}.1 Procedimiento`;
    const body = isHeading && lines.length > 1 ? lines.slice(1).join(' ').trim() : para;
    if (!body) continue;
    chunks.push({
      id_chunk: `${meta.idSopDoc}-CHK-${String(secIdx).padStart(3, '0')}`,
      tenant_id: meta.tenantId,
      id_sop_doc: meta.idSopDoc,
      id_planta: meta.idPlanta || null,
      standard_pack_code: meta.standardPackCode || 'ANSI_ESD_S2020',
      source_doc_id: meta.codigo,
      doc_title: `${meta.codigo} ${meta.titulo}`,
      section_ref: sectionRef,
      norma_referencia: 'SOP Interno Corporativo',
      tipo_activo_aplicable: meta.tipoActivoTarget || null,
      chunk_text: body.slice(0, 900),
    });
    secIdx++;
  }
  return chunks;
}

function parseNumericMeasurement(rawValue) {
  const s = String(rawValue || '').trim();
  if (!s) return null;
  const sci = s.match(/(-?\d+(?:\.\d+)?)\s*(?:×|x|\*)\s*10\^?\s*(-?\d+)/i);
  if (sci) {
    const mant = Number(sci[1]);
    const exp = Number(sci[2]);
    if (Number.isFinite(mant) && Number.isFinite(exp)) return mant * Math.pow(10, exp);
  }
  const num = s.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/i);
  if (num) {
    const val = Number(num[0]);
    if (Number.isFinite(val)) return val;
  }
  return null;
}

export function revalidateKioskAnswers(tenant, form, rawAnswers) {
  const qMap = new Map((tenant?.preguntas || []).map((q) => [q.id_pregunta, q]));
  const relMap = new Map((form?.relaciones || []).map((r) => [r.id_pregunta, r]));

  return (Array.isArray(rawAnswers) ? rawAnswers : []).map((ans) => {
    const q = qMap.get(ans.id_pregunta);
    if (!q) return ans;
    const rel = relMap.get(ans.id_pregunta);
    const tipo = String(q.tipo_dato || '').toUpperCase();
    const minLimit = rel?.valor_min_override ?? q.valor_min ?? null;
    const maxLimit = rel?.valor_max_override ?? q.valor_max ?? null;

    if (tipo === 'CIENTIFICA') {
      const val = parseNumericMeasurement(ans.valor_medido);
      const numericFromLog = typeof ans.valor_log10 === 'number' ? Math.pow(10, ans.valor_log10) : null;
      const effectiveVal = val !== null ? val : numericFromLog;
      if (effectiveVal !== null && Number.isFinite(effectiveVal)) {
        const min = minLimit !== null ? Number(minLimit) : 1e6;
        const max = maxLimit !== null ? Number(maxLimit) : 1e9;
        const cumple = effectiveVal >= min && effectiveVal <= max;
        const log10 = Number(Math.log10(Math.max(1e-6, effectiveVal)).toFixed(2));
        return { ...ans, valor_log10: log10, cumple };
      }
      return ans;
    }

    if (tipo === 'NUMERICA') {
      const val = parseNumericMeasurement(ans.valor_medido);
      const min = minLimit !== null && minLimit !== '' ? Number(minLimit) : null;
      const max = maxLimit !== null && maxLimit !== '' ? Number(maxLimit) : null;
      const cumple =
        val === null
          ? ans.cumple !== false
          : (min === null || val >= min) && (max === null || val <= max);
      return { ...ans, valor_log10: null, cumple };
    }

    return { ...ans, valor_log10: null };
  });
}

export function resolveAuthorizedVaultAccess(
  db,
  req,
  url,
  verifyJwtToken,
  resolveLocalVaultFile,
  verifyVaultTenantSignature
) {
  const vaultId = url.pathname.slice('/v1/vault/'.length).trim();
  const authHeader = String(req?.headers?.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const queryTenant = String(url.searchParams.get('tenant') || '').trim();
  const querySig = String(url.searchParams.get('sig') || '').trim();

  let expectedTenantId = null;
  let allowGlobalOwner = false;

  if (bearer) {
    const verified = verifyJwtToken(bearer);
    if (!verified.valid) {
      return { statusCode: 401, error: 'AUTH_INVALID_TOKEN: Token Bearer inválido para bóveda WORM.' };
    }
    const role = normalizeControlPlaneRole(verified.claims?.['custom:rol_asignado']) || verified.claims?.['custom:rol_asignado'];
    allowGlobalOwner = role === 'SAAS_OWNER';
    expectedTenantId = String(verified.claims?.['custom:tenant_id'] || '').trim();
  } else if (queryTenant && querySig) {
    if (!verifyVaultTenantSignature(vaultId, queryTenant, querySig)) {
      return { statusCode: 403, error: 'VAULT_SIGNATURE_INVALID: Firma HMAC de bóveda WORM inválida o alterada.' };
    }
    expectedTenantId = queryTenant;
  } else {
    return { statusCode: 401, error: 'VAULT_AUTH_REQUIRED: Se requiere JWT corporativo o firma HMAC del tenant para leer bóveda WORM.' };
  }

  const found = resolveLocalVaultFile(db, vaultId, { expectedTenantId, allowGlobalOwner });
  if (!found) {
    return { statusCode: 404, error: 'Archivo de bóveda WORM no encontrado.' };
  }
  if (found.forbidden) {
    return { statusCode: 403, error: found.error };
  }
  return { statusCode: 200, found };
}
