import type {
  CmsBlockDto,
  CmsBlockType,
  CmsLandingVersionDto,
  CmsThemeTokensDto,
  CorporateRole,
  SaasPricingAddonDto,
  SaasPricingPlanRecordDto,
} from '../contracts/sharedDomain';
import { canSaasRolePerform } from './SaasOrchestrationService';

/**
 * ============================================================================
 * 🎨 CMS & PRICING ORCHESTRATION SERVICE — OLA 5 SPRINT 4
 * ============================================================================
 * Servicio isomórfico puro (cero `any`, cero dependencias Node):
 * 1. RBAC de acceso al CMS Visual Studio (SAAS_OWNER + SAAS_MARKETING_GROWTH editan;
 *    SAAS_SALES_B2B solo vista previa; roles de cliente bloqueados).
 * 2. Operaciones sobre árbol de bloques (agregar, duplicar, reordenar, ocultar).
 * 3. Transiciones atómicas Draft -> Published y Rollback en 1 clic.
 * 4. Catálogo dinámico de precios USD/MXN, cuotas técnicas y Add-ons + snapshot
 *    resiliente compartido con `landing-site/` y `/pricing`.
 */

export const CMS_BLOCK_CATALOG: ReadonlyArray<{
  type: CmsBlockType;
  label: string;
  description: string;
}> = [
  { type: 'HERO', label: 'Hero Principal', description: 'Encabezado principal, propuesta de valor y CTAs de conversión' },
  { type: 'VALUE_PROPS', label: 'Propuesta de Valor', description: 'Tarjetas de capacidades clave de la plataforma' },
  { type: 'PRICING_TABLE', label: 'Tabla de Precios Viva', description: 'Renderiza en vivo planes USD/MXN, cuotas y Add-ons' },
  { type: 'ROI_CALCULATOR', label: 'Calculadora ROI EPA', description: 'Estimación interactiva de ahorro en rechazos y auditorías' },
  { type: 'CASE_STUDIES', label: 'Casos de Éxito', description: 'Resultados medibles en plantas EMS y manufactura' },
  { type: 'SECURITY_COMPLIANCE', label: 'Seguridad & Compliance', description: 'FORCE RLS, SSO Entra ID, BYOS WORM y Zero-PII' },
  { type: 'TESTIMONIALS', label: 'Testimonios', description: 'Citas de líderes de Calidad e Ingeniería ESD' },
  { type: 'FAQ', label: 'Preguntas Frecuentes', description: 'Respuestas rápidas sobre despliegue, RTLS y cumplimiento' },
  { type: 'FINAL_CTA', label: 'CTA Final de Conversión', description: 'Banda final para iniciar Trial de 14 días o agendar demo' },
];

export function canEditCmsStudio(role: CorporateRole | string | null | undefined): boolean {
  return canSaasRolePerform(role, 'CMS_STUDIO');
}

export function canPreviewCmsStudio(role: CorporateRole | string | null | undefined): boolean {
  return canSaasRolePerform(role, 'CMS_STUDIO') || canSaasRolePerform(role, 'RADAR_B2B');
}

export function createDefaultCmsThemeTokens(): CmsThemeTokensDto {
  return {
    primary_color: '#0F4C81',
    accent_color: '#059669',
    surface_bg: '#f8fafc',
    text_color: '#0f172a',
    font_family: 'Manrope, IBM Plex Sans, Inter, system-ui, sans-serif',
    border_radius: '14px',
  };
}

export function createDefaultBlockByType(type: CmsBlockType, seq = 1): CmsBlockDto {
  const id = `blk_${type.toLowerCase()}_${seq}`;
  switch (type) {
    case 'HERO':
      return {
        block_id: id,
        block_type: 'HERO',
        visible: true,
        badge: 'ANSI/ESD S20.20 · RTLS IoT · IA Industrial Multi-Modelo',
        title: 'Gobernanza ESD de Clase Mundial sin Hojas de Cálculo ni Puntos Ciegos',
        subtitle: 'Centraliza auditorías 10^n, cierres CAPA con AI Gatekeeper, SOPs N1 aislados por FORCE RLS y rastreo RTLS RFID/BLE/UWB en vivo.',
        primary_cta_label: 'Iniciar Prueba Gratis 14 Días',
        primary_cta_href: '/signup',
        secondary_cta_label: 'Ver Planes y Precios',
        secondary_cta_href: '#pricing',
        image_url: '',
      };
    case 'VALUE_PROPS':
      return {
        block_id: id,
        block_type: 'VALUE_PROPS',
        visible: true,
        badge: 'Arquitectura Industrial',
        title: 'Diseñado para Directores de Calidad, Ingeniería ESD y Operaciones Multi-Planta',
        subtitle: 'Cuatro pilares integrados en un solo plano operativo trazable.',
        items: [
          { id: 'vp1', title: 'Kiosco Científico 10^n', subtitle: 'Validación ANSI/ESD S20.20 e interlock de calibración en tiempo real.', metric: '99.4% precisión' },
          { id: 'vp2', title: 'Copiloto IA + SOPs N1', subtitle: 'RAG de 4 niveles (SOP cliente > Norma > OEM > Telemetría) con BYOM.', metric: '4 niveles RAG' },
          { id: 'vp3', title: 'Motor RTLS Plug & Play', subtitle: 'Adaptadores nativos para Zebra FX9600, Impinj R700, Meraki y Minew.', metric: 'BLE / RFID / UWB' },
          { id: 'vp4', title: 'Self-Service BI 360°', subtitle: 'Mapas de calor por nodo/turno y BI Read-Only Token para Power BI.', metric: 'Power BI Ready' },
        ],
      };
    case 'PRICING_TABLE':
      return {
        block_id: id,
        block_type: 'PRICING_TABLE',
        visible: true,
        badge: 'Planes Escalables USD / MXN',
        title: 'Precios Transparentes que Crecen con tus Plantas',
        subtitle: 'Todos los planes incluyen 14 días de prueba sin fricción, aislamiento FORCE RLS y soporte regional.',
        primary_cta_label: 'Comenzar Prueba de 14 Días',
        primary_cta_href: '/signup',
      };
    case 'ROI_CALCULATOR':
      return {
        block_id: id,
        block_type: 'ROI_CALCULATOR',
        visible: true,
        badge: 'Impacto Financiero',
        title: 'Retorno de Inversión Comprobado en Menos de 60 Días',
        subtitle: 'Reduce hasta 68% el tiempo de preparación de auditorías y elimina rechazos silenciosos por deriva log10.',
        items: [
          { id: 'roi1', title: 'Ahorro en Horas de Auditoría', metric: '-68%', subtitle: 'Expedientes PDF/Excel WORM listos en 1 clic' },
          { id: 'roi2', title: 'Reducción de Reincidencia CAPA', metric: '-54%', subtitle: 'AI Quality Gatekeeper + RUL/MTBF predictivo' },
          { id: 'roi3', title: 'Tiempo de Localización Activos', metric: '< 15 seg', subtitle: 'Triaje QR /report + Geocercas RTLS en vivo' },
        ],
      };
    case 'CASE_STUDIES':
      return {
        block_id: id,
        block_type: 'CASE_STUDIES',
        visible: true,
        badge: 'Casos de Éxito EMS',
        title: 'Resultados Reales en Manufactura Electrónica y Automotriz',
        subtitle: 'Operaciones multi-sitio certificadas sin hallazgos mayores.',
        items: [
          { id: 'cs1', badge: 'EMS Automotriz · 4 Plantas', title: 'De 18% de hallazgos repetitivos a 98.6% cumplimiento S20.20', metric: '98.6% KPI' },
          { id: 'cs2', badge: 'Dispositivos Médicos', title: 'Auditoría FDA / ISO-13485 aprobada con 0 observaciones documentales', metric: '0 Hallazgos' },
        ],
      };
    case 'SECURITY_COMPLIANCE':
      return {
        block_id: id,
        block_type: 'SECURITY_COMPLIANCE',
        visible: true,
        badge: 'Zero-Trust & Multi-Tenant',
        title: 'Blindaje Enterprise Aprobado por Equipos de InfoSec',
        subtitle: 'Aislamiento real a nivel de base de datos, custodia de evidencia y control total de acceso.',
        items: [
          { id: 'sec1', title: 'PostgreSQL FORCE RLS', subtitle: 'Aislamiento hermético por tenant_id en datos, SOPs y vectores pgvector.' },
          { id: 'sec2', title: 'SSO Entra ID / OIDC + BYOS WORM', subtitle: 'Federación corporativa, custodia S3 Object Lock y BYOM HTTPS anti-SSRF.' },
          { id: 'sec3', title: 'Soporte JIT 24h Auditado', subtitle: 'Cero acceso permanente: solo CLIENT_ADMIN otorga y revoca tokens temporales.' },
        ],
      };
    case 'TESTIMONIALS':
      return {
        block_id: id,
        block_type: 'TESTIMONIALS',
        visible: true,
        badge: 'Voz del Cliente',
        title: 'Lo que Dicen los Líderes de Ingeniería ESD',
        subtitle: 'Equipos que sustituyeron hojas manuales por trazabilidad en vivo.',
        items: [
          { id: 't1', title: '"Pasamos de 3 días preparando carpetas S20.20 a generar el expediente firmado en 10 segundos."', subtitle: 'Gerente de Calidad · Planta SMT Guadalajara' },
          { id: 't2', title: '"El Copiloto cita nuestros propios SOPs internos y bloquea cierres CAPA incompletos."', subtitle: 'Coordinador ESD · Manufactura Automotriz Bajío' },
        ],
      };
    case 'FAQ':
      return {
        block_id: id,
        block_type: 'FAQ',
        visible: true,
        badge: 'Preguntas Frecuentes',
        title: 'Dudas Comunes sobre Implementación y Seguridad',
        subtitle: 'Todo lo que necesitas saber antes de activar tu prueba gratuita.',
        items: [
          { id: 'faq1', title: '¿Necesito comprar antenas RFID nuevas para empezar?', subtitle: 'No. Puedes operar 100% con códigos QR/Code128 y sumar antenas Zebra, Impinj, Meraki o Minew cuando lo decidas.' },
          { id: 'faq2', title: '¿Nuestros SOPs internos se comparten con otros clientes?', subtitle: 'Jamás. Cada documento se indexa bajo FORCE RLS estricto por tenant_id y nunca entrena modelos externos.' },
        ],
      };
    case 'FINAL_CTA':
      return {
        block_id: id,
        block_type: 'FINAL_CTA',
        visible: true,
        badge: 'Despliegue en Minutos',
        title: 'Lleva tu Programa ANSI/ESD S20.20 al Siguiente Nivel Hoy',
        subtitle: 'Activa tu espacio aislado en la nube con 14 días gratis y acompañamiento de nuestro Pod Regional.',
        primary_cta_label: 'Crear Cuenta Trial Gratis',
        primary_cta_href: '/signup',
        secondary_cta_label: 'Ir a /pricing',
        secondary_cta_href: '/pricing',
      };
  }
}

export function createDefaultCmsBlocks(): CmsBlockDto[] {
  return [
    createDefaultBlockByType('HERO', 1),
    createDefaultBlockByType('VALUE_PROPS', 2),
    createDefaultBlockByType('PRICING_TABLE', 3),
    createDefaultBlockByType('ROI_CALCULATOR', 4),
    createDefaultBlockByType('SECURITY_COMPLIANCE', 5),
    createDefaultBlockByType('FAQ', 6),
    createDefaultBlockByType('FINAL_CTA', 7),
  ];
}

export function createDefaultPricingAddons(): SaasPricingAddonDto[] {
  return [
    {
      addon_code: 'ADDON_RTLS_IOT',
      nombre: 'Módulo RTLS IoT en Vivo (BLE / RFID UHF / UWB)',
      descripcion: 'Adaptadores nativos Zebra, Impinj, Cisco Meraki y Minew + geocercas EPA.',
      price_usd_monthly: 149,
      price_mxn_monthly: 2950,
      activo: true,
    },
    {
      addon_code: 'ADDON_BYOS_WORM',
      nombre: 'Custodia BYOS S3/Azure + WORM Object Lock',
      descripcion: 'Almacenamiento en tu propio bucket corporativo con integridad SHA-256.',
      price_usd_monthly: 199,
      price_mxn_monthly: 3890,
      activo: true,
    },
    {
      addon_code: 'ADDON_CONSULTING_S2020',
      nombre: 'Acompañamiento Consultivo Pre-Auditoría S20.20',
      descripcion: 'Revisión trimestral de SOPs N1, calibraciones y cierre de brechas EPA.',
      price_usd_monthly: 290,
      price_mxn_monthly: 5690,
      activo: true,
    },
  ];
}

export function createDefaultPricingPlansCatalog(): SaasPricingPlanRecordDto[] {
  return [
    {
      plan_codigo: 'STARTER_EPA',
      nombre_comercial: 'Starter EPA',
      descripcion: 'Control operativo ANSI/ESD S20.20 para 1 planta con Kiosco, CAPA e Inventario.',
      badge: '1 Planta',
      recommended: false,
      price_usd_monthly: 149,
      price_mxn_monthly: 2950,
      price_eur_monthly: 139,
      annual_discount_pct: 20,
      trial_days: 14,
      max_sites: 1,
      max_assets: 150,
      max_users: 25,
      max_rtls_gateways: 2,
      ai_monthly_quota: 500000,
      highlights: ['1 planta / 150 activos', 'Kiosco 10^n + CAPA Gatekeeper', 'Triaje QR /report', '500K tokens IA/mes'],
      addons_included: [],
      modules_entitled: {
        dashboard: true, kiosco: true, estructura: true, calidad: true,
        capa: true, datahub: false, copiloto_ia: true, predictive_log10: false, cad_2d: false,
      },
      activo: true,
    },
    {
      plan_codigo: 'PRO_MULTI_SITE',
      nombre_comercial: 'Pro Multi-Site',
      descripcion: 'Gobernanza multi-planta, DataHub BI 360°, Mapa CAD 2D y alertas predictivas RUL/MTBF.',
      badge: 'Más Popular',
      recommended: true,
      price_usd_monthly: 399,
      price_mxn_monthly: 7890,
      price_eur_monthly: 369,
      annual_discount_pct: 20,
      trial_days: 14,
      max_sites: 5,
      max_assets: 1500,
      max_users: 150,
      max_rtls_gateways: 15,
      ai_monthly_quota: 2500000,
      highlights: ['Hasta 5 plantas / 1,500 activos', 'Self-Service BI Canvas 360° + Webhooks', 'Biblioteca SOP N1 (pgvector RLS)', '2.5M tokens IA/mes'],
      addons_included: ['ADDON_RTLS_IOT'],
      modules_entitled: {
        dashboard: true, kiosco: true, estructura: true, calidad: true,
        capa: true, datahub: true, copiloto_ia: true, predictive_log10: true, cad_2d: true,
      },
      activo: true,
    },
    {
      plan_codigo: 'ENTERPRISE_AI',
      nombre_comercial: 'Enterprise AI',
      descripcion: 'SSO Entra ID, BYOS WORM, BYOM IA, BI Read-Only Token Power BI y SLA dedicado.',
      badge: 'Enterprise',
      recommended: false,
      price_usd_monthly: 899,
      price_mxn_monthly: 17750,
      price_eur_monthly: 829,
      annual_discount_pct: 20,
      trial_days: 14,
      max_sites: 50,
      max_assets: 25000,
      max_users: 1000,
      max_rtls_gateways: 200,
      ai_monthly_quota: 10000000,
      highlights: ['Hasta 50 plantas / 25,000 activos', 'SSO Entra ID + BYOS WORM + BYOM', 'BI Read-Only Token (Power BI / Looker)', '10M tokens IA/mes + SLA 15m'],
      addons_included: ['ADDON_RTLS_IOT', 'ADDON_BYOS_WORM'],
      modules_entitled: {
        dashboard: true, kiosco: true, estructura: true, calidad: true,
        capa: true, datahub: true, copiloto_ia: true, predictive_log10: true, cad_2d: true,
      },
      activo: true,
    },
  ];
}

export function createFallbackPublishedCmsSnapshot(): CmsLandingVersionDto {
  const nowIso = new Date().toISOString();
  return {
    version_id: 'CMS-V1-PUBLISHED',
    version_number: 1,
    status: 'PUBLISHED',
    title: 'Landing Comercial Oficial v1',
    seo_title: 'ESD Control SaaS · Plataforma Industrial ANSI/ESD S20.20, RTLS e IA',
    seo_description: 'Control electrostático multi-planta, CAPA inteligente, SOPs N1 con FORCE RLS y RTLS IoT en vivo.',
    theme_tokens: createDefaultCmsThemeTokens(),
    blocks: createDefaultCmsBlocks(),
    published_by: 'system@esdcloud.io',
    published_at: nowIso,
    updated_by: 'system@esdcloud.io',
    updated_at: nowIso,
  };
}

export function reorderCmsBlocks(
  blocks: readonly CmsBlockDto[],
  fromIndex: number,
  toIndex: number
): CmsBlockDto[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex >= blocks.length ||
    fromIndex === toIndex
  ) {
    return [...blocks];
  }
  const next = [...blocks];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function duplicateCmsBlock(blocks: readonly CmsBlockDto[], blockId: string): CmsBlockDto[] {
  const idx = blocks.findIndex((b) => b.block_id === blockId);
  if (idx < 0) return [...blocks];
  const src = blocks[idx];
  const copy: CmsBlockDto = {
    ...src,
    block_id: `${src.block_id}_copy_${Date.now().toString(36).slice(-4)}`,
    title: `${src.title} (Copia)`,
    items: src.items ? src.items.map((it) => ({ ...it })) : undefined,
  };
  const next = [...blocks];
  next.splice(idx + 1, 0, copy);
  return next;
}

/**
 * Transición atómica de publicación: archiva cualquier versión PUBLISHED anterior
 * y promueve `targetVersionId` a PUBLISHED.
 */
export function publishCmsVersionAtomic(
  versions: readonly CmsLandingVersionDto[],
  targetVersionId: string,
  actorEmail: string,
  nowIso: string = new Date().toISOString()
): { success: boolean; versions: CmsLandingVersionDto[]; published?: CmsLandingVersionDto; error?: string } {
  const exists = versions.some((v) => v.version_id === targetVersionId);
  if (!exists) {
    return { success: false, versions: [...versions], error: `Versión CMS '${targetVersionId}' no encontrada.` };
  }
  let published: CmsLandingVersionDto | undefined;
  const next = versions.map((v) => {
    if (v.version_id === targetVersionId) {
      published = {
        ...v,
        status: 'PUBLISHED',
        published_by: actorEmail,
        published_at: nowIso,
        updated_by: actorEmail,
        updated_at: nowIso,
      };
      return published;
    }
    if (v.status === 'PUBLISHED') {
      return { ...v, status: 'ARCHIVED' as const, updated_at: nowIso };
    }
    return v;
  });
  return { success: true, versions: next, published };
}

/**
 * Rollback en 1 clic: restaura atómicamente una versión previa (ARCHIVED) como PUBLISHED.
 */
export function rollbackCmsVersionAtomic(
  versions: readonly CmsLandingVersionDto[],
  targetVersionId: string,
  actorEmail: string,
  nowIso: string = new Date().toISOString()
): { success: boolean; versions: CmsLandingVersionDto[]; restored?: CmsLandingVersionDto; error?: string } {
  const res = publishCmsVersionAtomic(versions, targetVersionId, actorEmail, nowIso);
  return {
    success: res.success,
    versions: res.versions,
    restored: res.published,
    error: res.error,
  };
}

export function validatePricingPlanRecord(
  plan: Partial<SaasPricingPlanRecordDto>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!String(plan.plan_codigo || '').trim()) errors.push('plan_codigo es obligatorio.');
  if (!String(plan.nombre_comercial || '').trim()) errors.push('nombre_comercial es obligatorio.');
  if (Number(plan.price_usd_monthly ?? -1) < 0) errors.push('El precio USD debe ser >= 0.');
  if (Number(plan.price_mxn_monthly ?? -1) < 0) errors.push('El precio MXN debe ser >= 0.');
  const disc = Number(plan.annual_discount_pct ?? 0);
  if (disc < 0 || disc > 60) errors.push('El descuento anual debe estar entre 0% y 60%.');
  const trial = Number(plan.trial_days ?? 14);
  if (trial < 0 || trial > 90) errors.push('trial_days debe estar entre 0 y 90 días.');
  if (Number(plan.max_sites ?? 0) < 1) errors.push('max_sites debe ser >= 1.');
  if (Number(plan.max_users ?? 0) < 1) errors.push('max_users debe ser >= 1.');
  if (Number(plan.max_assets ?? 0) < 10) errors.push('max_assets debe ser >= 10.');
  return { valid: errors.length === 0, errors };
}

export function computeAnnualEffectiveMonthlyPrice(monthlyPrice: number, annualDiscountPct: number): number {
  const clamped = Math.max(0, Math.min(60, Number(annualDiscountPct || 0)));
  return Math.round(Number(monthlyPrice || 0) * (1 - clamped / 100));
}
