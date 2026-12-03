import React, { useState } from 'react';
import type {
  CmsBlockDto,
  CmsLandingVersionDto,
  SaasPricingAddonDto,
  SaasPricingPlanRecordDto,
} from '../../domain/contracts/sharedDomain';
import { computeAnnualEffectiveMonthlyPrice } from '../../domain/services/CmsPricingOrchestrationService';

export interface CmsLandingRendererProps {
  version: CmsLandingVersionDto;
  pricingPlans: readonly SaasPricingPlanRecordDto[];
  addons: readonly SaasPricingAddonDto[];
  interactiveSelection?: boolean;
  selectedBlockId?: string | null;
  onSelectBlock?: (blockId: string) => void;
  onSelectPlanCta?: (planCode: string, currency: 'USD' | 'MXN', cycle: 'MONTHLY' | 'ANNUAL') => void;
  ctaBaseUrl?: string;
}

/**
 * ============================================================================
 * 🌐 SHARED CMS LANDING RENDERER (<CmsLandingRenderer />)
 * ============================================================================
 * Componente único compartido entre:
 *  - El Constructor Visual 3 Paneles (`CmsVisualStudioView`) y `/preview`
 *  - La vitrina pública (`landing-site/`)
 *  - La vista comercial `/pricing`
 * Garantiza paridad 1:1 WYSIWYG sin duplicar código ni exponer lógica del Tenant Plane.
 */
export const CmsLandingRenderer: React.FC<CmsLandingRendererProps> = ({
  version,
  pricingPlans,
  addons,
  interactiveSelection = false,
  selectedBlockId = null,
  onSelectBlock,
  onSelectPlanCta,
  ctaBaseUrl = '',
}) => {
  const [currency, setCurrency] = useState<'USD' | 'MXN'>('USD');
  const [cycle, setCycle] = useState<'MONTHLY' | 'ANNUAL'>('ANNUAL');
  const [roiPlants, setRoiPlants] = useState<number>(3);

  const tokens = version.theme_tokens;
  const primary = tokens?.primary_color || '#1e40af';
  const accent = tokens?.accent_color || '#0f766e';
  const surfaceBg = tokens?.surface_bg || '#f8fafc';
  const textColor = tokens?.text_color || '#0f172a';
  const radius = tokens?.border_radius || '12px';

  const visibleBlocks = (version.blocks || []).filter((b) => interactiveSelection || b.visible);

  const resolveHref = (raw?: string): string => {
    if (!raw) return '#pricing';
    if (raw.startsWith('#') || raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    return ctaBaseUrl ? `${ctaBaseUrl.replace(/\/+$/, '')}${raw}` : raw;
  };

  const formatMoney = (amount: number, curr: 'USD' | 'MXN'): string => {
    const sym = curr === 'MXN' ? 'MX$' : '$';
    return `${sym}${Math.round(amount).toLocaleString('en-US')} ${curr}`;
  };

  const renderBlockContent = (block: CmsBlockDto) => {
    switch (block.block_type) {
      case 'HERO':
        return (
          <section className="px-6 py-14 md:py-20" style={{ background: `linear-gradient(135deg, ${surfaceBg} 0%, #ffffff 100%)` }}>
            <div className="max-w-5xl mx-auto text-center space-y-5">
              {block.badge && (
                <span
                  className="inline-block px-3.5 py-1 rounded-full text-xs font-bold border"
                  style={{ color: primary, borderColor: `${primary}33`, backgroundColor: `${primary}10` }}
                >
                  {block.badge}
                </span>
              )}
              <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-tight" style={{ color: textColor }}>
                {block.title}
              </h1>
              <p className="text-sm md:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
                {block.subtitle}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {block.primary_cta_label && (
                  <a
                    href={resolveHref(block.primary_cta_href)}
                    onClick={(e) => {
                      if (interactiveSelection) e.preventDefault();
                    }}
                    className="px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-90"
                    style={{ backgroundColor: primary, borderRadius: radius }}
                  >
                    {block.primary_cta_label}
                  </a>
                )}
                {block.secondary_cta_label && (
                  <a
                    href={resolveHref(block.secondary_cta_href)}
                    onClick={(e) => {
                      if (interactiveSelection) e.preventDefault();
                    }}
                    className="px-6 py-3 text-sm font-bold border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                    style={{ borderRadius: radius }}
                  >
                    {block.secondary_cta_label}
                  </a>
                )}
              </div>
              {block.image_url && (
                <div className="pt-6">
                  <img
                    src={block.image_url}
                    alt={block.title}
                    className="w-full max-h-80 object-cover border border-slate-200 shadow-lg mx-auto"
                    style={{ borderRadius: radius }}
                  />
                </div>
              )}
            </div>
          </section>
        );

      case 'VALUE_PROPS':
      case 'SECURITY_COMPLIANCE':
      case 'CASE_STUDIES':
      case 'TESTIMONIALS':
        return (
          <section className="px-6 py-12 bg-white border-t border-slate-200/70">
            <div className="max-w-6xl mx-auto space-y-6">
              <div className="text-center max-w-3xl mx-auto space-y-2">
                {block.badge && (
                  <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: accent }}>
                    {block.badge}
                  </span>
                )}
                <h2 className="text-2xl md:text-3xl font-extrabold" style={{ color: textColor }}>
                  {block.title}
                </h2>
                <p className="text-sm text-slate-600">{block.subtitle}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(block.items || []).map((item) => (
                  <div
                    key={item.id}
                    className="p-5 border border-slate-200 bg-slate-50/60 space-y-2"
                    style={{ borderRadius: radius }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      {item.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                          {item.badge}
                        </span>
                      )}
                      {item.metric && (
                        <span className="font-mono text-xs font-extrabold" style={{ color: primary }}>
                          {item.metric}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                    {item.subtitle && <p className="text-xs text-slate-600 leading-relaxed">{item.subtitle}</p>}
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case 'ROI_CALCULATOR': {
        const estimatedAnnualSavingsUsd = roiPlants * 18400;
        return (
          <section className="px-6 py-12 border-t border-slate-200" style={{ backgroundColor: surfaceBg }}>
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="text-center space-y-2">
                {block.badge && (
                  <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: accent }}>
                    {block.badge}
                  </span>
                )}
                <h2 className="text-2xl md:text-3xl font-extrabold" style={{ color: textColor }}>
                  {block.title}
                </h2>
                <p className="text-sm text-slate-600 max-w-2xl mx-auto">{block.subtitle}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-white border border-slate-200 p-6" style={{ borderRadius: radius }}>
                <div className="md:col-span-6 space-y-3">
                  <label className="block text-xs font-bold text-slate-700">
                    Plantas / Sitios EPA en operación: <strong className="font-mono text-sm">{roiPlants}</strong>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={25}
                    value={roiPlants}
                    onChange={(e) => setRoiPlants(Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                  <div className="grid grid-cols-3 gap-2 pt-2">
                    {(block.items || []).map((it) => (
                      <div key={it.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-center">
                        <div className="text-base font-extrabold" style={{ color: primary }}>{it.metric}</div>
                        <div className="text-[10px] font-semibold text-slate-600">{it.title}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="md:col-span-6 rounded-xl p-5 text-white text-center space-y-1" style={{ backgroundColor: primary }}>
                  <div className="text-xs uppercase tracking-wider opacity-85 font-semibold">
                    Ahorro Anual Estimado en Auditorías y Retrabajos ESD
                  </div>
                  <div className="text-3xl md:text-4xl font-extrabold font-mono">
                    ${estimatedAnnualSavingsUsd.toLocaleString('en-US')} USD
                  </div>
                  <div className="text-xs opacity-90">
                    Payback proyectado &lt; 60 días para {roiPlants} {roiPlants === 1 ? 'planta' : 'plantas'}.
                  </div>
                </div>
              </div>
            </div>
          </section>
        );
      }

      case 'PRICING_TABLE': {
        const activePlans = pricingPlans.filter((p) => p.activo !== false);
        const activeAddons = addons.filter((a) => a.activo !== false);
        return (
          <section id="pricing" className="px-6 py-14 bg-white border-t border-slate-200">
            <div className="max-w-6xl mx-auto space-y-8">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-1.5">
                  {block.badge && (
                    <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: primary }}>
                      {block.badge}
                    </span>
                  )}
                  <h2 className="text-2xl md:text-3xl font-extrabold" style={{ color: textColor }}>
                    {block.title}
                  </h2>
                  <p className="text-sm text-slate-600 max-w-2xl">{block.subtitle}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                    {(['USD', 'MXN'] as const).map((curr) => (
                      <button
                        key={curr}
                        type="button"
                        onClick={() => setCurrency(curr)}
                        className={`px-3 py-1 rounded-md cursor-pointer ${
                          currency === curr ? 'bg-slate-900 text-white' : 'text-slate-600'
                        }`}
                      >
                        {curr}
                      </button>
                    ))}
                  </div>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setCycle('MONTHLY')}
                      className={`px-3 py-1 rounded-md cursor-pointer ${
                        cycle === 'MONTHLY' ? 'bg-slate-900 text-white' : 'text-slate-600'
                      }`}
                    >
                      Mensual
                    </button>
                    <button
                      type="button"
                      onClick={() => setCycle('ANNUAL')}
                      className={`px-3 py-1 rounded-md cursor-pointer ${
                        cycle === 'ANNUAL' ? 'bg-emerald-700 text-white' : 'text-slate-600'
                      }`}
                    >
                      Anual (Ahorra %)
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {activePlans.map((plan) => {
                  const baseMonthly = currency === 'MXN' ? plan.price_mxn_monthly : plan.price_usd_monthly;
                  const displayPrice =
                    cycle === 'ANNUAL'
                      ? computeAnnualEffectiveMonthlyPrice(baseMonthly, plan.annual_discount_pct)
                      : baseMonthly;
                  return (
                    <div
                      key={plan.plan_codigo}
                      className={`p-6 border flex flex-col justify-between gap-5 ${
                        plan.recommended ? 'border-2 shadow-lg bg-slate-50/70' : 'border-slate-200 bg-white'
                      }`}
                      style={{
                        borderRadius: radius,
                        borderColor: plan.recommended ? primary : undefined,
                      }}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-lg font-extrabold text-slate-900">{plan.nombre_comercial}</h3>
                          {(plan.badge || plan.recommended) && (
                            <span
                              className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-white"
                              style={{ backgroundColor: plan.recommended ? primary : accent }}
                            >
                              {plan.badge || 'Recomendado'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 min-h-[36px]">{plan.descripcion}</p>
                        <div className="pt-1">
                          <div className="text-3xl font-extrabold font-mono text-slate-950">
                            {formatMoney(displayPrice, currency)}
                            <span className="text-xs font-normal text-slate-500"> /mes</span>
                          </div>
                          <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                            {plan.trial_days} días gratis · {cycle === 'ANNUAL' ? `${plan.annual_discount_pct}% desc. anual aplicado` : 'Facturación mensual'}
                          </div>
                        </div>

                        <div className="rounded-lg bg-white border border-slate-200 p-2.5 text-[11px] font-mono text-slate-700 grid grid-cols-2 gap-1">
                          <span>Plantas: <strong>{plan.max_sites}</strong></span>
                          <span>Activos: <strong>{plan.max_assets.toLocaleString()}</strong></span>
                          <span>Usuarios: <strong>{plan.max_users}</strong></span>
                          <span>RTLS GW: <strong>{plan.max_rtls_gateways}</strong></span>
                          <span className="col-span-2">Cuota IA: <strong>{(plan.ai_monthly_quota / 1000).toLocaleString()}K tok/mes</strong></span>
                        </div>

                        <ul className="space-y-1.5 text-xs text-slate-700">
                          {(plan.highlights || []).map((h, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="font-bold" style={{ color: accent }}>✓</span>
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (interactiveSelection) return;
                          if (onSelectPlanCta) {
                            onSelectPlanCta(plan.plan_codigo, currency, cycle);
                          } else if (typeof window !== 'undefined') {
                            const href = resolveHref(
                              `/signup?plan=${encodeURIComponent(plan.plan_codigo)}&currency=${currency}&cycle=${cycle}`
                            );
                            window.location.href = href;
                          }
                        }}
                        className="w-full py-2.5 text-xs font-bold text-white cursor-pointer transition hover:opacity-90"
                        style={{
                          backgroundColor: plan.recommended ? primary : '#0f172a',
                          borderRadius: radius,
                        }}
                      >
                        {block.primary_cta_label || `Iniciar Trial (${plan.trial_days} días)`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {activeAddons.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <h4 className="text-sm font-extrabold text-slate-900">
                    Add-ons Enterprise Opcionales (Contratables en cualquier plan)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {activeAddons.map((ad) => (
                      <div key={ad.addon_code} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs text-slate-900">{ad.nombre}</span>
                          <span className="font-mono text-xs font-extrabold shrink-0" style={{ color: primary }}>
                            +{formatMoney(currency === 'MXN' ? ad.price_mxn_monthly : ad.price_usd_monthly, currency)}/m
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">{ad.descripcion}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        );
      }

      case 'FAQ':
        return (
          <section className="px-6 py-12 bg-white border-t border-slate-200">
            <div className="max-w-4xl mx-auto space-y-5">
              <div className="text-center space-y-1">
                {block.badge && (
                  <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: primary }}>
                    {block.badge}
                  </span>
                )}
                <h2 className="text-2xl font-extrabold" style={{ color: textColor }}>{block.title}</h2>
                <p className="text-sm text-slate-600">{block.subtitle}</p>
              </div>
              <div className="space-y-3">
                {(block.items || []).map((faq) => (
                  <div key={faq.id} className="p-4 border border-slate-200 bg-slate-50/70" style={{ borderRadius: radius }}>
                    <h3 className="text-sm font-bold text-slate-900">{faq.title}</h3>
                    <p className="text-xs text-slate-600 mt-1">{faq.subtitle}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case 'FINAL_CTA':
        return (
          <section className="px-6 py-14 text-white text-center" style={{ backgroundColor: primary }}>
            <div className="max-w-4xl mx-auto space-y-4">
              {block.badge && (
                <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
                  {block.badge}
                </span>
              )}
              <h2 className="text-2xl md:text-4xl font-extrabold">{block.title}</h2>
              <p className="text-sm md:text-base opacity-90 max-w-2xl mx-auto">{block.subtitle}</p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {block.primary_cta_label && (
                  <a
                    href={resolveHref(block.primary_cta_href)}
                    onClick={(e) => {
                      if (interactiveSelection) e.preventDefault();
                    }}
                    className="px-6 py-3 bg-white text-slate-950 text-sm font-extrabold shadow"
                    style={{ borderRadius: radius }}
                  >
                    {block.primary_cta_label}
                  </a>
                )}
                {block.secondary_cta_label && (
                  <a
                    href={resolveHref(block.secondary_cta_href)}
                    onClick={(e) => {
                      if (interactiveSelection) e.preventDefault();
                    }}
                    className="px-6 py-3 border border-white/40 text-white text-sm font-bold hover:bg-white/10"
                    style={{ borderRadius: radius }}
                  >
                    {block.secondary_cta_label}
                  </a>
                )}
              </div>
            </div>
          </section>
        );
    }
  };

  return (
    <div style={{ fontFamily: tokens?.font_family || 'Inter, system-ui, sans-serif', backgroundColor: surfaceBg, color: textColor }}>
      {visibleBlocks.map((block) => {
        const isSelected = interactiveSelection && selectedBlockId === block.block_id;
        return (
          <div
            key={block.block_id}
            onClick={() => {
              if (interactiveSelection && onSelectBlock) {
                onSelectBlock(block.block_id);
              }
            }}
            className={`relative transition ${
              interactiveSelection ? 'cursor-pointer hover:outline hover:outline-2 hover:outline-sky-500' : ''
            } ${isSelected ? 'outline outline-2 outline-indigo-600 ring-4 ring-indigo-500/20 z-10' : ''} ${
              interactiveSelection && !block.visible ? 'opacity-45 grayscale' : ''
            }`}
          >
            {interactiveSelection && (
              <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded bg-slate-900/85 text-white font-mono text-[10px] font-bold">
                {block.block_type} {!block.visible ? '· OCULTO' : ''}
              </div>
            )}
            {renderBlockContent(block)}
          </div>
        );
      })}
    </div>
  );
};
