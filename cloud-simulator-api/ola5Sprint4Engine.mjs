import crypto from 'node:crypto';
import { normalizeControlPlaneRole } from './ola5Sprint1Engine.mjs';

/**
 * ============================================================================
 * 🎨 OLA 5 SPRINT 4 ENGINE — ENTERPRISE CMS STUDIO & DYNAMIC PRICING CATALOG
 * ============================================================================
 */

function createSeedCmsThemeTokens() {
  return {
    primary_color: '#1e40af',
    accent_color: '#0f766e',
    surface_bg: '#f8fafc',
    text_color: '#0f172a',
    font_family: 'Inter, system-ui, sans-serif',
    border_radius: '12px'
  };
}

function createSeedCmsBlocks() {
  return [
    {
      block_id: 'blk_hero_1',
      block_type: 'HERO',
      visible: true,
      badge: 'ANSI/ESD S20.20 · RTLS IoT · IA Industrial Multi-Modelo',
      title: 'Gobernanza ESD de Clase Mundial sin Hojas de Cálculo ni Puntos Ciegos',
      subtitle: 'Centraliza auditorías 10^n, cierres CAPA con AI Gatekeeper, SOPs N1 aislados por FORCE RLS y rastreo RTLS RFID/BLE/UWB en vivo.',
      primary_cta_label: 'Iniciar Prueba Gratis 14 Días',
      primary_cta_href: '/signup',
      secondary_cta_label: 'Ver Planes y Precios',
      secondary_cta_href: '#pricing',
      image_url: ''
    },
    {
      block_id: 'blk_value_props_2',
      block_type: 'VALUE_PROPS',
      visible: true,
      badge: 'Arquitectura Industrial',
      title: 'Diseñado para Directores de Calidad, Ingeniería ESD y Operaciones Multi-Planta',
      subtitle: 'Cuatro pilares integrados en un solo plano operativo trazable.',
      items: [
        { id: 'vp1', title: 'Kiosco Científico 10^n', subtitle: 'Validación ANSI/ESD S20.20 e interlock de calibración en tiempo real.', metric: '99.4% precisión' },
        { id: 'vp2', title: 'Copiloto IA + SOPs N1', subtitle: 'RAG de 4 niveles (SOP cliente > Norma > OEM > Telemetría) con BYOM.', metric: '4 niveles RAG' },
        { id: 'vp3', title: 'Motor RTLS Plug & Play', subtitle: 'Adaptadores nativos para Zebra FX9600, Impinj R700, Meraki y Minew.', metric: 'BLE / RFID / UWB' },
        { id: 'vp4', title: 'Self-Service BI 360°', subtitle: 'Mapas de calor por nodo/turno y BI Read-Only Token para Power BI.', metric: 'Power BI Ready' }
      ]
    },
    {
      block_id: 'blk_pricing_table_3',
      block_type: 'PRICING_TABLE',
      visible: true,
      badge: 'Planes Escalables USD / MXN',
      title: 'Precios Transparentes que Crecen con tus Plantas',
      subtitle: 'Todos los planes incluyen 14 días de prueba sin fricción, aislamiento FORCE RLS y soporte regional.',
      primary_cta_label: 'Comenzar Prueba de 14 Días',
      primary_cta_href: '/signup'
    },
    {
      block_id: 'blk_roi_calculator_4',
      block_type: 'ROI_CALCULATOR',
      visible: true,
      badge: 'Impacto Financiero',
      title: 'Retorno de Inversión Comprobado en Menos de 60 Días',
      subtitle: 'Reduce hasta 68% el tiempo de preparación de auditorías y elimina rechazos silenciosos por deriva log10.',
      items: [
        { id: 'roi1', title: 'Ahorro en Horas de Auditoría', metric: '-68%', subtitle: 'Expedientes PDF/Excel WORM listos en 1 clic' },
        { id: 'roi2', title: 'Reducción de Reincidencia CAPA', metric: '-54%', subtitle: 'AI Quality Gatekeeper + RUL/MTBF predictivo' },
        { id: 'roi3', title: 'Localización de Activos', metric: '< 15 seg', subtitle: 'Triaje QR /report + Geocercas RTLS en vivo' }
      ]
    },
    {
      block_id: 'blk_security_compliance_5',
      block_type: 'SECURITY_COMPLIANCE',
      visible: true,
      badge: 'Zero-Trust & Multi-Tenant',
      title: 'Blindaje Enterprise Aprobado por Equipos de InfoSec',
      subtitle: 'Aislamiento real a nivel de base de datos, custodia de evidencia y control total de acceso.',
      items: [
        { id: 'sec1', title: 'PostgreSQL FORCE RLS', subtitle: 'Aislamiento hermético por tenant_id en datos, SOPs y vectores pgvector.' },
        { id: 'sec2', title: 'SSO Entra ID / OIDC + BYOS WORM', subtitle: 'Federación corporativa, custodia S3 Object Lock y BYOM HTTPS anti-SSRF.' },
        { id: 'sec3', title: 'Soporte JIT 24h Auditado', subtitle: 'Cero acceso permanente: solo CLIENT_ADMIN otorga y revoca tokens temporales.' }
      ]
    },
    {
      block_id: 'blk_faq_6',
      block_type: 'FAQ',
      visible: true,
      badge: 'Preguntas Frecuentes',
      title: 'Dudas Comunes sobre Implementación y Seguridad',
      subtitle: 'Todo lo que necesitas saber antes de activar tu prueba gratuita.',
      items: [
        { id: 'faq1', title: '¿Necesito comprar antenas RFID nuevas para empezar?', subtitle: 'No. Puedes operar 100% con códigos QR/Code128 y sumar antenas Zebra, Impinj, Meraki o Minew cuando lo decidas.' },
        { id: 'faq2', title: '¿Nuestros SOPs internos se comparten con otros clientes?', subtitle: 'Jamás. Cada documento se indexa bajo FORCE RLS estricto por tenant_id y nunca entrena modelos externos.' }
      ]
    },
    {
      block_id: 'blk_final_cta_7',
      block_type: 'FINAL_CTA',
      visible: true,
      badge: 'Despliegue en Minutos',
      title: 'Lleva tu Programa ANSI/ESD S20.20 al Siguiente Nivel Hoy',
      subtitle: 'Activa tu espacio aislado en la nube con 14 días gratis y acompañamiento de nuestro Pod Regional.',
      primary_cta_label: 'Crear Cuenta Trial Gratis',
      primary_cta_href: '/signup',
      secondary_cta_label: 'Ver Planes en /pricing',
      secondary_cta_href: '/pricing'
    }
  ];
}

function createSeedPricingPlans() {
  const nowIso = new Date().toISOString();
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
        capa: true, datahub: false, copiloto_ia: true, predictive_log10: false, cad_2d: false
      },
      activo: true,
      updated_at: nowIso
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
        capa: true, datahub: true, copiloto_ia: true, predictive_log10: true, cad_2d: true
      },
      activo: true,
      updated_at: nowIso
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
        capa: true, datahub: true, copiloto_ia: true, predictive_log10: true, cad_2d: true
      },
      activo: true,
      updated_at: nowIso
    }
  ];
}

function createSeedPricingAddons() {
  return [
    {
      addon_code: 'ADDON_RTLS_IOT',
      nombre: 'Módulo RTLS IoT en Vivo (BLE / RFID UHF / UWB)',
      descripcion: 'Adaptadores nativos Zebra, Impinj, Cisco Meraki y Minew + geocercas EPA.',
      price_usd_monthly: 149,
      price_mxn_monthly: 2950,
      activo: true
    },
    {
      addon_code: 'ADDON_BYOS_WORM',
      nombre: 'Custodia BYOS S3/Azure + WORM Object Lock',
      descripcion: 'Almacenamiento en tu propio bucket corporativo con integridad SHA-256.',
      price_usd_monthly: 199,
      price_mxn_monthly: 3890,
      activo: true
    },
    {
      addon_code: 'ADDON_CONSULTING_S2020',
      nombre: 'Acompañamiento Consultivo Pre-Auditoría S20.20',
      descripcion: 'Revisión trimestral de SOPs N1, calibraciones y cierre de brechas EPA.',
      price_usd_monthly: 290,
      price_mxn_monthly: 5690,
      activo: true
    }
  ];
}

export function ensureOla5Sprint4State(db) {
  let dirty = false;
  if (!db.controlPlane) {
    db.controlPlane = {};
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.cmsLandingVersions) || db.controlPlane.cmsLandingVersions.length === 0) {
    const nowIso = new Date().toISOString();
    const baseBlocks = createSeedCmsBlocks();
    db.controlPlane.cmsLandingVersions = [
      {
        version_id: 'CMS-V1-PUB',
        version_number: 1,
        status: 'PUBLISHED',
        title: 'Landing Comercial Oficial v1',
        seo_title: 'ESD Control SaaS · Plataforma Industrial ANSI/ESD S20.20, RTLS e IA',
        seo_description: 'Control electrostático multi-planta, CAPA inteligente, SOPs N1 con FORCE RLS y RTLS IoT en vivo.',
        theme_tokens: createSeedCmsThemeTokens(),
        blocks: baseBlocks,
        published_by: 'ernesto.quijada@plexus-esd.com',
        published_at: nowIso,
        updated_by: 'ernesto.quijada@plexus-esd.com',
        updated_at: nowIso
      }
    ];
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.cmsMediaAssets) || db.controlPlane.cmsMediaAssets.length === 0) {
    const nowIso = new Date().toISOString();
    db.controlPlane.cmsMediaAssets = [
      {
        asset_id: 'MED-HERO-01',
        name: 'Banner Planta SMT Industrial',
        url: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1200&q=80',
        alt_text: 'Línea electrónica SMT con protección ESD',
        mime_type: 'image/jpeg',
        category: 'HERO',
        uploaded_by: 'diego.castillo@esdcloud.io',
        created_at: nowIso
      },
      {
        asset_id: 'MED-RTLS-02',
        name: 'Diagrama Portal RFID UHF EPA',
        url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80',
        alt_text: 'Sensores IoT y trazabilidad RTLS',
        mime_type: 'image/jpeg',
        category: 'PRODUCT',
        uploaded_by: 'diego.castillo@esdcloud.io',
        created_at: nowIso
      }
    ];
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.saasPricingPlansCatalog) || db.controlPlane.saasPricingPlansCatalog.length === 0) {
    db.controlPlane.saasPricingPlansCatalog = createSeedPricingPlans();
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.saasPricingAddons) || db.controlPlane.saasPricingAddons.length === 0) {
    db.controlPlane.saasPricingAddons = createSeedPricingAddons();
    dirty = true;
  }
  return dirty;
}

function canRoleEditCms(session) {
  const canonical = normalizeControlPlaneRole(session?.rol);
  return canonical === 'SAAS_OWNER' || canonical === 'SAAS_MARKETING_GROWTH';
}

function canRolePreviewCms(session) {
  const canonical = normalizeControlPlaneRole(session?.rol);
  return canonical === 'SAAS_OWNER' || canonical === 'SAAS_MARKETING_GROWTH' || canonical === 'SAAS_SALES_B2B';
}

export function getCmsStudioWorkspaceRecord(db, session) {
  ensureOla5Sprint4State(db);
  if (!canRolePreviewCms(session)) {
    return {
      success: false,
      can_edit: false,
      versions: [],
      media_assets: [],
      pricing_plans: [],
      addons: [],
      error: 'CMS_RBAC_DENIED: Solo SAAS_OWNER, SAAS_MARKETING_GROWTH (edición) y SAAS_SALES_B2B (vista previa) pueden abrir el CMS Studio.'
    };
  }
  return {
    success: true,
    can_edit: canRoleEditCms(session),
    versions: db.controlPlane.cmsLandingVersions,
    media_assets: db.controlPlane.cmsMediaAssets,
    pricing_plans: db.controlPlane.saasPricingPlansCatalog,
    addons: db.controlPlane.saasPricingAddons
  };
}

export function saveCmsDraftVersionRecord(db, session, payload) {
  ensureOla5Sprint4State(db);
  if (!canRoleEditCms(session)) {
    return { success: false, error: 'CMS_EDIT_FORBIDDEN: Solo SAAS_OWNER y SAAS_MARKETING_GROWTH pueden editar el CMS.' };
  }
  const nowIso = new Date().toISOString();
  const versions = db.controlPlane.cmsLandingVersions || [];
  const requestedId = String(payload?.version_id || '').trim();
  const existing = requestedId ? versions.find((v) => v.version_id === requestedId) : null;

  // Si intentan editar una versión ya PUBLISHED/ARCHIVED, clonamos automáticamente a nuevo DRAFT
  const shouldCreateNewDraft = !existing || existing.status !== 'DRAFT';
  const nextVerNum = Math.max(0, ...versions.map((v) => Number(v.version_number || 0))) + 1;
  const versionId = shouldCreateNewDraft
    ? `CMS-V${nextVerNum}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
    : existing.version_id;

  const record = {
    version_id: versionId,
    version_number: shouldCreateNewDraft ? nextVerNum : existing.version_number,
    status: 'DRAFT',
    title: String(payload?.title || existing?.title || `Borrador Landing v${nextVerNum}`).trim(),
    seo_title: String(payload?.seo_title || existing?.seo_title || 'ESD Control SaaS').trim(),
    seo_description: String(payload?.seo_description || existing?.seo_description || '').trim(),
    theme_tokens: {
      ...createSeedCmsThemeTokens(),
      ...(existing?.theme_tokens || {}),
      ...(payload?.theme_tokens || {})
    },
    blocks: Array.isArray(payload?.blocks) && payload.blocks.length > 0
      ? payload.blocks
      : existing?.blocks || createSeedCmsBlocks(),
    published_by: null,
    published_at: null,
    updated_by: session?.email || 'marketing@esdcloud.io',
    updated_at: nowIso
  };

  if (shouldCreateNewDraft) {
    versions.unshift(record);
  } else {
    const idx = versions.findIndex((v) => v.version_id === versionId);
    versions[idx] = record;
  }
  db.controlPlane.cmsLandingVersions = versions;
  return { success: true, version: record };
}

export function publishCmsVersionRecord(db, session, versionId) {
  ensureOla5Sprint4State(db);
  if (!canRoleEditCms(session)) {
    return { success: false, error: 'CMS_PUBLISH_FORBIDDEN: Solo SAAS_OWNER y SAAS_MARKETING_GROWTH pueden publicar.' };
  }
  const id = String(versionId || '').trim();
  const target = (db.controlPlane.cmsLandingVersions || []).find((v) => v.version_id === id);
  if (!target) return { success: false, error: `Versión CMS '${id}' no encontrada.` };

  const nowIso = new Date().toISOString();
  const actor = session?.email || 'saas-owner@esdcloud.io';
  for (const v of db.controlPlane.cmsLandingVersions) {
    if (v.version_id === id) {
      v.status = 'PUBLISHED';
      v.published_by = actor;
      v.published_at = nowIso;
      v.updated_by = actor;
      v.updated_at = nowIso;
    } else if (v.status === 'PUBLISHED') {
      v.status = 'ARCHIVED';
      v.updated_at = nowIso;
    }
  }
  return { success: true, version: target };
}

export function rollbackCmsVersionRecord(db, session, versionId) {
  return publishCmsVersionRecord(db, session, versionId);
}

export function saveCmsMediaAssetRecord(db, session, payload) {
  ensureOla5Sprint4State(db);
  if (!canRoleEditCms(session)) {
    return { success: false, error: 'Solo SAAS_OWNER y SAAS_MARKETING_GROWTH pueden gestionar Media.' };
  }
  const name = String(payload?.name || '').trim();
  const url = String(payload?.url || '').trim();
  if (!name || !url) return { success: false, error: 'Nombre y URL HTTPS del recurso son obligatorios.' };
  if (!/^https:\/\/|^data:image\//i.test(url)) {
    return { success: false, error: 'La URL de media debe ser HTTPS válida o Data URI de imagen.' };
  }
  const assetId = String(payload?.asset_id || '').trim() || `MED-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const record = {
    asset_id: assetId,
    name,
    url,
    alt_text: String(payload?.alt_text || name).trim(),
    mime_type: String(payload?.mime_type || 'image/png').trim(),
    category: String(payload?.category || 'GENERAL').trim().toUpperCase(),
    uploaded_by: session?.email || 'marketing@esdcloud.io',
    created_at: new Date().toISOString()
  };
  const idx = db.controlPlane.cmsMediaAssets.findIndex((a) => a.asset_id === assetId);
  if (idx >= 0) db.controlPlane.cmsMediaAssets[idx] = record;
  else db.controlPlane.cmsMediaAssets.unshift(record);
  return { success: true, asset: record };
}

export function deleteCmsMediaAssetRecord(db, session, assetId) {
  ensureOla5Sprint4State(db);
  if (!canRoleEditCms(session)) {
    return { success: false, error: 'Solo SAAS_OWNER y SAAS_MARKETING_GROWTH pueden eliminar Media.' };
  }
  const id = String(assetId || '').trim();
  db.controlPlane.cmsMediaAssets = (db.controlPlane.cmsMediaAssets || []).filter((a) => a.asset_id !== id);
  return { success: true, id };
}

export function saveSaasPricingPlanRecord(db, session, payload) {
  ensureOla5Sprint4State(db);
  if (!canRoleEditCms(session)) {
    return { success: false, error: 'PRICING_EDIT_FORBIDDEN: Solo SAAS_OWNER y SAAS_MARKETING_GROWTH pueden editar precios y cuotas.' };
  }
  const code = String(payload?.plan_codigo || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const nombre = String(payload?.nombre_comercial || '').trim();
  if (!code || !nombre) return { success: false, error: 'plan_codigo y nombre_comercial son obligatorios.' };

  const priceUsd = Math.max(0, Number(payload?.price_usd_monthly ?? 0));
  const priceMxn = Math.max(0, Number(payload?.price_mxn_monthly ?? Math.round(priceUsd * 19.8)));
  const priceEur = Math.max(0, Number(payload?.price_eur_monthly ?? Math.round(priceUsd * 0.92)));
  const discount = Math.max(0, Math.min(60, Number(payload?.annual_discount_pct ?? 20)));
  const trialDays = Math.max(0, Math.min(90, Number(payload?.trial_days ?? 14)));

  const list = db.controlPlane.saasPricingPlansCatalog || [];
  const idx = list.findIndex((p) => p.plan_codigo === code);
  const prev = idx >= 0 ? list[idx] : null;

  const record = {
    plan_codigo: code,
    nombre_comercial: nombre,
    descripcion: String(payload?.descripcion ?? prev?.descripcion ?? '').trim(),
    badge: String(payload?.badge ?? prev?.badge ?? '').trim() || undefined,
    recommended: Boolean(payload?.recommended ?? prev?.recommended ?? false),
    price_usd_monthly: priceUsd,
    price_mxn_monthly: priceMxn,
    price_eur_monthly: priceEur,
    annual_discount_pct: discount,
    trial_days: trialDays,
    max_sites: Math.max(1, Number(payload?.max_sites ?? prev?.max_sites ?? 1)),
    max_assets: Math.max(10, Number(payload?.max_assets ?? prev?.max_assets ?? 250)),
    max_users: Math.max(1, Number(payload?.max_users ?? prev?.max_users ?? 25)),
    max_rtls_gateways: Math.max(0, Number(payload?.max_rtls_gateways ?? prev?.max_rtls_gateways ?? 5)),
    ai_monthly_quota: Math.max(1000, Number(payload?.ai_monthly_quota ?? prev?.ai_monthly_quota ?? 500000)),
    highlights: Array.isArray(payload?.highlights)
      ? payload.highlights.map((x) => String(x).trim()).filter(Boolean)
      : prev?.highlights || [],
    addons_included: Array.isArray(payload?.addons_included)
      ? payload.addons_included.map((x) => String(x).trim()).filter(Boolean)
      : prev?.addons_included || [],
    modules_entitled: payload?.modules_entitled || prev?.modules_entitled || {
      dashboard: true, kiosco: true, estructura: true, calidad: true,
      capa: true, datahub: true, copiloto_ia: true, predictive_log10: true, cad_2d: true
    },
    activo: payload?.activo !== false,
    updated_at: new Date().toISOString()
  };

  if (idx >= 0) list[idx] = record;
  else list.push(record);
  db.controlPlane.saasPricingPlansCatalog = list;
  return { success: true, plan: record };
}

export function saveSaasPricingAddonRecord(db, session, payload) {
  ensureOla5Sprint4State(db);
  if (!canRoleEditCms(session)) {
    return { success: false, error: 'Solo SAAS_OWNER y SAAS_MARKETING_GROWTH pueden editar Add-ons.' };
  }
  const code = String(payload?.addon_code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const nombre = String(payload?.nombre || '').trim();
  if (!code || !nombre) return { success: false, error: 'addon_code y nombre son obligatorios.' };

  const record = {
    addon_code: code,
    nombre,
    descripcion: String(payload?.descripcion || '').trim(),
    price_usd_monthly: Math.max(0, Number(payload?.price_usd_monthly ?? 0)),
    price_mxn_monthly: Math.max(0, Number(payload?.price_mxn_monthly ?? 0)),
    activo: payload?.activo !== false
  };
  const idx = db.controlPlane.saasPricingAddons.findIndex((a) => a.addon_code === code);
  if (idx >= 0) db.controlPlane.saasPricingAddons[idx] = record;
  else db.controlPlane.saasPricingAddons.push(record);
  return { success: true, addon: record };
}

export function toLegacyCommercialPlansFormat(plans) {
  return (plans || [])
    .filter((p) => p.activo !== false)
    .map((p) => ({
      plan_codigo: p.plan_codigo,
      nombre_comercial: p.nombre_comercial,
      descripcion: p.descripcion,
      trial_days: p.trial_days,
      prices_monthly: {
        USD: p.price_usd_monthly,
        MXN: p.price_mxn_monthly,
        EUR: p.price_eur_monthly
      },
      annual_discount_pct: p.annual_discount_pct,
      max_sites: p.max_sites,
      max_assets: p.max_assets,
      max_users: p.max_users,
      max_rtls_gateways: p.max_rtls_gateways,
      ai_monthly_quota: p.ai_monthly_quota,
      recommended: Boolean(p.recommended),
      highlights: p.highlights || [],
      addons_included: p.addons_included || [],
      modules_entitled: p.modules_entitled || {}
    }));
}

export function getPublicPublishedCmsRecord(db, previewVersionId = '') {
  ensureOla5Sprint4State(db);
  const versions = db.controlPlane.cmsLandingVersions || [];
  let target = previewVersionId
    ? versions.find((v) => v.version_id === previewVersionId)
    : versions.find((v) => v.status === 'PUBLISHED');
  if (!target) target = versions[0];

  const activePlans = (db.controlPlane.saasPricingPlansCatalog || []).filter((p) => p.activo !== false);
  const activeAddons = (db.controlPlane.saasPricingAddons || []).filter((a) => a.activo !== false);
  return {
    success: true,
    version: target,
    pricing_plans: activePlans,
    addons: activeAddons,
    source: 'LIVE_API'
  };
}

export function getPublicPricingCatalogRecord(db) {
  ensureOla5Sprint4State(db);
  const activePlans = (db.controlPlane.saasPricingPlansCatalog || []).filter((p) => p.activo !== false);
  const activeAddons = (db.controlPlane.saasPricingAddons || []).filter((a) => a.activo !== false);
  return {
    success: true,
    currencies: ['USD', 'MXN', 'EUR'],
    legal_versions: { terms_version: 'v2026.11', privacy_version: 'v2026.11', dpa_version: 'v2026.11' },
    plans: toLegacyCommercialPlansFormat(activePlans),
    pricing_plans_detailed: activePlans,
    addons: activeAddons
  };
}
