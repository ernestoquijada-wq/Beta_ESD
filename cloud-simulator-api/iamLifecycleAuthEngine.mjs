import crypto from 'node:crypto';
import {
  buildIamOrgWorkspaceOverview,
  commitBulkUsersImportRecord,
  computeTotpCode,
  deleteRbacRoleTemplateRecord,
  deleteTenantWorkTeamRecord,
  ensureTenantIamOrgState,
  generateBase32TotpSecret,
  hashSecretWithSalt,
  normalizeEmployeeNumber,
  previewBulkUsersImportRecord,
  recordIamRevision,
  resolveEffectivePlantAccessBackend,
  sanitizeIamUserForClient,
  saveRbacRoleTemplateRecord,
  saveTenantIamUserRecord,
  saveTenantTopologySchemaRecord,
  saveTenantWorkTeamRecord,
  syncIamUserBackToLegacyDirectory,
  syncPayrollSiteFromExternalIdp,
  verifySecretWithSalt,
  verifyTotpCode,
} from './iamOrgCoreEngine.mjs';

/**
 * ============================================================================
 * 🛡️ IAM LIFECYCLE, QR SMART ONBOARDING GATE, ROTATIONS & ANTI-SPOOFING ENGINE
 * ============================================================================
 */

function pushGovernanceNotice(tenant, title, message, severity = 'INFO', plantId = null) {
  tenant.notificaciones = Array.isArray(tenant.notificaciones) ? tenant.notificaciones : [];
  tenant.notificaciones.unshift({
    id_notificacion: `NOT-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    tenant_id: tenant.tenant_id,
    id_planta: plantId || tenant.plantas?.[0]?.id_planta || 'GLOBAL',
    tipo: 'IAM_GOVERNANCE',
    severidad: severity,
    titulo: title,
    mensaje: message,
    leida: false,
    fecha_creacion: new Date().toISOString(),
  });
}

// ============================================================================
// 1. QR SMART ONBOARDING GATE CONFIGURABLE & ENLACES DE AUTO-REGISTRO
// ============================================================================

export function saveQrOnboardingGatePolicyRecord(tenant, payload) {
  const prev = tenant.qrOnboardingGatePolicy || {};
  const validModes = ['PRELOADED_PADRON_SSO', 'FLOOR_SELF_REGISTER_APPROVAL', 'CLOSED_PLANT_AUTHORIZED_ONLY'];
  const nextMode = validModes.includes(payload?.mode) ? payload.mode : prev.mode || 'PRELOADED_PADRON_SSO';
  const next = {
    tenant_id: tenant.tenant_id,
    mode: nextMode,
    allow_pin_self_setup_first_access:
      payload?.allow_pin_self_setup_first_access ?? prev.allow_pin_self_setup_first_access ?? true,
    allow_pending_triaje_only: payload?.allow_pending_triaje_only ?? prev.allow_pending_triaje_only ?? true,
    default_pending_shift_id: payload?.default_pending_shift_id ?? prev.default_pending_shift_id ?? null,
    default_pending_team_id: payload?.default_pending_team_id ?? prev.default_pending_team_id ?? null,
    notify_quadrant_supervisor_on_block:
      payload?.notify_quadrant_supervisor_on_block ?? prev.notify_quadrant_supervisor_on_block ?? true,
    kiosk_inactivity_lock_seconds: Math.max(
      15,
      Math.min(600, Number(payload?.kiosk_inactivity_lock_seconds ?? prev.kiosk_inactivity_lock_seconds ?? 45))
    ),
    auto_lock_after_audit: payload?.auto_lock_after_audit ?? prev.auto_lock_after_audit ?? true,
    max_pin_attempts: Math.max(2, Math.min(10, Number(payload?.max_pin_attempts ?? prev.max_pin_attempts ?? 3))),
    pin_lockout_minutes: Math.max(1, Math.min(120, Number(payload?.pin_lockout_minutes ?? prev.pin_lockout_minutes ?? 15))),
    updated_at: new Date().toISOString(),
  };
  tenant.qrOnboardingGatePolicy = next;
  return { success: true, qr_gate_policy: next };
}

export function createSelfRegistrationLinkRecord(tenant, payload) {
  tenant.selfRegistrationLinks = Array.isArray(tenant.selfRegistrationLinks) ? tenant.selfRegistrationLinks : [];
  const plantId = String(payload?.plant_id || tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01').trim();
  const token = `REG-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const days = Math.max(1, Math.min(365, Number(payload?.expires_in_days || 30)));
  const rec = {
    link_id: `LNK-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    tenant_id: tenant.tenant_id,
    token,
    label: String(payload?.label || `Auto-Registro ${plantId}`).trim(),
    plant_id: plantId,
    org_node_id: payload?.org_node_id || null,
    shift_id: payload?.shift_id || null,
    work_team_id: payload?.work_team_id || null,
    default_role_template_id: payload?.default_role_template_id || 'TPL-FLOOR-AUDITOR',
    expires_at: new Date(Date.now() + days * 86_400_000).toISOString(),
    activo: true,
    usage_count: 0,
    created_at: new Date().toISOString(),
  };
  tenant.selfRegistrationLinks.unshift(rec);
  return { success: true, link: rec, self_registration_links: tenant.selfRegistrationLinks };
}

export function toggleSelfRegistrationLinkRecord(tenant, linkId, activo) {
  const link = (tenant.selfRegistrationLinks || []).find((l) => l.link_id === linkId);
  if (!link) return { success: false, error: 'Enlace de auto-registro no encontrado.' };
  link.activo = Boolean(activo);
  return { success: true, link, self_registration_links: tenant.selfRegistrationLinks };
}

/**
 * Evalúa el QR Smart Onboarding Gate cuando un usuario escanea un activo sin sesión.
 * Nunca expone auditorías, SOPs ni datos sensibles del activo.
 */
export function evaluateQrSmartOnboardingGate(tenant, asset, rawEmployeeNumber, options = {}) {
  const policy = tenant.qrOnboardingGatePolicy || { mode: 'PRELOADED_PADRON_SSO' };
  const empNum = normalizeEmployeeNumber(rawEmployeeNumber);
  const plantObj = (tenant.plantas || []).find((p) => p.id_planta === asset.id_planta);
  const context = {
    tenant_id: tenant.tenant_id,
    plant_id: asset.id_planta,
    plant_name: plantObj?.nombre_planta || asset.id_planta,
    org_node_id: asset.org_node_id || null,
    quadrant_path: asset.org_node_path || asset.nombre_area || null,
    asset_id: asset.id_activo,
    asset_description: asset.descripcion,
  };

  const user = empNum ? (tenant.iamUsers || []).find((u) => u.employee_number === empNum) : null;
  const existingReq = empNum
    ? (tenant.qrOnboardingRequests || []).find((r) => r.employee_number === empNum && r.status === 'PENDING')
    : null;

  // Usuario activo ya en padrón
  if (user && user.status === 'ACTIVE') {
    const access = resolveEffectivePlantAccessBackend(tenant, user, asset.id_planta);
    if (!access.allowed) {
      let supervisorNotified = false;
      if (policy.notify_quadrant_supervisor_on_block && options.notifySupervisor !== false) {
        pushGovernanceNotice(
          tenant,
          `Acceso QR restringido en ${context.plant_name}`,
          `El empleado ${empNum} (${user.nombre}) escaneó ${asset.id_activo} pero tiene restricción explícita (${access.source}) en esta planta.`,
          'WARNING',
          asset.id_planta
        );
        supervisorNotified = true;
      }
      return {
        success: true,
        gate_mode: policy.mode,
        action: 'BLOCKED_NOTIFY_SUPERVISOR',
        context,
        employee_found: true,
        employee_status: user.status,
        can_sign_official: false,
        can_submit_triaje: false,
        supervisor_notified: supervisorNotified,
        message: 'No tienes permiso operativo asignado para esta planta. Se notificó al supervisor del cuadrante.',
      };
    }

    if (!user.pin_hash && policy.allow_pin_self_setup_first_access !== false) {
      return {
        success: true,
        gate_mode: policy.mode,
        action: 'PROMPT_FIRST_ACCESS_PIN_SETUP',
        context,
        employee_found: true,
        employee_status: user.status,
        can_sign_official: access.can_sign_official,
        can_submit_triaje: true,
        message: `Bienvenido ${user.nombre}. Es tu primer acceso: configura tu PIN personal secreto para ingresar directo a la auditoría de ${asset.id_activo}.`,
      };
    }

    return {
      success: true,
      gate_mode: policy.mode,
      action: 'PROMPT_PIN_VERIFY',
      context,
      employee_found: true,
      employee_status: user.status,
      can_sign_official: access.can_sign_official,
      can_submit_triaje: true,
      message: `Hola ${user.nombre}. Ingresa tu PIN personal para iniciar la auditoría de ${asset.id_activo} sin perder el contexto.`,
    };
  }

  // Usuario con solicitud pendiente de aprobación
  if (existingReq || user?.status === 'PENDING_APPROVAL') {
    return {
      success: true,
      gate_mode: policy.mode,
      action: 'PENDING_APPROVAL_TRIAJE_ONLY',
      context,
      employee_found: Boolean(user),
      employee_status: 'PENDING_APPROVAL',
      can_sign_official: false,
      can_submit_triaje: policy.allow_pending_triaje_only !== false,
      message:
        'Tu solicitud de alta está en la Bandeja de Aprobación del Supervisor. Puedes levantar reportes de triaje mientras te asignan tu Plantilla RBAC (cierres y firmas oficiales bloqueados).',
    };
  }

  // Usuario nuevo / desconocido según el Modo configurado por el Tenant Admin
  if (policy.mode === 'FLOOR_SELF_REGISTER_APPROVAL') {
    return {
      success: true,
      gate_mode: policy.mode,
      action: 'ALLOW_SELF_REGISTRATION',
      context,
      employee_found: false,
      employee_status: null,
      can_sign_official: false,
      can_submit_triaje: policy.allow_pending_triaje_only !== false,
      message: `Número de empleado '${empNum || 'nuevo'}' no registrado. Completa tu solicitud rápida pre-llenada para ${context.plant_name} (${context.quadrant_path || 'Cuadrante'}).`,
    };
  }

  // Modo 3 (Planta Cerrada) o Modo 1 con usuario no pre-cargado en padrón
  let supervisorNotified = false;
  if (policy.notify_quadrant_supervisor_on_block && empNum) {
    pushGovernanceNotice(
      tenant,
      `Solicitud de acceso en Planta Cerrada (${asset.id_activo})`,
      `El colaborador con ID '${empNum}' escaneó el activo ${asset.id_activo} (${context.quadrant_path || context.plant_name}) pero no figura en el padrón autorizado.`,
      'WARNING',
      asset.id_planta
    );
    supervisorNotified = true;
  }

  return {
    success: true,
    gate_mode: policy.mode,
    action: 'BLOCKED_NOTIFY_SUPERVISOR',
    context,
    employee_found: false,
    employee_status: null,
    can_sign_official: false,
    can_submit_triaje: false,
    supervisor_notified: supervisorNotified,
    message:
      policy.mode === 'CLOSED_PLANT_AUTHORIZED_ONLY'
        ? 'Acceso restringido (Planta Cerrada · Solo Padrón Autorizado). Puedes notificar al supervisor del cuadrante con tu Número de Empleado.'
        : 'Tu Número de Empleado no se encuentra pre-cargado en el padrón corporativo. Contacta al supervisor o administrador de planta.',
  };
}

export function setupFirstAccessPinFromQrGate(tenant, payload) {
  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const pin = String(payload?.pin || '').trim();
  if (!empNum || !/^\d{4,8}$/.test(pin)) {
    return { success: false, error: 'Ingresa un Número de Empleado válido y un PIN numérico de 4 a 8 dígitos.' };
  }
  const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum && u.status === 'ACTIVE');
  if (!user) return { success: false, error: 'Colaborador no encontrado o inactivo en el padrón.' };
  if (user.pin_hash && !payload?.allow_reset) {
    return { success: false, error: 'Este colaborador ya cuenta con un PIN configurado.' };
  }
  const hashed = hashSecretWithSalt(pin);
  user.pin_hash = hashed.hash;
  user.pin_salt = hashed.salt;
  user.pin_set_at = new Date().toISOString();
  user.failed_pin_attempts = 0;
  user.pin_locked_until = null;
  if (payload?.enable_totp && !user.totp_secret) {
    user.totp_secret = generateBase32TotpSecret();
    user.totp_enabled = true;
  }
  user.updated_at = new Date().toISOString();
  return {
    success: true,
    employee_number: empNum,
    totp_secret: payload?.enable_totp ? user.totp_secret : undefined,
    user: sanitizeIamUserForClient(user),
  };
}

export function submitQrOnboardingRegistration(tenant, payload) {
  const policy = tenant.qrOnboardingGatePolicy || { mode: 'PRELOADED_PADRON_SSO' };
  const inviteToken = String(payload?.invite_token || '').trim();
  const matchedLink = inviteToken
    ? (tenant.selfRegistrationLinks || []).find(
        (l) => l.token === inviteToken && l.activo && (!l.expires_at || new Date(l.expires_at).getTime() > Date.now())
      )
    : null;

  if (!matchedLink && policy.mode !== 'FLOOR_SELF_REGISTER_APPROVAL') {
    return {
      success: false,
      code: 'SELF_REGISTRATION_DISABLED',
      error: 'La política actual de la planta no permite auto-registro por QR de activo.',
    };
  }

  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const nombre = String(payload?.nombre || '').trim();
  if (!empNum || !nombre) {
    return { success: false, error: 'Número de Empleado y Nombre Completo son obligatorios.' };
  }

  const plantId = String(matchedLink?.plant_id || payload?.plant_id || tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01').trim();
  const nowIso = new Date().toISOString();
  const reqId = `ONB-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const reqRec = {
    request_id: reqId,
    tenant_id: tenant.tenant_id,
    employee_number: empNum,
    nombre,
    email: payload?.email ? String(payload.email).trim().toLowerCase() : null,
    plant_id: plantId,
    org_node_id: matchedLink?.org_node_id || payload?.org_node_id || null,
    asset_id: payload?.asset_id || null,
    shift_id: matchedLink?.shift_id || payload?.shift_id || policy.default_pending_shift_id || null,
    work_team_id: matchedLink?.work_team_id || payload?.work_team_id || policy.default_pending_team_id || null,
    source: matchedLink ? 'SELF_REGISTER_LINK' : 'QR_ASSET_SCAN',
    status: 'PENDING',
    assigned_role_template_id: matchedLink?.default_role_template_id || null,
    can_triaje_while_pending: policy.allow_pending_triaje_only !== false,
    can_sign_official: false,
    reviewed_by: null,
    reviewed_at: null,
    rejection_reason: null,
    created_at: nowIso,
  };

  tenant.qrOnboardingRequests = Array.isArray(tenant.qrOnboardingRequests) ? tenant.qrOnboardingRequests : [];
  tenant.qrOnboardingRequests.unshift(reqRec);
  if (matchedLink) matchedLink.usage_count = Number(matchedLink.usage_count || 0) + 1;

  // Registrar colaborador en estado PENDING_APPROVAL (sin firmas oficiales hasta aprobación)
  if (!(tenant.iamUsers || []).some((u) => u.employee_number === empNum)) {
    const initialPin = payload?.pin && /^\d{4,8}$/.test(String(payload.pin)) ? hashSecretWithSalt(String(payload.pin)) : null;
    tenant.iamUsers.push({
      employee_number: empNum,
      tenant_id: tenant.tenant_id,
      nombre,
      email: reqRec.email,
      phone: null,
      badge_nfc_uid: `NFC-${empNum}`,
      badge_qr_code: `QR-${empNum}`,
      payroll_site_id: plantId,
      payroll_cost_center: null,
      operational_scopes: [],
      work_team_id: reqRec.work_team_id,
      base_shift_id: reqRec.shift_id,
      status: 'PENDING_APPROVAL',
      offboarding_reason: null,
      offboarded_at: null,
      handover_target_employee_number: null,
      pin_hash: initialPin?.hash || null,
      pin_salt: initialPin?.salt || null,
      pin_set_at: initialPin ? nowIso : null,
      failed_pin_attempts: 0,
      pin_locked_until: null,
      password_hash: null,
      password_salt: null,
      totp_secret: null,
      totp_enabled: false,
      passkey_enrolled: false,
      onboarding_token: null,
      onboarding_token_expires_at: null,
      sso_provider: null,
      sso_groups: [],
      last_sso_sync_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    });
  }

  pushGovernanceNotice(
    tenant,
    `Nueva solicitud de alta QR (${empNum})`,
    `${nombre} (${empNum}) solicitó acceso desde ${reqRec.asset_id || plantId}. Aprueba en 1 clic asignando su Plantilla RBAC.`,
    'INFO',
    plantId
  );

  return { success: true, request: reqRec };
}

export function reviewQrOnboardingRequestRecord(tenant, payload, actor = {}) {
  const req = (tenant.qrOnboardingRequests || []).find((r) => r.request_id === payload?.request_id);
  if (!req) return { success: false, error: 'Solicitud de onboarding QR no encontrada.' };
  const decision = String(payload?.decision || '').toUpperCase();
  const nowIso = new Date().toISOString();

  if (decision === 'REJECT') {
    req.status = 'REJECTED';
    req.reviewed_by = actor.email || 'admin';
    req.reviewed_at = nowIso;
    req.rejection_reason = String(payload?.rejection_reason || 'Rechazado por administrador').trim();
    const user = (tenant.iamUsers || []).find((u) => u.employee_number === req.employee_number);
    if (user && user.status === 'PENDING_APPROVAL') {
      user.status = 'SUSPENDED';
      user.updated_at = nowIso;
    }
    return { success: true, request: req };
  }

  const tplId = String(payload?.role_template_id || req.assigned_role_template_id || 'TPL-FLOOR-AUDITOR').trim();
  const tpl = (tenant.rbacRoleTemplates || []).find((t) => t.template_id === tplId) || tenant.rbacRoleTemplates[0];
  req.status = 'APPROVED';
  req.assigned_role_template_id = tpl.template_id;
  req.can_sign_official = Boolean(tpl.can_sign_official);
  req.reviewed_by = actor.email || 'admin';
  req.reviewed_at = nowIso;

  const user = (tenant.iamUsers || []).find((u) => u.employee_number === req.employee_number);
  if (user) {
    user.status = 'ACTIVE';
    user.work_team_id = payload?.work_team_id || req.work_team_id || user.work_team_id;
    user.base_shift_id = payload?.shift_id || req.shift_id || user.base_shift_id;
    user.operational_scopes = [
      {
        scope_id: `SCP-${user.employee_number}-${req.plant_id}`,
        plant_id: req.plant_id,
        org_node_id: req.org_node_id || null,
        role_template_id: tpl.template_id,
        effective_role: tpl.base_role,
        source: 'QR_APPROVAL',
        override_sso: true,
        rotation_id: null,
        granted_at: nowIso,
        granted_by: actor.email || 'admin',
      },
    ];
    user.updated_at = nowIso;
    syncIamUserBackToLegacyDirectory(tenant, user);
    recordIamRevision(tenant, actor, {
      entity_type: 'IAM_USER_LIFECYCLE',
      entity_id: user.employee_number,
      entity_label: `${user.employee_number} · ${user.nombre}`,
      actor_email: actor.email || 'admin',
      actor_role: actor.rol || 'CLIENT_ADMIN',
      change_kind: 'STATUS_CHANGE',
      change_reason: `Alta QR aprobada con Plantilla RBAC ${tpl.nombre}`,
      snapshot_json: sanitizeIamUserForClient(user),
    });
  }

  return { success: true, request: req, user: user ? sanitizeIamUserForClient(user) : null };
}

// ============================================================================
// 2. POLÍTICAS DE BAJAS, HANDOVER DE TRABAJO HUÉRFANO Y APROBACIÓN SELECTIVA DIFF
// ============================================================================

export function saveTenantLifecyclePolicyRecord(tenant, payload) {
  const prev = tenant.lifecyclePolicy || {};
  const next = {
    tenant_id: tenant.tenant_id,
    offboarding_mode: payload?.offboarding_mode === 'IMMEDIATE_AUTO' ? 'IMMEDIATE_AUTO' : 'CONFIRMATION_INBOX',
    preserve_operational_scopes_on_payroll_sync:
      payload?.preserve_operational_scopes_on_payroll_sync ?? prev.preserve_operational_scopes_on_payroll_sync ?? true,
    notify_admin_on_payroll_change:
      payload?.notify_admin_on_payroll_change ?? prev.notify_admin_on_payroll_change ?? true,
    auto_handover_to_team_leader:
      payload?.auto_handover_to_team_leader ?? prev.auto_handover_to_team_leader ?? true,
    approval_required_fields: Array.isArray(payload?.approval_required_fields)
      ? payload.approval_required_fields
      : prev.approval_required_fields || ['operational_scopes', 'rbac_template', 'work_team_id'],
    offboarding_reasons: Array.isArray(payload?.offboarding_reasons) && payload.offboarding_reasons.length > 0
      ? payload.offboarding_reasons
      : prev.offboarding_reasons || [],
    updated_at: new Date().toISOString(),
  };
  tenant.lifecyclePolicy = next;
  return { success: true, lifecycle_policy: next };
}

function executeImmediateOffboardingAndHandover(tenant, user, reason, delegateEmpNum, actor) {
  const nowIso = new Date().toISOString();
  const team = (tenant.workTeams || []).find((t) => t.team_id === user.work_team_id) || tenant.workTeams?.[0] || null;
  const delegateUser = delegateEmpNum
    ? (tenant.iamUsers || []).find((u) => u.employee_number === normalizeEmployeeNumber(delegateEmpNum))
    : null;
  const leaderEmp = delegateUser?.employee_number || team?.lider_employee_number || null;
  const leaderName = delegateUser?.nombre || team?.lider_nombre || `Cola ${team?.nombre || 'Equipo EPA'}`;
  const leaderEmail = delegateUser?.email || team?.lider_email || 'lider.equipo@empresa.com';

  // 1. Contabilizar registros históricos preservados intactos (ALCOA+ inmutable)
  const matchIdentifiers = new Set(
    [user.employee_number, user.email, user.nombre]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase())
  );
  const auditsPreserved = (tenant.auditorias || []).filter(
    (a) =>
      matchIdentifiers.has(String(a.usuario || '').toLowerCase()) ||
      matchIdentifiers.has(String(a.operator_employee_number || '').toLowerCase())
  ).length;
  const closedCapasPreserved = (tenant.tickets || []).filter(
    (t) =>
      t.estado !== 'ABIERTO' &&
      (matchIdentifiers.has(String(t.asignado_a_email || '').toLowerCase()) ||
        matchIdentifiers.has(String(t.asignado_a_employee_number || '').toLowerCase()) ||
        matchIdentifiers.has(String(t.reparado_por || '').toLowerCase()))
  ).length;

  // 2. Reasignar trabajo en curso (Handover): CAPAs abiertos, auditorías pendientes y SOPs en revisión
  const reassignedOpenCapas = [];
  for (const ticket of tenant.tickets || []) {
    const isOpen = String(ticket.estado || '').toUpperCase() === 'ABIERTO';
    const ownedByUser =
      matchIdentifiers.has(String(ticket.asignado_a_email || '').toLowerCase()) ||
      matchIdentifiers.has(String(ticket.asignado_a_employee_number || '').toLowerCase()) ||
      matchIdentifiers.has(String(ticket.asignado_a_nombre || '').toLowerCase());
    if (isOpen && ownedByUser) {
      ticket.asignado_a_nombre = leaderName;
      ticket.asignado_a_email = leaderEmail;
      ticket.asignado_a_employee_number = leaderEmp;
      ticket.handover_from_employee_number = user.employee_number;
      ticket.handover_reason = reason;
      ticket.handover_at = nowIso;
      reassignedOpenCapas.push(ticket.id_ticket);
    }
  }

  const reassignedPendingAudits = [];
  for (const sch of tenant.groupAuditSchedules || []) {
    if (sch.activo && sch.work_team_id === user.work_team_id) {
      reassignedPendingAudits.push(sch.schedule_id);
    }
  }

  const reassignedSopApprovals = [];
  for (const sop of tenant.sopDocuments || []) {
    const pendingApproval = ['BORRADOR', 'EN_REVISION', 'PENDIENTE_APROBACION'].includes(
      String(sop.estado || '').toUpperCase()
    );
    const ownedSop =
      matchIdentifiers.has(String(sop.aprobador_email || '').toLowerCase()) ||
      matchIdentifiers.has(String(sop.creado_por || '').toLowerCase());
    if (pendingApproval && ownedSop) {
      sop.aprobador_email = leaderEmail;
      sop.aprobador_handover_from = user.employee_number;
      reassignedSopApprovals.push(sop.id_sop_doc || sop.codigo_documento);
    }
  }

  // 3. Marcar baja y revocar credenciales activas
  user.status = 'OFFBOARDED';
  user.offboarding_reason = reason;
  user.offboarded_at = nowIso;
  user.handover_target_employee_number = leaderEmp;
  user.onboarding_token = null;
  user.updated_at = nowIso;
  syncIamUserBackToLegacyDirectory(tenant, user);

  // 4. Registrar en UniversalRevisionLedger inmutable
  const revRecord = recordIamRevision(tenant, actor, {
    entity_type: 'IAM_USER_LIFECYCLE',
    entity_id: user.employee_number,
    entity_label: `${user.employee_number} · ${user.nombre}`,
    actor_email: actor.email || 'admin',
    actor_role: actor.rol || 'CLIENT_ADMIN',
    change_kind: 'STATUS_CHANGE',
    change_reason: `Baja (${reason}) con Handover automático hacia ${leaderName} (${reassignedOpenCapas.length} CAPAs, ${reassignedPendingAudits.length} rondas, ${reassignedSopApprovals.length} SOPs)`,
    snapshot_json: {
      ...sanitizeIamUserForClient(user),
      reassigned_open_capas: reassignedOpenCapas,
      reassigned_pending_audits: reassignedPendingAudits,
      reassigned_sop_approvals: reassignedSopApprovals,
      handover_target_leader_name: leaderName,
    },
  });

  return {
    success: true,
    mode_executed: 'IMMEDIATE_AUTO',
    employee_number: user.employee_number,
    offboarding_reason: reason,
    pending_request_id: null,
    historical_records_preserved: {
      audits_preserved: auditsPreserved,
      closed_capas_preserved: closedCapasPreserved,
    },
    handover: {
      target_team_id: team?.team_id || null,
      target_leader_employee_number: leaderEmp,
      target_leader_name: leaderName,
      reassigned_open_capas: reassignedOpenCapas,
      reassigned_pending_audits: reassignedPendingAudits,
      reassigned_sop_approvals: reassignedSopApprovals,
      revision_code: revRecord?.revision_code || null,
    },
  };
}

export function requestOrExecuteUserOffboarding(tenant, payload, actor = {}) {
  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum);
  if (!user) return { success: false, error: `Colaborador '${empNum}' no encontrado.` };

  const reason = String(payload?.reason || 'RENUNCIA_VOLUNTARIA').trim().toUpperCase();
  const forceImmediate = Boolean(payload?.force_immediate);
  const policyMode = tenant.lifecyclePolicy?.offboarding_mode || 'CONFIRMATION_INBOX';

  if (forceImmediate || policyMode === 'IMMEDIATE_AUTO') {
    return executeImmediateOffboardingAndHandover(
      tenant,
      user,
      reason,
      payload?.handover_target_employee_number,
      actor
    );
  }

  // Encolar en Bandeja de Confirmación de Baja
  const reqId = `OFF-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  tenant.pendingChangeRequests = Array.isArray(tenant.pendingChangeRequests) ? tenant.pendingChangeRequests : [];
  tenant.pendingChangeRequests.unshift({
    request_id: reqId,
    tenant_id: tenant.tenant_id,
    request_kind: 'OFFBOARDING_CONFIRMATION',
    source: payload?.source || 'MANUAL',
    employee_number: empNum,
    employee_name: user.nombre,
    offboarding_reason: reason,
    changes: [
      {
        change_id: `${reqId}-STATUS`,
        field: 'status',
        label: `Confirmación de Baja (${reason}) + Handover al Líder`,
        before_value: user.status,
        after_value: `OFFBOARDED (${reason})`,
        proposed_payload: { reason, handover_target_employee_number: payload?.handover_target_employee_number || null },
        status: 'PENDING',
        decided_by: null,
        decided_at: null,
      },
    ],
    status: 'PENDING',
    created_at: new Date().toISOString(),
    resolved_at: null,
    resolved_by: null,
  });

  return {
    success: true,
    mode_executed: 'QUEUED_CONFIRMATION',
    employee_number: empNum,
    offboarding_reason: reason,
    pending_request_id: reqId,
    historical_records_preserved: { audits_preserved: 0, closed_capas_preserved: 0 },
  };
}

/**
 * Resolución granular campo por campo de una solicitud de Diff o confirmación de baja.
 */
export function resolveSelectiveChangeRequestDiff(tenant, payload, actor = {}) {
  const req = (tenant.pendingChangeRequests || []).find((r) => r.request_id === payload?.request_id);
  if (!req) return { success: false, error: 'Solicitud de cambio/diff no encontrada.' };
  const user = (tenant.iamUsers || []).find((u) => u.employee_number === req.employee_number);
  if (!user) return { success: false, error: `Colaborador '${req.employee_number}' no encontrado.` };

  const decisions = payload?.decisions || {};
  const nowIso = new Date().toISOString();
  const approvedFields = [];
  const rejectedFields = [];
  let handoverResult = null;

  for (const ch of req.changes || []) {
    const decision = String(decisions[ch.change_id] || '').toUpperCase();
    if (decision !== 'APPROVED' && decision !== 'REJECTED') continue;
    ch.status = decision;
    ch.decided_by = actor.email || 'admin';
    ch.decided_at = nowIso;

    if (decision === 'REJECTED') {
      rejectedFields.push(ch.field);
      continue;
    }

    approvedFields.push(ch.field);
    if (req.request_kind === 'OFFBOARDING_CONFIRMATION' && ch.field === 'status') {
      const offPayload = ch.proposed_payload || {};
      handoverResult = executeImmediateOffboardingAndHandover(
        tenant,
        user,
        offPayload.reason || req.offboarding_reason || 'RENUNCIA_VOLUNTARIA',
        offPayload.handover_target_employee_number,
        actor
      );
    } else if (ch.field === 'payroll_site_id') {
      user.payroll_site_id = String(ch.proposed_payload || ch.after_value);
    } else if (ch.field === 'operational_scopes' || ch.field === 'rbac_template') {
      if (Array.isArray(ch.proposed_payload)) {
        const templates = tenant.rbacRoleTemplates || [];
        user.operational_scopes = ch.proposed_payload.map((s, idx) => {
          const tpl = templates.find((t) => t.template_id === s.role_template_id) || templates[0];
          return {
            scope_id: s.scope_id || `SCP-${user.employee_number}-${Date.now()}-${idx}`,
            plant_id: s.plant_id,
            org_node_id: s.org_node_id || null,
            role_template_id: tpl?.template_id || s.role_template_id,
            effective_role: tpl?.base_role || 'AUDITOR',
            source: 'BULK_IMPORT',
            override_sso: true,
            rotation_id: null,
            granted_at: nowIso,
            granted_by: actor.email || 'admin',
          };
        });
      }
    } else if (ch.field === 'work_team_id') {
      user.work_team_id = String(ch.proposed_payload || ch.after_value);
    } else if (ch.field === 'base_shift_id') {
      user.base_shift_id = String(ch.proposed_payload || ch.after_value);
    }
  }

  const allDecided = req.changes.every((c) => c.status !== 'PENDING');
  const allApproved = req.changes.every((c) => c.status === 'APPROVED');
  const allRejected = req.changes.every((c) => c.status === 'REJECTED');
  req.status = !allDecided
    ? 'PARTIALLY_RESOLVED'
    : allApproved
      ? 'APPROVED'
      : allRejected
        ? 'REJECTED'
        : 'PARTIALLY_RESOLVED';
  if (allDecided) {
    req.resolved_at = nowIso;
    req.resolved_by = actor.email || 'admin';
  }

  if (approvedFields.length > 0 && req.request_kind !== 'OFFBOARDING_CONFIRMATION') {
    user.updated_at = nowIso;
    syncIamUserBackToLegacyDirectory(tenant, user);
    recordIamRevision(tenant, actor, {
      entity_type: 'IAM_USER_LIFECYCLE',
      entity_id: user.employee_number,
      entity_label: `${user.employee_number} · ${user.nombre}`,
      actor_email: actor.email || 'admin',
      actor_role: actor.rol || 'CLIENT_ADMIN',
      change_kind: 'UPDATE',
      change_reason: `Aprobación selectiva Diff: aprobados [${approvedFields.join(', ')}], rechazados [${rejectedFields.join(', ') || 'ninguno'}]`,
      snapshot_json: sanitizeIamUserForClient(user),
    });
  }

  return {
    success: true,
    request: req,
    approved_fields: approvedFields,
    rejected_fields: rejectedFields,
    user: sanitizeIamUserForClient(user),
    handover: handoverResult?.handover || null,
  };
}

// ============================================================================
// 3. ROTACIÓN DINÁMICA TEMPORAL Y PROGRAMACIÓN DE AUDITORÍAS POR GRUPO (EASE)
// ============================================================================

export function reconcileActiveRosterRotations(tenant, nowDate = new Date(), actor = {}) {
  const nowMs = nowDate.getTime();
  let changed = false;
  const restoredIds = [];
  const activatedIds = [];

  for (const rot of tenant.rosterRotations || []) {
    if (rot.status === 'CANCELLED' || rot.status === 'EXPIRED_RESTORED') continue;
    const startMs = new Date(rot.start_date).getTime();
    const endMs = new Date(rot.end_date).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;

    // 1. Activar rotación dentro de vigencia
    if (nowMs >= startMs && nowMs <= endMs && rot.status !== 'ACTIVE') {
      rot.status = 'ACTIVE';
      applyRotationToEmployees(tenant, rot, actor);
      activatedIds.push(rot.rotation_id);
      changed = true;
    }

    // 2. Auto-restauración automática al vencer fecha fin
    if (nowMs > endMs && (rot.status === 'ACTIVE' || rot.status === 'SCHEDULED')) {
      restoreRotationBaseAssignments(tenant, rot, nowDate.toISOString(), actor);
      restoredIds.push(rot.rotation_id);
      changed = true;
    }
  }
  return { changed, activated_ids: activatedIds, restored_ids: restoredIds };
}

function applyRotationToEmployees(tenant, rot, actor = {}) {
  const nowIso = new Date().toISOString();
  const tpl =
    (tenant.rbacRoleTemplates || []).find((t) => t.template_id === rot.target_role_template_id) ||
    (tenant.rbacRoleTemplates || []).find((t) => t.template_id === 'TPL-FLOOR-AUDITOR') ||
    tenant.rbacRoleTemplates?.[0];

  for (const empNum of rot.employee_numbers || []) {
    const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum);
    if (!user || user.status !== 'ACTIVE') continue;
    if (!rot.base_snapshots[empNum]) {
      rot.base_snapshots[empNum] = {
        work_team_id: user.work_team_id || null,
        base_shift_id: user.base_shift_id || null,
      };
    }
    if (rot.target_work_team_id) user.work_team_id = rot.target_work_team_id;
    if (rot.target_shift_id) user.base_shift_id = rot.target_shift_id;
    // Agregar alcance temporal de planta/cuadrante etiquetado con rotation_id
    user.operational_scopes = (user.operational_scopes || []).filter((s) => s.rotation_id !== rot.rotation_id);
    user.operational_scopes.unshift({
      scope_id: `SCP-ROT-${rot.rotation_id}-${empNum}`,
      plant_id: rot.target_plant_id,
      org_node_id: rot.target_org_node_id || null,
      role_template_id: tpl?.template_id || 'TPL-FLOOR-AUDITOR',
      effective_role: tpl?.base_role || 'AUDITOR',
      source: 'ROTATION',
      override_sso: true,
      rotation_id: rot.rotation_id,
      granted_at: nowIso,
      granted_by: actor.email || rot.created_by || 'rotation-engine',
    });
    user.updated_at = nowIso;
  }
}

function restoreRotationBaseAssignments(tenant, rot, restoredAtIso, actor = {}) {
  for (const empNum of rot.employee_numbers || []) {
    const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum);
    if (!user) continue;
    const snap = rot.base_snapshots?.[empNum];
    if (snap) {
      user.work_team_id = snap.work_team_id ?? user.work_team_id;
      user.base_shift_id = snap.base_shift_id ?? user.base_shift_id;
    }
    user.operational_scopes = (user.operational_scopes || []).filter((s) => s.rotation_id !== rot.rotation_id);
    user.updated_at = restoredAtIso;
  }
  rot.status = 'EXPIRED_RESTORED';
  rot.restored_at = restoredAtIso;

  recordIamRevision(tenant, actor, {
    entity_type: 'ROSTER_ROTATION',
    entity_id: rot.rotation_id,
    entity_label: rot.label,
    actor_email: actor.email || 'rotation-scheduler@system',
    actor_role: actor.rol || 'SYSTEM',
    change_kind: 'STATUS_CHANGE',
    change_reason: `Rotación vencida (${rot.end_date}): asignación base restaurada automáticamente para ${(rot.employee_numbers || []).length} colaborador(es)`,
    snapshot_json: rot,
  });
}

export function createRosterRotationRecord(tenant, payload, actor = {}, nowDate = new Date()) {
  const emps = Array.isArray(payload?.employee_numbers)
    ? Array.from(new Set(payload.employee_numbers.map(normalizeEmployeeNumber).filter(Boolean)))
    : [];
  if (emps.length === 0) return { success: false, error: 'Selecciona al menos un colaborador para rotar.' };
  const startDate = String(payload?.start_date || '').trim();
  const endDate = String(payload?.end_date || '').trim();
  if (!startDate || !endDate || new Date(endDate).getTime() < new Date(startDate).getTime()) {
    return { success: false, error: 'Las fechas de inicio y fin de rotación son obligatorias y válidas.' };
  }

  const rotId = `ROT-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const nowIso = nowDate.toISOString();
  const baseSnapshots = {};
  for (const empNum of emps) {
    const u = (tenant.iamUsers || []).find((x) => x.employee_number === empNum);
    if (u) {
      baseSnapshots[empNum] = {
        work_team_id: u.work_team_id || null,
        base_shift_id: u.base_shift_id || null,
      };
    }
  }

  const startMs = new Date(startDate).getTime();
  const endMs = new Date(endDate).getTime();
  const nowMs = nowDate.getTime();
  const initialStatus = nowMs > endMs ? 'EXPIRED_RESTORED' : nowMs >= startMs ? 'ACTIVE' : 'SCHEDULED';

  const rec = {
    rotation_id: rotId,
    tenant_id: tenant.tenant_id,
    label: String(payload?.label || `Rotación ${payload.target_plant_id} (${emps.length} personas)`).trim(),
    employee_numbers: emps,
    target_plant_id: String(payload.target_plant_id || tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01').trim(),
    target_org_node_id: payload?.target_org_node_id || null,
    target_work_team_id: String(payload?.target_work_team_id || '').trim(),
    target_shift_id: String(payload?.target_shift_id || '').trim(),
    target_role_template_id: payload?.target_role_template_id || null,
    start_date: startDate,
    end_date: endDate,
    reason: String(payload?.reason || 'Apoyo operativo temporal').trim(),
    status: initialStatus,
    base_snapshots: baseSnapshots,
    created_by: actor.email || 'admin',
    created_at: nowIso,
    restored_at: initialStatus === 'EXPIRED_RESTORED' ? nowIso : null,
  };

  tenant.rosterRotations = Array.isArray(tenant.rosterRotations) ? tenant.rosterRotations : [];
  tenant.rosterRotations.unshift(rec);

  if (initialStatus === 'ACTIVE') {
    applyRotationToEmployees(tenant, rec, actor);
  }

  recordIamRevision(tenant, actor, {
    entity_type: 'ROSTER_ROTATION',
    entity_id: rotId,
    entity_label: rec.label,
    actor_email: actor.email || 'admin',
    actor_role: actor.rol || 'CLIENT_ADMIN',
    change_kind: 'CREATE',
    change_reason: `Rotación temporal creada (${startDate} → ${endDate}) para ${emps.join(', ')}`,
    snapshot_json: rec,
  });

  return { success: true, rotation: rec, roster_rotations: tenant.rosterRotations };
}

export function cancelRosterRotationRecord(tenant, rotationId, actor = {}) {
  const rot = (tenant.rosterRotations || []).find((r) => r.rotation_id === rotationId);
  if (!rot) return { success: false, error: 'Rotación no encontrada.' };
  restoreRotationBaseAssignments(tenant, rot, new Date().toISOString(), actor);
  rot.status = 'CANCELLED';
  return { success: true, rotation: rot, roster_rotations: tenant.rosterRotations };
}

export function saveGroupAuditScheduleRecord(tenant, payload) {
  tenant.groupAuditSchedules = Array.isArray(tenant.groupAuditSchedules) ? tenant.groupAuditSchedules : [];
  const nombre = String(payload?.nombre || '').trim();
  const checklistId = String(payload?.checklist_id || '').trim();
  const assignMode = ['PERFIL', 'EQUIPO', 'PERSONA'].includes(String(payload?.assign_mode || '').toUpperCase())
    ? String(payload.assign_mode).toUpperCase()
    : 'EQUIPO';
  const assignedRoleIds = Array.isArray(payload?.assigned_role_template_ids)
    ? payload.assigned_role_template_ids.map((v) => String(v || '').trim()).filter(Boolean)
    : [];
  const assignedEmps = Array.isArray(payload?.assigned_employee_numbers)
    ? payload.assigned_employee_numbers.map((v) => String(v || '').trim()).filter(Boolean)
    : [];
  const fallbackTeam =
    assignMode !== 'EQUIPO' && (assignedRoleIds.length > 0 || assignedEmps.length > 0)
      ? tenant.workTeams?.[0]?.team_id || 'TEAM-GENERAL'
      : '';
  const workTeamId = String(payload?.work_team_id || fallbackTeam).trim();
  const shiftIds = Array.isArray(payload?.shift_ids) && payload.shift_ids.length > 0
    ? payload.shift_ids.map((s) => String(s || '').trim()).filter(Boolean)
    : payload?.shift_id
      ? [String(payload.shift_id).trim()]
      : [];
  const shiftId = shiftIds[0] || '';
  if (!nombre || !checklistId || !workTeamId || !shiftId) {
    return { success: false, error: 'Nombre, Lista de Verificación, Responsable y Turno son obligatorios.' };
  }
  const schId = String(payload?.schedule_id || `SCH-GRP-${Date.now().toString().slice(-4)}`).trim();
  const protocol = (tenant.formularios || []).find((f) => f.id_formulario === checklistId);
  const assignedZoneIds = Array.isArray(payload?.assigned_zone_ids)
    ? payload.assigned_zone_ids.map((z) => String(z || '').trim()).filter(Boolean)
    : payload?.org_node_id
      ? [String(payload.org_node_id).trim()]
      : [];
  const firstZoneId = assignedZoneIds[0] || payload?.org_node_id || null;
  const node = firstZoneId
    ? (tenant.orgHierarchyNodes || []).find((n) => n.node_id === firstZoneId)
    : null;
  const planType = String(payload?.plan_type || '').toUpperCase() === 'AUDITORIA' ? 'AUDITORIA' : 'VERIFICACION';
  const coverageMode =
    String(payload?.coverage_mode || '').toUpperCase() === 'RANDOM_NO_REPEAT'
      ? 'RANDOM_NO_REPEAT'
      : 'FULL';
  const existing = tenant.groupAuditSchedules.find((s) => s.schedule_id === schId);
  const rec = {
    schedule_id: schId,
    tenant_id: tenant.tenant_id,
    nombre,
    plan_type: planType,
    checklist_id: checklistId,
    checklist_nombre: protocol?.nombre_formulario || checklistId,
    plant_id: String(payload?.plant_id || node?.id_planta_ref || tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01').trim(),
    org_node_id: node?.node_id || firstZoneId || null,
    org_node_path: node?.path_materialized || null,
    all_plant: payload?.all_plant === true,
    assigned_zone_ids: assignedZoneIds,
    work_team_id: workTeamId,
    assign_mode: assignMode,
    assigned_role_template_ids: assignedRoleIds,
    assigned_employee_numbers: assignedEmps,
    assignee_summary: String(payload?.assignee_summary || '').trim() || undefined,
    shift_id: shiftId,
    shift_ids: shiftIds,
    recurrence_rule: payload?.recurrence_rule || 'PER_SHIFT',
    custom_interval_days: payload?.custom_interval_days ? Math.max(1, Number(payload.custom_interval_days)) : undefined,
    days_of_week: Array.isArray(payload?.days_of_week) ? payload.days_of_week.map(Number) : [1, 2, 3, 4, 5],
    exclude_holidays: payload?.exclude_holidays !== false,
    coverage_mode: coverageMode,
    random_stations_per_shift: Math.max(1, Number(payload?.random_stations_per_shift || 3)),
    round_audited_asset_ids: Array.isArray(payload?.round_audited_asset_ids)
      ? payload.round_audited_asset_ids
      : existing?.round_audited_asset_ids || [],
    current_draw_asset_ids: Array.isArray(payload?.current_draw_asset_ids)
      ? payload.current_draw_asset_ids
      : existing?.current_draw_asset_ids || [],
    round_number: Number(payload?.round_number || existing?.round_number || 1),
    planned_count: typeof payload?.planned_count === 'number' ? payload.planned_count : existing?.planned_count,
    executed_count: typeof payload?.executed_count === 'number' ? payload.executed_count : existing?.executed_count,
    window_minutes: Math.max(15, Number(payload?.window_minutes || 120)),
    activo: payload?.activo !== false,
    updated_at: new Date().toISOString(),
  };
  const idx = tenant.groupAuditSchedules.findIndex((s) => s.schedule_id === schId);
  if (idx >= 0) tenant.groupAuditSchedules[idx] = rec;
  else tenant.groupAuditSchedules.unshift(rec);
  return { success: true, schedule: rec, group_audit_schedules: tenant.groupAuditSchedules };
}

export function deleteGroupAuditScheduleRecord(tenant, scheduleId) {
  tenant.groupAuditSchedules = (tenant.groupAuditSchedules || []).filter((s) => s.schedule_id !== scheduleId);
  return { success: true, group_audit_schedules: tenant.groupAuditSchedules };
}

/**
 * Herencia dinámica estilo Ease: resuelve las auditorías asignadas al colaborador
 * según su Grupo Operativo + Turno efectivos (incluyendo rotaciones activas).
 */
export function resolveEffectiveAuditsForEmployee(tenant, rawEmployeeNumber, nowDate = new Date()) {
  reconcileActiveRosterRotations(tenant, nowDate);
  const empNum = normalizeEmployeeNumber(rawEmployeeNumber);
  const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum && u.status === 'ACTIVE');
  if (!user) return [];

  const activeRotation = (tenant.rosterRotations || []).find(
    (r) => r.status === 'ACTIVE' && (r.employee_numbers || []).includes(empNum)
  );
  const effectiveTeamId = activeRotation?.target_work_team_id || user.work_team_id;
  const effectiveShiftId = activeRotation?.target_shift_id || user.base_shift_id;

  return (tenant.groupAuditSchedules || [])
    .filter(
      (sch) =>
        sch.activo &&
        sch.work_team_id === effectiveTeamId &&
        (!effectiveShiftId || sch.shift_id === effectiveShiftId)
    )
    .map((sch) => ({
      schedule_id: sch.schedule_id,
      schedule_name: sch.nombre,
      checklist_id: sch.checklist_id,
      plant_id: sch.plant_id,
      org_node_id: sch.org_node_id || null,
      work_team_id: sch.work_team_id,
      shift_id: sch.shift_id,
      inherited_via: activeRotation ? 'ACTIVE_ROTATION' : 'BASE_TEAM',
      rotation_id: activeRotation?.rotation_id || null,
      due_window_label: `${sch.recurrence_rule} · Ventana ${sch.window_minutes} min`,
    }));
}

// ============================================================================
// 4. BLINDAJE ANTI-SUPLANTACIÓN ALCOA+ (KIOSCO PIN/NFC + WEB TOTP/PASSKEY)
// ============================================================================

export function authenticateKioskByEmployeePin(tenant, payload, nowDate = new Date()) {
  reconcileActiveRosterRotations(tenant, nowDate);
  const policy = tenant.qrOnboardingGatePolicy || {};
  const maxAttempts = Number(policy.max_pin_attempts || 3);
  const lockoutMinutes = Number(policy.pin_lockout_minutes || 15);
  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const badgeCode = String(payload?.badge_code || '').trim().toUpperCase();
  const pin = String(payload?.pin || '').trim();

  const user = (tenant.iamUsers || []).find((u) => {
    if (badgeCode) {
      return (
        String(u.badge_nfc_uid || '').toUpperCase() === badgeCode ||
        String(u.badge_qr_code || '').toUpperCase() === badgeCode
      );
    }
    return empNum && u.employee_number === empNum;
  });

  if (!user) {
    return { success: false, code: 'EMPLOYEE_NOT_FOUND', error: 'Número de Empleado o Gafete NFC/QR no reconocido.' };
  }
  if (user.status !== 'ACTIVE') {
    return {
      success: false,
      code: 'EMPLOYEE_NOT_ACTIVE',
      error: `Acceso bloqueado: estatus del colaborador es ${user.status}.`,
    };
  }
  if (!user.pin_hash || !user.pin_salt) {
    return {
      success: false,
      code: 'PIN_NOT_CONFIGURED',
      error: 'Este colaborador aún no ha configurado su PIN personal de piso.',
    };
  }

  // Verificar bloqueo temporal por intentos fallidos
  if (user.pin_locked_until && new Date(user.pin_locked_until).getTime() > nowDate.getTime()) {
    return {
      success: false,
      code: 'PIN_LOCKED_OUT',
      locked_until: user.pin_locked_until,
      remaining_attempts: 0,
      error: `Credencial bloqueada temporalmente por seguridad anti-suplantación hasta ${user.pin_locked_until}.`,
    };
  }

  const validPin = verifySecretWithSalt(pin, user.pin_salt, user.pin_hash);
  if (!validPin) {
    user.failed_pin_attempts = Number(user.failed_pin_attempts || 0) + 1;
    const remaining = Math.max(0, maxAttempts - user.failed_pin_attempts);
    if (user.failed_pin_attempts >= maxAttempts) {
      user.pin_locked_until = new Date(nowDate.getTime() + lockoutMinutes * 60_000).toISOString();
      pushGovernanceNotice(
        tenant,
        `Bloqueo Anti-Suplantación PIN (${user.employee_number})`,
        `${user.nombre} superó ${maxAttempts} intentos fallidos de PIN en Kiosco. Bloqueado por ${lockoutMinutes} min.`,
        'CRITICAL',
        payload?.plant_id || user.payroll_site_id
      );
      return {
        success: false,
        code: 'PIN_LOCKED_OUT',
        locked_until: user.pin_locked_until,
        remaining_attempts: 0,
        error: `PIN incorrecto. Cuenta bloqueada temporalmente por ${lockoutMinutes} minutos (${maxAttempts} intentos fallidos).`,
      };
    }
    return {
      success: false,
      code: 'INVALID_PIN',
      remaining_attempts: remaining,
      error: `PIN incorrecto. Intentos restantes antes de bloqueo: ${remaining}.`,
    };
  }

  // Verificar acceso efectivo a la planta solicitada
  const targetPlant = payload?.plant_id || user.operational_scopes?.[0]?.plant_id || user.payroll_site_id;
  const access = resolveEffectivePlantAccessBackend(tenant, user, targetPlant);
  if (!access.allowed) {
    return {
      success: false,
      code: 'PLANT_ACCESS_DENIED',
      error: `Sin acceso operativo autorizado a la planta ${targetPlant} (${access.source}).`,
    };
  }

  user.failed_pin_attempts = 0;
  user.pin_locked_until = null;
  const allowedSites = Array.from(
    new Set(
      (user.operational_scopes || [])
        .filter((s) => {
          const tpl = (tenant.rbacRoleTemplates || []).find((t) => t.template_id === s.role_template_id);
          return !tpl?.is_no_access;
        })
        .map((s) => (s.plant_id === 'GLOBAL' ? '*' : s.plant_id))
    )
  );

  const inheritedAudits = resolveEffectiveAuditsForEmployee(tenant, user.employee_number, nowDate);

  return {
    success: true,
    employee_number: user.employee_number,
    nombre: user.nombre,
    auth_method: badgeCode ? 'NFC_BADGE_PIN' : 'EMPLOYEE_PIN',
    effective_role: access.role || 'AUDITOR',
    allowed_sites: allowedSites,
    kiosk_session_token: `KSK-${crypto.randomBytes(12).toString('hex')}`,
    inactivity_lock_seconds: Number(policy.kiosk_inactivity_lock_seconds || 45),
    auto_lock_after_audit: policy.auto_lock_after_audit !== false,
    inherited_audits: inheritedAudits,
  };
}

export function issueEmployeeOnboardingToken(tenant, rawEmployeeNumber, expiresHours = 48) {
  const empNum = normalizeEmployeeNumber(rawEmployeeNumber);
  const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum);
  if (!user) return { success: false, error: `Colaborador '${empNum}' no encontrado.` };
  const token = `ACT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const expiresAt = new Date(Date.now() + Math.max(1, Number(expiresHours || 48)) * 3_600_000).toISOString();
  user.onboarding_token = token;
  user.onboarding_token_expires_at = expiresAt;
  user.updated_at = new Date().toISOString();
  return {
    success: true,
    employee_number: empNum,
    onboarding_token: token,
    expires_at: expiresAt,
    qr_activation_payload: `esd://activate?emp=${encodeURIComponent(empNum)}&token=${encodeURIComponent(token)}`,
  };
}

export function activateEmployeeWebCredentials(tenant, payload) {
  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const token = String(payload?.onboarding_token || '').trim();
  const newPassword = String(payload?.new_password || '');
  const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum);
  if (!user) return { success: false, error: 'Colaborador no encontrado.' };
  if (!user.onboarding_token || user.onboarding_token !== token) {
    return { success: false, code: 'INVALID_ONBOARDING_TOKEN', error: 'Token/QR de activación inválido.' };
  }
  if (user.onboarding_token_expires_at && new Date(user.onboarding_token_expires_at).getTime() < Date.now()) {
    return { success: false, code: 'EXPIRED_ONBOARDING_TOKEN', error: 'Token de activación vencido.' };
  }
  if (newPassword.length < 8) {
    return { success: false, error: 'La contraseña personal debe tener al menos 8 caracteres.' };
  }

  const pw = hashSecretWithSalt(newPassword);
  user.password_hash = pw.hash;
  user.password_salt = pw.salt;
  if (payload?.new_pin && /^\d{4,8}$/.test(String(payload.new_pin))) {
    const pinHashed = hashSecretWithSalt(String(payload.new_pin));
    user.pin_hash = pinHashed.hash;
    user.pin_salt = pinHashed.salt;
    user.pin_set_at = new Date().toISOString();
  }
  if (payload?.enable_totp !== false) {
    user.totp_secret = user.totp_secret || generateBase32TotpSecret();
    user.totp_enabled = true;
  }
  if (payload?.enable_passkey) {
    user.passkey_enrolled = true;
  }
  // Consumir token único
  user.onboarding_token = null;
  user.onboarding_token_expires_at = null;
  user.updated_at = new Date().toISOString();

  return {
    success: true,
    employee_number: empNum,
    totp_enabled: user.totp_enabled,
    totp_secret: user.totp_secret,
    totp_otpauth_uri: user.totp_secret
      ? `otpauth://totp/ESDControl:${empNum}?secret=${user.totp_secret}&issuer=ESDControlSaaS`
      : null,
    sample_current_totp_code: user.totp_secret ? computeTotpCode(user.totp_secret) : null,
    passkey_enrolled: user.passkey_enrolled,
  };
}

export function authenticateWebByEmployeeNumber(tenant, payload, issueJwtFn) {
  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const password = String(payload?.password || '');
  const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum);
  if (!user || user.status !== 'ACTIVE') {
    return { success: false, code: 'INVALID_CREDENTIALS', error: 'Credenciales de empleado inválidas o inactivas.' };
  }
  if (!user.password_hash || !verifySecretWithSalt(password, user.password_salt, user.password_hash)) {
    return { success: false, code: 'INVALID_PASSWORD', error: 'Contraseña personal incorrecta.' };
  }

  let authMethod = 'EMPLOYEE_PASSWORD_TOTP';
  if (user.passkey_enrolled && payload?.passkey_assertion) {
    authMethod = 'EMPLOYEE_PASSKEY';
  } else if (user.totp_enabled) {
    if (!verifyTotpCode(user.totp_secret, payload?.totp_code)) {
      return {
        success: false,
        code: 'INVALID_TOTP',
        error: 'Código TOTP (App Autenticadora) requerido o inválido.',
      };
    }
  } else {
    return {
      success: false,
      code: 'MFA_NOT_ENROLLED',
      error: 'Completa el enrolamiento TOTP o Passkey mediante tu token de onboarding para iniciar sesión web.',
    };
  }

  const targetPlant = payload?.plant_id || user.operational_scopes?.[0]?.plant_id || user.payroll_site_id;
  const access = resolveEffectivePlantAccessBackend(tenant, user, targetPlant);
  if (!access.allowed) {
    return { success: false, code: 'PLANT_ACCESS_DENIED', error: 'Sin permisos activos en la planta seleccionada.' };
  }

  const allowedSites = Array.from(
    new Set(
      (user.operational_scopes || [])
        .filter((s) => {
          const tpl = (tenant.rbacRoleTemplates || []).find((t) => t.template_id === s.role_template_id);
          return !tpl?.is_no_access;
        })
        .map((s) => (s.plant_id === 'GLOBAL' ? '*' : s.plant_id))
    )
  );

  const personaLike = {
    email: user.email || `${empNum.toLowerCase()}@employee.local`,
    nombre: user.nombre,
    employee_number: empNum,
    rol: access.role || 'AUDITOR',
    plane: 'TENANT',
    tenant_id: tenant.tenant_id,
    org_id: tenant.org_id,
    id_planta: targetPlant,
    allowed_sites: allowedSites.length > 0 ? allowedSites : [targetPlant],
  };

  const session = issueJwtFn ? issueJwtFn(personaLike, tenant) : { success: true, ...personaLike };
  return {
    success: true,
    session: {
      ...session,
      employee_number: empNum,
      auth_method: authMethod,
    },
  };
}

export function verifyEmployeeStepUpMfa(tenant, payload) {
  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum && u.status === 'ACTIVE');
  if (!user) return { success: false, verified: false, error: 'Colaborador no encontrado o inactivo.' };

  if (payload?.passkey_assertion && user.passkey_enrolled) {
    return {
      success: true,
      verified: true,
      method: 'PASSKEY',
      employee_number: empNum,
      verified_at_utc: new Date().toISOString(),
      mfa_proof_token: `MFA-PK-${crypto.randomBytes(8).toString('hex')}`,
    };
  }

  if (payload?.totp_code && user.totp_enabled && verifyTotpCode(user.totp_secret, payload.totp_code)) {
    return {
      success: true,
      verified: true,
      method: 'TOTP',
      employee_number: empNum,
      verified_at_utc: new Date().toISOString(),
      mfa_proof_token: `MFA-TOTP-${crypto.randomBytes(8).toString('hex')}`,
    };
  }

  return {
    success: false,
    verified: false,
    error: 'Verificación Step-Up MFA fallida: código TOTP o Passkey inválido.',
  };
}

/**
 * Dispatcher modular RPC para todas las operaciones de Ola C6 (mantiene server.mjs limpio).
 */
export function dispatchIamOrgRpcOperation(db, tenant, session, operation, args, issueJwtFn) {
  ensureTenantIamOrgState(db);
  const actor = { email: session?.email || 'admin', rol: session?.rol || 'CLIENT_ADMIN', db };
  const handlers = {
    getIamOrgWorkspaceOverview: () => {
      reconcileActiveRosterRotations(tenant, new Date(), actor);
      return { mutated: false, result: buildIamOrgWorkspaceOverview(tenant) };
    },
    saveTenantTopologySchema: () => ({
      mutated: true,
      result: saveTenantTopologySchemaRecord(tenant, args[0] || {}, actor),
    }),
    saveTenantWorkTeam: () => ({
      mutated: true,
      result: saveTenantWorkTeamRecord(tenant, args[0] || {}, actor),
    }),
    deleteTenantWorkTeam: () => ({
      mutated: true,
      result: deleteTenantWorkTeamRecord(tenant, String(args[0] || '')),
    }),
    saveRbacRoleTemplate: () => ({
      mutated: true,
      result: saveRbacRoleTemplateRecord(tenant, args[0] || {}, actor),
    }),
    deleteRbacRoleTemplate: () => ({
      mutated: true,
      result: deleteRbacRoleTemplateRecord(tenant, String(args[0] || '')),
    }),
    saveTenantIamUser: () => ({
      mutated: true,
      result: saveTenantIamUserRecord(tenant, args[0] || {}, actor),
    }),
    syncPayrollSiteFromExternalIdp: () => ({
      mutated: true,
      result: syncPayrollSiteFromExternalIdp(tenant, args[0] || {}, actor),
    }),
    previewBulkUsersImport: () => ({
      mutated: false,
      result: previewBulkUsersImportRecord(tenant, args[0] || []),
    }),
    commitBulkUsersImport: () => ({
      mutated: true,
      result: commitBulkUsersImportRecord(tenant, args[0] || [], args[1] || {}, actor),
    }),
    saveQrOnboardingGatePolicy: () => ({
      mutated: true,
      result: saveQrOnboardingGatePolicyRecord(tenant, args[0] || {}),
    }),
    createSelfRegistrationLink: () => ({
      mutated: true,
      result: createSelfRegistrationLinkRecord(tenant, args[0] || {}),
    }),
    toggleSelfRegistrationLink: () => ({
      mutated: true,
      result: toggleSelfRegistrationLinkRecord(tenant, String(args[0] || ''), Boolean(args[1])),
    }),
    reviewQrOnboardingRequest: () => ({
      mutated: true,
      result: reviewQrOnboardingRequestRecord(tenant, args[0] || {}, actor),
    }),
    saveTenantLifecyclePolicy: () => ({
      mutated: true,
      result: saveTenantLifecyclePolicyRecord(tenant, args[0] || {}),
    }),
    requestOrExecuteUserOffboarding: () => ({
      mutated: true,
      result: requestOrExecuteUserOffboarding(tenant, args[0] || {}, actor),
    }),
    resolveSelectiveChangeRequestDiff: () => ({
      mutated: true,
      result: resolveSelectiveChangeRequestDiff(tenant, args[0] || {}, actor),
    }),
    createRosterRotation: () => ({
      mutated: true,
      result: createRosterRotationRecord(tenant, args[0] || {}, actor),
    }),
    bulkImportRosterRotations: () => {
      const list = Array.isArray(args[0]) ? args[0] : [];
      const created = [];
      for (const item of list) {
        const res = createRosterRotationRecord(tenant, item, actor);
        if (res.success && res.rotation) created.push(res.rotation);
      }
      return {
        mutated: created.length > 0,
        result: { success: true, created_count: created.length, roster_rotations: tenant.rosterRotations },
      };
    },
    cancelRosterRotation: () => ({
      mutated: true,
      result: cancelRosterRotationRecord(tenant, String(args[0] || ''), actor),
    }),
    reconcileRosterRotationsNow: () => {
      const refDate = args[0] ? new Date(args[0]) : new Date();
      const rec = reconcileActiveRosterRotations(tenant, refDate, actor);
      return { mutated: rec.changed, result: { success: true, ...rec, roster_rotations: tenant.rosterRotations } };
    },
    saveGroupAuditSchedule: () => ({
      mutated: true,
      result: saveGroupAuditScheduleRecord(tenant, args[0] || {}),
    }),
    deleteGroupAuditSchedule: () => ({
      mutated: true,
      result: deleteGroupAuditScheduleRecord(tenant, String(args[0] || '')),
    }),
    getResolvedAuditsForEmployee: () => ({
      mutated: false,
      result: { success: true, audits: resolveEffectiveAuditsForEmployee(tenant, String(args[0] || '')) },
    }),
    authenticateKioskByEmployeePin: () => ({
      mutated: true,
      result: authenticateKioskByEmployeePin(tenant, args[0] || {}),
    }),
    issueEmployeeOnboardingToken: () => ({
      mutated: true,
      result: issueEmployeeOnboardingToken(tenant, String(args[0] || ''), args[1]),
    }),
    activateEmployeeWebCredentials: () => ({
      mutated: true,
      result: activateEmployeeWebCredentials(tenant, args[0] || {}),
    }),
    authenticateWebByEmployeeNumber: () => ({
      mutated: false,
      result: authenticateWebByEmployeeNumber(tenant, args[0] || {}, issueJwtFn),
    }),
    verifyEmployeeStepUpMfa: () => ({
      mutated: false,
      result: verifyEmployeeStepUpMfa(tenant, args[0] || {}),
    }),
  };
  const fn = handlers[operation];
  if (!fn) return null;
  return fn();
}
