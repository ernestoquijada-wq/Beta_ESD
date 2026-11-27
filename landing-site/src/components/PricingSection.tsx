import React, { useState } from 'react';
import { Check, ArrowRight } from 'lucide-react';
import {
  BillingCycle,
  CurrencyCode,
  PRICING_TIERS,
  buildPricingUrl,
  buildSignupUrl,
  formatMoney
} from '../config/siteConfig';

const CURRENCIES: CurrencyCode[] = ['USD', 'MXN', 'EUR'];

export const PricingSection: React.FC = () => {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');

  return (
    <section id="precios" className="border-b border-slate-200 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="mx-auto max-w-3xl text-center space-y-3">
          <span className="inline-block font-mono text-xs font-semibold uppercase tracking-wider text-[#1e40af]">
            Planes y Licenciamiento B2B
          </span>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Precios transparentes que escalan con tus plantas EPA
          </h2>
          <p className="text-base text-slate-600">
            Todos los planes incluyen <strong className="text-slate-900">14 días de prueba gratuita</strong>, soporte
            inicial de puesta en marcha y exportación normativa ANSI/ESD S20.20.
          </p>
        </div>

        {/* Multi-Currency & Billing Cycle Controls */}
        <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
          <div
            role="group"
            aria-label="Selector de moneda"
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            {CURRENCIES.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setCurrency(code)}
                className={`rounded-lg px-4 py-1.5 font-mono text-xs font-bold transition ${
                  currency === code
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {code}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Ciclo de facturación"
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => setBillingCycle('MONTHLY')}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                billingCycle === 'MONTHLY'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mensual
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('ANNUAL')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                billingCycle === 'ANNUAL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Anual</span>
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] text-emerald-700">
                -20%
              </span>
            </button>
          </div>
        </div>

        {/* 3 Plan Cards */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {PRICING_TIERS.map((tier) => {
            const baseMonthly = tier.pricesMonthly[currency];
            const effectiveMonthly =
              billingCycle === 'ANNUAL'
                ? Math.round(baseMonthly * (1 - tier.annualDiscountPct / 100))
                : baseMonthly;
            const annualBilled = effectiveMonthly * 12;

            return (
              <article
                key={tier.planCode}
                className={`landing-card-hover flex flex-col justify-between rounded-2xl border p-7 ${
                  tier.recommended
                    ? 'border-[#1e40af] bg-slate-950 text-white shadow-xl shadow-blue-950/15 ring-1 ring-[#1e40af]'
                    : 'border-slate-200 bg-white text-slate-900 shadow-xs'
                }`}
              >
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span
                        className={`font-mono text-[11px] font-semibold uppercase tracking-wider ${
                          tier.recommended ? 'text-blue-300' : 'text-slate-500'
                        }`}
                      >
                        {tier.planCode}
                      </span>
                      <h3 className="mt-1 text-xl font-extrabold">{tier.name}</h3>
                    </div>
                    {tier.recommended && (
                      <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-950">
                        Recomendado
                      </span>
                    )}
                  </div>

                  <p className={`text-sm leading-relaxed ${tier.recommended ? 'text-slate-300' : 'text-slate-600'}`}>
                    {tier.tagline}
                  </p>

                  <div className={`border-t pt-5 ${tier.recommended ? 'border-slate-800' : 'border-slate-200'}`}>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-4xl font-extrabold tracking-tight tabular-nums">
                        {formatMoney(effectiveMonthly, currency)}
                      </span>
                      <span className={`text-xs font-medium ${tier.recommended ? 'text-slate-400' : 'text-slate-500'}`}>
                        {currency} / mes
                      </span>
                    </div>
                    <p
                      className={`mt-1.5 font-mono text-[11px] ${
                        tier.recommended ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      {billingCycle === 'ANNUAL'
                        ? `Facturado anualmente (${formatMoney(annualBilled, currency)} ${currency}/año)`
                        : 'Facturación mensual flexible · 14 días gratis'}
                    </p>
                    <p className={`mt-2 text-xs font-medium ${tier.recommended ? 'text-blue-200' : 'text-[#1e40af]'}`}>
                      {tier.capacitySummary}
                    </p>
                  </div>

                  <ul className="space-y-2.5 pt-1 text-sm">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            tier.recommended ? 'text-emerald-400' : 'text-emerald-600'
                          }`}
                        />
                        <span className={tier.recommended ? 'text-slate-200' : 'text-slate-700'}>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className={`mt-8 border-t pt-6 ${tier.recommended ? 'border-slate-800' : 'border-slate-200'}`}>
                  <a
                    href={buildSignupUrl({ plan: tier.planCode, currency, cycle: billingCycle })}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
                      tier.recommended
                        ? 'bg-[#1e40af] text-white hover:bg-blue-600'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    <span>{tier.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>

        <div className="text-center">
          <a
            href={buildPricingUrl({ currency, cycle: billingCycle })}
            className="text-xs font-semibold text-[#1e40af] underline-offset-4 hover:underline"
          >
            Abrir vista dedicada de precios y comparativa (/pricing) →
          </a>
        </div>
      </div>
    </section>
  );
};
