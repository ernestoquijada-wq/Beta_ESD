export type CurrencyCode = 'USD' | 'MXN' | 'EUR';
export type BillingCycle = 'MONTHLY' | 'ANNUAL';
export type PlanCode = 'STARTER_EPA' | 'PRO_MULTI_SITE' | 'ENTERPRISE_AI';
export type LegalDocId = 'terms' | 'privacy' | 'dpa';

export interface PricingTier {
  planCode: PlanCode;
  name: string;
  tagline: string;
  recommended?: boolean;
  ctaLabel: string;
  pricesMonthly: Record<CurrencyCode, number>;
  annualDiscountPct: number;
  capacitySummary: string;
  features: string[];
}

export interface LegalDocumentSummary {
  id: LegalDocId;
  title: string;
  version: string;
  updatedAt: string;
  summaryPoints: string[];
}

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const DEFAULT_APP_ORIGIN =
  typeof window !== 'undefined' && window.location.port === '5175'
    ? `${window.location.protocol}//${window.location.hostname}:5173`
    : '';

export const SITE_LINKS = {
  appLoginUrl: env.VITE_APP_URL || (DEFAULT_APP_ORIGIN ? `${DEFAULT_APP_ORIGIN}/` : '/'),
  signupBaseUrl: env.VITE_SIGNUP_URL || `${DEFAULT_APP_ORIGIN}/signup`,
  pricingBaseUrl: env.VITE_PRICING_URL || `${DEFAULT_APP_ORIGIN}/pricing`,
  salesEmail: env.VITE_SALES_EMAIL || 'ventas@esdcontrol.io'
} as const;

function appendParams(baseUrl: string, params: Record<string, string | undefined>): string {
  const entries = Object.entries(params).filter(([, v]) => Boolean(v)) as Array<[string, string]>;
  if (entries.length === 0) return baseUrl;

  try {
    const isAbsolute = /^https?:\/\//i.test(baseUrl);
    const parsed = new URL(baseUrl, 'https://placeholder.local');
    for (const [key, value] of entries) {
      parsed.searchParams.set(key, value);
    }
    if (isAbsolute) return parsed.toString();
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    const sep = baseUrl.includes('?') ? '&' : '?';
    const qs = entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
    return `${baseUrl}${sep}${qs}`;
  }
}

export function buildSignupUrl(options?: {
  plan?: PlanCode;
  currency?: CurrencyCode;
  cycle?: BillingCycle;
}): string {
  return appendParams(SITE_LINKS.signupBaseUrl, {
    plan: options?.plan,
    currency: options?.currency,
    cycle: options?.cycle
  });
}

export function buildPricingUrl(options?: {
  currency?: CurrencyCode;
  cycle?: BillingCycle;
}): string {
  return appendParams(SITE_LINKS.pricingBaseUrl, {
    currency: options?.currency,
    cycle: options?.cycle
  });
}

export function formatMoney(majorAmount: number, currency: CurrencyCode): string {
  const locales: Record<CurrencyCode, string> = {
    USD: 'en-US',
    MXN: 'es-MX',
    EUR: 'de-DE'
  };
  return new Intl.NumberFormat(locales[currency], {
    style: 'currency',
    currency,
    maximumFractionDigits: 0
  }).format(majorAmount);
}

/**
 * Catálogo sincronizado con `getCommercialPlansCatalog_()` en backend (8_Mod_IA.js)
 * y `004_saas_commercial_billing_clickwrap.sql`.
 */
export const PRICING_TIERS: PricingTier[] = [
  {
    planCode: 'STARTER_EPA',
    name: 'Starter EPA',
    tagline: 'Control operativo ANSI/ESD S20.20 para tu primera planta o laboratorio EPA.',
    ctaLabel: 'Iniciar Trial 14 Días',
    pricesMonthly: { USD: 149, MXN: 2950, EUR: 139 },
    annualDiscountPct: 20,
    capacitySummary: '1 planta · Hasta 25 usuarios · 1,000 consultas IA/mes',
    features: [
      'Kiosco guiado con captura científica (10ⁿ Ω)',
      'Gestión de fallas CAPA y evidencias en sitio',
      'Catálogo de protocolos ANSI/ESD S20.20',
      'Exportación PDF/CSV de cumplimiento'
    ]
  },
  {
    planCode: 'PRO_MULTI_SITE',
    name: 'Pro Multi-Site',
    tagline: 'Gobernanza multi-planta, DataHub ETL y predicción de deriva electrostática.',
    recommended: true,
    ctaLabel: 'Elegir Pro Multi-Site',
    pricesMonthly: { USD: 399, MXN: 7890, EUR: 369 },
    annualDiscountPct: 20,
    capacitySummary: 'Hasta 5 plantas · 150 usuarios · 5,000 consultas IA/mes',
    features: [
      'Todo en Starter EPA + RLS por planta',
      'Alertas predictivas de deriva (log10)',
      'Mapa CAD 2D interactivo de estaciones EPA',
      'DataHub ETL (Power BI / Looker / Sheets)'
    ]
  },
  {
    planCode: 'ENTERPRISE_AI',
    name: 'Enterprise AI',
    tagline: 'SSO SAML/OIDC, almacenamiento BYOS, Copiloto RAG v2 y SLA corporativo.',
    ctaLabel: 'Iniciar Trial Enterprise',
    pricesMonthly: { USD: 899, MXN: 17750, EUR: 829 },
    annualDiscountPct: 20,
    capacitySummary: 'Hasta 50 plantas · 1,000 usuarios · 25,000 consultas IA/mes',
    features: [
      'Federación SSO Microsoft Entra ID & Google OIDC',
      'Copiloto Técnico RAG v2 conectado a tus SOPs',
      'Custodia BYOS (S3 / Drive) con hash SHA-256',
      'Audit Trail ISO inmutable y soporte prioritario'
    ]
  }
];

export const LEGAL_DOCUMENTS: Record<LegalDocId, LegalDocumentSummary> = {
  terms: {
    id: 'terms',
    title: 'Términos y Condiciones de Servicio SaaS',
    version: 'v2026.11',
    updatedAt: 'Noviembre 2026',
    summaryPoints: [
      'Licencia comercial B2B para uso operativo en plantas industriales, áreas EPA y laboratorios ESD.',
      'Periodo de prueba gratuito de 14 días sin cargos automáticos hasta confirmación explícita en checkout.',
      'En caso de mora o suspensión (PAST_DUE / SUSPENDIDO), el sistema garantiza acceso de solo lectura para preservar evidencias históricas sin pérdida de datos.',
      'Aceptación registrada mediante evidencia clickwrap inmutable vinculada al correo y razón social del firmante.'
    ]
  },
  privacy: {
    id: 'privacy',
    title: 'Aviso de Privacidad Corporativo',
    version: 'v2026.11',
    updatedAt: 'Noviembre 2026',
    summaryPoints: [
      'Tratamiento exclusivo de datos de identidad laboral (correo corporativo, rol RBAC y planta asignada) para control de acceso y trazabilidad ISO.',
      'La telemetría de mediciones electrostáticas (ohms, voltajes, registros CAPA) nunca se comparte entre organizaciones ni se vende a terceros.',
      'Derechos de acceso, rectificación y exportación íntegra de registros históricos garantizados vía DataHub ETL.'
    ]
  },
  dpa: {
    id: 'dpa',
    title: 'Anexo de Procesamiento de Datos (DPA) y Seguridad',
    version: 'v2026.11',
    updatedAt: 'Noviembre 2026',
    summaryPoints: [
      'Aislamiento multi-tenant estricto con Row-Level Security (RLS) por identificador de cliente y planta operativa.',
      'Autenticación federada compatible con Microsoft Entra ID (OIDC/SAML 2.0) y Google Workspace.',
      'Sellado criptográfico SHA-256 para evidencias de reparación, SOPs indexados y aceptaciones contractuales.'
    ]
  }
};
