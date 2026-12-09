import crypto from 'node:crypto';
import { isControlPlaneRole, normalizeControlPlaneRole } from './ola5Sprint1Engine.mjs';
import { syncUnifiedTopologyForTenant } from './olaC4Engine.mjs';

const BLIND_HMAC_SALT = process.env.UX_FRICTION_BLIND_SALT || 'esd-control-zero-pii-k-anonymity-v2';

export function computeBlindTenantHash(tenantId) {
  return crypto
    .createHmac('sha256', BLIND_HMAC_SALT)
    .update(String(tenantId || 'anonymous'))
    .digest('hex')
    .slice(0, 16);
}

function appendTenantImmutableJitAudit(tenant, actorEmail, action, detail) {
  if (!tenant) return;
  tenant.auditLogs = Array.isArray(tenant.auditLogs) ? tenant.auditLogs : [];
  const prevHash = tenant.auditLogs[0]?.record_hash || 'GENESIS_WORM_SHA256';
  const idEvento = `EVT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const fecha = new Date().toISOString();
  const cleanDetail = String(detail || '');
  const recordHash = crypto
    .createHash('sha256')
    .update(`${prevHash}|${idEvento}|${fecha}|${actorEmail}|SOPORTE_JIT|${action}|${cleanDetail}`)
    .digest('hex');

  tenant.auditLogs.unshift({
    id_evento: idEvento,
    fecha,
    usuario: actorEmail,
    modulo: 'SOPORTE_JIT',
    accion: action,
    detalle: cleanDetail,
    prev_record_hash: prevHash,
    record_hash: recordHash
  });
}

export function buildSanitizedTenantJitSnapshot(db, tenant) {
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const monthPrefix = nowIso.slice(0, 7);
  const ent = tenant?.entitlements || {};

  const gateways = tenant?.rtlsGateways || [];
  const gatewaysOnline = gateways.filter((g) => String(g.estado || '').toUpperCase() === 'ONLINE').length;
  const tags = tenant?.rtlsTags || [];
  const openGeofenceAlerts = tags.filter((t) => Boolean(t.alerta_geocerca_activa)).length;

  const webhooks = tenant?.webhooks || [];
  const deliveries = tenant?.webhookDeliveries || [];
  const recentFailures = deliveries.filter((d) => String(d.status || '').toUpperCase() !== 'SUCCESS').length;
  const lastDeliveryStatus = deliveries[0]?.status || 'NO_DELIVERIES';

  const ssoMappings = tenant?.ssoMappings || [];
  const ssoProviders = Array.from(new Set(ssoMappings.map((m) => String(m.idp_provider || 'OIDC'))));

  const assets = (tenant?.activos || []).filter((a) => a.estado !== 'BAJA');
  const blockedAssets = assets.filter((a) => ['BLOQUEADA_NC', 'MANTENIMIENTO', 'BLOQUEADA_CAL'].includes(String(a.estado_operativo || '').toUpperCase())).length;
  const openCapas = (tenant?.tickets || []).filter((t) => t.estado !== 'CERRADO').length;
  const expiredInstruments = (tenant?.calibratedInstruments || []).filter(
    (inst) => String(inst.fecha_vencimiento || '').slice(0, 10) < todayIso || String(inst.estado || '').toUpperCase() !== 'VIGENTE'
  ).length;
  const approvedSops = (tenant?.sopDocuments || []).filter(
    (d) => String(d.estado_documento || 'APROBADO').toUpperCase() === 'APROBADO'
  ).length;
  const tenantUsersCount = (db?.personas || []).filter(
    (p) => p.tenant_id === tenant?.tenant_id && !isControlPlaneRole(p.rol) && p.activo !== false
  ).length;
  const aiCallsMonth = (tenant?.iaLogs || []).filter((l) => String(l.fecha || '').startsWith(monthPrefix)).length;

  return {
    captured_at_utc: nowIso,
    tenant_id: tenant?.tenant_id || 'UNKNOWN',
    razon_social: tenant?.razon_social || tenant?.tenant_id || 'Tenant',
    pod_code: tenant?.pod_code || 'MX-BAJIO',
    plan_codigo: ent.plan_codigo || 'PRO_MULTI_SITE',
    estado_suscripcion: ent.estado_suscripcion || 'ACTIVO',
    read_only_mode: Boolean(ent.read_only_mode),
    rtls_health: {
      gateways_total: gateways.length,
      gateways_online: gatewaysOnline,
      gateways_offline: Math.max(0, gateways.length - gatewaysOnline),
      active_tags: tags.length,
      open_geofence_alerts: openGeofenceAlerts
    },
    webhooks_health: {
      endpoints_total: webhooks.length,
      active_endpoints: webhooks.filter((w) => w.activo !== false).length,
      recent_failures: recentFailures,
      last_delivery_status: String(lastDeliveryStatus)
    },
    sso_health: {
      mappings_count: ssoMappings.length,
      providers: ssoProviders,
      require_sso_for_qr_report: Boolean(tenant?.triajePolicy?.require_sso_for_qr_report)
    },
    quotas_usage: {
      sites: { used: (tenant?.plantas || []).filter((p) => p.activo !== 'BAJA').length, max: Number(ent.max_sites) || null },
      assets: { used: assets.length, max: Number(ent.max_assets) || null },
      users: { used: tenantUsersCount, max: Number(ent.max_users) || null },
      rtls_gateways: { used: gateways.length, max: Number(ent.max_rtls_gateways) || null },
      ai_month: { used: aiCallsMonth, max: Number(ent.ai_monthly_quota) || null }
    },
    operations_health: {
      assets_total: assets.length,
      assets_blocked: blockedAssets,
      open_capas: openCapas,
      expired_instruments: expiredInstruments,
      approved_sops: approvedSops
    },
    config_assist_diff: null
  };
}

/**
 * ============================================================================
 * 🎧 OLA 5 SPRINT 3 ENGINE — HELPDESK REGIONAL, SLA, FORMULARIOS, JIT & UX FRICTION
 * ============================================================================
 */

export const OFFICIAL_PRODUCT_DOCS_CATALOG = [
  {
    doc_id: 'PDOC-RTLS-01',
    modulo: 'rtls',
    titulo: 'Guía Oficial: Conectar Antenas Zebra FX9600, Impinj R700, Meraki y Minew',
    keywords: ['zebra', 'impinj', 'meraki', 'minew', 'antena', 'rfid', 'ble', 'uwb', 'rtls', 'portal', 'gateway', 'conectar'],
    resumen: 'Registra tu lector en DataHub ETL -> RTLS IoT & Simulador, selecciona el fabricante y copia el endpoint POST /v1/telemetry/rtls con tu X-Gateway-Key.',
    pasos: [
      'Abre DataHub ETL -> pestaña "RTLS IoT & Simulador" -> "Registrar Lector / Portal".',
      'Elige Tecnología (RFID_UHF / BLE / UWB) y el Fabricante exacto (Zebra FX9600, Impinj R700, Cisco Meraki o Minew).',
      'Guarda el lector y abre el modal "Instrucciones de Conexión Hardware" para copiar la URL HTTPS y el header X-Gateway-Key.',
      'Ejecuta el botón "Probar Conexión con Payload Real" para verificar la traducción automática de lecturas y el movimiento en el Plano 2D.'
    ]
  },
  {
    doc_id: 'PDOC-SOP-02',
    modulo: 'sops',
    titulo: 'Guía Oficial: Subir SOPs Internos (Nivel 1) con Aislamiento FORCE RLS',
    keywords: ['sop', 'procedimiento', 'pdf', 'docx', 'markdown', 'subir', 'indexar', 'rag', 'pgvector', 'instruccion'],
    resumen: 'Carga tus procedimientos internos (PDF, DOCX o Markdown) en Procesos y SOPs para que el Copiloto IA priorice tus reglas N1 sobre la norma general.',
    pasos: [
      'Navega al módulo "Procesos y SOPs" con rol CLIENT_ADMIN o SUPERVISOR.',
      'Ingresa el código de documento (ej. WI-ESD-04), revisión, categoría de equipo aplicable y pega o sube el archivo.',
      'El motor fragmenta el documento en chunks vectoriales aislados estrictamente por tenant_id (FORCE RLS).',
      'Verifica que el Copiloto IA cite tu procedimiento con el badge de autoridad [N1 · SOP Interno].'
    ]
  },
  {
    doc_id: 'PDOC-JIT-03',
    modulo: 'soporte',
    titulo: 'Guía Oficial: Autorizar o Revocar Acceso Temporal de Soporte (Token JIT 24h)',
    keywords: ['soporte', 'jit', 'token', 'autorizar', 'revocar', 'ayuda', 'ticket', 'permiso', 'temporal', '24h'],
    resumen: 'Solo CLIENT_ADMIN puede emitir un pase temporal JIT (máximo 24 horas) para que un ingeniero del Pod Regional diagnostique o asista una configuración bajo bitácora inmutable.',
    pasos: [
      'Abre "Soporte Técnico y Solicitudes" desde el menú lateral.',
      'En la tarjeta "Acceso Temporal de Soporte (Token JIT)", selecciona el alcance (Solo Diagnóstico o Asistencia Config) y vigencia (1 a 24 horas).',
      'Haz clic en "Otorgar Token JIT 24h". Todas las acciones del ingeniero quedan registradas en la bitácora inmutable JIT.',
      'Puedes revocar el pase en 1 clic en cualquier momento desde la misma pantalla.'
    ]
  },
  {
    doc_id: 'PDOC-ORG-04',
    modulo: 'admin',
    titulo: 'Guía Oficial: Configurar Jerarquía de 5 Niveles y Secuencias de ID por Sede',
    keywords: ['jerarquia', 'niveles', 'secuencia', 'folio', 'prefijo', 'sede', 'planta', 'turno', 'whatsapp', 'responsable'],
    resumen: 'Personaliza los nombres de tus 5 niveles organizacionales y define prefijos independientes por sede en modo SEQUENTIAL o ALPHANUM_RANDOM.',
    pasos: [
      'Ingresa a Configuración y SSO -> "Jerarquía & Secuencias por Sede".',
      'Renombra los 5 niveles según tu manufactura (ej. Planta -> Nave -> Línea -> Celda -> Equipo).',
      'En la sección 3, elige la sede o nodo, define el prefijo (ej. GDL-ESD- o MTY-) y selecciona SEQUENTIAL o ALPHANUM_RANDOM.',
      'Para responsables de turno y alertas dirigidas, abre "Turnos por Planta" y captura correo, celular/WhatsApp y extensión.'
    ]
  },
  {
    doc_id: 'PDOC-BI-05',
    modulo: 'datahub',
    titulo: 'Guía Oficial: Self-Service BI Canvas 360° y Conector Power BI / Looker Studio',
    keywords: ['bi', 'power bi', 'looker', 'dashboard', 'mapa de calor', 'heatmap', 'token', 'exportar', 'reporte', 'pdf', 'excel'],
    resumen: 'Arma tableros y mapas de calor cruzando Nodo, Turno y Categoría en DataHub ETL -> BI Canvas 360°, o emite un BI Read-Only Token para Power BI externo.',
    pasos: [
      'Abre DataHub ETL -> pestaña "BI Canvas 360° & Token".',
      'Selecciona Fuente de Datos, Métrica, Dimensión Filas y Cruce Columnas, y pulsa "+ Agregar Widget al Lienzo".',
      'Guarda tu tablero personalizado para compartirlo en tu organización.',
      'Para Power BI / Looker Studio externo, genera un BI Read-Only Token (CLIENT_ADMIN) y consume GET /v1/bi/export con Authorization: Bearer.'
    ]
  },
  {
    doc_id: 'PDOC-CAPA-06',
    modulo: 'capa',
    titulo: 'Guía Oficial: Cierre Estructurado CAPA y AI Quality Gatekeeper',
    keywords: ['capa', 'ticket', 'cerrar', 'gatekeeper', 'calidad', 'causa raiz', 'rca', 'rechaza', 'bloquea', 'calibracion'],
    resumen: 'Para cerrar un ticket CAPA debes seleccionar categoría de causa raíz, componente afectado, acción correctiva y redactar una evidencia técnica clara (el Gatekeeper bloquea textos vagos).',
    pasos: [
      'Abre el ticket en Gestión CAPA y pulsa "Certificar y Cerrar".',
      'Selecciona Causa Raíz, Componente Afectado y Tipo de Acción Correctiva en los selectores.',
      'Usa el botón "Asistir redacción con IA" para generar un cierre técnico auditable.',
      'Adjunta la medición post-reparación en notación 10^n y evidencia fotográfica antes de liberar la estación.'
    ]
  },
  {
    doc_id: 'PDOC-SSO-07',
    modulo: 'admin',
    titulo: 'Guía Oficial: Configurar SSO Entra ID, Política QR /report y BYOM IA',
    keywords: ['sso', 'entra', 'oidc', 'saml', 'byos', 'byom', 'qr', 'report', 'triaje', 'hallazgo', 'seguridad', 'infosec'],
    resumen: 'Administra el mapeo de grupos SSO Entra ID, el interruptor InfoSec para /report y tu propio endpoint corporativo BYOM desde Configuración y SSO.',
    pasos: [
      'Abre Configuración y SSO -> "SSO Entra ID & BYOS" para mapear grupos de tu IdP a roles Tenant Plane.',
      'Activa o desactiva "Exigir SSO en /report" según la política InfoSec de tu planta.',
      'En "IA Corporativa & BYOM" puedes habilitar tu propio endpoint HTTPS (Azure OpenAI, Bedrock, vLLM, etc.) con protección anti-SSRF.'
    ]
  }
];

function tokenizeSimple(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/_-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

export function matchProductDocs(query) {
  const tokens = tokenizeSimple(query);
  if (tokens.length === 0) return [];
  const normalizedQ = String(query || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const isHowTo =
    /\b(como|configurar|conectar|subir|activar|crear|autorizar|revocar|donde|guia|tutorial|usar|power\s?bi|looker|zebra|impinj|meraki|minew|jit|sop|byom|sso)\b/i.test(
      normalizedQ
    );

  const matches = [];
  for (const doc of OFFICIAL_PRODUCT_DOCS_CATALOG) {
    const kw = new Set(doc.keywords);
    const titleToks = new Set(tokenizeSimple(`${doc.titulo} ${doc.resumen}`));
    let hits = 0;
    for (const t of tokens) {
      if (kw.has(t)) hits += 2;
      else if (titleToks.has(t)) hits += 0.75;
    }
    if (hits > 0) {
      const score = Math.min(1, Number((hits / Math.max(3, tokens.length * 1.4) + (isHowTo ? 0.2 : 0)).toFixed(2)));
      if (score >= 0.35) matches.push({ ...doc, score });
    }
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, 3);
}

export function createDefaultSupportSlaPolicies() {
  const nowIso = new Date().toISOString();
  return [
    { policy_id: 'SLA-ENT-CRIT', plan_codigo: 'ENTERPRISE_AI', severidad: 'CRITICA', first_response_minutes: 15, resolution_minutes: 120, auto_escalate_l2_pct: 70, activo: true, updated_at: nowIso },
    { policy_id: 'SLA-ENT-ALTA', plan_codigo: 'ENTERPRISE_AI', severidad: 'ALTA', first_response_minutes: 30, resolution_minutes: 240, auto_escalate_l2_pct: 75, activo: true, updated_at: nowIso },
    { policy_id: 'SLA-ENT-MED', plan_codigo: 'ENTERPRISE_AI', severidad: 'MEDIA', first_response_minutes: 120, resolution_minutes: 480, auto_escalate_l2_pct: 80, activo: true, updated_at: nowIso },
    { policy_id: 'SLA-ENT-BAJA', plan_codigo: 'ENTERPRISE_AI', severidad: 'BAJA', first_response_minutes: 240, resolution_minutes: 1440, auto_escalate_l2_pct: 85, activo: true, updated_at: nowIso },
    { policy_id: 'SLA-PRO-CRIT', plan_codigo: 'PRO_MULTI_SITE', severidad: 'CRITICA', first_response_minutes: 30, resolution_minutes: 240, auto_escalate_l2_pct: 75, activo: true, updated_at: nowIso },
    { policy_id: 'SLA-PRO-ALTA', plan_codigo: 'PRO_MULTI_SITE', severidad: 'ALTA', first_response_minutes: 60, resolution_minutes: 480, auto_escalate_l2_pct: 80, activo: true, updated_at: nowIso },
    { policy_id: 'SLA-STR-CRIT', plan_codigo: 'STARTER_EPA', severidad: 'CRITICA', first_response_minutes: 60, resolution_minutes: 480, auto_escalate_l2_pct: 80, activo: true, updated_at: nowIso }
  ];
}

export function createDefaultSupportFormSchemas() {
  const nowIso = new Date().toISOString();
  return [
    {
      categoria: 'RTLS_HARDWARE',
      titulo: 'Diagnóstico de Antenas / Portales RTLS IoT',
      descripcion: 'Campos técnicos estructurados para acelerar diagnóstico de lectores RFID/BLE/UWB.',
      fields: [
        { field_key: 'fabricante_antena', label: 'Fabricante / Modelo de Antena', field_type: 'SELECT', required: true, options: ['Zebra FX9600/FX7500', 'Impinj Speedway/R700', 'Cisco Meraki/Aruba BLE', 'Minew/Kontakt.io', 'Nativo JSON'] },
        { field_key: 'gateway_id_afectado', label: 'ID de Gateway / Portal', field_type: 'TEXT', required: true, placeholder: 'Ej. GW-SMT-RFID-02' },
        { field_key: 'http_status_observado', label: 'Código HTTP devuelto por /v1/telemetry/rtls', field_type: 'SELECT', required: false, options: ['200 OK sin movimiento', '401 X-Gateway-Key inválida', '404 Gateway no encontrado', 'Timeout / Red Planta'] }
      ],
      updated_by: 'system@esdcloud.io',
      updated_at: nowIso
    },
    {
      categoria: 'SSO_SEGURIDAD',
      titulo: 'Integración SSO Entra ID / InfoSec',
      descripcion: 'Datos de federación OIDC/SAML y aislamiento RLS.',
      fields: [
        { field_key: 'idp_corporativo', label: 'Proveedor de Identidad (IdP)', field_type: 'SELECT', required: true, options: ['Microsoft Entra ID', 'Google Workspace', 'Okta SAML 2.0', 'Otro OIDC'] },
        { field_key: 'claim_afectado', label: 'Grupo / Claim con incidencia', field_type: 'TEXT', required: false, placeholder: 'Ej. GRP_ESD_SUPERVISORS' }
      ],
      updated_by: 'system@esdcloud.io',
      updated_at: nowIso
    },
    {
      categoria: 'COPILOTO_IA',
      titulo: 'Copiloto IA, SOPs N1 y BYOM',
      descripcion: 'Diagnóstico de grounding RAG N1–N4 o endpoint BYOM.',
      fields: [
        { field_key: 'tipo_incidencia_ia', label: 'Tipo de Incidencia IA', field_type: 'SELECT', required: true, options: ['SOP N1 no citado', 'Error conexión BYOM HTTPS', 'Bloqueo Gatekeeper CAPA', 'Cuota de tokens'] },
        { field_key: 'codigo_sop_relacionado', label: 'Código de Documento SOP (opcional)', field_type: 'TEXT', required: false, placeholder: 'Ej. WI-ESD-04' }
      ],
      updated_by: 'system@esdcloud.io',
      updated_at: nowIso
    },
    {
      categoria: 'CONFIGURACION',
      titulo: 'Configuración de Planta, Jerarquía y Turnos',
      descripcion: 'Cambios en nodos, secuencias por sede, checklists o DataHub BI.',
      fields: [
        { field_key: 'modulo_config', label: 'Módulo Involucrado', field_type: 'SELECT', required: true, options: ['Jerarquía & Secuencias', 'Turnos por Planta', 'DataHub BI Canvas', 'Calidad y Protocolos', 'Etiquetas QR/128'] }
      ],
      updated_by: 'system@esdcloud.io',
      updated_at: nowIso
    },
    {
      categoria: 'FACTURACION',
      titulo: 'Suscripción, Plan y Facturación',
      descripcion: 'Ajuste de asientos, moneda o comprobantes fiscales.',
      fields: [
        { field_key: 'tipo_solicitud_billing', label: 'Tipo de Solicitud', field_type: 'SELECT', required: true, options: ['Upgrade de Plan', 'Cambio de Moneda', 'Factura / Comprobante', 'Desbloqueo PAST_DUE'] }
      ],
      updated_by: 'system@esdcloud.io',
      updated_at: nowIso
    },
    {
      categoria: 'INCIDENTE_TECNICO',
      titulo: 'Incidente Técnico en Piso',
      descripcion: 'Reporte de comportamiento inesperado en Kiosco, Plano 2D o CAPA.',
      fields: [
        { field_key: 'modulo_incidente', label: 'Módulo donde ocurrió', field_type: 'SELECT', required: true, options: ['Kiosco Auditoría', 'Plano CAD 2D', 'Gestión CAPA', 'Triaje QR /report', 'Otro'] },
        { field_key: 'estacion_afectada', label: 'ID de Activo / Estación (opcional)', field_type: 'TEXT', required: false, placeholder: 'Ej. ESD-0003' }
      ],
      updated_by: 'system@esdcloud.io',
      updated_at: nowIso
    }
  ];
}

function findSlaPolicy(db, planCodigo, severidad) {
  const list = db.controlPlane.supportSlaPolicies || [];
  return (
    list.find((p) => p.plan_codigo === planCodigo && p.severidad === severidad && p.activo) ||
    list.find((p) => p.severidad === severidad && p.activo) || {
      policy_id: 'SLA-FALLBACK',
      plan_codigo: planCodigo || 'ENTERPRISE_AI',
      severidad: severidad || 'MEDIA',
      first_response_minutes: 60,
      resolution_minutes: 480,
      auto_escalate_l2_pct: 75,
      activo: true
    }
  );
}

export function evaluateTicketSlaAndEscalate(db, ticket, nowMs = Date.now()) {
  const policy = findSlaPolicy(db, ticket.plan_codigo, ticket.severidad);
  if (ticket.estado === 'RESUELTO' || ticket.estado === 'CERRADO' || ticket.resolved_at) {
    const resMs = new Date(ticket.resolved_at || nowMs).getTime();
    const dueMs = new Date(ticket.resolution_due_at).getTime();
    ticket.sla_status = resMs <= dueMs ? 'MET' : 'BREACHED';
    ticket.sla_elapsed_pct = 100;
    return ticket;
  }

  const createdMs = new Date(ticket.created_at).getTime();
  const targetDueMs = !ticket.first_responded_at
    ? new Date(ticket.first_response_due_at).getTime()
    : new Date(ticket.resolution_due_at).getTime();
  const windowMs = Math.max(60_000, targetDueMs - createdMs);
  const elapsedPct = Math.round((Math.max(0, nowMs - createdMs) / windowMs) * 100);
  const threshold = Math.max(50, Math.min(99, Number(policy.auto_escalate_l2_pct || 75)));

  let status = 'ON_TRACK';
  if (nowMs > targetDueMs) status = 'BREACHED';
  else if (elapsedPct >= threshold) status = 'AT_RISK';

  ticket.sla_status = status;
  ticket.sla_elapsed_pct = elapsedPct;

  if (ticket.assigned_tier === 'L1' && (status === 'AT_RISK' || status === 'BREACHED')) {
    ticket.assigned_tier = 'L2';
    ticket.auto_escalated_l2 = true;
    if (ticket.estado === 'ABIERTO' || ticket.estado === 'EN_PROGRESO') {
      ticket.estado = 'ESCALADO_L2';
    }
  }
  return ticket;
}

export function ensureOla5Sprint3State(db) {
  let dirty = false;
  if (!db.controlPlane) {
    db.controlPlane = {};
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.supportSlaPolicies) || db.controlPlane.supportSlaPolicies.length === 0) {
    db.controlPlane.supportSlaPolicies = createDefaultSupportSlaPolicies();
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.supportFormSchemas) || db.controlPlane.supportFormSchemas.length === 0) {
    db.controlPlane.supportFormSchemas = createDefaultSupportFormSchemas();
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.supportTickets) || db.controlPlane.supportTickets.length === 0) {
    const now = Date.now();
    const created1 = new Date(now - 25 * 60000).toISOString();
    const created2 = new Date(now - 90 * 60000).toISOString();
    db.controlPlane.supportTickets = [
      {
        id_ticket_soporte: 'SUP-2026-001',
        tenant_id: 'TNT-ELECTRO-01',
        razon_social: 'ElectroTech Manufactura S.A. de C.V.',
        pod_code: 'MX-BAJIO',
        plan_codigo: 'ENTERPRISE_AI',
        created_by_email: 'carlos.mendoza@electrotech-ems.com',
        categoria: 'RTLS_HARDWARE',
        severidad: 'ALTA',
        asunto: 'Antena Zebra FX9600 en Portal SMT-01 devuelve 401 al enviar tag_reads',
        descripcion: 'Configuramos la antena Zebra FX9600 hacia /v1/telemetry/rtls pero recibimos 401. Solicitamos validación de X-Gateway-Key y mapeo de EPC.',
        estado: 'ABIERTO',
        assigned_tier: 'L1',
        assigned_staff_email: 'valeria.soto@esdcloud.io',
        form_answers_json: {
          fabricante_antena: 'Zebra FX9600/FX7500',
          gateway_id_afectado: 'GW-SMT-RFID-02',
          http_status_observado: '401 X-Gateway-Key inválida'
        },
        session_context_json: {
          modulo_origen: 'datahub:rtls',
          id_planta: 'PLT-AZT-01',
          rol_usuario: 'CLIENT_ADMIN',
          plan_codigo: 'ENTERPRISE_AI'
        },
        first_response_due_at: new Date(now + 5 * 60000).toISOString(),
        resolution_due_at: new Date(now + 215 * 60000).toISOString(),
        first_responded_at: null,
        resolved_at: null,
        sla_status: 'AT_RISK',
        sla_elapsed_pct: 83,
        auto_escalated_l2: false,
        created_at: created1,
        updated_at: created1,
        messages: [
          {
            message_id: 'MSG-SEED-01',
            id_ticket_soporte: 'SUP-2026-001',
            author_email: 'carlos.mendoza@electrotech-ems.com',
            author_role: 'CLIENT_ADMIN',
            is_internal_note: false,
            body: 'Adjuntamos el ID del portal GW-SMT-RFID-02. Podemos otorgar Token JIT si necesitan revisar los logs del gateway.',
            created_at: created1
          },
          {
            message_id: 'MSG-SEED-02',
            id_ticket_soporte: 'SUP-2026-001',
            author_email: 'valeria.soto@esdcloud.io',
            author_role: 'SAAS_SUPPORT_L1',
            is_internal_note: true,
            body: 'Nota interna L1: revisar si la antena está enviando X-Gateway-Key en el header o como query param. Verificar en PDOC-RTLS-01.',
            created_at: new Date(now - 10 * 60000).toISOString()
          }
        ]
      },
      {
        id_ticket_soporte: 'SUP-2026-002',
        tenant_id: 'TNT-NORTE-DEMO',
        razon_social: 'AeroTech Monterrey EMS (Pod MX-NORTE)',
        pod_code: 'MX-NORTE',
        plan_codigo: 'PRO_MULTI_SITE',
        created_by_email: 'admin@aerotech-mty.example',
        categoria: 'SSO_SEGURIDAD',
        severidad: 'MEDIA',
        asunto: 'Mapeo de grupo Microsoft Entra ID para Auditores de Turno 3',
        descripcion: 'Necesitamos validar el mapeo del grupo GRP_ESD_AUD_T3 hacia el rol AUDITOR en Planta MTY-02.',
        estado: 'EN_PROGRESO',
        assigned_tier: 'L2',
        assigned_staff_email: 'hector.navarro@esdcloud.io',
        form_answers_json: {
          idp_corporativo: 'Microsoft Entra ID',
          claim_afectado: 'GRP_ESD_AUD_T3'
        },
        session_context_json: {
          modulo_origen: 'admin:sso',
          id_planta: 'PLT-MTY-02',
          rol_usuario: 'CLIENT_ADMIN',
          plan_codigo: 'PRO_MULTI_SITE'
        },
        first_response_due_at: new Date(now - 30 * 60000).toISOString(),
        resolution_due_at: new Date(now + 390 * 60000).toISOString(),
        first_responded_at: new Date(now - 70 * 60000).toISOString(),
        resolved_at: null,
        sla_status: 'ON_TRACK',
        sla_elapsed_pct: 18,
        auto_escalated_l2: false,
        created_at: created2,
        updated_at: created2,
        messages: []
      }
    ];
    dirty = true;
  }

  if (!Array.isArray(db.controlPlane.supportJitGrants)) {
    db.controlPlane.supportJitGrants = [];
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.supportJitAuditLogs)) {
    db.controlPlane.supportJitAuditLogs = [];
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.uxFrictionClusters)) {
    db.controlPlane.uxFrictionClusters = [
      {
        cluster_id: 'UXC-CAPA-01',
        modulo: 'capa',
        componente: 'AI Quality Gatekeeper (Cierre CAPA)',
        event_type: 'CAPA_GATEKEEPER_BLOCK',
        etiqueta_anonimizada: 'Rechazos recurrentes en cierre CAPA por descripciones genéricas (< 15 caracteres o sin medición post-reparación)',
        total_eventos: 42,
        distinct_tenants: 6,
        avg_resolution_min: 6.8,
        roadmap_recommendation: 'Agregar plantillas rápidas de causa raíz por categoría de equipo directamente sobre el campo de cierre.',
        b2b_training_opportunity: 'Taller práctico de 2h: Redacción de RCA Auditable bajo ANSI/ESD S20.20 para técnicos de mantenimiento.'
      },
      {
        cluster_id: 'UXC-RTLS-02',
        modulo: 'rtls',
        componente: 'Conexión Antenas Zebra / Impinj',
        event_type: 'COPILOT_PRODUCT_QUESTION',
        etiqueta_anonimizada: 'Consultas frecuentes al Copiloto sobre cómo configurar webhooks HTTP POST en lectores RFID UHF Zebra e Impinj',
        total_eventos: 29,
        distinct_tenants: 5,
        avg_resolution_min: 8.4,
        roadmap_recommendation: 'Incorporar exportador de archivo de configuración nativo (.json/.xml) descargable para lectores Zebra FX9600.',
        b2b_training_opportunity: 'Servicio de Puesta en Marcha RTLS IoT en Planta (calibración de portales RFID UHF y geocercas EPA).'
      },
      {
        cluster_id: 'UXC-SOPS-03',
        modulo: 'sops',
        componente: 'Biblioteca SOP Nivel 1 (pgvector)',
        event_type: 'COPILOT_PRODUCT_QUESTION',
        etiqueta_anonimizada: 'Dudas sobre estructura recomendada de Work Instructions (PDF/Markdown) para máxima precisión del RAG N1',
        total_eventos: 19,
        distinct_tenants: 4,
        avg_resolution_min: 4.1,
        roadmap_recommendation: 'Mostrar indicador visual de calidad de chunking y vista previa de citas N1 antes de guardar el SOP.',
        b2b_training_opportunity: 'Consultoría de Estandarización Documental: Migración de SOPs ESD a formato optimizado para IA Industrial.'
      },
      {
        cluster_id: 'UXC-KIOSK-04',
        modulo: 'kiosco',
        componente: 'Interlock de Calibración de Instrumento',
        event_type: 'CALIBRATION_INTERLOCK_BLOCK',
        etiqueta_anonimizada: 'Bloqueos en piso por medidor con certificado de calibración vencido (sin aviso previo de 15 días)',
        total_eventos: 16,
        distinct_tenants: 3,
        avg_resolution_min: 5.2,
        roadmap_recommendation: 'Enviar alerta anticipada de vencimiento de calibración 15 días antes al Supervisor y responsable de turno.',
        b2b_training_opportunity: 'Paquete de Calibración Trazable NIST + Gestión Preventiva de Instrumentos Megóhmetros/CPM.'
      },
      {
        cluster_id: 'UXC-PRIV-SUPPRESS',
        modulo: 'admin',
        componente: 'Migración SSO Custom SAML',
        event_type: 'FORM_VALIDATION_RETRY',
        etiqueta_anonimizada: 'Cluster con solo 2 tenants (DEBE ser suprimido por candado k >= 3)',
        total_eventos: 7,
        distinct_tenants: 2,
        avg_resolution_min: 9.0,
        roadmap_recommendation: 'No debe aparecer hasta alcanzar k >= 3 tenants.',
        b2b_training_opportunity: null
      }
    ];
    dirty = true;
  }
  return dirty;
}

function getStaffRecordForSession(db, session) {
  const email = String(session?.email || '').trim().toLowerCase();
  const staff = (db.controlPlane.saasStaffMembers || []).find((s) => s.email.toLowerCase() === email);
  if (staff) return staff;
  const canonical = normalizeControlPlaneRole(session?.rol);
  if (!canonical) return null;
  const allPods = (db.controlPlane.regionalPods || []).map((p) => p.pod_code);
  return {
    staff_id: 'STF-SESSION',
    email,
    saas_role: canonical,
    assigned_pods: canonical === 'SAAS_OWNER' ? allPods : ['MX-BAJIO'],
    activo: true
  };
}

export function getTenantSupportWorkspaceRecord(db, tenant) {
  ensureOla5Sprint3State(db);
  let escalatedAny = false;
  const tickets = (db.controlPlane.supportTickets || [])
    .filter((t) => t.tenant_id === tenant.tenant_id)
    .map((t) => {
      const prevTier = t.assigned_tier;
      const prevState = t.estado;
      evaluateTicketSlaAndEscalate(db, t);
      if (t.assigned_tier !== prevTier || t.estado !== prevState) escalatedAny = true;
      return {
        ...t,
        // Jamás exponer notas internas de soporte al Tenant Plane
        messages: (t.messages || []).filter((m) => !m.is_internal_note)
      };
    });

  const grants = (db.controlPlane.supportJitGrants || []).filter((g) => g.tenant_id === tenant.tenant_id);
  const audits = (db.controlPlane.supportJitAuditLogs || []).filter((a) => a.tenant_id === tenant.tenant_id);

  return {
    success: true,
    pod_code: tenant.pod_code || 'MX-BAJIO',
    tickets,
    form_schemas: db.controlPlane.supportFormSchemas || [],
    jit_grants: grants,
    jit_audit_logs: audits,
    escalated_any: escalatedAny
  };
}

export function createSupportTicketRecord(db, tenant, session, payload) {
  ensureOla5Sprint3State(db);
  const categoria = String(payload?.categoria || 'INCIDENTE_TECNICO').toUpperCase();
  const severidad = String(payload?.severidad || 'MEDIA').toUpperCase();
  const asunto = String(payload?.asunto || '').trim();
  const descripcion = String(payload?.descripcion || '').trim();
  if (!asunto || asunto.length < 4) return { success: false, error: 'El asunto del ticket es obligatorio.' };
  if (!descripcion || descripcion.length < 8) return { success: false, error: 'Describe el contexto técnico del problema.' };

  const schema = (db.controlPlane.supportFormSchemas || []).find((s) => s.categoria === categoria);
  const answers = payload?.form_answers_json && typeof payload.form_answers_json === 'object' ? payload.form_answers_json : {};
  if (schema && Array.isArray(schema.fields)) {
    for (const f of schema.fields) {
      const v = answers[f.field_key];
      const empty = v === undefined || v === null || (typeof v === 'string' && !v.trim());
      if (f.required && empty) {
        return { success: false, error: `Campo obligatorio faltante para ${categoria}: "${f.label}".` };
      }
    }
  }

  const planCode = tenant.entitlements?.plan_codigo || 'ENTERPRISE_AI';
  const policy = findSlaPolicy(db, planCode, severidad);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const firstDue = new Date(nowMs + Number(policy.first_response_minutes || 60) * 60000).toISOString();
  const resDue = new Date(nowMs + Number(policy.resolution_minutes || 480) * 60000).toISOString();

  const id = `SUP-${new Date().getFullYear()}-${String((db.controlPlane.supportTickets || []).length + 1).padStart(3, '0')}`;
  const ticket = {
    id_ticket_soporte: id,
    tenant_id: tenant.tenant_id,
    razon_social: tenant.razon_social || tenant.tenant_id,
    pod_code: tenant.pod_code || 'MX-BAJIO',
    plan_codigo: planCode,
    created_by_email: session?.email || 'user@tenant',
    categoria,
    severidad,
    asunto,
    descripcion,
    estado: 'ABIERTO',
    assigned_tier: severidad === 'CRITICA' ? 'L2' : 'L1',
    assigned_staff_email: null,
    form_answers_json: answers,
    session_context_json: {
      ...(payload?.session_context_json || {}),
      rol_usuario: session?.rol || 'USER',
      id_planta: session?.id_planta || 'GLOBAL',
      plan_codigo: planCode,
      captured_at_utc: nowIso
    },
    first_response_due_at: firstDue,
    resolution_due_at: resDue,
    first_responded_at: null,
    resolved_at: null,
    sla_status: 'ON_TRACK',
    sla_elapsed_pct: 0,
    auto_escalated_l2: false,
    created_at: nowIso,
    updated_at: nowIso,
    messages: []
  };

  db.controlPlane.supportTickets.unshift(ticket);
  return { success: true, ticket };
}

export function postSupportTicketMessageRecord(db, tenant, session, payload) {
  ensureOla5Sprint3State(db);
  const ticketId = String(payload?.id_ticket_soporte || '').trim();
  const body = String(payload?.body || '').trim();
  if (!ticketId || !body) return { success: false, error: 'Ticket y mensaje son obligatorios.' };

  const ticket = (db.controlPlane.supportTickets || []).find((t) => t.id_ticket_soporte === ticketId);
  if (!ticket) return { success: false, error: `Ticket '${ticketId}' no encontrado.` };

  const actorIsControl = isControlPlaneRole(session?.rol);
  if (!actorIsControl && ticket.tenant_id !== tenant.tenant_id) {
    return { success: false, error: 'TENANT_ISOLATION_VIOLATION: No puedes comentar tickets de otro tenant.' };
  }
  if (actorIsControl) {
    const canonical = normalizeControlPlaneRole(session?.rol);
    if (canonical !== 'SAAS_OWNER') {
      const staff = getStaffRecordForSession(db, session);
      const podSet = new Set((staff?.assigned_pods || []).map((p) => String(p).toUpperCase()));
      if (!podSet.has(String(ticket.pod_code || '').toUpperCase())) {
        return {
          success: false,
          error: `POD_ACCESS_DENIED: El ticket ${ticketId} pertenece al Pod '${ticket.pod_code}', fuera de tu asignación regional.`
        };
      }
    }
  }
  const isInternalNote = actorIsControl && Boolean(payload?.is_internal_note);

  const nowIso = new Date().toISOString();
  const msg = {
    message_id: `MSG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    id_ticket_soporte: ticketId,
    author_email: session?.email || 'user@local',
    author_role: session?.rol || 'USER',
    is_internal_note: isInternalNote,
    body,
    created_at: nowIso
  };
  ticket.messages = Array.isArray(ticket.messages) ? ticket.messages : [];
  ticket.messages.push(msg);

  if (actorIsControl && !isInternalNote && !ticket.first_responded_at) {
    ticket.first_responded_at = nowIso;
    if (ticket.estado === 'ABIERTO') ticket.estado = 'EN_PROGRESO';
  }
  ticket.updated_at = nowIso;
  evaluateTicketSlaAndEscalate(db, ticket);

  return {
    success: true,
    message: msg,
    ticket: actorIsControl
      ? ticket
      : { ...ticket, messages: ticket.messages.filter((m) => !m.is_internal_note) }
  };
}

export function grantTenantSupportJitTokenRecord(db, tenant, session, payload) {
  ensureOla5Sprint3State(db);
  const roleUpper = String(session?.rol || '').toUpperCase();
  if (!['CLIENT_ADMIN', 'ADMIN', 'SAAS_OWNER'].includes(roleUpper)) {
    return {
      success: false,
      error: 'Solo CLIENT_ADMIN puede autorizar un Token Temporal de Soporte JIT (máx. 24h).'
    };
  }
  const hours = Number(payload?.duration_hours || 4);
  if (!Number.isFinite(hours) || hours < 1 || hours > 24) {
    return { success: false, error: 'La vigencia del Token JIT debe estar entre 1 y 24 horas.' };
  }
  const scope = String(payload?.access_scope || 'READ_ONLY_DIAG').toUpperCase() === 'CONFIG_ASSIST'
    ? 'CONFIG_ASSIST'
    : 'READ_ONLY_DIAG';
  const reason = String(payload?.reason || '').trim();
  if (reason.length < 5) {
    return { success: false, error: 'Indica un motivo claro para la autorización temporal JIT.' };
  }

  const nowMs = Date.now();
  const grant = {
    grant_id: `JIT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    tenant_id: tenant.tenant_id,
    id_ticket_soporte: payload?.id_ticket_soporte || null,
    granted_by_email: session?.email || 'client-admin@local',
    allowed_pod_code: tenant.pod_code || 'MX-BAJIO',
    assigned_staff_id: null,
    access_scope: scope,
    reason,
    expires_at_utc: new Date(nowMs + hours * 3600000).toISOString(),
    revoked_at_utc: null,
    created_at: new Date(nowMs).toISOString()
  };

  db.controlPlane.supportJitGrants.unshift(grant);
  return { success: true, grant };
}

export function revokeTenantSupportJitTokenRecord(db, tenant, session, grantId) {
  ensureOla5Sprint3State(db);
  const roleUpper = String(session?.rol || '').toUpperCase();
  const canonical = normalizeControlPlaneRole(roleUpper);
  const isSupportRole = canonical === 'SAAS_OWNER' || canonical === 'SAAS_SUPPORT_L1' || canonical === 'SAAS_SUPPORT_L2';
  if (!['CLIENT_ADMIN', 'ADMIN'].includes(roleUpper) && !isSupportRole) {
    return { success: false, error: 'Solo CLIENT_ADMIN o personal de soporte autorizado puede revocar tokens JIT.' };
  }
  const found = (db.controlPlane.supportJitGrants || []).find((g) => {
    if (g.grant_id !== grantId) return false;
    if (isSupportRole) return true;
    return g.tenant_id === tenant?.tenant_id;
  });
  if (!found) return { success: false, error: `Token JIT '${grantId}' no encontrado.` };
  if (isSupportRole && canonical !== 'SAAS_OWNER') {
    const staff = getStaffRecordForSession(db, session);
    const podSet = new Set((staff?.assigned_pods || []).map((p) => String(p).toUpperCase()));
    if (!podSet.has(String(found.allowed_pod_code || '').toUpperCase())) {
      return { success: false, error: `JIT_POD_MISMATCH: Token asignado al Pod ${found.allowed_pod_code}.` };
    }
  }
  const nowIso = new Date().toISOString();
  found.revoked_at_utc = nowIso;
  const targetTenant = db.tenants?.[found.tenant_id] || tenant;
  const revokeAudit = {
    audit_id: `JITAUD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    grant_id: found.grant_id,
    tenant_id: found.tenant_id,
    staff_email: session?.email || 'client-admin@local',
    staff_role: canonical || roleUpper,
    action_code: 'REVOKE_JIT',
    target_resource: 'jit_session',
    detail: `Token JIT ${found.grant_id} revocado inmediatamente por ${session?.email || roleUpper}.`,
    created_at: nowIso
  };
  db.controlPlane.supportJitAuditLogs.unshift(revokeAudit);
  appendTenantImmutableJitAudit(
    targetTenant,
    session?.email || 'client-admin@local',
    'REVOCAR_TOKEN_JIT',
    `${found.grant_id} revocado inmediatamente (${found.access_scope})`
  );
  return { success: true, id: grantId, message: `Token JIT ${grantId} revocado inmediatamente.` };
}

export function getControlPlaneSupportQueueRecord(db, session) {
  ensureOla5Sprint3State(db);
  const canonical = normalizeControlPlaneRole(session?.rol);
  if (!canonical || !['SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2'].includes(canonical)) {
    return { success: false, assigned_pods: [], tickets: [], sla_policies: [], form_schemas: [], active_jit_grants: [], jit_audit_logs: [], error: 'Acceso restringido a Soporte Regional / SAAS_OWNER.' };
  }

  const staff = getStaffRecordForSession(db, session);
  const assignedPods = canonical === 'SAAS_OWNER'
    ? (db.controlPlane.regionalPods || []).map((p) => p.pod_code)
    : staff?.assigned_pods || [];
  const podSet = new Set(assignedPods.map((p) => String(p).toUpperCase()));

  let escalatedAny = false;
  const tickets = (db.controlPlane.supportTickets || [])
    .filter((t) => canonical === 'SAAS_OWNER' || podSet.has(String(t.pod_code).toUpperCase()))
    .map((t) => {
      const prevTier = t.assigned_tier;
      const prevState = t.estado;
      const evaluated = evaluateTicketSlaAndEscalate(db, t);
      if (evaluated.assigned_tier !== prevTier || evaluated.estado !== prevState) escalatedAny = true;
      return evaluated;
    });

  const nowMs = Date.now();
  const activeGrants = (db.controlPlane.supportJitGrants || []).filter(
    (g) =>
      !g.revoked_at_utc &&
      new Date(g.expires_at_utc).getTime() > nowMs &&
      (canonical === 'SAAS_OWNER' || podSet.has(String(g.allowed_pod_code).toUpperCase()))
  );

  const jitLogs = (db.controlPlane.supportJitAuditLogs || []).filter((log) => {
    if (canonical === 'SAAS_OWNER') return true;
    const g = (db.controlPlane.supportJitGrants || []).find((x) => x.grant_id === log.grant_id);
    return g ? podSet.has(String(g.allowed_pod_code).toUpperCase()) : false;
  });

  return {
    success: true,
    assigned_pods: assignedPods,
    tickets,
    sla_policies: db.controlPlane.supportSlaPolicies || [],
    form_schemas: db.controlPlane.supportFormSchemas || [],
    active_jit_grants: activeGrants,
    jit_audit_logs: jitLogs,
    escalated_any: escalatedAny
  };
}

export function updateSupportTicketStatusRecord(db, session, payload) {
  ensureOla5Sprint3State(db);
  const canonical = normalizeControlPlaneRole(session?.rol);
  if (!canonical || !['SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2'].includes(canonical)) {
    return { success: false, error: 'Solo personal de soporte SaaS puede actualizar el estado del ticket.' };
  }
  const ticket = (db.controlPlane.supportTickets || []).find((t) => t.id_ticket_soporte === payload?.id_ticket_soporte);
  if (!ticket) return { success: false, error: 'Ticket no encontrado.' };

  const staff = getStaffRecordForSession(db, session);
  const podSet = new Set((staff?.assigned_pods || []).map((p) => String(p).toUpperCase()));
  if (canonical !== 'SAAS_OWNER' && !podSet.has(String(ticket.pod_code || '').toUpperCase())) {
    return { success: false, error: `Acceso denegado: este ticket pertenece al Pod ${ticket.pod_code}.` };
  }

  const nowIso = new Date().toISOString();
  if (payload?.estado) ticket.estado = String(payload.estado).toUpperCase();
  if (payload?.assigned_tier === 'L1' || payload?.assigned_tier === 'L2') {
    ticket.assigned_tier = payload.assigned_tier;
    if (payload.assigned_tier === 'L2' && ticket.estado === 'ABIERTO') ticket.estado = 'ESCALADO_L2';
  }
  if (!ticket.first_responded_at && ticket.estado !== 'ABIERTO') ticket.first_responded_at = nowIso;
  if (ticket.estado === 'RESUELTO' || ticket.estado === 'CERRADO') ticket.resolved_at = nowIso;
  ticket.assigned_staff_email = session?.email || ticket.assigned_staff_email;
  ticket.updated_at = nowIso;
  evaluateTicketSlaAndEscalate(db, ticket);
  return { success: true, ticket };
}

export function executeSupportJitActionRecord(db, session, payload) {
  ensureOla5Sprint3State(db);
  const canonical = normalizeControlPlaneRole(session?.rol);
  if (!canonical || !['SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2'].includes(canonical)) {
    return { success: false, error: 'Acceso restringido a personal de soporte SaaS.' };
  }
  const grant = (db.controlPlane.supportJitGrants || []).find((g) => g.grant_id === payload?.grant_id);
  if (!grant) return { success: false, error: 'Token JIT no encontrado.' };
  if (grant.revoked_at_utc) return { success: false, error: 'JIT_GRANT_REVOKED: El cliente revocó este token.' };
  if (new Date(grant.expires_at_utc).getTime() < Date.now()) {
    return { success: false, error: 'JIT_GRANT_EXPIRED: El token de 24h ha expirado.' };
  }

  const staff = getStaffRecordForSession(db, session);
  const podSet = new Set((staff?.assigned_pods || []).map((p) => String(p).toUpperCase()));
  if (canonical !== 'SAAS_OWNER' && !podSet.has(String(grant.allowed_pod_code || '').toUpperCase())) {
    return { success: false, error: `JIT_POD_MISMATCH: Token asignado exclusivamente al Pod ${grant.allowed_pod_code}.` };
  }

  const actionCode = String(payload?.action_code || 'READ_ONLY_DIAG').toUpperCase();
  if (actionCode === 'CONFIG_ASSIST') {
    if (canonical === 'SAAS_SUPPORT_L1') {
      return {
        success: false,
        error: 'JIT_L1_CONFIG_DENIED: Soporte L1 solo tiene permiso de diagnóstico READ_ONLY_DIAG. Escala a L2.'
      };
    }
    if (grant.access_scope !== 'CONFIG_ASSIST') {
      return {
        success: false,
        error: 'JIT_SCOPE_READ_ONLY: El cliente solo autorizó modo READ_ONLY_DIAG en este token.'
      };
    }
  }

  const targetTenant = db.tenants?.[grant.tenant_id] || null;
  const diagnosticSnapshot = targetTenant ? buildSanitizedTenantJitSnapshot(db, targetTenant) : null;

  if (actionCode === 'CONFIG_ASSIST' && targetTenant && diagnosticSnapshot) {
    const remediationCode = String(payload?.remediation_code || 'VERIFY_TOPOLOGY_SYNC').toUpperCase();
    if (remediationCode === 'VERIFY_TOPOLOGY_SYNC') {
      const beforeNodes = (targetTenant.orgHierarchyNodes || []).length;
      const beforeAreas = (targetTenant.areas || []).length;
      syncUnifiedTopologyForTenant(targetTenant);
      diagnosticSnapshot.config_assist_diff = {
        remediation_code: 'VERIFY_TOPOLOGY_SYNC',
        summary: 'Sincronización de Topología Única orgHierarchyNodes <-> DB_Areas verificada.',
        before: { org_nodes: beforeNodes, legacy_areas: beforeAreas },
        after: {
          org_nodes: (targetTenant.orgHierarchyNodes || []).length,
          legacy_areas: (targetTenant.areas || []).length
        }
      };
    } else if (remediationCode === 'RESET_WEBHOOK_FAILURES') {
      const beforeFailures = (targetTenant.webhookDeliveries || []).filter((d) => d.status !== 'SUCCESS').length;
      targetTenant.webhookDeliveries = (targetTenant.webhookDeliveries || []).filter((d) => d.status === 'SUCCESS');
      diagnosticSnapshot.webhooks_health.recent_failures = 0;
      diagnosticSnapshot.config_assist_diff = {
        remediation_code: 'RESET_WEBHOOK_FAILURES',
        summary: 'Cola de fallos de webhooks depurada para reintento limpio.',
        before: { failed_deliveries: beforeFailures },
        after: { failed_deliveries: 0 }
      };
    } else if (remediationCode === 'CLEAR_EXPIRED_READ_ONLY') {
      const prevReadOnly = Boolean(targetTenant.entitlements?.read_only_mode);
      const isStatusActive = ['ACTIVO', 'TRIAL'].includes(String(targetTenant.entitlements?.estado_suscripcion || '').toUpperCase());
      if (isStatusActive && targetTenant.entitlements) {
        targetTenant.entitlements.read_only_mode = false;
      }
      diagnosticSnapshot.read_only_mode = Boolean(targetTenant.entitlements?.read_only_mode);
      diagnosticSnapshot.config_assist_diff = {
        remediation_code: 'CLEAR_EXPIRED_READ_ONLY',
        summary: isStatusActive
          ? 'Bandera read_only_mode liberada para cuenta con suscripción vigente.'
          : 'Suscripción en estado no activo; se preserva read_only_mode.',
        before: { read_only_mode: prevReadOnly },
        after: { read_only_mode: Boolean(targetTenant.entitlements?.read_only_mode) }
      };
    } else {
      const prevRisks = (targetTenant.predictiveRisks || []).length;
      diagnosticSnapshot.config_assist_diff = {
        remediation_code: 'RECOMPUTE_PREDICTIVE_RUL',
        summary: 'Diagnóstico de alertas predictivas RUL/MTBF auditado en vivo.',
        before: { predictive_risks_count: prevRisks },
        after: { predictive_risks_count: (targetTenant.predictiveRisks || []).length }
      };
    }
  }

  const audit = {
    audit_id: `JITAUD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    grant_id: grant.grant_id,
    tenant_id: grant.tenant_id,
    staff_email: session?.email || 'support@esdcloud.io',
    staff_role: canonical,
    action_code: actionCode,
    target_resource: String(payload?.target_resource || 'tenant_diagnostics').trim(),
    detail: String(payload?.detail || 'Diagnóstico técnico ejecutado bajo Token JIT').trim(),
    created_at: new Date().toISOString()
  };

  db.controlPlane.supportJitAuditLogs.unshift(audit);
  appendTenantImmutableJitAudit(
    targetTenant,
    audit.staff_email,
    `JIT_${actionCode}`,
    `[${grant.grant_id}] ${audit.target_resource} · ${audit.detail}`
  );
  return { success: true, audit, diagnostic_snapshot: diagnosticSnapshot };
}

export function getSupportAgentAssistRecord(db, session, idTicketSoporte) {
  ensureOla5Sprint3State(db);
  const canonical = normalizeControlPlaneRole(session?.rol);
  if (!canonical || !['SAAS_OWNER', 'SAAS_SUPPORT_L1', 'SAAS_SUPPORT_L2'].includes(canonical)) {
    return { success: false, id_ticket_soporte: idTicketSoporte, probable_diagnosis: '', confidence_pct: 0, recommended_escalation: 'KEEP_L1', escalation_reason: '', guided_steps: [], product_docs_citations: [], draft_client_reply: '', error: 'Acceso restringido a Soporte SaaS.' };
  }
  const ticket = (db.controlPlane.supportTickets || []).find((t) => t.id_ticket_soporte === idTicketSoporte);
  if (!ticket) {
    return { success: false, id_ticket_soporte: idTicketSoporte, probable_diagnosis: '', confidence_pct: 0, recommended_escalation: 'KEEP_L1', escalation_reason: '', guided_steps: [], product_docs_citations: [], draft_client_reply: '', error: 'Ticket no encontrado.' };
  }
  if (canonical !== 'SAAS_OWNER') {
    const staff = getStaffRecordForSession(db, session);
    const podSet = new Set((staff?.assigned_pods || []).map((p) => String(p).toUpperCase()));
    if (!podSet.has(String(ticket.pod_code || '').toUpperCase())) {
      return { success: false, id_ticket_soporte: idTicketSoporte, probable_diagnosis: '', confidence_pct: 0, recommended_escalation: 'KEEP_L1', escalation_reason: '', guided_steps: [], product_docs_citations: [], draft_client_reply: '', error: `POD_ACCESS_DENIED: Ticket fuera de tus Pods regionales (${ticket.pod_code}).` };
    }
  }
  evaluateTicketSlaAndEscalate(db, ticket);
  const answersSummary = Object.entries(ticket.form_answers_json || {})
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(' · ');
  const docs = matchProductDocs(`${ticket.categoria} ${ticket.asunto} ${ticket.descripcion} ${answersSummary}`);

  const diagMap = {
    RTLS_HARDWARE: 'Desalineación de payload de fabricante (Zebra/Impinj/Meraki/Minew), X-Gateway-Key inválida o mapeo de zona EPA en el gateway.',
    SSO_SEGURIDAD: 'Discrepancia en claims OIDC/SAML (custom:tenant_id / grupos Entra ID) o restricción InfoSec activa en /report.',
    COPILOTO_IA: 'Brecha de SOP N1 indexado, endpoint BYOM bloqueado por anti-SSRF o cuota de tokens alcanzada.',
    CONFIGURACION: 'Parámetro pendiente en Jerarquía 5 Niveles, secuencias de folio por sede o turnos con zona horaria IANA.',
    FACTURACION: 'Estado de suscripción (TRIAL / PAST_DUE) o límites del plan comercial.',
    INCIDENTE_TECNICO: 'Bloqueo operativo en piso (Gatekeeper CAPA, interlock de calibración o sincronización).'
  };
  const needsL2 =
    ticket.severidad === 'CRITICA' ||
    ticket.categoria === 'RTLS_HARDWARE' ||
    ticket.categoria === 'SSO_SEGURIDAD' ||
    ticket.sla_status === 'AT_RISK' ||
    ticket.sla_status === 'BREACHED';

  const liveTenant = db.tenants?.[ticket.tenant_id] || null;
  const liveSnap = liveTenant ? buildSanitizedTenantJitSnapshot(db, liveTenant) : null;
  const liveSignals = [];
  if (liveSnap) {
    if (liveSnap.rtls_health.gateways_offline > 0) {
      liveSignals.push(`${liveSnap.rtls_health.gateways_offline} gateway(s) RTLS fuera de línea`);
    }
    if (liveSnap.webhooks_health.recent_failures > 0) {
      liveSignals.push(`${liveSnap.webhooks_health.recent_failures} fallo(s) recientes en webhooks`);
    }
    if (liveSnap.operations_health.expired_instruments > 0) {
      liveSignals.push(`${liveSnap.operations_health.expired_instruments} instrumento(s) NIST vencido(s)`);
    }
    if (liveSnap.operations_health.open_capas > 0) {
      liveSignals.push(`${liveSnap.operations_health.open_capas} ticket(s) CAPA abierto(s)`);
    }
    if (liveSnap.read_only_mode) {
      liveSignals.push(`tenant en read_only_mode (${liveSnap.estado_suscripcion})`);
    }
  }

  const baseDiagnosis = diagMap[ticket.categoria] || diagMap.INCIDENTE_TECNICO;
  const enrichedDiagnosis =
    liveSignals.length > 0
      ? `${baseDiagnosis} Telemetría viva detectada: ${liveSignals.join('; ')}.`
      : baseDiagnosis;

  const steps = docs.length > 0
    ? [
        ...docs[0].pasos,
        `Validar respuestas dinámicas capturadas: ${answersSummary || 'sin campos extra'}.`,
        ...(liveSignals.length > 0 ? [`Revisar señales vivas en Consola JIT: ${liveSignals.join(', ')}.`] : [])
      ]
    : [
        'Revisar contexto técnico de sesión adjunto y validar si existe un Token JIT 24h vigente.',
        'Ejecutar diagnóstico en modo READ_ONLY_DIAG y documentar evidencia en Nota Interna.'
      ];

  const confidencePct = Math.min(98, (docs.length > 0 ? 88 : 74) + (liveSignals.length > 0 ? 6 : 0));

  const draft = [
    `Hola, hemos revisado tu ticket ${ticket.id_ticket_soporte} ("${ticket.asunto}") en el Pod ${ticket.pod_code}.`,
    `Diagnóstico probable: ${enrichedDiagnosis}`,
    `Pasos recomendados: 1) ${steps[0]} 2) ${steps[1] || 'Confirmar resultado en consola.'}`,
    needsL2
      ? 'Si deseas que nuestro equipo L2 realice una verificación asistida, puedes emitir un Token JIT temporal (máx. 24h) desde tu módulo de Soporte.'
      : 'Quedamos atentos a tu confirmación para cerrar el caso.'
  ].join('\n');

  return {
    success: true,
    id_ticket_soporte: ticket.id_ticket_soporte,
    probable_diagnosis: enrichedDiagnosis,
    confidence_pct: confidencePct,
    recommended_escalation: needsL2 ? 'ESCALATE_L2' : 'KEEP_L1',
    escalation_reason: needsL2
      ? `Sugerido escalar a L2 (severidad ${ticket.severidad} · SLA ${ticket.sla_status} · categoría ${ticket.categoria}).`
      : 'Atendible directamente por Soporte L1 con la guía oficial PRODUCT_DOCS.',
    guided_steps: steps,
    product_docs_citations: docs.map((d) => ({
      doc_id: d.doc_id,
      titulo: d.titulo,
      modulo: d.modulo,
      resumen: d.resumen
    })),
    draft_client_reply: draft
  };
}

export function saveSupportSlaPolicyRecord(db, payload) {
  ensureOla5Sprint3State(db);
  const plan = String(payload?.plan_codigo || 'ENTERPRISE_AI').trim().toUpperCase();
  const sev = String(payload?.severidad || 'ALTA').trim().toUpperCase();
  const frMin = Math.max(5, Number(payload?.first_response_minutes || 30));
  const resMin = Math.max(frMin, Number(payload?.resolution_minutes || 240));
  const escPct = Math.max(50, Math.min(99, Number(payload?.auto_escalate_l2_pct || 75)));
  const policyId = String(payload?.policy_id || '').trim() || `SLA-${plan.slice(0, 3)}-${sev.slice(0, 4)}`;

  const record = {
    policy_id: policyId,
    plan_codigo: plan,
    severidad: sev,
    first_response_minutes: frMin,
    resolution_minutes: resMin,
    auto_escalate_l2_pct: escPct,
    activo: payload?.activo !== false,
    updated_at: new Date().toISOString()
  };

  const idx = db.controlPlane.supportSlaPolicies.findIndex(
    (p) => p.policy_id === policyId || (p.plan_codigo === plan && p.severidad === sev)
  );
  if (idx >= 0) db.controlPlane.supportSlaPolicies[idx] = record;
  else db.controlPlane.supportSlaPolicies.push(record);
  return { success: true, policy: record };
}

export function saveSupportFormSchemaRecord(db, session, payload) {
  ensureOla5Sprint3State(db);
  const cat = String(payload?.categoria || '').trim().toUpperCase();
  if (!cat) return { success: false, error: 'Categoría de ticket obligatoria.' };
  const fields = (Array.isArray(payload?.fields) ? payload.fields : [])
    .filter((f) => f && String(f.field_key || '').trim() && String(f.label || '').trim())
    .map((f) => ({
      field_key: String(f.field_key).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
      label: String(f.label).trim(),
      field_type: ['TEXT', 'TEXTAREA', 'SELECT', 'NUMBER', 'BOOLEAN'].includes(String(f.field_type).toUpperCase())
        ? String(f.field_type).toUpperCase()
        : 'TEXT',
      required: Boolean(f.required),
      placeholder: f.placeholder ? String(f.placeholder).trim() : undefined,
      options: Array.isArray(f.options) ? f.options.map((o) => String(o).trim()).filter(Boolean) : undefined
    }));

  const record = {
    categoria: cat,
    titulo: String(payload?.titulo || `Formulario ${cat}`).trim(),
    descripcion: String(payload?.descripcion || '').trim(),
    fields,
    updated_by: session?.email || 'saas-owner@esdcloud.io',
    updated_at: new Date().toISOString()
  };
  const idx = db.controlPlane.supportFormSchemas.findIndex((s) => s.categoria === cat);
  if (idx >= 0) db.controlPlane.supportFormSchemas[idx] = record;
  else db.controlPlane.supportFormSchemas.push(record);
  return { success: true, schema: record };
}

export function recordAnonymizedUxFrictionSignal(db, { modulo, componente, event_type, tenant_id, detail }) {
  ensureOla5Sprint3State(db);
  const cleanModulo = String(modulo || 'general').trim().toLowerCase();
  const cleanEvent = String(event_type || 'COPILOT_PRODUCT_QUESTION').trim().toUpperCase();
  const blindHash = computeBlindTenantHash(tenant_id || 'anonymous');
  const existing = (db.controlPlane.uxFrictionClusters || []).find(
    (c) => String(c.modulo || '').toLowerCase() === cleanModulo && String(c.event_type || '').toUpperCase() === cleanEvent
  );
  if (existing) {
    existing.total_eventos = Number(existing.total_eventos || 0) + 1;
    if (!Array.isArray(existing.tenant_blind_hashes)) {
      const seedCount = Math.max(0, Number(existing.distinct_tenants || 0));
      existing.tenant_blind_hashes = Array.from({ length: seedCount }, (_, idx) => `seed_${existing.cluster_id}_${idx}`);
    }
    if (!existing.tenant_blind_hashes.includes(blindHash)) {
      existing.tenant_blind_hashes.push(blindHash);
    }
    existing.distinct_tenants = existing.tenant_blind_hashes.length;
    existing.last_seen_at = new Date().toISOString();
    existing.live_signal = true;
  } else {
    db.controlPlane.uxFrictionClusters.push({
      cluster_id: `UXC-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      modulo: cleanModulo,
      componente: componente || 'Operación Planta',
      event_type: cleanEvent,
      etiqueta_anonimizada:
        detail || `Señal operativa recurrente en módulo ${cleanModulo} (${componente || cleanEvent})`,
      total_eventos: 1,
      distinct_tenants: 1,
      tenant_blind_hashes: [blindHash],
      avg_resolution_min: 4.0,
      roadmap_recommendation: `Reforzar guía operativa y validaciones preventivas en módulo ${cleanModulo}.`,
      b2b_training_opportunity:
        cleanEvent.includes('GATEKEEPER') || cleanEvent.includes('CALIBRATION')
          ? `Taller práctico de cumplimiento ANSI/ESD S20.20 enfocado en ${componente || cleanModulo}.`
          : null,
      live_signal: true,
      last_seen_at: new Date().toISOString()
    });
  }
}

export function buildUxFrictionDashboardRecord(db, kMin = 3) {
  ensureOla5Sprint3State(db);
  const k = Math.max(3, Number(kMin || 3));
  const raw = (db.controlPlane.uxFrictionClusters || []).map((c) => {
    const distinctCount = Array.isArray(c.tenant_blind_hashes)
      ? c.tenant_blind_hashes.length
      : Number(c.distinct_tenants || 0);
    return {
      ...c,
      distinct_tenants: distinctCount
    };
  });
  const passed = [];
  let suppressed = 0;

  for (const c of raw) {
    if (Number(c.distinct_tenants || 0) >= k) {
      const { tenant_blind_hashes: _omit, ...publicCluster } = c;
      passed.push({ ...publicCluster, k_anonymity_passed: true });
    } else {
      suppressed += 1;
    }
  }
  passed.sort((a, b) => b.total_eventos - a.total_eventos);

  return {
    success: true,
    k_anonymity_min: k,
    total_raw_clusters: raw.length,
    suppressed_below_k: suppressed,
    clusters: passed,
    roadmap_priorities: passed.map((c) => ({
      modulo: c.modulo,
      prioridad: c.total_eventos >= 25 || c.avg_resolution_min >= 5 ? 'ALTA' : c.total_eventos >= 12 ? 'MEDIA' : 'BAJA',
      accion_producto: c.roadmap_recommendation,
      impacto_tenants: c.distinct_tenants
    })),
    b2b_training_opportunities: passed
      .filter((c) => Boolean(c.b2b_training_opportunity))
      .map((c) => ({
        titulo: `Capacitación B2B: ${c.componente} (${String(c.modulo).toUpperCase()})`,
        modulo: c.modulo,
        tenants_impactados: c.distinct_tenants,
        propuesta_servicio: c.b2b_training_opportunity
      }))
  };
}
