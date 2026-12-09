import crypto from 'node:crypto';
import { normalizeControlPlaneRole } from './ola5Sprint1Engine.mjs';
import { dispatchTenantWebhookEvent } from './webhookEngine.mjs';

/**
 * ============================================================================
 * 🧩 NO-CODE ORCHESTRATOR ENGINE — SPRINT B (LOCAL CLOUD PARITY)
 * ============================================================================
 * 1. Interruptor Maestro de Módulos con precedencia en cascada de 3 niveles:
 *    Override por Cliente > Política del Plan Comercial > Interruptor Global.
 * 2. Ensamblador Visual de Módulos y Flujos Dinámicos (`dynamic_workflow_modules`).
 * 3. Ejecución en vivo aislada por `tenant_id` (`FORCE RLS`) con acciones reales:
 *    CREATE_CAPA_TICKET, SEND_SHIFT_ALERT, NOTIFY_SALES_OPPORTUNITY,
 *    CREATE_SUPPORT_TICKET y DISPATCH_WEBHOOK.
 */

function isOwner(session) {
  return normalizeControlPlaneRole(session?.rol) === 'SAAS_OWNER';
}

function normalizeSlug(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export function resolveEffectiveModuleForContext(entry, planCode, tenantId) {
  const cleanTenant = tenantId ? String(tenantId).trim() : '';
  const cleanPlan = planCode ? String(planCode).trim().toUpperCase() : '';

  if (cleanTenant && typeof entry.tenant_overrides_json?.[cleanTenant] === 'boolean') {
    return {
      module_key: entry.module_key,
      enabled: entry.tenant_overrides_json[cleanTenant],
      source: 'TENANT_OVERRIDE',
      sub_capabilities: { ...(entry.sub_capabilities_json || {}) }
    };
  }
  if (entry.enabled_global === false) {
    return {
      module_key: entry.module_key,
      enabled: false,
      source: 'GLOBAL_SWITCH',
      sub_capabilities: { ...(entry.sub_capabilities_json || {}) }
    };
  }
  if (cleanPlan && typeof entry.plan_entitlements_json?.[cleanPlan] === 'boolean') {
    return {
      module_key: entry.module_key,
      enabled: entry.plan_entitlements_json[cleanPlan],
      source: 'PLAN_ENTITLEMENT',
      sub_capabilities: { ...(entry.sub_capabilities_json || {}) }
    };
  }
  return {
    module_key: entry.module_key,
    enabled: Boolean(entry.enabled_global),
    source: 'GLOBAL_SWITCH',
    sub_capabilities: { ...(entry.sub_capabilities_json || {}) }
  };
}

export function assertPlatformModuleEnabledForContext(db, session, tenant, moduleKey) {
  ensureNoCodeOrchestratorState(db);
  const canonicalCp = normalizeControlPlaneRole(session?.rol);
  // SAAS_OWNER siempre mantiene acceso maestro para administrar la plataforma
  if (canonicalCp === 'SAAS_OWNER') return { allowed: true };

  const entry = (db.controlPlane.platformModuleRegistry || []).find((m) => m.module_key === moduleKey);
  if (!entry) return { allowed: true };

  const plane = canonicalCp ? 'CONTROL' : 'TENANT';
  if (entry.plane_scope !== 'BOTH' && entry.plane_scope !== plane) return { allowed: true };

  const planCode = tenant?.entitlements?.plan_codigo || 'PRO_MULTI_SITE';
  const resolved = resolveEffectiveModuleForContext(entry, planCode, tenant?.tenant_id || null);
  if (!resolved.enabled) {
    return {
      allowed: false,
      source: resolved.source,
      error: `MODULE_DISABLED_BY_ORCHESTRATOR: El módulo '${entry.nombre_ejecutivo}' está pausado (${resolved.source}).`
    };
  }
  return { allowed: true, source: resolved.source, sub_capabilities: resolved.sub_capabilities };
}

export function ensureNoCodeOrchestratorState(db) {
  let dirty = false;
  if (!db.controlPlane) {
    db.controlPlane = {};
    dirty = true;
  }

  const nowIso = new Date().toISOString();

  if (!Array.isArray(db.controlPlane.platformModuleRegistry) || db.controlPlane.platformModuleRegistry.length === 0) {
    db.controlPlane.platformModuleRegistry = [
      {
        module_key: 'dashboard',
        nombre_ejecutivo: 'Centro de Control Operativo',
        descripcion: 'Tablero principal, mapa 2D/3D de planta y semáforos de cumplimiento EPA.',
        plane_scope: 'TENANT',
        workspace_group: 'Operación',
        enabled_global: true,
        plan_entitlements_json: { STARTER_EPA: true, PRO_MULTI_SITE: true, ENTERPRISE_AI: true },
        sub_capabilities_json: { plano_2d: true, alertas_predictivas: true, bi_integrado: true },
        tenant_overrides_json: {},
        updated_by: 'system',
        updated_at: nowIso
      },
      {
        module_key: 'kiosco',
        nombre_ejecutivo: 'Auditorías y Kiosco de Campo',
        descripcion: 'Ejecución de inspecciones con lectura científica, QR y modo offline.',
        plane_scope: 'TENANT',
        workspace_group: 'Operación',
        enabled_global: true,
        plan_entitlements_json: { STARTER_EPA: true, PRO_MULTI_SITE: true, ENTERPRISE_AI: true },
        sub_capabilities_json: { evidencia_foto: true, firma_mfa: true, qr_triaje: true },
        tenant_overrides_json: {},
        updated_by: 'system',
        updated_at: nowIso
      },
      {
        module_key: 'capa',
        nombre_ejecutivo: 'Gestión de Acciones Correctivas (CAPA)',
        descripcion: 'Cierre estructurado de fallas con verificación de causa raíz y candado IA.',
        plane_scope: 'TENANT',
        workspace_group: 'Operación',
        enabled_global: true,
        plan_entitlements_json: { STARTER_EPA: true, PRO_MULTI_SITE: true, ENTERPRISE_AI: true },
        sub_capabilities_json: { ai_gatekeeper: true, sugerencia_rca: true },
        tenant_overrides_json: {},
        updated_by: 'system',
        updated_at: nowIso
      },
      {
        module_key: 'rtls',
        nombre_ejecutivo: 'Rastreo RTLS IoT y Geocercas',
        descripcion: 'Ubicación en vivo con lectores BLE, portales RFID UHF y alertas de salida.',
        plane_scope: 'TENANT',
        workspace_group: 'Operación',
        enabled_global: true,
        plan_entitlements_json: { STARTER_EPA: false, PRO_MULTI_SITE: true, ENTERPRISE_AI: true },
        sub_capabilities_json: { simulador_telemetria: true, geocerca_auto_capa: true },
        tenant_overrides_json: {},
        updated_by: 'system',
        updated_at: nowIso
      },
      {
        module_key: 'sops',
        nombre_ejecutivo: 'Biblioteca de Procesos y SOPs',
        descripcion: 'Manuales corporativos indexados para consulta instantánea en piso.',
        plane_scope: 'TENANT',
        workspace_group: 'Ingeniería y Datos',
        enabled_global: true,
        plan_entitlements_json: { STARTER_EPA: true, PRO_MULTI_SITE: true, ENTERPRISE_AI: true },
        sub_capabilities_json: { rag_hibrido: true, brechas_conocimiento: true },
        tenant_overrides_json: {},
        updated_by: 'system',
        updated_at: nowIso
      },
      {
        module_key: 'datahub',
        nombre_ejecutivo: 'DataHub ETL y Analítica 360°',
        descripcion: 'Exportaciones programadas, conectores Power BI y tableros dinámicos.',
        plane_scope: 'TENANT',
        workspace_group: 'Ingeniería y Datos',
        enabled_global: true,
        plan_entitlements_json: { STARTER_EPA: false, PRO_MULTI_SITE: true, ENTERPRISE_AI: true },
        sub_capabilities_json: { bi_canvas: true, webhooks_salida: true, tokens_bi: true },
        tenant_overrides_json: {},
        updated_by: 'system',
        updated_at: nowIso
      },
      {
        module_key: 'copilot_ia',
        nombre_ejecutivo: 'Copiloto IA Normativo',
        descripcion: 'Asistente inteligente conectado a SOPs internos y norma ANSI/ESD S20.20.',
        plane_scope: 'TENANT',
        workspace_group: 'Operación',
        enabled_global: true,
        plan_entitlements_json: { STARTER_EPA: false, PRO_MULTI_SITE: true, ENTERPRISE_AI: true },
        sub_capabilities_json: { byom_cliente: true, recomendaciones_b2b: true },
        tenant_overrides_json: {},
        updated_by: 'system',
        updated_at: nowIso
      },
      {
        module_key: 'cp_opportunities',
        nombre_ejecutivo: 'Oportunidades en Plantas',
        descripcion: 'Detección de necesidades comerciales en clientes a partir de fallas recurrentes.',
        plane_scope: 'CONTROL',
        workspace_group: 'Comercial y Clientes',
        enabled_global: true,
        plan_entitlements_json: { STARTER_EPA: true, PRO_MULTI_SITE: true, ENTERPRISE_AI: true },
        sub_capabilities_json: { radar_dual: true },
        tenant_overrides_json: {},
        updated_by: 'system',
        updated_at: nowIso
      },
      {
        module_key: 'cp_web_editor',
        nombre_ejecutivo: 'Editor de Página Web y Venta',
        descripcion: 'Constructor visual de vitrina pública, precios y planes comerciales.',
        plane_scope: 'CONTROL',
        workspace_group: 'Administración Maestra',
        enabled_global: true,
        plan_entitlements_json: { STARTER_EPA: true, PRO_MULTI_SITE: true, ENTERPRISE_AI: true },
        sub_capabilities_json: { vista_previa: true, publicacion_vivo: true },
        tenant_overrides_json: {},
        updated_by: 'system',
        updated_at: nowIso
      }
    ];
    dirty = true;
  }

  if (!Array.isArray(db.controlPlane.dynamicWorkflowModules) || db.controlPlane.dynamicWorkflowModules.length === 0) {
    db.controlPlane.dynamicWorkflowModules = [
      {
        workflow_module_id: 'DYN-MOD-CALEXT',
        slug: 'calibracion_externa',
        nombre_ejecutivo: 'Calibración Externa de Instrumentos',
        descripcion: 'Control de envío, verificación científica 10^n y liberación de medidores e ionizadores con laboratorio acreditado.',
        target_plane: 'TENANT',
        workspace_group: 'Módulos Corporativos',
        icon_name: 'ruler',
        fields_schema_json: [
          { field_key: 'equipo_ref', label: 'Estación / Instrumento', field_type: 'ASSET_REF', required: true },
          { field_key: 'nodo_area', label: 'Ubicación Organizacional', field_type: 'ORG_NODE_REF', required: false },
          {
            field_key: 'laboratorio',
            label: 'Laboratorio Acreditado',
            field_type: 'SELECT',
            required: true,
            options: ['Metrología NIST Bajío', 'Lab ESD Norte', 'Laboratorio Interno ISO 17025']
          },
          { field_key: 'lectura_post', label: 'Lectura Científica (Ω)', field_type: 'SCIENTIFIC_READING', required: true },
          { field_key: 'fecha_entrega', label: 'Fecha Compromiso', field_type: 'DATE', required: true },
          { field_key: 'certificado_foto', label: 'URL Evidencia / Certificado', field_type: 'PHOTO_EVIDENCE', required: false },
          { field_key: 'notas', label: 'Observaciones Técnicas', field_type: 'TEXTAREA', required: false }
        ],
        workflow_states_json: [
          { state_key: 'SOLICITADO', label: 'Solicitado', responsible_role: 'SUPERVISOR', allowed_transitions: ['EN_LABORATORIO'] },
          { state_key: 'EN_LABORATORIO', label: 'En Laboratorio', responsible_role: 'TECNICO_CAPA', allowed_transitions: ['VALIDADO', 'RECHAZADO'] },
          { state_key: 'VALIDADO', label: 'Validado y Liberado', responsible_role: 'CLIENT_ADMIN', allowed_transitions: [], is_final: true },
          { state_key: 'RECHAZADO', label: 'Rechazado (Fuera de Spec)', responsible_role: 'SUPERVISOR', allowed_transitions: ['SOLICITADO'], require_comment: true }
        ],
        automation_rules_json: [
          {
            rule_id: 'RULE-CAL-CAPA',
            trigger: 'ON_FIELD_THRESHOLD',
            condition_field: 'lectura_post',
            condition_operator: 'GT',
            condition_value: '1e9',
            action: 'CREATE_CAPA_TICKET',
            action_message: 'Lectura fuera de límite (> 1e9 Ω) detectada en Calibración Externa.'
          },
          {
            rule_id: 'RULE-CAL-ALERT',
            trigger: 'ON_STATE_CHANGE',
            condition_value: 'RECHAZADO',
            action: 'SEND_SHIFT_ALERT',
            action_message: 'Instrumento rechazado en calibración externa — avisar al responsable de turno.'
          },
          {
            rule_id: 'RULE-CAL-WH',
            trigger: 'ON_CREATE',
            action: 'DISPATCH_WEBHOOK',
            action_message: 'Nueva orden de calibración externa registrada.'
          }
        ],
        expose_in_bi_canvas: true,
        enabled_plans_json: ['PRO_MULTI_SITE', 'ENTERPRISE_AI'],
        activo: true,
        version_num: 1,
        updated_at: nowIso
      },
      {
        workflow_module_id: 'DYN-MOD-MUESTRAS',
        slug: 'solicitud_muestras_esd',
        nombre_ejecutivo: 'Solicitud de Muestras ESD',
        descripcion: 'Flujo interno para pedir muestras de tapetes, pulseras o consumibles de prueba y evaluar su desempeño en línea.',
        target_plane: 'TENANT',
        workspace_group: 'Módulos Corporativos',
        icon_name: 'sparkles',
        fields_schema_json: [
          {
            field_key: 'material',
            label: 'Material Solicitado',
            field_type: 'SELECT',
            required: true,
            options: ['Tapete Bicapa S4.1', 'Pulsera Doble Conductor', 'Talonera Conductiva', 'Limpiador Neutro Sin Silicón']
          },
          { field_key: 'cantidad', label: 'Cantidad de Muestras', field_type: 'NUMBER', required: true, min_value: 1, max_value: 100 },
          { field_key: 'nodo_linea', label: 'Línea / Celda Destino', field_type: 'ORG_NODE_REF', required: false },
          { field_key: 'fecha_requerida', label: 'Fecha Requerida', field_type: 'DATE', required: true },
          { field_key: 'aprobacion_calidad', label: '¿Requiere validación de Ingeniería ESD?', field_type: 'BOOLEAN', required: false }
        ],
        workflow_states_json: [
          { state_key: 'SOLICITADA', label: 'Solicitada', responsible_role: 'ANY', allowed_transitions: ['APROBADA'] },
          { state_key: 'APROBADA', label: 'Aprobada por Planta', responsible_role: 'SUPERVISOR', allowed_transitions: ['ENTREGADA'] },
          { state_key: 'ENTREGADA', label: 'Entregada en Línea', responsible_role: 'CLIENT_ADMIN', allowed_transitions: [], is_final: true }
        ],
        automation_rules_json: [
          {
            rule_id: 'RULE-MUE-SALES',
            trigger: 'ON_CREATE',
            action: 'NOTIFY_SALES_OPPORTUNITY',
            action_message: 'Nueva solicitud de muestra técnica ESD generada desde Módulo Corporativo.'
          }
        ],
        expose_in_bi_canvas: true,
        enabled_plans_json: ['STARTER_EPA', 'PRO_MULTI_SITE', 'ENTERPRISE_AI'],
        activo: true,
        version_num: 1,
        updated_at: nowIso
      }
    ];
    dirty = true;
  }

  if (!Array.isArray(db.dynamicWorkflowRecords) || db.dynamicWorkflowRecords.length === 0) {
    db.dynamicWorkflowRecords = [
      {
        record_id: 'DREC-2026-001',
        workflow_module_id: 'DYN-MOD-CALEXT',
        module_slug: 'calibracion_externa',
        tenant_id: 'TNT-ELECTRO-01',
        id_planta: 'PLT-GDL-01',
        org_node_id: 'NOD-AREA-SMT',
        id_activo_ref: 'ESD-0001',
        current_state: 'EN_LABORATORIO',
        form_data_json: {
          equipo_ref: 'ESD-0001',
          nodo_area: 'NOD-AREA-SMT',
          laboratorio: 'Metrología NIST Bajío',
          lectura_post: 4.5e7,
          fecha_entrega: nowIso.slice(0, 10),
          notas: 'Calibración anual preventiva de estación SMT-01.'
        },
        state_history_json: [
          {
            from_state: null,
            to_state: 'SOLICITADO',
            actor_email: 'carlos.mendoza@electrotech-ems.com',
            actor_role: 'CLIENT_ADMIN',
            comment: 'Envío programado a laboratorio.',
            timestamp: nowIso
          },
          {
            from_state: 'SOLICITADO',
            to_state: 'EN_LABORATORIO',
            actor_email: 'ana.gomez@electrotech-ems.com',
            actor_role: 'SUPERVISOR',
            comment: 'Recibido por Metrología NIST Bajío.',
            timestamp: nowIso
          }
        ],
        automation_logs_json: [],
        created_by_email: 'carlos.mendoza@electrotech-ems.com',
        created_at: nowIso,
        updated_at: nowIso
      },
      {
        record_id: 'DREC-2026-002',
        workflow_module_id: 'DYN-MOD-CALEXT',
        module_slug: 'calibracion_externa',
        tenant_id: 'TNT-ELECTRO-01',
        id_planta: 'PLT-GDL-01',
        org_node_id: 'NOD-AREA-ENSAMBLE',
        id_activo_ref: 'ESD-0002',
        current_state: 'VALIDADO',
        form_data_json: {
          equipo_ref: 'ESD-0002',
          nodo_area: 'NOD-AREA-ENSAMBLE',
          laboratorio: 'Laboratorio Interno ISO 17025',
          lectura_post: 2.1e7,
          fecha_entrega: nowIso.slice(0, 10),
          notas: 'Certificado verificado dentro de rango nominal.'
        },
        state_history_json: [
          {
            from_state: null,
            to_state: 'VALIDADO',
            actor_email: 'carlos.mendoza@electrotech-ems.com',
            actor_role: 'CLIENT_ADMIN',
            comment: 'Liberado conforme.',
            timestamp: nowIso
          }
        ],
        automation_logs_json: [],
        created_by_email: 'carlos.mendoza@electrotech-ems.com',
        created_at: nowIso,
        updated_at: nowIso
      },
      {
        record_id: 'DREC-2026-003',
        workflow_module_id: 'DYN-MOD-MUESTRAS',
        module_slug: 'solicitud_muestras_esd',
        tenant_id: 'TNT-ELECTRO-01',
        id_planta: 'PLT-GDL-01',
        org_node_id: 'NOD-AREA-SMT',
        id_activo_ref: null,
        current_state: 'APROBADA',
        form_data_json: {
          material: 'Tapete Bicapa S4.1',
          cantidad: 6,
          nodo_linea: 'NOD-AREA-SMT',
          fecha_requerida: nowIso.slice(0, 10),
          aprobacion_calidad: true
        },
        state_history_json: [
          {
            from_state: null,
            to_state: 'SOLICITADA',
            actor_email: 'ana.gomez@electrotech-ems.com',
            actor_role: 'SUPERVISOR',
            comment: 'Prueba en línea SMT-02.',
            timestamp: nowIso
          },
          {
            from_state: 'SOLICITADA',
            to_state: 'APROBADA',
            actor_email: 'carlos.mendoza@electrotech-ems.com',
            actor_role: 'CLIENT_ADMIN',
            comment: 'Aprobada para evaluación técnica.',
            timestamp: nowIso
          }
        ],
        automation_logs_json: [],
        created_by_email: 'ana.gomez@electrotech-ems.com',
        created_at: nowIso,
        updated_at: nowIso
      }
    ];
    dirty = true;
  }

  return dirty;
}

export function getNoCodeRuntimeWorkspaceRecord(db, tenant, session) {
  ensureNoCodeOrchestratorState(db);
  const planCode = tenant?.entitlements?.plan_codigo || 'PRO_MULTI_SITE';
  const tenantId = tenant?.tenant_id || null;
  const registry = db.controlPlane.platformModuleRegistry || [];
  const effectiveModules = {};
  for (const entry of registry) {
    effectiveModules[entry.module_key] = resolveEffectiveModuleForContext(entry, planCode, tenantId);
  }

  const allDynamic = db.controlPlane.dynamicWorkflowModules || [];
  const owner = isOwner(session);
  const visibleDynamic = owner
    ? allDynamic
    : allDynamic.filter((m) => {
        if (!m.activo) return false;
        if (m.target_plane === 'CONTROL') {
          return Boolean(normalizeControlPlaneRole(session?.rol));
        }
        const plans = Array.isArray(m.enabled_plans_json) ? m.enabled_plans_json : [];
        return plans.length === 0 || plans.map((p) => String(p).toUpperCase()).includes(String(planCode).toUpperCase());
      });

  return {
    success: true,
    registry,
    effective_modules: effectiveModules,
    dynamic_modules: visibleDynamic
  };
}

export function savePlatformModuleRegistryEntryRecord(db, session, payload) {
  ensureNoCodeOrchestratorState(db);
  if (!isOwner(session)) {
    return { success: false, error: 'NOCODE_OWNER_ONLY: Solo SAAS_OWNER puede modificar el Orquestador de Módulos.' };
  }
  const key = normalizeSlug(payload?.module_key);
  if (!key) return { success: false, error: 'module_key es obligatorio.' };

  const list = db.controlPlane.platformModuleRegistry;
  const existingIdx = list.findIndex((m) => m.module_key === key);
  const existing = existingIdx >= 0 ? list[existingIdx] : null;
  const record = {
    module_key: key,
    nombre_ejecutivo: String(payload?.nombre_ejecutivo || existing?.nombre_ejecutivo || key).trim(),
    descripcion: String(payload?.descripcion ?? existing?.descripcion ?? '').trim(),
    plane_scope: ['CONTROL', 'TENANT', 'BOTH'].includes(payload?.plane_scope)
      ? payload.plane_scope
      : existing?.plane_scope || 'TENANT',
    workspace_group: String(payload?.workspace_group || existing?.workspace_group || 'Operación').trim(),
    enabled_global: typeof payload?.enabled_global === 'boolean' ? payload.enabled_global : existing?.enabled_global ?? true,
    plan_entitlements_json:
      payload?.plan_entitlements_json && typeof payload.plan_entitlements_json === 'object'
        ? { ...(existing?.plan_entitlements_json || {}), ...payload.plan_entitlements_json }
        : existing?.plan_entitlements_json || { STARTER_EPA: true, PRO_MULTI_SITE: true, ENTERPRISE_AI: true },
    sub_capabilities_json:
      payload?.sub_capabilities_json && typeof payload.sub_capabilities_json === 'object'
        ? { ...(existing?.sub_capabilities_json || {}), ...payload.sub_capabilities_json }
        : existing?.sub_capabilities_json || {},
    tenant_overrides_json:
      payload?.tenant_overrides_json && typeof payload.tenant_overrides_json === 'object'
        ? { ...(existing?.tenant_overrides_json || {}), ...payload.tenant_overrides_json }
        : existing?.tenant_overrides_json || {},
    updated_by: session?.email || 'owner@esdcloud.io',
    updated_at: new Date().toISOString()
  };

  if (existingIdx >= 0) list[existingIdx] = record;
  else list.push(record);
  return { success: true, entry: record };
}

export function setPlatformModuleTenantOverrideRecord(db, session, payload) {
  ensureNoCodeOrchestratorState(db);
  if (!isOwner(session)) {
    return { success: false, error: 'NOCODE_OWNER_ONLY: Solo SAAS_OWNER puede definir overrides por empresa.' };
  }
  const key = String(payload?.module_key || '').trim();
  const tenantId = String(payload?.tenant_id || '').trim();
  const entry = (db.controlPlane.platformModuleRegistry || []).find((m) => m.module_key === key);
  if (!entry) return { success: false, error: `Módulo '${key}' no encontrado en el registro.` };
  if (!tenantId) return { success: false, error: 'tenant_id es obligatorio.' };

  entry.tenant_overrides_json = { ...(entry.tenant_overrides_json || {}) };
  if (payload?.enabled === null || payload?.enabled === undefined) {
    delete entry.tenant_overrides_json[tenantId];
  } else {
    entry.tenant_overrides_json[tenantId] = Boolean(payload.enabled);
  }
  entry.updated_by = session?.email || 'owner@esdcloud.io';
  entry.updated_at = new Date().toISOString();
  return { success: true, entry };
}

export function saveDynamicWorkflowModuleRecord(db, session, payload) {
  ensureNoCodeOrchestratorState(db);
  if (!isOwner(session)) {
    return { success: false, error: 'NOCODE_OWNER_ONLY: Solo SAAS_OWNER puede crear o publicar módulos No-Code.' };
  }
  const nombre = String(payload?.nombre_ejecutivo || '').trim();
  const slug = normalizeSlug(payload?.slug || nombre);
  if (nombre.length < 3 || slug.length < 3) {
    return { success: false, error: 'El nombre ejecutivo y slug del módulo son obligatorios (mín. 3 caracteres).' };
  }
  const fields = Array.isArray(payload?.fields_schema_json) ? payload.fields_schema_json : [];
  const states = Array.isArray(payload?.workflow_states_json) ? payload.workflow_states_json : [];
  if (fields.length === 0) return { success: false, error: 'Define al menos 1 campo dinámico.' };
  if (states.length === 0) return { success: false, error: 'Define al menos 1 etapa en el flujo.' };

  const list = db.controlPlane.dynamicWorkflowModules;
  const existingIdx = list.findIndex(
    (m) => (payload?.workflow_module_id && m.workflow_module_id === payload.workflow_module_id) || m.slug === slug
  );
  const existing = existingIdx >= 0 ? list[existingIdx] : null;
  const id = existing?.workflow_module_id || `DYN-MOD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const record = {
    workflow_module_id: id,
    slug,
    nombre_ejecutivo: nombre,
    descripcion: String(payload?.descripcion || '').trim(),
    target_plane: payload?.target_plane === 'CONTROL' ? 'CONTROL' : 'TENANT',
    workspace_group:
      String(payload?.workspace_group || '').trim() ||
      (payload?.target_plane === 'CONTROL' ? 'Administración Maestra' : 'Módulos Corporativos'),
    icon_name: String(payload?.icon_name || 'layers').trim(),
    fields_schema_json: fields,
    workflow_states_json: states,
    automation_rules_json: Array.isArray(payload?.automation_rules_json) ? payload.automation_rules_json : [],
    expose_in_bi_canvas: payload?.expose_in_bi_canvas !== false,
    enabled_plans_json:
      Array.isArray(payload?.enabled_plans_json) && payload.enabled_plans_json.length > 0
        ? payload.enabled_plans_json
        : ['PRO_MULTI_SITE', 'ENTERPRISE_AI'],
    activo: payload?.activo !== false,
    version_num: existing ? Number(existing.version_num || 1) + 1 : 1,
    updated_at: new Date().toISOString()
  };

  if (existingIdx >= 0) list[existingIdx] = record;
  else list.unshift(record);
  return { success: true, module: record };
}

export function deleteDynamicWorkflowModuleRecord(db, session, workflowModuleId) {
  ensureNoCodeOrchestratorState(db);
  if (!isOwner(session)) {
    return { success: false, error: 'NOCODE_OWNER_ONLY: Solo SAAS_OWNER puede eliminar módulos No-Code.' };
  }
  const before = (db.controlPlane.dynamicWorkflowModules || []).length;
  db.controlPlane.dynamicWorkflowModules = (db.controlPlane.dynamicWorkflowModules || []).filter(
    (m) => m.workflow_module_id !== workflowModuleId
  );
  if (db.controlPlane.dynamicWorkflowModules.length === before) {
    return { success: false, error: `Módulo '${workflowModuleId}' no encontrado.` };
  }
  return { success: true };
}

function parseComparableNumber(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val.trim());
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function matchAutomationRules(mod, trigger, formData, nextState) {
  const matched = [];
  for (const rule of mod.automation_rules_json || []) {
    if (rule.trigger !== trigger) continue;
    if (trigger === 'ON_CREATE') {
      matched.push(rule);
    } else if (trigger === 'ON_STATE_CHANGE') {
      const expected = String(rule.condition_value || '').trim().toUpperCase();
      if (!expected || expected === String(nextState || '').trim().toUpperCase()) matched.push(rule);
    } else if (trigger === 'ON_FIELD_THRESHOLD' && rule.condition_field) {
      const rawVal = formData?.[rule.condition_field];
      if (rawVal === undefined || rawVal === null || rawVal === '') continue;
      const op = rule.condition_operator || 'GT';
      const targetStr = String(rule.condition_value ?? '').trim();
      const numVal = parseComparableNumber(rawVal);
      const numTarget = parseComparableNumber(targetStr);
      let hit = false;
      if (op === 'GT' && numVal !== null && numTarget !== null) hit = numVal > numTarget;
      else if (op === 'LT' && numVal !== null && numTarget !== null) hit = numVal < numTarget;
      else if (op === 'EQ') {
        hit = numVal !== null && numTarget !== null ? numVal === numTarget : String(rawVal).toLowerCase() === targetStr.toLowerCase();
      } else if (op === 'NEQ') {
        hit = numVal !== null && numTarget !== null ? numVal !== numTarget : String(rawVal).toLowerCase() !== targetStr.toLowerCase();
      } else if (op === 'CONTAINS') {
        hit = String(rawVal).toLowerCase().includes(targetStr.toLowerCase());
      }
      if (hit) matched.push(rule);
    }
  }
  return matched;
}

function executeAutomationActions(db, tenant, session, mod, record, matchedRules) {
  const logs = [];
  const pendingWebhooks = [];
  const nowIso = new Date().toISOString();

  for (const rule of matchedRules) {
    const summaryBase = rule.action_message || `Automatización ${rule.action} ejecutada`;
    if (rule.action === 'CREATE_CAPA_TICKET' && tenant) {
      const ticketId = `CAPA-DYN-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      tenant.tickets = Array.isArray(tenant.tickets) ? tenant.tickets : [];
      tenant.tickets.unshift({
        id_ticket: ticketId,
        id_activo: record.id_activo_ref || tenant.activos?.[0]?.id_activo || 'ESD-0001',
        estado: 'ABIERTO',
        origen: `NOCODE_${mod.slug.toUpperCase()}`,
        sintoma_notas: `[${mod.nombre_ejecutivo} · ${record.record_id}] ${summaryBase}`,
        fecha_creacion: nowIso,
        creado_por: session?.email || 'automation@esdcloud.io'
      });
      logs.push({
        rule_id: rule.rule_id,
        trigger: rule.trigger,
        action: rule.action,
        summary: `Ticket CAPA ${ticketId} creado automáticamente: ${summaryBase}`,
        timestamp: nowIso
      });
    } else if (rule.action === 'SEND_SHIFT_ALERT' && tenant) {
      const notifId = `NTF-DYN-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      tenant.notificaciones = Array.isArray(tenant.notificaciones) ? tenant.notificaciones : [];
      tenant.notificaciones.unshift({
        id_notificacion: notifId,
        id_planta: record.id_planta || tenant.plantas?.[0]?.id_planta || 'GLOBAL',
        tipo: 'ALERTA_FLUJO_NOCODE',
        severidad: 'ALTA',
        titulo: `${mod.nombre_ejecutivo}: Alerta de Flujo`,
        mensaje: `${summaryBase} (${record.record_id})`,
        leida: false,
        fecha: nowIso
      });
      logs.push({
        rule_id: rule.rule_id,
        trigger: rule.trigger,
        action: rule.action,
        summary: `Alerta enviada al turno (${notifId}): ${summaryBase}`,
        timestamp: nowIso
      });
    } else if (rule.action === 'NOTIFY_SALES_OPPORTUNITY') {
      const leadId = `LEAD-DYN-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const lead = {
        id_solicitud: leadId,
        org_id: tenant?.org_id || 'ORG-GLOBAL',
        tenant_id: tenant?.tenant_id || 'CONTROL_PLANE',
        id_planta: record.id_planta || 'GLOBAL',
        id_solucion: `NOCODE-${mod.slug.toUpperCase()}`,
        titulo_solucion: `${mod.nombre_ejecutivo} (${record.record_id})`,
        origen_disparo: 'NOCODE_WORKFLOW',
        solicitante_email: session?.email || 'usuario@empresa.com',
        contexto_tecnico_json: record.form_data_json,
        notas_usuario: summaryBase,
        estado_crm: 'NUEVA',
        created_at: nowIso
      };
      db.controlPlane.commercialLeads = Array.isArray(db.controlPlane.commercialLeads) ? db.controlPlane.commercialLeads : [];
      db.controlPlane.commercialLeads.unshift(lead);
      if (tenant) {
        tenant.quoteRequests = Array.isArray(tenant.quoteRequests) ? tenant.quoteRequests : [];
        tenant.quoteRequests.unshift(lead);
      }
      logs.push({
        rule_id: rule.rule_id,
        trigger: rule.trigger,
        action: rule.action,
        summary: `Oportunidad comercial ${leadId} notificada al equipo B2B.`,
        timestamp: nowIso
      });
    } else if (rule.action === 'CREATE_SUPPORT_TICKET') {
      const supId = `SUP-DYN-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const nowMs = Date.now();
      const firstDue = new Date(nowMs + 60 * 60000).toISOString();
      const resDue = new Date(nowMs + 240 * 60000).toISOString();
      db.controlPlane.supportTickets = Array.isArray(db.controlPlane.supportTickets) ? db.controlPlane.supportTickets : [];
      db.controlPlane.supportTickets.unshift({
        id_ticket_soporte: supId,
        tenant_id: tenant?.tenant_id || 'CONTROL_PLANE',
        razon_social: tenant?.razon_social || 'Centro Corporativo SaaS',
        pod_code: tenant?.pod_code || 'MX-BAJIO',
        plan_codigo: tenant?.entitlements?.plan_codigo || 'PRO_MULTI_SITE',
        categoria: 'INCIDENTE_TECNICO',
        severidad: 'ALTA',
        estado: 'ABIERTO',
        asunto: `[Flujo No-Code: ${mod.nombre_ejecutivo}] ${record.record_id}`,
        descripcion: summaryBase,
        created_by_email: session?.email || 'automation@esdcloud.io',
        assigned_tier: 'L1',
        form_answers_json: {
          workflow_module_id: mod.workflow_module_id,
          record_id: record.record_id,
          state: record.current_state
        },
        session_context_json: { modulo_origen: `nocode:${mod.slug}` },
        first_response_due_at: firstDue,
        resolution_due_at: resDue,
        first_responded_at: null,
        sla_status: 'ON_TRACK',
        sla_elapsed_pct: 0,
        auto_escalated_l2: false,
        created_at: nowIso,
        updated_at: nowIso,
        messages: []
      });
      logs.push({
        rule_id: rule.rule_id,
        trigger: rule.trigger,
        action: rule.action,
        summary: `Ticket de Soporte ${supId} creado automáticamente en Mesa Regional: ${summaryBase}`,
        timestamp: nowIso
      });
    } else if (rule.action === 'DISPATCH_WEBHOOK' && tenant) {
      const payload = {
        module_slug: mod.slug,
        record_id: record.record_id,
        state: record.current_state,
        message: summaryBase
      };
      pendingWebhooks.push({ event_type: 'workflow.record_event', payload });
      logs.push({
        rule_id: rule.rule_id,
        trigger: rule.trigger,
        action: rule.action,
        summary: `Webhook corporativo (workflow.record_event) encolado para ${record.record_id}.`,
        timestamp: nowIso
      });
    } else {
      logs.push({
        rule_id: rule.rule_id,
        trigger: rule.trigger,
        action: rule.action,
        summary: summaryBase,
        timestamp: nowIso
      });
    }
  }

  record.automation_logs_json = [...logs, ...(record.automation_logs_json || [])];
  return { logs, pendingWebhooks };
}

export function listDynamicWorkflowRecordsForTenant(db, tenant, session, workflowModuleId) {
  ensureNoCodeOrchestratorState(db);
  const mod = (db.controlPlane.dynamicWorkflowModules || []).find(
    (m) => m.workflow_module_id === workflowModuleId || m.slug === workflowModuleId
  );
  if (!mod) return { success: false, records: [], error: `Módulo dinámico '${workflowModuleId}' no encontrado.` };

  if (mod.target_plane === 'CONTROL' && !normalizeControlPlaneRole(session?.rol)) {
    return { success: false, records: [], error: 'RLS_DENIED: Módulo reservado al Centro Corporativo SaaS.' };
  }

  const expectedTenant = mod.target_plane === 'CONTROL' ? 'CONTROL_PLANE' : tenant?.tenant_id;
  const records = (db.dynamicWorkflowRecords || []).filter(
    (r) => r.workflow_module_id === mod.workflow_module_id && r.tenant_id === expectedTenant
  );
  return { success: true, module: mod, records };
}

export function createDynamicWorkflowRecordForTenant(db, tenant, session, payload) {
  ensureNoCodeOrchestratorState(db);
  const mod = (db.controlPlane.dynamicWorkflowModules || []).find(
    (m) => m.workflow_module_id === payload?.workflow_module_id || m.slug === payload?.workflow_module_id
  );
  if (!mod || !mod.activo) {
    return { success: false, error: 'Módulo dinámico no disponible o pausado.' };
  }
  if (mod.target_plane === 'TENANT') {
    const planCode = String(tenant?.entitlements?.plan_codigo || 'PRO_MULTI_SITE').toUpperCase();
    const plans = Array.isArray(mod.enabled_plans_json) ? mod.enabled_plans_json.map((p) => String(p).toUpperCase()) : [];
    if (plans.length > 0 && !plans.includes(planCode) && !isOwner(session)) {
      return { success: false, error: `Tu plan '${planCode}' no incluye el módulo '${mod.nombre_ejecutivo}'.` };
    }
  }

  const formData = payload?.form_data_json && typeof payload.form_data_json === 'object' ? { ...payload.form_data_json } : {};
  for (const field of mod.fields_schema_json || []) {
    if (field.required) {
      const v = formData[field.field_key];
      if (v === undefined || v === null || String(v).trim() === '') {
        return { success: false, error: `El campo obligatorio '${field.label}' no puede quedar vacío.` };
      }
    }
  }

  const initialState = mod.workflow_states_json?.[0]?.state_key || 'NUEVO';
  const nowIso = new Date().toISOString();
  const recordId = `DREC-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  // Detectar activo / nodo desde campos dinámicos si no se pasaron explícitos
  let assetRef = payload?.id_activo_ref || null;
  let orgNodeRef = payload?.org_node_id || null;
  for (const f of mod.fields_schema_json || []) {
    if (!assetRef && f.field_type === 'ASSET_REF' && formData[f.field_key]) assetRef = String(formData[f.field_key]);
    if (!orgNodeRef && f.field_type === 'ORG_NODE_REF' && formData[f.field_key]) orgNodeRef = String(formData[f.field_key]);
  }

  const record = {
    record_id: recordId,
    workflow_module_id: mod.workflow_module_id,
    module_slug: mod.slug,
    tenant_id: mod.target_plane === 'CONTROL' ? 'CONTROL_PLANE' : tenant.tenant_id,
    id_planta: payload?.id_planta || session?.id_planta || tenant?.plantas?.[0]?.id_planta || 'GLOBAL',
    org_node_id: orgNodeRef,
    id_activo_ref: assetRef,
    current_state: initialState,
    form_data_json: formData,
    state_history_json: [
      {
        from_state: null,
        to_state: initialState,
        actor_email: session?.email || 'usuario@local',
        actor_role: session?.rol || 'USER',
        comment: 'Registro creado',
        timestamp: nowIso
      }
    ],
    automation_logs_json: [],
    created_by_email: session?.email || 'usuario@local',
    created_at: nowIso,
    updated_at: nowIso
  };

  db.dynamicWorkflowRecords = Array.isArray(db.dynamicWorkflowRecords) ? db.dynamicWorkflowRecords : [];
  db.dynamicWorkflowRecords.unshift(record);

  const matched = [
    ...matchAutomationRules(mod, 'ON_CREATE', formData, initialState),
    ...matchAutomationRules(mod, 'ON_FIELD_THRESHOLD', formData, initialState)
  ];
  const fired = executeAutomationActions(db, mod.target_plane === 'TENANT' ? tenant : null, session, mod, record, matched);

  return {
    success: true,
    record,
    automations_fired: fired.logs.length,
    pending_webhooks: fired.pendingWebhooks
  };
}

export function transitionDynamicWorkflowRecordForTenant(db, tenant, session, payload) {
  ensureNoCodeOrchestratorState(db);
  const recordId = String(payload?.record_id || '').trim();
  const toState = String(payload?.to_state || '').trim().toUpperCase();
  const record = (db.dynamicWorkflowRecords || []).find((r) => r.record_id === recordId);
  if (!record) return { success: false, error: `Registro '${recordId}' no encontrado.` };

  const mod = (db.controlPlane.dynamicWorkflowModules || []).find((m) => m.workflow_module_id === record.workflow_module_id);
  if (!mod) return { success: false, error: 'Definición de módulo dinámico no encontrada.' };

  // FORCE RLS: bloquear acceso cross-tenant
  const expectedTenant = mod.target_plane === 'CONTROL' ? 'CONTROL_PLANE' : tenant?.tenant_id;
  if (record.tenant_id !== expectedTenant) {
    return { success: false, error: 'FORCE_RLS_VIOLATION: No puedes modificar registros de otra empresa.' };
  }

  const currentSt = (mod.workflow_states_json || []).find((s) => s.state_key.toUpperCase() === record.current_state.toUpperCase());
  const nextSt = (mod.workflow_states_json || []).find((s) => s.state_key.toUpperCase() === toState);
  if (!currentSt || !nextSt) return { success: false, error: `Etapa destino '${toState}' inválida.` };
  if (currentSt.is_final) return { success: false, error: `La etapa '${currentSt.label}' es final.` };

  if (Array.isArray(currentSt.allowed_transitions) && currentSt.allowed_transitions.length > 0) {
    const allowed = new Set(currentSt.allowed_transitions.map((t) => String(t).toUpperCase()));
    if (!allowed.has(toState)) {
      return { success: false, error: `Transición no permitida de '${currentSt.label}' hacia '${nextSt.label}'.` };
    }
  }

  const rawRole = String(session?.rol || '').toUpperCase();
  const canonicalCp = normalizeControlPlaneRole(rawRole);
  const requiredRole = String(nextSt.responsible_role || 'ANY').toUpperCase();
  const roleAllowed =
    rawRole === 'CLIENT_ADMIN' ||
    rawRole === 'ADMIN' ||
    canonicalCp === 'SAAS_OWNER' ||
    requiredRole === 'ANY' ||
    requiredRole === rawRole ||
    (canonicalCp && requiredRole === canonicalCp);
  if (!roleAllowed) {
    return { success: false, error: `ROLE_TRANSITION_DENIED: Solo '${requiredRole}' o Administrador puede avanzar a '${nextSt.label}'.` };
  }

  const cleanComment = String(payload?.comment || '').trim();
  if (nextSt.require_comment && !cleanComment) {
    return {
      success: false,
      error: `COMMENT_REQUIRED: La etapa '${nextSt.label}' exige un comentario técnico obligatorio.`
    };
  }

  const fromState = record.current_state;
  const nowIso = new Date().toISOString();
  record.current_state = nextSt.state_key;
  record.updated_at = nowIso;
  record.state_history_json = [
    ...(record.state_history_json || []),
    {
      from_state: fromState,
      to_state: nextSt.state_key,
      actor_email: session?.email || 'usuario@local',
      actor_role: rawRole,
      comment: cleanComment || undefined,
      timestamp: nowIso
    }
  ];

  const matched = matchAutomationRules(mod, 'ON_STATE_CHANGE', record.form_data_json, nextSt.state_key);
  const fired = executeAutomationActions(db, mod.target_plane === 'TENANT' ? tenant : null, session, mod, record, matched);

  return {
    success: true,
    record,
    automations_fired: fired.logs.length,
    pending_webhooks: fired.pendingWebhooks
  };
}
