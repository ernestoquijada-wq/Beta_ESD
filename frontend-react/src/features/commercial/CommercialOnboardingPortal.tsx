import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  BillingCycle,
  CommercialPlanTier,
  SaasPricingAddonDto,
  SaasPricingPlanRecordDto,
  SupportedCurrency,
} from '../../core/types/domain';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { getViteEnv } from '../../core/config/viteEnv';
import { SharedPricingGrid } from '../../../../src/shared/cms/CmsLandingRenderer';
import {
  computeAnnualEffectiveMonthlyPrice,
  createDefaultPricingAddons,
  createDefaultPricingPlansCatalog,
} from '../../../../src/domain/services/CmsPricingOrchestrationService';

export type CommercialRoute = '/pricing' | '/signup' | '/checkout';

export interface CommercialOnboardingPortalProps {
  currentRoute: CommercialRoute;
  onNavigateRoute: (route: CommercialRoute) => void;
  onCompleteToWorkspace: () => Promise<void> | void;
}

const CURRENCY_LABELS: Record<SupportedCurrency, { symbol: string; label: string }> = {
  USD: { symbol: '$', label: 'USD · Dólar EE.UU.' },
  MXN: { symbol: 'MX$', label: 'MXN · Peso Mexicano' },
  EUR: { symbol: '€', label: 'EUR · Euro' },
};

function formatCurrencyAmount(majorAmount: number, currency: SupportedCurrency): string {
  try {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(majorAmount);
  } catch {
    return `${CURRENCY_LABELS[currency].symbol}${majorAmount} ${currency}`;
  }
}

function toPricingPlanRecord(plan: CommercialPlanTier): SaasPricingPlanRecordDto {
  const extended = plan as CommercialPlanTier & {
    max_assets?: number;
    max_rtls_gateways?: number;
    highlights?: string[];
    addons_included?: string[];
    badge?: string;
  };
  return {
    plan_codigo: plan.plan_codigo,
    nombre_comercial: plan.nombre_comercial,
    descripcion: plan.descripcion,
    badge: extended.badge || (plan.recommended ? 'Más Elegido' : undefined),
    recommended: Boolean(plan.recommended),
    price_usd_monthly: plan.prices_monthly.USD,
    price_mxn_monthly: plan.prices_monthly.MXN,
    price_eur_monthly: plan.prices_monthly.EUR || Math.round(plan.prices_monthly.USD * 0.92),
    annual_discount_pct: plan.annual_discount_pct || 18,
    trial_days: plan.trial_days || 14,
    max_sites: plan.max_sites,
    max_assets: extended.max_assets ?? (plan.max_sites >= 20 ? 25000 : plan.max_sites * 300),
    max_users: plan.max_users,
    max_rtls_gateways: extended.max_rtls_gateways ?? (plan.max_sites >= 20 ? 200 : plan.max_sites * 3),
    ai_monthly_quota: plan.ai_monthly_quota,
    highlights:
      extended.highlights && extended.highlights.length > 0
        ? extended.highlights
        : [
            `Hasta ${plan.max_sites} plantas (Sites)`,
            `Hasta ${plan.max_users} usuarios RBAC/SSO`,
            `${(plan.ai_monthly_quota / 1000).toLocaleString('en-US')}K tokens IA / mes`,
            `${plan.trial_days} días de prueba gratuita (TRIAL)`,
          ],
    addons_included: extended.addons_included || [],
    modules_entitled: {
      dashboard: true,
      kiosco: true,
      estructura: true,
      calidad: true,
      capa: true,
      datahub: true,
      copiloto_ia: true,
      predictive_log10: true,
      cad_2d: true,
    },
    activo: true,
  };
}

/**
 * ============================================================================
 * SUPERFICIE COMERCIAL / ONBOARDING DESACOPLADA (/pricing, /signup, /checkout)
 * ============================================================================
 * Identidad unificada Industrial Precision UI + Quantal/NavSav, sincronizada
 * en vivo con `/v1/public/pricing-catalog` (`saas_pricing_plans_catalog`) y
 * reutilizando `<SharedPricingGrid />` para paridad 1:1 con `landing-site/` y CMS Studio.
 */
export const CommercialOnboardingPortal: React.FC<CommercialOnboardingPortalProps> = ({
  currentRoute,
  onNavigateRoute,
  onCompleteToWorkspace,
}) => {
  const { repositories, session, entitlements, revalidateWorkspace } = useEnterpriseContext();

  const [plans, setPlans] = useState<CommercialPlanTier[]>([]);
  const [addons, setAddons] = useState<SaasPricingAddonDto[]>(createDefaultPricingAddons);
  const [selectedAddonCodes, setSelectedAddonCodes] = useState<string[]>([]);
  const [legalVersions, setLegalVersions] = useState({
    terms_version: 'v2026.11',
    privacy_version: 'v2026.11',
    dpa_version: 'v2026.11',
  });

  const initialQuery = useMemo(() => {
    if (typeof window === 'undefined') return {};
    const params = new URLSearchParams(window.location.search);
    const qCurrency = String(params.get('currency') || '').toUpperCase();
    const qCycle = String(params.get('cycle') || '').toUpperCase();
    const qPlan = String(params.get('plan') || '').toUpperCase();
    return {
      currency: (qCurrency === 'USD' || qCurrency === 'MXN' || qCurrency === 'EUR'
        ? qCurrency
        : 'USD') as SupportedCurrency,
      cycle: (qCycle === 'MONTHLY' || qCycle === 'ANNUAL' ? qCycle : 'ANNUAL') as BillingCycle,
      plan: qPlan || 'PRO_MULTI_SITE',
    };
  }, []);

  const [currency, setCurrency] = useState<SupportedCurrency>(initialQuery.currency || 'USD');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(initialQuery.cycle || 'ANNUAL');
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>(
    initialQuery.plan || 'PRO_MULTI_SITE'
  );
  const [submitting, setSubmitting] = useState(false);

  // Estado de /signup
  const [companyName, setCompanyName] = useState('');
  const [adminEmail, setAdminEmail] = useState(session?.email || '');
  const [signerName, setSignerName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [acceptedDpa, setAcceptedDpa] = useState(false);

  // Estado de /checkout
  const [billingEmail, setBillingEmail] = useState(
    entitlements?.billing_email || session?.email || ''
  );
  const [cardBrand, setCardBrand] = useState('VISA');
  const [cardLast4, setCardLast4] = useState('4242');

  useEffect(() => {
    let active = true;
    const rawBase = getViteEnv('VITE_AWS_API_BASE_URL', 'http://localhost:4000').replace(/\/+$/, '');
    const publicRoot = rawBase.replace(/\/v1$/i, '');

    const loadPublicCatalog = async () => {
      try {
        const resp = await fetch(`${publicRoot}/v1/public/pricing-catalog`);
        if (resp.ok) {
          const data = await resp.json();
          if (active && data?.success && Array.isArray(data.plans) && data.plans.length > 0) {
            setPlans(data.plans);
            if (Array.isArray(data.addons) && data.addons.length > 0) {
              setAddons(data.addons);
            }
            if (data.legal_versions) setLegalVersions(data.legal_versions);
            return;
          }
        }
      } catch {
        // Fallback resiliente al repositorio RPC local
      }
      repositories.billing
        .getPlansCatalog()
        .then((res) => {
          if (!active || !res?.success) return;
          if (Array.isArray(res.plans) && res.plans.length > 0) {
            setPlans(res.plans);
          }
          if (Array.isArray(res.addons) && res.addons.length > 0) {
            setAddons(res.addons);
          }
          if (res.legal_versions) {
            setLegalVersions(res.legal_versions);
          }
        })
        .catch(() => {});
    };

    loadPublicCatalog();
    return () => {
      active = false;
    };
  }, [repositories]);

  const normalizedPricingRecords = useMemo<SaasPricingPlanRecordDto[]>(() => {
    if (plans.length > 0) return plans.map(toPricingPlanRecord);
    return createDefaultPricingPlansCatalog();
  }, [plans]);

  const activePlan = useMemo(
    () =>
      normalizedPricingRecords.find((p) => p.plan_codigo === selectedPlanCode) ||
      normalizedPricingRecords[1] ||
      normalizedPricingRecords[0] ||
      null,
    [normalizedPricingRecords, selectedPlanCode]
  );

  const computeEffectiveMonthly = (plan: SaasPricingPlanRecordDto): number => {
    const base =
      currency === 'MXN'
        ? plan.price_mxn_monthly
        : currency === 'EUR'
          ? plan.price_eur_monthly || Math.round(plan.price_usd_monthly * 0.92)
          : plan.price_usd_monthly;
    return billingCycle === 'ANNUAL'
      ? computeAnnualEffectiveMonthlyPrice(base, plan.annual_discount_pct || 18)
      : base;
  };

  const selectedAddonsMonthly = useMemo(() => {
    return addons
      .filter((a) => selectedAddonCodes.includes(a.addon_code))
      .reduce((acc, ad) => {
        const unit =
          currency === 'MXN'
            ? ad.price_mxn_monthly
            : currency === 'EUR'
              ? Math.round(ad.price_usd_monthly * 0.92)
              : ad.price_usd_monthly;
        return acc + unit;
      }, 0);
  }, [addons, selectedAddonCodes, currency]);

  const toggleAddon = (code: string) => {
    setSelectedAddonCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const canSubmitSignup =
    companyName.trim().length >= 2 &&
    adminEmail.trim().includes('@') &&
    signerName.trim().length >= 2 &&
    acceptedTerms &&
    acceptedPrivacy &&
    acceptedDpa;

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitSignup) {
      toast.warning('Completa los datos y acepta las 3 cláusulas legales Clickwrap.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await repositories.billing.signupTrialTenant({
        company_name: companyName.trim(),
        admin_email: adminEmail.trim(),
        signer_name: signerName.trim(),
        plan_codigo: selectedPlanCode,
        currency_code: currency,
        billing_cycle: billingCycle,
        selected_addons: selectedAddonCodes,
        legal_consent: {
          terms_version: legalVersions.terms_version,
          privacy_version: legalVersions.privacy_version,
          dpa_version: legalVersions.dpa_version,
          accepted_terms: acceptedTerms,
          accepted_privacy: acceptedPrivacy,
          accepted_dpa: acceptedDpa,
        },
      });
      if (!res?.success) {
        toast.error('No se pudo aprovisionar el entorno Trial', { description: res?.error });
        return;
      }
      toast.success(`Trial de ${activePlan?.trial_days || 14} días activado para ${companyName.trim()}`, {
        description: `Espacio empresarial ${res.tenant_id} listo para comenzar.`,
      });
      await revalidateWorkspace({ forceRefresh: true });
      await onCompleteToWorkspace();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billingEmail.trim().includes('@') || cardLast4.trim().length < 4) {
      toast.warning('Ingresa correo de facturación y terminación de tarjeta válida.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await repositories.billing.completeCheckout({
        tenant_id: entitlements?.tenant_id || session?.tenant_id,
        plan_codigo: selectedPlanCode,
        currency_code: currency,
        billing_cycle: billingCycle,
        selected_addons: selectedAddonCodes,
        billing_email: billingEmail.trim(),
        card_brand: cardBrand,
        card_last4: cardLast4.trim().slice(-4),
      });
      if (!res?.success) {
        toast.error('Error al procesar el pago', { description: res?.error });
        return;
      }
      toast.success('Suscripción activada correctamente', {
        description: `Plan ${selectedPlanCode} (${currency}) listo en el workspace operativo.`,
      });
      await revalidateWorkspace({ forceRefresh: true });
      await onCompleteToWorkspace();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      {/* Cabecera comercial Quantal de alto contraste */}
      <header className="sticky top-0 z-40 h-16 bg-[#0b1628]/95 backdrop-blur-md border-b border-slate-800 px-5 sm:px-8 lg:px-12 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#0078D4] ring-1 ring-sky-400/30 flex items-center justify-center text-white font-extrabold text-xs">
            ESD
          </div>
          <div>
            <div className="text-sm font-extrabold text-white leading-tight">
              ESD Control Cloud
            </div>
            <div className="text-[11px] text-slate-400">
              Onboarding Comercial &amp; Licenciamiento Multi-Planta
            </div>
          </div>
        </div>

        <nav className="flex items-center gap-1.5 text-xs">
          {(['/pricing', '/signup', '/checkout'] as CommercialRoute[]).map((route) => {
            const labels: Record<CommercialRoute, string> = {
              '/pricing': 'Planes y Precios',
              '/signup': 'Prueba 14 Días',
              '/checkout': 'Checkout',
            };
            const active = currentRoute === route;
            return (
              <button
                key={route}
                type="button"
                onClick={() => onNavigateRoute(route)}
                className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[#0078D4] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {labels[route]}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onCompleteToWorkspace()}
            className="ml-2 px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 font-bold hover:bg-slate-800 transition cursor-pointer"
          >
            Ir al Workspace
          </button>
        </nav>
      </header>

      {/* Banda superior Quantal con conmutadores globales USD/MXN/EUR y Mensual/Anual */}
      <section className="bg-[#0b1628] text-white border-b border-slate-800 px-5 sm:px-8 lg:px-12 py-8">
        <div className="w-full max-w-[1440px] mx-auto flex flex-wrap items-end justify-between gap-5">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-400/15 border border-sky-400/35 text-sky-200 font-mono text-[10px] font-bold uppercase tracking-wider">
              Catálogo Vigente · Datos Protegidos por Empresa · ANSI/ESD S20.20
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              {currentRoute === '/pricing' && 'Planes industriales escalables por planta'}
              {currentRoute === '/signup' && 'Activa tu prueba empresarial de 14 días (TRIAL)'}
              {currentRoute === '/checkout' && 'Activación de suscripción y facturación corporativa'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Sincronizado en tiempo real con el catálogo dinámico de precios multi-moneda (USD, MXN, EUR) y aprovisionamiento aislado por empresa.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-44 bg-white rounded-lg text-slate-900">
              <EnterpriseSelect
                size="xs"
                searchable={false}
                ariaLabel="Moneda de facturación"
                value={currency}
                onChange={(v) => setCurrency(v as SupportedCurrency)}
                options={(['USD', 'MXN', 'EUR'] as SupportedCurrency[]).map((c) => ({
                  value: c,
                  label: CURRENCY_LABELS[c].label,
                }))}
              />
            </div>

            <div className="inline-flex rounded-xl border border-slate-700 bg-slate-900 p-1 text-xs font-bold">
              {(['MONTHLY', 'ANNUAL'] as BillingCycle[]).map((cycle) => (
                <button
                  key={cycle}
                  type="button"
                  onClick={() => setBillingCycle(cycle)}
                  className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                    billingCycle === cycle
                      ? cycle === 'ANNUAL'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#0078D4] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {cycle === 'MONTHLY' ? 'Mensual' : `Anual (-${activePlan?.annual_discount_pct || 20}%)`}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <main className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-8 space-y-6">
        {/* RUTA /pricing — Usa el mismo <SharedPricingGrid /> que landing-site y CMS Studio */}
        {currentRoute === '/pricing' && (
          <div className="space-y-6">
            <SharedPricingGrid
              plans={normalizedPricingRecords}
              addons={addons}
              currency={currency}
              cycle={billingCycle}
              selectedPlanCode={selectedPlanCode}
              primaryColor="#0F4C81"
              accentColor="#059669"
              primaryCtaLabel="Iniciar Trial 14 días"
              secondaryCtaLabel="Contratar directo"
              onSelectPrimary={(plan) => {
                setSelectedPlanCode(plan.plan_codigo);
                onNavigateRoute('/signup');
              }}
              onSelectSecondary={(plan) => {
                setSelectedPlanCode(plan.plan_codigo);
                onNavigateRoute('/checkout');
              }}
            />

            {addons.length > 0 && (
              <Card className="p-5 border-t-[3px] border-t-[#0F4C81] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BrandIcon name="layers" size={16} duotone badged />
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Pre-seleccionar Add-ons para tu Cotización / Checkout
                      </h3>
                      <p className="text-xs text-slate-500">
                        Marca los módulos opcionales que deseas incluir al pasar a Prueba o Contratación.
                      </p>
                    </div>
                  </div>
                  {selectedAddonCodes.length > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 font-mono text-xs font-bold text-[#0F4C81]">
                      +{formatCurrencyAmount(selectedAddonsMonthly, currency)}/mes en add-ons
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {addons.map((ad) => {
                    const checked = selectedAddonCodes.includes(ad.addon_code);
                    return (
                      <button
                        key={ad.addon_code}
                        type="button"
                        onClick={() => toggleAddon(ad.addon_code)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition ${
                          checked
                            ? 'border-[#0F4C81] bg-[#EFF6FF] text-[#0F4C81]'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {checked ? '✓ ' : '+ '}
                        {ad.nombre}
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}
          </div>
        )}

        {/* RUTA /signup */}
        {currentRoute === '/signup' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <Card className="p-6 lg:col-span-8 border-t-[3px] border-t-[#0F4C81]">
              <form onSubmit={handleSignupSubmit} className="space-y-5">
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                  <BrandIcon name="shieldCheck" size={18} duotone badged />
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      Alta de Organización + Clickwrap Legal
                    </h2>
                    <p className="text-xs text-slate-500">
                      Activación inmediata con datos privados por empresa y 14 días sin cobro.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Razón social / Empresa *
                    </label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Ej. NovaTech Electrónica Industrial S.A. de C.V."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Correo del Client Admin *
                    </label>
                    <input
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@empresa.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Nombre del firmante autorizado *
                    </label>
                    <input
                      type="text"
                      required
                      value={signerName}
                      onChange={(e) => setSignerName(e.target.value)}
                      placeholder="Nombre completo del representante"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Plan seleccionado</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={selectedPlanCode}
                      onChange={(v) => setSelectedPlanCode(v)}
                      options={normalizedPricingRecords.map((p) => ({
                        value: p.plan_codigo,
                        label: p.nombre_comercial,
                        meta: `${formatCurrencyAmount(computeEffectiveMonthly(p), currency)}/mes`,
                      }))}
                    />
                  </div>
                </div>

                {/* Clickwrap legal explícito e inmutable */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 text-xs">
                  <div className="font-extrabold text-slate-900">
                    Aceptación Legal Electrónica (Clickwrap Auditado SHA-256)
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Acepto los{' '}
                      <strong>Términos de Servicio SaaS ({legalVersions.terms_version})</strong> y sus condiciones de SLA y propiedad de datos operativos.
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedPrivacy}
                      onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Acepto el{' '}
                      <strong>Aviso de Privacidad Corporativo ({legalVersions.privacy_version})</strong> y la política Zero-Data Retention en endpoints de IA.
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedDpa}
                      onChange={(e) => setAcceptedDpa(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Acepto el{' '}
                      <strong>Acuerdo de Protección de Datos / DPA ({legalVersions.dpa_version})</strong> con resguardo privado por empresa.
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={!canSubmitSignup || submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-xs font-extrabold disabled:opacity-45 transition cursor-pointer"
                >
                  {submitting
                    ? 'Activando tu cuenta empresarial...'
                    : `Crear cuenta y comenzar Trial de ${activePlan?.trial_days || 14} días`}
                </button>
              </form>
            </Card>

            <Card className="p-5 lg:col-span-4 space-y-3 border-t-[3px] border-t-emerald-600">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Resumen del Plan Seleccionado
              </div>
              {activePlan && (
                <>
                  <div className="text-lg font-extrabold text-slate-900">
                    {activePlan.nombre_comercial}
                  </div>
                  <div className="font-mono text-3xl font-extrabold tabular-nums text-slate-950">
                    {formatCurrencyAmount(
                      computeEffectiveMonthly(activePlan) + selectedAddonsMonthly,
                      currency
                    )}
                    <span className="text-xs font-sans font-semibold text-slate-500"> / mes</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Incluye <strong>{activePlan.trial_days} días</strong> en estado{' '}
                    <strong>TRIAL</strong> sin cobro inmediato.
                  </p>
                  <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-700">
                    {(activePlan.highlights || []).map((h, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-bold text-emerald-700">✓</span>
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          </div>
        )}

        {/* RUTA /checkout */}
        {currentRoute === '/checkout' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <Card className="p-6 lg:col-span-8 border-t-[3px] border-t-[#0F4C81]">
              <form onSubmit={handleCheckoutSubmit} className="space-y-5">
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                  <BrandIcon name="checkCircle" size={18} duotone badged />
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      Pago y Activación de Suscripción ({currency})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Activación inmediata de licencias, cuotas de IA y módulos incluidos.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Plan a activar</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={selectedPlanCode}
                      onChange={(v) => setSelectedPlanCode(v)}
                      options={normalizedPricingRecords.map((p) => ({
                        value: p.plan_codigo,
                        label: p.nombre_comercial,
                      }))}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Correo fiscal / facturación *
                    </label>
                    <input
                      type="email"
                      required
                      value={billingEmail}
                      onChange={(e) => setBillingEmail(e.target.value)}
                      placeholder="finanzas@empresa.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Red de tarjeta</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={cardBrand}
                      onChange={(v) => setCardBrand(v)}
                      options={[
                        { value: 'VISA', label: 'Visa Corporativa' },
                        { value: 'MASTERCARD', label: 'Mastercard Empresarial' },
                        { value: 'AMEX', label: 'American Express' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Últimos 4 dígitos (Tokenizado) *
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      required
                      value={cardLast4}
                      onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-xs font-extrabold disabled:opacity-45 transition cursor-pointer"
                >
                  {submitting
                    ? 'Confirmando cargo y generando factura...'
                    : 'Confirmar pago y activar Workspace'}
                </button>
              </form>
            </Card>

            <Card className="p-5 lg:col-span-4 space-y-3 text-xs border-t-[3px] border-t-emerald-600">
              <h3 className="font-extrabold uppercase tracking-wider text-slate-500">
                Desglose Fiscal ({billingCycle})
              </h3>
              {activePlan && (
                <>
                  {(() => {
                    const monthly = computeEffectiveMonthly(activePlan) + selectedAddonsMonthly;
                    const subtotal = billingCycle === 'ANNUAL' ? monthly * 12 : monthly;
                    const tax = Math.round(subtotal * 0.16);
                    const total = subtotal + tax;
                    return (
                      <div className="space-y-2 pt-2">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Plan {activePlan.nombre_comercial}</span>
                          <span className="font-mono font-bold">
                            {formatCurrencyAmount(computeEffectiveMonthly(activePlan), currency)}/m
                          </span>
                        </div>
                        {selectedAddonsMonthly > 0 && (
                          <div className="flex justify-between">
                            <span className="text-slate-600">
                              Add-ons ({selectedAddonCodes.length})
                            </span>
                            <span className="font-mono font-bold">
                              +{formatCurrencyAmount(selectedAddonsMonthly, currency)}/m
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between pt-2 border-t border-slate-100">
                          <span className="text-slate-600">Subtotal</span>
                          <span className="font-mono font-semibold">
                            {formatCurrencyAmount(subtotal, currency)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">IVA / Tax (16%)</span>
                          <span className="font-mono font-semibold">
                            {formatCurrencyAmount(tax, currency)}
                          </span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-extrabold text-slate-900">
                          <span>Total a pagar</span>
                          <span className="font-mono">
                            {formatCurrencyAmount(total, currency)}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}
            </Card>
          </div>
        )}
      </main>
    </div>
  );
};
