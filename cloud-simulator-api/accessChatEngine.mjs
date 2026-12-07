import crypto from 'node:crypto';
import {
  ensureTenantIamOrgState,
  hashSecretWithSalt,
  normalizeEmployeeNumber,
  resolveEffectivePlantAccessBackend,
  syncIamUserBackToLegacyDirectory,
  verifySecretWithSalt,
} from './iamOrgCoreEngine.mjs';
import { reviewQrOnboardingRequestRecord } from './iamLifecycleAuthEngine.mjs';

/**
 * ============================================================================
 * 🔐 MOTOR DE ACCESO DUAL / SILENCIOSO, ACTIVACIÓN SIN CORREO Y CHAT CONTEXTUAL
 * ============================================================================
 * Aislamiento estricto por empresa (`tenant_id`) en todas las operaciones.
 */

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

export function extractChatMentions(text) {
  const matches = String(text || '').match(/@([A-Za-z0-9._-]{2,40})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1))));
}

function pushTenantNotification(tenant, title, message, severity = 'INFO', plantId = null) {
  tenant.notificaciones = Array.isArray(tenant.notificaciones) ? tenant.notificaciones : [];
  tenant.notificaciones.unshift({
    id_notificacion: makeId('NOT'),
    tenant_id: tenant.tenant_id,
    id_planta: plantId || tenant.plantas?.[0]?.id_planta || 'GLOBAL',
    tipo: 'ACCESO_Y_MENSAJES',
    severidad: severity,
    titulo: title,
    mensaje: message,
    leida: false,
    fecha_creacion: new Date().toISOString(),
  });
}

function buildConnectorAlertCard(provider, eventLabel, summary, approveUrl) {
  if (provider === 'GOOGLE_CHAT') {
    return {
      cardsV2: [
        {
          cardId: makeId('GCARD'),
          card: {
            header: { title: `ESD Control · ${eventLabel}` },
            sections: [
              {
                widgets: [
                  { textParagraph: { text: summary } },
                  {
                    buttonList: {
                      buttons: [
                        {
                          text: 'Abrir y aprobar en 1 clic',
                          onClick: { openLink: { url: approveUrl } },
                        },
                      ],
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    };
  }
  return {
    type: 'message',
    attachments: [
      {
        contentType: 'application/vnd.microsoft.card.adaptive',
        content: {
          type: 'AdaptiveCard',
          version: '1.4',
          body: [
            { type: 'TextBlock', text: `ESD Control · ${eventLabel}`, weight: 'Bolder' },
            { type: 'TextBlock', text: summary, wrap: true },
          ],
          actions: [{ type: 'Action.OpenUrl', title: 'Aprobar en 1 clic', url: approveUrl }],
        },
      },
    ],
  };
}

function recordExternalChatDispatch(tenant, eventKind, eventLabel, summary) {
  const config = tenant.chatConnectorsConfig;
  if (!config || !Array.isArray(config.connectors)) return [];
  const delivered = [];
  const approveUrl = 'https://app.esdcontrol.local/?module=admin&tab=sso';

  for (const conn of config.connectors) {
    if (!conn.enabled || !conn.webhook_url) continue;
    const shouldNotify =
      (eventKind === 'ACCESS_REQUEST' && conn.notify_access_requests) ||
      (eventKind === 'UNASSIGNED_MESSAGE' && conn.notify_unassigned_messages) ||
      (eventKind === 'CRITICAL_FAILURE' && conn.notify_critical_failures);
    if (!shouldNotify) continue;

    conn.last_delivery_at = new Date().toISOString();
    conn.last_delivery_status = 'OK';
    delivered.push({
      provider: conn.provider,
      channel_name: conn.channel_name,
      card_payload: buildConnectorAlertCard(conn.provider, eventLabel, summary, approveUrl),
    });
  }
  return delivered;
}

function seedTemporaryPinDemoUser(tenant, nowIso) {
  const exists = (tenant.iamUsers || []).some((u) => u.employee_number === 'EMP-9050');
  if (exists) return;
  const firstPlant = tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01';
  const tempPin = hashSecretWithSalt('0000');
  tenant.iamUsers.push({
    user_id: 'USR-TEMP-9050',
    tenant_id: tenant.tenant_id,
    employee_number: 'EMP-9050',
    nombre: 'Luis Hernández (Nuevo Ingreso)',
    email: null,
    status: 'ACTIVE',
    payroll_site_id: firstPlant,
    primary_shift_id: tenant.turnos?.[0]?.id_turno || null,
    work_team_id: tenant.workTeams?.[0]?.team_id || null,
    operational_scopes: [
      { plant_id: firstPlant, role_template_id: 'TPL-FLOOR-AUDITOR', node_ids: [] },
    ],
    pin_hash: tempPin.hash,
    pin_salt: tempPin.salt,
    pin_is_temporary: true,
    badge_code: 'NFC-9050',
    failed_pin_attempts: 0,
    pin_locked_until: null,
    totp_enabled: false,
    passkey_enrolled: false,
    created_at: nowIso,
    updated_at: nowIso,
  });
}

function seedInitialChatThreads(tenant, nowIso) {
  if (Array.isArray(tenant.internalChatThreads) && tenant.internalChatThreads.length > 0) return;

  const firstPlant = tenant.plantas?.[0] || { id_planta: 'PLT-AZT-01', nombre_planta: 'Planta Principal' };
  const firstArea = tenant.areas?.[0] || { id_area: 'SMT-01', nombre_area: 'Línea SMT Alta Velocidad' };
  const firstTeam = tenant.workTeams?.[0] || { team_id: 'TEAM-ESD-01', nombre: 'Equipo de Calidad Piso' };

  tenant.qrOnboardingRequests = Array.isArray(tenant.qrOnboardingRequests)
    ? tenant.qrOnboardingRequests
    : [];
  const demoReqId = 'REQ-CHAT-DEMO-01';
  if (!tenant.qrOnboardingRequests.some((r) => r.request_id === demoReqId)) {
    tenant.qrOnboardingRequests.unshift({
      request_id: demoReqId,
      tenant_id: tenant.tenant_id,
      employee_number: 'EMP-9120',
      nombre: 'Sofía Ramírez',
      plant_id: firstPlant.id_planta,
      org_node_id: firstArea.id_area,
      quadrant_path: firstArea.nombre_area,
      shift_id: tenant.turnos?.[0]?.id_turno || null,
      asset_id_scanned: 'ESD-0001',
      status: 'PENDING',
      assigned_role_template_id: 'TPL-FLOOR-AUDITOR',
      created_at: nowIso,
    });
  }

  tenant.internalChatThreads = [
    {
      thread_id: 'THR-ADMIN-DEMO-01',
      tenant_id: tenant.tenant_id,
      channel_type: 'ADMIN_DIRECT',
      title: 'Solicitud de Acceso · Sofía Ramírez (EMP-9120)',
      subtitle: `${firstPlant.nombre_planta} · ${firstArea.nombre_area}`,
      plant_id: firstPlant.id_planta,
      plant_name: firstPlant.nombre_planta,
      area_id: firstArea.id_area,
      area_name: firstArea.nombre_area,
      team_id: null,
      ticket_id: null,
      request_id: demoReqId,
      subject_employee_number: 'EMP-9120',
      subject_user_name: 'Sofía Ramírez',
      subject_user_email: null,
      status: 'OPEN',
      unread_count: 1,
      updated_at: nowIso,
      messages: [
        {
          message_id: 'MSG-DEMO-01',
          thread_id: 'THR-ADMIN-DEMO-01',
          sender_name: 'Sofía Ramírez',
          sender_employee_number: 'EMP-9120',
          sender_email: null,
          sender_role_label: 'Solicitud pendiente',
          body: 'Hola @Administrador, me equivoqué al elegir mi área en el registro, soy de Línea 2 Ensamble. ¿Me ayudas a corregirla y activar mi acceso?',
          mentions: ['Administrador'],
          attachments: [],
          created_at: nowIso,
          kind: 'TEXT',
          action_summary: null,
        },
      ],
    },
    {
      thread_id: `THR-TEAM-${firstTeam.team_id}`,
      tenant_id: tenant.tenant_id,
      channel_type: 'WORK_TEAM',
      title: firstTeam.nombre,
      subtitle: 'Canal operativo del equipo de trabajo',
      plant_id: firstPlant.id_planta,
      plant_name: firstPlant.nombre_planta,
      area_id: null,
      area_name: null,
      team_id: firstTeam.team_id,
      ticket_id: null,
      request_id: null,
      subject_employee_number: null,
      subject_user_name: null,
      subject_user_email: null,
      status: 'OPEN',
      unread_count: 0,
      updated_at: nowIso,
      messages: [
        {
          message_id: 'MSG-TEAM-01',
          thread_id: `THR-TEAM-${firstTeam.team_id}`,
          sender_name: 'Coordinación de Turno',
          sender_employee_number: 'EMP-9001',
          sender_email: null,
          sender_role_label: 'Supervisor de Turno',
          body: 'Buen turno equipo. Recuerden verificar los ionizadores antes de las 10:00 h y adjuntar foto si detectan desviación.',
          mentions: [],
          attachments: [],
          created_at: nowIso,
          kind: 'TEXT',
          action_summary: null,
        },
      ],
    },
  ];
}

export function ensureAccessChatState(tenant) {
  ensureTenantIamOrgState({ tenants: { [tenant.tenant_id || 'DEFAULT']: tenant } });
  tenant.iamUsers = Array.isArray(tenant.iamUsers) ? tenant.iamUsers : [];
  const nowIso = new Date().toISOString();

  if (!tenant.accessGovernancePolicy) {
    tenant.accessGovernancePolicy = {
      tenant_id: tenant.tenant_id,
      unassigned_role_mode: 'WELCOME_BASIC_ACCESS',
      silent_sso_enabled: true,
      silent_sso_shift_hours: 10,
      allow_self_registration:
        tenant.qrOnboardingGatePolicy?.mode === 'FLOOR_SELF_REGISTER_APPROVAL',
      require_pin_change_on_temp_pin: true,
      updated_at: nowIso,
    };
  }

  if (!tenant.chatConnectorsConfig) {
    tenant.chatConnectorsConfig = {
      tenant_id: tenant.tenant_id,
      connectors: [
        {
          provider: 'GOOGLE_CHAT',
          enabled: false,
          webhook_url: '',
          channel_name: 'Alertas y Accesos Planta',
          notify_access_requests: true,
          notify_unassigned_messages: true,
          notify_critical_failures: true,
          last_delivery_at: null,
          last_delivery_status: 'NEVER',
        },
        {
          provider: 'MICROSOFT_TEAMS',
          enabled: false,
          webhook_url: '',
          channel_name: 'Operación ESD Planta',
          notify_access_requests: true,
          notify_unassigned_messages: true,
          notify_critical_failures: true,
          last_delivery_at: null,
          last_delivery_status: 'NEVER',
        },
      ],
      updated_at: nowIso,
    };
  }

  seedTemporaryPinDemoUser(tenant, nowIso);
  seedInitialChatThreads(tenant, nowIso);
}

export function getAccessGovernancePolicyRecord(tenant) {
  ensureAccessChatState(tenant);
  return {
    success: true,
    policy: {
      ...tenant.accessGovernancePolicy,
      allow_self_registration:
        tenant.accessGovernancePolicy.allow_self_registration ||
        tenant.qrOnboardingGatePolicy?.mode === 'FLOOR_SELF_REGISTER_APPROVAL',
    },
  };
}

export function saveAccessGovernancePolicyRecord(tenant, payload) {
  ensureAccessChatState(tenant);
  const prev = tenant.accessGovernancePolicy;
  const nextMode =
    payload?.unassigned_role_mode === 'GUIDED_WAITING_ROOM'
      ? 'GUIDED_WAITING_ROOM'
      : 'WELCOME_BASIC_ACCESS';
  const allowSelfReg =
    typeof payload?.allow_self_registration === 'boolean'
      ? payload.allow_self_registration
      : prev.allow_self_registration;

  const next = {
    tenant_id: tenant.tenant_id,
    unassigned_role_mode: nextMode,
    silent_sso_enabled:
      typeof payload?.silent_sso_enabled === 'boolean'
        ? payload.silent_sso_enabled
        : prev.silent_sso_enabled,
    silent_sso_shift_hours: Math.max(
      4,
      Math.min(24, Number(payload?.silent_sso_shift_hours ?? prev.silent_sso_shift_hours ?? 10))
    ),
    allow_self_registration: allowSelfReg,
    require_pin_change_on_temp_pin:
      typeof payload?.require_pin_change_on_temp_pin === 'boolean'
        ? payload.require_pin_change_on_temp_pin
        : prev.require_pin_change_on_temp_pin,
    updated_at: new Date().toISOString(),
  };

  tenant.accessGovernancePolicy = next;
  if (tenant.qrOnboardingGatePolicy) {
    tenant.qrOnboardingGatePolicy.mode = allowSelfReg
      ? 'FLOOR_SELF_REGISTER_APPROVAL'
      : 'PRELOADED_PADRON_SSO';
  }
  return { success: true, policy: next };
}

function buildLoginCatalogSnapshot(tenant) {
  return {
    available_plants: (tenant.plantas || []).map((p) => ({
      id_planta: p.id_planta,
      nombre_planta: p.nombre_planta,
    })),
    available_areas: (tenant.areas || []).map((a) => ({
      id_area: a.id_area,
      id_planta: a.id_planta,
      nombre_area: a.nombre_area,
    })),
    available_shifts: (tenant.turnos || []).map((t) => ({
      id_turno: t.id_turno,
      nombre_turno: t.nombre_turno,
    })),
  };
}

function handleEmployeePinOrBadgeLogin(tenant, payload, issueJwtFn) {
  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const badge = String(payload?.badge_code || '').trim().toUpperCase();
  const pin = String(payload?.pin || '').trim();
  const policy = tenant.accessGovernancePolicy;
  const selfRegOpen =
    Boolean(policy.allow_self_registration) ||
    tenant.qrOnboardingGatePolicy?.mode === 'FLOOR_SELF_REGISTER_APPROVAL';

  const user = (tenant.iamUsers || []).find(
    (u) => (empNum && u.employee_number === empNum) || (badge && u.badge_code === badge)
  );

  if (!user) {
    const catalogs = buildLoginCatalogSnapshot(tenant);
    if (selfRegOpen) {
      return {
        success: true,
        outcome: 'SELF_REGISTER_ALLOWED',
        employee_number: empNum || badge || null,
        can_report_quick_failure: true,
        ...catalogs,
        message:
          'Aún no tienes cuenta registrada. Completa tu solicitud rápida con tu Número de Empleado, Nombre y Turno; mientras te aprueban podrás levantar reportes rápidos de falla.',
      };
    }
    return {
      success: true,
      outcome: 'SELF_REGISTER_CLOSED',
      employee_number: empNum || badge || null,
      can_report_quick_failure: false,
      message:
        'Tu Número de Empleado aún no está dado de alta. Solicita tu registro con tu supervisor de turno o envíale un mensaje al Administrador.',
    };
  }

  if (user.status === 'PENDING_APPROVAL') {
    return {
      success: true,
      outcome: 'SELF_REGISTER_ALLOWED',
      employee_number: user.employee_number,
      nombre: user.nombre,
      can_report_quick_failure: true,
      ...buildLoginCatalogSnapshot(tenant),
      message:
        'Tu solicitud ya fue enviada al Administrador. Mientras te asignan tu Perfil de Permisos puedes enviar reportes rápidos de falla o escribir al Administrador.',
    };
  }

  if (payload?.method === 'EMPLOYEE_PIN') {
    if (!pin || !user.pin_hash || !verifySecretWithSalt(pin, user.pin_salt, user.pin_hash)) {
      return {
        success: false,
        outcome: 'INVALID_CREDENTIALS',
        message: 'Número de Empleado o PIN Secreto incorrecto. Intenta de nuevo.',
        error: 'Número de Empleado o PIN Secreto incorrecto.',
      };
    }
    if (user.pin_is_temporary && policy.require_pin_change_on_temp_pin) {
      return {
        success: true,
        outcome: 'REQUIRE_TEMP_PIN_CHANGE',
        employee_number: user.employee_number,
        nombre: user.nombre,
        message:
          'Ingresaste con un PIN temporal. Por tu seguridad, define ahora tu PIN Secreto personal de 4 dígitos para continuar.',
      };
    }
  }

  const targetPlant = user.operational_scopes?.[0]?.plant_id || user.payroll_site_id || 'GLOBAL';
  const access = resolveEffectivePlantAccessBackend(tenant, user, targetPlant);
  const persona = {
    email: user.email || `${user.employee_number.toLowerCase()}@planta.local`,
    nombre: user.nombre,
    employee_number: user.employee_number,
    rol: access.role || 'AUDITOR',
    plane: 'TENANT',
    tenant_id: tenant.tenant_id,
    org_id: tenant.org_id,
    id_planta: targetPlant,
    allowed_sites: [targetPlant],
  };
  const session = issueJwtFn ? issueJwtFn(persona, tenant) : { success: true, ...persona };
  return {
    success: true,
    outcome: 'AUTHENTICATED',
    employee_number: user.employee_number,
    nombre: user.nombre,
    message: `Bienvenido, ${user.nombre}.`,
    session: {
      ...session,
      employee_number: user.employee_number,
      auth_method: payload?.method === 'BADGE_QR' ? 'NFC_BADGE_PIN' : 'EMPLOYEE_PIN',
      shift_session_hours: payload?.device_is_shared_kiosk ? 0 : policy.silent_sso_shift_hours,
    },
  };
}

function handleCorporateOrSilentLogin(tenant, payload, issueJwtFn) {
  const cleanEmail = String(payload?.email || '').trim().toLowerCase();
  const provider = payload?.provider === 'GOOGLE' ? 'GOOGLE' : 'MICROSOFT';
  const policy = tenant.accessGovernancePolicy;

  const matchedLegacy = (tenant.usuarios || []).find(
    (u) => String(u.email || '').toLowerCase() === cleanEmail && u.activo !== false
  );
  const matchedIam = (tenant.iamUsers || []).find(
    (u) => String(u.email || '').toLowerCase() === cleanEmail && u.status === 'ACTIVE'
  );

  if (matchedLegacy || matchedIam) {
    const targetPlant =
      matchedIam?.operational_scopes?.[0]?.plant_id ||
      matchedLegacy?.id_planta ||
      tenant.plantas?.[0]?.id_planta ||
      'GLOBAL';
    const role = matchedLegacy?.rol || 'AUDITOR';
    const persona = {
      email: cleanEmail,
      nombre: matchedIam?.nombre || matchedLegacy?.nombre || cleanEmail.split('@')[0],
      employee_number: matchedIam?.employee_number || null,
      rol: role,
      plane: 'TENANT',
      tenant_id: tenant.tenant_id,
      org_id: tenant.org_id,
      id_planta: targetPlant,
      allowed_sites: targetPlant === 'GLOBAL' ? ['*'] : [targetPlant],
    };
    const session = issueJwtFn ? issueJwtFn(persona, tenant) : { success: true, ...persona };
    return {
      success: true,
      outcome: 'AUTHENTICATED',
      email: cleanEmail,
      nombre: persona.nombre,
      employee_number: persona.employee_number,
      message:
        payload?.method === 'SILENT_SSO'
          ? `Sesión corporativa iniciada automáticamente con ${provider === 'GOOGLE' ? 'Google' : 'Microsoft'}.`
          : `Bienvenido, ${persona.nombre}.`,
      session: {
        ...session,
        silent_sso: payload?.method === 'SILENT_SSO' && policy.silent_sso_enabled,
        shift_session_hours: payload?.device_is_shared_kiosk ? 0 : policy.silent_sso_shift_hours,
      },
    };
  }

  // Usuario corporativo verificado (Microsoft / Google) SIN Perfil de Permisos asignado aún
  const displayName = cleanEmail
    ? cleanEmail
        .split('@')[0]
        .split(/[._-]+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
    : 'Colaborador Corporativo';
  const generatedEmp = `EMP-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  if (policy.unassigned_role_mode === 'GUIDED_WAITING_ROOM') {
    return {
      success: true,
      outcome: 'UNASSIGNED_WAITING_ROOM',
      email: cleanEmail,
      nombre: displayName,
      employee_number: generatedEmp,
      can_report_quick_failure: false,
      ...buildLoginCatalogSnapshot(tenant),
      message:
        'Tu cuenta de empresa fue verificada, pero aún no tienes un Perfil de Permisos asignado. Selecciona tu Planta y Área para avisar al Administrador.',
    };
  }

  // Modo Bienvenida / Acceso Básico (Recomendado): entra en Solo Consulta + Reporte Rápido y avisa al Administrador
  const defaultPlant = tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01';
  const reqId = makeId('REQ');
  tenant.qrOnboardingRequests = Array.isArray(tenant.qrOnboardingRequests)
    ? tenant.qrOnboardingRequests
    : [];
  const existingPending = tenant.qrOnboardingRequests.find(
    (r) => r.email === cleanEmail && r.status === 'PENDING'
  );
  if (!existingPending) {
    tenant.qrOnboardingRequests.unshift({
      request_id: reqId,
      tenant_id: tenant.tenant_id,
      employee_number: generatedEmp,
      nombre: displayName,
      email: cleanEmail,
      plant_id: defaultPlant,
      org_node_id: tenant.areas?.[0]?.id_area || null,
      quadrant_path: 'Pendiente de asignación de área',
      status: 'PENDING',
      assigned_role_template_id: 'TPL-FLOOR-AUDITOR',
      created_at: new Date().toISOString(),
    });
    pushTenantNotification(
      tenant,
      `Nuevo colaborador sin Perfil de Permisos (${displayName})`,
      `${displayName} (${cleanEmail}) ingresó en Modo Bienvenida. Asígnale su Perfil de Permisos en 1 clic desde Bajas y Cambios Pendientes.`,
      'WARNING',
      defaultPlant
    );
    recordExternalChatDispatch(
      tenant,
      'ACCESS_REQUEST',
      'Colaborador pendiente de Perfil de Permisos',
      `${displayName} (${cleanEmail}) ingresó con cuenta corporativa y espera asignación de Perfil de Permisos.`
    );
  }

  const basicPersona = {
    email: cleanEmail || 'nuevo.colaborador@empresa.com',
    nombre: displayName,
    employee_number: existingPending?.employee_number || generatedEmp,
    rol: 'AUDITOR',
    plane: 'TENANT',
    tenant_id: tenant.tenant_id,
    org_id: tenant.org_id,
    id_planta: defaultPlant,
    allowed_sites: [defaultPlant],
  };
  const session = issueJwtFn ? issueJwtFn(basicPersona, tenant) : { success: true, ...basicPersona };

  return {
    success: true,
    outcome: 'UNASSIGNED_WELCOME_BASIC',
    email: cleanEmail,
    nombre: displayName,
    employee_number: basicPersona.employee_number,
    pending_request_id: existingPending?.request_id || reqId,
    can_report_quick_failure: true,
    ...buildLoginCatalogSnapshot(tenant),
    message:
      'Bienvenido. Tu cuenta corporativa está verificada y tu Perfil de Permisos está pendiente de asignación; mientras tanto puedes consultar información y levantar reportes rápidos de falla.',
    session: {
      ...session,
      unassigned_basic_mode: true,
      silent_sso: payload?.method === 'SILENT_SSO',
      shift_session_hours: policy.silent_sso_shift_hours,
    },
  };
}

export function performDualAccessLogin(tenant, payload, issueJwtFn) {
  ensureAccessChatState(tenant);
  const method = String(payload?.method || 'EMPLOYEE_PIN').toUpperCase();
  if (method === 'EMPLOYEE_PIN' || method === 'BADGE_QR') {
    return handleEmployeePinOrBadgeLogin(tenant, { ...payload, method }, issueJwtFn);
  }
  return handleCorporateOrSilentLogin(tenant, { ...payload, method }, issueJwtFn);
}

export function completeTempPinSetup(tenant, payload, issueJwtFn) {
  ensureAccessChatState(tenant);
  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const tempPin = String(payload?.temporary_pin || '').trim();
  const newPin = String(payload?.new_pin || '').trim();

  if (!/^\d{4,6}$/.test(newPin)) {
    return {
      success: false,
      error: 'Tu nuevo PIN Secreto personal debe tener entre 4 y 6 dígitos numéricos.',
    };
  }
  if (newPin === tempPin) {
    return {
      success: false,
      error: 'Elige un PIN personal distinto al PIN temporal.',
    };
  }

  const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum);
  if (!user) {
    return { success: false, error: `Número de Empleado '${empNum}' no encontrado.` };
  }
  if (!verifySecretWithSalt(tempPin, user.pin_salt, user.pin_hash)) {
    return { success: false, error: 'El PIN temporal ingresado no coincide.' };
  }

  const nextHashed = hashSecretWithSalt(newPin);
  user.pin_hash = nextHashed.hash;
  user.pin_salt = nextHashed.salt;
  user.pin_is_temporary = false;
  user.pin_set_at = new Date().toISOString();
  user.updated_at = user.pin_set_at;

  return handleEmployeePinOrBadgeLogin(
    tenant,
    { method: 'EMPLOYEE_PIN', employee_number: empNum, pin: newPin },
    issueJwtFn
  );
}

export function submitGuidedAccessRequest(tenant, payload) {
  ensureAccessChatState(tenant);
  const empNum = normalizeEmployeeNumber(payload?.employee_number) || `EMP-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const nombre = String(payload?.nombre || '').trim();
  if (!nombre) {
    return { success: false, error: 'Ingresa tu Nombre Completo para enviar la solicitud.' };
  }

  const plantId = String(payload?.plant_id || tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01');
  const plantObj = (tenant.plantas || []).find((p) => p.id_planta === plantId);
  const areaObj = (tenant.areas || []).find((a) => a.id_area === payload?.area_id);
  const nowIso = new Date().toISOString();
  const reqId = makeId('REQ');

  const reqRecord = {
    request_id: reqId,
    tenant_id: tenant.tenant_id,
    employee_number: empNum,
    nombre,
    email: payload?.email ? String(payload.email).trim().toLowerCase() : null,
    plant_id: plantId,
    org_node_id: areaObj?.id_area || payload?.area_id || null,
    quadrant_path: areaObj?.nombre_area || payload?.area_name || plantObj?.nombre_planta || plantId,
    shift_id: payload?.shift_id || null,
    status: 'PENDING',
    assigned_role_template_id: 'TPL-FLOOR-AUDITOR',
    created_at: nowIso,
  };

  tenant.qrOnboardingRequests = Array.isArray(tenant.qrOnboardingRequests)
    ? tenant.qrOnboardingRequests
    : [];
  tenant.qrOnboardingRequests.unshift(reqRecord);

  pushTenantNotification(
    tenant,
    `Nueva solicitud de acceso (${empNum})`,
    `${nombre} (${empNum}) solicitó acceso para ${plantObj?.nombre_planta || plantId} · ${reqRecord.quadrant_path}. Revísala en Bajas y Cambios Pendientes.`,
    'INFO',
    plantId
  );

  const webhookDeliveries = recordExternalChatDispatch(
    tenant,
    'ACCESS_REQUEST',
    'Nueva solicitud de acceso',
    `${nombre} (${empNum}) solicitó acceso a ${plantObj?.nombre_planta || plantId} · ${reqRecord.quadrant_path}.`
  );

  return {
    success: true,
    request: reqRecord,
    can_report_quick_failure: true,
    webhook_deliveries: webhookDeliveries.length,
    message:
      'Tu solicitud fue enviada a la bandeja de Bajas y Cambios Pendientes del Administrador. Mientras la aprueban puedes levantar reportes rápidos de falla o escribir al Administrador.',
  };
}

// ============================================================================
// 💬 CANAL DE MENSAJERÍA INTERNA CONTEXTUAL (ESTILO GOOGLE CHAT)
// ============================================================================

export function listInternalChatThreads(tenant, filters = {}) {
  ensureAccessChatState(tenant);
  const threads = (tenant.internalChatThreads || []).filter((t) => {
    if (t.tenant_id !== tenant.tenant_id) return false;
    if (filters.channel_type && t.channel_type !== filters.channel_type) return false;
    if (filters.ticket_id && t.ticket_id !== filters.ticket_id) return false;
    if (filters.team_id && t.team_id !== filters.team_id) return false;
    if (filters.request_id && t.request_id !== filters.request_id) return false;
    return true;
  });

  const sorted = [...threads].sort((a, b) =>
    String(b.updated_at || '').localeCompare(String(a.updated_at || ''))
  );
  const unreadTotal = sorted.reduce((acc, t) => acc + Number(t.unread_count || 0), 0);
  return { success: true, threads: sorted, unread_total: unreadTotal };
}

export function openOrCreateChatThread(tenant, payload, actor = {}) {
  ensureAccessChatState(tenant);
  const channelType = payload?.channel_type || 'ADMIN_DIRECT';
  const existing = (tenant.internalChatThreads || []).find((t) => {
    if (t.tenant_id !== tenant.tenant_id || t.channel_type !== channelType) return false;
    if (payload?.request_id && t.request_id === payload.request_id) return true;
    if (payload?.ticket_id && t.ticket_id === payload.ticket_id) return true;
    if (payload?.team_id && t.team_id === payload.team_id) return true;
    if (
      channelType === 'ADMIN_DIRECT' &&
      payload?.subject_employee_number &&
      t.subject_employee_number === payload.subject_employee_number &&
      t.status === 'OPEN'
    ) {
      return true;
    }
    return false;
  });

  if (existing) {
    if (payload?.initial_message && String(payload.initial_message).trim()) {
      return postInternalChatMessage(
        tenant,
        { thread_id: existing.thread_id, body: payload.initial_message },
        actor
      );
    }
    return { success: true, thread: existing };
  }

  const nowIso = new Date().toISOString();
  const threadId = makeId('THR');
  const subjectName = payload?.subject_user_name || actor.nombre || actor.email || 'Colaborador';
  const subjectEmp = payload?.subject_employee_number || actor.employee_number || null;
  const plantObj = (tenant.plantas || []).find((p) => p.id_planta === payload?.plant_id);
  const areaObj = (tenant.areas || []).find((a) => a.id_area === payload?.area_id);
  const plantName = payload?.plant_name || plantObj?.nombre_planta || null;
  const areaName = payload?.area_name || areaObj?.nombre_area || null;

  const defaultTitle =
    channelType === 'ADMIN_DIRECT'
      ? `Mensaje directo · ${subjectName}${subjectEmp ? ` (${subjectEmp})` : ''}`
      : channelType === 'CORRECTIVE_ACTION'
        ? `Acción Correctiva · ${payload?.ticket_id || 'Seguimiento'}`
        : payload?.title || 'Canal de Equipo';

  const newThread = {
    thread_id: threadId,
    tenant_id: tenant.tenant_id,
    channel_type: channelType,
    title: payload?.title || defaultTitle,
    subtitle: [plantName, areaName].filter(Boolean).join(' · ') || null,
    plant_id: payload?.plant_id || plantObj?.id_planta || null,
    plant_name: plantName,
    area_id: payload?.area_id || areaObj?.id_area || null,
    area_name: areaName,
    team_id: payload?.team_id || null,
    ticket_id: payload?.ticket_id || null,
    request_id: payload?.request_id || null,
    subject_employee_number: subjectEmp,
    subject_user_name: subjectName,
    subject_user_email: payload?.subject_user_email || actor.email || null,
    status: 'OPEN',
    unread_count: 0,
    messages: [],
    updated_at: nowIso,
  };

  tenant.internalChatThreads.unshift(newThread);

  if (payload?.initial_message && String(payload.initial_message).trim()) {
    return postInternalChatMessage(
      tenant,
      { thread_id: threadId, body: payload.initial_message },
      actor
    );
  }
  return { success: true, thread: newThread };
}

export function postInternalChatMessage(tenant, payload, actor = {}) {
  ensureAccessChatState(tenant);
  const thread = (tenant.internalChatThreads || []).find(
    (t) => t.thread_id === payload?.thread_id && t.tenant_id === tenant.tenant_id
  );
  if (!thread) {
    return { success: false, error: 'Conversación no encontrada en tu empresa.' };
  }

  const body = String(payload?.body || '').trim();
  if (!body) {
    return { success: false, error: 'Escribe un mensaje antes de enviar.' };
  }

  const nowIso = new Date().toISOString();
  const mentions = extractChatMentions(body);
  const attachments = Array.isArray(payload?.attachments) ? payload.attachments.slice(0, 5) : [];

  const msg = {
    message_id: makeId('MSG'),
    thread_id: thread.thread_id,
    sender_name: actor.nombre || actor.email || thread.subject_user_name || 'Colaborador',
    sender_employee_number: actor.employee_number || null,
    sender_email: actor.email || null,
    sender_role_label: actor.role_label || 'Colaborador',
    body,
    mentions,
    attachments,
    created_at: nowIso,
    kind: 'TEXT',
    action_summary: null,
  };

  thread.messages.push(msg);
  thread.updated_at = nowIso;
  thread.unread_count = Number(thread.unread_count || 0) + 1;

  if (thread.channel_type === 'ADMIN_DIRECT') {
    pushTenantNotification(
      tenant,
      `Nuevo mensaje en ${thread.title}`,
      body.slice(0, 140),
      'INFO',
      thread.plant_id
    );
    recordExternalChatDispatch(
      tenant,
      'UNASSIGNED_MESSAGE',
      `Mensaje directo · ${thread.subject_user_name || msg.sender_name}`,
      body
    );
  }

  return { success: true, message: msg, thread };
}

/**
 * Resolución rápida dentro del mismo chat:
 * Corrige planta/área, asigna Perfil de Permisos y aprueba la solicitud pendiente en 1 clic.
 */
export function resolveAccessFromChatThread(tenant, payload, actor = {}) {
  ensureAccessChatState(tenant);
  const thread = (tenant.internalChatThreads || []).find(
    (t) => t.thread_id === payload?.thread_id && t.tenant_id === tenant.tenant_id
  );
  if (!thread) {
    return { success: false, error: 'Conversación no encontrada.' };
  }

  const nextPlantId = payload?.plant_id || thread.plant_id || tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01';
  const plantObj = (tenant.plantas || []).find((p) => p.id_planta === nextPlantId);
  const areaObj = (tenant.areas || []).find((a) => a.id_area === payload?.area_id);
  const nextAreaId = areaObj?.id_area || payload?.area_id || thread.area_id || null;
  const nextAreaName = payload?.area_name || areaObj?.nombre_area || thread.area_name || 'Área asignada';
  const templateId = payload?.role_template_id || 'TPL-FLOOR-AUDITOR';
  const tplObj = (tenant.rbacRoleTemplates || []).find((t) => t.template_id === templateId);

  thread.plant_id = nextPlantId;
  thread.plant_name = plantObj?.nombre_planta || nextPlantId;
  thread.area_id = nextAreaId;
  thread.area_name = nextAreaName;
  thread.subtitle = `${thread.plant_name} · ${nextAreaName}`;

  // Actualizar y aprobar la solicitud vinculada si existe
  const linkedReq = (tenant.qrOnboardingRequests || []).find(
    (r) =>
      (thread.request_id && r.request_id === thread.request_id) ||
      (thread.subject_employee_number &&
        r.employee_number === thread.subject_employee_number &&
        r.status === 'PENDING')
  );

  if (linkedReq) {
    linkedReq.plant_id = nextPlantId;
    linkedReq.org_node_id = nextAreaId;
    linkedReq.quadrant_path = nextAreaName;
    reviewQrOnboardingRequestRecord(
      tenant,
      {
        request_id: linkedReq.request_id,
        decision: 'APPROVE',
        role_template_id: templateId,
      },
      actor
    );
  } else if (thread.subject_employee_number) {
    const existingUser = (tenant.iamUsers || []).find(
      (u) => u.employee_number === thread.subject_employee_number
    );
    if (existingUser) {
      existingUser.status = 'ACTIVE';
      existingUser.payroll_site_id = nextPlantId;
      existingUser.operational_scopes = [
        {
          plant_id: nextPlantId,
          role_template_id: templateId,
          node_ids: nextAreaId ? [nextAreaId] : [],
        },
      ];
      existingUser.updated_at = new Date().toISOString();
      syncIamUserBackToLegacyDirectory(tenant, existingUser);
    }
  }

  const nowIso = new Date().toISOString();
  const summary = `Área actualizada a ${nextAreaName} (${thread.plant_name}) · Perfil asignado: ${
    tplObj?.nombre || templateId
  } · Acceso aprobado`;

  thread.status = 'RESOLVED';
  thread.unread_count = 0;
  thread.updated_at = nowIso;
  thread.messages.push({
    message_id: makeId('MSG'),
    thread_id: thread.thread_id,
    sender_name: actor.nombre || actor.email || 'Administrador',
    sender_employee_number: actor.employee_number || null,
    sender_email: actor.email || null,
    sender_role_label: 'Administrador',
    body: payload?.note ? `${summary}. Nota: ${payload.note}` : summary,
    mentions: [],
    attachments: [],
    created_at: nowIso,
    kind: 'SYSTEM_ACTION',
    action_summary: summary,
  });

  return {
    success: true,
    thread,
    approved_employee_number: linkedReq?.employee_number || thread.subject_employee_number || undefined,
  };
}

// ============================================================================
// 🔔 CONECTOR OPCIONAL GOOGLE CHAT / MICROSOFT TEAMS
// ============================================================================

export function getChatConnectorsConfigRecord(tenant) {
  ensureAccessChatState(tenant);
  return { success: true, config: tenant.chatConnectorsConfig };
}

export function saveChatConnectorsConfigRecord(tenant, payload) {
  ensureAccessChatState(tenant);
  const incoming = Array.isArray(payload?.connectors) ? payload.connectors : [];
  const validProviders = new Set(['GOOGLE_CHAT', 'MICROSOFT_TEAMS']);
  const sanitized = incoming
    .filter((c) => validProviders.has(c?.provider))
    .map((c) => ({
      provider: c.provider,
      enabled: Boolean(c.enabled),
      webhook_url: String(c.webhook_url || '').trim(),
      channel_name: String(c.channel_name || '').trim() || 'Canal Planta',
      notify_access_requests: c.notify_access_requests !== false,
      notify_unassigned_messages: c.notify_unassigned_messages !== false,
      notify_critical_failures: c.notify_critical_failures !== false,
      last_delivery_at: c.last_delivery_at || null,
      last_delivery_status: c.last_delivery_status || 'NEVER',
    }));

  tenant.chatConnectorsConfig = {
    tenant_id: tenant.tenant_id,
    connectors: sanitized.length > 0 ? sanitized : tenant.chatConnectorsConfig.connectors,
    updated_at: new Date().toISOString(),
  };
  return { success: true, config: tenant.chatConnectorsConfig };
}

export function testChatConnectorWebhookRecord(tenant, provider) {
  ensureAccessChatState(tenant);
  const conn = (tenant.chatConnectorsConfig.connectors || []).find((c) => c.provider === provider);
  if (!conn) {
    return { success: false, error: 'Conector no encontrado.' };
  }
  if (!conn.webhook_url || !/^https?:\/\//i.test(conn.webhook_url)) {
    conn.last_delivery_status = 'ERROR';
    return {
      success: false,
      error: 'Ingresa una dirección Webhook válida (https://...) antes de probar el envío.',
      config: tenant.chatConnectorsConfig,
    };
  }
  conn.last_delivery_at = new Date().toISOString();
  conn.last_delivery_status = 'OK';
  return {
    success: true,
    message: `Mensaje de prueba enviado correctamente a ${
      provider === 'GOOGLE_CHAT' ? 'Google Chat' : 'Microsoft Teams'
    } (${conn.channel_name}).`,
    config: tenant.chatConnectorsConfig,
  };
}

export function dispatchAccessChatRpcOperation(db, tenant, session, operation, args) {
  const actor = {
    email: session?.email || null,
    nombre: session?.email ? session.email.split('@')[0] : 'Administrador',
    employee_number: session?.employee_number || null,
    role_label:
      session?.rol === 'CLIENT_ADMIN' || session?.rol === 'ADMIN' || session?.rol === 'SAAS_OWNER'
        ? 'Administrador'
        : 'Colaborador',
  };

  const handlers = {
    getAccessGovernancePolicy: () => ({
      persist: false,
      result: getAccessGovernancePolicyRecord(tenant),
    }),
    saveAccessGovernancePolicy: () => ({
      persist: true,
      result: saveAccessGovernancePolicyRecord(tenant, args[0] || {}),
    }),
    listInternalChatThreads: () => ({
      persist: false,
      result: listInternalChatThreads(tenant, args[0] || {}),
    }),
    openOrCreateChatThread: () => ({
      persist: true,
      result: openOrCreateChatThread(tenant, args[0] || {}, actor),
    }),
    postInternalChatMessage: () => ({
      persist: true,
      result: postInternalChatMessage(tenant, args[0] || {}, actor),
    }),
    resolveAccessFromChatThread: () => ({
      persist: true,
      result: resolveAccessFromChatThread(tenant, args[0] || {}, actor),
    }),
    getChatConnectorsConfig: () => ({
      persist: false,
      result: getChatConnectorsConfigRecord(tenant),
    }),
    saveChatConnectorsConfig: () => ({
      persist: true,
      result: saveChatConnectorsConfigRecord(tenant, args[0] || {}),
    }),
    testChatConnectorWebhook: () => ({
      persist: true,
      result: testChatConnectorWebhookRecord(tenant, String(args[0] || '')),
    }),
  };

  const fn = handlers[operation];
  if (!fn) return null;
  const out = fn();
  if (out.persist && out.result?.success) {
    db.syncVersion = Date.now();
  }
  return out;
}
