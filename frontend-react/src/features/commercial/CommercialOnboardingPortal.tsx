import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  BillingCycle,
  CommercialPlanTier,
  SupportedCurrency,
} from '../../core/types/domain';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { getViteEnv } from '../../core/config/viteEnv';

export type CommercialRoute = '/pricing' | '/signup' | '/checkout';

export interface CommercialOnboardingPortalProps {
  currentRoute: CommercialRoute;
  onNavigateRoute: (route: CommercialRoute) => void;
  onCompleteToWorkspace: () => Promise<void> | void;
}

const CURRENCY_LABELS: Record<SupportedCurrency, { symbol: string; label: string }> = {
  USD: { symbol: '$', label: 'USD · Dólar EE.UU.' },
  MXN: { symbol: '$', label: 'MXN · Peso Mexicano' },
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

/**
 * ============================================================================
 * 🚪 SUPERFICIE COMERCIAL / ONBOARDING DESACOPLADA (/pricing, /signup, /checkout)
 * ============================================================================
 * Vive completamente separada del Tenant Plane operativo:
 *  - Selección de plan y moneda (USD, MXN, EUR) + ciclo mensual/anual.
 *  - Registro de empresa + aceptación legal Clickwrap inmutable (Términos, Privacidad, DPA).
 *  - Checkout de suscripción y redirección limpia al workspace operativo (`/`).
 */
export const CommercialOnboardingPortal: React.FC<CommercialOnboardingPortalProps> = ({
  currentRoute,
  onNavigateRoute,
  onCompleteToWorkspace,
}) => {
  const { repositories, session, entitlements, revalidateWorkspace } = useEnterpriseContext();

  const [plans, setPlans] = useState<CommercialPlanTier[]>([]);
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
      currency: (qCurrency === 'USD' || qCurrency === 'MXN' || qCurrency === 'EUR' ? qCurrency : 'USD') as SupportedCurrency,
      cycle: (qCycle === 'MONTHLY' || qCycle === 'ANNUAL' ? qCycle : 'ANNUAL') as BillingCycle,
      plan: qPlan || 'PRO_MULTI_SITE',
    };
  }, []);

  const [currency, setCurrency] = useState<SupportedCurrency>(initialQuery.currency || 'USD');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(initialQuery.cycle || 'ANNUAL');
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>(initialQuery.plan || 'PRO_MULTI_SITE');
  const [submitting, setSubmitting] = useState(false);

  // Estado de /signup
  const [companyName, setCompanyName] = useState('');
  const [adminEmail, setAdminEmail] = useState(session?.email || '');
  const [signerName, setSignerName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [acceptedDpa, setAcceptedDpa] = useState(false);

  // Estado de /checkout
  const [billingEmail, setBillingEmail] = useState(entitlements?.billing_email || session?.email || '');
  const [cardBrand, setCardBrand] = useState('VISA');
  const [cardLast4, setCardLast4] = useState('4242');

  useEffect(() => {
    let active = true;
    const apiBase = getViteEnv('VITE_AWS_API_BASE_URL', 'http://localhost:4000').replace(/\/+$/, '');

    const loadPublicCatalog = async () => {
      try {
        const resp = await fetch(`${apiBase}/v1/public/pricing-catalog`);
        if (resp.ok) {
          const data = await resp.json();
          if (active && data?.success && Array.isArray(data.plans) && data.plans.length > 0) {
            setPlans(data.plans);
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

  const activePlan = useMemo(
    () => plans.find((p) => p.plan_codigo === selectedPlanCode) || plans[1] || plans[0] || null,
    [plans, selectedPlanCode]
  );

  const computeEffectiveMonthly = (plan: CommercialPlanTier): number => {
    const base = plan.prices_monthly[currency] || plan.prices_monthly.USD;
    if (billingCycle === 'ANNUAL') {
      return Math.round(base * (1 - (plan.annual_discount_pct || 20) / 100));
    }
    return base;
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
      toast.success(`Trial de 14 días activado para ${companyName.trim()}`, {
        description: `Tenant ${res.tenant_id} provisionado en saas_control.`,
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
    <div className="min-h-screen bg-[var(--token-surface-canvas)] text-[var(--token-text-primary)]">
      {/* Cabecera comercial limpia y desacoplada del workspace */}
      <header className="h-[60px] bg-[var(--token-surface-elevated)] border-b border-[var(--token-border-subtle)] px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[var(--token-radius-md)] bg-[var(--token-brand-primary)] flex items-center justify-center text-white font-bold text-xs">
            ESD
          </div>
          <div>
            <div className="text-sm font-bold leading-tight">ESD Control Enterprise</div>
            <div className="text-[11px] text-[var(--token-text-muted)]">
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
                className={`px-3 py-1.5 rounded-md font-semibold transition ${
                  active
                    ? 'bg-[var(--token-brand-primary)] text-white'
                    : 'text-[var(--token-text-secondary)] hover:bg-[var(--token-surface-subtle)]'
                }`}
              >
                {labels[route]}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onCompleteToWorkspace()}
            className="ml-2 px-3 py-1.5 rounded-md border border-[var(--token-border-strong)] text-[var(--token-text-primary)] font-semibold hover:bg-[var(--token-surface-subtle)] transition"
          >
            Ir al Workspace
          </button>
        </nav>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        {/* Controles globales Multi-Moneda + Ciclo de Facturación */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              {currentRoute === '/pricing' && 'Planes ANSI/ESD S20.20 escalables por planta'}
              {currentRoute === '/signup' && 'Activa tu prueba empresarial de 14 días (TRIAL)'}
              {currentRoute === '/checkout' && 'Activación de suscripción y facturación'}
            </h1>
            <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
              Facturación multi-moneda en USD, MXN y EUR con aprovisionamiento aislado en saas_control.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-36">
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

            <div className="inline-flex rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-elevated)] p-0.5 text-xs">
              {(['MONTHLY', 'ANNUAL'] as BillingCycle[]).map((cycle) => (
                <button
                  key={cycle}
                  type="button"
                  onClick={() => setBillingCycle(cycle)}
                  className={`px-2.5 py-1 rounded font-semibold transition ${
                    billingCycle === cycle
                      ? 'bg-[var(--token-brand-primary)] text-white'
                      : 'text-[var(--token-text-secondary)]'
                  }`}
                >
                  {cycle === 'MONTHLY' ? 'Mensual' : 'Anual (-20%)'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* RUTA /pricing */}
        {currentRoute === '/pricing' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans.map((plan) => {
              const monthlyPrice = computeEffectiveMonthly(plan);
              const isSelected = plan.plan_codigo === selectedPlanCode;
              return (
                <Card
                  key={plan.plan_codigo}
                  className={`p-5 flex flex-col justify-between gap-4 border ${
                    plan.recommended || isSelected
                      ? 'border-[var(--token-brand-primary)] ring-1 ring-[var(--token-brand-primary)]'
                      : ''
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold">{plan.nombre_comercial}</h2>
                      {plan.recommended && (
                        <span className="px-2 py-0.5 rounded bg-[var(--token-brand-tint)] text-[var(--token-brand-primary)] text-[10px] font-bold uppercase">
                          Recomendado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--token-text-muted)]">{plan.descripcion}</p>
                    <div className="pt-1">
                      <span className="text-2xl font-bold tabular-nums">
                        {formatCurrencyAmount(monthlyPrice, currency)}
                      </span>
                      <span className="text-xs text-[var(--token-text-muted)]"> / mes</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-[var(--token-text-secondary)] pt-2 border-t border-[var(--token-border-subtle)]">
                      <li>• Hasta {plan.max_sites} plantas (Sites)</li>
                      <li>• Hasta {plan.max_users} usuarios RBAC/SSO</li>
                      <li>• {plan.ai_monthly_quota.toLocaleString()} consultas IA / mes</li>
                      <li>• {plan.trial_days} días de prueba gratuita (TRIAL)</li>
                    </ul>
                  </div>

                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlanCode(plan.plan_codigo);
                        onNavigateRoute('/signup');
                      }}
                      className="w-full py-2 px-3 rounded-md bg-[var(--token-brand-primary)] text-white text-xs font-semibold hover:opacity-95 transition"
                    >
                      Iniciar Trial 14 días
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlanCode(plan.plan_codigo);
                        onNavigateRoute('/checkout');
                      }}
                      className="w-full py-1.5 px-3 rounded-md border border-[var(--token-border-subtle)] text-xs font-semibold text-[var(--token-text-secondary)] hover:bg-[var(--token-surface-subtle)] transition"
                    >
                      Contratar directo
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* RUTA /signup */}
        {currentRoute === '/signup' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card className="p-5 lg:col-span-2">
              <form onSubmit={handleSignupSubmit} className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
                  <BrandIcon name="shield" size={16} className="text-[var(--token-brand-primary)]" />
                  <h2 className="text-sm font-bold">Alta de Organización + Clickwrap Legal</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Razón social / Empresa</label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Ej. Plexus Manufactura S.A."
                      className="w-full px-3 py-2 rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-canvas)] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Correo del Client Admin</label>
                    <input
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@empresa.com"
                      className="w-full px-3 py-2 rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-canvas)] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Nombre del firmante autorizado</label>
                    <input
                      type="text"
                      required
                      value={signerName}
                      onChange={(e) => setSignerName(e.target.value)}
                      placeholder="Nombre completo del representante"
                      className="w-full px-3 py-2 rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-canvas)] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Plan seleccionado</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={selectedPlanCode}
                      onChange={(v) => setSelectedPlanCode(v)}
                      options={plans.map((p) => ({
                        value: p.plan_codigo,
                        label: p.nombre_comercial,
                        meta: `${formatCurrencyAmount(computeEffectiveMonthly(p), currency)}/mes`,
                      }))}
                    />
                  </div>
                </div>

                {/* Clickwrap legal explícito e inmutable */}
                <div className="p-3.5 rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-canvas)] space-y-2.5 text-xs">
                  <div className="font-bold text-[var(--token-text-primary)]">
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
                      Acepto los <strong>Términos de Servicio SaaS ({legalVersions.terms_version})</strong> y sus condiciones de SLA y propiedad de datos operativos.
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
                      Acepto el <strong>Aviso de Privacidad Corporativo ({legalVersions.privacy_version})</strong> y la política Zero-Data Retention en endpoints de IA.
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
                      Acepto el <strong>Data Processing Addendum / DPA ({legalVersions.dpa_version})</strong> para tratamiento aislado multi-tenant.
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={!canSubmitSignup || submitting}
                  className="w-full py-2.5 px-4 rounded-md bg-[var(--token-brand-primary)] text-white text-xs font-bold disabled:opacity-45 hover:opacity-95 transition"
                >
                  {submitting ? 'Aprovisionando Tenant en saas_control...' : 'Crear cuenta y comenzar Trial de 14 días'}
                </button>
              </form>
            </Card>

            <Card className="p-5 space-y-3 h-fit">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-muted)]">
                Resumen del Plan
              </h3>
              {activePlan && (
                <>
                  <div className="text-base font-bold">{activePlan.nombre_comercial}</div>
                  <div className="text-2xl font-bold tabular-nums">
                    {formatCurrencyAmount(computeEffectiveMonthly(activePlan), currency)}
                    <span className="text-xs font-normal text-[var(--token-text-muted)]"> / mes</span>
                  </div>
                  <p className="text-xs text-[var(--token-text-secondary)]">
                    Incluye {activePlan.trial_days} días en estado <strong>TRIAL</strong> sin cobro inmediato. Al finalizar podrás activar el plan en Checkout.
                  </p>
                </>
              )}
            </Card>
          </div>
        )}

        {/* RUTA /checkout */}
        {currentRoute === '/checkout' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card className="p-5 lg:col-span-2">
              <form onSubmit={handleCheckoutSubmit} className="space-y-4">
                <h2 className="text-sm font-bold pb-2 border-b border-[var(--token-border-subtle)]">
                  Pago y Activación de Suscripción ({currency})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Plan a activar</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={selectedPlanCode}
                      onChange={(v) => setSelectedPlanCode(v)}
                      options={plans.map((p) => ({ value: p.plan_codigo, label: p.nombre_comercial }))}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Correo fiscal / facturación</label>
                    <input
                      type="email"
                      required
                      value={billingEmail}
                      onChange={(e) => setBillingEmail(e.target.value)}
                      placeholder="finanzas@empresa.com"
                      className="w-full px-3 py-2 rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-canvas)]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Red de tarjeta</label>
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
                    <label className="block font-semibold mb-1">Últimos 4 dígitos (Tokenizado)</label>
                    <input
                      type="text"
                      maxLength={4}
                      required
                      value={cardLast4}
                      onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-3 py-2 rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-canvas)] font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-md bg-[var(--token-brand-primary)] text-white text-xs font-bold disabled:opacity-45 hover:opacity-95 transition"
                >
                  {submitting ? 'Confirmando cargo y generando factura...' : 'Confirmar pago y activar Workspace'}
                </button>
              </form>
            </Card>

            <Card className="p-5 space-y-2.5 h-fit text-xs">
              <h3 className="font-bold uppercase tracking-wider text-[var(--token-text-muted)]">
                Desglose Fiscal ({billingCycle})
              </h3>
              {activePlan && (
                <>
                  {(() => {
                    const monthly = computeEffectiveMonthly(activePlan);
                    const subtotal = billingCycle === 'ANNUAL' ? monthly * 12 : monthly;
                    const tax = Math.round(subtotal * 0.16);
                    const total = subtotal + tax;
                    return (
                      <div className="space-y-1.5 pt-2">
                        <div className="flex justify-between">
                          <span className="text-[var(--token-text-secondary)]">Subtotal</span>
                          <span className="font-mono font-semibold">{formatCurrencyAmount(subtotal, currency)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[var(--token-text-secondary)]">IVA / Tax (16%)</span>
                          <span className="font-mono font-semibold">{formatCurrencyAmount(tax, currency)}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-[var(--token-border-subtle)] text-sm font-bold">
                          <span>Total a pagar</span>
                          <span className="font-mono">{formatCurrencyAmount(total, currency)}</span>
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
