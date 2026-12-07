import crypto from 'node:crypto';
import { normalizeControlPlaneRole } from './ola5Sprint1Engine.mjs';
import { appendEntityRevision, ensureRevisionLedgerStore } from './revisionLedgerEngine.mjs';

/**
 * ============================================================================
 * 🏛️ CONTROL PLANE DOMAIN AREA CONFIGURATION ENGINE (OLA C7)
 * ============================================================================
 * Autonomía administrativa por dominio interno con aislamiento estricto:
 *  - COMMERCIAL : Comercial y Ventas (SAAS_SALES_B2B, SAAS_MARKETING_GROWTH, SAAS_OWNER)
 *  - SUPPORT    : Operativo y Mesa de Soporte (SAAS_SUPPORT_L1, SAAS_SUPPORT_L2, SAAS_OPS, SAAS_OWNER)
 *  - CORPORATE  : Corporativo y Dirección (SAAS_CORPORATE_DIRECTOR, SAAS_PRODUCT_ANALYST, SAAS_OWNER)
 *  - MASTER     : Gobierno Maestro Transversal (Exclusivo SAAS_OWNER)
 */

export const DOMAIN_LABELS_ES = {
  COMMERCIAL: 'Comercial y Ventas',
  SUPPORT: 'Operativo y Mesa de Soporte',
  CORPORATE: 'Corporativo y Dirección',
  MASTER: 'Panel Maestro de Plataforma',
};

export const DOMAIN_SUBMODULES = {
  COMMERCIAL: [
    { key: 'altas_clientes', label: 'Altas y Cuentas de Clientes', description: 'Registro de empresas, pruebas activas y seguimiento de avance.' },
    { key: 'oportunidades', label: 'Oportunidades en Plantas', description: 'Seguimiento de prospectos y necesidades comerciales detectadas.' },
    { key: 'cotizaciones_pedidos', label: 'Cotizaciones y Pedidos', description: 'Creación de cotizaciones, descuentos y cierre de pedidos.' },
    { key: 'portal_comercial', label: 'Vitrina Web y Planes', description: 'Edición de páginas públicas y precios de planes.' },
  ],
  SUPPORT: [
    { key: 'bandeja_regional', label: 'Bandeja Regional de Solicitudes', description: 'Atención de tickets, prioridades y tiempos de respuesta.' },
    { key: 'asistente_solucion', label: 'Asistente de Solución', description: 'Guías técnicas y diagnóstico guiado para agentes.' },
    { key: 'acceso_temporal', label: 'Acceso Temporal Autorizado (24h)', description: 'Sesiones de soporte remoto aprobadas por el cliente.' },
    { key: 'escalamiento_especialista', label: 'Escalamiento a Especialistas', description: 'Resolución avanzada de incidencias de segundo nivel.' },
  ],
  CORPORATE: [
    { key: 'ingresos_suscripciones', label: 'Ingresos y Suscripciones', description: 'Indicadores financieros recurrentes y crecimiento regional.' },
    { key: 'demanda_proveedores', label: 'Demanda y Proveedores', description: 'Ranking de productos solicitados y desempeño de proveedores.' },
    { key: 'mejora_continua', label: 'Mejora Continua del Producto', description: 'Indicadores de experiencia de usuario y adopción.' },
    { key: 'auditoria_interna', label: 'Auditoría e Historial General', description: 'Consulta de historial de cambios y cumplimiento interno.' },
  ],
};

export function resolveAllowedDomainsForSession(session) {
  const canonical = normalizeControlPlaneRole(session?.rol);
  if (!canonical) return [];
  if (canonical === 'SAAS_OWNER') return ['COMMERCIAL', 'SUPPORT', 'CORPORATE', 'MASTER'];
  if (canonical === 'SAAS_SALES_B2B' || canonical === 'SAAS_MARKETING_GROWTH') return ['COMMERCIAL'];
  if (canonical === 'SAAS_SUPPORT_L1' || canonical === 'SAAS_SUPPORT_L2') return ['SUPPORT'];
  if (canonical === 'SAAS_CORPORATE_DIRECTOR' || canonical === 'SAAS_PRODUCT_ANALYST') return ['CORPORATE'];
  return [];
}

export function assertCanManageDomain(session, domain) {
  const normalized = String(domain || '').trim().toUpperCase();
  const allowed = resolveAllowedDomainsForSession(session);
  if (!['COMMERCIAL', 'SUPPORT', 'CORPORATE', 'MASTER'].includes(normalized)) {
    return { ok: false, code: 'INVALID_DOMAIN', error: `Área desconocida: '${domain}'.` };
  }
  if (!allowed.includes(normalized)) {
    return {
      ok: false,
      code: 'DOMAIN_ISOLATION_DENIED',
      error: `Acceso restringido: tu perfil (${session?.rol || 'SIN_ROL'}) solo puede administrar su propia área (${allowed.join(', ') || 'ninguna'}) y no puede modificar '${DOMAIN_LABELS_ES[normalized]}'.`,
    };
  }
  return { ok: true, domain: normalized, allowed };
}

function buildInitialDomainConfigStore(nowIso) {
  return {
    profiles: [
      // COMMERCIAL
      {
        profile_id: 'PRF-COM-MANAGER',
        domain: 'COMMERCIAL',
        nombre: 'Gerente Comercial',
        descripcion: 'Control total de oportunidades, cotizaciones, aprobación de descuentos y gestión del equipo de ventas.',
        base_role: 'SAAS_SALES_B2B',
        submodule_permissions: {
          altas_clientes: ['VIEW', 'CREATE_EDIT', 'APPROVE', 'EXPORT'],
          oportunidades: ['VIEW', 'CREATE_EDIT', 'APPROVE', 'EXPORT'],
          cotizaciones_pedidos: ['VIEW', 'CREATE_EDIT', 'APPROVE', 'EXPORT'],
          portal_comercial: ['VIEW', 'CREATE_EDIT'],
        },
        is_system_default: true,
        updated_at: nowIso,
      },
      {
        profile_id: 'PRF-COM-EXEC',
        domain: 'COMMERCIAL',
        nombre: 'Ejecutivo de Ventas',
        descripcion: 'Seguimiento de cartera, alta de clientes en prueba y generación de cotizaciones dentro del descuento permitido.',
        base_role: 'SAAS_SALES_B2B',
        submodule_permissions: {
          altas_clientes: ['VIEW', 'CREATE_EDIT'],
          oportunidades: ['VIEW', 'CREATE_EDIT', 'EXPORT'],
          cotizaciones_pedidos: ['VIEW', 'CREATE_EDIT'],
          portal_comercial: ['VIEW'],
        },
        is_system_default: true,
        updated_at: nowIso,
      },
      {
        profile_id: 'PRF-COM-QUOTER',
        domain: 'COMMERCIAL',
        nombre: 'Cotizador',
        descripcion: 'Elaboración de propuestas comerciales y exportación de cotizaciones sin aprobación de descuentos especiales.',
        base_role: 'SAAS_SALES_B2B',
        submodule_permissions: {
          altas_clientes: ['VIEW'],
          oportunidades: ['VIEW'],
          cotizaciones_pedidos: ['VIEW', 'CREATE_EDIT', 'EXPORT'],
          portal_comercial: ['VIEW'],
        },
        is_system_default: true,
        updated_at: nowIso,
      },
      {
        profile_id: 'PRF-COM-READONLY',
        domain: 'COMMERCIAL',
        nombre: 'Solo Consulta Comercial',
        descripcion: 'Consulta de avances comerciales y exportación de reportes sin edición.',
        base_role: 'SAAS_SALES_B2B',
        submodule_permissions: {
          altas_clientes: ['VIEW'],
          oportunidades: ['VIEW', 'EXPORT'],
          cotizaciones_pedidos: ['VIEW'],
          portal_comercial: ['VIEW'],
        },
        is_system_default: true,
        updated_at: nowIso,
      },

      // SUPPORT
      {
        profile_id: 'PRF-SUP-COORD',
        domain: 'SUPPORT',
        nombre: 'Coordinador de Soporte',
        descripcion: 'Gestiona equipos regionales, tiempos límite de atención, guardias y escalamientos a especialistas.',
        base_role: 'SAAS_SUPPORT_L2',
        submodule_permissions: {
          bandeja_regional: ['VIEW', 'CREATE_EDIT', 'APPROVE', 'EXPORT'],
          asistente_solucion: ['VIEW', 'CREATE_EDIT'],
          acceso_temporal: ['VIEW', 'CREATE_EDIT', 'APPROVE'],
          escalamiento_especialista: ['VIEW', 'CREATE_EDIT', 'APPROVE'],
        },
        is_system_default: true,
        updated_at: nowIso,
      },
      {
        profile_id: 'PRF-SUP-AGENT',
        domain: 'SUPPORT',
        nombre: 'Agente de Atención',
        descripcion: 'Atiende solicitudes de primera línea en su región y consulta guías de solución.',
        base_role: 'SAAS_SUPPORT_L1',
        submodule_permissions: {
          bandeja_regional: ['VIEW', 'CREATE_EDIT'],
          asistente_solucion: ['VIEW'],
          acceso_temporal: ['VIEW'],
          escalamiento_especialista: ['VIEW'],
        },
        is_system_default: true,
        updated_at: nowIso,
      },
      {
        profile_id: 'PRF-SUP-SPEC',
        domain: 'SUPPORT',
        nombre: 'Especialista Técnico',
        descripcion: 'Resuelve incidencias escaladas y ejecuta diagnósticos con Acceso Temporal Autorizado.',
        base_role: 'SAAS_SUPPORT_L2',
        submodule_permissions: {
          bandeja_regional: ['VIEW', 'CREATE_EDIT', 'EXPORT'],
          asistente_solucion: ['VIEW', 'CREATE_EDIT'],
          acceso_temporal: ['VIEW', 'CREATE_EDIT'],
          escalamiento_especialista: ['VIEW', 'CREATE_EDIT', 'APPROVE'],
        },
        is_system_default: true,
        updated_at: nowIso,
      },

      // CORPORATE
      {
        profile_id: 'PRF-CORP-DIR',
        domain: 'CORPORATE',
        nombre: 'Director Ejecutivo',
        descripcion: 'Visibilidad integral de ingresos, demanda de productos, proveedores y metas corporativas.',
        base_role: 'SAAS_CORPORATE_DIRECTOR',
        submodule_permissions: {
          ingresos_suscripciones: ['VIEW', 'APPROVE', 'EXPORT'],
          demanda_proveedores: ['VIEW', 'APPROVE', 'EXPORT'],
          mejora_continua: ['VIEW', 'APPROVE', 'EXPORT'],
          auditoria_interna: ['VIEW', 'EXPORT'],
        },
        is_system_default: true,
        updated_at: nowIso,
      },
      {
        profile_id: 'PRF-CORP-FIN',
        domain: 'CORPORATE',
        nombre: 'Analista Financiero',
        descripcion: 'Seguimiento de ingresos recurrentes, proyecciones y exportación de reportes ejecutivos.',
        base_role: 'SAAS_CORPORATE_DIRECTOR',
        submodule_permissions: {
          ingresos_suscripciones: ['VIEW', 'EXPORT'],
          demanda_proveedores: ['VIEW', 'EXPORT'],
          mejora_continua: ['VIEW'],
          auditoria_interna: ['VIEW'],
        },
        is_system_default: true,
        updated_at: nowIso,
      },
      {
        profile_id: 'PRF-CORP-AUD',
        domain: 'CORPORATE',
        nombre: 'Auditor Interno',
        descripcion: 'Revisión de cumplimiento, historial de cambios y exportación de evidencias internas.',
        base_role: 'SAAS_PRODUCT_ANALYST',
        submodule_permissions: {
          ingresos_suscripciones: ['VIEW'],
          demanda_proveedores: ['VIEW'],
          mejora_continua: ['VIEW', 'EXPORT'],
          auditoria_interna: ['VIEW', 'EXPORT'],
        },
        is_system_default: true,
        updated_at: nowIso,
      },
    ],
    members: [
      {
        member_id: 'MEM-COM-01',
        domain: 'COMMERCIAL',
        nombre: 'Sofía Ramírez',
        email: 'sofia.ramirez@esdcloud.io',
        employee_code: 'INT-COM-01',
        profile_id: 'PRF-COM-MANAGER',
        region_or_portfolio: 'México Norte y Bajío · Cuentas Enterprise',
        group_id: 'GRP-COM-NORTE',
        status: 'ACTIVE',
        corporate_access_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        member_id: 'MEM-COM-02',
        domain: 'COMMERCIAL',
        nombre: 'Diego Castillo',
        email: 'diego.castillo@esdcloud.io',
        employee_code: 'INT-COM-02',
        profile_id: 'PRF-COM-EXEC',
        region_or_portfolio: 'Crecimiento Digital y Planes',
        group_id: 'GRP-COM-GROWTH',
        status: 'ACTIVE',
        corporate_access_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        member_id: 'MEM-SUP-01',
        domain: 'SUPPORT',
        nombre: 'Héctor Navarro',
        email: 'hector.navarro@esdcloud.io',
        employee_code: 'INT-SUP-01',
        profile_id: 'PRF-SUP-COORD',
        region_or_portfolio: 'México Norte y Bajío',
        group_id: 'GRP-SUP-NORTE',
        status: 'ACTIVE',
        corporate_access_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        member_id: 'MEM-SUP-02',
        domain: 'SUPPORT',
        nombre: 'Valeria Soto',
        email: 'valeria.soto@esdcloud.io',
        employee_code: 'INT-SUP-02',
        profile_id: 'PRF-SUP-AGENT',
        region_or_portfolio: 'Bajío y Centro',
        group_id: 'GRP-SUP-BAJIO',
        status: 'ACTIVE',
        corporate_access_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        member_id: 'MEM-CORP-01',
        domain: 'CORPORATE',
        nombre: 'Patricia Vega',
        email: 'patricia.vega@esdcloud.io',
        employee_code: 'INT-CORP-01',
        profile_id: 'PRF-CORP-DIR',
        region_or_portfolio: 'Dirección General y Finanzas',
        group_id: 'GRP-CORP-FIN',
        status: 'ACTIVE',
        corporate_access_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        member_id: 'MEM-CORP-02',
        domain: 'CORPORATE',
        nombre: 'Camila Morales',
        email: 'camila.morales@esdcloud.io',
        employee_code: 'INT-CORP-02',
        profile_id: 'PRF-CORP-AUD',
        region_or_portfolio: 'Mejora Continua y Producto',
        group_id: 'GRP-CORP-MEJORA',
        status: 'ACTIVE',
        corporate_access_active: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
    ],
    groups: [
      {
        group_id: 'GRP-COM-NORTE',
        domain: 'COMMERCIAL',
        nombre: 'Equipo Comercial Norte y Bajío',
        descripcion: 'Atiende empresas automotrices, aeroespaciales y electrónica en zona norte y bajío.',
        leader_member_id: 'MEM-COM-01',
        leader_name: 'Sofía Ramírez',
        regions_or_segments: ['México Norte', 'Bajío', 'Manufactura Automotriz'],
        auto_assignment_rule: 'Asignar automáticamente prospectos de > 50 estaciones',
        on_call_shift: null,
        escalation_target_group_id: null,
        activo: true,
        updated_at: nowIso,
      },
      {
        group_id: 'GRP-COM-GROWTH',
        domain: 'COMMERCIAL',
        nombre: 'Equipo PyME y Expansión LATAM',
        descripcion: 'Cobertura ágil para pruebas gratuitas en línea y plantas medianas en LATAM.',
        leader_member_id: 'MEM-COM-02',
        leader_name: 'Diego Castillo',
        regions_or_segments: ['LATAM', 'Pruebas Web 14 Días', 'PyME'],
        auto_assignment_rule: 'Asignar automáticamente registros de prueba gratuita',
        on_call_shift: null,
        escalation_target_group_id: 'GRP-COM-NORTE',
        activo: true,
        updated_at: nowIso,
      },
      {
        group_id: 'GRP-SUP-NORTE',
        domain: 'SUPPORT',
        nombre: 'Equipo Regional México Norte',
        descripcion: 'Soporte técnico y acompañamiento para plantas de Monterrey, Chihuahua y Tijuana.',
        leader_member_id: 'MEM-SUP-01',
        leader_name: 'Héctor Navarro',
        regions_or_segments: ['México Norte', 'Frontera'],
        auto_assignment_rule: 'Atender tickets de plantas en zona Norte',
        on_call_shift: 'Guardia Lunes a Sábado 07:00 - 21:00',
        escalation_target_group_id: null,
        activo: true,
        updated_at: nowIso,
      },
      {
        group_id: 'GRP-SUP-BAJIO',
        domain: 'SUPPORT',
        nombre: 'Equipo Regional Bajío y Centro',
        descripcion: 'Primera línea de atención para Guadalajara, Querétaro, Guanajuato y CDMX.',
        leader_member_id: 'MEM-SUP-02',
        leader_name: 'Valeria Soto',
        regions_or_segments: ['Bajío', 'Occidente', 'Centro'],
        auto_assignment_rule: 'Atender tickets de primera línea y escalar complejos a Norte/Especialistas',
        on_call_shift: 'Guardia Lunes a Viernes 08:00 - 19:00',
        escalation_target_group_id: 'GRP-SUP-NORTE',
        activo: true,
        updated_at: nowIso,
      },
      {
        group_id: 'GRP-CORP-FIN',
        domain: 'CORPORATE',
        nombre: 'Comité de Finanzas y Rentabilidad',
        descripcion: 'Revisa ingresos recurrentes, renovaciones anuales y metas de crecimiento.',
        leader_member_id: 'MEM-CORP-01',
        leader_name: 'Patricia Vega',
        regions_or_segments: ['Finanzas', 'Ingresos Recurrentes', 'Renovaciones'],
        auto_assignment_rule: 'Recibir alertas mensuales de cumplimiento de meta',
        on_call_shift: null,
        escalation_target_group_id: null,
        activo: true,
        updated_at: nowIso,
      },
      {
        group_id: 'GRP-CORP-MEJORA',
        domain: 'CORPORATE',
        nombre: 'Comité de Compras y Mejora Continua',
        descripcion: 'Evalúa desempeño de proveedores, demanda de insumos y mejoras de experiencia.',
        leader_member_id: 'MEM-CORP-02',
        leader_name: 'Camila Morales',
        regions_or_segments: ['Compras y Proveedores', 'Mejora Continua'],
        auto_assignment_rule: 'Consolidar hallazgos semanales de adopción y demanda',
        on_call_shift: null,
        escalation_target_group_id: 'GRP-CORP-FIN',
        activo: true,
        updated_at: nowIso,
      },
    ],
    rules: {
      COMMERCIAL: {
        default_trial_days: 14,
        max_discount_pct_without_approval: 12,
        onboarding_approval_flow: 'AUTO_ACTIVATION',
        quote_validity_days: 30,
        notify_manager_above_usd: 15000,
        updated_at: nowIso,
      },
      SUPPORT: {
        response_minutes_by_priority: { CRITICA: 15, ALTA: 60, MEDIA: 180, BAJA: 480 },
        resolution_hours_by_priority: { CRITICA: 4, ALTA: 8, MEDIA: 24, BAJA: 72 },
        temp_remote_access_max_hours: 24,
        guided_ticket_questions: [
          '¿En qué planta y área ocurrió la situación?',
          '¿Impide continuar con inspecciones o entregas en este momento?',
          'Adjunta una captura o el número de equipo afectado.',
        ],
        auto_escalate_threshold_pct: 75,
        updated_at: nowIso,
      },
      CORPORATE: {
        monthly_mrr_goal_usd: 45000,
        min_supplier_margin_pct: 32,
        auto_executive_alerts_enabled: true,
        churn_risk_alert_threshold_pct: 5,
        approval_committee_email: 'direccion.ejecutiva@esdcloud.io',
        updated_at: nowIso,
      },
    },
  };
}

export function ensureControlPlaneDomainConfigState(db) {
  if (!db.controlPlaneDomainConfig) {
    db.controlPlaneDomainConfig = buildInitialDomainConfigStore(new Date().toISOString());
    return true;
  }
  return false;
}

function recordDomainRevision(db, session, domain, entityId, entityLabel, reason, snapshot, changeKind = 'UPDATE') {
  return appendEntityRevision(db, {
    tenant_id: 'CONTROL_PLANE_GLOBAL',
    entity_type: 'DOMAIN_AREA_CONFIG',
    entity_id: `${domain}:${entityId}`,
    entity_label: `${DOMAIN_LABELS_ES[domain] || domain} · ${entityLabel}`,
    actor_email: session?.email || 'admin@esdcloud.io',
    actor_role: session?.rol || 'SAAS_OWNER',
    change_kind: changeKind,
    change_reason: reason,
    snapshot_json: snapshot,
    forceRecord: true,
  });
}

export function getDomainAreaConfigWorkspaceRecord(db, session, requestedDomain) {
  ensureControlPlaneDomainConfigState(db);
  ensureRevisionLedgerStore(db, null);

  const allowed = resolveAllowedDomainsForSession(session);
  const targetDomain = String(requestedDomain || allowed[0] || '').trim().toUpperCase();
  const guard = assertCanManageDomain(session, targetDomain);
  if (!guard.ok) {
    return { success: false, code: guard.code, error: guard.error };
  }

  const store = db.controlPlaneDomainConfig;
  const allRevs = (db.revision_ledger || []).filter((r) => r.entity_type === 'DOMAIN_AREA_CONFIG');

  if (targetDomain === 'MASTER') {
    const modules = db.platformModulesRegistry || [];
    const catalog = db.commercialCatalog || [];
    const countBy = (arr) => ({
      COMMERCIAL: arr.filter((x) => x.domain === 'COMMERCIAL').length,
      SUPPORT: arr.filter((x) => x.domain === 'SUPPORT').length,
      CORPORATE: arr.filter((x) => x.domain === 'CORPORATE').length,
    });
    return {
      success: true,
      domain: 'MASTER',
      domain_label: DOMAIN_LABELS_ES.MASTER,
      can_edit: true,
      allowed_domains: allowed,
      submodules: [],
      members: store.members,
      profiles: store.profiles,
      groups: store.groups,
      commercial_rules: store.rules.COMMERCIAL,
      support_rules: store.rules.SUPPORT,
      corporate_rules: store.rules.CORPORATE,
      recent_revisions: allRevs.slice(-25).reverse(),
      master_summary: {
        total_members_by_domain: countBy(store.members),
        total_profiles_by_domain: countBy(store.profiles),
        total_groups_by_domain: countBy(store.groups),
        global_modules_count: modules.length,
        global_modules_enabled: modules.filter((m) => m.enabled_globally !== false).length,
        catalog_items_count: catalog.length,
      },
    };
  }

  const domainRevs = allRevs
    .filter((r) => String(r.entity_id || '').startsWith(`${targetDomain}:`))
    .slice(-20)
    .reverse();

  return {
    success: true,
    domain: targetDomain,
    domain_label: DOMAIN_LABELS_ES[targetDomain],
    can_edit: true,
    allowed_domains: allowed,
    submodules: DOMAIN_SUBMODULES[targetDomain] || [],
    members: store.members.filter((m) => m.domain === targetDomain),
    profiles: store.profiles.filter((p) => p.domain === targetDomain),
    groups: store.groups.filter((g) => g.domain === targetDomain),
    ...(targetDomain === 'COMMERCIAL' ? { commercial_rules: store.rules.COMMERCIAL } : {}),
    ...(targetDomain === 'SUPPORT' ? { support_rules: store.rules.SUPPORT } : {}),
    ...(targetDomain === 'CORPORATE' ? { corporate_rules: store.rules.CORPORATE } : {}),
    recent_revisions: domainRevs,
  };
}

export function saveDomainStaffMemberRecord(db, session, payload) {
  ensureControlPlaneDomainConfigState(db);
  const domain = String(payload?.domain || '').trim().toUpperCase();
  if (domain === 'MASTER') return { success: false, error: 'Selecciona un área operativa (Comercial, Soporte o Corporativo).' };
  const guard = assertCanManageDomain(session, domain);
  if (!guard.ok) return { success: false, code: guard.code, error: guard.error };

  const nombre = String(payload?.nombre || '').trim();
  const email = String(payload?.email || '').trim().toLowerCase();
  if (!nombre || !email) return { success: false, error: 'Nombre completo y correo corporativo son obligatorios.' };

  const store = db.controlPlaneDomainConfig;
  const domainProfiles = store.profiles.filter((p) => p.domain === domain);
  const profile = domainProfiles.find((p) => p.profile_id === payload?.profile_id) || domainProfiles[0];
  const nowIso = new Date().toISOString();
  const existingIdx = store.members.findIndex(
    (m) => (payload?.member_id && m.member_id === payload.member_id) || m.email.toLowerCase() === email
  );
  const existing = existingIdx >= 0 ? store.members[existingIdx] : null;
  if (existing && existing.domain !== domain && normalizeControlPlaneRole(session?.rol) !== 'SAAS_OWNER') {
    return {
      success: false,
      code: 'DOMAIN_ISOLATION_DENIED',
      error: `El colaborador '${email}' pertenece a otra área (${DOMAIN_LABELS_ES[existing.domain]}) y no puede editarse desde ${DOMAIN_LABELS_ES[domain]}.`,
    };
  }

  const record = {
    member_id: existing?.member_id || `MEM-${domain.slice(0, 3)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    domain,
    nombre,
    email,
    employee_code: payload?.employee_code ? String(payload.employee_code).trim().toUpperCase() : existing?.employee_code || null,
    profile_id: profile?.profile_id || payload?.profile_id || '',
    region_or_portfolio: String(payload?.region_or_portfolio || existing?.region_or_portfolio || 'Cobertura General').trim(),
    group_id: payload?.group_id ?? existing?.group_id ?? null,
    status: payload?.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
    corporate_access_active: payload?.corporate_access_active !== false && payload?.status !== 'SUSPENDED',
    created_at: existing?.created_at || nowIso,
    updated_at: nowIso,
  };

  if (existingIdx >= 0) store.members[existingIdx] = record;
  else store.members.unshift(record);

  recordDomainRevision(
    db,
    session,
    domain,
    record.member_id,
    record.nombre,
    existing ? `Colaborador interno actualizado (${record.status})` : 'Nuevo colaborador interno registrado en el área',
    record,
    existing ? 'UPDATE' : 'CREATE'
  );

  return { success: true, member: record, members: store.members.filter((m) => m.domain === domain) };
}

export function saveDomainAccessProfileRecord(db, session, payload) {
  ensureControlPlaneDomainConfigState(db);
  const domain = String(payload?.domain || '').trim().toUpperCase();
  if (domain === 'MASTER') return { success: false, error: 'Selecciona un área operativa para el perfil.' };
  const guard = assertCanManageDomain(session, domain);
  if (!guard.ok) return { success: false, code: guard.code, error: guard.error };

  const nombre = String(payload?.nombre || '').trim();
  if (!nombre) return { success: false, error: 'El nombre del Perfil de Acceso es obligatorio.' };

  const store = db.controlPlaneDomainConfig;
  const nowIso = new Date().toISOString();
  const profileId = String(payload?.profile_id || `PRF-${domain.slice(0, 3)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`).trim();
  const existingIdx = store.profiles.findIndex((p) => p.profile_id === profileId);
  const existing = existingIdx >= 0 ? store.profiles[existingIdx] : null;
  if (existing && existing.domain !== domain && normalizeControlPlaneRole(session?.rol) !== 'SAAS_OWNER') {
    return { success: false, code: 'DOMAIN_ISOLATION_DENIED', error: 'No puedes modificar perfiles de otra área.' };
  }

  const defaultBaseRole =
    domain === 'COMMERCIAL' ? 'SAAS_SALES_B2B' : domain === 'SUPPORT' ? 'SAAS_SUPPORT_L1' : 'SAAS_CORPORATE_DIRECTOR';

  const record = {
    profile_id: profileId,
    domain,
    nombre,
    descripcion: String(payload?.descripcion || existing?.descripcion || '').trim(),
    base_role: payload?.base_role || existing?.base_role || defaultBaseRole,
    submodule_permissions:
      payload?.submodule_permissions && typeof payload.submodule_permissions === 'object'
        ? payload.submodule_permissions
        : existing?.submodule_permissions || {},
    is_system_default: Boolean(existing?.is_system_default),
    updated_at: nowIso,
  };

  if (existingIdx >= 0) store.profiles[existingIdx] = record;
  else store.profiles.push(record);

  recordDomainRevision(
    db,
    session,
    domain,
    record.profile_id,
    `Perfil: ${record.nombre}`,
    existing ? 'Permisos del perfil actualizados' : 'Nuevo perfil de acceso creado en el área',
    record,
    existing ? 'UPDATE' : 'CREATE'
  );

  return { success: true, profile: record, profiles: store.profiles.filter((p) => p.domain === domain) };
}

export function saveDomainWorkGroupRecord(db, session, payload) {
  ensureControlPlaneDomainConfigState(db);
  const domain = String(payload?.domain || '').trim().toUpperCase();
  if (domain === 'MASTER') return { success: false, error: 'Selecciona un área operativa para el grupo.' };
  const guard = assertCanManageDomain(session, domain);
  if (!guard.ok) return { success: false, code: guard.code, error: guard.error };

  const nombre = String(payload?.nombre || '').trim();
  if (!nombre) return { success: false, error: 'El nombre del grupo o zona es obligatorio.' };

  const store = db.controlPlaneDomainConfig;
  const nowIso = new Date().toISOString();
  const groupId = String(payload?.group_id || `GRP-${domain.slice(0, 3)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`).trim();
  const existingIdx = store.groups.findIndex((g) => g.group_id === groupId);
  const existing = existingIdx >= 0 ? store.groups[existingIdx] : null;
  if (existing && existing.domain !== domain && normalizeControlPlaneRole(session?.rol) !== 'SAAS_OWNER') {
    return { success: false, code: 'DOMAIN_ISOLATION_DENIED', error: 'No puedes modificar grupos de otra área.' };
  }

  const leaderMember = payload?.leader_member_id
    ? store.members.find((m) => m.member_id === payload.leader_member_id && m.domain === domain)
    : null;

  const record = {
    group_id: groupId,
    domain,
    nombre,
    descripcion: String(payload?.descripcion || existing?.descripcion || '').trim(),
    leader_member_id: leaderMember?.member_id || payload?.leader_member_id || existing?.leader_member_id || null,
    leader_name: String(payload?.leader_name || leaderMember?.nombre || existing?.leader_name || 'Coordinador del Área').trim(),
    regions_or_segments: Array.isArray(payload?.regions_or_segments)
      ? payload.regions_or_segments.map((s) => String(s).trim()).filter(Boolean)
      : existing?.regions_or_segments || [],
    auto_assignment_rule: String(payload?.auto_assignment_rule || existing?.auto_assignment_rule || 'Asignación equilibrada').trim(),
    on_call_shift: payload?.on_call_shift ?? existing?.on_call_shift ?? null,
    escalation_target_group_id: payload?.escalation_target_group_id ?? existing?.escalation_target_group_id ?? null,
    activo: payload?.activo !== false,
    updated_at: nowIso,
  };

  if (existingIdx >= 0) store.groups[existingIdx] = record;
  else store.groups.push(record);

  recordDomainRevision(
    db,
    session,
    domain,
    record.group_id,
    `Grupo: ${record.nombre}`,
    existing ? 'Grupo o zona de atención actualizado' : 'Nuevo grupo o zona de atención creado',
    record,
    existing ? 'UPDATE' : 'CREATE'
  );

  return { success: true, group: record, groups: store.groups.filter((g) => g.domain === domain) };
}

export function deleteDomainWorkGroupRecord(db, session, domain, groupId) {
  ensureControlPlaneDomainConfigState(db);
  const guard = assertCanManageDomain(session, domain);
  if (!guard.ok) return { success: false, code: guard.code, error: guard.error };
  const store = db.controlPlaneDomainConfig;
  const target = store.groups.find((g) => g.group_id === groupId);
  if (!target) return { success: false, error: 'Grupo no encontrado.' };
  if (target.domain !== guard.domain && normalizeControlPlaneRole(session?.rol) !== 'SAAS_OWNER') {
    return { success: false, code: 'DOMAIN_ISOLATION_DENIED', error: 'No puedes eliminar grupos de otra área.' };
  }
  store.groups = store.groups.filter((g) => g.group_id !== groupId);
  return { success: true, groups: store.groups.filter((g) => g.domain === target.domain) };
}

export function saveDomainModuleRulesRecord(db, session, domain, rulesPatch) {
  ensureControlPlaneDomainConfigState(db);
  const targetDomain = String(domain || '').trim().toUpperCase();
  if (!['COMMERCIAL', 'SUPPORT', 'CORPORATE'].includes(targetDomain)) {
    return { success: false, error: 'Área de reglas inválida.' };
  }
  const guard = assertCanManageDomain(session, targetDomain);
  if (!guard.ok) return { success: false, code: guard.code, error: guard.error };

  const store = db.controlPlaneDomainConfig;
  const nowIso = new Date().toISOString();
  const prev = store.rules[targetDomain] || {};
  const next = { ...prev, ...(rulesPatch || {}), updated_at: nowIso };
  store.rules[targetDomain] = next;

  recordDomainRevision(
    db,
    session,
    targetDomain,
    'MODULE_RULES',
    'Reglas del Módulo',
    `Reglas operativas de ${DOMAIN_LABELS_ES[targetDomain]} actualizadas`,
    next,
    'UPDATE'
  );

  return { success: true, domain: targetDomain, rules: next };
}

export function dispatchDomainAreaConfigRpc(db, session, operation, args) {
  ensureControlPlaneDomainConfigState(db);
  const handlers = {
    getDomainAreaConfigWorkspace: () => ({
      mutated: false,
      result: getDomainAreaConfigWorkspaceRecord(db, session, args[0]),
    }),
    saveDomainStaffMember: () => ({
      mutated: true,
      result: saveDomainStaffMemberRecord(db, session, args[0] || {}),
    }),
    saveDomainAccessProfile: () => ({
      mutated: true,
      result: saveDomainAccessProfileRecord(db, session, args[0] || {}),
    }),
    saveDomainWorkGroup: () => ({
      mutated: true,
      result: saveDomainWorkGroupRecord(db, session, args[0] || {}),
    }),
    deleteDomainWorkGroup: () => ({
      mutated: true,
      result: deleteDomainWorkGroupRecord(db, session, String(args[0] || ''), String(args[1] || '')),
    }),
    saveDomainModuleRules: () => ({
      mutated: true,
      result: saveDomainModuleRulesRecord(db, session, String(args[0] || ''), args[1] || {}),
    }),
  };
  const fn = handlers[operation];
  if (!fn) return null;
  return fn();
}
