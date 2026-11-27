// ==========================================
// ⚙️ CONFIGURACIÓN GLOBAL, SEGURIDAD Y NÚCLEO ARQUITECTÓNICO
// ==========================================

const SYS_CONFIG = {
  DEFAULT_SS_ID: '1P4U8qXDqHj8AXFus4Pwge4VrlQ8h9NTc49AIyQRsoSs',
  DEFAULT_EVIDENCE_FOLDER: 'EVIDENCIAS_REPARACION_ESD',
  ROLES: {
    SAAS_OWNER: {
      nombre: 'SAAS_OWNER',
      plane: 'CONTROL',
      modulos: ['control_plane', 'dashboard', 'kiosco', 'estructura', 'calidad', 'capa', 'datahub', 'admin', 'billing', 'copiloto_ia'],
      permisos: ['*', 'control_plane:*']
    },
    CLIENT_ADMIN: {
      nombre: 'CLIENT_ADMIN',
      plane: 'TENANT',
      modulos: ['dashboard', 'kiosco', 'estructura', 'calidad', 'capa', 'datahub', 'admin', 'billing', 'copiloto_ia'],
      permisos: ['tenant:*']
    },
    ADMIN: {
      nombre: 'ADMIN',
      plane: 'TENANT',
      modulos: ['dashboard', 'kiosco', 'estructura', 'calidad', 'capa', 'datahub', 'admin', 'billing', 'copiloto_ia'],
      permisos: ['tenant:*']
    },
    SUPERVISOR: {
      nombre: 'SUPERVISOR',
      plane: 'TENANT',
      modulos: ['dashboard', 'kiosco', 'estructura', 'calidad', 'capa', 'datahub', 'copiloto_ia'],
      permisos: ['assets:view', 'assets:write', 'quality:view', 'quality:write', 'capa:view', 'capa:resolve', 'reports:generate', 'map:edit']
    },
    TECNICO_CAPA: {
      nombre: 'TECNICO_CAPA',
      plane: 'TENANT',
      modulos: ['dashboard', 'kiosco', 'capa', 'copiloto_ia'],
      permisos: ['assets:view', 'capa:view', 'capa:resolve', 'reports:generate']
    },
    AUDITOR: {
      nombre: 'AUDITOR',
      plane: 'TENANT',
      modulos: ['dashboard', 'kiosco', 'copiloto_ia'],
      permisos: ['assets:view', 'kiosk:execute']
    }
  }
};

function doGet(e) {
  const tpl = HtmlService.createTemplateFromFile('Index');
  const rawRoute = (e && e.parameter && (e.parameter.surface || e.parameter.page || e.parameter.route))
    ? String(e.parameter.surface || e.parameter.page || e.parameter.route).trim().toLowerCase().replace(/^\/+/, '')
    : '';
  tpl.initialSurfaceRoute = ['pricing', 'signup', 'checkout'].includes(rawRoute) ? rawRoute : '';
  return tpl
    .evaluate()
    .setTitle('ESD Control SaaS')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

var ACTIVE_RPC_JWT_CLAIMS_ = null;

/**
 * 🌐 PUENTE API GATEWAY JSON-RPC (PROVISIONAL BRIDGE PARA REACT SPA EXTERNO)
 * Permite que el repositorio en React (Vite / Next.js) invoque operaciones
 * vía HTTPS POST antes del corte definitivo a AWS API Gateway + Aurora PostgreSQL.
 */
function doPost(e) {
  ACTIVE_RPC_JWT_CLAIMS_ = null;
  try {
    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(rawBody);
    const operation = String(payload.operation || '').trim();
    const args = Array.isArray(payload.arguments) ? payload.arguments : [];
    const jwtToken = String(payload.jwtToken || '').trim();

    const publicRpcOperations = new Set([
      'getUserSession',
      'refreshCorporateSsoToken',
      'verifyCorporateJwtToken',
      'getCommercialPlansCatalog',
      'provisionCommercialTrialSignup'
    ]);

    if (!publicRpcOperations.has(operation)) {
      if (!jwtToken) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          error: 'JWT Corporativo requerido para esta operación RPC.',
          code: 'UNAUTHORIZED_JWT'
        })).setMimeType(ContentService.MimeType.JSON);
      }
      const verification = verifyCorporateJwtToken(jwtToken);
      if (!verification.valid) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          error: 'JWT Corporativo inválido o expirado: ' + verification.reason,
          code: 'UNAUTHORIZED_JWT'
        })).setMimeType(ContentService.MimeType.JSON);
      }
      ACTIVE_RPC_JWT_CLAIMS_ = verification.claims;
    } else if (jwtToken) {
      const verification = verifyCorporateJwtToken(jwtToken);
      if (!verification.valid) {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          error: 'JWT Corporativo inválido o expirado: ' + verification.reason,
          code: 'UNAUTHORIZED_JWT'
        })).setMimeType(ContentService.MimeType.JSON);
      }
      ACTIVE_RPC_JWT_CLAIMS_ = verification.claims;
    }

    const allowedRpcOperations = {
      getUserSession: getUserSession,
      getInitialWorkspacePayload: typeof getInitialWorkspacePayload === 'function' ? getInitialWorkspacePayload : null,
      refreshCorporateSsoToken: refreshCorporateSsoToken,
      verifyCorporateJwtToken: verifyCorporateJwtToken,
      getDashboardData: typeof getDashboardData === 'function' ? getDashboardData : null,
      getSyncDelta: getSyncDelta,
      getEstructuraData: typeof getEstructuraData === 'function' ? getEstructuraData : null,
      saveEstructuraItem: typeof saveEstructuraItem === 'function' ? saveEstructuraItem : null,
      deleteEstructuraItem: typeof deleteEstructuraItem === 'function' ? deleteEstructuraItem : null,
      saveStationCoordinates: typeof saveStationCoordinates === 'function' ? saveStationCoordinates : null,
      saveFloorplanConfig: typeof saveFloorplanConfig === 'function' ? saveFloorplanConfig : null,
      getCalidadData: typeof getCalidadData === 'function' ? getCalidadData : null,
      savePregunta: typeof savePregunta === 'function' ? savePregunta : null,
      deletePregunta: typeof deletePregunta === 'function' ? deletePregunta : null,
      saveFormulario: typeof saveFormulario === 'function' ? saveFormulario : null,
      getTicketsData: typeof getCAPAData === 'function' ? getCAPAData : null,
      getCAPAData: typeof getCAPAData === 'function' ? getCAPAData : null,
      resolveTicket: typeof resolveTicket === 'function' ? resolveTicket : null,
      getAdminData: typeof getAdminData === 'function' ? getAdminData : null,
      saveUser: typeof saveUser === 'function' ? saveUser : null,
      getBrandingTheme: typeof getBrandingTheme === 'function' ? getBrandingTheme : null,
      saveBrandingTheme: typeof saveBrandingTheme === 'function' ? saveBrandingTheme : null,
      getEtlPreviewData: typeof exportFlatReport === 'function' ? exportFlatReport : null,
      exportFlatReport: typeof exportFlatReport === 'function' ? exportFlatReport : null,
      generateStationCertificate: typeof generateStationCertificate === 'function' ? generateStationCertificate : null,
      getAssetForKiosk: typeof getAssetForKiosk === 'function' ? getAssetForKiosk : null,
      saveKioskAudit: typeof saveKioskAudit === 'function' ? saveKioskAudit : null,
      processCopilotMessage: typeof processCopilotMessage === 'function' ? processCopilotMessage : null,
      getCopilotAnalytics: typeof getCopilotAnalytics === 'function' ? getCopilotAnalytics : null,
      getAPIConfig: typeof getAPIConfig === 'function' ? getAPIConfig : null,
      saveAPIConfig: typeof saveAPIConfig === 'function' ? saveAPIConfig : null,
      queryCopilotRagV2: typeof queryCopilotRagV2 === 'function' ? queryCopilotRagV2 : null,
      suggestCapaRootCause: typeof suggestCapaRootCause === 'function' ? suggestCapaRootCause : null,
      upsertTenantSopChunk: typeof upsertTenantSopChunk === 'function' ? upsertTenantSopChunk : null,
      getPredictiveDriftAlerts: typeof getPredictiveDriftAlerts === 'function' ? getPredictiveDriftAlerts : null,
      getPrescriptiveRecommendations: typeof getPrescriptiveRecommendations === 'function' ? getPrescriptiveRecommendations : null,
      updateRecommendationStatus: typeof updateRecommendationStatus === 'function' ? updateRecommendationStatus : null,
      getGlobalPainHeatmap: typeof getGlobalPainHeatmap === 'function' ? getGlobalPainHeatmap : null,
      getSolutionsCatalog: typeof getSolutionsCatalog === 'function' ? getSolutionsCatalog : null,
      upsertSolutionCatalogItem: typeof upsertSolutionCatalogItem === 'function' ? upsertSolutionCatalogItem : null,
      queryAgenticCopilot: typeof queryAgenticCopilot === 'function' ? queryAgenticCopilot : null,
      submitB2BQuoteRequest: typeof submitB2BQuoteRequest === 'function' ? submitB2BQuoteRequest : null,
      getTenantQuoteRequests: typeof getTenantQuoteRequests === 'function' ? getTenantQuoteRequests : null,
      getCustomerSuccessRadar: typeof getCustomerSuccessRadar === 'function' ? getCustomerSuccessRadar : null,
      getCommercialLeads: typeof getCommercialLeads === 'function' ? getCommercialLeads : null,
      updateCommercialLeadStatus: typeof updateCommercialLeadStatus === 'function' ? updateCommercialLeadStatus : null,
      getSsoGroupMappings: typeof getSsoGroupMappings === 'function' ? getSsoGroupMappings : null,
      saveSsoGroupMapping: typeof saveSsoGroupMapping === 'function' ? saveSsoGroupMapping : null,
      getTenantEntitlements: typeof getTenantEntitlements === 'function' ? getTenantEntitlements : null,
      updateTenantEntitlements: typeof updateTenantEntitlements === 'function' ? updateTenantEntitlements : null,
      getCommercialPlansCatalog: typeof getCommercialPlansCatalog === 'function' ? getCommercialPlansCatalog : null,
      provisionCommercialTrialSignup: typeof provisionCommercialTrialSignup === 'function' ? provisionCommercialTrialSignup : null,
      completeCommercialCheckout: typeof completeCommercialCheckout === 'function' ? completeCommercialCheckout : null,
      getTenantBillingOverview: typeof getTenantBillingOverview === 'function' ? getTenantBillingOverview : null,
      updateTenantSubscriptionState: typeof updateTenantSubscriptionState === 'function' ? updateTenantSubscriptionState : null,
      getTenantStorageConfig: typeof getTenantStorageConfig === 'function' ? getTenantStorageConfig : null,
      saveTenantStorageConfig: typeof saveTenantStorageConfig === 'function' ? saveTenantStorageConfig : null,
      uploadEvidenceBlob: typeof uploadEvidenceBlob === 'function' ? uploadEvidenceBlob : null,
      uploadSopDocument: typeof uploadSopDocument === 'function' ? uploadSopDocument : null,
      getSignedPreviewUrl: typeof getSignedPreviewUrl === 'function' ? getSignedPreviewUrl : null,
      provisionFreshEnvironment: typeof provisionFreshEnvironment === 'function' ? provisionFreshEnvironment : null
    };

    const targetFn = allowedRpcOperations[operation];
    if (typeof targetFn !== 'function') {
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        error: `Operación RPC '${operation}' no registrada en el contrato del Repositorio.`
      })).setMimeType(ContentService.MimeType.JSON);
    }

    const result = targetFn.apply(null, args);
    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: err.message || 'Error interno en el puente RPC.'
    })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    ACTIVE_RPC_JWT_CLAIMS_ = null;
  }
}

// 🟢 FUNCIÓN PARA FUSIONAR ARCHIVOS (HTML INCLUDES)
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * 🗄️ CONECTOR CENTRALIZADO DE BASE DE DATOS (Multi-Tenant Ready)
 * Resuelve primero el documento contenedor activo; si es Standalone Web App,
 * utiliza ScriptProperties ('SS_ID') o el ID por defecto configurado.
 */
function getDb() {
  const propId = PropertiesService.getScriptProperties().getProperty('SS_ID');
  if (propId) {
    return SpreadsheetApp.openById(propId);
  }

  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (e) {}

  if (!SYS_CONFIG.DEFAULT_SS_ID) {
    throw new Error('No se encontró una Base de Datos vinculada (SS_ID no configurado). Ejecuta provisionFreshEnvironment().');
  }
  return SpreadsheetApp.openById(SYS_CONFIG.DEFAULT_SS_ID);
}

/**
 * 🔒 GESTOR DE CONCURRENCIA SEGURO (LockService)
 * Evita condiciones de carrera verificando estrictamente el retorno de tryLock.
 */
function acquireLock_(timeoutMs = 10000) {
  const lock = LockService.getScriptLock();
  const success = lock.tryLock(timeoutMs);
  if (!success) {
    throw new Error('El servidor está procesando otra operación simultánea. Por favor intenta nuevamente en unos segundos.');
  }
  return lock;
}

/**
 * 🛡️ SANITIZACIÓN CONTRA INYECCIÓN DE FÓRMULAS (CSV / Sheet Injection)
 * Neutraliza cadenas que inicien con =, +, @, Tab, CR o guión no numérico.
 */
function sanitizeCell_(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean' || val instanceof Date) return val;
  const str = String(val);
  // Permitir números negativos legítimos (ej. -5, -1.25), pero bloquear fórmulas como =-A1, =IMPORTXML(), +1+1, @SUM
  if (/^[=+@\t\r]/.test(str) || (/^-/.test(str) && isNaN(Number(str)))) {
    return "'" + str;
  }
  return str;
}

function sanitizeRow_(rowArray) {
  if (!Array.isArray(rowArray)) return [];
  return rowArray.map(sanitizeCell_);
}

/**
 * 🔑 NORMALIZADOR DE ROLES (Compatibilidad con roles personalizados previos)
 */
function resolveRoleDefinition_(rawRole) {
  const r = String(rawRole || '').trim().toUpperCase();
  if (!r) return SYS_CONFIG.ROLES.AUDITOR;
  if (SYS_CONFIG.ROLES[r]) return SYS_CONFIG.ROLES[r];
  if (r.includes('SAAS_OWNER') || r.includes('SUPER') || r.includes('ROOT')) {
    return SYS_CONFIG.ROLES.SAAS_OWNER;
  }
  if (r.includes('CLIENT_ADMIN') || r.includes('ADMIN') || r.includes('MASTER') || r.includes('DIRECT') || r.includes('GEREN')) {
    return SYS_CONFIG.ROLES.CLIENT_ADMIN;
  }
  if (r.includes('SUPERV') || r.includes('CALIDAD') || r.includes('ING') || r.includes('JEFE') || r.includes('LIDER')) {
    return SYS_CONFIG.ROLES.SUPERVISOR;
  }
  if (r.includes('TEC') || r.includes('CAPA') || r.includes('MANT') || r.includes('REPAR')) {
    return SYS_CONFIG.ROLES.TECNICO_CAPA;
  }
  if (r.includes('AUDIT') || r.includes('OPER') || r.includes('KIOS')) {
    return SYS_CONFIG.ROLES.AUDITOR;
  }
  return SYS_CONFIG.ROLES.AUDITOR;
}

/**
 * 🔐 HOME REALM DISCOVERY (HRD) & GENERADOR DE JWT CORPORATIVO (SAML 2.0 / OIDC)
 * Resuelve el proveedor de identidad (Microsoft Entra ID / Google Workspace) por dominio
 * e inyecta los Custom Claims (custom:tenant_id, custom:rol_asignado, custom:id_planta)
 * firmados criptográficamente con HMAC-SHA256 (compatible con AWS Cognito Pre-Token Hook).
 */
function discoverIdentityProviderByEmail_(email, preferredIdp) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const domain = cleanEmail.includes('@') ? cleanEmail.split('@')[1] : 'corporativo.com';
  const pref = String(preferredIdp || '').trim().toUpperCase();

  if (pref === 'MICROSOFT_ENTRA_OIDC' || pref === 'GOOGLE_WORKSPACE_OIDC' || pref === 'AWS_COGNITO_SAML') {
    return {
      provider_id: pref,
      protocol: pref.includes('SAML') ? 'SAML_2_0' : 'OIDC_PKCE',
      domain: domain,
      issuer: 'https://identity.esd-control.enterprise/cognito-bridge'
    };
  }

  const isGoogleDomain = domain === 'gmail.com' || domain === 'google.com' || domain.endsWith('.google.com');
  return {
    provider_id: isGoogleDomain ? 'GOOGLE_WORKSPACE_OIDC' : 'MICROSOFT_ENTRA_OIDC',
    protocol: 'OIDC_PKCE',
    domain: domain,
    issuer: 'https://identity.esd-control.enterprise/cognito-bridge'
  };
}

function getJwtSigningSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('ESD_JWT_SIGNING_SECRET');
  if (!secret) {
    secret = 'ESD_ENT_SECRET_' + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('ESD_JWT_SIGNING_SECRET', secret);
  }
  return secret;
}

function generateSignedCorporateJwt_(sessionData, preferredIdp) {
  const hrd = discoverIdentityProviderByEmail_(sessionData.email, preferredIdp);
  const roleDef = resolveRoleDefinition_(sessionData.rol);
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + (8 * 3600); // Vigencia de turno industrial: 8 horas
  const tenantId = (sessionData.id_cliente && sessionData.id_cliente !== 'GLOBAL')
    ? sessionData.id_cliente
    : 'TNT-PLEXUS-01';

  const header = {
    alg: 'HS256',
    typ: 'JWT',
    kid: 'esd-cognito-bridge-v3'
  };

  const claims = {
    iss: hrd.issuer,
    sub: sessionData.email,
    aud: 'esd-control-react-spa',
    idp: hrd.provider_id,
    auth_protocol: hrd.protocol,
    federated_domain: hrd.domain,
    'custom:plane': sessionData.plane || roleDef.plane || 'TENANT',
    'custom:org_id': sessionData.org_id || 'ORG-DEFAULT',
    'custom:tenant_id': tenantId,
    'custom:rol_asignado': roleDef.nombre,
    'custom:id_planta': sessionData.id_planta || 'GLOBAL',
    'custom:allowed_sites': sessionData.id_planta && sessionData.id_planta !== 'GLOBAL' ? [sessionData.id_planta] : ['*'],
    'custom:modulos_permitidos': roleDef.modulos,
    'custom:permisos': roleDef.permisos,
    iat: nowSec,
    exp: expSec,
    jti: 'jwt-' + Utilities.getUuid().substring(0, 12)
  };

  const b64Header = Utilities.base64EncodeWebSafe(JSON.stringify(header)).replace(/=+$/, '');
  const b64Payload = Utilities.base64EncodeWebSafe(JSON.stringify(claims)).replace(/=+$/, '');
  const unsignedToken = b64Header + '.' + b64Payload;
  const sigBytes = Utilities.computeHmacSha256Signature(unsignedToken, getJwtSigningSecret_());
  const b64Sig = Utilities.base64EncodeWebSafe(sigBytes).replace(/=+$/, '');

  return {
    token: unsignedToken + '.' + b64Sig,
    claims: claims,
    federation: hrd
  };
}

function verifyCorporateJwtToken(rawToken) {
  try {
    const parts = String(rawToken || '').split('.');
    if (parts.length !== 3) return { valid: false, reason: 'Formato JWT malformado' };
    const unsigned = parts[0] + '.' + parts[1];
    const expectedSig = Utilities.base64EncodeWebSafe(
      Utilities.computeHmacSha256Signature(unsigned, getJwtSigningSecret_())
    ).replace(/=+$/, '');
    if (expectedSig !== parts[2]) {
      return { valid: false, reason: 'Firma criptográfica inválida' };
    }
    const jsonPayload = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[1])).getDataAsString();
    const claims = JSON.parse(jsonPayload);
    const nowSec = Math.floor(Date.now() / 1000);
    if (claims.exp && nowSec > claims.exp) {
      return { valid: false, reason: 'Token expirado', claims: claims };
    }
    return { valid: true, claims: claims };
  } catch (e) {
    return { valid: false, reason: e.message };
  }
}

function refreshCorporateSsoToken(preferredIdp) {
  const session = getUserSession(false, preferredIdp);
  logAuditTrail_('SEGURIDAD_SSO', 'EMITIR_TOKEN_OIDC_JWT', {
    usuario: session.email,
    idp: session.sso_federation ? session.sso_federation.provider_id : preferredIdp,
    tenant_id: session.jwt_claims ? session.jwt_claims['custom:tenant_id'] : session.id_cliente,
    rol: session.rol
  });
  return session;
}

function attachCorporateJwtToSession_(baseSession, preferredIdp) {
  try {
    const jwtBundle = generateSignedCorporateJwt_(baseSession, preferredIdp);
    baseSession.plane = jwtBundle.claims['custom:plane'];
    baseSession.org_id = jwtBundle.claims['custom:org_id'];
    baseSession.tenant_id = jwtBundle.claims['custom:tenant_id'];
    baseSession.permisos = jwtBundle.claims['custom:permisos'];
    baseSession.jwt_token = jwtBundle.token;
    baseSession.jwt_claims = jwtBundle.claims;
    baseSession.sso_federation = jwtBundle.federation;
  } catch (e) {
    baseSession.plane = baseSession.plane || 'TENANT';
    baseSession.tenant_id = baseSession.id_cliente || '';
  }
  return baseSession;
}

/**
 * 👤 RESOLUCIÓN DE IDENTIDAD Y PERFIL RBAC DEL USUARIO ACTUAL
 * Garantiza acceso ADMIN automático al desplegador/propietario o en modo Bootstrap (tabla vacía).
 */
function getUserSession(updateLastAccess = false, preferredIdp = '') {
  try {
    if (ACTIVE_RPC_JWT_CLAIMS_ && ACTIVE_RPC_JWT_CLAIMS_.sub) {
      const c = ACTIVE_RPC_JWT_CLAIMS_;
      const roleDef = resolveRoleDefinition_(c['custom:rol_asignado']);
      return {
        success: true,
        email: String(c.sub).trim().toLowerCase(),
        rol: roleDef.nombre,
        plane: c['custom:plane'] || roleDef.plane || 'TENANT',
        org_id: c['custom:org_id'] || 'ORG-DEFAULT',
        id_cliente: c['custom:tenant_id'] || '',
        tenant_id: c['custom:tenant_id'] || '',
        id_planta: c['custom:id_planta'] || '',
        modulos_permitidos: Array.isArray(c['custom:modulos_permitidos']) ? c['custom:modulos_permitidos'] : roleDef.modulos,
        permisos: Array.isArray(c['custom:permisos']) ? c['custom:permisos'] : roleDef.permisos,
        jwt_claims: c,
        isBootstrap: false
      };
    }

    const activeEmail = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
    const effectiveEmail = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
    const isOwner = Boolean(activeEmail && effectiveEmail && activeEmail === effectiveEmail);

    const ss = getDb();
    const shUsers = ss.getSheetByName('Seguridad_Usuarios');

    if (!activeEmail) {
      if (!shUsers || shUsers.getLastRow() <= 1) {
        const bootstrapEmail = effectiveEmail || 'operador.demo@corporativo.com';
        return attachCorporateJwtToSession_({
          success: true,
          email: bootstrapEmail,
          rol: 'ADMIN',
          id_cliente: 'TNT-PLEXUS-01',
          id_planta: 'GLOBAL',
          modulos_permitidos: SYS_CONFIG.ROLES.ADMIN.modulos,
          isBootstrap: true
        }, preferredIdp);
      }
      return {
        success: false,
        email: '',
        rol: 'AUDITOR',
        plane: 'TENANT',
        id_cliente: '',
        id_planta: '',
        modulos_permitidos: [],
        error: 'Identidad de usuario no disponible (Fail-Closed). Inicia sesión con cuenta corporativa.'
      };
    }

    const email = activeEmail;

    // Si la tabla no existe o está vacía (Bootstrap inicial / Demo), otorgar ADMIN
    if (!shUsers || shUsers.getLastRow() <= 1) {
      return attachCorporateJwtToSession_({
        success: true,
        email: email,
        rol: 'ADMIN',
        id_cliente: 'TNT-PLEXUS-01',
        id_planta: 'GLOBAL',
        modulos_permitidos: SYS_CONFIG.ROLES.ADMIN.modulos,
        isBootstrap: true
      }, preferredIdp);
    }

    const data = shUsers.getDataRange().getValues();
    let matchedRow = null;
    let matchedIndex = -1;
    let hasAnyAdmin = false;

    for (let i = 1; i < data.length; i++) {
      const rowEmail = String(data[i][0] || '').trim().toLowerCase();
      const rowRoleDef = resolveRoleDefinition_(data[i][3]);
      if (rowRoleDef.nombre === 'ADMIN' || rowRoleDef.nombre === 'CLIENT_ADMIN' || rowRoleDef.nombre === 'SAAS_OWNER') {
        hasAnyAdmin = true;
      }
      if (rowEmail && rowEmail === email) {
        matchedRow = data[i];
        matchedIndex = i;
      }
    }

    if (matchedRow) {
      // El propietario del script opera como SAAS_OWNER (Control Plane); usuarios del tenant permanecen en TENANT Plane.
      const resolvedDef = isOwner
        ? SYS_CONFIG.ROLES.SAAS_OWNER
        : (!hasAnyAdmin ? SYS_CONFIG.ROLES.CLIENT_ADMIN : resolveRoleDefinition_(matchedRow[3]));

      if (updateLastAccess && matchedIndex >= 1) {
        try {
          shUsers.getRange(matchedIndex + 1, 5).setValue(new Date().toISOString());
        } catch (e) {}
      }

      const rawClient = String(matchedRow[1] || '').trim();
      return attachCorporateJwtToSession_({
        success: true,
        email: email,
        rol: resolvedDef.nombre,
        plane: resolvedDef.plane || 'TENANT',
        id_cliente: (!rawClient || rawClient === 'GLOBAL') ? 'TNT-PLEXUS-01' : rawClient,
        id_planta: String(matchedRow[2] || 'GLOBAL').trim() || 'GLOBAL',
        modulos_permitidos: resolvedDef.modulos,
        isBootstrap: false
      }, preferredIdp);
    }

    // Salvaguarda para el propietario/desplegador del script o instancia inicial sin administradores
    if (isOwner || !hasAnyAdmin) {
      const bootstrapDef = isOwner ? SYS_CONFIG.ROLES.SAAS_OWNER : SYS_CONFIG.ROLES.CLIENT_ADMIN;
      if (updateLastAccess && email && email.includes('@') && email !== 'operador.demo@corporativo.com') {
        try {
          shUsers.appendRow(sanitizeRow_([email, 'TNT-PLEXUS-01', '', bootstrapDef.nombre, new Date().toISOString()]));
        } catch (e) {}
      }
      return attachCorporateJwtToSession_({
        success: true,
        email: email,
        rol: bootstrapDef.nombre,
        plane: bootstrapDef.plane,
        id_cliente: 'TNT-PLEXUS-01',
        id_planta: 'GLOBAL',
        modulos_permitidos: bootstrapDef.modulos,
        isOwnerFallback: true
      }, preferredIdp);
    }

    // Usuario del dominio no registrado explícitamente -> Rol de menor privilegio (AUDITOR)
    return attachCorporateJwtToSession_({
      success: true,
      email: email,
      rol: 'AUDITOR',
      plane: 'TENANT',
      id_cliente: 'TNT-PLEXUS-01',
      id_planta: 'GLOBAL',
      modulos_permitidos: SYS_CONFIG.ROLES.AUDITOR.modulos,
      isGuest: true
    }, preferredIdp);
  } catch (e) {
    // Fail-Closed: ante error de sesión nunca escalar a ADMIN
    return attachCorporateJwtToSession_({
      success: false,
      email: 'session.error@sistema.invalid',
      rol: 'AUDITOR',
      plane: 'TENANT',
      id_cliente: '',
      id_planta: '',
      modulos_permitidos: [],
      error: e.message
    }, preferredIdp);
  }
}

/**
 * 🛡️ MIDDLEWARE DE AUTORIZACIÓN RBAC EN TENANT PLANE
 */
function requireRole_(allowedRoles) {
  const session = getUserSession(false);
  if (session.success === false) {
    throw new Error('Sesión inválida (Fail-Closed). Inicia sesión nuevamente.');
  }
  const rolesUpper = (allowedRoles || []).map(r => String(r).toUpperCase());
  if (
    session.rol === 'SAAS_OWNER' ||
    session.rol === 'CLIENT_ADMIN' ||
    session.rol === 'ADMIN' ||
    rolesUpper.includes(session.rol)
  ) {
    return session;
  }
  logAuditTrail_('SEGURIDAD', 'ACCESO_DENEGADO', {
    usuario: session.email,
    rol_actual: session.rol,
    roles_requeridos: rolesUpper
  });
  throw new Error(`Acceso Restringido: Tu rol actual (${session.rol}) no tiene permisos para ejecutar esta acción.`);
}

/**
 * 🔒 GUARDIA BACKEND DE SUSCRIPCIÓN (MODO SOLO LECTURA PARA PAST_DUE / SUSPENDIDO)
 */
function assertSubscriptionWritable_(sessionObj) {
  const s = sessionObj || getUserSession(false);
  if (!s || s.success === false) {
    throw new Error('Sesión inválida (Fail-Closed).');
  }
  const tenantId = String(s.tenant_id || s.id_cliente || 'TNT-PLEXUS-01').trim();
  if (typeof getTenantSubscriptionRecord_ === 'function') {
    const sub = getTenantSubscriptionRecord_(tenantId, s.org_id);
    if (sub && (sub.estado_suscripcion === 'SUSPENDIDO' || sub.estado_suscripcion === 'PAST_DUE' || sub.estado_suscripcion === 'CANCELADO')) {
      throw new Error(
        `Cuenta en modo SOLO LECTURA (${sub.estado_suscripcion}). Regulariza tu suscripción en Administración -> Suscripción y Facturación.`
      );
    }
  }
  return s;
}

/**
 * 🏛️ GUARD ESTRICTO DEL CONTROL PLANE (SOLO SAAS_OWNER / SUPERADMIN)
 */
function requireControlPlane_() {
  const session = getUserSession(false);
  if (session.success === false || (session.plane !== 'CONTROL' && session.rol !== 'SAAS_OWNER')) {
    logAuditTrail_('SEGURIDAD_CONTROL_PLANE', 'INTENTO_ESCALACION_PLANO', {
      usuario: session.email,
      rol_actual: session.rol,
      plane_actual: session.plane || 'TENANT'
    });
    throw new Error('Acceso Denegado: Operación exclusiva del Control Plane (SaaS Owner).');
  }
  return session;
}

/**
 * 🛡️ SINGLE SOURCE OF TRUTH: Resolución de contexto RLS (Tenant + Planta -> Áreas -> Activos)
 */
function getScopedRlsContext_(ss, session) {
  const clean = (v) => (v === null || v === undefined) ? '' : String(v).trim();
  const isControlPlane = Boolean(session && (session.plane === 'CONTROL' || session.rol === 'SAAS_OWNER'));
  const tenantId = clean(session && (session.tenant_id || session.id_cliente)).toUpperCase();
  const rawPlant = clean(session && session.id_planta);
  const plantScope = (rawPlant && rawPlant.toUpperCase() !== 'GLOBAL') ? rawPlant : '';

  const allowedPlantIds = new Set();
  const shPlantas = ss.getSheetByName('Cat_Plantas');
  const hasPlantasTable = Boolean(shPlantas && shPlantas.getLastRow() > 1);
  if (hasPlantasTable) {
    const dataPlantas = shPlantas.getDataRange().getValues();
    for (let i = 1; i < dataPlantas.length; i++) {
      const idPlanta = clean(dataPlantas[i][0]);
      if (!idPlanta) continue;
      if (!isControlPlane) {
        const rowCliente = clean(dataPlantas[i][1]).toUpperCase();
        if (tenantId && rowCliente && rowCliente !== 'CLI-001' && rowCliente !== tenantId) continue;
        if (plantScope && idPlanta !== plantScope) continue;
      }
      allowedPlantIds.add(idPlanta);
    }
  }

  const allowedAreaIds = new Set();
  const shAreas = ss.getSheetByName('Cat_Areas');
  const hasAreasTable = Boolean(shAreas && shAreas.getLastRow() > 1);
  if (hasAreasTable) {
    const dataAreas = shAreas.getDataRange().getValues();
    for (let i = 1; i < dataAreas.length; i++) {
      const idArea = clean(dataAreas[i][0]);
      if (!idArea) continue;
      const idPlantaArea = clean(dataAreas[i][1]);
      if (!isControlPlane && hasPlantasTable) {
        if (idPlantaArea && !allowedPlantIds.has(idPlantaArea)) continue;
      } else if (!isControlPlane && plantScope && idPlantaArea && idPlantaArea !== plantScope) {
        continue;
      }
      allowedAreaIds.add(idArea);
    }
  }

  const allowedAssetIds = new Set();
  const shActivos = ss.getSheetByName('DB_Activos');
  if (shActivos && shActivos.getLastRow() > 1) {
    const dataActivos = shActivos.getDataRange().getValues();
    for (let i = 1; i < dataActivos.length; i++) {
      const idActivo = clean(dataActivos[i][0]);
      if (!idActivo) continue;
      const idAreaActivo = clean(dataActivos[i][1]);
      if (!isControlPlane && (hasAreasTable || hasPlantasTable)) {
        if (idAreaActivo && !allowedAreaIds.has(idAreaActivo)) continue;
      }
      allowedAssetIds.add(idActivo);
    }
  }

  return {
    isControlPlane,
    tenantId,
    plantScope,
    enforceScope: !isControlPlane && (hasPlantasTable || hasAreasTable),
    allowedPlantIds,
    allowedAreaIds,
    allowedAssetIds
  };
}

/**
 * 📋 SINGLE SOURCE OF TRUTH (DRY): Parseo de una fila de Rel_Form_Preguntas
 */
function parseFormQuestionRelRow_(row) {
  const clean = (v) => (v === null || v === undefined) ? '' : String(v).trim();
  return {
    id_relacion: clean(row[0]),
    id_formulario: clean(row[1]),
    id_pregunta: clean(row[2]),
    orden: parseInt(row[3]) || 1,
    num_iteraciones: parseInt(row[4]) || 1,
    limite_inferior: row[5] === '' || row[5] === undefined ? null : Number(row[5]),
    limite_superior: row[6] === '' || row[6] === undefined ? null : Number(row[6]),
    tolerancia: row[7] === '' || row[7] === undefined ? null : Number(row[7]),
    alerta_ok: clean(row[8]) || 'RANGO ACEPTABLE (OK)',
    alerta_risk: clean(row[9]) || 'ALERTA: CERCA DEL LÍMITE',
    alerta_fail_up: clean(row[10]) || 'REPROBADO: EXCEDE LÍMITE SUPERIOR',
    alerta_fail_down: clean(row[11]) || 'REPROBADO: DEBAJO DEL LÍMITE INFERIOR',
    aplica_auditoria: clean(row[12]) === '' ? true : String(row[12]).toUpperCase() === 'TRUE',
    aplica_verificacion: clean(row[13]) === '' ? false : String(row[13]).toUpperCase() === 'TRUE'
  };
}

/**
 * 🎨 SINGLE SOURCE OF TRUTH (DRY): Índice de fila del tenant en Cat_Clientes
 */
function findTenantClientRow_(data, session) {
  const tenantKey = String((session && (session.tenant_id || session.id_cliente)) || '').trim().toUpperCase();
  if (tenantKey) {
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0] || '').trim().toUpperCase() === tenantKey) {
        return i;
      }
    }
  }
  return data.length > 1 ? 1 : -1;
}

/**
 * 📝 REGISTRO DE TRAZABILIDAD Y AUDITORÍA DE SEGURIDAD (DB_Audit_Trail)
 */
function logAuditTrail_(modulo, accion, detalleObj) {
  try {
    touchSyncVersion_(modulo, accion);
    const ss = getDb();
    const sh = ss.getSheetByName('DB_Audit_Trail');
    if (!sh) return;
    const email = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || 'sistema';
    const idLog = 'TRL-' + Utilities.getUuid().substring(0, 8).toUpperCase();
    sh.appendRow(sanitizeRow_([
      idLog,
      new Date().toISOString(),
      email,
      modulo,
      accion,
      JSON.stringify(detalleObj || {})
    ]));
  } catch (e) {
    console.warn('No se pudo registrar en DB_Audit_Trail:', e.message);
  }
}

const WORKSPACE_CACHE_TTL_SEC = 900; // 15 minutos
const WORKSPACE_CACHE_INDEX_KEY = 'INIT_PAYLOAD_KEYS_INDEX';

function normalizeWorkspaceCacheSegment_(val, fallback) {
  const clean = String(val || fallback || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  return clean || String(fallback || 'DEFAULT');
}

function getWorkspaceCacheKey_(tenantId, plantId) {
  const safeTenant = normalizeWorkspaceCacheSegment_(tenantId, 'TNT-PLEXUS-01');
  const safePlant = normalizeWorkspaceCacheSegment_(plantId, 'GLOBAL');
  return 'INIT_PAYLOAD_' + safeTenant + '_' + safePlant;
}

function trackWorkspaceCacheKey_(cacheKey) {
  try {
    const cache = CacheService.getScriptCache();
    const rawIdx = cache.get(WORKSPACE_CACHE_INDEX_KEY);
    const list = rawIdx ? JSON.parse(rawIdx) : [];
    const safeList = Array.isArray(list) ? list : [];
    if (!safeList.includes(cacheKey)) {
      safeList.push(cacheKey);
      if (safeList.length > 60) {
        safeList.splice(0, safeList.length - 60);
      }
      cache.put(WORKSPACE_CACHE_INDEX_KEY, JSON.stringify(safeList), 21600);
    }
  } catch (e) {}
}

/**
 * 🧹 INVALIDACIÓN CENTRALIZADA DE CACHÉ DE WORKSPACE (CacheService)
 * Borra `INIT_PAYLOAD_[tenant_id]_[id_planta]` y cualquier scope derivado del tenant afectado.
 */
function invalidateWorkspaceCache_(tenantId, plantId) {
  try {
    const cache = CacheService.getScriptCache();
    const keysToRemove = new Set();

    if (tenantId) {
      const safeTenant = normalizeWorkspaceCacheSegment_(tenantId, 'TNT-PLEXUS-01');
      const safePlant = normalizeWorkspaceCacheSegment_(plantId || 'GLOBAL', 'GLOBAL');
      keysToRemove.add(getWorkspaceCacheKey_(safeTenant, safePlant));
      keysToRemove.add(getWorkspaceCacheKey_(safeTenant, 'GLOBAL'));
      keysToRemove.add('DASH_DATA_' + safeTenant + '_' + safePlant);
      keysToRemove.add('DASH_DATA_' + safeTenant + '_GLOBAL');
    }

    const rawIdx = cache.get(WORKSPACE_CACHE_INDEX_KEY);
    if (rawIdx) {
      const tracked = JSON.parse(rawIdx);
      if (Array.isArray(tracked)) {
        const initPrefix = tenantId
          ? 'INIT_PAYLOAD_' + normalizeWorkspaceCacheSegment_(tenantId, 'TNT-PLEXUS-01') + '_'
          : 'INIT_PAYLOAD_';
        const dashPrefix = tenantId
          ? 'DASH_DATA_' + normalizeWorkspaceCacheSegment_(tenantId, 'TNT-PLEXUS-01') + '_'
          : 'DASH_DATA_';
        const remaining = [];
        tracked.forEach(k => {
          if (typeof k === 'string' && (k.startsWith(initPrefix) || k.startsWith(dashPrefix))) {
            keysToRemove.add(k);
          } else if (typeof k === 'string') {
            remaining.push(k);
          }
        });
        cache.put(WORKSPACE_CACHE_INDEX_KEY, JSON.stringify(remaining), 21600);
      }
    }

    const list = Array.from(keysToRemove);
    if (list.length > 0) {
      cache.removeAll(list);
    }
    return { success: true, invalidatedKeys: list };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * ⚡ ENDPOINT ÚNICO DE ARRANQUE (< 2s BOOTSTRAP) + CACHÉ EN MEMORIA (900s)
 * Consolida userSession (read-only), brandingTheme, entitlements, catálogos básicos
 * y snapshot ligero de KPIs sin escrituras bloqueantes y respetando aislamiento RLS.
 */
function getInitialWorkspacePayload(options) {
  try {
    const opts = (options && typeof options === 'object') ? options : {};
    // Siempre read-only (updateLastAccess = false) para eliminar bloqueos de escritura al arrancar
    const userSession = getUserSession(false, opts.preferredIdp || '');
    if (!userSession || userSession.success === false) {
      return {
        success: false,
        error: (userSession && userSession.error) ? userSession.error : 'Sesión corporativa inválida (Fail-Closed).',
        userSession: userSession || null
      };
    }

    const tenantId = String(userSession.tenant_id || userSession.id_cliente || 'TNT-PLEXUS-01').trim() || 'TNT-PLEXUS-01';
    const sessionPlant = String(userSession.id_planta || 'GLOBAL').trim() || 'GLOBAL';
    // Regla estricta RLS: un usuario acotado a planta nunca puede escalar a GLOBAL ni a otra planta
    const requestedPlant = (sessionPlant === 'GLOBAL' && opts.id_planta && String(opts.id_planta).trim() !== 'ALL')
      ? String(opts.id_planta).trim()
      : sessionPlant;
    const effectivePlantScope = (requestedPlant && requestedPlant !== 'GLOBAL') ? requestedPlant : '';
    const cacheKey = getWorkspaceCacheKey_(tenantId, requestedPlant || 'GLOBAL');
    const cache = CacheService.getScriptCache();

    if (!opts.forceRefresh) {
      const cachedRaw = cache.get(cacheKey);
      if (cachedRaw) {
        try {
          const cachedBundle = JSON.parse(cachedRaw);
          if (cachedBundle && cachedBundle.tenant_id === tenantId) {
            return {
              success: true,
              userSession: userSession,
              brandingTheme: cachedBundle.brandingTheme,
              entitlements: cachedBundle.entitlements,
              catalogos: cachedBundle.catalogos,
              kpiSnapshot: cachedBundle.kpiSnapshot,
              openTicketsCount: cachedBundle.openTicketsCount,
              syncVersion: cachedBundle.syncVersion,
              cacheHit: true,
              cacheKey: cacheKey,
              cachedAt: cachedBundle.cachedAt
            };
          }
        } catch (parseErr) {}
      }
    }

    const ss = getDb();
    let bundle;
    if (typeof buildInitialWorkspaceCacheBundle_ === 'function') {
      bundle = buildInitialWorkspaceCacheBundle_(ss, userSession, effectivePlantScope);
    } else {
      const entitlementsRes = typeof getTenantEntitlements === 'function' ? getTenantEntitlements() : { entitlements: null };
      const brandingRes = typeof getBrandingTheme === 'function' ? getBrandingTheme() : { success: true, color_primario: '#1e40af', ui: {} };
      bundle = {
        tenant_id: tenantId,
        id_planta: requestedPlant || 'GLOBAL',
        brandingTheme: {
          primario: brandingRes.color_primario || '#1e40af',
          color_primario: brandingRes.color_primario || '#1e40af',
          ui: brandingRes.ui || {}
        },
        entitlements: entitlementsRes.entitlements || null,
        catalogos: { plantas: [], areas: [], formularios: [] },
        kpiSnapshot: {
          total: 0, cumple: 0, porVencer: 0, vencidos: 0, falla: 0, baja: 0,
          sinAuditoria: 0, complianceRate: 0, openTicketsCount: 0, nextConsecutiveAssetId: 'ESD-0001'
        },
        openTicketsCount: 0,
        syncVersion: Date.now(),
        cachedAt: new Date().toISOString()
      };
    }

    try {
      const serialized = JSON.stringify(bundle);
      if (serialized.length < 95000) {
        cache.put(cacheKey, serialized, WORKSPACE_CACHE_TTL_SEC);
        trackWorkspaceCacheKey_(cacheKey);
      }
    } catch (cacheWriteErr) {}

    return {
      success: true,
      userSession: userSession,
      brandingTheme: bundle.brandingTheme,
      entitlements: bundle.entitlements,
      catalogos: bundle.catalogos,
      kpiSnapshot: bundle.kpiSnapshot,
      openTicketsCount: bundle.openTicketsCount,
      syncVersion: bundle.syncVersion,
      cacheHit: false,
      cacheKey: cacheKey,
      cachedAt: bundle.cachedAt
    };
  } catch (e) {
    return { success: false, error: e.message || 'Error al construir payload inicial de workspace.' };
  }
}

/**
 * ⚡ MOTOR DE SINCRONIZACIÓN LIGERA (DELTA POLLING VÍA CACHESERVICE)
 * Alternativa de alta velocidad (<30ms) a WebSockets sin consumir cuotas de Google Sheets.
 */
function touchSyncVersion_(modulo, accion) {
  invalidateWorkspaceCache_();
  try {
    const state = {
      version: Date.now(),
      modulo: String(modulo || 'GLOBAL').toUpperCase(),
      accion: String(accion || 'UPDATE').toUpperCase()
    };
    CacheService.getScriptCache().put('ESD_SYNC_STATE', JSON.stringify(state), 21600);
    return state.version;
  } catch (e) {
    return Date.now();
  }
}

function getSyncDelta(clientVersion) {
  try {
    const raw = CacheService.getScriptCache().get('ESD_SYNC_STATE');
    if (!raw) {
      return { success: true, changed: false, version: Number(clientVersion) || 0, modulo: 'NONE' };
    }
    const state = JSON.parse(raw);
    const serverVer = Number(state.version) || 0;
    const clientVer = Number(clientVersion) || 0;
    return {
      success: true,
      changed: clientVer > 0 && serverVer > clientVer,
      version: serverVer,
      modulo: state.modulo || 'GLOBAL',
      accion: state.accion || 'UPDATE'
    };
  } catch (e) {
    return { success: false, changed: false, version: Number(clientVersion) || 0 };
  }
}
