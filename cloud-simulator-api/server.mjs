import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  COMMERCIAL_PLANS,
  ROLES,
  createInitialDatabase,
  sanitizeTenantFeatureFlags
} from './seedData.mjs';
import {
  computeLexicalScore,
  GLOBAL_STANDARD_KNOWLEDGE,
  maskApiKey,
  resolveGeminiApiKey,
  runAgenticCopilot,
  runDynamicCapaRcaSuggestions
} from './copilotEngine.mjs';
import {
  computeNextAtomicAssetId,
  computeNextScheduledAudit,
  createDefaultLabelTemplates,
  createDefaultShiftsForPlants,
  evaluateTenantScheduledNotifications,
  isShiftOvernight,
  resolveActiveShift
} from './scheduleHelpers.mjs';
import {
  ALLOWED_WEBHOOK_EVENTS,
  deliverSingleWebhook,
  dispatchTenantWebhookEvent,
  maskWebhookSecret,
  sanitizeWebhookForResponse,
  validateWebhookTargetUrl
} from './webhookEngine.mjs';
import {
  buildLocalPresignedWormGrant,
  validateLocalCalibrationInterlock,
  validateLocalCapaQualityGate,
  validateLocalStepUpMfa
} from './complianceInterlocks.mjs';
import {
  buildDualCommercialRadarView,
  computeAssetLifecycleProfile,
  computeQrTriajeHmacSync,
  getTenantTriajePolicy,
  locateAssetAcrossTenants,
  recomputeTenantPredictiveRisks,
  resolvePublicTriajeContext,
  resolveTriajeFindingAction,
  schedulePreventiveOrderRecord,
  submitTriajeFindingRecord
} from './sprint3Engine.mjs';
import {
  extensionForMime,
  persistEvidenceToLocalVault,
  resolveLocalVaultFile,
  verifyVaultTenantSignature
} from './vaultStorageEngine.mjs';
import {
  HttpAuthError,
  assertPlanQuotaAllowed,
  assertTenantPlaneAccess,
  chunkSopMarkdownText,
  createCleanIsolatedTenant,
  isTrialExpired,
  issueStepUpMfaChallenge,
  resolveAuthenticatedRequestContext,
  resolveAuthorizedVaultAccess,
  revalidateKioskAnswers,
  verifyStepUpMfaChallenge
} from './securityIsolationEngine.mjs';
import {
  acknowledgeRtlsTagAlert,
  authenticateRtlsGateway,
  buildRtlsLiveSnapshot,
  deleteRtlsAssetTagRecord,
  deleteRtlsGatewayRecord,
  ingestRtlsTelemetryBatch,
  saveRtlsAssetTagRecord,
  saveRtlsGatewayRecord,
  simulateRtlsTelemetryScenario,
  testRtlsGatewayVendorConnection
} from './rtlsEngine.mjs';
import {
  appendEntityRevision,
  compareEntityRevisionsByCode,
  ensureOlaC45SeedAndRolesState,
  ensureRevisionLedgerStore,
  getEntityRevisionHistory,
  recordAutoRevisionForOperation
} from './revisionLedgerEngine.mjs';
import {
  createAiQuotaActivationOrder,
  createQuoteFromAiSignal,
  getAiFinOpsMonitorWorkspace,
  getCommercialAiRadarWorkspace,
  getSupportAiActivationQueue,
  resolveAiQuotaActivationOrder,
  saveAiPlanQuotaDefaults,
  setTenantCustomAiQuota,
} from './rayitoAssistantEngine.mjs';
import {
  assertTenantUserMutationAllowed,
  deleteAiModelRegistryEntryRecord,
  ensureOla5ControlPlaneState,
  filterTenantDirectory,
  getReportExportPolicyRecord,
  isControlPlaneRole,
  normalizeControlPlaneRole,
  saveAiModelRegistryEntryRecord,
  saveAiPlatformPolicyRecord,
  saveRegionalPodRecord,
  saveReportExportPolicyRecord,
  saveSaasStaffMemberRecord,
  saveTenantAiGovernanceRecord,
  serializeTenantAiGovernance
} from './ola5Sprint1Engine.mjs';
import {
  authenticateBiReadOnlyToken,
  createBiReadOnlyTokenRecord,
  deleteBiCustomDashboardRecord,
  deleteOrgHierarchyNodeRecord,
  ensureOla5Sprint2State,
  executeBiCanvasQueryForContext,
  exportBiDatasetWithToken,
  generateNextScopedAssetIdForTenant,
  getBiCanvasWorkspaceForContext,
  listBiReadOnlyTokensRecord,
  normalizeStandardPack,
  revokeBiReadOnlyTokenRecord,
  saveAssetSequenceScopeRecord,
  saveBiCustomDashboardRecord,
  saveOrgHierarchyNodeRecord,
  saveOrgLevelLabelsRecord
} from './ola5Sprint2Engine.mjs';
import {
  buildUxFrictionDashboardRecord,
  createSupportTicketRecord,
  ensureOla5Sprint3State,
  executeSupportJitActionRecord,
  getControlPlaneSupportQueueRecord,
  getSupportAgentAssistRecord,
  getTenantSupportWorkspaceRecord,
  grantTenantSupportJitTokenRecord,
  postSupportTicketMessageRecord,
  recordAnonymizedUxFrictionSignal,
  revokeTenantSupportJitTokenRecord,
  saveSupportFormSchemaRecord,
  saveSupportSlaPolicyRecord,
  updateSupportTicketStatusRecord
} from './ola5Sprint3Engine.mjs';
import {
  deleteCmsMediaAssetRecord,
  ensureOla5Sprint4State,
  getCmsStudioWorkspaceRecord,
  getPublicPricingCatalogRecord,
  getPublicPublishedCmsRecord,
  publishCmsVersionRecord,
  rollbackCmsVersionRecord,
  saveCmsDraftVersionRecord,
  saveCmsMediaAssetRecord,
  saveSaasPricingAddonRecord,
  saveSaasPricingPlanRecord
} from './ola5Sprint4Engine.mjs';
import {
  convertCommercialLeadToOrderRecord,
  createExecutiveTenantAccountRecord,
  ensureControlPlaneExecutiveState,
  getExecutiveCatalogAndSuppliersRecord,
  getExecutiveCustomerOrdersRecord,
  getExecutiveDirectionOverviewRecord,
  getExecutiveOnboardingAccountsRecord,
  recordCommercialCheckoutOrder,
  saveSaasCommercialCatalogItemRecord,
  saveSaasCustomerOrderRecord,
  saveSaasSupplierRecord,
  updateExecutiveTenantAccountRecord,
  updateSaasCustomerOrderStatusRecord
} from './controlPlaneExecutiveEngine.mjs';
import {
  computeLiveCustomerSuccessRadar,
  computeLiveGlobalPainHeatmap
} from './olaC5LiveExecutiveEngine.mjs';
import {
  assertPlatformModuleEnabledForContext,
  createDynamicWorkflowRecordForTenant,
  deleteDynamicWorkflowModuleRecord,
  ensureNoCodeOrchestratorState,
  getNoCodeRuntimeWorkspaceRecord,
  listDynamicWorkflowRecordsForTenant,
  saveDynamicWorkflowModuleRecord,
  savePlatformModuleRegistryEntryRecord,
  setPlatformModuleTenantOverrideRecord,
  transitionDynamicWorkflowRecordForTenant
} from './noCodeOrchestratorEngine.mjs';
import {
  buildConsolidatedAuditPackRecord,
  deleteCalibratedInstrumentRecord,
  deleteCustomFieldDefinitionRecord,
  deleteMultidisciplinaryTeamRecord,
  ensureOlaC4State,
  listCalibratedInstrumentsForTenant,
  resolveDisciplineRoutingForCapa,
  routeCapaTicketRecord,
  saveCalibratedInstrumentRecord,
  saveCustomFieldDefinitionRecord,
  saveMultidisciplinaryTeamRecord,
  syncUnifiedTopologyForTenant,
  validateCatalogInstrumentInterlock
} from './olaC4Engine.mjs';
import { ensureTenantIamOrgState } from './iamOrgCoreEngine.mjs';
import {
  activateEmployeeWebCredentials,
  authenticateKioskByEmployeePin,
  authenticateWebByEmployeeNumber,
  dispatchIamOrgRpcOperation,
  evaluateQrSmartOnboardingGate,
  evaluateTenantScheduleDeadlines,
  recordAuditCompletionAgainstSchedules,
  setupFirstAccessPinFromQrGate,
  submitQrOnboardingRegistration
} from './iamLifecycleAuthEngine.mjs';
import {
  dispatchDomainAreaConfigRpc,
  ensureControlPlaneDomainConfigState
} from './controlPlaneDomainConfigEngine.mjs';
import {
  commitBulkAssetsImportRecord,
  previewBulkAssetsImportRecord
} from './bulkAssetImportEngine.mjs';
import {
  completeTempPinSetup,
  dispatchAccessChatRpcOperation,
  ensureAccessChatState,
  openOrCreateChatThread,
  performDualAccessLogin,
  submitGuidedAccessRequest
} from './accessChatEngine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'aurora_local_db.json');
const PORT = Number(process.env.CLOUD_API_PORT || 4000);
const JWT_SECRET = process.env.CLOUD_JWT_SECRET || 'esd-cloud-local-hs256-signing-secret-2026';

function ensureTenantOperationalDefaults(db) {
  let dirty = false;
  for (const tenant of Object.values(db.tenants || {})) {
    for (const pl of tenant.plantas || []) {
      if (!pl.timezone_iana) {
        pl.timezone_iana = /m[eé]rida/i.test(pl.ubicacion || pl.nombre_planta || '')
          ? 'America/Merida'
          : 'America/Mexico_City';
        dirty = true;
      }
    }
    if (!Array.isArray(tenant.turnos) || tenant.turnos.length === 0) {
      tenant.turnos = createDefaultShiftsForPlants(tenant.plantas || []);
      dirty = true;
    }
    if (!Array.isArray(tenant.notificaciones)) {
      tenant.notificaciones = [];
      dirty = true;
    }
    if (!Array.isArray(tenant.labelTemplates) || tenant.labelTemplates.length === 0) {
      tenant.labelTemplates = createDefaultLabelTemplates();
      dirty = true;
    }
    if (typeof tenant.assetSequenceLast !== 'number') {
      const { nextNum } = computeNextAtomicAssetId(tenant.activos || [], 0);
      tenant.assetSequenceLast = Math.max(0, nextNum - 1);
      dirty = true;
    }
    if (!Array.isArray(tenant.webhooks)) {
      tenant.webhooks = [];
      dirty = true;
    }
    if (!Array.isArray(tenant.webhookDeliveries)) {
      tenant.webhookDeliveries = [];
      dirty = true;
    }
    const created = evaluateTenantScheduledNotifications(tenant);
    if (created.length > 0) dirty = true;
  }
  if (ensureOla5ControlPlaneState(db)) dirty = true;
  if (ensureOla5Sprint2State(db)) dirty = true;
  if (ensureOla5Sprint3State(db)) dirty = true;
  if (ensureOla5Sprint4State(db)) dirty = true;
  if (ensureControlPlaneExecutiveState(db)) dirty = true;
  if (ensureNoCodeOrchestratorState(db)) dirty = true;
  if (ensureOlaC4State(db)) dirty = true;
  if (ensureOlaC45SeedAndRolesState(db)) dirty = true;
  if (ensureTenantIamOrgState(db)) dirty = true;
  if (ensureControlPlaneDomainConfigState(db)) dirty = true;
  return dirty;
}

function loadDatabase() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (parsed && parsed.tenants && parsed.personas) {
        if (ensureTenantOperationalDefaults(parsed)) saveDatabase(parsed);
        return parsed;
      }
    }
  } catch (err) {
    console.warn('No se pudo leer DB local, regenerando semilla:', err.message);
  }
  const fresh = createInitialDatabase();
  ensureTenantOperationalDefaults(fresh);
  saveDatabase(fresh);
  return fresh;
}

function saveDatabase(db) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function b64UrlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

function issueJwtForPersona(persona, tenant) {
  const roleDef = ROLES[persona.rol] || ROLES.AUDITOR;
  const nowSec = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_ESDLocalCloud',
    sub: `oidc|${persona.email}`,
    email: persona.email,
    aud: 'esd-control-react-spa-client',
    idp: persona.idp || 'MICROSOFT_ENTRA_OIDC',
    auth_protocol: 'OIDC_PKCE',
    federated_domain: persona.email.split('@')[1] || 'electrotech-ems.com',
    'custom:plane': roleDef.plane,
    'custom:org_id': persona.org_id || tenant?.org_id || 'ORG-DEFAULT',
    'custom:tenant_id': persona.tenant_id || tenant?.tenant_id || 'TNT-ELECTRO-01',
    'custom:rol_asignado': roleDef.rol,
    'custom:id_planta': persona.id_planta || 'GLOBAL',
    'custom:allowed_sites': persona.id_planta === 'GLOBAL' ? ['GLOBAL'] : [persona.id_planta],
    'custom:entitlements_ver': String(tenant?.entitlements?.plan_codigo || 'ENTERPRISE_AI'),
    'custom:modulos_permitidos': roleDef.modulos,
    'custom:permisos': roleDef.permisos,
    iat: nowSec,
    exp: nowSec + 8 * 3600,
    jti: crypto.randomUUID()
  };
  const headerB64 = b64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = b64UrlEncode(JSON.stringify(claims));
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${headerB64}.${payloadB64}`).digest('base64url');
  const jwt_token = `${headerB64}.${payloadB64}.${sig}`;

  return {
    success: true,
    email: persona.email,
    rol: roleDef.rol,
    plane: roleDef.plane,
    org_id: claims['custom:org_id'],
    tenant_id: claims['custom:tenant_id'],
    id_cliente: claims['custom:tenant_id'],
    id_planta: claims['custom:id_planta'],
    allowed_sites: claims['custom:allowed_sites'],
    modulos_permitidos: roleDef.modulos,
    permisos: roleDef.permisos,
    jwt_token,
    jwt_claims: claims,
    sso_federation: {
      provider_id: claims.idp,
      protocol: 'OIDC_PKCE',
      domain: claims.federated_domain,
      issuer: claims.iss
    }
  };
}

function verifyJwtToken(rawToken) {
  if (!rawToken) return { valid: false, reason: 'Token ausente' };
  const parts = String(rawToken).split('.');
  if (parts.length !== 3) return { valid: false, reason: 'Formato JWT inválido' };
  const expectedSig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${parts[0]}.${parts[1]}`)
    .digest('base64url');
  if (parts[2] !== expectedSig) return { valid: false, reason: 'Firma HMAC-SHA256 inválida' };
  const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  if (claims.exp && claims.exp < Math.floor(Date.now() / 1000)) {
    return { valid: false, reason: 'Token expirado' };
  }
  return { valid: true, claims };
}

function resolveRequestContext(db, req, body, operation = 'getUserSession') {
  return resolveAuthenticatedRequestContext(db, req, body, operation, verifyJwtToken, issueJwtForPersona);
}

function assertTenantWritable(tenant) {
  const status = String(tenant?.entitlements?.estado_suscripcion || 'ACTIVO').toUpperCase();
  if (status === 'PAST_DUE' || status === 'SUSPENDIDO' || status === 'CANCELADO' || tenant?.entitlements?.read_only_mode) {
    throw new HttpAuthError(
      403,
      'TENANT_READ_ONLY',
      `Cuenta en modo SOLO LECTURA (${status}). Regulariza tu suscripción en Administración -> Suscripción y Facturación o Checkout.`
    );
  }
  if (isTrialExpired(tenant)) {
    throw new HttpAuthError(
      403,
      'TRIAL_EXPIRED_READ_ONLY',
      'Tu período de prueba gratuita (Trial) ha expirado. Activa un plan en Suscripción y Facturación para continuar operando.'
    );
  }
}

function assertRole(session, allowedRoles) {
  const r = String(session?.rol || '').toUpperCase();
  const canonical = normalizeControlPlaneRole(r) || r;
  if (canonical === 'SAAS_OWNER' || allowedRoles.includes(r) || allowedRoles.includes(canonical)) {
    return;
  }
  const controlPlaneOnly = allowedRoles.length > 0 && allowedRoles.every((role) => isControlPlaneRole(role));
  if (!controlPlaneOnly && (r === 'CLIENT_ADMIN' || r === 'ADMIN')) {
    return;
  }
  throw new HttpAuthError(
    403,
    'RBAC_FORBIDDEN',
    `Acceso Restringido (RBAC): el rol '${r}' no tiene permiso para ejecutar esta operación.`
  );
}

function computeKpiSnapshot(tenant, siteScope) {
  const assets = (tenant.activos || []).filter(
    (a) => !siteScope || siteScope === 'GLOBAL' || a.id_planta === siteScope
  );
  const openTickets = (tenant.tickets || []).filter(
    (t) =>
      t.estado !== 'CERRADO' &&
      (!siteScope || siteScope === 'GLOBAL' || t.id_planta === siteScope)
  );
  let cumple = 0;
  let porVencer = 0;
  let vencidos = 0;
  let falla = 0;
  let baja = 0;
  let sinAuditoria = 0;
  for (const a of assets) {
    if (a.estado === 'BAJA') { baja++; continue; }
    if (a.estado_kpi === 'CUMPLE') cumple++;
    else if (a.estado_kpi === 'POR_VENCER') porVencer++;
    else if (a.estado_kpi === 'VENCIDO') vencidos++;
    else if (a.estado_kpi === 'FALLA') falla++;
    else sinAuditoria++;
  }
  const activeCount = Math.max(1, assets.length - baja);
  return {
    total: assets.length,
    cumple,
    porVencer,
    vencidos,
    falla,
    baja,
    sinAuditoria,
    complianceRate: Math.round((cumple / activeCount) * 100),
    openTicketsCount: openTickets.length,
    nextConsecutiveAssetId: computeNextAtomicAssetId(tenant.activos || [], tenant.assetSequenceLast || 0).nextId
  };
}

function recordAuditEvent(tenant, session, modulo, accion, detalle) {
  tenant.auditLogs = Array.isArray(tenant.auditLogs) ? tenant.auditLogs : [];
  const prevHash = tenant.auditLogs[0]?.record_hash || 'GENESIS_WORM_SHA256';
  const idEvento = `EVT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const fecha = new Date().toISOString();
  const usuario = session?.email || 'sistema@local';
  const cleanDetail = String(detalle || '');
  const recordHash = crypto
    .createHash('sha256')
    .update(`${prevHash}|${idEvento}|${fecha}|${usuario}|${modulo}|${accion}|${cleanDetail}`)
    .digest('hex');

  tenant.auditLogs.unshift({
    id_evento: idEvento,
    fecha,
    usuario,
    modulo,
    accion,
    detalle: cleanDetail,
    prev_record_hash: prevHash,
    record_hash: recordHash
  });
  if (tenant.auditLogs.length > 5000) tenant.auditLogs = tenant.auditLogs.slice(0, 5000);
}

function enrichAssetForUi(asset, tenant) {
  const form = (tenant.formularios || []).find((f) => f.id_formulario === asset.id_formulario_default);
  const lastAud = (tenant.auditorias || []).find((au) => au.id_activo === asset.id_activo);
  let ultimaLectura = asset.ultima_lectura || lastAud?.lectura_resumen || null;
  if (!ultimaLectura && lastAud && typeof lastAud.valor_log10 === 'number') {
    ultimaLectura = asset.tipo_activo === 'IONIZADOR'
      ? `${Math.round(Math.pow(10, lastAud.valor_log10))} V`
      : `10^${lastAud.valor_log10.toFixed(2)} Ω`;
  }
  return {
    ...asset,
    protocolo_nombre: form?.nombre_formulario || 'Sin Checklist',
    ultima_lectura: ultimaLectura
  };
}

const RPC_MODULE_GUARD_MAP = {
  saveKioskAudit: 'kiosco',
  resolveTicket: 'capa',
  addCapaComment: 'capa',
  suggestCapaRootCause: 'capa',
  listTenantSops: 'sops',
  uploadTenantSop: 'sops',
  updateTenantSopStatus: 'sops',
  deleteTenantSop: 'sops',
  upsertTenantSopChunk: 'sops',
  getMatchingSopsForAsset: 'sops',
  getEtlPreviewData: 'datahub',
  exportFlatReport: 'datahub',
  getBiCanvasWorkspace: 'datahub',
  executeBiCanvasQuery: 'datahub',
  saveBiCustomDashboard: 'datahub',
  createBiReadOnlyToken: 'datahub',
  getRtlsLiveSnapshot: 'rtls',
  saveRtlsGateway: 'rtls',
  deleteRtlsGateway: 'rtls',
  saveRtlsAssetTag: 'rtls',
  deleteRtlsAssetTag: 'rtls',
  simulateRtlsTelemetry: 'rtls',
  testRtlsGatewayVendorConnection: 'rtls',
  queryAgenticCopilot: 'copilot_ia'
};

const TENANT_PLANE_DATA_OPS = new Set([
  'getDashboardData',
  'getEstructuraData',
  'saveEstructuraItem',
  'deleteEstructuraItem',
  'previewBulkAssetsImport',
  'commitBulkAssetsImport',
  'getCalidadData',
  'saveKioskAudit',
  'getTicketsData',
  'resolveTicket',
  'addCapaComment',
  'requestStepUpMfaChallenge',
  'getTriajeFindings',
  'resolveTriajeFinding',
  'listTenantSops',
  'uploadTenantSop',
  'updateTenantSopStatus',
  'deleteTenantSop',
  'getEtlPreviewData',
  'exportFlatReport',
  'getAuditTrail',
  'uploadEvidenceBlob',
  'getPredictiveDriftAlerts',
  'getCustomFieldDefinitions',
  'saveCustomFieldDefinition',
  'deleteCustomFieldDefinition',
  'getMultidisciplinaryTeams',
  'saveMultidisciplinaryTeam',
  'deleteMultidisciplinaryTeam',
  'routeCapaTicket',
  'getCalibratedInstruments',
  'saveCalibratedInstrument',
  'deleteCalibratedInstrument',
  'generateConsolidatedAuditPack'
]);

async function handleRpcOperation(db, operation, args, ctx) {
  const { tenant, session } = ctx;
  const firstTenantId = Object.keys(db.tenants || {})[0] || 'TNT-ELECTRO-01';
  const tenantId = tenant?.tenant_id || session?.tenant_id || firstTenantId;
  const siteScope = args[0]?.id_planta || session.id_planta;

  if (TENANT_PLANE_DATA_OPS.has(operation)) {
    assertTenantPlaneAccess(session, tenant, db);
  }

  const guardedModuleKey = RPC_MODULE_GUARD_MAP[operation];
  if (guardedModuleKey) {
    const modCheck = assertPlatformModuleEnabledForContext(db, session, tenant, guardedModuleKey);
    if (!modCheck.allowed) {
      return { success: false, code: 'MODULE_DISABLED_BY_ORCHESTRATOR', error: modCheck.error };
    }
  }

  switch (operation) {
    /* ── Auth & Bootstrap ── */
    case 'getUserSession':
      return session;

    case 'refreshCorporateSsoToken': {
      const preferredIdp = String(args[0] || ctx.persona.idp || 'MICROSOFT_ENTRA_OIDC');
      ctx.persona.idp = preferredIdp;
      saveDatabase(db);
      return issueJwtForPersona(ctx.persona, tenant);
    }

    case 'verifyCorporateJwtToken':
      return verifyJwtToken(String(args[0] || ''));

    case 'getInitialWorkspacePayload': {
      const scopedPlant = args[0]?.id_planta || session.id_planta || 'GLOBAL';
      const kpiSnapshot = computeKpiSnapshot(tenant, scopedPlant);
      const sanitizedTheme = {
        ...tenant.brandingTheme,
        ui: {
          ...(tenant.brandingTheme?.ui || {}),
          feature_flags: sanitizeTenantFeatureFlags(tenant.brandingTheme?.ui?.feature_flags)
        }
      };
      return {
        success: true,
        userSession: session,
        brandingTheme: sanitizedTheme,
        entitlements: tenant.entitlements,
        catalogos: {
          plantas: tenant.plantas,
          areas: tenant.areas,
          turnos: tenant.turnos || [],
          formularios: tenant.formularios
        },
        kpiSnapshot,
        openTicketsCount: kpiSnapshot.openTicketsCount,
        syncVersion: db.syncVersion,
        cacheHit: false,
        cachedAt: new Date().toISOString()
      };
    }

    case 'getDashboardData': {
      const plantFilter = session.id_planta;
      const assets = (tenant.activos || [])
        .filter((a) => !plantFilter || plantFilter === 'GLOBAL' || a.id_planta === plantFilter)
        .map((a) => enrichAssetForUi(a, tenant));
      const assetIdSet = new Set(assets.map((a) => a.id_activo));
      const auditorias = (tenant.auditorias || []).filter((au) => assetIdSet.has(au.id_activo));
      const kpis = computeKpiSnapshot(tenant, plantFilter);
      return {
        success: true,
        kpis,
        activos: assets,
        auditorias,
        catalogos: {
          plantas: tenant.plantas,
          areas: tenant.areas,
          turnos: tenant.turnos || [],
          formularios: tenant.formularios
        },
        tema: tenant.brandingTheme,
        entitlements: tenant.entitlements,
        userSession: session,
        openTicketsCount: kpis.openTicketsCount,
        syncVersion: db.syncVersion
      };
    }

    case 'getSyncDelta': {
      const clientVer = Number(args[0] || 0);
      return {
        success: true,
        changed: clientVer > 0 && db.syncVersion > clientVer,
        version: db.syncVersion,
        modulo: 'CLOUD_SIMULATOR'
      };
    }

    /* ── Assets & Topology ── */
    case 'getEstructuraData':
      return {
        success: true,
        plantas: tenant.plantas,
        areas: tenant.areas,
        activos: (tenant.activos || []).map((a) => enrichAssetForUi(a, tenant)),
        formularios: tenant.formularios
      };

    case 'saveEstructuraItem': {
      assertRole(session, ['SUPERVISOR', 'ADMIN_PLANTA', 'ADMIN_CALIDAD']);
      assertTenantWritable(tenant);
      const [tabla, item = {}, idField = 'id_activo'] = args;
      const mapTable = { DB_Activos: 'activos', DB_Areas: 'areas', DB_Plantas: 'plantas' };
      const key = mapTable[tabla] || 'activos';
      const list = tenant[key] || [];
      const defaultPrefix = key === 'plantas' ? 'PLT-' : key === 'areas' ? 'AREA-' : 'ESD-';
      let idVal = String(item[idField] || '').trim();
      if (!idVal) {
        if (key === 'activos') {
          const scopeKey = item.org_node_id || item.id_planta || tenant.plantas[0]?.id_planta || 'DEFAULT';
          const scopedGen = generateNextScopedAssetIdForTenant(tenant, scopeKey, true);
          if (scopedGen.success && scopedGen.next_id) {
            idVal = scopedGen.next_id;
          } else {
            const seq = computeNextAtomicAssetId(list, tenant.assetSequenceLast || 0, 'ESD');
            tenant.assetSequenceLast = seq.nextNum;
            idVal = seq.nextId;
          }
        } else {
          idVal = `${defaultPrefix}${String(list.length + 1).padStart(4, '0')}`;
        }
      } else if (key === 'activos') {
        const m = idVal.match(/^ESD-(\d{1,6})$/i);
        if (m) {
          tenant.assetSequenceLast = Math.max(tenant.assetSequenceLast || 0, parseInt(m[1], 10));
        }
      }
      const idx = list.findIndex((row) => row[idField] === idVal);
      if (idx < 0) {
        if (key === 'plantas') assertPlanQuotaAllowed(db, tenant, 'sites');
        if (key === 'activos') assertPlanQuotaAllowed(db, tenant, 'assets');
      }
      const areaObj = tenant.areas.find((ar) => ar.id_area === item.id_area);
      const orgNodeObj = item.org_node_id
        ? (tenant.orgHierarchyNodes || []).find((n) => n.node_id === item.org_node_id)
        : null;
      const enriched = {
        ...item,
        [idField]: idVal,
        ...(key === 'activos'
          ? {
              nombre_area: item.nombre_area || areaObj?.nombre_area || orgNodeObj?.nombre || 'Área EPA',
              id_planta: item.id_planta || orgNodeObj?.id_planta_ref || areaObj?.id_planta || tenant.plantas[0]?.id_planta || 'PLT-AZT-01',
              org_node_id: item.org_node_id ?? (idx >= 0 ? list[idx].org_node_id : null),
              org_node_path: orgNodeObj?.path_materialized || item.org_node_path || (idx >= 0 ? list[idx].org_node_path : null),
              custom_attributes:
                item.custom_attributes && typeof item.custom_attributes === 'object'
                  ? item.custom_attributes
                  : (idx >= 0 ? list[idx].custom_attributes : {}) || {},
              standard_pack_code: normalizeStandardPack(item.standard_pack_code || orgNodeObj?.standard_pack_code || (idx >= 0 ? list[idx].standard_pack_code : 'ANSI_ESD_S2020')),
              estado: item.estado || (idx >= 0 ? list[idx].estado : 'ACTIVO'),
              estado_kpi: item.estado_kpi || (idx >= 0 ? list[idx].estado_kpi : 'SIN_AUDITORIA'),
              tipo_activo: item.tipo_activo || (idx >= 0 ? list[idx].tipo_activo : 'TAPETE_DISIPATIVO'),
              frecuencia_dias: Number(item.frecuencia_dias || (idx >= 0 ? list[idx].frecuencia_dias : 7) || 7)
            }
          : key === 'areas'
            ? {
                color_etiqueta: item.color_etiqueta || '#1e40af',
                id_planta: item.id_planta || tenant.plantas[0]?.id_planta || 'PLT-AZT-01'
              }
            : {
                activo: item.activo !== undefined ? item.activo : 'ACTIVO'
              })
      };
      if (idx >= 0) list[idx] = { ...list[idx], ...enriched };
      else list.push(enriched);
      tenant[key] = list;
      syncUnifiedTopologyForTenant(tenant);
      recordAuditEvent(tenant, session, 'ESTRUCTURA', idx >= 0 ? 'ACTUALIZAR' : 'CREAR', `${tabla}: ${idVal}`);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return {
        success: true,
        id: idVal,
        data: enriched,
        message: key === 'activos'
          ? `Estación ${idVal} creada con folio consecutivo atómico y código QR/128 listo.`
          : 'Registro guardado en Aurora PostgreSQL Local.'
      };
    }

    case 'previewBulkAssetsImport': {
      assertRole(session, ['SUPERVISOR', 'ADMIN_PLANTA', 'ADMIN_CALIDAD']);
      const [payload = {}] = args;
      const rows = Array.isArray(payload) ? payload : payload.rows || [];
      const options = Array.isArray(payload) ? {} : payload.options || {};
      return previewBulkAssetsImportRecord(db, tenant, session, rows, options);
    }

    case 'commitBulkAssetsImport': {
      assertRole(session, ['SUPERVISOR', 'ADMIN_PLANTA', 'ADMIN_CALIDAD']);
      assertTenantWritable(tenant);
      const [payload = {}] = args;
      const rows = Array.isArray(payload) ? payload : payload.rows || [];
      const options = Array.isArray(payload) ? {} : payload.options || {};
      const res = commitBulkAssetsImportRecord(db, tenant, session, rows, options, recordAuditEvent);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return {
        ...res,
        created_assets: (res.created_assets || []).map((a) => enrichAssetForUi(a, tenant)),
        updated_assets: (res.updated_assets || []).map((a) => enrichAssetForUi(a, tenant)),
        committed_assets: (res.committed_assets || []).map((a) => enrichAssetForUi(a, tenant)),
      };
    }

    case 'deleteEstructuraItem': {
      assertRole(session, ['SUPERVISOR', 'ADMIN_PLANTA', 'ADMIN_CALIDAD']);
      assertTenantWritable(tenant);
      const [tabla, idVal] = args;
      if (tabla === 'DB_Activos') {
        tenant.activos = tenant.activos.filter((a) => a.id_activo !== idVal);
      } else if (tabla === 'DB_Areas') {
        tenant.areas = tenant.areas.filter((a) => a.id_area !== idVal);
      } else if (tabla === 'DB_Plantas') {
        tenant.plantas = tenant.plantas.filter((p) => p.id_planta !== idVal);
      }
      recordAuditEvent(tenant, session, 'ESTRUCTURA', 'ELIMINAR', `${tabla}: ${idVal}`);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id: idVal };
    }

    case 'saveStationCoordinates': {
      assertRole(session, ['SUPERVISOR']);
      assertTenantWritable(tenant);
      const [idActivo, x, y, areaId] = args;
      const asset = tenant.activos.find((a) => a.id_activo === idActivo);
      if (asset) {
        asset.coord_x = Number(x);
        asset.coord_y = Number(y);
        if (areaId) {
          asset.id_area = areaId;
          const areaObj = (tenant.areas || []).find((a) => a.id_area === areaId);
          if (areaObj?.nombre_area) asset.nombre_area = areaObj.nombre_area;
        }
      }
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id: idActivo };
    }

    case 'saveFloorplanConfig': {
      assertRole(session, ['SUPERVISOR']);
      assertTenantWritable(tenant);
      const [idPlanta, configObj] = args;
      const plant = tenant.plantas.find((p) => p.id_planta === idPlanta);
      if (plant) plant.config_mapa = configObj;
      saveDatabase(db);
      return { success: true, id: idPlanta };
    }

    /* ── Quality & Protocols ── */
    case 'getCalidadData':
      return {
        success: true,
        preguntas: tenant.preguntas,
        formularios: tenant.formularios
      };

    case 'savePregunta': {
      assertRole(session, ['SUPERVISOR']);
      assertTenantWritable(tenant);
      const metric = args[0] || {};
      const id = String(metric.id_pregunta || '').trim() || `PRG-${String(tenant.preguntas.length + 1).padStart(2, '0')}`;
      const idx = tenant.preguntas.findIndex((p) => p.id_pregunta === id);
      const saved = { ...metric, id_pregunta: id };
      if (idx >= 0) tenant.preguntas[idx] = { ...tenant.preguntas[idx], ...saved };
      else tenant.preguntas.push(saved);
      recordAuditEvent(tenant, session, 'CALIDAD', idx >= 0 ? 'ACTUALIZAR_PREGUNTA' : 'CREAR_PREGUNTA', `${id}: ${metric.texto_pregunta || ''}`);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id, message: 'Parámetro normativo actualizado.' };
    }

    case 'deletePregunta': {
      assertRole(session, ['SUPERVISOR']);
      assertTenantWritable(tenant);
      const targetId = String(args[0] || '');
      tenant.preguntas = tenant.preguntas.filter((p) => p.id_pregunta !== targetId);
      for (const f of tenant.formularios || []) {
        if (Array.isArray(f.preguntas_ids)) f.preguntas_ids = f.preguntas_ids.filter((pid) => pid !== targetId);
        if (Array.isArray(f.relaciones)) f.relaciones = f.relaciones.filter((r) => r.id_pregunta !== targetId);
      }
      recordAuditEvent(tenant, session, 'CALIDAD', 'ELIMINAR_PREGUNTA', targetId);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id: targetId };
    }

    case 'saveFormulario': {
      assertRole(session, ['SUPERVISOR']);
      assertTenantWritable(tenant);
      const protocol = args[0] || {};
      const id = String(protocol.id_formulario || '').trim() || `FRM-${Date.now().toString().slice(-5)}`;
      const idx = tenant.formularios.findIndex((f) => f.id_formulario === id);
      const relaciones = Array.isArray(protocol.relaciones) ? protocol.relaciones : undefined;
      const preguntasIds = Array.isArray(protocol.preguntas_ids)
        ? protocol.preguntas_ids
        : relaciones
          ? relaciones.map((r) => r.id_pregunta)
          : [];
      const saved = {
        ...protocol,
        id_formulario: id,
        standard_pack_code: normalizeStandardPack(protocol.standard_pack_code),
        preguntas_ids: preguntasIds,
        ...(relaciones ? { relaciones } : {})
      };
      if (idx >= 0) tenant.formularios[idx] = { ...tenant.formularios[idx], ...saved };
      else tenant.formularios.push(saved);
      recordAuditEvent(tenant, session, 'CALIDAD', idx >= 0 ? 'ACTUALIZAR_CHECKLIST' : 'CREAR_CHECKLIST', `${id}: ${protocol.nombre_formulario || ''}`);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id, message: 'Checklist normativo guardado.' };
    }

    case 'deleteFormulario': {
      assertRole(session, ['SUPERVISOR']);
      assertTenantWritable(tenant);
      const targetId = String(args[0] || '');
      tenant.formularios = tenant.formularios.filter((f) => f.id_formulario !== targetId);
      recordAuditEvent(tenant, session, 'CALIDAD', 'ELIMINAR_CHECKLIST', targetId);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id: targetId };
    }

    /* ── Kiosk & CAPA ── */
    case 'getAssetForKiosk': {
      const code = String(args[0] || '').trim().toUpperCase();
      const activo = tenant.activos.find((a) => a.id_activo.toUpperCase() === code);
      if (!activo) return { success: false, error: `Estación '${code}' no encontrada en el inventario.` };
      const formulario =
        tenant.formularios.find((f) => f.id_formulario === activo.id_formulario_default) || tenant.formularios[0];
      const qIds = Array.isArray(formulario?.preguntas_ids) ? formulario.preguntas_ids : [];
      const preguntas = qIds.length > 0
        ? qIds.map((qid) => tenant.preguntas.find((p) => p.id_pregunta === qid)).filter(Boolean)
        : tenant.preguntas;
      return { success: true, activo: enrichAssetForUi(activo, tenant), formulario, preguntas };
    }

    case 'saveKioskAudit': {
      assertRole(session, ['AUDITOR', 'SUPERVISOR', 'TECNICO_CAPA']);
      assertTenantWritable(tenant);
      const payload = args[0] || {};
      const activo = tenant.activos.find((a) => a.id_activo === payload.id_activo);
      if (!activo) return { success: false, error: 'Activo no encontrado.' };
      if (String(activo.estado || '').toUpperCase() === 'BAJA') {
        return { success: false, code: 'ASSET_DECOMMISSIONED', error: `Estación ${activo.id_activo} está en BAJA operativa y no puede auditarse.` };
      }
      const nowDate = new Date();
      const nowIso = nowDate.toISOString(); // Sellado UTC autoritativo del servidor (ignora reloj del cliente)
      const catalogInstCheck = validateCatalogInstrumentInterlock(tenant, payload.instrument_id, nowDate);
      if (!catalogInstCheck.ok) {
        return { success: false, code: catalogInstCheck.code, error: catalogInstCheck.error };
      }
      const effectiveCalPayload = catalogInstCheck.matched
        ? {
            ...payload,
            instrument_id: catalogInstCheck.matched.id_instrumento,
            instrument_cal_valid_until:
              payload.instrument_cal_valid_until || `${catalogInstCheck.matched.fecha_vencimiento}T23:59:59.000Z`
          }
        : payload;
      const calCheck = validateLocalCalibrationInterlock(effectiveCalPayload, tenant.storageConfig, nowDate);
      if (!calCheck.ok) {
        return { success: false, code: calCheck.code, error: calCheck.error };
      }
      const form = (tenant.formularios || []).find((f) => f.id_formulario === (payload.id_formulario || activo.id_formulario_default));
      const answers = revalidateKioskAnswers(tenant, form, payload.respuestas);
      const hasFailure = answers.some((r) => r.cumple === false);
      const auditId = `AUD-${Math.floor(600 + Math.random() * 9000)}`;
      const modo = payload.modo_ejecucion === 'VERIFICACION' ? 'VERIFICACION' : 'AUDITORIA';

      const firstQuant = answers.find((a) => typeof a.valor_log10 === 'number') || answers[0];
      const lecturaResumen = firstQuant ? String(firstQuant.valor_medido || '') : 'PASS';
      const plant = (tenant.plantas || []).find((p) => p.id_planta === activo.id_planta);
      const plantTz = plant?.timezone_iana || 'America/Mexico_City';
      const plantShifts = (tenant.turnos || []).filter((t) => t.id_planta === activo.id_planta);
      const activeShift = resolveActiveShift(nowDate, plantShifts, plantTz);
      const turno = activeShift
        ? `${activeShift.nombre_turno} (${activeShift.codigo_turno})`
        : nowDate.getHours() < 14
          ? 'Matutino (T1)'
          : nowDate.getHours() < 22
            ? 'Vespertino (T2)'
            : 'Nocturno (T3)';

      const firstQ = Array.isArray(form?.preguntas_ids) && form.preguntas_ids.length > 0
        ? (tenant.preguntas || []).find((p) => p.id_pregunta === form.preguntas_ids[0])
        : null;
      const effectiveRule = form?.recurrencia || firstQ?.recurrencia || firstQ?.config?.recurrencia || {
        frecuencia_tipo: 'PERSONALIZADA',
        frecuencia_intervalo: activo.frecuencia_dias || form?.frecuencia_dias || 7,
        modo_horario: 'FLEXIBLE',
        aviso_previo_minutos: 1440
      };

      activo.ultima_auditoria = nowIso;
      activo.ultima_lectura = lecturaResumen;
      if (modo === 'AUDITORIA' && !hasFailure) {
        const nextCalc = computeNextScheduledAudit(nowDate, effectiveRule, plantShifts, plantTz);
        activo.proxima_auditoria = nextCalc.nextScheduledAtIso;
      }
      activo.estado_kpi = hasFailure ? 'FALLA' : 'CUMPLE';
      if (hasFailure) {
        activo.estado = 'MANTENIMIENTO';
      }

      const rawEvidences = [];
      if (Array.isArray(payload.evidencias)) rawEvidences.push(...payload.evidencias);
      if (payload.evidencia_url) rawEvidences.push(payload.evidencia_url);
      const persistedEvidenceUrls = [];
      for (const rawEv of Array.from(new Set(rawEvidences.filter(Boolean)))) {
        const s = String(rawEv).trim();
        if (s.startsWith('data:')) {
          const mimeMatch = s.match(/^data:([^;]+);base64,/i);
          const ext = extensionForMime(mimeMatch?.[1] || 'image/png');
          const v = persistEvidenceToLocalVault(db, tenant, session, {
            base64Data: s,
            fileName: `${auditId}_${activo.id_activo}.${ext}`
          });
          persistedEvidenceUrls.push(v.storage_url);
        } else if (!s.startsWith('blob:')) {
          persistedEvidenceUrls.push(s);
        }
      }

      const scheduleCheck = recordAuditCompletionAgainstSchedules(tenant, {
        asset: activo,
        mode: modo,
        checklistId: form?.id_formulario || payload.id_formulario || null,
        scheduleId: payload.schedule_id || null,
        nowDate,
      });
      if (!scheduleCheck.allowed) {
        return {
          success: false,
          code: 'SCHEDULE_WINDOW_EXPIRED_BLOCKED',
          error: scheduleCheck.error,
        };
      }

      tenant.auditorias.unshift({
        id_auditoria: auditId,
        id_activo: activo.id_activo,
        org_node_id: activo.org_node_id || null,
        org_node_path: activo.org_node_path || null,
        fecha: nowIso,
        recorded_at_utc: nowIso,
        instrument_id: calCheck.instrument_id,
        instrument_cal_valid_until: calCheck.instrument_cal_valid_until,
        instrument_nist_cert: catalogInstCheck.matched?.certificado_nist || null,
        dictamen: hasFailure ? 'FALLA' : 'CUMPLE',
        puntualidad: scheduleCheck.puntualidad,
        schedule_id: scheduleCheck.schedule_id,
        auditor: payload.operator_employee_number
          ? `${payload.operator_nombre || session.email} (${payload.operator_employee_number})`
          : session.email,
        operator_employee_number: payload.operator_employee_number || session.employee_number || null,
        auth_method: payload.auth_method || 'SSO_OIDC',
        valor_log10: answers.find((a) => typeof a.valor_log10 === 'number')?.valor_log10 ?? null,
        lectura_resumen: lecturaResumen,
        modo_ejecucion: modo,
        id_turno: activeShift?.id_turno || null,
        turno,
        minutos_ciclo: Math.max(1, Number(payload.minutos_ciclo || 2)),
        motivo: hasFailure ? (payload.notas_generales || 'Desviación normativa S20.20') : 'Cumplimiento nominal',
        evidencia_url: persistedEvidenceUrls[0] || undefined,
        evidencias: persistedEvidenceUrls,
        respuestas: answers
      });

      evaluateTenantScheduledNotifications(tenant, nowDate);
      evaluateTenantScheduleDeadlines(tenant, nowDate);

      let ticketId = null;
      if (hasFailure) {
        ticketId = `TKT-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const failedSummary = answers
          .filter((a) => a.cumple === false)
          .map((a) => `${a.id_pregunta}: ${a.valor_medido}`)
          .join(' | ');
        const combinedNotes = [
          payload.notas_generales ? String(payload.notas_generales).trim() : '',
          `Falla detectada en ${modo}: ${failedSummary || 'Fuera de tolerancia S20.20'}.`
        ]
          .filter(Boolean)
          .join(' — ');
        const routed = resolveDisciplineRoutingForCapa(tenant, activo, combinedNotes, modo);
        tenant.tickets.unshift({
          id_ticket: ticketId,
          id_activo: activo.id_activo,
          id_planta: activo.id_planta,
          id_area: activo.id_area,
          org_node_id: activo.org_node_id || null,
          org_node_path: activo.org_node_path || null,
          id_auditoria: auditId,
          turno,
          disciplina_responsable: routed.disciplina,
          team_id: routed.team_id,
          asignado_a_nombre: routed.lider_nombre,
          asignado_a_email: routed.lider_email,
          sla_horas: routed.sla_horas,
          lectura_resumen: lecturaResumen,
          origen: modo,
          estado: 'ABIERTO',
          prioridad: 'ALTA',
          fecha_creacion: nowIso,
          sintoma_notas: combinedNotes,
          evidencia_url: persistedEvidenceUrls[0] || undefined,
          evidencias: persistedEvidenceUrls,
          discussion_comments: [],
          causa_raiz: '',
          acciones_correctivas: ''
        });
        recordAnonymizedUxFrictionSignal(db, {
          modulo: 'kiosco',
          componente: activo.tipo_activo || 'Estación EPA',
          event_type: 'CAPA_RECURRENT_FAILURE',
          tenant_id: tenant.tenant_id,
          detail: `No conformidad recurrente en ${activo.tipo_activo || 'estaciones EPA'} (${modo})`
        });
      }
      recomputeTenantPredictiveRisks(tenant);
      recordAuditEvent(tenant, session, 'KIOSCO', `${modo}_${hasFailure ? 'FALLA' : 'CUMPLE'}`, `${auditId} en ${activo.id_activo} (${lecturaResumen})`);
      await dispatchTenantWebhookEvent(tenant, 'audit.completed', {
        id_auditoria: auditId,
        id_activo: activo.id_activo,
        descripcion: activo.descripcion,
        dictamen: hasFailure ? 'FALLA' : 'CUMPLE',
        lectura_resumen: lecturaResumen,
        turno,
        auditor: session.email
      }).catch(() => {});
      if (hasFailure) {
        await dispatchTenantWebhookEvent(tenant, 'audit.failed', {
          id_auditoria: auditId,
          id_activo: activo.id_activo,
          lectura_resumen: lecturaResumen,
          id_ticket: ticketId
        }).catch(() => {});
        await dispatchTenantWebhookEvent(tenant, 'capa.created', {
          id_ticket: ticketId,
          id_activo: activo.id_activo,
          prioridad: 'ALTA',
          origen: modo
        }).catch(() => {});
      }
      db.syncVersion = Date.now();
      saveDatabase(db);
      return {
        success: true,
        id: auditId,
        message: hasFailure
          ? `${modo} ${auditId} con FALLA: se abrió ticket CAPA ${ticketId}.`
          : `${modo} ${auditId} APROBADA (CUMPLE ANSI/ESD S20.20).`
      };
    }

    case 'getTicketsData':
      return { success: true, tickets: tenant.tickets };

    case 'requestStepUpMfaChallenge': {
      assertRole(session, ['TECNICO_CAPA', 'SUPERVISOR', 'CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const p = args[0] || {};
      const challenge = issueStepUpMfaChallenge(db, tenant, session, String(p.action || 'CAPA_CLOSURE'));
      saveDatabase(db);
      return {
        success: true,
        challenge_id: challenge.challenge_id,
        method: challenge.method,
        expires_at: challenge.expires_at,
        totp_preview_code: challenge.code
      };
    }

    case 'resolveTicket': {
      assertRole(session, ['TECNICO_CAPA', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      const payload = args[0] || {};
      const ticket = tenant.tickets.find((t) => t.id_ticket === payload.id_ticket);
      if (!ticket) return { success: false, error: 'Ticket CAPA no encontrado.' };
      const asset = tenant.activos.find((a) => a.id_activo === ticket.id_activo) || null;
      const targetState = payload.estado || 'CERRADO';
      const serverNow = new Date();
      let mfaCheck = { ok: true, enforced: false, mfa_verified_at_utc: null, mfa_method: null };
      let serverGateScore = null;
      let capaCatalogInst = null;
      if (targetState === 'CERRADO') {
        const instCheck = validateCatalogInstrumentInterlock(tenant, payload.instrument_id, serverNow);
        if (!instCheck.ok) {
          recordAnonymizedUxFrictionSignal(db, {
            modulo: 'metrologia',
            componente: 'Instrumento NIST',
            event_type: 'CALIBRATION_INTERLOCK_BLOCK',
            tenant_id: tenant.tenant_id,
            detail: 'Bloqueo preventivo por instrumento de medición vencido o fuera de servicio'
          });
          saveDatabase(db);
          return { success: false, code: instCheck.code, error: instCheck.error };
        }
        capaCatalogInst = instCheck.matched;
        const qualityCheck = validateLocalCapaQualityGate(payload, asset);
        if (!qualityCheck.ok) {
          recordAnonymizedUxFrictionSignal(db, {
            modulo: 'capa',
            componente: 'AI Quality Gatekeeper',
            event_type: 'CAPA_GATEKEEPER_BLOCK',
            tenant_id: tenant.tenant_id,
            detail: 'Rechazo de cierre CAPA por evidencia o causa raíz insuficiente (<75 pts)'
          });
          saveDatabase(db);
          return { success: false, code: qualityCheck.code, error: qualityCheck.error };
        }
        serverGateScore = qualityCheck.score;
        const challengeCheck = verifyStepUpMfaChallenge(db, tenant, session, payload.step_up_mfa, serverNow);
        if (challengeCheck.checked && !challengeCheck.ok) {
          return { success: false, code: challengeCheck.code, error: challengeCheck.error };
        }
        const effectiveMfa = challengeCheck.checked
          ? { verified: true, method: challengeCheck.method, verified_at_utc: challengeCheck.verified_at_utc }
          : payload.step_up_mfa;
        mfaCheck = validateLocalStepUpMfa(tenant.storageConfig, effectiveMfa, 'CAPA_CLOSURE', serverNow);
        if (!mfaCheck.ok) {
          return { success: false, code: mfaCheck.code, error: mfaCheck.error };
        }
      }
      ticket.causa_raiz = payload.causa_raiz || ticket.causa_raiz;
      ticket.acciones_correctivas = payload.acciones_correctivas || ticket.acciones_correctivas;
      if (payload.causa_raiz_categoria) ticket.causa_raiz_categoria = payload.causa_raiz_categoria;
      if (payload.componente_afectado) ticket.componente_afectado = payload.componente_afectado;
      if (payload.accion_correctiva_tipo) ticket.accion_correctiva_tipo = payload.accion_correctiva_tipo;
      if (typeof payload.ai_quality_score === 'number') {
        ticket.ai_quality_score = serverGateScore !== null ? Math.min(payload.ai_quality_score, serverGateScore) : payload.ai_quality_score;
      } else if (serverGateScore !== null) {
        ticket.ai_quality_score = serverGateScore;
      }
      if (typeof payload.ai_assisted_draft === 'boolean') ticket.ai_assisted_draft = payload.ai_assisted_draft;
      if (payload.medicion_cierre) ticket.medicion_cierre = payload.medicion_cierre;
      if (typeof payload.medicion_cierre_log10 === 'number') {
        ticket.medicion_cierre_log10 = payload.medicion_cierre_log10;
      }
      if (payload.sop_referencia) ticket.sop_referencia = String(payload.sop_referencia).trim();
      if (payload.instrument_id) {
        ticket.instrument_id = capaCatalogInst?.id_instrumento || String(payload.instrument_id).trim();
        ticket.instrument_nist_cert = capaCatalogInst?.certificado_nist || null;
      }
      const rawCapaEvs = [
        ...(Array.isArray(payload.evidencias) ? payload.evidencias : []),
        ...(payload.evidencia_url ? [payload.evidencia_url] : [])
      ].filter(Boolean);
      if (rawCapaEvs.length > 0) {
        const normalizedEvs = rawCapaEvs.map((ev) => {
          const s = String(ev).trim();
          if (s.startsWith('data:')) {
            const mimeMatch = s.match(/^data:([^;]+);base64,/i);
            const ext = extensionForMime(mimeMatch?.[1] || 'image/jpeg');
            return persistEvidenceToLocalVault(db, tenant, session, {
              base64Data: s,
              fileName: `${ticket.id_ticket}_${ticket.id_activo}.${ext}`
            }).storage_url;
          }
          return s;
        });
        const merged = Array.from(new Set([...(ticket.evidencias || []), ...normalizedEvs]));
        ticket.evidencias = merged;
        ticket.evidencia_url = merged[0] || ticket.evidencia_url;
      }
      ticket.estado = targetState;
      if (ticket.estado === 'CERRADO') {
        ticket.fecha_cierre = serverNow.toISOString();
        ticket.mfa_verified_at_utc = mfaCheck.mfa_verified_at_utc;
        ticket.mfa_method = mfaCheck.mfa_method;
        ticket.reparado_por = session.email;
        if (asset) {
          if (ticket.accion_correctiva_tipo === 'BAJA_ACTIVO') {
            asset.estado = 'BAJA';
            asset.estado_kpi = 'BAJA';
            asset.ultima_lectura = 'BAJA DEFINITIVA';
          } else {
            asset.estado = 'ACTIVO';
            asset.estado_kpi = 'CUMPLE';
            asset.ultima_auditoria = serverNow.toISOString();
            const freqDays = Number(asset.frecuencia_dias || 7);
            asset.proxima_auditoria = new Date(serverNow.getTime() + freqDays * 86400000).toISOString();
            if (ticket.medicion_cierre) asset.ultima_lectura = ticket.medicion_cierre;
          }
        }
        recomputeTenantPredictiveRisks(tenant);
      }
      recordAuditEvent(tenant, session, 'CAPA', 'RESOLVER_TICKET', `${ticket.id_ticket} (${ticket.id_activo}) -> ${ticket.estado}${ticket.mfa_method ? ` [MFA:${ticket.mfa_method}]` : ''}${ticket.sop_referencia ? ` [${ticket.sop_referencia}]` : ''}`);
      if (ticket.estado === 'CERRADO') {
        await dispatchTenantWebhookEvent(tenant, 'capa.closed', {
          id_ticket: ticket.id_ticket,
          id_activo: ticket.id_activo,
          causa_raiz: ticket.causa_raiz,
          medicion_cierre: ticket.medicion_cierre || null,
          reparado_por: session.email
        }).catch(() => {});
      }
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id: ticket.id_ticket, message: `Ticket ${ticket.id_ticket} certificado y actualizado a ${ticket.estado}.` };
    }

    case 'addCapaComment': {
      assertRole(session, ['AUDITOR', 'SUPERVISOR', 'TECNICO_CAPA', 'CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const p = args[0] || {};
      const ticket = (tenant.tickets || []).find((t) => t.id_ticket === p.id_ticket);
      if (!ticket) return { success: false, error: 'Ticket CAPA no encontrado.' };
      const body = String(p.body || '').trim();
      if (!body) return { success: false, error: 'El comentario no puede estar vacío.' };
      const comment = {
        id: `CMT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        author: session.email,
        role: session.rol || 'USUARIO',
        body,
        timestamp: new Date().toISOString()
      };
      ticket.discussion_comments = Array.isArray(ticket.discussion_comments) ? ticket.discussion_comments : [];
      ticket.discussion_comments.unshift(comment);
      recordAuditEvent(tenant, session, 'CAPA', 'COMENTARIO_WORK_ITEM', `${ticket.id_ticket}: ${body.slice(0, 80)}`);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, comment, discussion_comments: ticket.discussion_comments };
    }

    /* ── DataHub ETL ── */
    case 'getEtlPreviewData':
    case 'exportFlatReport': {
      const cfg = args[0] || {};
      const dataset = String(cfg.active_dataset || 'MASTER_EAV_PIVOT').toUpperCase();
      const filterPlanta = cfg.filters?.id_planta && cfg.filters.id_planta !== 'TODAS' ? cfg.filters.id_planta : null;
      const filterDictamen = cfg.filters?.dictamen || 'TODOS';
      const plantMap = new Map((tenant.plantas || []).map((p) => [p.id_planta, p.nombre_planta]));
      const assetMap = new Map((tenant.activos || []).map((a) => [a.id_activo, a]));

      let headers = [];
      let rows = [];

      if (dataset === 'ASSETS_INVENTORY') {
        headers = ['ID Activo', 'Descripción', 'Tipo', 'Planta', 'Área EPA', 'Protocolo', 'Estado', 'Estatus S20.20', 'Última Lectura'];
        rows = (tenant.activos || [])
          .filter((a) => !filterPlanta || a.id_planta === filterPlanta)
          .map((a) => {
            const enriched = enrichAssetForUi(a, tenant);
            return [
              enriched.id_activo,
              enriched.descripcion,
              enriched.tipo_activo,
              plantMap.get(enriched.id_planta) || enriched.id_planta,
              enriched.nombre_area || enriched.id_area,
              enriched.protocolo_nombre,
              enriched.estado,
              enriched.estado_kpi,
              enriched.ultima_lectura || 'N/A'
            ];
          });
      } else if (dataset === 'CAPA_TICKETS') {
        headers = ['ID Ticket', 'ID Activo', 'Estación', 'Origen', 'Estado', 'Prioridad', 'Fecha Apertura', 'Síntoma', 'Causa Raíz', 'Acción Correctiva', 'Medición Cierre'];
        rows = (tenant.tickets || [])
          .filter((t) => !filterPlanta || t.id_planta === filterPlanta)
          .map((t) => [
            t.id_ticket,
            t.id_activo,
            assetMap.get(t.id_activo)?.descripcion || t.id_activo,
            t.origen || 'AUDITORIA',
            t.estado,
            t.prioridad || 'ALTA',
            String(t.fecha_creacion || '').slice(0, 10),
            t.sintoma_notas || '',
            t.causa_raiz || '',
            t.acciones_correctivas || '',
            t.medicion_cierre || ''
          ]);
      } else if (dataset === 'AUDIT_TRAIL_ISO') {
        headers = ['ID Evento', 'Fecha ISO', 'Usuario', 'Módulo', 'Acción', 'Detalle'];
        rows = (tenant.auditLogs || []).map((ev) => [ev.id_evento, ev.fecha, ev.usuario, ev.modulo, ev.accion, ev.detalle]);
      } else if (dataset === 'QUALITY_CATALOG') {
        headers = ['ID Parámetro', 'Enunciado', 'Tipo Dato', 'Mínimo', 'Máximo', 'Unidad', 'Norma', 'Obligatoria'];
        rows = (tenant.preguntas || []).map((q) => [
          q.id_pregunta,
          q.texto_pregunta,
          q.tipo_dato,
          q.valor_min ?? 'N/A',
          q.valor_max ?? 'N/A',
          q.unidad_medida || '',
          q.norma_referencia || 'ANSI/ESD S20.20',
          q.obligatoria ? 'SÍ' : 'NO'
        ]);
      } else {
        headers = ['ID Auditoría', 'Fecha', 'ID Activo', 'Estación EPA', 'Planta', 'Modo', 'Turno', 'Lectura', 'log10', 'Dictamen', 'Auditor'];
        rows = (tenant.auditorias || [])
          .filter((au) => {
            const a = assetMap.get(au.id_activo);
            if (filterPlanta && a?.id_planta !== filterPlanta) return false;
            if (filterDictamen === 'SOLO_CUMPLE' && au.dictamen !== 'CUMPLE') return false;
            if (filterDictamen === 'SOLO_FALLAS' && au.dictamen === 'CUMPLE') return false;
            return true;
          })
          .map((au) => {
            const a = assetMap.get(au.id_activo);
            return [
              au.id_auditoria,
              String(au.fecha || '').slice(0, 10),
              au.id_activo,
              a?.descripcion || au.id_activo,
              plantMap.get(a?.id_planta) || a?.id_planta || 'N/A',
              au.modo_ejecucion || 'AUDITORIA',
              au.turno || 'T1 (Matutino)',
              au.lectura_resumen || (au.valor_log10 != null ? `10^${au.valor_log10}` : 'N/A'),
              au.valor_log10 ?? 'N/A',
              au.dictamen,
              au.auditor
            ];
          });
      }

      if (operation === 'getEtlPreviewData') {
        return { success: true, headers, rows, totalRows: rows.length, totalCols: headers.length };
      }

      const delim = cfg.csv_delimiter || ',';
      const destination = cfg.output_destination || 'CSV_DOWNLOAD';
      const prefix = cfg.report_prefix || `ESD_${dataset}`;
      const stamp = new Date().toISOString().slice(0, 10);

      if (destination === 'JSON_DOWNLOAD') {
        const objects = rows.map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
        return {
          success: true,
          destination: 'JSON_DOWNLOAD',
          fileName: `${prefix}_${stamp}.json`,
          jsonContent: JSON.stringify({ dataset, generated_at: new Date().toISOString(), rows: objects }, null, 2),
          rowsExported: rows.length,
          columnsExported: headers.length
        };
      }

      const esc = (v) => {
        const s = String(v ?? '');
        return s.includes(delim) || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const csvLines = [headers.map(esc).join(delim), ...rows.map((r) => r.map(esc).join(delim))];
      return {
        success: true,
        destination: 'CSV_DOWNLOAD',
        fileName: `${prefix}_${stamp}.csv`,
        csvContent: csvLines.join('\n'),
        rowsExported: rows.length,
        columnsExported: headers.length
      };
    }

    /* ── Admin, SSO, BYOS, Billing & Clickwrap ── */
    case 'getAdminData':
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      return {
        success: true,
        usuarios: filterTenantDirectory(db.personas, tenant.tenant_id),
        plantas: tenant.plantas
      };

    case 'saveUser': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const usr = args[0] || {};
      const email = String(usr.email || '').trim().toLowerCase();
      if (!email.includes('@')) return { success: false, error: 'Email inválido.' };
      const idx = db.personas.findIndex((p) => p.email.toLowerCase() === email);
      const existing = idx >= 0 ? db.personas[idx] : null;
      const requestedRole = String(usr.rol || 'AUDITOR').trim().toUpperCase();
      assertTenantUserMutationAllowed(session, requestedRole, existing);
      if (existing && existing.tenant_id !== tenant.tenant_id && !isControlPlaneRole(session.rol)) {
        return { success: false, error: 'TENANT_ISOLATION_VIOLATION: Usuario pertenece a otro tenant.' };
      }
      if (idx < 0) {
        assertPlanQuotaAllowed(db, tenant, 'users');
      }
      const record = {
        email,
        nombre: usr.nombre || email.split('@')[0],
        rol: requestedRole,
        tenant_id: tenant.tenant_id,
        org_id: tenant.org_id,
        id_planta: usr.id_planta || 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: usr.activo !== false,
        ultimo_acceso: new Date().toISOString()
      };
      if (idx >= 0) db.personas[idx] = { ...db.personas[idx], ...record };
      else db.personas.push(record);
      recordAuditEvent(tenant, session, 'ADMIN', idx >= 0 ? 'ACTUALIZAR_USUARIO' : 'CREAR_USUARIO', `${email} (${record.rol})`);
      saveDatabase(db);
      return { success: true, id: email, message: `Usuario ${email} guardado con rol ${record.rol}.` };
    }

    case 'deleteUser': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const email = String(args[0] || '').trim().toLowerCase();
      if (!email) return { success: false, error: 'Email requerido.' };
      if (email === session.email.toLowerCase()) {
        return { success: false, error: 'No puedes eliminar tu propia sesión activa.' };
      }
      const existing = db.personas.find((p) => p.email.toLowerCase() === email);
      if (existing) {
        assertTenantUserMutationAllowed(session, existing.rol, existing);
        if (existing.tenant_id !== tenant.tenant_id && !isControlPlaneRole(session.rol)) {
          return { success: false, error: 'TENANT_ISOLATION_VIOLATION: No puedes eliminar usuarios de otro tenant.' };
        }
      }
      db.personas = db.personas.filter((p) => p.email.toLowerCase() !== email);
      recordAuditEvent(tenant, session, 'ADMIN', 'ELIMINAR_USUARIO', email);
      saveDatabase(db);
      return { success: true, id: email, message: `Usuario ${email} eliminado.` };
    }

    case 'getAuditTrail': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      return { success: true, logs: tenant.auditLogs || [] };
    }

    case 'getAPIConfig': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      const rawKey = resolveGeminiApiKey(db);
      return {
        success: true,
        hasKey: Boolean(rawKey),
        maskedKey: maskApiKey(rawKey),
        source: db?.aiConfig?.geminiApiKey ? 'Bóveda Local' : rawKey ? 'Variable .env' : 'Sin configurar'
      };
    }

    case 'saveAPIConfig': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const rawKey = String(args[0] || '').trim();
      if (!rawKey || rawKey.includes('••••')) {
        return { success: false, error: 'Ingresa una API Key válida de Google AI Studio (Gemini).' };
      }
      db.aiConfig = {
        ...(db.aiConfig || {}),
        geminiApiKey: rawKey,
        updatedAt: new Date().toISOString(),
        updatedBy: session.email
      };
      recordAuditEvent(tenant, session, 'IA', 'ACTUALIZAR_API_KEY', 'Gemini API Key actualizada en bóveda local');
      saveDatabase(db);
      return {
        success: true,
        hasKey: true,
        maskedKey: maskApiKey(rawKey),
        source: 'Bóveda Local'
      };
    }

    case 'getCopilotAnalytics': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      const logs = tenant.iaLogs || [];
      const stats = {
        total: logs.length,
        knowledgeGaps: logs.filter((l) => l.is_knowledge_gap).length,
        positivos: logs.filter((l) => /positiv/i.test(l.sentimiento || '')).length,
        neutrales: logs.filter((l) => /neutral/i.test(l.sentimiento || 'Neutral')).length,
        frustrados: logs.filter((l) => /frustrad|negativ/i.test(l.sentimiento || '')).length
      };
      return { success: true, logs: logs.slice(0, 50), stats };
    }

    case 'getBrandingTheme': {
      const sanitizedTheme = {
        ...tenant.brandingTheme,
        ui: {
          ...(tenant.brandingTheme?.ui || {}),
          feature_flags: sanitizeTenantFeatureFlags(tenant.brandingTheme?.ui?.feature_flags)
        }
      };
      return { success: true, theme: sanitizedTheme };
    }

    /* ── Turnos por Planta (CRUD) y Notificaciones Recurrentes ── */
    case 'getPlantShifts': {
      const idPlanta = String(args[0] || '').trim();
      const sorted = (tenant.turnos || [])
        .filter((t) => !idPlanta || idPlanta === 'GLOBAL' || t.id_planta === idPlanta)
        .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
      const seen = new Set();
      const list = sorted.filter((t) => {
        const key = `${t.id_planta}::${String(t.codigo_turno || t.id_turno).toUpperCase()}::${t.id_area_o_nodo || ''}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return { success: true, turnos: list };
    }

    case 'savePlantShift': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      const shift = args[0] || {};
      const idPlanta = String(shift.id_planta || tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01').trim();
      if (shift.timezone_iana) {
        const pl = (tenant.plantas || []).find((p) => p.id_planta === idPlanta);
        if (pl) pl.timezone_iana = String(shift.timezone_iana).trim();
      }
      if (!Array.isArray(tenant.turnos)) tenant.turnos = [];
      const codigo = String(shift.codigo_turno || `T${tenant.turnos.filter((t) => t.id_planta === idPlanta).length + 1}`).trim().toUpperCase();
      const idTurno = String(shift.id_turno || '').trim() || `TRN-${idPlanta}-${codigo}`;
      const record = {
        id_turno: idTurno,
        id_planta: idPlanta,
        id_area_o_nodo: shift.id_area_o_nodo ? String(shift.id_area_o_nodo).trim() : null,
        codigo_turno: codigo,
        nombre_turno: String(shift.nombre_turno || codigo).trim(),
        hora_inicio: String(shift.hora_inicio || '06:00').trim(),
        hora_fin: String(shift.hora_fin || '14:00').trim(),
        cruza_medianoche: isShiftOvernight(shift),
        dias_operacion: Array.isArray(shift.dias_operacion) && shift.dias_operacion.length > 0
          ? shift.dias_operacion.map(Number)
          : [1, 2, 3, 4, 5, 6],
        responsable_nombre: shift.responsable_nombre ? String(shift.responsable_nombre).trim() : null,
        responsable_email: shift.responsable_email ? String(shift.responsable_email).trim().toLowerCase() : null,
        responsable_telefono: shift.responsable_telefono ? String(shift.responsable_telefono).trim() : null,
        responsable_extension: shift.responsable_extension ? String(shift.responsable_extension).trim() : null,
        standard_pack_code: normalizeStandardPack(shift.standard_pack_code),
        orden: Number(shift.orden || 1),
        activo: shift.activo !== false
      };
      const idx = tenant.turnos.findIndex(
        (t) =>
          t.id_turno === idTurno ||
          (t.id_planta === idPlanta &&
            String(t.codigo_turno || '').toUpperCase() === codigo &&
            (t.id_area_o_nodo || null) === (record.id_area_o_nodo || null))
      );
      if (idx >= 0) {
        record.id_turno = tenant.turnos[idx].id_turno;
        tenant.turnos[idx] = record;
      } else {
        tenant.turnos.push(record);
      }
      recordAuditEvent(tenant, session, 'ADMIN', idx >= 0 ? 'ACTUALIZAR_TURNO' : 'CREAR_TURNO', `${idPlanta} · ${record.codigo_turno} (${record.hora_inicio}-${record.hora_fin})`);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id: idTurno, data: record, message: `Turno ${record.nombre_turno} (${record.codigo_turno}) guardado.` };
    }

    case 'deletePlantShift': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const idTurno = String(args[0] || '').trim();
      tenant.turnos = (tenant.turnos || []).filter((t) => t.id_turno !== idTurno);
      recordAuditEvent(tenant, session, 'ADMIN', 'ELIMINAR_TURNO', idTurno);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id: idTurno, message: 'Turno eliminado.' };
    }

    case 'getEsdNotifications': {
      const filters = args[0] || {};
      const created = evaluateTenantScheduledNotifications(tenant, new Date());
      if (created.length > 0) saveDatabase(db);
      const idPlanta = String(filters.id_planta || '').trim();
      const soloNoLeidas = Boolean(filters.solo_no_leidas);
      const list = (tenant.notificaciones || []).filter((n) => {
        if (idPlanta && idPlanta !== 'GLOBAL' && n.id_planta !== idPlanta) return false;
        if (soloNoLeidas && n.estado === 'LEIDA') return false;
        return true;
      });
      const unreadCount = (tenant.notificaciones || []).filter((n) => n.estado !== 'LEIDA').length;
      return { success: true, notificaciones: list.slice(0, 50), unreadCount };
    }

    case 'evaluateScheduledNotifications': {
      const created = evaluateTenantScheduledNotifications(tenant, new Date());
      if (created.length > 0) {
        recordAuditEvent(tenant, session, 'CALIDAD', 'EVALUAR_NOTIFICACIONES', `${created.length} alertas recurrentes generadas`);
        saveDatabase(db);
      }
      return {
        success: true,
        generadas: created.length,
        notificaciones: (tenant.notificaciones || []).slice(0, 50)
      };
    }

    case 'markNotificationRead': {
      const idNtf = String(args[0] || '').trim();
      if (idNtf === 'ALL') {
        for (const n of tenant.notificaciones || []) n.estado = 'LEIDA';
      } else {
        const target = (tenant.notificaciones || []).find((n) => n.id_notificacion === idNtf);
        if (target) target.estado = 'LEIDA';
      }
      saveDatabase(db);
      return { success: true, id: idNtf };
    }

    /* ── Plantillas de Etiquetas QR / Code 128 / Híbrido ── */
    case 'getLabelTemplates': {
      if (!Array.isArray(tenant.labelTemplates) || tenant.labelTemplates.length === 0) {
        tenant.labelTemplates = createDefaultLabelTemplates();
      }
      return { success: true, plantillas: tenant.labelTemplates };
    }

    case 'saveLabelTemplate': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      const tpl = args[0] || {};
      if (!Array.isArray(tenant.labelTemplates)) {
        tenant.labelTemplates = createDefaultLabelTemplates();
      }
      const id = String(tpl.id_plantilla || '').trim() || `TPL-CUSTOM-${Date.now().toString().slice(-6)}`;
      const record = {
        ...tpl,
        id_plantilla: id,
        nombre: String(tpl.nombre || 'Plantilla Personalizada').trim(),
        tipo_papel: tpl.tipo_papel || 'CUSTOM',
        simbologia: tpl.simbologia || 'HYBRID',
        ancho_mm: Number(tpl.ancho_mm || 50),
        alto_mm: Number(tpl.alto_mm || 25),
        columnas_hoja: Math.max(1, Number(tpl.columnas_hoja || 1)),
        filas_hoja: Math.max(1, Number(tpl.filas_hoja || 1)),
        updated_at: new Date().toISOString()
      };
      if (record.es_default) {
        tenant.labelTemplates.forEach((t) => { t.es_default = false; });
      }
      const idx = tenant.labelTemplates.findIndex((t) => t.id_plantilla === id);
      if (idx >= 0) tenant.labelTemplates[idx] = record;
      else tenant.labelTemplates.push(record);
      recordAuditEvent(tenant, session, 'ADMIN', idx >= 0 ? 'ACTUALIZAR_PLANTILLA_QR' : 'CREAR_PLANTILLA_QR', `${id}: ${record.nombre} (${record.simbologia})`);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id, data: record, message: `Plantilla "${record.nombre}" guardada.` };
    }

    case 'deleteLabelTemplate': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      const targetId = String(args[0] || '').trim();
      tenant.labelTemplates = (tenant.labelTemplates || []).filter((t) => t.id_plantilla !== targetId || t.es_sistema);
      recordAuditEvent(tenant, session, 'ADMIN', 'ELIMINAR_PLANTILLA_QR', targetId);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id: targetId, message: 'Plantilla personalizada eliminada.' };
    }

    /* ── Conexiones Webhook Salientes (DataHub Push Events) ── */
    case 'getTenantWebhooks': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      return {
        success: true,
        webhooks: (tenant.webhooks || []).map(sanitizeWebhookForResponse),
        deliveries: (tenant.webhookDeliveries || []).slice(0, 40)
      };
    }

    case 'saveTenantWebhook': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const payload = args[0] || {};
      const urlCheck = validateWebhookTargetUrl(payload.target_url);
      if (!urlCheck.valid) return { success: false, error: urlCheck.error };

      if (!Array.isArray(tenant.webhooks)) tenant.webhooks = [];
      const id = String(payload.id_webhook || '').trim() || `WHK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const existingIdx = tenant.webhooks.findIndex((w) => w.id_webhook === id);
      const existing = existingIdx >= 0 ? tenant.webhooks[existingIdx] : null;
      const incomingSecret = String(payload.auth_secret || '').trim();
      const effectiveSecret = incomingSecret && !incomingSecret.includes('••••')
        ? incomingSecret
        : existing?.auth_secret_raw || '';

      const events = Array.isArray(payload.subscribed_events)
        ? payload.subscribed_events.filter((e) => ALLOWED_WEBHOOK_EVENTS.includes(e))
        : ['audit.completed', 'audit.failed'];

      const saved = {
        id_webhook: id,
        nombre: String(payload.nombre || 'Conexión Webhook').trim(),
        target_url: urlCheck.normalizedUrl,
        auth_type: payload.auth_type || 'HMAC_SHA256',
        auth_header_name: String(payload.auth_header_name || (payload.auth_type === 'BEARER' ? 'Authorization' : payload.auth_type === 'API_KEY' ? 'X-API-Key' : 'X-ESD-Signature-256')).trim(),
        auth_secret_raw: effectiveSecret,
        auth_secret_masked: maskWebhookSecret(effectiveSecret),
        subscribed_events: events.length > 0 ? events : ['audit.completed'],
        activo: payload.activo !== false,
        timeout_ms: Math.min(15000, Math.max(1000, Number(payload.timeout_ms || 5000))),
        max_retries: Math.min(5, Math.max(0, Number(payload.max_retries ?? 3))),
        updated_at: new Date().toISOString()
      };

      if (existingIdx >= 0) tenant.webhooks[existingIdx] = saved;
      else tenant.webhooks.unshift(saved);

      recordAuditEvent(tenant, session, 'DATAHUB', existingIdx >= 0 ? 'ACTUALIZAR_WEBHOOK' : 'CREAR_WEBHOOK', `${id}: ${saved.nombre} (${saved.subscribed_events.join(', ')})`);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return {
        success: true,
        id,
        data: sanitizeWebhookForResponse(saved),
        message: `Webhook "${saved.nombre}" guardado con aislamiento RLS.`
      };
    }

    case 'deleteTenantWebhook': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const id = String(args[0] || '').trim();
      tenant.webhooks = (tenant.webhooks || []).filter((w) => w.id_webhook !== id);
      recordAuditEvent(tenant, session, 'DATAHUB', 'ELIMINAR_WEBHOOK', id);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, id, message: 'Conexión Webhook eliminada.' };
    }

    case 'testTenantWebhook': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      const id = String(args[0] || '').trim();
      const wh = (tenant.webhooks || []).find((w) => w.id_webhook === id);
      if (!wh) return { success: false, error: 'Webhook no encontrado.' };
      const delivery = await deliverSingleWebhook(
        wh,
        'webhook.test',
        {
          tenant_id: tenant.tenant_id,
          message: 'Prueba de conectividad saliente desde ESD Control SaaS (DataHub)',
          sample_asset: 'ESD-0001',
          norm: 'ANSI/ESD S20.20'
        },
        { isTest: true }
      );
      if (!Array.isArray(tenant.webhookDeliveries)) tenant.webhookDeliveries = [];
      tenant.webhookDeliveries.unshift(delivery);
      tenant.webhookDeliveries = tenant.webhookDeliveries.slice(0, 80);
      saveDatabase(db);
      return { success: true, delivery };
    }

    case 'saveBrandingTheme': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'ADMIN_SSO_TI']);
      assertTenantWritable(tenant);
      const payload = args[0] || {};
      const nextUi = {
        ...(tenant.brandingTheme?.ui || {}),
        ...(payload.ui || {})
      };
      if (nextUi.feature_flags) {
        nextUi.feature_flags = sanitizeTenantFeatureFlags(nextUi.feature_flags);
      }
      tenant.brandingTheme = {
        ...tenant.brandingTheme,
        ...payload,
        ui: nextUi
      };
      recordAuditEvent(tenant, session, 'ADMIN', 'ACTUALIZAR_BRANDING', 'Configuración de identidad y módulos actualizada');
      db.syncVersion = Date.now();
      saveDatabase(db);
      return {
        success: true,
        message: 'Configuración de módulos e identidad guardada.',
        theme: tenant.brandingTheme
      };
    }

    case 'generateStationCertificate': {
      const reqPayload = args[0] || {};
      const assetId = reqPayload.id_activo || 'ESTACION';
      const policy = tenant.reportExportPolicy || {
        default_format: 'PDF',
        time_scope: 'LAST_90_DAYS',
        max_records_per_section: 25,
        sections: { general_info: true, technical_readings: true, capa_resolutions: true }
      };
      const fmt = String(reqPayload.format || policy.default_format || 'PDF').toUpperCase();
      const timeScope = String(reqPayload.override?.time_scope || policy.time_scope || 'LAST_90_DAYS').toUpperCase();
      const maxRecs = Math.max(5, Math.min(200, Number(policy.max_records_per_section || 25)));
      const nowMs = Date.now();
      const cutoffMs =
        timeScope === 'LAST_30_DAYS'
          ? nowMs - 30 * 86400000
          : timeScope === 'LAST_90_DAYS'
            ? nowMs - 90 * 86400000
            : timeScope === 'LAST_12_MONTHS'
              ? nowMs - 365 * 86400000
              : 0;
      const withinScope = (iso) => !cutoffMs || (Date.parse(iso || '') || 0) >= cutoffMs;

      const asset = (tenant.activos || []).find((a) => a.id_activo === assetId);
      const enriched = asset ? enrichAssetForUi(asset, tenant) : null;
      const auditsRaw = (tenant.auditorias || []).filter((au) => au.id_activo === assetId && withinScope(au.fecha));
      const audits = (timeScope === 'LAST_10_AUDITS' ? auditsRaw.slice(0, 10) : auditsRaw.slice(0, maxRecs));
      const tickets = (tenant.tickets || [])
        .filter((t) => t.id_activo === assetId && withinScope(t.fecha_creacion))
        .slice(0, maxRecs);
      const plant = (tenant.plantas || []).find((p) => p.id_planta === asset?.id_planta);
      const linkedSops = (tenant.sopDocuments || []).filter(
        (d) =>
          (d.estado_documento || 'APROBADO') !== 'OBSOLETO' &&
          (!d.tipo_activo_target || d.tipo_activo_target === asset?.tipo_activo)
      );
      const sections = reqPayload.override?.sections || policy.sections || { general_info: true, technical_readings: true, capa_resolutions: true };
      const generatedAt = new Date().toISOString();
      const sealPayload = JSON.stringify({
        tenant_id: tenantId,
        assetId,
        generatedAt,
        audits: audits.map((a) => a.id_auditoria),
        tickets: tickets.map((t) => ({ id: t.id_ticket, estado: t.estado, sop: t.sop_referencia || null, mfa: t.mfa_verified_at_utc || null })),
        sops: linkedSops.map((s) => `${s.codigo_documento}@v${s.version_doc}`)
      });
      const certificateSha256 = crypto.createHash('sha256').update(sealPayload).digest('hex');

      if (fmt === 'XLSX') {
        const csvLines = [
          'Seccion,Fecha,ID,Detalle,SOP_o_Instrumento,Resultado,Sello_SHA256',
          ...(sections.general_info && enriched
            ? [`GENERAL,${generatedAt.slice(0, 10)},${enriched.id_activo},"${enriched.descripcion} (${plant?.nombre_planta || ''})","${linkedSops.map((s) => `${s.codigo_documento} v${s.version_doc}`).join('; ') || 'ANSI/ESD S20.20'}",${enriched.estado_kpi},${certificateSha256.slice(0, 16)}`]
            : []),
          ...(sections.technical_readings
            ? audits.map((au) => `LECTURA,${String(au.fecha).slice(0, 10)},${au.id_auditoria},"${au.lectura_resumen || au.valor_log10 || 'N/A'} (${au.modo_ejecucion || 'AUDITORIA'})","${au.instrument_id || 'N/A'}",${au.dictamen},${certificateSha256.slice(0, 16)}`)
            : []),
          ...(sections.capa_resolutions
            ? tickets.map((t) => `CAPA,${String(t.fecha_creacion).slice(0, 10)},${t.id_ticket},"RCA: ${(t.causa_raiz || 'Pendiente').replace(/"/g, '""')}","${t.sop_referencia || 'S20.20'}${t.mfa_verified_at_utc ? ' · MFA OK' : ''}",${t.estado},${certificateSha256.slice(0, 16)}`)
            : [])
        ].join('\n');
        return {
          success: true,
          fileName: `Expediente_S2020_${assetId}.csv`,
          format: 'XLSX',
          sha256: certificateSha256,
          linked_sops: linkedSops.map((s) => ({ codigo: s.codigo_documento, version: s.version_doc, titulo: s.titulo })),
          url: `data:text/csv;charset=utf-8,${encodeURIComponent(csvLines)}`
        };
      }

      const certHtml = `<!doctype html><html lang="es"><head><meta charset="utf-8"/><title>Certificado ANSI/ESD S20.20 - ${assetId}</title></head><body style="font-family:sans-serif;padding:24px;color:#0f172a"><h1>Certificado Normativo ANSI/ESD S20.20 · ${assetId}</h1><p><strong>Organización:</strong> ${tenant.razon_social} · <strong>Planta:</strong> ${plant?.nombre_planta || 'N/A'} · <strong>Alcance:</strong> ${timeScope}</p><p><strong>SOPs Aplicables:</strong> ${linkedSops.map((s) => `${s.codigo_documento} v${s.version_doc}`).join(', ') || 'ANSI/ESD S20.20 Base'}</p><p style="font-family:monospace;font-size:11px;background:#f1f5f9;padding:8px">SHA-256 WORM Seal: ${certificateSha256} · Emitido: ${generatedAt}</p></body></html>`;
      return {
        success: true,
        fileName: `Certificado_S2020_${assetId}.html`,
        format: 'PDF',
        sha256: certificateSha256,
        generated_at: generatedAt,
        asset: enriched,
        plant_name: plant?.nombre_planta || '',
        audits,
        tickets,
        linked_sops: linkedSops.map((s) => ({ codigo: s.codigo_documento, version: s.version_doc, titulo: s.titulo })),
        url: `data:text/html;charset=utf-8,${encodeURIComponent(certHtml)}`
      };
    }

    case 'getTenantEntitlements':
      return { success: true, entitlements: tenant.entitlements };

    case 'updateTenantEntitlements': {
      assertRole(session, ['SAAS_OWNER']);
      tenant.entitlements = { ...tenant.entitlements, ...(args[0] || {}) };
      saveDatabase(db);
      return { success: true };
    }

    case 'getSsoGroupMappings':
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      return { success: true, mappings: tenant.ssoMappings || [] };

    case 'saveSsoGroupMapping': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const m = args[0] || {};
      const idMap = m.id_mapping || `MAP-${Date.now().toString().slice(-4)}`;
      tenant.ssoMappings = tenant.ssoMappings || [];
      tenant.ssoMappings.push({ ...m, id_mapping: idMap });
      saveDatabase(db);
      return { success: true, id_mapping: idMap };
    }

    case 'getTenantStorageConfig':
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      return { success: true, storage: tenant.storageConfig };

    case 'saveTenantStorageConfig': {
      assertRole(session, ['SAAS_OWNER']);
      tenant.storageConfig = { ...tenant.storageConfig, ...(args[0] || {}) };
      saveDatabase(db);
      return { success: true };
    }

    case 'requestPresignedWormUpload': {
      assertRole(session, ['AUDITOR', 'SUPERVISOR', 'TECNICO_CAPA', 'CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const res = buildLocalPresignedWormGrant(tenant.storageConfig, tenantId, args[0] || {}, new Date());
      if (!res.ok) return { success: false, error: res.error };
      return { success: true, grant: res.grant };
    }

    case 'getCommercialPlansCatalog':
      return getPublicPricingCatalogRecord(db);

    case 'provisionCommercialTrialSignup': {
      const p = args[0] || {};
      const company = String(p.company_name || '').trim();
      const email = String(p.admin_email || '').trim().toLowerCase();
      const signer = String(p.signer_name || '').trim();
      const consent = p.legal_consent || p.consent || {};
      if (!company || !email.includes('@') || !signer) {
        return { success: false, error: 'Empresa, correo administrador y firmante son obligatorios.' };
      }
      if (!consent.accepted_terms || !consent.accepted_privacy || !consent.accepted_dpa) {
        return { success: false, error: 'Debes aceptar Términos, Privacidad y DPA (Clickwrap obligatorio).' };
      }

      const catalogSnapshot = getPublicPricingCatalogRecord(db);
      const dynamicPlans = catalogSnapshot.plans;
      const dynamicAddons = catalogSnapshot.addons || [];
      const plan = dynamicPlans.find((pl) => pl.plan_codigo === p.plan_codigo) || dynamicPlans[1] || COMMERCIAL_PLANS[1];
      const currency = ['USD', 'MXN', 'EUR'].includes(String(p.currency_code || '').toUpperCase())
        ? String(p.currency_code).toUpperCase()
        : 'USD';
      const cycle = String(p.billing_cycle || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
      const requestedAddons = Array.isArray(p.selected_addons) ? p.selected_addons.map((c) => String(c).trim().toUpperCase()) : [];
      const matchedAddons = dynamicAddons.filter((a) => a.activo !== false && requestedAddons.includes(a.addon_code));
      const addonsMonthlyMajor = matchedAddons.reduce((sum, ad) => {
        const unit = currency === 'MXN' ? ad.price_mxn_monthly : currency === 'EUR' ? Math.round(ad.price_usd_monthly * 0.92) : ad.price_usd_monthly;
        return sum + Number(unit || 0);
      }, 0);
      const monthlyMajor = (plan.prices_monthly[currency] || plan.prices_monthly.USD) + addonsMonthlyMajor;
      const subtotalMinor = cycle === 'ANNUAL'
        ? Math.round(monthlyMajor * 12 * (1 - plan.annual_discount_pct / 100) * 100)
        : Math.round(monthlyMajor * 100);
      const totalMinor = subtotalMinor + Math.round(subtotalMinor * 0.16);

      const newTenantId = `TNT-${company.replace(/[^A-Za-z0-9]/g, '').slice(0, 5).toUpperCase() || 'NEW'}-${Math.floor(10 + Math.random() * 89)}`;
      const newOrgId = `ORG-${newTenantId}`;
      const nowIso = new Date().toISOString();
      const trialDays = Math.max(1, Number(plan.trial_days || 14));
      const trialEnd = new Date(Date.now() + trialDays * 86400000).toISOString();
      const digest = crypto.createHash('sha256').update(`${newTenantId}|${email}|v2026.11|${nowIso}`).digest('hex');

      const baseClone = createInitialDatabase().tenants['TNT-ELECTRO-01'];
      const newTenant = createCleanIsolatedTenant(baseClone, {
        tenantId: newTenantId,
        orgId: newOrgId,
        razonSocial: company,
        plantId: `PLT-${newTenantId}-01`,
        areaId: 'AREA-EPA-01',
        podCode: String(p.pod_code || 'MX-BAJIO').trim().toUpperCase(),
        ubicacion: 'Cloud Trial Site',
        entitlements: {
          tenant_id: newTenantId,
          org_id: newOrgId,
          plan_codigo: plan.plan_codigo,
          plan_nombre: plan.nombre_comercial,
          estado_suscripcion: 'TRIAL',
          currency_code: currency,
          billing_cycle: cycle,
          amount_minor_units: totalMinor,
          trial_ends_at: trialEnd,
          current_period_end: trialEnd,
          billing_email: email,
          read_only_mode: false,
          modules_entitled: plan.modules_entitled,
          addons_entitled: matchedAddons.map((a) => a.addon_code),
          max_sites: plan.max_sites,
          max_assets: plan.max_assets,
          max_users: plan.max_users,
          max_rtls_gateways: plan.max_rtls_gateways,
          ai_monthly_quota: plan.ai_monthly_quota
        },
        clickwrap: {
          id_acceptance: `CLK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          org_id: newOrgId,
          tenant_id: newTenantId,
          signer_email: email,
          signer_name: signer,
          terms_version: consent.terms_version || 'v2026.11',
          privacy_version: consent.privacy_version || 'v2026.11',
          dpa_version: consent.dpa_version || 'v2026.11',
          accepted_terms: true,
          accepted_privacy: true,
          accepted_dpa: true,
          consent_digest_sha256: digest,
          accepted_at: nowIso
        }
      });

      const newAdminPersona = {
        email,
        nombre: signer,
        rol: 'CLIENT_ADMIN',
        tenant_id: newTenantId,
        org_id: newOrgId,
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: nowIso
      };

      db.tenants[newTenantId] = newTenant;
      db.personas = [newAdminPersona, ...db.personas.filter((x) => x.email !== email)];
      db.activePersonaEmail = email;
      db.syncVersion = Date.now();
      saveDatabase(db);

      const userSession = issueJwtForPersona(newAdminPersona, newTenant);
      return {
        success: true,
        tenant_id: newTenantId,
        org_id: newOrgId,
        redirect_route: '/',
        userSession,
        jwt_token: userSession.jwt_token,
        entitlements: newTenant.entitlements,
        clickwrap: newTenant.clickwrap
      };
    }

    case 'completeCommercialCheckout': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SAAS_OWNER', 'SAAS_SALES_B2B']);
      const p = args[0] || {};
      const requestedTid = p.tenant_id ? String(p.tenant_id).trim() : null;
      if (requestedTid && requestedTid !== session.tenant_id && !isControlPlaneRole(session.rol)) {
        throw new HttpAuthError(
          403,
          'CHECKOUT_TENANT_FORBIDDEN',
          `Aislamiento multi-tenant: no puedes modificar la suscripción de otra empresa (${requestedTid}).`
        );
      }
      const targetTenant = (requestedTid && db.tenants[requestedTid]) || tenant;
      const catalogSnapshot = getPublicPricingCatalogRecord(db);
      const dynamicPlans = catalogSnapshot.plans;
      const dynamicAddons = catalogSnapshot.addons || [];
      const plan = dynamicPlans.find((pl) => pl.plan_codigo === p.plan_codigo) || dynamicPlans[1] || COMMERCIAL_PLANS[1];
      const currency = ['USD', 'MXN', 'EUR'].includes(String(p.currency_code || '').toUpperCase())
        ? String(p.currency_code).toUpperCase()
        : 'USD';
      const cycle = String(p.billing_cycle || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
      const requestedAddons = Array.isArray(p.selected_addons) ? p.selected_addons.map((c) => String(c).trim().toUpperCase()) : [];
      const matchedAddons = dynamicAddons.filter((a) => a.activo !== false && requestedAddons.includes(a.addon_code));
      const addonsMonthlyMajor = matchedAddons.reduce((sum, ad) => {
        const unit = currency === 'MXN' ? ad.price_mxn_monthly : currency === 'EUR' ? Math.round(ad.price_usd_monthly * 0.92) : ad.price_usd_monthly;
        return sum + Number(unit || 0);
      }, 0);
      const planMonthlyMajor = cycle === 'ANNUAL'
        ? Math.round((plan.prices_monthly[currency] || plan.prices_monthly.USD) * (1 - plan.annual_discount_pct / 100))
        : (plan.prices_monthly[currency] || plan.prices_monthly.USD);
      const combinedMonthly = planMonthlyMajor + addonsMonthlyMajor;
      const subtotalMinor = (cycle === 'ANNUAL' ? combinedMonthly * 12 : combinedMonthly) * 100;
      const taxMinor = Math.round(subtotalMinor * 0.16);
      const totalMinor = subtotalMinor + taxMinor;
      const nowIso = new Date().toISOString();
      const periodEnd = new Date(Date.now() + (cycle === 'ANNUAL' ? 365 : 30) * 86400000).toISOString();

      targetTenant.entitlements = {
        ...targetTenant.entitlements,
        plan_codigo: plan.plan_codigo,
        plan_nombre: plan.nombre_comercial,
        estado_suscripcion: 'ACTIVO',
        currency_code: currency,
        billing_cycle: cycle,
        amount_minor_units: totalMinor,
        current_period_end: periodEnd,
        payment_brand: String(p.card_brand || 'VISA').toUpperCase(),
        payment_last4: String(p.card_last4 || '4242').slice(-4),
        billing_email: p.billing_email || targetTenant.entitlements.billing_email || session.email,
        read_only_mode: false,
        modules_entitled: plan.modules_entitled,
        addons_entitled: matchedAddons.map((a) => a.addon_code),
        max_sites: plan.max_sites,
        max_assets: plan.max_assets,
        max_users: plan.max_users,
        max_rtls_gateways: plan.max_rtls_gateways,
        ai_monthly_quota: plan.ai_monthly_quota
      };

      const invoice = {
        id_invoice: `INV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        tenant_id: targetTenant.tenant_id,
        plan_codigo: plan.plan_codigo,
        addons_billed: matchedAddons.map((a) => a.addon_code),
        currency_code: currency,
        subtotal_minor_units: subtotalMinor,
        tax_minor_units: taxMinor,
        total_minor_units: totalMinor,
        status: 'PAID',
        issued_at: nowIso,
        paid_at: nowIso
      };
      targetTenant.invoices = [invoice, ...(targetTenant.invoices || [])];
      const checkoutOrder = recordCommercialCheckoutOrder(db, targetTenant, plan, invoice, currency, cycle);
      db.syncVersion = Date.now();
      saveDatabase(db);

      return {
        success: true,
        redirect_route: '/',
        entitlements: targetTenant.entitlements,
        invoice,
        order: checkoutOrder
      };
    }

    case 'getTenantBillingOverview':
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      return {
        success: true,
        subscription: tenant.entitlements,
        invoices: tenant.invoices || [],
        clickwrap: tenant.clickwrap || null,
        plans: getPublicPricingCatalogRecord(db).plans
      };

    case 'updateTenantSubscriptionState': {
      assertRole(session, ['SAAS_OWNER']);
      const p = args[0] || {};
      const target = (p.tenant_id && db.tenants[p.tenant_id]) || tenant;
      const nextStatus = String(p.estado_suscripcion || 'ACTIVO').toUpperCase();
      target.entitlements.estado_suscripcion = nextStatus;
      target.entitlements.read_only_mode = ['PAST_DUE', 'SUSPENDIDO', 'CANCELADO'].includes(nextStatus);
      db.syncVersion = Date.now();
      saveDatabase(db);
      return { success: true, entitlements: target.entitlements };
    }

    /* ── Storage BYOS & Leads ── */
    case 'uploadEvidenceBlob': {
      assertTenantWritable(tenant);
      const p = args[0] || {};
      const vaultRec = persistEvidenceToLocalVault(db, tenant, session, {
        base64Data: p.base64Data || p.fileName || '',
        fileName: p.fileName || 'evidence.png',
        mimeType: p.mimeType || 'image/png'
      });
      saveDatabase(db);
      return {
        success: true,
        vault_id: vaultRec.vault_id,
        url: vaultRec.storage_url,
        sha256: vaultRec.sha256,
        provider: tenant.storageConfig?.storage_provider || 'MANAGED_S3_KMS'
      };
    }

    case 'uploadSopDocument': {
      assertRole(session, ['SUPERVISOR', 'CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const p = args[0] || {};
      const vaultRec = persistEvidenceToLocalVault(db, tenant, session, {
        base64Data: p.base64Data || p.fileName || '',
        fileName: p.fileName || 'sop.pdf',
        mimeType: p.mimeType || 'application/pdf'
      });
      saveDatabase(db);
      return { success: true, vault_id: vaultRec.vault_id, url: vaultRec.storage_url, sha256: vaultRec.sha256 };
    }

    case 'getSignedPreviewUrl':
      return { success: true, signedUrl: String(args[0] || '') };

    case 'submitB2BQuoteRequest': {
      const p = args[0] || {};
      const idSolicitud = `LEAD-${Math.floor(1000 + Math.random() * 8999)}`;
      const sol = db.controlPlane.solutionsCatalog.find((s) => s.id_solucion === p.id_solucion);
      const lead = {
        id_solicitud: idSolicitud,
        org_id: tenant.org_id,
        tenant_id: tenant.tenant_id,
        id_planta: session.id_planta || 'GLOBAL',
        id_solucion: p.id_solucion,
        titulo_solucion: sol?.titulo_prescriptivo || p.id_solucion,
        origen_disparo: p.origen_disparo || 'COPILOTO_IA',
        solicitante_email: session.email,
        id_activo_origen: p.id_activo_origen || null,
        id_ticket_origen: p.id_ticket_origen || null,
        contexto_tecnico_json: p.contexto_tecnico_json || {},
        notas_usuario: p.notas_usuario || '',
        estado_crm: 'NUEVA',
        created_at: new Date().toISOString()
      };
      tenant.quoteRequests.unshift(lead);
      db.controlPlane.commercialLeads.unshift(lead);
      saveDatabase(db);
      return { success: true, id_solicitud: idSolicitud };
    }

    case 'getTenantQuoteRequests':
      return { success: true, requests: tenant.quoteRequests || [] };

    /* ── AI Copilot RAG v2, RCA, Predictive log10 & Prescriptive ── */
    case 'queryCopilotRagV2': {
      const q = String(args[0]?.pregunta || '').trim();
      const sopScored = (tenant.sopChunks || []).map((c) => {
        const sim = computeLexicalScore(q, `${c.doc_title} ${c.section_ref} ${c.chunk_text}`);
        return {
          source_scope: 'TENANT_SOP',
          priority_tier: 1,
          citation_ref: `${c.source_doc_id} ${c.section_ref}`,
          doc_title: c.doc_title,
          excerpt_text: c.chunk_text,
          similitud_coseno: sim,
          weighted_score: Number((sim * 1.25).toFixed(4))
        };
      });
      const stdScored = GLOBAL_STANDARD_KNOWLEDGE.map((s) => {
        const sim = computeLexicalScore(q, `${s.citation_ref} ${s.doc_title} ${s.excerpt_text}`);
        return {
          source_scope: 'GLOBAL_STANDARD',
          priority_tier: 2,
          citation_ref: s.citation_ref,
          doc_title: s.doc_title,
          excerpt_text: s.excerpt_text,
          similitud_coseno: sim,
          weighted_score: sim
        };
      });
      const citations = [...sopScored, ...stdScored]
        .filter((c) => c.similitud_coseno >= 0.15)
        .sort((a, b) => b.weighted_score - a.weighted_score)
        .slice(0, 4);
      const maxSim = citations[0]?.similitud_coseno || 0;
      const isGap = maxSim < 0.35;
      return {
        success: true,
        respuesta: isGap
          ? 'No encontré un SOP o cláusula normativa con respaldo suficiente para esta consulta.'
          : `[${citations[0].citation_ref}] ${citations[0].excerpt_text}`,
        citations,
        max_similarity: maxSim,
        is_knowledge_gap: isGap
      };
    }

    case 'queryAgenticCopilot': {
      // Cuota administrada con degradación inteligente al motor local S20.20 al 100% (nunca bloquea al operador en piso)
      const result = await runAgenticCopilot(db, tenant, session, args[0] || {});
      saveDatabase(db);
      return result;
    }

    case 'suggestCapaRootCause': {
      return {
        success: true,
        suggestions: runDynamicCapaRcaSuggestions(tenant, args[0] || {})
      };
    }

    case 'upsertTenantSopChunk': {
      assertRole(session, ['SUPERVISOR', 'CLIENT_ADMIN']);
      assertTenantWritable(tenant);
      const chunk = args[0] || {};
      const id = `CHK-${Date.now().toString().slice(-4)}`;
      tenant.sopChunks.push({ id_chunk: id, tenant_id: tenantId, ...chunk });
      recordAuditEvent(tenant, session, 'IA', 'CREAR_SOP_CHUNK', `${id}: ${chunk.doc_title || ''}`);
      saveDatabase(db);
      return { success: true, id_chunk: id };
    }

    case 'listTenantSops': {
      const siteScope = session?.id_planta && session.id_planta !== 'GLOBAL' ? session.id_planta : null;
      const docs = (tenant.sopDocuments || []).filter(
        (d) => (!d.tenant_id || d.tenant_id === tenantId) && (!siteScope || !d.id_planta || d.id_planta === siteScope)
      );
      return { success: true, documents: docs };
    }

    case 'uploadTenantSop': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      const p = args[0] || {};
      const codigo = String(p.codigo_documento || '').trim().toUpperCase();
      const titulo = String(p.titulo || '').trim();
      const rawText = String(p.raw_text || '').trim();
      if (!codigo || !titulo || rawText.length < 30) {
        return {
          success: false,
          error: 'Código, título y contenido técnico (mín. 30 caracteres) son obligatorios para indexar el SOP.'
        };
      }
      const version = String(p.version_doc || '1.0').trim();
      const formato = ['PDF', 'DOCX', 'MARKDOWN', 'TEXT'].includes(String(p.formato_archivo || '').toUpperCase())
        ? String(p.formato_archivo).toUpperCase()
        : 'MARKDOWN';
      const contentSha = crypto.createHash('sha256').update(`${tenantId}|${codigo}|${version}|${rawText}`).digest('hex');
      const idSopDoc = `SOP-${codigo.replace(/[^A-Z0-9-]/g, '')}-${contentSha.slice(0, 6).toUpperCase()}`;

      const sopStandardPack = normalizeStandardPack(p.standard_pack_code);
      const chunks = chunkSopMarkdownText(rawText, {
        idSopDoc,
        tenantId,
        idPlanta: p.id_planta || null,
        standardPackCode: sopStandardPack,
        codigo,
        titulo,
        tipoActivoTarget: p.tipo_activo_target || null
      });

      tenant.sopDocuments = Array.isArray(tenant.sopDocuments) ? tenant.sopDocuments : [];
      tenant.sopChunks = Array.isArray(tenant.sopChunks) ? tenant.sopChunks : [];
      const estadoDoc = ['BORRADOR', 'EN_REVISION', 'APROBADO', 'OBSOLETO'].includes(String(p.estado_documento || '').toUpperCase())
        ? String(p.estado_documento).toUpperCase()
        : 'APROBADO';

      // Versionado documental: solo obsolesce versiones anteriores cuando la nueva entra APROBADA
      const obsoletedIds = new Set();
      if (estadoDoc === 'APROBADO') {
        for (const prevDoc of tenant.sopDocuments) {
          if (prevDoc.codigo_documento === codigo && prevDoc.version_doc !== version) {
            prevDoc.estado_documento = 'OBSOLETO';
            prevDoc.estado_indexacion = 'PENDING_APPROVAL';
            obsoletedIds.add(prevDoc.id_sop_doc);
          }
        }
      }
      tenant.sopDocuments = tenant.sopDocuments.filter(
        (d) => !(d.codigo_documento === codigo && d.version_doc === version)
      );
      tenant.sopChunks = tenant.sopChunks.filter(
        (c) => c.id_sop_doc !== idSopDoc && !obsoletedIds.has(c.id_sop_doc)
      );

      const nowIso = new Date().toISOString();
      const vigenteHasta = String(p.vigente_hasta || '').trim() || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
      const vaultSop = persistEvidenceToLocalVault(db, tenant, session, {
        base64Data: p.file_base64 || undefined,
        content: p.file_base64 ? undefined : rawText,
        fileName: `${idSopDoc}.${formato.toLowerCase()}`,
        mimeType: p.file_mime_type || (formato === 'PDF' ? 'application/pdf' : 'text/plain')
      });
      const docRecord = {
        id_sop_doc: idSopDoc,
        tenant_id: tenantId,
        id_planta: p.id_planta || null,
        standard_pack_code: sopStandardPack,
        codigo_documento: codigo,
        titulo,
        version_doc: version,
        formato_archivo: formato,
        tipo_activo_target: p.tipo_activo_target || null,
        storage_uri: vaultSop.storage_url,
        content_sha256: contentSha,
        raw_text: rawText,
        estado_documento: estadoDoc,
        estado_indexacion: estadoDoc === 'APROBADO' ? 'READY' : 'PENDING_APPROVAL',
        total_chunks: chunks.length,
        vigente_desde: nowIso.slice(0, 10),
        vigente_hasta: vigenteHasta,
        aprobado_por: estadoDoc === 'APROBADO' ? session.email : null,
        subido_por: session.email,
        updated_at: nowIso,
        chunks_preview: chunks.slice(0, 5).map((c) => ({ section_ref: c.section_ref, chunk_text: c.chunk_text }))
      };

      tenant.sopDocuments.unshift(docRecord);
      if (estadoDoc === 'APROBADO') {
        tenant.sopChunks.push(...chunks);
      }
      recordAuditEvent(tenant, session, 'SOPS', 'INDEXAR_SOP', `${codigo} v${version} [${estadoDoc}] (${chunks.length} chunks RLS)`);
      saveDatabase(db);
      return { success: true, document: docRecord, chunks_indexed: estadoDoc === 'APROBADO' ? chunks.length : 0 };
    }

    case 'updateTenantSopStatus': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      const p = args[0] || {};
      const doc = (tenant.sopDocuments || []).find((d) => d.id_sop_doc === p.id_sop_doc);
      if (!doc) return { success: false, error: 'Documento SOP no encontrado.' };
      const nextStatus = String(p.estado_documento || 'APROBADO').toUpperCase();
      if (!['BORRADOR', 'EN_REVISION', 'APROBADO', 'OBSOLETO'].includes(nextStatus)) {
        return { success: false, error: 'Estado documental inválido.' };
      }
      doc.estado_documento = nextStatus;
      doc.estado_indexacion = nextStatus === 'APROBADO' ? 'READY' : 'PENDING_APPROVAL';
      if (nextStatus === 'APROBADO') doc.aprobado_por = session.email;
      if (p.vigente_hasta) doc.vigente_hasta = String(p.vigente_hasta).slice(0, 10);
      doc.updated_at = new Date().toISOString();

      tenant.sopChunks = Array.isArray(tenant.sopChunks) ? tenant.sopChunks : [];
      let chunksIndexed = 0;

      if (nextStatus === 'APROBADO') {
        // Obsolescer revisiones previas del mismo código y purgar sus chunks
        const obsoletedIds = new Set();
        for (const other of tenant.sopDocuments || []) {
          if (other.id_sop_doc !== doc.id_sop_doc && other.codigo_documento === doc.codigo_documento) {
            other.estado_documento = 'OBSOLETO';
            other.estado_indexacion = 'PENDING_APPROVAL';
            obsoletedIds.add(other.id_sop_doc);
          }
        }
        tenant.sopChunks = tenant.sopChunks.filter(
          (c) => c.id_sop_doc !== doc.id_sop_doc && !obsoletedIds.has(c.id_sop_doc)
        );
        const sourceText =
          String(doc.raw_text || '').trim() ||
          (Array.isArray(doc.chunks_preview)
            ? doc.chunks_preview.map((cp) => `${cp.section_ref}\n${cp.chunk_text}`).join('\n\n')
            : '');
        const newChunks = chunkSopMarkdownText(sourceText, {
          idSopDoc: doc.id_sop_doc,
          tenantId,
          idPlanta: doc.id_planta || null,
          standardPackCode: normalizeStandardPack(doc.standard_pack_code),
          codigo: doc.codigo_documento,
          titulo: doc.titulo,
          tipoActivoTarget: doc.tipo_activo_target || null
        });
        doc.total_chunks = newChunks.length;
        tenant.sopChunks.push(...newChunks);
        chunksIndexed = newChunks.length;
      } else {
        tenant.sopChunks = tenant.sopChunks.filter((c) => c.id_sop_doc !== doc.id_sop_doc);
      }

      recordAuditEvent(tenant, session, 'SOPS', 'ACTUALIZAR_ESTADO_SOP', `${doc.codigo_documento} v${doc.version_doc} -> ${nextStatus} (${chunksIndexed} chunks RAG)`);
      saveDatabase(db);
      return { success: true, document: doc, chunks_indexed: chunksIndexed };
    }

    case 'deleteTenantSop': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      const idSopDoc = String(args[0] || '');
      const existing = (tenant.sopDocuments || []).find((d) => d.id_sop_doc === idSopDoc);
      if (!existing) return { success: false, error: 'Documento SOP no encontrado en este tenant.' };
      tenant.sopDocuments = (tenant.sopDocuments || []).filter((d) => d.id_sop_doc !== idSopDoc);
      // Solo elimina los chunks del idSopDoc borrado (nunca borra chunks de otra versión activa del mismo código)
      tenant.sopChunks = (tenant.sopChunks || []).filter((c) => c.id_sop_doc !== idSopDoc);
      recordAuditEvent(tenant, session, 'SOPS', 'ELIMINAR_SOP', `${existing.codigo_documento} (${idSopDoc})`);
      saveDatabase(db);
      return { success: true };
    }

    case 'getMatchingSopsForAsset': {
      const p = args[0] || {};
      const queryText = `${p.tipo_activo || ''} ${p.descripcion || ''} ${p.query || ''}`.trim();
      const requestedPack = p.standard_pack_code ? normalizeStandardPack(p.standard_pack_code) : null;
      const userSiteScope = session?.id_planta && session.id_planta !== 'GLOBAL' ? session.id_planta : null;
      const todayIso = new Date().toISOString().slice(0, 10);
      const sopDocById = new Map((tenant.sopDocuments || []).map((d) => [d.id_sop_doc, d]));
      const matches = [];
      for (const ch of tenant.sopChunks || []) {
        if (userSiteScope && ch.id_planta && ch.id_planta !== userSiteScope) continue;
        const parentDoc = ch.id_sop_doc ? sopDocById.get(ch.id_sop_doc) : null;
        if (parentDoc) {
          if (String(parentDoc.estado_documento || 'APROBADO').toUpperCase() !== 'APROBADO') continue;
          if (parentDoc.vigente_hasta && String(parentDoc.vigente_hasta).slice(0, 10) < todayIso) continue;
        }
        const chPack = normalizeStandardPack(ch.standard_pack_code);
        if (requestedPack && chPack !== requestedPack) continue;
        const score = computeLexicalScore(
          queryText,
          `${ch.source_doc_id || ''} ${ch.doc_title || ''} ${ch.tipo_activo_aplicable || ''} ${ch.chunk_text || ''}`
        );
        const typeBoost =
          p.tipo_activo && ch.tipo_activo_aplicable &&
          String(ch.tipo_activo_aplicable).toUpperCase().includes(String(p.tipo_activo).toUpperCase())
            ? 0.35
            : 0;
        if (score + typeBoost >= 0.15) {
          matches.push({
            id_sop_doc: ch.id_sop_doc || ch.id_chunk,
            codigo_documento: ch.source_doc_id,
            titulo: ch.doc_title,
            section_ref: ch.section_ref,
            excerpt: ch.chunk_text,
            authority_tier: 1,
            source_scope: 'TENANT_SOP',
            _score: score + typeBoost
          });
        }
      }
      matches.sort((a, b) => b._score - a._score);
      return {
        success: true,
        matches: matches.slice(0, 3).map(({ _score, ...rest }) => rest)
      };
    }

    case 'getPredictiveDriftAlerts': {
      const liveRisks = recomputeTenantPredictiveRisks(tenant);
      saveDatabase(db);
      return {
        success: true,
        predictions: liveRisks,
        alerts: liveRisks
      };
    }

    case 'getPrescriptiveRecommendations':
      return {
        success: true,
        recommendations: (tenant.recommendations || []).filter((r) => r.estado_ux !== 'DESCARTADA')
      };

    case 'updateRecommendationStatus': {
      const [idRec, estado] = args;
      const rec = (tenant.recommendations || []).find((r) => r.id_recomendacion === idRec);
      if (rec) rec.estado_ux = estado;
      saveDatabase(db);
      return { success: true };
    }

    /* ── Control Plane SuperAdmin B2B (Telemetría 100% Viva, sin datos estáticos) ── */
    case 'getGlobalPainHeatmap':
      assertRole(session, ['SAAS_OWNER', 'SAAS_CORPORATE_DIRECTOR', 'SAAS_SALES_B2B']);
      return computeLiveGlobalPainHeatmap(db, 3);

    case 'getCustomerSuccessRadar':
      assertRole(session, ['SAAS_OWNER', 'SAAS_CORPORATE_DIRECTOR', 'SAAS_SALES_B2B']);
      return computeLiveCustomerSuccessRadar(db);

    case 'getCommercialLeads':
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      return { success: true, leads: db.controlPlane.commercialLeads };

    case 'updateCommercialLeadStatus': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      const [idSol, nextStatus] = args;
      const lead = db.controlPlane.commercialLeads.find((l) => l.id_solicitud === idSol);
      if (lead) lead.estado_crm = nextStatus;
      saveDatabase(db);
      return { success: true };
    }

    case 'getSolutionsCatalog':
      return { success: true, solutions: db.controlPlane.solutionsCatalog };

    case 'upsertSolutionCatalogItem': {
      assertRole(session, ['SAAS_OWNER']);
      const sol = args[0] || {};
      const idx = db.controlPlane.solutionsCatalog.findIndex((s) => s.id_solucion === sol.id_solucion);
      if (idx >= 0) db.controlPlane.solutionsCatalog[idx] = sol;
      else db.controlPlane.solutionsCatalog.unshift(sol);
      saveDatabase(db);
      return { success: true, id_solucion: sol.id_solucion };
    }

    /* ── Sprint 3: Triaje QR (/report), Hoja de Vida RUL/MTBF y Radar B2B Dual ── */
    case 'getSignedTriajeLink': {
      const idActivo = String(args[0] || '').trim().toUpperCase();
      const asset = (tenant.activos || []).find((a) => String(a.id_activo).toUpperCase() === idActivo);
      if (!asset) return { success: false, error: `Activo '${idActivo}' no encontrado.` };
      const policy = getTenantTriajePolicy(tenant);
      const token = computeQrTriajeHmacSync(tenant.tenant_id, asset.id_activo);
      return {
        success: true,
        link: {
          id_activo: asset.id_activo,
          tenant_id: tenant.tenant_id,
          hmac_token: token,
          report_url: `/report?asset=${encodeURIComponent(asset.id_activo)}&t=${token}`,
          require_sso: Boolean(policy.require_sso_for_qr_report)
        }
      };
    }

    case 'getTriajePolicy': {
      return { success: true, policy: getTenantTriajePolicy(tenant) };
    }

    case 'saveTriajePolicy': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SAAS_OWNER']);
      assertTenantWritable(tenant);
      const p = args[0] || {};
      const current = getTenantTriajePolicy(tenant);
      tenant.triajePolicy = {
        ...current,
        tenant_id: tenant.tenant_id,
        require_sso_for_qr_report: Boolean(p.require_sso_for_qr_report),
        rate_limit_max_per_10m: Math.max(1, Math.min(50, Number(p.rate_limit_max_per_10m || current.rate_limit_max_per_10m || 5))),
        updated_at: new Date().toISOString(),
        updated_by: session.email
      };
      recordAuditEvent(
        tenant,
        session,
        'ADMIN',
        'ACTUALIZAR_POLITICA_TRIAJE_QR',
        `require_sso_for_qr_report=${tenant.triajePolicy.require_sso_for_qr_report}, rate_limit=${tenant.triajePolicy.rate_limit_max_per_10m}/10m`
      );
      saveDatabase(db);
      return { success: true, policy: tenant.triajePolicy };
    }

    case 'getTriajeFindings': {
      const siteScope = session?.id_planta && session.id_planta !== 'GLOBAL' ? session.id_planta : null;
      const list = (tenant.triajeFindings || []).filter((f) => !siteScope || f.id_planta === siteScope);
      return { success: true, findings: list };
    }

    case 'submitTriajeReport': {
      assertTenantWritable(tenant);
      const res = submitTriajeFindingRecord(db, tenant, args[0] || {}, {
        hasValidSsoSession: Boolean(session?.email),
        clientIp: 'rpc-session',
        actorEmail: session?.email || null
      });
      if (res.success && res.finding) {
        recordAuditEvent(tenant, session, 'TRIAJE', 'REPORTAR_HALLAZGO', `${res.finding.id_hallazgo} (${res.finding.id_activo})`);
        dispatchTenantWebhookEvent(tenant, 'asset.found_external', {
          id_hallazgo: res.finding.id_hallazgo,
          id_activo: res.finding.id_activo,
          motivo: res.finding.motivo,
          ubicacion_encontrada: res.finding.ubicacion_encontrada
        }).catch(() => {});
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'resolveTriajeFinding': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'SAAS_OWNER']);
      assertTenantWritable(tenant);
      const res = resolveTriajeFindingAction(tenant, session, args[0] || {});
      if (res.success) {
        recordAuditEvent(
          tenant,
          session,
          'TRIAJE',
          String(args[0]?.action || 'RESOLVER_HALLAZGO'),
          `${res.finding.id_hallazgo} -> ${res.finding.estado_hallazgo}${res.id_ticket_capa ? ` (${res.id_ticket_capa})` : ''}`
        );
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getAssetLifecycleProfile': {
      const idActivo = String(args[0] || '').trim().toUpperCase();
      return computeAssetLifecycleProfile(tenant, idActivo);
    }

    case 'schedulePreventiveOrder': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'SAAS_OWNER']);
      assertTenantWritable(tenant);
      const res = schedulePreventiveOrderRecord(tenant, args[0] || {});
      if (res.success && res.order) {
        recordAuditEvent(
          tenant,
          session,
          'ACTIVOS',
          'PROGRAMAR_PREVENTIVO',
          `${res.order.id_orden} (${res.order.id_activo} · ${res.order.componente_objetivo})`
        );
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getDualCommercialRadar': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      return buildDualCommercialRadarView(db, 3);
    }

    /* ── Ola 5 Sprint 1: Control Plane Staff/Pods, IA 2 Capas (Registro Dinámico + BYOM) y Política Reportes ── */
    case 'getSaasStaffAndPods': {
      assertRole(session, ['SAAS_OWNER']);
      ensureOla5ControlPlaneState(db);
      return {
        success: true,
        pods: db.controlPlane.regionalPods,
        staff: db.controlPlane.saasStaffMembers
      };
    }

    case 'saveRegionalPod': {
      assertRole(session, ['SAAS_OWNER']);
      const res = saveRegionalPodRecord(db, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveSaasStaffMember': {
      assertRole(session, ['SAAS_OWNER']);
      const res = saveSaasStaffMemberRecord(db, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getAiPlatformConfig': {
      assertRole(session, ['SAAS_OWNER']);
      ensureOla5ControlPlaneState(db);
      return {
        success: true,
        registry: db.controlPlane.aiModelRegistry,
        policies: db.controlPlane.aiPlatformPolicies
      };
    }

    case 'saveAiModelRegistryEntry': {
      assertRole(session, ['SAAS_OWNER']);
      const res = saveAiModelRegistryEntryRecord(db, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'deleteAiModelRegistryEntry': {
      assertRole(session, ['SAAS_OWNER']);
      const res = deleteAiModelRegistryEntryRecord(db, args[0]);
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveAiPlatformPolicy': {
      assertRole(session, ['SAAS_OWNER']);
      const res = saveAiPlatformPolicyRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getTenantAiGovernance': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      ensureOla5ControlPlaneState(db);
      return {
        success: true,
        policy: serializeTenantAiGovernance(tenant)
      };
    }

    case 'saveTenantAiGovernance': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      ensureOla5ControlPlaneState(db);
      const res = saveTenantAiGovernanceRecord(tenant, session, args[0] || {});
      if (res.success) {
        recordAuditEvent(
          tenant,
          session,
          'IA',
          'ACTUALIZAR_GOBERNANZA_IA',
          `copilot=${res.policy.copilot_enabled}, tone=${res.policy.operational_tone}, byom=${res.policy.byom_enabled}`
        );
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getReportExportPolicy': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      ensureOla5ControlPlaneState(db);
      return getReportExportPolicyRecord(tenant);
    }

    case 'saveReportExportPolicy': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      ensureOla5ControlPlaneState(db);
      const res = saveReportExportPolicyRecord(tenant, args[0] || {});
      if (res.success) {
        recordAuditEvent(
          tenant,
          session,
          'DATAHUB',
          'ACTUALIZAR_POLITICA_REPORTES',
          `format=${res.policy.default_format}, scope=${res.policy.time_scope}, max=${res.policy.max_records_per_section}`
        );
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    /* ── Ola 5 Sprint 2: Jerarquía 5 Niveles, Secuencias por Sede, Self-Service BI 360° & BI Token ── */
    case 'getOrgHierarchyAndSequences': {
      ensureOla5Sprint2State(db);
      return {
        success: true,
        level_labels: tenant.orgLevelLabels,
        nodes: tenant.orgHierarchyNodes || [],
        sequences: tenant.assetSequenceScopes || []
      };
    }

    case 'saveOrgLevelLabels': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      ensureOla5Sprint2State(db);
      const res = saveOrgLevelLabelsRecord(tenant, args[0] || {});
      if (res.success) {
        recordAuditEvent(tenant, session, 'ADMIN', 'ACTUALIZAR_NIVELES_JERARQUIA', Object.values(res.level_labels).join(' -> '));
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveOrgHierarchyNode': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      ensureOla5Sprint2State(db);
      const res = saveOrgHierarchyNodeRecord(tenant, args[0] || {});
      if (res.success && res.node) {
        recordAuditEvent(tenant, session, 'ADMIN', 'GUARDAR_NODO_ORG', `${res.node.path_materialized} (${res.node.standard_pack_code})`);
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'deleteOrgHierarchyNode': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      ensureOla5Sprint2State(db);
      const res = deleteOrgHierarchyNodeRecord(tenant, args[0]);
      if (res.success) {
        recordAuditEvent(tenant, session, 'ADMIN', 'ELIMINAR_NODO_ORG', String(args[0] || ''));
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveAssetSequenceScope': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      ensureOla5Sprint2State(db);
      const res = saveAssetSequenceScopeRecord(tenant, args[0] || {});
      if (res.success && res.sequence) {
        recordAuditEvent(
          tenant,
          session,
          'ADMIN',
          'ACTUALIZAR_SECUENCIA_SEDE',
          `${res.sequence.scope_key} (${res.sequence.id_mode} · ${res.sequence.prefix})`
        );
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'previewNextScopedAssetId': {
      ensureOla5Sprint2State(db);
      return generateNextScopedAssetIdForTenant(tenant, String(args[0] || ''), false);
    }

    case 'getBiCanvasWorkspace': {
      ensureOla5Sprint2State(db);
      return getBiCanvasWorkspaceForContext(db, tenant, session, args[0] || 'TENANT');
    }

    case 'executeBiCanvasQuery': {
      ensureOla5Sprint2State(db);
      return executeBiCanvasQueryForContext(db, tenant, session, args[0] || {});
    }

    case 'saveBiCustomDashboard': {
      ensureOla5Sprint2State(db);
      const payload = args[0] || {};
      if (String(payload.plane_scope || 'TENANT').toUpperCase() !== 'CONTROL') {
        assertTenantWritable(tenant);
      }
      const res = saveBiCustomDashboardRecord(db, tenant, session, payload);
      if (res.success && res.dashboard) {
        recordAuditEvent(tenant, session, 'DATAHUB', 'GUARDAR_TABLERO_BI', `${res.dashboard.nombre} (${res.dashboard.widgets.length} widgets)`);
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'deleteBiCustomDashboard': {
      ensureOla5Sprint2State(db);
      const [dashboardId, planeScope] = args;
      const res = deleteBiCustomDashboardRecord(db, tenant, session, dashboardId, planeScope || 'TENANT');
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'listBiReadOnlyTokens': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      ensureOla5Sprint2State(db);
      return listBiReadOnlyTokensRecord(tenant);
    }

    case 'createBiReadOnlyToken': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      ensureOla5Sprint2State(db);
      const res = createBiReadOnlyTokenRecord(tenant, session, args[0] || {});
      if (res.success && res.token) {
        recordAuditEvent(tenant, session, 'DATAHUB', 'CREAR_BI_READONLY_TOKEN', `${res.token.label} (${res.token.token_prefix})`);
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'revokeBiReadOnlyToken': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      ensureOla5Sprint2State(db);
      const res = revokeBiReadOnlyTokenRecord(tenant, args[0]);
      if (res.success) {
        recordAuditEvent(tenant, session, 'DATAHUB', 'REVOCAR_BI_READONLY_TOKEN', String(args[0] || ''));
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    /* ── Ola 5 Sprint 3: Helpdesk Regional, SLA, Formularios Dinámicos, JIT 24h, Agent Assist & UX Friction ── */
    case 'getTenantSupportWorkspace': {
      ensureOla5Sprint3State(db);
      const res = getTenantSupportWorkspaceRecord(db, tenant);
      if (res.escalated_any) saveDatabase(db);
      return res;
    }

    case 'createSupportTicket': {
      assertTenantWritable(tenant);
      ensureOla5Sprint3State(db);
      const res = createSupportTicketRecord(db, tenant, session, args[0] || {});
      if (res.success && res.ticket) {
        recordAuditEvent(tenant, session, 'SOPORTE', 'CREAR_TICKET', `${res.ticket.id_ticket_soporte} (${res.ticket.categoria}/${res.ticket.severidad})`);
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'postSupportTicketMessage': {
      ensureOla5Sprint3State(db);
      const res = postSupportTicketMessageRecord(db, tenant, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'grantTenantSupportJitToken': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      ensureOla5Sprint3State(db);
      const res = grantTenantSupportJitTokenRecord(db, tenant, session, args[0] || {});
      if (res.success && res.grant) {
        recordAuditEvent(
          tenant,
          session,
          'SOPORTE',
          'OTORGAR_TOKEN_JIT_24H',
          `${res.grant.grant_id} (${res.grant.access_scope} · Pod ${res.grant.allowed_pod_code})`
        );
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'revokeTenantSupportJitToken': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2']);
      if (!isControlPlaneRole(session?.rol)) {
        assertTenantWritable(tenant);
      }
      ensureOla5Sprint3State(db);
      const res = revokeTenantSupportJitTokenRecord(db, tenant, session, args[0]);
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getControlPlaneSupportQueue': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2']);
      ensureOla5Sprint3State(db);
      const res = getControlPlaneSupportQueueRecord(db, session);
      if (res.escalated_any) saveDatabase(db);
      return res;
    }

    case 'updateSupportTicketStatus': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2']);
      ensureOla5Sprint3State(db);
      const res = updateSupportTicketStatusRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'executeSupportJitAction': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2']);
      ensureOla5Sprint3State(db);
      const res = executeSupportJitActionRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getSupportAgentAssist': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2']);
      ensureOla5Sprint3State(db);
      return getSupportAgentAssistRecord(db, session, String(args[0] || ''));
    }

    case 'saveSupportSlaPolicy': {
      assertRole(session, ['SAAS_OWNER']);
      ensureOla5Sprint3State(db);
      const res = saveSupportSlaPolicyRecord(db, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveSupportFormSchema': {
      assertRole(session, ['SAAS_OWNER']);
      ensureOla5Sprint3State(db);
      const res = saveSupportFormSchemaRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getUxFrictionDashboard': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_CORPORATE_DIRECTOR', 'SAAS_PRODUCT_ANALYST']);
      ensureOla5Sprint3State(db);
      return buildUxFrictionDashboardRecord(db, 3);
    }

    /* ── Ola 5 Sprint 4: Enterprise CMS Visual Studio & Dynamic Pricing Catalog ── */
    case 'getCmsStudioWorkspace': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_MARKETING_GROWTH']);
      return getCmsStudioWorkspaceRecord(db, session);
    }

    case 'saveCmsDraftVersion': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_MARKETING_GROWTH']);
      const res = saveCmsDraftVersionRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'publishCmsVersion': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_MARKETING_GROWTH']);
      const res = publishCmsVersionRecord(db, session, args[0]);
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'rollbackCmsVersion': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_MARKETING_GROWTH']);
      const res = rollbackCmsVersionRecord(db, session, args[0]);
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveCmsMediaAsset': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_MARKETING_GROWTH']);
      const res = saveCmsMediaAssetRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'deleteCmsMediaAsset': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_MARKETING_GROWTH']);
      const res = deleteCmsMediaAssetRecord(db, session, args[0]);
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveSaasPricingPlan': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_MARKETING_GROWTH']);
      const res = saveSaasPricingPlanRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveSaasPricingAddon': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_MARKETING_GROWTH']);
      const res = saveSaasPricingAddonRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    /* ── Sprint 4: Motor RTLS IoT en Vivo (BLE / RFID UHF / UWB) ── */
    case 'getRtlsLiveSnapshot': {
      const idPlanta = String(args[0] || '').trim() || (session?.id_planta && session.id_planta !== 'GLOBAL' ? session.id_planta : '');
      return buildRtlsLiveSnapshot(tenant, idPlanta);
    }

    case 'saveRtlsGateway': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'SAAS_OWNER']);
      assertTenantWritable(tenant);
      const gwPayload = args[0] || {};
      const isExistingGw = Boolean(
        gwPayload.id_gateway && (tenant.rtlsGateways || []).some((g) => g.id_gateway === gwPayload.id_gateway)
      );
      if (!isExistingGw) {
        assertPlanQuotaAllowed(db, tenant, 'rtls_gateways');
      }
      const res = saveRtlsGatewayRecord(tenant, gwPayload);
      if (res.success && res.gateway) {
        recordAuditEvent(tenant, session, 'RTLS', 'GUARDAR_GATEWAY', `${res.gateway.id_gateway} (${res.gateway.tecnologia})`);
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'deleteRtlsGateway': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SAAS_OWNER']);
      assertTenantWritable(tenant);
      const res = deleteRtlsGatewayRecord(tenant, args[0]);
      if (res.success) {
        recordAuditEvent(tenant, session, 'RTLS', 'ELIMINAR_GATEWAY', String(args[0] || ''));
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveRtlsAssetTag': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'SAAS_OWNER']);
      assertTenantWritable(tenant);
      const res = saveRtlsAssetTagRecord(tenant, args[0] || {});
      if (res.success && res.tag) {
        recordAuditEvent(tenant, session, 'RTLS', 'VINCULAR_TAG', `${res.tag.id_activo} <-> ${res.tag.tag_mac_epc} (${res.tag.tecnologia})`);
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'deleteRtlsAssetTag': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'SAAS_OWNER']);
      assertTenantWritable(tenant);
      const res = deleteRtlsAssetTagRecord(tenant, args[0]);
      if (res.success) {
        recordAuditEvent(tenant, session, 'RTLS', 'DESVINCULAR_TAG', String(args[0] || ''));
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'simulateRtlsTelemetry': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'SAAS_OWNER']);
      assertTenantWritable(tenant);
      const res = simulateRtlsTelemetryScenario(db, tenant, args[0] || {});
      if (res.success) {
        recordAuditEvent(tenant, session, 'RTLS', 'SIMULAR_TELEMETRIA', `${args[0]?.scenario || 'MOVE'} · ${args[0]?.id_activo || ''}`);
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'acknowledgeRtlsAlert': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'SAAS_OWNER']);
      assertTenantWritable(tenant);
      const res = acknowledgeRtlsTagAlert(tenant, args[0]);
      if (res.success) {
        recordAuditEvent(tenant, session, 'RTLS', 'ATENDER_ALERTA_GEOCERCA', String(args[0] || ''));
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'testRtlsGatewayVendorConnection': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'SAAS_OWNER']);
      assertTenantWritable(tenant);
      const res = testRtlsGatewayVendorConnection(db, tenant, args[0] || {});
      if (res.success) {
        recordAuditEvent(
          tenant,
          session,
          'RTLS',
          'PROBAR_CONEXION_FABRICANTE',
          `${args[0]?.id_gateway || ''} (${res.vendor_used})`
        );
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    /* ── Control Plane Executive UX (Sprint A — Onboarding, Catálogo, Proveedores, Pedidos, Dirección) ── */
    case 'getExecutiveOnboardingAccounts': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      return getExecutiveOnboardingAccountsRecord(db);
    }

    case 'createExecutiveTenantAccount': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      const res = createExecutiveTenantAccountRecord(db, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'updateExecutiveTenantAccount': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      const res = updateExecutiveTenantAccountRecord(db, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getExecutiveCatalogAndSuppliers': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_CORPORATE_DIRECTOR', 'SAAS_SALES_B2B', 'SAAS_MARKETING_GROWTH']);
      return getExecutiveCatalogAndSuppliersRecord(db, session);
    }

    case 'saveSaasSupplier': {
      assertRole(session, ['SAAS_OWNER']);
      const res = saveSaasSupplierRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveSaasCommercialCatalogItem': {
      assertRole(session, ['SAAS_OWNER']);
      const res = saveSaasCommercialCatalogItemRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getExecutiveCustomerOrders': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      return getExecutiveCustomerOrdersRecord(db, session);
    }

    case 'saveSaasCustomerOrder': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      const res = saveSaasCustomerOrderRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'updateSaasCustomerOrderStatus': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      const p = args[0] || {};
      const orderId = typeof p === 'string' ? p : p.order_id;
      const nextStatus = typeof p === 'string' ? args[1] : p.estado_pedido;
      const res = updateSaasCustomerOrderStatusRecord(db, session, orderId, nextStatus);
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'convertCommercialLeadToOrder': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      const res = convertCommercialLeadToOrderRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getExecutiveDirectionOverview': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_CORPORATE_DIRECTOR']);
      return getExecutiveDirectionOverviewRecord(db, session);
    }

    /* ── Entrega 2 (Bloque C): Radar IA Comercial -> Soporte -> FinOps & Cuotas ── */
    case 'getCommercialAiRadarWorkspace': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B', 'SAAS_MARKETING_GROWTH']);
      return getCommercialAiRadarWorkspace(db, session);
    }

    case 'createQuoteFromAiSignal': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      const res = createQuoteFromAiSignal(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'createAiQuotaActivationOrder': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SALES_B2B']);
      const res = createAiQuotaActivationOrder(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getSupportAiActivationQueue': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2', 'SAAS_SUPPORT', 'SAAS_OPS']);
      return getSupportAiActivationQueue(db, session);
    }

    case 'resolveAiQuotaActivationOrder': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2', 'SAAS_SUPPORT', 'SAAS_OPS']);
      const res = resolveAiQuotaActivationOrder(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getAiFinOpsMonitorWorkspace': {
      assertRole(session, ['SAAS_OWNER', 'SAAS_CORPORATE_DIRECTOR', 'SAAS_PRODUCT_ANALYST', 'SAAS_CS_ANALYST']);
      return getAiFinOpsMonitorWorkspace(db, session);
    }

    case 'saveAiPlanQuotaDefaults': {
      assertRole(session, ['SAAS_OWNER']);
      const res = saveAiPlanQuotaDefaults(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'setTenantCustomAiQuota': {
      assertRole(session, ['SAAS_OWNER']);
      const res = setTenantCustomAiQuota(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    /* ── No-Code Module Orchestrator & Dynamic Workflow Runner (Sprint B) ── */
    case 'getNoCodeRuntimeWorkspace': {
      return getNoCodeRuntimeWorkspaceRecord(db, tenant, session);
    }

    case 'savePlatformModuleRegistryEntry': {
      assertRole(session, ['SAAS_OWNER']);
      const res = savePlatformModuleRegistryEntryRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'setPlatformModuleTenantOverride': {
      assertRole(session, ['SAAS_OWNER']);
      const res = setPlatformModuleTenantOverrideRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'saveDynamicWorkflowModule': {
      assertRole(session, ['SAAS_OWNER']);
      const res = saveDynamicWorkflowModuleRecord(db, session, args[0] || {});
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'deleteDynamicWorkflowModule': {
      assertRole(session, ['SAAS_OWNER']);
      const res = deleteDynamicWorkflowModuleRecord(db, session, String(args[0] || ''));
      if (res.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'listDynamicWorkflowRecords': {
      return listDynamicWorkflowRecordsForTenant(db, tenant, session, String(args[0] || ''));
    }

    case 'createDynamicWorkflowRecord': {
      assertTenantWritable(tenant);
      const res = createDynamicWorkflowRecordForTenant(db, tenant, session, args[0] || {});
      if (res.success) {
        if (Array.isArray(res.pending_webhooks) && res.pending_webhooks.length > 0 && tenant) {
          for (const whEv of res.pending_webhooks) {
            await dispatchTenantWebhookEvent(tenant, whEv.event_type, whEv.payload);
          }
        }
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'transitionDynamicWorkflowRecord': {
      assertTenantWritable(tenant);
      const res = transitionDynamicWorkflowRecordForTenant(db, tenant, session, args[0] || {});
      if (res.success) {
        if (Array.isArray(res.pending_webhooks) && res.pending_webhooks.length > 0 && tenant) {
          for (const whEv of res.pending_webhooks) {
            await dispatchTenantWebhookEvent(tenant, whEv.event_type, whEv.payload);
          }
        }
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    /* ── Ola C4: Campos Personalizados, Equipos Multidisciplinarios, Instrumentos Calibrados y Expediente Consolidado ── */
    case 'getCustomFieldDefinitions': {
      return { success: true, definitions: tenant.customFieldDefinitions || [] };
    }

    case 'saveCustomFieldDefinition': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      const res = saveCustomFieldDefinitionRecord(tenant, args[0] || {});
      if (res.success) {
        recordAuditEvent(tenant, session, 'ADMIN', 'GUARDAR_CAMPO_PERSONALIZADO', `${res.field.field_key} (${res.field.entity_scope})`);
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'deleteCustomFieldDefinition': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const res = deleteCustomFieldDefinitionRecord(tenant, args[0]);
      recordAuditEvent(tenant, session, 'ADMIN', 'ELIMINAR_CAMPO_PERSONALIZADO', String(args[0] || ''));
      db.syncVersion = Date.now();
      saveDatabase(db);
      return res;
    }

    case 'getMultidisciplinaryTeams': {
      return { success: true, teams: tenant.multidisciplinaryTeams || [] };
    }

    case 'saveMultidisciplinaryTeam': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      const res = saveMultidisciplinaryTeamRecord(tenant, args[0] || {});
      if (res.success) {
        recordAuditEvent(tenant, session, 'ADMIN', 'GUARDAR_EQUIPO_MULTIDISCIPLINARIO', `${res.team.disciplina}: ${res.team.nombre}`);
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'deleteMultidisciplinaryTeam': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const res = deleteMultidisciplinaryTeamRecord(tenant, args[0]);
      recordAuditEvent(tenant, session, 'ADMIN', 'ELIMINAR_EQUIPO_MULTIDISCIPLINARIO', String(args[0] || ''));
      db.syncVersion = Date.now();
      saveDatabase(db);
      return res;
    }

    case 'routeCapaTicket': {
      assertRole(session, ['SUPERVISOR', 'TECNICO_CAPA', 'CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const res = routeCapaTicketRecord(tenant, session, args[0] || {});
      if (res.success) {
        recordAuditEvent(
          tenant,
          session,
          'CAPA',
          'ENRUTAR_MULTIDISCIPLINARIO',
          `${res.ticket.id_ticket} -> ${res.ticket.disciplina_responsable} (${res.ticket.asignado_a_nombre || 'Sin asignar'})`
        );
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'getCalibratedInstruments': {
      const requestedPlant = args[0]?.id_planta || (session?.id_planta && session.id_planta !== 'GLOBAL' ? session.id_planta : null);
      return listCalibratedInstrumentsForTenant(tenant, requestedPlant);
    }

    case 'saveCalibratedInstrument': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
      assertTenantWritable(tenant);
      const res = saveCalibratedInstrumentRecord(tenant, args[0] || {});
      if (res.success) {
        recordAuditEvent(
          tenant,
          session,
          'METROLOGIA',
          'GUARDAR_INSTRUMENTO_CALIBRADO',
          `${res.instrument.id_instrumento} (${res.instrument.certificado_nist} · vence ${res.instrument.fecha_vencimiento})`
        );
        db.syncVersion = Date.now();
        saveDatabase(db);
      }
      return res;
    }

    case 'deleteCalibratedInstrument': {
      assertRole(session, ['CLIENT_ADMIN', 'ADMIN']);
      assertTenantWritable(tenant);
      const res = deleteCalibratedInstrumentRecord(tenant, args[0]);
      recordAuditEvent(tenant, session, 'METROLOGIA', 'ELIMINAR_INSTRUMENTO_CALIBRADO', String(args[0] || ''));
      db.syncVersion = Date.now();
      saveDatabase(db);
      return res;
    }

    case 'generateConsolidatedAuditPack': {
      const res = buildConsolidatedAuditPackRecord(tenant, session, args[0] || {});
      if (res.success && res.pack) {
        recordAuditEvent(
          tenant,
          session,
          'AUDITORIA',
          'EXPEDIENTE_AUDITORIA_CONSOLIDADO',
          `${res.pack.summary.scope_label} · SHA256:${res.pack.manifest_sha256.slice(0, 16)}`
        );
        saveDatabase(db);
      }
      return res;
    }

    /* ── Universal Revision Ledger (Ola C4.5) ── */
    case 'getEntityRevisions': {
      const [entityType, entityId, opts] = args;
      const res = getEntityRevisionHistory(db, tenant, entityType, String(entityId || ''), opts || {});
      saveDatabase(db);
      return res;
    }

    case 'compareEntityRevisions': {
      const [entityType, entityId, fromRev, toRev] = args;
      return compareEntityRevisionsByCode(db, tenant, entityType, String(entityId || ''), String(fromRev || ''), String(toRev || ''));
    }

    case 'recordEntityRevision': {
      const payload = args[0] || {};
      const rec = appendEntityRevision(db, {
        tenant_id: tenant?.tenant_id || Object.keys(db.tenants || {})[0] || 'TNT-ELECTRO-01',
        entity_type: payload.entity_type,
        entity_id: payload.entity_id,
        entity_label: payload.entity_label,
        actor_email: session?.email || 'system@esdcontrol.io',
        actor_role: session?.rol || 'ADMIN',
        change_reason: payload.change_reason || 'Registro manual de revisión controlada',
        change_kind: payload.change_kind || 'UPDATE',
        snapshot_json: payload.snapshot_json || {},
        forceRecord: true,
      });
      saveDatabase(db);
      return rec ? { success: true, revision: rec } : { success: false, error: 'Parámetros insuficientes para revisión.' };
    }

    case 'listRecentRevisions': {
      const filters = args[0] || {};
      ensureRevisionLedgerStore(db, tenant);
      const filtered = (db.revision_ledger || [])
        .filter((r) => !filters.entity_type || r.entity_type === filters.entity_type)
        .sort((a, b) => String(b.changed_at || '').localeCompare(String(a.changed_at || '')))
        .slice(0, Math.min(100, Number(filters.limit || 40)));
      return { success: true, revisions: filtered };
    }

    default: {
      const iamDispatched = dispatchIamOrgRpcOperation(db, tenant, session, operation, args, issueJwtForPersona);
      if (iamDispatched) {
        if (iamDispatched.mutated) {
          db.syncVersion = Date.now();
          saveDatabase(db);
        }
        return iamDispatched.result;
      }
      const domainDispatched = dispatchDomainAreaConfigRpc(db, session, operation, args);
      if (domainDispatched) {
        if (domainDispatched.mutated) {
          db.syncVersion = Date.now();
          saveDatabase(db);
        }
        return domainDispatched.result;
      }
      const accessChatDispatched = dispatchAccessChatRpcOperation(db, tenant, session, operation, args);
      if (accessChatDispatched) {
        if (accessChatDispatched.persist) {
          saveDatabase(db);
        }
        return accessChatDispatched.result;
      }
      return { success: false, error: `Operación RPC Cloud no implementada: '${operation}'.` };
    }
  }
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Tenant-ID, X-Gateway-Key, X-Gateway-ID',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Tenant-ID, X-Gateway-Key, X-Gateway-ID',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const db = loadDatabase();

  try {
    if (req.method === 'GET' && url.pathname === '/v1/health') {
      sendJson(res, 200, {
        success: true,
        service: 'esd-cloud-aurora-local-gateway',
        tenantsCount: Object.keys(db.tenants).length,
        activePersona: db.activePersonaEmail,
        syncVersion: db.syncVersion
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/v1/dev/personas') {
      sendJson(res, 200, {
        success: true,
        activePersonaEmail: db.activePersonaEmail,
        personas: db.personas,
        tenants: Object.values(db.tenants).map((t) => ({
          tenant_id: t.tenant_id,
          razon_social: t.razon_social,
          estado_suscripcion: t.entitlements?.estado_suscripcion,
          plan_codigo: t.entitlements?.plan_codigo
        }))
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/dev/switch-persona') {
      const body = await readJsonBody(req);
      const found = db.personas.find((p) => p.email.toLowerCase() === String(body.email || '').toLowerCase());
      if (!found) {
        sendJson(res, 404, { success: false, error: 'Persona demo no encontrada.' });
        return;
      }
      db.activePersonaEmail = found.email;
      const tenant = db.tenants[body.tenant_id || found.tenant_id] || Object.values(db.tenants)[0];
      if (body.tenant_id && tenant) {
        found.tenant_id = tenant.tenant_id;
        found.org_id = tenant.org_id;
      }
      db.syncVersion = Date.now();
      saveDatabase(db);
      sendJson(res, 200, { success: true, session: issueJwtForPersona(found, tenant) });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/dev/reset') {
      const fresh = createInitialDatabase();
      saveDatabase(fresh);
      sendJson(res, 200, { success: true, message: 'Base de datos Cloud local reiniciada con datos semilla.' });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/qr-gate/evaluate') {
      const body = await readJsonBody(req);
      const preferredTenant = String(req.headers['x-tenant-id'] || body.tenant_id || '').trim() || undefined;
      const located = locateAssetAcrossTenants(db, body.id_activo || body.asset_id, preferredTenant);
      if (!located) {
        sendJson(res, 404, { success: false, error: `Activo '${body.id_activo || body.asset_id || ''}' no encontrado.` });
        return;
      }
      const result = evaluateQrSmartOnboardingGate(located.tenant, located.asset, body.employee_number, { notifySupervisor: body.notify_supervisor });
      if (result.supervisor_notified) saveDatabase(db);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/qr-gate/first-access-pin') {
      const body = await readJsonBody(req);
      const tenant = db.tenants[body.tenant_id] || Object.values(db.tenants)[0];
      const resPin = setupFirstAccessPinFromQrGate(tenant, body);
      if (resPin.success) saveDatabase(db);
      sendJson(res, resPin.success ? 200 : 400, resPin);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/qr-gate/register') {
      const body = await readJsonBody(req);
      const tenant = db.tenants[body.tenant_id] || Object.values(db.tenants)[0];
      const resReg = submitQrOnboardingRegistration(tenant, body);
      if (resReg.success) saveDatabase(db);
      sendJson(res, resReg.success ? 200 : 403, resReg);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/kiosk-pin') {
      const body = await readJsonBody(req);
      const tenant = db.tenants[body.tenant_id] || Object.values(db.tenants)[0];
      const resAuth = authenticateKioskByEmployeePin(tenant, body);
      saveDatabase(db);
      sendJson(res, resAuth.success ? 200 : resAuth.code === 'PIN_LOCKED_OUT' ? 423 : 401, resAuth);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/employee-activate') {
      const body = await readJsonBody(req);
      const tenant = db.tenants[body.tenant_id] || Object.values(db.tenants)[0];
      const resAct = activateEmployeeWebCredentials(tenant, body);
      if (resAct.success) saveDatabase(db);
      sendJson(res, resAct.success ? 200 : 400, resAct);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/employee-login') {
      const body = await readJsonBody(req);
      const tenant = db.tenants[body.tenant_id] || Object.values(db.tenants)[0];
      const resLogin = authenticateWebByEmployeeNumber(tenant, body, issueJwtForPersona);
      sendJson(res, resLogin.success ? 200 : 401, resLogin);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/dual-login') {
      const body = await readJsonBody(req);
      const tenant = db.tenants[body.tenant_id] || Object.values(db.tenants)[0];
      ensureAccessChatState(tenant);
      const resDual = performDualAccessLogin(tenant, body, issueJwtForPersona);
      saveDatabase(db);
      sendJson(res, resDual.success ? 200 : 401, resDual);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/temp-pin-setup') {
      const body = await readJsonBody(req);
      const tenant = db.tenants[body.tenant_id] || Object.values(db.tenants)[0];
      const resPin = completeTempPinSetup(tenant, body, issueJwtForPersona);
      if (resPin.success) saveDatabase(db);
      sendJson(res, resPin.success ? 200 : 400, resPin);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/auth/request-access') {
      const body = await readJsonBody(req);
      const tenant = db.tenants[body.tenant_id] || Object.values(db.tenants)[0];
      const resReq = submitGuidedAccessRequest(tenant, body);
      if (resReq.success) saveDatabase(db);
      sendJson(res, resReq.success ? 200 : 400, resReq);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/chat/admin-direct') {
      const body = await readJsonBody(req);
      const tenant = db.tenants[body.tenant_id] || Object.values(db.tenants)[0];
      const resThread = openOrCreateChatThread(
        tenant,
        {
          channel_type: 'ADMIN_DIRECT',
          plant_id: body.plant_id || null,
          plant_name: body.plant_name || null,
          area_id: body.area_id || null,
          area_name: body.area_name || null,
          request_id: body.request_id || null,
          subject_employee_number: body.employee_number || null,
          subject_user_name: body.nombre || 'Colaborador',
          subject_user_email: body.email || null,
          initial_message: body.message || ''
        },
        {
          nombre: body.nombre || 'Colaborador',
          employee_number: body.employee_number || null,
          email: body.email || null,
          role_label: 'Solicitud de acceso'
        }
      );
      if (resThread.success) saveDatabase(db);
      sendJson(res, resThread.success ? 200 : 400, resThread);
      return;
    }

    if (req.method === 'GET' && url.pathname === '/v1/triaje/context') {
      const assetParam = url.searchParams.get('asset') || '';
      const hmacParam = url.searchParams.get('t') || '';
      const authHeader = String(req.headers.authorization || '');
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const verified = bearer ? verifyJwtToken(bearer) : { valid: false, claims: null };
      const preferredTenant =
        (verified.valid && verified.claims?.['custom:tenant_id']) ||
        String(req.headers['x-tenant-id'] || '').trim() ||
        undefined;
      const result = resolvePublicTriajeContext(db, assetParam, hmacParam, verified.valid, preferredTenant);
      sendJson(res, result.success ? 200 : 404, result);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/triaje/report') {
      const body = await readJsonBody(req);
      const authHeader = String(req.headers.authorization || '');
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const verified = bearer ? verifyJwtToken(bearer) : { valid: false, claims: null };
      const preferredTenant =
        (verified.valid && verified.claims?.['custom:tenant_id']) ||
        String(req.headers['x-tenant-id'] || '').trim() ||
        undefined;
      const located = locateAssetAcrossTenants(db, body.id_activo, preferredTenant);
      if (!located) {
        sendJson(res, 404, { success: false, code: 'ASSET_NOT_FOUND', error: `Activo '${body.id_activo}' no encontrado.` });
        return;
      }
      const clientIp = String(req.socket?.remoteAddress || 'local-client');
      const result = submitTriajeFindingRecord(db, located.tenant, body, {
        hasValidSsoSession: verified.valid,
        clientIp,
        actorEmail: verified.valid ? verified.claims?.email : null
      });
      if (result.success) {
        dispatchTenantWebhookEvent(located.tenant, 'asset.found_external', {
          id_hallazgo: result.finding.id_hallazgo,
          id_activo: result.finding.id_activo,
          motivo: result.finding.motivo,
          ubicacion_encontrada: result.finding.ubicacion_encontrada
        }).catch(() => {});
        db.syncVersion = Date.now();
        saveDatabase(db);
        sendJson(res, 200, result);
      } else {
        const status =
          result.code === 'RATE_LIMIT_EXCEEDED'
            ? 429
            : result.code === 'SSO_REQUIRED_BY_TENANT_POLICY' || result.code === 'INVALID_OR_MISSING_QR_HMAC'
              ? 403
              : 400;
        sendJson(res, status, result);
      }
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/telemetry/rtls') {
      const body = await readJsonBody(req);
      const rawGatewayKey = String(req.headers['x-gateway-key'] || '').trim();
      const preferredTenant = String(req.headers['x-tenant-id'] || '').trim() || undefined;
      const resolvedGatewayId =
        body?.gateway_id ||
        url.searchParams.get('gateway_id') ||
        String(req.headers['x-gateway-id'] || '').trim();
      const auth = authenticateRtlsGateway(db, resolvedGatewayId, rawGatewayKey, preferredTenant);
      if (!auth.ok) {
        const status = auth.code === 'GATEWAY_NOT_FOUND' ? 404 : 401;
        sendJson(res, status, { success: false, code: auth.code, error: auth.error });
        return;
      }
      const rtlsGuard = assertPlatformModuleEnabledForContext(db, { rol: 'AUDITOR' }, auth.tenant, 'rtls');
      if (!rtlsGuard.allowed) {
        sendJson(res, 403, { success: false, code: 'MODULE_DISABLED_BY_ORCHESTRATOR', error: rtlsGuard.error });
        return;
      }
      const result = ingestRtlsTelemetryBatch(db, auth.tenant, auth.gateway, body);
      if (result.success) {
        db.syncVersion = Date.now();
        saveDatabase(db);
        sendJson(res, 200, result);
      } else {
        sendJson(res, 400, result);
      }
      return;
    }

    if (req.method === 'GET' && url.pathname.startsWith('/v1/vault/')) {
      const vaultAccess = resolveAuthorizedVaultAccess(
        db,
        req,
        url,
        verifyJwtToken,
        resolveLocalVaultFile,
        verifyVaultTenantSignature
      );
      if (vaultAccess.statusCode !== 200 || !vaultAccess.found) {
        sendJson(res, vaultAccess.statusCode, { success: false, error: vaultAccess.error });
        return;
      }
      const found = vaultAccess.found;
      res.writeHead(200, {
        'Content-Type': found.meta.mime_type || 'application/octet-stream',
        'Content-Length': found.buffer.length,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-SHA256': found.meta.sha256,
        'Access-Control-Allow-Origin': '*'
      });
      res.end(found.buffer);
      return;
    }

    if (req.method === 'GET' && url.pathname === '/v1/public/cms/published') {
      const previewId = url.searchParams.get('preview') || '';
      sendJson(res, 200, getPublicPublishedCmsRecord(db, previewId));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/v1/public/pricing-catalog') {
      sendJson(res, 200, getPublicPricingCatalogRecord(db));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/v1/bi/export') {
      ensureOla5Sprint2State(db);
      const authHeader = String(req.headers.authorization || '');
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const dataset = url.searchParams.get('dataset') || 'AUDITS';
      const standardPack = url.searchParams.get('standard_pack') || 'ALL';
      const auth = authenticateBiReadOnlyToken(db, bearer, dataset);
      if (!auth.ok) {
        const status = auth.code === 'BI_DATASET_FORBIDDEN' ? 403 : 401;
        sendJson(res, status, { success: false, code: auth.code, error: auth.error });
        return;
      }
      const biGuard = assertPlatformModuleEnabledForContext(db, { rol: 'CLIENT_ADMIN' }, auth.tenant, 'datahub');
      if (!biGuard.allowed) {
        sendJson(res, 403, { success: false, code: 'MODULE_DISABLED_BY_ORCHESTRATOR', error: biGuard.error });
        return;
      }
      sendJson(res, 200, exportBiDatasetWithToken(db, auth.tenant, auth.dataset, standardPack));
      return;
    }

    if (req.method === 'POST' && url.pathname.startsWith('/v1/rpc/')) {
      const operation = url.pathname.slice('/v1/rpc/'.length).trim();
      const body = await readJsonBody(req);
      const args = Array.isArray(body.arguments) ? body.arguments : [];
      const ctx = resolveRequestContext(db, req, body, operation);
      const result = await handleRpcOperation(db, operation, args, ctx);
      if (recordAutoRevisionForOperation(db, ctx.tenant, ctx.session, operation, args, result)) {
        saveDatabase(db);
      }
      sendJson(res, 200, result);
      return;
    }

    sendJson(res, 404, { success: false, error: `Ruta no encontrada: ${url.pathname}` });
  } catch (err) {
    const statusCode = err instanceof HttpAuthError && err.statusCode ? err.statusCode : 200;
    sendJson(res, statusCode, {
      success: false,
      ...(err?.code ? { code: err.code } : {}),
      error: err.message || 'Error interno en Cloud Simulator API.'
    });
  }
});

server.listen(PORT, () => {
  console.log(`\n☁️  ESD Cloud Production Simulator (API Gateway + Aurora Postgres Local)`);
  console.log(`    Endpoint RPC : http://localhost:${PORT}/v1/rpc/:operation`);
  console.log(`    Estado Salud : http://localhost:${PORT}/v1/health`);
  console.log(`    Persistencia : ${DB_FILE}\n`);
});
