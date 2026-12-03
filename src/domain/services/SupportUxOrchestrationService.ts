import type {
  CorporateRole,
  ProductDocsKnowledgeEntry,
  SupportAgentAssistResponse,
  SupportFormSchemaDto,
  SupportSlaPolicyDto,
  SupportSlaStatus,
  SupportTicketCategory,
  SupportTicketDto,
  SupportTicketSeverity,
  TenantSupportJitGrantDto,
  UxFrictionClusterDto,
  UxFrictionDashboardResponse,
} from '../contracts/sharedDomain';
import { canSaasRolePerform, normalizeControlPlaneRole } from './SaasOrchestrationService';

/**
 * ============================================================================
 * 🎧 SUPPORT & UX ORCHESTRATION SERVICE — OLA 5 SPRINT 3
 * ============================================================================
 * Isomórfico (cero `any`, cero dependencias Node):
 * 1. Base oficial `PRODUCT_DOCS` (Copiloto Dual + Support Agent Assist).
 * 2. Motor de cálculo SLA en vivo + auto-escalamiento L1 -> L2.
 * 3. Validación de formularios dinámicos de ticket (`support_form_schemas`).
 * 4. Guardia JIT 24h (duración máxima 24h, Pod regional y alcance L1 vs L2).
 * 5. Consolidador Zero-PII de Fricción UX con candado k-anonymity (k >= 3).
 */

export const SUPPORT_TICKET_CATEGORIES: ReadonlyArray<{
  code: SupportTicketCategory;
  label: string;
}> = [
  { code: 'CONFIGURACION', label: 'Configuración de Planta / Plataforma' },
  { code: 'SSO_SEGURIDAD', label: 'SSO Entra ID, RBAC y Seguridad' },
  { code: 'RTLS_HARDWARE', label: 'Antenas RTLS (RFID UHF / BLE / UWB)' },
  { code: 'COPILOTO_IA', label: 'Copiloto IA, SOPs y BYOM' },
  { code: 'FACTURACION', label: 'Suscripción, Plan y Facturación' },
  { code: 'INCIDENTE_TECNICO', label: 'Incidente Técnico / Error en Piso' },
];

export const SUPPORT_TICKET_SEVERITIES: ReadonlyArray<{
  code: SupportTicketSeverity;
  label: string;
}> = [
  { code: 'BAJA', label: 'Baja (Consulta / Mejora)' },
  { code: 'MEDIA', label: 'Media (Operación con alternativa)' },
  { code: 'ALTA', label: 'Alta (Flujo degradado en planta)' },
  { code: 'CRITICA', label: 'Crítica (Paro / Auditoría bloqueada)' },
];

export const OFFICIAL_PRODUCT_DOCS_CATALOG: ReadonlyArray<ProductDocsKnowledgeEntry> = [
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
      'Ejecuta el botón "Probar Conexión con Payload Real" para verificar la traducción automática de lecturas y el movimiento en el Plano 2D.',
    ],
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
      'Verifica que el Copiloto IA cite tu procedimiento con el badge de autoridad [N1 · SOP Interno].',
    ],
  },
  {
    doc_id: 'PDOC-JIT-03',
    modulo: 'soporte',
    titulo: 'Guía Oficial: Autorizar o Revocar Acceso Temporal de Soporte (Token JIT 24h)',
    keywords: ['soporte', 'jit', 'token', 'autorizar', 'revocar', 'ayuda', 'ticket', 'permiso', 'temporal', '24h'],
    resumen: 'Solo CLIENT_ADMIN puede emitir un pase temporal JIT (máximo 24 horas) para que un ingeniero del Pod Regional diagnostique o asista una configuración bajo bitácora inmutable.',
    pasos: [
      'Abre "Soporte Técnico y Solicitudes" desde el menú lateral o Configuración y SSO.',
      'En la tarjeta "Acceso Temporal de Soporte (Token JIT)", selecciona el alcance (Solo Diagnóstico o Asistencia Config) y vigencia (1 a 24 horas).',
      'Haz clic en "Otorgar Token JIT 24h". Todas las acciones del ingeniero quedan registradas en la bitácora inmutable JIT.',
      'Puedes revocar el pase en 1 clic en cualquier momento desde la misma pantalla.',
    ],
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
      'Para responsables de turno y alertas dirigidas, abre "Turnos por Planta" y captura correo, celular/WhatsApp y extensión.',
    ],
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
      'Para Power BI / Looker Studio externo, genera un BI Read-Only Token (CLIENT_ADMIN) y consume GET /v1/bi/export con el header Authorization: Bearer.',
    ],
  },
  {
    doc_id: 'PDOC-CAPA-06',
    modulo: 'capa',
    titulo: 'Guía Oficial: Cierre Estructurado CAPA y AI Quality Gatekeeper',
    keywords: ['capa', 'ticket', 'cerrar', 'gatekeeper', 'calidad', 'causa raiz', 'rca', 'rechaza', 'bloquea', 'calibracion'],
    resumen: 'Para cerrar un ticket CAPA debes seleccionar categoría de causa raíz, componente afectado, acción correctiva y redactar una evidencia técnica clara (el Gatekeeper bloquea textos vagos como "ya quedó").',
    pasos: [
      'Abre el ticket en Gestión CAPA y pulsa "Certificar y Cerrar".',
      'Selecciona Causa Raíz, Componente Afectado y Tipo de Acción Correctiva en los selectores.',
      'Si necesitas ayuda redactando el cierre técnico normativo, presiona "Asistir redacción con IA".',
      'Adjunta la medición post-reparación en notación 10^n y evidencia fotográfica antes de liberar la estación.',
    ],
  },
  {
    doc_id: 'PDOC-SSO-07',
    modulo: 'admin',
    titulo: 'Guía Oficial: Configurar SSO Entra ID, Política QR /report y BYOM IA',
    keywords: ['sso', 'entra', 'oidc', 'saml', 'byos', 'byom', 'qr', 'report', 'triaje', 'hallazgo', 'seguridad', 'infosec'],
    resumen: 'Administra el mapeo de grupos SSO Entra ID, el interruptor InfoSec para /report y tu propio endpoint corporativo BYOM desde Configuración y SSO.',
    pasos: [
      'Abre Configuración y SSO -> "SSO Entra ID & BYOS" para mapear grupos de tu IdP a roles Tenant Plane.',
      'Activa o desactiva "Exigir SSO en /report" según la política InfoSec de tu planta (por defecto opera con QR firmado HMAC + rate-limiting).',
      'En "IA Corporativa & BYOM" puedes habilitar tu propio endpoint HTTPS (Azure OpenAI, Bedrock, vLLM, etc.) con protección anti-SSRF.',
    ],
  },
];

function tokenizeNormalized(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/_-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Busca artículos en la base oficial PRODUCT_DOCS cuando el usuario pregunta cómo usar/configurar el software.
 */
export function matchProductDocsKnowledge(
  query: string,
  catalog: readonly ProductDocsKnowledgeEntry[] = OFFICIAL_PRODUCT_DOCS_CATALOG
): Array<ProductDocsKnowledgeEntry & { score: number }> {
  const tokens = tokenizeNormalized(query);
  if (tokens.length === 0) return [];

  const isHowToIntent =
    /\b(como|configurar|conectar|subir|activar|crear|autorizar|revocar|donde|guia|tutorial|usar|error|bloquea|power\s?bi|looker|zebra|impinj|meraki|minew|jit|sop|byom|sso)\b/i.test(
      query.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    );

  const scored: Array<ProductDocsKnowledgeEntry & { score: number }> = [];
  for (const doc of catalog) {
    let hits = 0;
    const kwSet = new Set(doc.keywords.map((k) => k.toLowerCase()));
    const titleTokens = new Set(tokenizeNormalized(`${doc.titulo} ${doc.resumen}`));
    for (const t of tokens) {
      if (kwSet.has(t)) hits += 2;
      else if (titleTokens.has(t)) hits += 0.75;
    }
    if (hits > 0) {
      const normalized = Math.min(1, Number(((hits / Math.max(3, tokens.length * 1.4)) + (isHowToIntent ? 0.2 : 0)).toFixed(2)));
      if (normalized >= 0.35) {
        scored.push({ ...doc, score: normalized });
      }
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 3);
}

/**
 * Evalúa el estado SLA en vivo de un ticket de soporte y decide auto-escalamiento L1 -> L2.
 */
export function evaluateSupportSlaState(
  ticket: Pick<
    SupportTicketDto,
    'created_at' | 'first_response_due_at' | 'resolution_due_at' | 'first_responded_at' | 'resolved_at' | 'estado' | 'assigned_tier'
  >,
  policy: Pick<SupportSlaPolicyDto, 'auto_escalate_l2_pct'>,
  nowIso?: string
): { sla_status: SupportSlaStatus; sla_elapsed_pct: number; should_auto_escalate_l2: boolean } {
  if (ticket.estado === 'RESUELTO' || ticket.estado === 'CERRADO' || ticket.resolved_at) {
    const resolvedMs = new Date(ticket.resolved_at || nowIso || Date.now()).getTime();
    const dueMs = new Date(ticket.resolution_due_at).getTime();
    return {
      sla_status: resolvedMs <= dueMs ? 'MET' : 'BREACHED',
      sla_elapsed_pct: 100,
      should_auto_escalate_l2: false,
    };
  }

  const nowMs = nowIso ? new Date(nowIso).getTime() : Date.now();
  const createdMs = new Date(ticket.created_at).getTime();
  const targetDueMs = !ticket.first_responded_at
    ? new Date(ticket.first_response_due_at).getTime()
    : new Date(ticket.resolution_due_at).getTime();

  const totalWindow = Math.max(60_000, targetDueMs - createdMs);
  const elapsed = Math.max(0, nowMs - createdMs);
  const elapsedPct = Math.round((elapsed / totalWindow) * 100);
  const threshold = Math.max(50, Math.min(99, Number(policy.auto_escalate_l2_pct || 75)));

  let slaStatus: SupportSlaStatus = 'ON_TRACK';
  if (nowMs > targetDueMs) slaStatus = 'BREACHED';
  else if (elapsedPct >= threshold) slaStatus = 'AT_RISK';

  const shouldEscalate =
    ticket.assigned_tier === 'L1' && (slaStatus === 'AT_RISK' || slaStatus === 'BREACHED');

  return {
    sla_status: slaStatus,
    sla_elapsed_pct: elapsedPct,
    should_auto_escalate_l2: shouldEscalate,
  };
}

/**
 * Valida respuestas dinámicas de formulario de ticket contra su `SupportFormSchemaDto`.
 */
export function validateDynamicTicketFormAnswers(
  schema: SupportFormSchemaDto | null | undefined,
  answers: Record<string, string | number | boolean> | null | undefined
): { valid: boolean; errors: string[] } {
  if (!schema || !Array.isArray(schema.fields) || schema.fields.length === 0) {
    return { valid: true, errors: [] };
  }
  const safeAnswers = answers || {};
  const errors: string[] = [];

  for (const field of schema.fields) {
    const val = safeAnswers[field.field_key];
    const isEmpty =
      val === undefined ||
      val === null ||
      (typeof val === 'string' && val.trim().length === 0);

    if (field.required && isEmpty) {
      errors.push(`El campo obligatorio "${field.label}" es requerido para la categoría ${schema.categoria}.`);
      continue;
    }
    if (!isEmpty && field.field_type === 'SELECT' && Array.isArray(field.options) && field.options.length > 0) {
      if (!field.options.includes(String(val))) {
        errors.push(`El valor seleccionado en "${field.label}" no pertenece a las opciones válidas.`);
      }
    }
    if (!isEmpty && field.field_type === 'NUMBER' && Number.isNaN(Number(val))) {
      errors.push(`El campo "${field.label}" debe ser numérico.`);
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Valida si un pase JIT de soporte es legítimo (<= 24h, activo, Pod coincidente, alcance L1 vs L2).
 */
export function validateJitGrantAccess(params: {
  grant: TenantSupportJitGrantDto | null | undefined;
  staffRole: CorporateRole | string;
  staffPods: readonly string[];
  requestedAction: 'READ_ONLY_DIAG' | 'CONFIG_ASSIST';
  nowIso?: string;
}): { allowed: boolean; code: string; reason: string } {
  const { grant, staffRole, staffPods, requestedAction, nowIso } = params;
  if (!grant) {
    return { allowed: false, code: 'JIT_GRANT_MISSING', reason: 'No existe un Token JIT activo para este tenant.' };
  }
  if (grant.revoked_at_utc) {
    return { allowed: false, code: 'JIT_GRANT_REVOKED', reason: 'El cliente revocó el Token JIT.' };
  }
  const nowMs = nowIso ? new Date(nowIso).getTime() : Date.now();
  const createdMs = new Date(grant.created_at).getTime();
  const expiresMs = new Date(grant.expires_at_utc).getTime();
  if (expiresMs - createdMs > 24 * 3600 * 1000 + 1000) {
    return { allowed: false, code: 'JIT_MAX_24H_EXCEEDED', reason: 'Un Token JIT jamás puede exceder 24 horas.' };
  }
  if (nowMs > expiresMs) {
    return { allowed: false, code: 'JIT_GRANT_EXPIRED', reason: 'El Token JIT de 24h ha expirado.' };
  }

  const canonical = normalizeControlPlaneRole(staffRole);
  if (!canonical) {
    return { allowed: false, code: 'NOT_SAAS_STAFF', reason: 'Solo personal autorizado de soporte SaaS puede usar un Token JIT.' };
  }
  if (requestedAction === 'CONFIG_ASSIST' && !canSaasRolePerform(canonical, 'JIT_CONFIG_ASSIST')) {
    return {
      allowed: false,
      code: 'JIT_L1_CONFIG_DENIED',
      reason: `El rol ${canonical} solo tiene permiso de diagnóstico de lectura (READ_ONLY_DIAG). Escala a SAAS_SUPPORT_L2.`,
    };
  }
  if (requestedAction === 'CONFIG_ASSIST' && grant.access_scope !== 'CONFIG_ASSIST') {
    return {
      allowed: false,
      code: 'JIT_SCOPE_READ_ONLY',
      reason: 'El cliente otorgó el pase JIT únicamente en modo READ_ONLY_DIAG.',
    };
  }
  if (canonical !== 'SAAS_OWNER') {
    const allowedPod = String(grant.allowed_pod_code || '').trim().toUpperCase();
    const hasPod = staffPods.some((p) => String(p).trim().toUpperCase() === allowedPod);
    if (!hasPod) {
      return {
        allowed: false,
        code: 'JIT_POD_MISMATCH',
        reason: `Acceso bloqueado por Pod Regional: el pase pertenece al Pod ${allowedPod}.`,
      };
    }
  }
  return { allowed: true, code: 'JIT_AUTHORIZED', reason: 'Acceso JIT temporal autorizado y auditado.' };
}

/**
 * Copiloto del Ingeniero de Soporte (Support Agent Assist).
 */
export function buildSupportAgentAssistPlan(
  ticket: SupportTicketDto,
  catalog: readonly ProductDocsKnowledgeEntry[] = OFFICIAL_PRODUCT_DOCS_CATALOG
): SupportAgentAssistResponse {
  const answersSummary = Object.entries(ticket.form_answers_json || {})
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(' · ');
  const combinedText = `${ticket.categoria} ${ticket.asunto} ${ticket.descripcion} ${answersSummary}`;
  const matchedDocs = matchProductDocsKnowledge(combinedText, catalog);

  const needsL2 =
    ticket.severidad === 'CRITICA' ||
    ticket.categoria === 'SSO_SEGURIDAD' ||
    ticket.categoria === 'RTLS_HARDWARE' ||
    ticket.sla_status === 'AT_RISK' ||
    ticket.sla_status === 'BREACHED';

  const diagnosisByCategory: Record<SupportTicketCategory, string> = {
    RTLS_HARDWARE:
      'Desalineación de payload de fabricante (Zebra/Impinj/Meraki/Minew), X-Gateway-Key inválida o mapeo de zona EPA en el gateway.',
    SSO_SEGURIDAD:
      'Discrepancia en claims OIDC/SAML (custom:tenant_id / grupos Entra ID) o restricción InfoSec activa en /report.',
    COPILOTO_IA:
      'Brecha de SOP N1 indexado, configuración de endpoint BYOM bloqueada por anti-SSRF o cuota mensual de tokens alcanzada.',
    CONFIGURACION:
      'Parámetro faltante en Jerarquía Organizacional, secuencia de folios por sede o turno operativo con zona horaria IANA.',
    FACTURACION:
      'Estado de suscripción (TRIAL / PAST_DUE) o límites de entitlement del plan comercial activo.',
    INCIDENTE_TECNICO:
      'Bloqueo operativo en flujo de piso (Gatekeeper CAPA, interlock de calibración vencida o sincronización de sesión).',
  };

  const guidedSteps =
    matchedDocs.length > 0
      ? [
          ...matchedDocs[0].pasos,
          `Verificar contexto capturado del ticket (${Object.keys(ticket.session_context_json || {}).length} campos de sesión) y respuestas dinámicas (${answersSummary || 'sin campos extra'}).`,
        ]
      : [
          'Revisar el contexto técnico de la sesión adjunto y validar si el cliente otorgó un Token JIT 24h activo.',
          'Reproducir el escenario en modo diagnóstico READ_ONLY_DIAG sin modificar datos de producción del cliente.',
          'Documentar los hallazgos en una Nota Interna y responder con pasos claros al usuario.',
        ];

  const draftClientReply = [
    `Hola, gracias por reportar "${ticket.asunto}" (${ticket.id_ticket_soporte}).`,
    `Hemos revisado tu caso en la categoría ${ticket.categoria} (Pod ${ticket.pod_code}).`,
    `Diagnóstico preliminar: ${diagnosisByCategory[ticket.categoria]}`,
    `Pasos recomendados: 1) ${guidedSteps[0]} 2) ${guidedSteps[1] || 'Confirmar resultado en pantalla.'}`,
    needsL2
      ? 'Si requieres asistencia directa de configuración, nuestro equipo L2 puede apoyarte en cuanto autorices un Token JIT temporal (24h) desde tu panel de Soporte.'
      : 'Quedamos atentos a tu confirmación para dar cierre al ticket.',
  ].join('\n');

  return {
    success: true,
    id_ticket_soporte: ticket.id_ticket_soporte,
    probable_diagnosis: diagnosisByCategory[ticket.categoria],
    confidence_pct: matchedDocs.length > 0 ? 89 : 76,
    recommended_escalation: needsL2 ? 'ESCALATE_L2' : 'KEEP_L1',
    escalation_reason: needsL2
      ? `Recomendado escalar a L2 por severidad ${ticket.severidad} / categoría ${ticket.categoria} / SLA ${ticket.sla_status}.`
      : 'Atendible en primer nivel (L1) siguiendo la guía oficial PRODUCT_DOCS.',
    guided_steps: guidedSteps,
    product_docs_citations: matchedDocs.map((d) => ({
      doc_id: d.doc_id,
      titulo: d.titulo,
      modulo: d.modulo,
      resumen: d.resumen,
    })),
    draft_client_reply: draftClientReply,
  };
}

/**
 * Aplica filtro estricto Zero-PII + k-anonymity (k >= 3 tenants distintos) sobre clústeres de Fricción UX.
 */
export function aggregateUxFrictionClustersWithKAnonymity(
  rawClusters: readonly Omit<UxFrictionClusterDto, 'k_anonymity_passed'>[],
  kAnonymityMin = 3
): UxFrictionDashboardResponse {
  const k = Math.max(3, Number(kAnonymityMin || 3));
  const passed: UxFrictionClusterDto[] = [];
  let suppressed = 0;

  for (const c of rawClusters) {
    if (Number(c.distinct_tenants || 0) >= k) {
      passed.push({ ...c, k_anonymity_passed: true });
    } else {
      suppressed += 1;
    }
  }

  passed.sort((a, b) => b.total_eventos - a.total_eventos);

  const roadmap_priorities = passed.map((c) => ({
    modulo: c.modulo,
    prioridad: (c.total_eventos >= 25 || c.avg_resolution_min >= 5 ? 'ALTA' : c.total_eventos >= 12 ? 'MEDIA' : 'BAJA') as
      | 'ALTA'
      | 'MEDIA'
      | 'BAJA',
    accion_producto: c.roadmap_recommendation,
    impacto_tenants: c.distinct_tenants,
  }));

  const b2b_training_opportunities = passed
    .filter((c) => Boolean(c.b2b_training_opportunity))
    .map((c) => ({
      titulo: `Capacitación B2B: ${c.componente} (${c.modulo.toUpperCase()})`,
      modulo: c.modulo,
      tenants_impactados: c.distinct_tenants,
      propuesta_servicio: c.b2b_training_opportunity!,
    }));

  return {
    success: true,
    k_anonymity_min: k,
    total_raw_clusters: rawClusters.length,
    suppressed_below_k: suppressed,
    clusters: passed,
    roadmap_priorities,
    b2b_training_opportunities,
  };
}
