import crypto from 'node:crypto';
import { appendEntityRevision } from './revisionLedgerEngine.mjs';

/**
 * ============================================================================
 * 🏛️ IAM & POLYMORPHIC ORG CORE ENGINE (OLA C6 — BACKEND PART 1)
 * ============================================================================
 * - Migración retroactiva transparente por tenant (`ensureTenantIamOrgState`).
 * - Topología física polimórfica (2..N niveles) con anclaje de activos/auditorías.
 * - Grupos operativos libres + matriz de enrutamiento y escalamiento CAPA.
 * - Identidad única por `employee_number` (sin correo obligatorio) con separación
 *   `payroll_site_id` vs `operational_scopes[]` y Plantillas RBAC Multi-Planta.
 * - Importación y actualización masiva (Excel/CSV) con vista previa y Diff selectivo.
 */

export const TOPOLOGY_PRESETS = {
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

export const DEFAULT_OFFBOARDING_REASONS_LIST = [
  { code: 'RENUNCIA_VOLUNTARIA', label: 'Renuncia Voluntaria', active: true },
  { code: 'DESPIDO_RESCISION', label: 'Despido / Rescisión Laboral', active: true },
  { code: 'FIN_PROYECTO', label: 'Fin de Proyecto / Contrato Temporal', active: true },
  { code: 'INCAPACIDAD_TEMPORAL', label: 'Incapacidad Temporal', active: true },
  { code: 'TRANSFERENCIA', label: 'Transferencia Inter-Planta', active: true },
];

export function recordIamRevision(tenant, actor, params) {
  return appendEntityRevision(actor?.db || tenant, {
    tenant_id: tenant.tenant_id,
    ...params,
  });
}

export function normalizeEmployeeNumber(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9_-]/g, '');
}

export function hashSecretWithSalt(rawSecret, existingSalt) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(rawSecret), salt, 32).toString('hex');
  return { salt, hash };
}

export function verifySecretWithSalt(rawSecret, salt, expectedHash) {
  if (!rawSecret || !salt || !expectedHash) return false;
  try {
    const derived = crypto.scryptSync(String(rawSecret), String(salt), 32);
    const target = Buffer.from(String(expectedHash), 'hex');
    if (derived.length !== target.length) return false;
    return crypto.timingSafeEqual(derived, target);
  } catch {
    return false;
  }
}

export function generateBase32TotpSecret(bytes = 20) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const buf = crypto.randomBytes(bytes);
  let bits = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) {
    out += alphabet[parseInt(bits.slice(i, i + 5), 2)];
  }
  return out;
}

function decodeBase32(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = String(secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx >= 0) bits += idx.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

/**
 * RFC 6238 TOTP (HMAC-SHA1, 30s step, 6 digits) para login web y Step-Up MFA sin correo.
 */
export function computeTotpCode(base32Secret, timestampMs = Date.now(), stepSeconds = 30) {
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const key = decodeBase32(base32Secret);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binCode % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(base32Secret, candidateCode, nowMs = Date.now()) {
  const clean = String(candidateCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean) || !base32Secret) return false;
  for (const drift of [-1, 0, 1]) {
    const expected = computeTotpCode(base32Secret, nowMs + drift * 30_000);
    if (expected === clean) return true;
  }
  return false;
}

export function buildDefaultRbacTemplates(tenantId, nowIso) {
  return [
    {
      template_id: 'TPL-QUALITY-ENG',
      tenant_id: tenantId,
      code: 'QUALITY_ENG',
      nombre: 'Ingeniero de Calidad S20.20',
      descripcion: 'Auditorías, cierres CAPA con MFA, protocolos S20.20, SOPs y BI 360°.',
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
      descripcion: 'Ejecución de auditorías/verificaciones en Kiosco y reportes rápidos.',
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
      descripcion: 'Supervisión de cuadrante, aprobación de hallazgos, CAPA, activos y BI.',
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
      descripcion: 'Resolución técnica de tickets CAPA y verificación post-reparación.',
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
      descripcion: 'Gobernanza de topología, turnos, equipos, activos y personal de planta.',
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
      nombre: 'Solo Lectura (Auditoría / Consulta)',
      descripcion: 'Consulta de reportes y trazabilidad sin permisos de edición ni firma.',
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
      nombre: 'Sin Acceso (Bloqueo Explícito)',
      descripcion: 'Bloqueo explícito por planta que prevalece sobre grupos globales SSO.',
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

function mapRoleToDefaultTemplateId(rol) {
  const upper = String(rol || '').toUpperCase();
  if (upper === 'ADMIN' || upper === 'CLIENT_ADMIN' || upper === 'ADMIN_PLANTA') return 'TPL-PLANT-ADMIN';
  if (upper === 'ADMIN_CALIDAD') return 'TPL-QUALITY-ENG';
  if (upper === 'SUPERVISOR') return 'TPL-SUPERVISOR';
  if (upper === 'TECNICO_CAPA') return 'TPL-CAPA-TECH';
  if (upper === 'AUDITOR_EXTERNO') return 'TPL-READ-ONLY';
  return 'TPL-FLOOR-AUDITOR';
}

function buildInitialTopologySchema(tenant, nowIso) {
  const labels = tenant.orgLevelLabels || {};
  const base = TOPOLOGY_PRESETS.INDUSTRIAL_5.map((lvl) => ({
    ...lvl,
    label: labels[`level_${lvl.depth}`] || lvl.label,
  }));
  return {
    tenant_id: tenant.tenant_id,
    schema_name: 'Topología Industrial Estándar (5 Niveles)',
    preset_code: 'INDUSTRIAL_5',
    levels: base,
    updated_at: nowIso,
    updated_by: 'system-migration-c6',
  };
}

function buildInitialWorkTeams(tenant, nowIso) {
  const legacyTeams = Array.isArray(tenant.multidisciplinaryTeams) ? tenant.multidisciplinaryTeams : [];
  const defaultPlant = tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01';
  const defaultShift = tenant.turnos?.[0]?.id_turno || 'TUR-T1';
  if (legacyTeams.length > 0) {
    return legacyTeams.map((t, idx) => ({
      team_id: t.team_id,
      tenant_id: tenant.tenant_id,
      team_code: t.team_id.replace(/^TEAM-/, '') || `GRP-${idx + 1}`,
      nombre: t.nombre,
      especialidad_libre: t.disciplina || 'Operación EPA',
      legacy_disciplina: t.disciplina || null,
      lider_employee_number: `EMP-100${idx + 1}`,
      lider_nombre: t.lider_nombre || 'Líder de Equipo',
      lider_email: t.lider_email || null,
      assigned_shift_ids: [defaultShift],
      assigned_plant_ids: t.id_planta ? [t.id_planta] : [defaultPlant],
      assigned_node_ids: Array.isArray(t.org_node_ids) ? [...t.org_node_ids] : [],
      member_employee_numbers: [`EMP-100${idx + 1}`],
      sla_horas_objetivo: Number(t.sla_horas_objetivo || 8),
      routing_rules: [
        {
          rule_id: `RT-${t.team_id}-1`,
          trigger_source: t.disciplina === 'MANTENIMIENTO' ? 'AUDIT_FAIL' : 'TRIAJE_QR',
          severity_min: 'MEDIA',
          org_node_id: null,
          primary_team_id: t.team_id,
          escalate_after_hours: Number(t.sla_horas_objetivo || 8),
          escalation_target_team_id: legacyTeams[0]?.team_id || t.team_id,
          notify_leader_immediately: true,
        },
      ],
      activo: t.activo !== false,
      updated_at: nowIso,
    }));
  }
  return [
    {
      team_id: 'TEAM-CALIDAD',
      tenant_id: tenant.tenant_id,
      team_code: 'CALIDAD',
      nombre: 'Calidad y Metrología ESD',
      especialidad_libre: 'Calidad S20.20',
      legacy_disciplina: 'CALIDAD',
      lider_employee_number: 'EMP-1001',
      lider_nombre: 'Ing. Laura Torres',
      lider_email: 'calidad.esd@empresa.com',
      assigned_shift_ids: [defaultShift],
      assigned_plant_ids: [defaultPlant],
      assigned_node_ids: [],
      member_employee_numbers: ['EMP-1001'],
      sla_horas_objetivo: 8,
      routing_rules: [],
      activo: true,
      updated_at: nowIso,
    },
  ];
}

function migrateLegacyUsersToIam(tenant, nowIso) {
  const defaultPlant = tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01';
  const defaultShift = tenant.turnos?.[0]?.id_turno || 'TUR-T1';
  const legacyUsers = Array.isArray(tenant.usuarios) ? tenant.usuarios : [];
  const defaultPin = hashSecretWithSalt('1234');
  const iamUsers = [];

  legacyUsers.forEach((u, idx) => {
    const empNum = normalizeEmployeeNumber(u.employee_number || `EMP-${1001 + idx}`);
    const tplId = mapRoleToDefaultTemplateId(u.rol);
    const assignedPlant = u.id_planta && u.id_planta !== 'GLOBAL' ? u.id_planta : defaultPlant;
    const teamId = tenant.workTeams?.[idx % Math.max(1, tenant.workTeams.length)]?.team_id || null;
    iamUsers.push({
      employee_number: empNum,
      tenant_id: tenant.tenant_id,
      nombre: u.nombre || u.email || empNum,
      email: u.email || null,
      phone: null,
      badge_nfc_uid: `NFC-${empNum}`,
      badge_qr_code: `QR-${empNum}`,
      payroll_site_id: assignedPlant,
      payroll_cost_center: 'CC-OPS-01',
      operational_scopes: [
        {
          scope_id: `SCP-${empNum}-${assignedPlant}`,
          plant_id: u.id_planta === 'GLOBAL' ? 'GLOBAL' : assignedPlant,
          org_node_id: null,
          role_template_id: tplId,
          effective_role: u.rol || 'AUDITOR',
          source: 'MANUAL',
          override_sso: true,
          rotation_id: null,
          granted_at: nowIso,
          granted_by: 'system-migration-c6',
        },
      ],
      work_team_id: teamId,
      base_shift_id: defaultShift,
      status: u.activo === false ? 'OFFBOARDED' : 'ACTIVE',
      offboarding_reason: null,
      offboarded_at: null,
      handover_target_employee_number: null,
      pin_hash: defaultPin.hash,
      pin_salt: defaultPin.salt,
      pin_set_at: nowIso,
      failed_pin_attempts: 0,
      pin_locked_until: null,
      password_hash: null,
      password_salt: null,
      totp_secret: generateBase32TotpSecret(),
      totp_enabled: false,
      passkey_enrolled: false,
      onboarding_token: null,
      onboarding_token_expires_at: null,
      sso_provider: u.email ? 'MICROSOFT_ENTRA_OIDC' : null,
      sso_groups: [],
      last_sso_sync_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    });
  });

  // Garantizar al menos un operador de piso sin correo corporativo para demostración local
  if (!iamUsers.some((u) => !u.email)) {
    const floorPin = hashSecretWithSalt('2468');
    iamUsers.push({
      employee_number: 'EMP-9001',
      tenant_id: tenant.tenant_id,
      nombre: 'Operador Piso SMT (Sin Correo)',
      email: null,
      phone: null,
      badge_nfc_uid: 'NFC-9001',
      badge_qr_code: 'QR-EMP-9001',
      payroll_site_id: defaultPlant,
      payroll_cost_center: 'CC-SMT-PISO',
      operational_scopes: [
        {
          scope_id: `SCP-EMP-9001-${defaultPlant}`,
          plant_id: defaultPlant,
          org_node_id: tenant.orgHierarchyNodes?.find((n) => n.level_depth >= 3)?.node_id || null,
          role_template_id: 'TPL-FLOOR-AUDITOR',
          effective_role: 'AUDITOR',
          source: 'MANUAL',
          override_sso: true,
          rotation_id: null,
          granted_at: nowIso,
          granted_by: 'system-migration-c6',
        },
      ],
      work_team_id: tenant.workTeams?.find((t) => t.team_id === 'TEAM-PRODUCCION')?.team_id || tenant.workTeams?.[0]?.team_id || null,
      base_shift_id: defaultShift,
      status: 'ACTIVE',
      offboarding_reason: null,
      offboarded_at: null,
      handover_target_employee_number: null,
      pin_hash: floorPin.hash,
      pin_salt: floorPin.salt,
      pin_set_at: nowIso,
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
  return iamUsers;
}

/**
 * Migración retroactiva transparente para cualquier tenant existente.
 */
export function ensureTenantIamOrgState(db) {
  let dirty = false;
  const nowIso = new Date().toISOString();
  for (const tenant of Object.values(db.tenants || {})) {
    if (!tenant.topologySchema || !Array.isArray(tenant.topologySchema.levels)) {
      tenant.topologySchema = buildInitialTopologySchema(tenant, nowIso);
      dirty = true;
    }
    if (!Array.isArray(tenant.workTeams) || tenant.workTeams.length === 0) {
      tenant.workTeams = buildInitialWorkTeams(tenant, nowIso);
      dirty = true;
    }
    if (!Array.isArray(tenant.rbacRoleTemplates) || tenant.rbacRoleTemplates.length === 0) {
      tenant.rbacRoleTemplates = buildDefaultRbacTemplates(tenant.tenant_id, nowIso);
      dirty = true;
    }
    if (!Array.isArray(tenant.iamUsers) || tenant.iamUsers.length === 0) {
      tenant.iamUsers = migrateLegacyUsersToIam(tenant, nowIso);
      dirty = true;
    } else {
      for (const u of tenant.iamUsers) {
        if (!Array.isArray(u.operational_scopes)) {
          u.operational_scopes = [];
          dirty = true;
          continue;
        }
        const seenScopeIds = new Set();
        u.operational_scopes.forEach((sc, idx) => {
          if (!sc.scope_id || seenScopeIds.has(sc.scope_id)) {
            sc.scope_id = `SCP-${u.employee_number}-${sc.plant_id || 'PL'}-${idx}-${crypto.randomBytes(2).toString('hex')}`;
            dirty = true;
          }
          seenScopeIds.add(sc.scope_id);
        });
      }
    }
    if (!tenant.qrOnboardingGatePolicy) {
      tenant.qrOnboardingGatePolicy = {
        tenant_id: tenant.tenant_id,
        mode: 'PRELOADED_PADRON_SSO',
        allow_pin_self_setup_first_access: true,
        allow_pending_triaje_only: true,
        default_pending_shift_id: tenant.turnos?.[0]?.id_turno || null,
        default_pending_team_id: tenant.workTeams?.[0]?.team_id || null,
        notify_quadrant_supervisor_on_block: true,
        kiosk_inactivity_lock_seconds: 45,
        auto_lock_after_audit: true,
        max_pin_attempts: 3,
        pin_lockout_minutes: 15,
        updated_at: nowIso,
      };
      dirty = true;
    }
    if (!Array.isArray(tenant.selfRegistrationLinks)) {
      tenant.selfRegistrationLinks = [];
      dirty = true;
    }
    if (!Array.isArray(tenant.qrOnboardingRequests)) {
      tenant.qrOnboardingRequests = [];
      dirty = true;
    }
    if (!tenant.lifecyclePolicy) {
      tenant.lifecyclePolicy = {
        tenant_id: tenant.tenant_id,
        offboarding_mode: 'CONFIRMATION_INBOX',
        preserve_operational_scopes_on_payroll_sync: true,
        notify_admin_on_payroll_change: true,
        auto_handover_to_team_leader: true,
        approval_required_fields: ['operational_scopes', 'rbac_template', 'work_team_id'],
        offboarding_reasons: DEFAULT_OFFBOARDING_REASONS_LIST.map((r) => ({ ...r })),
        updated_at: nowIso,
      };
      dirty = true;
    }
    if (!Array.isArray(tenant.pendingChangeRequests)) {
      tenant.pendingChangeRequests = [];
      dirty = true;
    }
    if (!Array.isArray(tenant.rosterRotations)) {
      tenant.rosterRotations = [];
      dirty = true;
    }
    if (!Array.isArray(tenant.groupAuditSchedules) || tenant.groupAuditSchedules.length === 0) {
      const defaultPlant = tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01';
      const defaultNode = tenant.orgHierarchyNodes?.find((n) => n.level_depth >= 3) || null;
      const defaultTeam = tenant.workTeams?.[0] || null;
      const defaultShift = tenant.turnos?.[0] || null;
      const secondShift = tenant.turnos?.[1] || defaultShift;
      const defaultProtocol = tenant.formularios?.[0] || null;
      const secondProtocol = tenant.formularios?.[1] || defaultProtocol;
      const assetIds = (tenant.activos || []).map((a) => a.id_activo);
      tenant.groupAuditSchedules =
        defaultTeam && defaultShift && defaultProtocol
          ? [
              {
                schedule_id: 'SCH-GRP-001',
                tenant_id: tenant.tenant_id,
                nombre: `Verificación Técnica Rotativa · ${defaultTeam.nombre}`,
                plan_type: 'VERIFICACION',
                checklist_id: defaultProtocol.id_formulario,
                checklist_nombre: defaultProtocol.nombre_formulario,
                plant_id: defaultPlant,
                org_node_id: defaultNode?.node_id || null,
                org_node_path: defaultNode?.path_materialized || null,
                all_plant: false,
                assigned_zone_ids: defaultNode ? [defaultNode.node_id] : [],
                work_team_id: defaultTeam.team_id,
                assign_mode: 'EQUIPO',
                assignee_summary: defaultTeam.nombre,
                shift_id: defaultShift.id_turno,
                shift_ids: secondShift && secondShift.id_turno !== defaultShift.id_turno
                  ? [defaultShift.id_turno, secondShift.id_turno]
                  : [defaultShift.id_turno],
                recurrence_rule: 'PER_SHIFT',
                days_of_week: [1, 2, 3, 4, 5],
                exclude_holidays: true,
                coverage_mode: 'RANDOM_NO_REPEAT',
                random_stations_per_shift: Math.min(3, Math.max(1, assetIds.length)),
                round_audited_asset_ids: assetIds.slice(0, Math.max(1, Math.floor(assetIds.length * 0.6))),
                current_draw_asset_ids: assetIds.slice(0, Math.min(2, assetIds.length)),
                round_number: 1,
                planned_count: 24,
                executed_count: 23,
                on_time_count: 21,
                late_count: 2,
                expired_count: 1,
                deadline_mode: 'END_OF_SHIFT',
                warning_before_minutes: 60,
                notify_channels: ['BELL', 'INTERNAL_CHAT'],
                expiry_policy: 'ALLOW_LATE',
                window_minutes: 120,
                activo: true,
                updated_at: nowIso,
              },
              {
                schedule_id: 'SCH-AUD-002',
                tenant_id: tenant.tenant_id,
                nombre: 'Auditoría de Proceso S20.20 · Planta Completa',
                plan_type: 'AUDITORIA',
                checklist_id: secondProtocol.id_formulario,
                checklist_nombre: secondProtocol.nombre_formulario,
                plant_id: defaultPlant,
                org_node_id: null,
                org_node_path: 'Toda la planta',
                all_plant: true,
                assigned_zone_ids: [],
                work_team_id: defaultTeam.team_id,
                assign_mode: 'PERFIL',
                assigned_role_template_ids: ['TPL-PLANT-SUPERVISOR'],
                assignee_summary: 'Supervisor de Planta',
                shift_id: defaultShift.id_turno,
                shift_ids: [defaultShift.id_turno],
                recurrence_rule: 'WEEKLY',
                days_of_week: [3],
                exclude_holidays: true,
                coverage_mode: 'FULL',
                random_stations_per_shift: 3,
                round_audited_asset_ids: assetIds,
                current_draw_asset_ids: assetIds,
                round_number: 1,
                planned_count: 16,
                executed_count: 15,
                on_time_count: 14,
                late_count: 1,
                expired_count: 1,
                deadline_mode: 'DURATION_FROM_START',
                deadline_duration_value: 3,
                deadline_duration_unit: 'BUSINESS_DAYS',
                warning_before_minutes: 1440,
                notify_channels: ['BELL', 'INTERNAL_CHAT'],
                expiry_policy: 'BLOCK_AND_ESCALATE',
                window_minutes: 180,
                activo: true,
                updated_at: nowIso,
              },
              {
                schedule_id: 'SCH-VER-003',
                tenant_id: tenant.tenant_id,
                nombre: 'Verificación Matutina Corte 10:00 AM · Tierras e Ionizadores',
                plan_type: 'VERIFICACION',
                checklist_id: defaultProtocol.id_formulario,
                checklist_nombre: defaultProtocol.nombre_formulario,
                plant_id: defaultPlant,
                org_node_id: defaultNode?.node_id || null,
                org_node_path: defaultNode?.path_materialized || 'Línea SMT 1',
                all_plant: false,
                assigned_zone_ids: defaultNode ? [defaultNode.node_id] : [],
                work_team_id: defaultTeam.team_id,
                assign_mode: 'EQUIPO',
                assignee_summary: defaultTeam.nombre,
                shift_id: defaultShift.id_turno,
                shift_ids: [defaultShift.id_turno],
                recurrence_rule: 'DAILY',
                days_of_week: [1, 2, 3, 4, 5],
                exclude_holidays: true,
                coverage_mode: 'FULL',
                random_stations_per_shift: 3,
                round_audited_asset_ids: assetIds,
                current_draw_asset_ids: assetIds.slice(0, Math.min(2, assetIds.length)),
                round_number: 1,
                planned_count: 20,
                executed_count: 18,
                on_time_count: 17,
                late_count: 1,
                expired_count: 2,
                deadline_mode: 'FIXED_CUTOFF_TIME',
                deadline_cutoff_time: '10:00',
                warning_before_minutes: 30,
                notify_channels: ['BELL', 'INTERNAL_CHAT'],
                expiry_policy: 'BLOCK_AND_ESCALATE',
                window_minutes: 120,
                activo: true,
                updated_at: nowIso,
              },
            ]
          : [];
      dirty = true;
    } else {
      for (const sch of tenant.groupAuditSchedules) {
        if (!sch.nombre || /\bundefined\b/i.test(String(sch.nombre))) {
          const team = (tenant.workTeams || []).find((t) => t.team_id === sch.work_team_id);
          const shift = (tenant.turnos || []).find((s) => s.id_turno === sch.shift_id);
          const suffix = shift
            ? `${shift.codigo_turno} ${shift.nombre_turno}`
            : team?.nombre || 'Calidad ESD';
          sch.nombre = `Verificación Técnica Rotativa · ${suffix}`;
          dirty = true;
        }
        if (!sch.deadline_mode) {
          sch.deadline_mode = sch.plan_type === 'AUDITORIA' ? 'DURATION_FROM_START' : 'END_OF_SHIFT';
          sch.deadline_duration_value = sch.plan_type === 'AUDITORIA' ? 3 : 4;
          sch.deadline_duration_unit = sch.plan_type === 'AUDITORIA' ? 'BUSINESS_DAYS' : 'HOURS';
          sch.warning_before_minutes = sch.plan_type === 'AUDITORIA' ? 1440 : 60;
          sch.notify_channels = ['BELL', 'INTERNAL_CHAT'];
          sch.expiry_policy = sch.plan_type === 'AUDITORIA' ? 'BLOCK_AND_ESCALATE' : 'ALLOW_LATE';
          dirty = true;
        }
      }
    }
  }
  return dirty;
}

export function sanitizeIamUserForClient(u) {
  return {
    employee_number: u.employee_number,
    tenant_id: u.tenant_id,
    nombre: u.nombre,
    email: u.email || null,
    phone: u.phone || null,
    badge_nfc_uid: u.badge_nfc_uid || null,
    badge_qr_code: u.badge_qr_code || null,
    payroll_site_id: u.payroll_site_id,
    payroll_cost_center: u.payroll_cost_center || null,
    operational_scopes: Array.isArray(u.operational_scopes) ? u.operational_scopes : [],
    work_team_id: u.work_team_id || null,
    base_shift_id: u.base_shift_id || null,
    status: u.status || 'ACTIVE',
    offboarding_reason: u.offboarding_reason || null,
    offboarded_at: u.offboarded_at || null,
    handover_target_employee_number: u.handover_target_employee_number || null,
    has_pin_configured: Boolean(u.pin_hash),
    failed_pin_attempts: Number(u.failed_pin_attempts || 0),
    pin_locked_until: u.pin_locked_until || null,
    has_web_password: Boolean(u.password_hash),
    totp_enabled: Boolean(u.totp_enabled),
    passkey_enrolled: Boolean(u.passkey_enrolled),
    onboarding_token_active: Boolean(
      u.onboarding_token && u.onboarding_token_expires_at && new Date(u.onboarding_token_expires_at).getTime() > Date.now()
    ),
    sso_provider: u.sso_provider || null,
    sso_groups: Array.isArray(u.sso_groups) ? u.sso_groups : [],
    last_sso_sync_at: u.last_sso_sync_at || null,
    created_at: u.created_at,
    updated_at: u.updated_at,
  };
}

export function syncIamUserBackToLegacyDirectory(tenant, iamUser) {
  if (!iamUser.email) return;
  tenant.usuarios = Array.isArray(tenant.usuarios) ? tenant.usuarios : [];
  const primaryScope = iamUser.operational_scopes?.[0];
  const idx = tenant.usuarios.findIndex((u) => String(u.email || '').toLowerCase() === iamUser.email.toLowerCase());
  const legacyRec = {
    email: iamUser.email,
    nombre: iamUser.nombre,
    employee_number: iamUser.employee_number,
    rol: primaryScope?.effective_role || 'AUDITOR',
    id_planta: primaryScope?.plant_id || iamUser.payroll_site_id || 'GLOBAL',
    activo: iamUser.status === 'ACTIVE',
    ultimo_acceso: new Date().toISOString(),
  };
  if (idx >= 0) tenant.usuarios[idx] = { ...tenant.usuarios[idx], ...legacyRec };
  else tenant.usuarios.push(legacyRec);
}

/**
 * 1. Guardar Topología Polimórfica (2..N niveles) y propagar etiquetas a toda la organización.
 */
export function saveTenantTopologySchemaRecord(tenant, payload, actor = {}) {
  const rawLevels = Array.isArray(payload?.levels) ? payload.levels : [];
  if (rawLevels.length < 2 || rawLevels.length > 10) {
    return { success: false, error: 'La topología polimórfica requiere entre 2 y 10 niveles.' };
  }
  const normalizedLevels = rawLevels.map((lvl, idx) => ({
    depth: idx + 1,
    code: String(lvl.code || `NIV_${idx + 1}`).trim().toUpperCase().replace(/[^A-Z0-9_]/g, ''),
    label: String(lvl.label || `Nivel ${idx + 1}`).trim(),
    plural_label: String(lvl.plural_label || `${lvl.label || `Nivel ${idx + 1}`}s`).trim(),
    anchor_assets: Boolean(lvl.anchor_assets),
    anchor_audits: Boolean(lvl.anchor_audits),
    show_in_nup_labels: lvl.show_in_nup_labels !== false,
    show_in_kiosk: lvl.show_in_kiosk !== false,
    show_in_bi: lvl.show_in_bi !== false,
    color_hex: String(lvl.color_hex || '#1e40af').trim(),
  }));

  if (!normalizedLevels.some((l) => l.anchor_assets) || !normalizedLevels.some((l) => l.anchor_audits)) {
    return { success: false, error: 'Define al menos un nivel ancla para Activos y otro para Auditorías.' };
  }

  const nowIso = new Date().toISOString();
  const nextSchema = {
    tenant_id: tenant.tenant_id,
    schema_name: String(payload?.schema_name || `Topología ${normalizedLevels.length} Niveles`).trim(),
    preset_code: ['COMPACT_3', 'INDUSTRIAL_5', 'CORPORATE_7', 'CUSTOM'].includes(payload?.preset_code)
      ? payload.preset_code
      : 'CUSTOM',
    levels: normalizedLevels,
    updated_at: nowIso,
    updated_by: actor.email || 'admin',
  };
  tenant.topologySchema = nextSchema;

  // Propagación retrocompatible a orgLevelLabels y orgHierarchyNodes
  const byDepth = new Map(normalizedLevels.map((l) => [l.depth, l.label]));
  tenant.orgLevelLabels = {
    level_1: byDepth.get(1) || 'Planta',
    level_2: byDepth.get(2) || 'Nave',
    level_3: byDepth.get(3) || 'Cuadrante',
    level_4: byDepth.get(4) || 'Línea',
    level_5: byDepth.get(5) || 'Estación',
  };
  for (const node of tenant.orgHierarchyNodes || []) {
    if (byDepth.has(Number(node.level_depth))) {
      node.level_type_label = byDepth.get(Number(node.level_depth));
      node.updated_at = nowIso;
    }
  }

  recordIamRevision(tenant, actor, {
    entity_type: 'TOPOLOGY_SCHEMA',
    entity_id: tenant.tenant_id,
    entity_label: nextSchema.schema_name,
    actor_email: actor.email || 'admin',
    actor_role: actor.rol || 'CLIENT_ADMIN',
    change_kind: 'UPDATE',
    change_reason: `Topología polimórfica actualizada a ${normalizedLevels.length} niveles`,
    snapshot_json: nextSchema,
  });

  return { success: true, topology_schema: nextSchema, level_labels: tenant.orgLevelLabels };
}

/**
 * 2. CRUD de Grupos Operativos Dinámicos (libres) + Matriz de Enrutamiento CAPA.
 */
export function saveTenantWorkTeamRecord(tenant, payload, actor = {}) {
  tenant.workTeams = Array.isArray(tenant.workTeams) ? tenant.workTeams : [];
  const nombre = String(payload?.nombre || '').trim();
  if (!nombre) return { success: false, error: 'El nombre del grupo operativo es obligatorio.' };

  const teamCode = String(payload?.team_code || nombre.slice(0, 12))
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  const teamId = String(payload?.team_id || `TEAM-${teamCode}`).trim();
  const nowIso = new Date().toISOString();
  const existingIdx = tenant.workTeams.findIndex((t) => t.team_id === teamId);
  const existing = existingIdx >= 0 ? tenant.workTeams[existingIdx] : null;

  const leaderEmp = payload?.lider_employee_number
    ? normalizeEmployeeNumber(payload.lider_employee_number)
    : existing?.lider_employee_number || null;
  const leaderUser = leaderEmp
    ? (tenant.iamUsers || []).find((u) => u.employee_number === leaderEmp)
    : null;

  const record = {
    team_id: teamId,
    tenant_id: tenant.tenant_id,
    team_code: teamCode,
    nombre,
    especialidad_libre: String(payload?.especialidad_libre || existing?.especialidad_libre || 'Operación EPA').trim(),
    legacy_disciplina: payload?.legacy_disciplina || existing?.legacy_disciplina || null,
    lider_employee_number: leaderEmp,
    lider_nombre: String(payload?.lider_nombre || leaderUser?.nombre || existing?.lider_nombre || 'Líder de Equipo').trim(),
    lider_email: payload?.lider_email ?? leaderUser?.email ?? existing?.lider_email ?? null,
    assigned_shift_ids: Array.isArray(payload?.assigned_shift_ids)
      ? payload.assigned_shift_ids.map(String)
      : existing?.assigned_shift_ids || [],
    assigned_plant_ids: Array.isArray(payload?.assigned_plant_ids)
      ? payload.assigned_plant_ids.map(String)
      : existing?.assigned_plant_ids || [],
    assigned_node_ids: Array.isArray(payload?.assigned_node_ids)
      ? payload.assigned_node_ids.map(String)
      : existing?.assigned_node_ids || [],
    cover_all_plant:
      typeof payload?.cover_all_plant === 'boolean'
        ? payload.cover_all_plant
        : existing?.cover_all_plant ?? !(payload?.assigned_node_ids?.length > 0),
    responsible_role_template_ids: Array.isArray(payload?.responsible_role_template_ids)
      ? payload.responsible_role_template_ids.map(String)
      : existing?.responsible_role_template_ids || [],
    member_employee_numbers: Array.isArray(payload?.member_employee_numbers)
      ? payload.member_employee_numbers.map(normalizeEmployeeNumber).filter(Boolean)
      : existing?.member_employee_numbers || [],
    sla_horas_objetivo: Math.max(1, Number(payload?.sla_horas_objetivo ?? existing?.sla_horas_objetivo ?? 8)),
    routing_rules: Array.isArray(payload?.routing_rules)
      ? payload.routing_rules.map((r, i) => ({
          rule_id: r.rule_id || `RT-${teamId}-${i + 1}`,
          trigger_source: r.trigger_source || 'AUDIT_FAIL',
          severity_min: r.severity_min || 'MEDIA',
          org_node_id: r.org_node_id || null,
          primary_team_id: r.primary_team_id || teamId,
          escalate_after_hours: Math.max(1, Number(r.escalate_after_hours || 8)),
          escalation_target_team_id: r.escalation_target_team_id || null,
          notify_leader_immediately: r.notify_leader_immediately !== false,
        }))
      : existing?.routing_rules || [],
    activo: payload?.activo !== false,
    updated_at: nowIso,
  };

  if (existingIdx >= 0) tenant.workTeams[existingIdx] = record;
  else tenant.workTeams.push(record);

  // Sincronización hacia tenant.multidisciplinaryTeams para compatibilidad CAPA/Nodos
  tenant.multidisciplinaryTeams = Array.isArray(tenant.multidisciplinaryTeams) ? tenant.multidisciplinaryTeams : [];
  const legIdx = tenant.multidisciplinaryTeams.findIndex((t) => t.team_id === teamId);
  const legMirror = {
    team_id: record.team_id,
    tenant_id: tenant.tenant_id,
    disciplina: record.legacy_disciplina || 'CALIDAD',
    nombre: record.nombre,
    lider_nombre: record.lider_nombre,
    lider_email: record.lider_email || `${record.team_code.toLowerCase()}@planta.local`,
    miembros_emails: record.lider_email ? [record.lider_email] : [],
    sla_horas_objetivo: record.sla_horas_objetivo,
    id_planta: record.assigned_plant_ids[0] || null,
    org_node_ids: record.assigned_node_ids,
    activo: record.activo,
    updated_at: nowIso,
  };
  if (legIdx >= 0) tenant.multidisciplinaryTeams[legIdx] = legMirror;
  else tenant.multidisciplinaryTeams.push(legMirror);

  recordIamRevision(tenant, actor, {
    entity_type: 'WORK_TEAM',
    entity_id: record.team_id,
    entity_label: record.nombre,
    actor_email: actor.email || 'admin',
    actor_role: actor.rol || 'CLIENT_ADMIN',
    change_kind: existing ? 'UPDATE' : 'CREATE',
    change_reason: existing ? 'Grupo operativo y matriz de escalamiento actualizados' : 'Nuevo grupo operativo creado',
    snapshot_json: record,
  });

  return { success: true, team: record, work_teams: tenant.workTeams };
}

export function deleteTenantWorkTeamRecord(tenant, teamId) {
  const before = (tenant.workTeams || []).length;
  tenant.workTeams = (tenant.workTeams || []).filter((t) => t.team_id !== teamId);
  tenant.multidisciplinaryTeams = (tenant.multidisciplinaryTeams || []).filter((t) => t.team_id !== teamId);
  if (tenant.workTeams.length === before) {
    return { success: false, error: `Grupo operativo '${teamId}' no encontrado.` };
  }
  return { success: true, work_teams: tenant.workTeams };
}

/**
 * 3. CRUD de Plantillas RBAC Multi-Planta + resolución efectiva con precedencia sobre SSO.
 */
export function saveRbacRoleTemplateRecord(tenant, payload, actor = {}) {
  tenant.rbacRoleTemplates = Array.isArray(tenant.rbacRoleTemplates) ? tenant.rbacRoleTemplates : [];
  const nombre = String(payload?.nombre || '').trim();
  const code = String(payload?.code || nombre.slice(0, 14))
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_');
  if (!nombre || !code) {
    return { success: false, error: 'Nombre y código de la Plantilla RBAC son obligatorios.' };
  }
  const templateId = String(payload?.template_id || `TPL-${code}`).trim();
  const permissions = Array.isArray(payload?.permissions) ? payload.permissions : ['KIOSK_AUDIT'];
  const isNoAccess = Boolean(payload?.is_no_access || permissions.includes('NO_ACCESS'));
  const isReadOnly = Boolean(payload?.is_read_only || isNoAccess || permissions.includes('READ_ONLY'));
  const nowIso = new Date().toISOString();

  const record = {
    template_id: templateId,
    tenant_id: tenant.tenant_id,
    code,
    nombre,
    descripcion: String(payload?.descripcion || '').trim(),
    base_role: payload?.base_role || (isReadOnly ? 'AUDITOR_EXTERNO' : 'AUDITOR'),
    permissions,
    default_modules: isNoAccess
      ? []
      : Array.isArray(payload?.default_modules) && payload.default_modules.length > 0
        ? payload.default_modules
        : ['dashboard', 'kiosco'],
    can_sign_official: !isNoAccess && !isReadOnly && payload?.can_sign_official !== false,
    is_read_only: isReadOnly,
    is_no_access: isNoAccess,
    is_system_default: Boolean(payload?.is_system_default),
    updated_at: nowIso,
  };

  const idx = tenant.rbacRoleTemplates.findIndex((t) => t.template_id === templateId);
  if (idx >= 0) tenant.rbacRoleTemplates[idx] = record;
  else tenant.rbacRoleTemplates.push(record);

  recordIamRevision(tenant, actor, {
    entity_type: 'RBAC_TEMPLATE',
    entity_id: record.template_id,
    entity_label: record.nombre,
    actor_email: actor.email || 'admin',
    actor_role: actor.rol || 'CLIENT_ADMIN',
    change_kind: idx >= 0 ? 'UPDATE' : 'CREATE',
    change_reason: 'Plantilla RBAC Multi-Planta guardada',
    snapshot_json: record,
  });

  return { success: true, template: record, role_templates: tenant.rbacRoleTemplates };
}

export function deleteRbacRoleTemplateRecord(tenant, templateId) {
  const target = (tenant.rbacRoleTemplates || []).find((t) => t.template_id === templateId);
  if (!target) return { success: false, error: 'Plantilla RBAC no encontrada.' };
  if (target.is_system_default) {
    return { success: false, error: 'Las plantillas base del sistema no pueden eliminarse (puedes clonar o editar).' };
  }
  tenant.rbacRoleTemplates = tenant.rbacRoleTemplates.filter((t) => t.template_id !== templateId);
  return { success: true, role_templates: tenant.rbacRoleTemplates };
}

export function resolveEffectivePlantAccessBackend(tenant, user, plantId) {
  const templates = tenant.rbacRoleTemplates || [];
  const tplById = new Map(templates.map((t) => [t.template_id, t]));
  const targetPlant = String(plantId || '').trim().toUpperCase();
  const scopes = Array.isArray(user?.operational_scopes) ? user.operational_scopes : [];

  const explicit =
    scopes.find((s) => String(s.plant_id || '').toUpperCase() === targetPlant && s.override_sso !== false) ||
    scopes.find((s) => String(s.plant_id || '').toUpperCase() === targetPlant) ||
    scopes.find((s) => String(s.plant_id || '').toUpperCase() === 'GLOBAL') ||
    null;

  if (explicit) {
    const tpl = tplById.get(explicit.role_template_id);
    if (tpl?.is_no_access || tpl?.permissions?.includes('NO_ACCESS')) {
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

  const userGroups = new Set((user?.sso_groups || []).map((g) => String(g).toLowerCase()));
  const matched = (tenant.ssoMappings || [])
    .filter((m) => {
      if (!m.activo) return false;
      const gMatch =
        userGroups.has(String(m.external_group_id || '').toLowerCase()) ||
        userGroups.has(String(m.external_group_label || '').toLowerCase());
      const pMatch =
        String(m.mapped_site_id || '').toUpperCase() === 'GLOBAL' ||
        String(m.mapped_site_id || '').toUpperCase() === targetPlant;
      return gMatch && pMatch;
    })
    .sort((a, b) => (a.precedence_order || 99) - (b.precedence_order || 99))[0];

  if (matched) {
    const tpl = matched.role_template_id ? tplById.get(matched.role_template_id) : null;
    return {
      allowed: user.status === 'ACTIVE' && !tpl?.is_no_access,
      source: 'SSO_GROUP_MAPPING',
      role: tpl?.base_role || matched.mapped_role,
      template_id: tpl?.template_id || null,
      template_code: tpl?.code || null,
      permissions: tpl ? [...tpl.permissions] : ['KIOSK_AUDIT'],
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

function findTemplateByCodeOrId(tenant, rawCodeOrId) {
  const clean = String(rawCodeOrId || '').trim().toUpperCase();
  if (!clean) return null;
  return (
    (tenant.rbacRoleTemplates || []).find(
      (t) =>
        t.template_id.toUpperCase() === clean ||
        t.code.toUpperCase() === clean ||
        t.nombre.toUpperCase() === clean
    ) || null
  );
}

function buildNormalizedScopes(tenant, rawScopes, fallbackPlant, fallbackTplId, actorEmail) {
  const nowIso = new Date().toISOString();
  const list = Array.isArray(rawScopes) && rawScopes.length > 0
    ? rawScopes
    : [{ plant_id: fallbackPlant, role_template_id: fallbackTplId, override_sso: true, source: 'MANUAL' }];
  return list.map((s, idx) => {
    const tpl = findTemplateByCodeOrId(tenant, s.role_template_id) || findTemplateByCodeOrId(tenant, fallbackTplId) || tenant.rbacRoleTemplates[0];
    return {
      scope_id: s.scope_id || `SCP-${Date.now()}-${idx}-${crypto.randomBytes(2).toString('hex')}`,
      plant_id: String(s.plant_id || fallbackPlant || 'PLT-AZT-01').trim(),
      org_node_id: s.org_node_id || null,
      role_template_id: tpl?.template_id || 'TPL-FLOOR-AUDITOR',
      effective_role: tpl?.base_role || 'AUDITOR',
      source: s.source || 'MANUAL',
      override_sso: s.override_sso !== false,
      rotation_id: s.rotation_id || null,
      granted_at: s.granted_at || nowIso,
      granted_by: s.granted_by || actorEmail || 'admin',
    };
  });
}

function pushTenantNotification(tenant, title, message, severity = 'INFO', plantId = null) {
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

/**
 * 4. Guardar Usuario IAM (Llave Maestra `employee_number`, correo opcional, multi-planta).
 */
export function saveTenantIamUserRecord(tenant, payload, actor = {}) {
  tenant.iamUsers = Array.isArray(tenant.iamUsers) ? tenant.iamUsers : [];
  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const nombre = String(payload?.nombre || '').trim();
  if (!empNum || empNum.length < 2) {
    return { success: false, error: 'El Número de Empleado (employee_number) es obligatorio.' };
  }
  if (!nombre) {
    return { success: false, error: 'El nombre completo del colaborador es obligatorio.' };
  }

  const nowIso = new Date().toISOString();
  const defaultPlant = tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01';
  const payrollSite = String(payload?.payroll_site_id || defaultPlant).trim();
  const idx = tenant.iamUsers.findIndex((u) => u.employee_number === empNum);
  const existing = idx >= 0 ? tenant.iamUsers[idx] : null;

  const scopes = buildNormalizedScopes(
    tenant,
    payload?.operational_scopes,
    payrollSite,
    'TPL-FLOOR-AUDITOR',
    actor.email
  );

  let pinHash = existing?.pin_hash || null;
  let pinSalt = existing?.pin_salt || null;
  let pinSetAt = existing?.pin_set_at || null;
  if (payload?.initial_pin && String(payload.initial_pin).trim().length >= 4) {
    const hashed = hashSecretWithSalt(String(payload.initial_pin).trim());
    pinHash = hashed.hash;
    pinSalt = hashed.salt;
    pinSetAt = nowIso;
  }

  const record = {
    employee_number: empNum,
    tenant_id: tenant.tenant_id,
    nombre,
    email: payload?.email ? String(payload.email).trim().toLowerCase() : null,
    phone: payload?.phone ? String(payload.phone).trim() : existing?.phone || null,
    badge_nfc_uid: payload?.badge_nfc_uid ? String(payload.badge_nfc_uid).trim().toUpperCase() : existing?.badge_nfc_uid || `NFC-${empNum}`,
    badge_qr_code: payload?.badge_qr_code ? String(payload.badge_qr_code).trim().toUpperCase() : existing?.badge_qr_code || `QR-${empNum}`,
    payroll_site_id: payrollSite,
    payroll_cost_center: payload?.payroll_cost_center ?? existing?.payroll_cost_center ?? null,
    operational_scopes: scopes,
    work_team_id: payload?.work_team_id ?? existing?.work_team_id ?? null,
    base_shift_id: payload?.base_shift_id ?? existing?.base_shift_id ?? null,
    status: payload?.status || existing?.status || 'ACTIVE',
    offboarding_reason: existing?.offboarding_reason || null,
    offboarded_at: existing?.offboarded_at || null,
    handover_target_employee_number: existing?.handover_target_employee_number || null,
    pin_hash: pinHash,
    pin_salt: pinSalt,
    pin_set_at: pinSetAt,
    failed_pin_attempts: existing?.failed_pin_attempts || 0,
    pin_locked_until: existing?.pin_locked_until || null,
    password_hash: existing?.password_hash || null,
    password_salt: existing?.password_salt || null,
    totp_secret: existing?.totp_secret || null,
    totp_enabled: Boolean(existing?.totp_enabled),
    passkey_enrolled: Boolean(existing?.passkey_enrolled),
    onboarding_token: existing?.onboarding_token || null,
    onboarding_token_expires_at: existing?.onboarding_token_expires_at || null,
    sso_provider: payload?.sso_provider ?? existing?.sso_provider ?? null,
    sso_groups: Array.isArray(payload?.sso_groups) ? payload.sso_groups : existing?.sso_groups || [],
    last_sso_sync_at: existing?.last_sso_sync_at || null,
    created_at: existing?.created_at || nowIso,
    updated_at: nowIso,
  };

  if (idx >= 0) tenant.iamUsers[idx] = record;
  else tenant.iamUsers.push(record);

  syncIamUserBackToLegacyDirectory(tenant, record);
  recordIamRevision(tenant, actor, {
    entity_type: 'IAM_USER_LIFECYCLE',
    entity_id: empNum,
    entity_label: `${empNum} · ${nombre}`,
    actor_email: actor.email || 'admin',
    actor_role: actor.rol || 'CLIENT_ADMIN',
    change_kind: existing ? 'UPDATE' : 'CREATE',
    change_reason: existing ? 'Perfil IAM / Alcances Multi-Planta actualizados' : 'Alta de colaborador por Número de Empleado',
    snapshot_json: sanitizeIamUserForClient(record),
  });

  return { success: true, user: sanitizeIamUserForClient(record) };
}

/**
 * 5. Sincronización de Nómina (AD / Google Workspace / RH) SIN revocar alcances operativos.
 */
export function syncPayrollSiteFromExternalIdp(tenant, payload, actor = {}) {
  const empNum = normalizeEmployeeNumber(payload?.employee_number);
  const newPayrollSite = String(payload?.new_payroll_site_id || '').trim();
  const provider = String(payload?.provider || 'MICROSOFT_ENTRA_OIDC').trim();
  const user = (tenant.iamUsers || []).find((u) => u.employee_number === empNum);
  if (!user) return { success: false, error: `Colaborador '${empNum}' no encontrado.` };
  if (!newPayrollSite) return { success: false, error: 'new_payroll_site_id es obligatorio.' };

  const previousPayroll = user.payroll_site_id;
  const preservedScopes = JSON.parse(JSON.stringify(user.operational_scopes || []));
  const nowIso = new Date().toISOString();

  user.payroll_site_id = newPayrollSite;
  user.sso_provider = provider;
  user.last_sso_sync_at = nowIso;
  if (Array.isArray(payload?.sso_groups)) user.sso_groups = [...payload.sso_groups];
  user.updated_at = nowIso;

  // Regla de oro: nunca revocar operational_scopes[] por cambio de nómina
  if (tenant.lifecyclePolicy?.preserve_operational_scopes_on_payroll_sync !== false) {
    user.operational_scopes = preservedScopes;
  }

  let notifiedAdmin = false;
  if (previousPayroll !== newPayrollSite && tenant.lifecyclePolicy?.notify_admin_on_payroll_change !== false) {
    pushTenantNotification(
      tenant,
      `Cambio de Nómina detectado (${empNum})`,
      `${provider} actualizó la planta de nómina de ${user.nombre} (${previousPayroll} → ${newPayrollSite}). Sus ${preservedScopes.length} alcances operativos fueron conservados intactos.`,
      'WARNING',
      newPayrollSite
    );
    notifiedAdmin = true;
  }

  recordIamRevision(tenant, actor, {
    entity_type: 'IAM_USER_LIFECYCLE',
    entity_id: empNum,
    entity_label: `${empNum} · ${user.nombre}`,
    actor_email: actor.email || `${provider.toLowerCase()}@sync`,
    actor_role: actor.rol || 'SYSTEM_SYNC',
    change_kind: 'UPDATE',
    change_reason: `Sincronización de nómina (${previousPayroll} → ${newPayrollSite}) preservando operación`,
    snapshot_json: sanitizeIamUserForClient(user),
  });

  return {
    success: true,
    employee_number: empNum,
    previous_payroll_site_id: previousPayroll,
    new_payroll_site_id: newPayrollSite,
    operational_scopes_preserved: user.operational_scopes,
    admin_notified: notifiedAdmin,
    user: sanitizeIamUserForClient(user),
  };
}

function parseOperationalScopesRaw(tenant, rawStr, fallbackPlant, fallbackTplCode) {
  const fallbackTpl = findTemplateByCodeOrId(tenant, fallbackTplCode) || findTemplateByCodeOrId(tenant, 'FLOOR_AUDITOR');
  const clean = String(rawStr || '').trim();
  if (!clean) {
    return [
      {
        plant_id: fallbackPlant,
        org_node_id: null,
        role_template_id: fallbackTpl?.template_id || 'TPL-FLOOR-AUDITOR',
        source: 'BULK_IMPORT',
        override_sso: true,
      },
    ];
  }
  return clean
    .split(/[;|]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((segment) => {
      const [plantPart, tplPart, nodePart] = segment.split(':').map((x) => String(x || '').trim());
      const tpl = findTemplateByCodeOrId(tenant, tplPart || fallbackTplCode) || fallbackTpl;
      return {
        plant_id: plantPart || fallbackPlant,
        org_node_id: nodePart || null,
        role_template_id: tpl?.template_id || 'TPL-FLOOR-AUDITOR',
        source: 'BULK_IMPORT',
        override_sso: true,
      };
    });
}

function resolveTeamIdFromCode(tenant, rawCode) {
  const clean = String(rawCode || '').trim().toUpperCase();
  if (!clean) return null;
  const found = (tenant.workTeams || []).find(
    (t) => t.team_id.toUpperCase() === clean || t.team_code.toUpperCase() === clean || t.nombre.toUpperCase() === clean
  );
  return found?.team_id || null;
}

function resolveShiftIdFromCode(tenant, rawCode) {
  const clean = String(rawCode || '').trim().toUpperCase();
  if (!clean) return null;
  const found = (tenant.turnos || []).find(
    (s) =>
      String(s.id_turno || '').toUpperCase() === clean ||
      String(s.codigo || '').toUpperCase() === clean ||
      String(s.nombre || '').toUpperCase() === clean
  );
  return found?.id_turno || null;
}

function summarizeScopesText(scopes) {
  return (scopes || [])
    .map((s) => `${s.plant_id}:${s.role_template_id}${s.org_node_id ? `@${s.org_node_id}` : ''}`)
    .sort()
    .join('; ');
}

function computeBulkUserDiffs(tenant, existing, row, parsedScopes, teamId, shiftId) {
  const guarded = new Set(tenant.lifecyclePolicy?.approval_required_fields || []);
  const diffs = [];
  if (row.payroll_site_id && row.payroll_site_id !== existing.payroll_site_id) {
    diffs.push({
      field: 'payroll_site_id',
      label: 'Planta de Nómina',
      before_value: existing.payroll_site_id,
      after_value: row.payroll_site_id,
      requires_approval: guarded.has('payroll_site_id'),
      proposed_payload: row.payroll_site_id,
    });
  }
  const beforeScopeStr = summarizeScopesText(existing.operational_scopes);
  const afterScopeStr = summarizeScopesText(parsedScopes);
  if (afterScopeStr && afterScopeStr !== beforeScopeStr) {
    const beforeTpls = (existing.operational_scopes || []).map((s) => s.role_template_id).sort().join(',');
    const afterTpls = parsedScopes.map((s) => s.role_template_id).sort().join(',');
    const fieldKey = beforeTpls !== afterTpls && guarded.has('rbac_template') ? 'rbac_template' : 'operational_scopes';
    diffs.push({
      field: fieldKey,
      label: fieldKey === 'rbac_template' ? 'Plantilla RBAC / Alcances' : 'Plantas / Cuadrantes Operativos',
      before_value: beforeScopeStr || 'Sin asignación',
      after_value: afterScopeStr,
      requires_approval: guarded.has('operational_scopes') || guarded.has('rbac_template'),
      proposed_payload: parsedScopes,
    });
  }
  if (teamId && teamId !== existing.work_team_id) {
    diffs.push({
      field: 'work_team_id',
      label: 'Grupo Operativo',
      before_value: existing.work_team_id || 'Sin grupo',
      after_value: teamId,
      requires_approval: guarded.has('work_team_id'),
      proposed_payload: teamId,
    });
  }
  if (shiftId && shiftId !== existing.base_shift_id) {
    diffs.push({
      field: 'base_shift_id',
      label: 'Turno Base',
      before_value: existing.base_shift_id || 'Sin turno',
      after_value: shiftId,
      requires_approval: guarded.has('base_shift_id'),
      proposed_payload: shiftId,
    });
  }
  if (row.nombre && row.nombre !== existing.nombre) {
    diffs.push({
      field: 'nombre',
      label: 'Nombre Completo',
      before_value: existing.nombre,
      after_value: row.nombre,
      requires_approval: false,
      proposed_payload: row.nombre,
    });
  }
  return diffs;
}

/**
 * 6. Vista previa de Importación / Actualización Masiva Excel/CSV.
 */
export function previewBulkUsersImportRecord(tenant, rowsInput) {
  const rows = Array.isArray(rowsInput) ? rowsInput : [];
  const defaultPlant = tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01';
  const summary = {
    total_rows: rows.length,
    creates: 0,
    direct_updates: 0,
    pending_approval_updates: 0,
    unchanged: 0,
    errors: 0,
    duplicates: 0,
    missing_active_count: 0,
  };
  const previewRows = [];
  const seenEmpNumbers = new Map();

  rows.forEach((raw, idx) => {
    const rowNumber = Number(raw?.row_number || idx + 2);
    const empNum = normalizeEmployeeNumber(raw?.employee_number);
    const nombre = String(raw?.nombre || '').trim();
    const payrollSite = String(raw?.payroll_site_id || defaultPlant).trim();
    const errors = [];
    const warnings = [];
    let isDuplicate = false;

    if (!empNum) errors.push('Falta ID Empleado obligatorio.');
    if (!nombre) errors.push('Falta Nombre Completo.');
    if (raw?.initial_pin && String(raw.initial_pin).trim().length < 4) {
      errors.push('PIN inicial debe tener al menos 4 dígitos.');
    }

    if (empNum && seenEmpNumbers.has(empNum)) {
      isDuplicate = true;
      errors.push(`ID Empleado '${empNum}' duplicado en este archivo (ya apareció en la fila ${seenEmpNumbers.get(empNum)}).`);
    } else if (empNum) {
      seenEmpNumbers.set(empNum, rowNumber);
    }

    const parsedScopes = parseOperationalScopesRaw(tenant, raw?.operational_scopes_raw, payrollSite, raw?.role_template_code);
    const teamId = resolveTeamIdFromCode(tenant, raw?.work_team_code);
    const shiftId = resolveShiftIdFromCode(tenant, raw?.base_shift_code);
    if (raw?.work_team_code && !teamId) warnings.push(`Grupo '${raw.work_team_code}' no encontrado; se omitirá.`);
    if (raw?.base_shift_code && !shiftId) warnings.push(`Turno '${raw.base_shift_code}' no encontrado; se omitirá.`);

    if (errors.length > 0) {
      summary.errors++;
      if (isDuplicate) summary.duplicates++;
      previewRows.push({
        row_number: rowNumber,
        employee_number: empNum || '(VACÍO)',
        nombre: nombre || '—',
        action: 'ERROR',
        is_duplicate: isDuplicate,
        errors,
        warnings,
        diffs: [],
        raw_row: raw,
      });
      return;
    }

    const existing = (tenant.iamUsers || []).find((u) => u.employee_number === empNum);
    if (!existing) {
      summary.creates++;
      previewRows.push({
        row_number: rowNumber,
        employee_number: empNum,
        nombre,
        action: 'CREATE',
        is_duplicate: false,
        errors,
        warnings,
        diffs: [],
        normalized: { ...raw, row_number: rowNumber, employee_number: empNum, nombre, payroll_site_id: payrollSite },
        raw_row: raw,
      });
      return;
    }

    const diffs = computeBulkUserDiffs(tenant, existing, { ...raw, nombre, payroll_site_id: payrollSite }, parsedScopes, teamId, shiftId);
    if (diffs.length === 0) {
      summary.unchanged++;
      previewRows.push({
        row_number: rowNumber,
        employee_number: empNum,
        nombre,
        action: 'UNCHANGED',
        is_duplicate: false,
        errors,
        warnings,
        diffs: [],
        raw_row: raw,
      });
      return;
    }

    const needsApproval = diffs.some((d) => d.requires_approval);
    if (needsApproval) summary.pending_approval_updates++;
    else summary.direct_updates++;

    previewRows.push({
      row_number: rowNumber,
      employee_number: empNum,
      nombre,
      action: needsApproval ? 'UPDATE_PENDING_APPROVAL' : 'UPDATE_DIRECT',
      is_duplicate: false,
      errors,
      warnings,
      diffs: diffs.map(({ proposed_payload: _p, ...clean }) => clean),
      normalized: { ...raw, row_number: rowNumber, employee_number: empNum, nombre, payroll_site_id: payrollSite },
      raw_row: raw,
    });
  });

  // Detección segura de posibles bajas (colaboradores activos que NO vienen en este archivo)
  // Jamás se borran ni desactivan automáticamente sin confirmación explícita del administrador.
  const teamsById = new Map((tenant.workTeams || []).map((t) => [t.team_id, t.nombre]));
  const shiftsById = new Map((tenant.turnos || []).map((s) => [s.id_turno, s.nombre]));
  const missingActiveUsers =
    seenEmpNumbers.size > 0
      ? (tenant.iamUsers || [])
          .filter((u) => u.status === 'ACTIVE' && u.employee_number && !seenEmpNumbers.has(u.employee_number))
          .map((u) => ({
            employee_number: u.employee_number,
            nombre: u.nombre,
            email: u.email || null,
            payroll_site_id: u.payroll_site_id || defaultPlant,
            work_team_id: u.work_team_id || null,
            work_team_name: u.work_team_id ? teamsById.get(u.work_team_id) || u.work_team_id : null,
            base_shift_id: u.base_shift_id || null,
            base_shift_name: u.base_shift_id ? shiftsById.get(u.base_shift_id) || u.base_shift_id : null,
            status: u.status,
          }))
      : [];
  summary.missing_active_count = missingActiveUsers.length;

  return { success: true, summary, rows: previewRows, missing_active_users: missingActiveUsers };
}

/**
 * 7. Ejecutar Importación / Actualización Masiva (crea altas, aplica cambios directos, encola Diffs protegidos
 *    y opcionalmente encola solicitudes de baja SOLO para los ausentes confirmados explícitamente por el admin).
 */
export function commitBulkUsersImportRecord(tenant, rowsInput, options = {}, actor = {}) {
  const rows = Array.isArray(rowsInput) ? rowsInput : [];
  const source = options.source || 'BULK_EXCEL';
  const defaultPlant = tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01';
  let createdCount = 0;
  let updatedCount = 0;
  let queuedApprovalCount = 0;
  let offboardingQueuedCount = 0;
  let skippedErrorCount = 0;
  let payrollChangeAlerts = 0;
  const createdChangeRequestIds = [];
  const seenCommitEmp = new Set();

  for (const raw of rows) {
    const empNum = normalizeEmployeeNumber(raw?.employee_number);
    const nombre = String(raw?.nombre || '').trim();
    const payrollSite = String(raw?.payroll_site_id || defaultPlant).trim();
    if (!empNum || !nombre || seenCommitEmp.has(empNum)) {
      skippedErrorCount++;
      continue;
    }
    if (raw?.initial_pin && String(raw.initial_pin).trim().length < 4) {
      skippedErrorCount++;
      continue;
    }
    seenCommitEmp.add(empNum);

    const parsedScopes = parseOperationalScopesRaw(tenant, raw?.operational_scopes_raw, payrollSite, raw?.role_template_code);
    const teamId = resolveTeamIdFromCode(tenant, raw?.work_team_code);
    const shiftId = resolveShiftIdFromCode(tenant, raw?.base_shift_code);
    const existing = (tenant.iamUsers || []).find((u) => u.employee_number === empNum);

    if (!existing) {
      saveTenantIamUserRecord(
        tenant,
        {
          employee_number: empNum,
          nombre,
          email: raw?.email || null,
          badge_nfc_uid: raw?.badge_nfc_uid || undefined,
          payroll_site_id: payrollSite,
          operational_scopes: parsedScopes,
          work_team_id: teamId,
          base_shift_id: shiftId,
          initial_pin: raw?.initial_pin || undefined,
          status: raw?.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
        },
        actor
      );
      createdCount++;
      continue;
    }

    // Si solo cambió nómina y no se enviaron alcances explícitos nuevos, preservar operación
    const scopesForDiff = raw?.operational_scopes_raw || raw?.role_template_code ? parsedScopes : existing.operational_scopes;
    const diffs = computeBulkUserDiffs(tenant, existing, { ...raw, nombre, payroll_site_id: payrollSite }, scopesForDiff, teamId, shiftId);
    if (diffs.length === 0) continue;

    const gatedDiffs = diffs.filter((d) => d.requires_approval);
    const directDiffs = diffs.filter((d) => !d.requires_approval);

    for (const d of directDiffs) {
      if (d.field === 'nombre') existing.nombre = String(d.proposed_payload);
      if (d.field === 'payroll_site_id') {
        const res = syncPayrollSiteFromExternalIdp(tenant, { employee_number: empNum, new_payroll_site_id: d.proposed_payload, provider: source }, actor);
        if (res.admin_notified) payrollChangeAlerts++;
      }
      if (d.field === 'operational_scopes' || d.field === 'rbac_template') {
        existing.operational_scopes = buildNormalizedScopes(tenant, d.proposed_payload, existing.payroll_site_id, 'TPL-FLOOR-AUDITOR', actor.email);
      }
      if (d.field === 'work_team_id') existing.work_team_id = String(d.proposed_payload);
      if (d.field === 'base_shift_id') existing.base_shift_id = String(d.proposed_payload);
    }
    if (directDiffs.length > 0) {
      existing.updated_at = new Date().toISOString();
      syncIamUserBackToLegacyDirectory(tenant, existing);
      updatedCount++;
    }

    if (gatedDiffs.length > 0) {
      const reqId = `CHG-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      tenant.pendingChangeRequests = Array.isArray(tenant.pendingChangeRequests) ? tenant.pendingChangeRequests : [];
      tenant.pendingChangeRequests.unshift({
        request_id: reqId,
        tenant_id: tenant.tenant_id,
        request_kind: 'ATTRIBUTE_UPDATE_DIFF',
        source,
        employee_number: empNum,
        employee_name: existing.nombre,
        offboarding_reason: null,
        changes: gatedDiffs.map((gd, idx) => ({
          change_id: `${reqId}-F${idx + 1}`,
          field: gd.field,
          label: gd.label,
          before_value: gd.before_value,
          after_value: gd.after_value,
          proposed_payload: gd.proposed_payload,
          status: 'PENDING',
          decided_by: null,
          decided_at: null,
        })),
        status: 'PENDING',
        created_at: new Date().toISOString(),
        resolved_at: null,
        resolved_by: null,
      });
      createdChangeRequestIds.push(reqId);
      queuedApprovalCount++;
    }
  }

  // Solo si el administrador marcó EXPLÍCITAMENTE colaboradores ausentes para revisión de baja:
  // jamás borra ni desactiva automáticamente — encola solicitud formal de OFFBOARDING en Bajas y Cambios.
  const confirmedMissingList = Array.isArray(options?.confirm_missing_offboarding_employee_numbers)
    ? options.confirm_missing_offboarding_employee_numbers.map((x) => normalizeEmployeeNumber(x)).filter(Boolean)
    : [];
  if (confirmedMissingList.length > 0) {
    tenant.pendingChangeRequests = Array.isArray(tenant.pendingChangeRequests) ? tenant.pendingChangeRequests : [];
    for (const missingEmp of new Set(confirmedMissingList)) {
      if (seenCommitEmp.has(missingEmp)) continue;
      const targetUser = (tenant.iamUsers || []).find(
        (u) => u.employee_number === missingEmp && u.status === 'ACTIVE'
      );
      if (!targetUser) continue;
      const reqId = `OFF-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      tenant.pendingChangeRequests.unshift({
        request_id: reqId,
        tenant_id: tenant.tenant_id,
        request_kind: 'OFFBOARDING_REQUEST',
        source,
        employee_number: targetUser.employee_number,
        employee_name: targetUser.nombre,
        offboarding_reason: 'AUSENTE_EN_CONCILIACION_MASIVA',
        changes: [
          {
            change_id: `${reqId}-F1`,
            field: 'status',
            label: 'Posible baja (Ausente en archivo de conciliación masiva)',
            before_value: 'ACTIVE',
            after_value: 'OFFBOARDED',
            proposed_payload: 'OFFBOARDED',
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
      createdChangeRequestIds.push(reqId);
      offboardingQueuedCount++;
      queuedApprovalCount++;
    }
  }

  return {
    success: true,
    created_count: createdCount,
    updated_count: updatedCount,
    queued_approval_count: queuedApprovalCount,
    offboarding_queued_count: offboardingQueuedCount,
    skipped_error_count: skippedErrorCount,
    created_change_request_ids: createdChangeRequestIds,
    payroll_change_alerts: payrollChangeAlerts,
  };
}

export function buildIamOrgWorkspaceOverview(tenant) {
  return {
    success: true,
    topology_schema: tenant.topologySchema,
    work_teams: tenant.workTeams || [],
    role_templates: tenant.rbacRoleTemplates || [],
    iam_users: (tenant.iamUsers || []).map(sanitizeIamUserForClient),
    qr_gate_policy: tenant.qrOnboardingGatePolicy,
    self_registration_links: tenant.selfRegistrationLinks || [],
    qr_onboarding_requests: tenant.qrOnboardingRequests || [],
    lifecycle_policy: tenant.lifecyclePolicy,
    pending_change_requests: tenant.pendingChangeRequests || [],
    roster_rotations: tenant.rosterRotations || [],
    group_audit_schedules: tenant.groupAuditSchedules || [],
  };
}
