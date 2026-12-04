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
  onSelectPlanCta?: (planCode: string, currency: 'USD' | 'MXN' | 'EUR', cycle: 'MONTHLY' | 'ANNUAL') => void;
  ctaBaseUrl?: string;
}

export interface SharedPricingGridProps {
  plans: readonly SaasPricingPlanRecordDto[];
  addons?: readonly SaasPricingAddonDto[];
  currency: 'USD' | 'MXN' | 'EUR';
  cycle: 'MONTHLY' | 'ANNUAL';
  primaryColor?: string;
  accentColor?: string;
  borderRadius?: string;
  selectedPlanCode?: string;
  primaryCtaLabel?: string;
  secondaryCtaLabel?: string;
  onSelectPrimary?: (plan: SaasPricingPlanRecordDto) => void;
  onSelectSecondary?: (plan: SaasPricingPlanRecordDto) => void;
}

type SimScenario = 'NOMINAL' | 'SMT_FAIL' | 'RTLS_ALERT';

function formatMoneyAmount(amount: number, curr: 'USD' | 'MXN' | 'EUR'): string {
  const sym = curr === 'EUR' ? '€' : curr === 'MXN' ? 'MX$' : '$';
  return `${sym}${Math.round(amount).toLocaleString('en-US')}`;
}

function getPlanMonthlyBase(plan: SaasPricingPlanRecordDto, curr: 'USD' | 'MXN' | 'EUR'): number {
  if (curr === 'MXN') return plan.price_mxn_monthly;
  if (curr === 'EUR') return plan.price_eur_monthly || Math.round(plan.price_usd_monthly * 0.92);
  return plan.price_usd_monthly;
}

/**
 * ============================================================================
 * TABLA COMPARATIVA DE PLANES ELEVADA (QUANTAL + NAVSAV) — COMPARTIDA 1:1
 * ============================================================================
 * Reutilizada por <CmsLandingRenderer />, landing-site/, CmsVisualStudioView y /pricing
 * para garantizar paridad visual 100% sin duplicar código.
 */
export const SharedPricingGrid: React.FC<SharedPricingGridProps> = ({
  plans,
  addons = [],
  currency,
  cycle,
  primaryColor = '#0F4C81',
  accentColor = '#059669',
  borderRadius = '14px',
  selectedPlanCode,
  primaryCtaLabel,
  secondaryCtaLabel,
  onSelectPrimary,
  onSelectSecondary,
}) => {
  const activePlans = plans.filter((p) => p.activo !== false);
  const activeAddons = addons.filter((a) => a.activo !== false);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {activePlans.map((plan) => {
          const baseMonthly = getPlanMonthlyBase(plan, currency);
          const discountPct = plan.annual_discount_pct || 18;
          const displayPrice =
            cycle === 'ANNUAL'
              ? computeAnnualEffectiveMonthlyPrice(baseMonthly, discountPct)
              : baseMonthly;
          const isFeatured = Boolean(plan.recommended);
          const isSelected = selectedPlanCode === plan.plan_codigo;

          return (
            <div
              key={plan.plan_codigo}
              className={`p-6 border flex flex-col justify-between gap-6 transition-all duration-200 ${
                isFeatured
                  ? 'border-2 bg-white shadow-xl lg:-translate-y-1.5 relative'
                  : isSelected
                    ? 'border-2 bg-white shadow-md'
                    : 'border-slate-200 bg-white shadow-sm hover:shadow-md hover:border-slate-300'
              }`}
              style={{
                borderRadius,
                borderColor: isFeatured || isSelected ? primaryColor : undefined,
              }}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                    {plan.nombre_comercial}
                  </h3>
                  {(plan.badge || isFeatured) && (
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white shrink-0"
                      style={{ backgroundColor: isFeatured ? primaryColor : accentColor }}
                    >
                      {plan.badge || 'Más Elegido'}
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed min-h-[36px]">
                  {plan.descripcion}
                </p>

                <div className="pt-1 pb-3 border-b border-slate-100">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl md:text-4xl font-extrabold font-mono tabular-nums tracking-tight text-slate-950">
                      {formatMoneyAmount(displayPrice, currency)}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {currency} / mes
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold mt-1" style={{ color: accentColor }}>
                    {plan.trial_days} días de prueba gratis ·{' '}
                    {cycle === 'ANNUAL'
                      ? `-${discountPct}% facturación anual`
                      : 'Facturación mensual flexible'}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/90 p-3 text-[11px] font-mono text-slate-700 grid grid-cols-2 gap-x-3 gap-y-1.5 tabular-nums">
                  <span>
                    Plantas: <strong className="text-slate-900">{plan.max_sites || 'Ilim.'}</strong>
                  </span>
                  <span>
                    Activos:{' '}
                    <strong className="text-slate-900">
                      {plan.max_assets ? plan.max_assets.toLocaleString('en-US') : 'Ilim.'}
                    </strong>
                  </span>
                  <span>
                    Usuarios: <strong className="text-slate-900">{plan.max_users || 'Ilim.'}</strong>
                  </span>
                  <span>
                    RTLS GW: <strong className="text-slate-900">{plan.max_rtls_gateways}</strong>
                  </span>
                  <span className="col-span-2 pt-1 border-t border-slate-200/80">
                    Cuota IA:{' '}
                    <strong className="text-slate-900">
                      {(plan.ai_monthly_quota / 1000).toLocaleString('en-US')}K tok/mes
                    </strong>
                  </span>
                </div>

                <ul className="space-y-2 text-xs text-slate-700">
                  {(plan.highlights || []).map((h, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="font-extrabold mt-0.5 shrink-0" style={{ color: accentColor }}>
                        ✓
                      </span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() => onSelectPrimary?.(plan)}
                  className="w-full py-2.5 px-4 text-xs font-extrabold text-white cursor-pointer transition hover:opacity-95 shadow-sm"
                  style={{
                    backgroundColor: isFeatured ? primaryColor : '#0f172a',
                    borderRadius: '10px',
                  }}
                >
                  {primaryCtaLabel || `Activar Prueba (${plan.trial_days} días)`}
                </button>
                {secondaryCtaLabel && onSelectSecondary && (
                  <button
                    type="button"
                    onClick={() => onSelectSecondary(plan)}
                    className="w-full py-2 px-4 text-xs font-bold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer transition"
                    style={{ borderRadius: '10px' }}
                  >
                    {secondaryCtaLabel}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {activeAddons.length > 0 && (
        <div className="pt-6 border-t border-slate-200 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h4 className="text-sm font-extrabold text-slate-900">
              Add-ons Enterprise Opcionales (Contratables en cualquier plan)
            </h4>
            <span className="font-mono text-[11px] font-bold text-slate-500">
              Activación instantánea vía Orquestador de Módulos
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {activeAddons.map((ad) => {
              const adPrice =
                currency === 'MXN'
                  ? ad.price_mxn_monthly
                  : currency === 'EUR'
                    ? Math.round(ad.price_usd_monthly * 0.92)
                    : ad.price_usd_monthly;
              return (
                <div
                  key={ad.addon_code}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:shadow-sm transition space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-slate-900">{ad.nombre}</span>
                    <span
                      className="font-mono text-xs font-extrabold tabular-nums shrink-0"
                      style={{ color: primaryColor }}
                    >
                      +{formatMoneyAmount(adPrice, currency)}/m
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{ad.descripcion}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * ============================================================================
 * SHARED CMS LANDING RENDERER (<CmsLandingRenderer />) — QUANTAL + NAVSAV
 * ============================================================================
 * Componente único compartido entre:
 *  - El Constructor Visual 3 Paneles (`CmsVisualStudioView`) y `/preview`
 *  - La vitrina pública (`landing-site/`)
 *  - La vista comercial `/pricing` (vía `SharedPricingGrid`)
 * Garantiza paridad 1:1 WYSIWYG Full-Bleed con Simulador 10s, ROI Dual-Slider
 * y Tabla Comparativa Elevada sin duplicar código ni exponer lógica del Tenant Plane.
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
  const [currency, setCurrency] = useState<'USD' | 'MXN' | 'EUR'>('USD');
  const [cycle, setCycle] = useState<'MONTHLY' | 'ANNUAL'>('ANNUAL');

  // Simulador interactivo en vivo ("Pruébalo en 10 segundos")
  const [simScenario, setSimScenario] = useState<SimScenario>('NOMINAL');

  // Calculadora ROI interactiva (Plantas + Auditores)
  const [roiPlants, setRoiPlants] = useState<number>(3);
  const [roiAuditors, setRoiAuditors] = useState<number>(12);

  const tokens = version.theme_tokens;
  const primary = tokens?.primary_color || '#0F4C81';
  const accent = tokens?.accent_color || '#059669';
  const surfaceBg = tokens?.surface_bg || '#f8fafc';
  const textColor = tokens?.text_color || '#0f172a';
  const radius = tokens?.border_radius || '14px';

  const visibleBlocks = (version.blocks || []).filter((b) => interactiveSelection || b.visible);

  const resolveHref = (raw?: string): string => {
    if (!raw) return '#pricing';
    if (raw.startsWith('#') || raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    return ctaBaseUrl ? `${ctaBaseUrl.replace(/\/+$/, '')}${raw}` : raw;
  };

  // Estado derivado del Simulador 10s
  const simState =
    simScenario === 'SMT_FAIL'
      ? {
          badgeLabel: 'CAPA-SIM-109 Abierto',
          badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
          dotClass: 'bg-rose-600',
          compliance: '94.1%',
          complianceTone: 'text-rose-700',
          capas: '2',
          rtls: '12 / 12',
          rtlsTone: 'text-emerald-700',
          smt4Tone: 'bg-rose-50 border-rose-300 text-rose-900 scale-[1.03] ring-2 ring-rose-500/20',
          smt4Reading: '2.4e10 Ω !',
          portalTone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
          portalReading: 'RFID OK',
          feedLead: 'Acción Automática (0.4s):',
          feedLeadClass: 'text-rose-700',
          feedBody:
            'Estación SMT-04 bloqueada en kiosco, Work Item CAPA-SIM-109 creado y SOP-EPA-014 §3.2 adjuntado para el técnico de turno.',
        }
      : simScenario === 'RTLS_ALERT'
        ? {
            badgeLabel: 'Alerta Geocerca RTLS',
            badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
            dotClass: 'bg-amber-500',
            compliance: '95.8%',
            complianceTone: 'text-amber-800',
            capas: '2',
            rtls: '11 / 12',
            rtlsTone: 'text-amber-800',
            smt4Tone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
            smt4Reading: '3.9e7 Ω',
            portalTone:
              'bg-amber-50 border-amber-300 text-amber-950 scale-[1.03] ring-2 ring-amber-500/25',
            portalReading: 'CRUCE !',
            feedLead: 'Interlock RTLS Zebra FX9600:',
            feedLeadClass: 'text-amber-800',
            feedBody:
              'Equipo sin calibración detectado cruzando Portal-01. Ticket CAPA-RTLS-204 generado y alerta enviada al Supervisor T1.',
          }
        : {
            badgeLabel: 'Planta Nominal',
            badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
            dotClass: 'bg-emerald-500',
            compliance: '98.2%',
            complianceTone: 'text-emerald-700',
            capas: '1',
            rtls: '12 / 12',
            rtlsTone: 'text-emerald-700',
            smt4Tone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
            smt4Reading: '3.9e7 Ω',
            portalTone: 'bg-emerald-50 border-emerald-200 text-emerald-900',
            portalReading: 'RFID OK',
            feedLead: 'Estado Nominal:',
            feedLeadClass: 'text-emerald-700',
            feedBody:
              'Todas las estaciones SMT y portales RFID reportan dentro de rango ANSI/ESD S20.20.',
          };

  const renderBlockContent = (block: CmsBlockDto) => {
    switch (block.block_type) {
      case 'HERO':
        return (
          <section
            id="simulador"
            className="relative overflow-hidden bg-[#0b1628] text-slate-100 px-5 sm:px-8 lg:px-12 py-12 lg:py-16"
          >
            {/* Retícula industrial animada estilo Quantal */}
            <div className="cms-quantal-grid pointer-events-none absolute inset-0" aria-hidden="true" />

            <div className="relative z-10 w-full max-w-[1600px] mx-auto grid grid-cols-1 xl:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Columna Izquierda: Propuesta de Valor + CTAs + Confianza */}
              <div className="xl:col-span-6 space-y-5">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-400/15 border border-sky-400/35 text-sky-200 text-xs font-bold">
                  <span className="cms-pulse-dot w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span>
                    {block.badge ||
                      'Nueva Generación · ANSI/ESD S20.20 + RTLS IoT + Orquestador No-Code'}
                  </span>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.08] text-white">
                  {block.title}
                </h1>

                <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                  {block.subtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {block.primary_cta_label && (
                    <a
                      href={resolveHref(block.primary_cta_href)}
                      onClick={(e) => {
                        if (interactiveSelection) e.preventDefault();
                      }}
                      className="px-6 py-3 text-sm font-extrabold text-white shadow-lg transition hover:opacity-95"
                      style={{ backgroundColor: '#0078D4', borderRadius: '10px' }}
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
                      className="px-5 py-3 text-sm font-bold border border-white/25 bg-white/10 text-white hover:bg-white/15 transition"
                      style={{ borderRadius: '10px' }}
                    >
                      {block.secondary_cta_label}
                    </a>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-700/70 max-w-xl">
                  <div>
                    <div className="font-mono text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                      99.95%
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Disponibilidad Multi-Planta
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-xl sm:text-2xl font-extrabold text-sky-400">
                      FORCE RLS
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Aislamiento por Empresa
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-xl sm:text-2xl font-extrabold text-emerald-400 tabular-nums">
                      -64%
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Tiempo en Auditorías</div>
                  </div>
                </div>
              </div>

              {/* Columna Derecha: Simulador Interactivo en Vivo ("Pruébalo en 10 segundos") */}
              <div className="xl:col-span-6">
                <div
                  className="bg-white text-slate-900 border border-slate-400/35 shadow-2xl overflow-hidden"
                  style={{ borderRadius: radius }}
                  onClick={(e) => {
                    if (interactiveSelection) e.stopPropagation();
                  }}
                >
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs sm:text-sm font-extrabold text-slate-900">
                        Pruébalo en 10 segundos · Simulador de Planta en Vivo
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Dispara un evento real y observa la respuesta automática de la plataforma.
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[10px] font-extrabold ${simState.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${simState.dotClass}`} />
                      {simState.badgeLabel}
                    </span>
                  </div>

                  {/* Controles del Simulador */}
                  <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSimScenario('SMT_FAIL')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer transition"
                    >
                      Simular Falla en Mesa SMT-04
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimScenario('RTLS_ALERT')}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer transition"
                    >
                      Simular Cruce RTLS sin Calibración
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimScenario('NOMINAL')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer transition"
                    >
                      Restablecer
                    </button>
                  </div>

                  {/* Telemetría + Estaciones en Vivo */}
                  <div className="p-4 bg-slate-50 space-y-3">
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                        <div className="text-[10px] font-bold text-slate-500">Cumplimiento EPA</div>
                        <div
                          className={`font-mono text-xl font-extrabold tabular-nums mt-0.5 ${simState.complianceTone}`}
                        >
                          {simState.compliance}
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                        <div className="text-[10px] font-bold text-slate-500">
                          Tickets CAPA Activos
                        </div>
                        <div className="font-mono text-xl font-extrabold tabular-nums text-[#0F4C81] mt-0.5">
                          {simState.capas}
                        </div>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                        <div className="text-[10px] font-bold text-slate-500">Geocercas RTLS</div>
                        <div
                          className={`font-mono text-xl font-extrabold tabular-nums mt-0.5 ${simState.rtlsTone}`}
                        >
                          {simState.rtls}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="px-2.5 py-2.5 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-900 text-center">
                        <div className="font-mono text-[11px] font-extrabold">SMT-01</div>
                        <div className="font-mono text-[10px] mt-0.5">4.2e7 Ω</div>
                      </div>
                      <div
                        className={`px-2.5 py-2.5 rounded-xl border text-center transition-all duration-200 ${simState.smt4Tone}`}
                      >
                        <div className="font-mono text-[11px] font-extrabold">SMT-04</div>
                        <div className="font-mono text-[10px] font-bold mt-0.5">
                          {simState.smt4Reading}
                        </div>
                      </div>
                      <div className="px-2.5 py-2.5 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-900 text-center">
                        <div className="font-mono text-[11px] font-extrabold">ENS-02</div>
                        <div className="font-mono text-[10px] mt-0.5">5.1e7 Ω</div>
                      </div>
                      <div
                        className={`px-2.5 py-2.5 rounded-xl border text-center transition-all duration-200 ${simState.portalTone}`}
                      >
                        <div className="font-mono text-[11px] font-extrabold">PORTAL-01</div>
                        <div className="font-mono text-[10px] font-bold mt-0.5">
                          {simState.portalReading}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                      <strong className={simState.feedLeadClass}>{simState.feedLead}</strong>{' '}
                      {simState.feedBody}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {block.image_url && (
              <div className="relative z-10 w-full max-w-[1600px] mx-auto pt-8">
                <img
                  src={block.image_url}
                  alt={block.title}
                  className="w-full max-h-80 object-cover border border-slate-700 shadow-2xl mx-auto"
                  style={{ borderRadius: radius }}
                />
              </div>
            )}
          </section>
        );

      case 'VALUE_PROPS':
      case 'SECURITY_COMPLIANCE':
      case 'CASE_STUDIES':
      case 'TESTIMONIALS': {
        const sectionId =
          block.block_type === 'VALUE_PROPS'
            ? 'beneficios'
            : block.block_type === 'SECURITY_COMPLIANCE'
              ? 'seguridad'
              : block.block_type === 'CASE_STUDIES'
                ? 'plataforma'
                : undefined;
        return (
          <section
            id={sectionId}
            className="px-5 sm:px-8 lg:px-12 py-12 lg:py-16 bg-white border-t border-slate-200/80"
          >
            <div className="w-full max-w-[1600px] mx-auto space-y-8">
              <div className="max-w-3xl space-y-2">
                {block.badge && (
                  <span
                    className="inline-block text-xs font-extrabold uppercase tracking-wider"
                    style={{ color: accent }}
                  >
                    {block.badge}
                  </span>
                )}
                <h2
                  className="text-2xl md:text-3xl font-extrabold tracking-tight"
                  style={{ color: textColor }}
                >
                  {block.title}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">{block.subtitle}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                {(block.items || []).map((item) => (
                  <div
                    key={item.id}
                    className="p-5 border border-slate-200 border-t-[3px] bg-slate-50/50 hover:bg-white hover:shadow-md hover:-translate-y-0.5 transition-all space-y-2.5"
                    style={{ borderRadius: radius, borderTopColor: primary }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      {item.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                          {item.badge}
                        </span>
                      )}
                      {item.metric && (
                        <span
                          className="font-mono text-xs font-extrabold tabular-nums"
                          style={{ color: primary }}
                        >
                          {item.metric}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900">{item.title}</h3>
                    {item.subtitle && (
                      <p className="text-xs text-slate-600 leading-relaxed">{item.subtitle}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case 'ROI_CALCULATOR': {
        const hoursSaved = Math.round(roiAuditors * 144);
        const laborSavings = hoursSaved * 28;
        const scrapSavings = roiPlants * 10000;
        const totalAnnualUsd = laborSavings + scrapSavings;
        const annualSub = roiPlants <= 1 ? 149 * 12 : roiPlants <= 5 ? 399 * 12 : 990 * 12;
        const paybackMonths = Math.max(0.4, (annualSub / Math.max(1, totalAnnualUsd)) * 12).toFixed(1);

        return (
          <section
            id="roi"
            className="px-5 sm:px-8 lg:px-12 py-12 lg:py-16 border-t border-slate-200"
            style={{ backgroundColor: surfaceBg }}
          >
            <div className="w-full max-w-[1600px] mx-auto space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                {/* Controles Deslizantes: Plantas + Auditores */}
                <div className="lg:col-span-5 space-y-5">
                  <div className="space-y-1.5">
                    {block.badge && (
                      <span
                        className="text-xs font-extrabold uppercase tracking-wider"
                        style={{ color: accent }}
                      >
                        {block.badge}
                      </span>
                    )}
                    <h2
                      className="text-2xl md:text-3xl font-extrabold tracking-tight"
                      style={{ color: textColor }}
                    >
                      {block.title}
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">{block.subtitle}</p>
                  </div>

                  <div
                    className="p-5 bg-white border border-slate-200 shadow-sm space-y-5"
                    style={{ borderRadius: radius }}
                    onClick={(e) => {
                      if (interactiveSelection) e.stopPropagation();
                    }}
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-2">
                        <label htmlFor="cms-roi-plants">Plantas Industriales</label>
                        <span className="font-mono font-extrabold" style={{ color: primary }}>
                          {roiPlants} {roiPlants === 1 ? 'planta' : 'plantas'}
                        </span>
                      </div>
                      <input
                        id="cms-roi-plants"
                        type="range"
                        min={1}
                        max={25}
                        value={roiPlants}
                        onChange={(e) => setRoiPlants(Number(e.target.value))}
                        className="w-full accent-[#0078D4] cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-2">
                        <label htmlFor="cms-roi-auditors">Auditores e Ingenieros de Calidad</label>
                        <span className="font-mono font-extrabold" style={{ color: primary }}>
                          {roiAuditors} personas
                        </span>
                      </div>
                      <input
                        id="cms-roi-auditors"
                        type="range"
                        min={2}
                        max={80}
                        value={roiAuditors}
                        onChange={(e) => setRoiAuditors(Number(e.target.value))}
                        className="w-full accent-[#0078D4] cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                {/* 4 Tarjetas de Impacto Financiero Tabulares */}
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div
                    className="p-5 text-white shadow-md flex flex-col justify-between"
                    style={{ backgroundColor: primary, borderRadius: radius }}
                  >
                    <div className="text-xs font-semibold text-sky-100">
                      Ahorro Total Estimado / Año
                    </div>
                    <div className="font-mono text-3xl sm:text-4xl font-extrabold tabular-nums mt-2">
                      ${totalAnnualUsd.toLocaleString('en-US')}
                    </div>
                    <div className="text-xs text-sky-100/90 mt-1.5">
                      USD combinando horas de auditoría + reducción de merma ESD
                    </div>
                  </div>

                  <div
                    className="p-5 bg-white border border-slate-200 shadow-sm flex flex-col justify-between"
                    style={{ borderRadius: radius }}
                  >
                    <div className="text-xs font-semibold text-slate-500">
                      Retorno de Inversión (Payback)
                    </div>
                    <div className="font-mono text-3xl sm:text-4xl font-extrabold tabular-nums text-emerald-700 mt-2">
                      {paybackMonths} meses
                    </div>
                    <div className="text-xs text-slate-500 mt-1.5">
                      Calculado sobre suscripción multi-planta
                    </div>
                  </div>

                  <div
                    className="p-5 bg-white border border-slate-200 shadow-sm flex flex-col justify-between"
                    style={{ borderRadius: radius }}
                  >
                    <div className="text-xs font-semibold text-slate-500">
                      Horas de Auditoría Recuperadas
                    </div>
                    <div
                      className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums mt-2"
                      style={{ color: primary }}
                    >
                      {hoursSaved.toLocaleString('en-US')} hrs/año
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Al eliminar hojas de cálculo y captura manual
                    </div>
                  </div>

                  <div
                    className="p-5 bg-white border border-slate-200 shadow-sm flex flex-col justify-between"
                    style={{ borderRadius: radius }}
                  >
                    <div className="text-xs font-semibold text-slate-500">
                      Reducción de Merma / Retrabajo
                    </div>
                    <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-amber-700 mt-2">
                      ${scrapSavings.toLocaleString('en-US')} / año
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Alertas predictivas RUL y cierre CAPA acelerado
                    </div>
                  </div>
                </div>
              </div>

              {(block.items || []).length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                  {(block.items || []).map((it) => (
                    <div
                      key={it.id}
                      className="px-4 py-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-extrabold text-slate-900">{it.title}</div>
                        {it.subtitle && <div className="text-[11px] text-slate-500">{it.subtitle}</div>}
                      </div>
                      <div
                        className="font-mono text-base font-extrabold tabular-nums shrink-0"
                        style={{ color: primary }}
                      >
                        {it.metric}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      }

      case 'PRICING_TABLE':
        return (
          <section
            id="pricing"
            className="px-5 sm:px-8 lg:px-12 py-14 lg:py-16 bg-white border-t border-slate-200"
          >
            <span id="precios" className="sr-only" />
            <div className="w-full max-w-[1600px] mx-auto space-y-8">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="space-y-1.5">
                  {block.badge && (
                    <span
                      className="text-xs font-extrabold uppercase tracking-wider"
                      style={{ color: primary }}
                    >
                      {block.badge}
                    </span>
                  )}
                  <h2
                    className="text-2xl md:text-3xl font-extrabold tracking-tight"
                    style={{ color: textColor }}
                  >
                    {block.title}
                  </h2>
                  <p className="text-sm text-slate-600 max-w-2xl">{block.subtitle}</p>
                </div>

                {/* Conmutadores Mensual/Anual (-18%) y USD/MXN */}
                <div
                  className="flex flex-wrap items-center gap-2.5 text-xs font-bold"
                  onClick={(e) => {
                    if (interactiveSelection) e.stopPropagation();
                  }}
                >
                  <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setCycle('MONTHLY')}
                      className={`px-3.5 py-1.5 rounded-lg cursor-pointer transition ${
                        cycle === 'MONTHLY'
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Mensual
                    </button>
                    <button
                      type="button"
                      onClick={() => setCycle('ANNUAL')}
                      className={`px-3.5 py-1.5 rounded-lg cursor-pointer transition ${
                        cycle === 'ANNUAL'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Anual (-{Math.max(...pricingPlans.map((p) => p.annual_discount_pct || 20), 18)}%)
                    </button>
                  </div>

                  <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                    {(['USD', 'MXN', 'EUR'] as const).map((curr) => (
                      <button
                        key={curr}
                        type="button"
                        onClick={() => setCurrency(curr)}
                        className={`px-3.5 py-1.5 rounded-lg cursor-pointer transition ${
                          currency === curr
                            ? 'bg-slate-900 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {curr}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <SharedPricingGrid
                plans={pricingPlans}
                addons={addons}
                currency={currency}
                cycle={cycle}
                primaryColor={primary}
                accentColor={accent}
                borderRadius={radius}
                primaryCtaLabel={block.primary_cta_label}
                onSelectPrimary={(plan) => {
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
              />
            </div>
          </section>
        );

      case 'FAQ':
        return (
          <section className="px-5 sm:px-8 lg:px-12 py-12 bg-white border-t border-slate-200">
            <div className="w-full max-w-5xl mx-auto space-y-6">
              <div className="text-center space-y-1.5">
                {block.badge && (
                  <span
                    className="text-xs font-extrabold uppercase tracking-wider"
                    style={{ color: primary }}
                  >
                    {block.badge}
                  </span>
                )}
                <h2 className="text-2xl font-extrabold tracking-tight" style={{ color: textColor }}>
                  {block.title}
                </h2>
                <p className="text-sm text-slate-600">{block.subtitle}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(block.items || []).map((faq) => (
                  <div
                    key={faq.id}
                    className="p-5 border border-slate-200 bg-slate-50/70 space-y-1.5"
                    style={{ borderRadius: radius }}
                  >
                    <h3 className="text-sm font-extrabold text-slate-900">{faq.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{faq.subtitle}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case 'FINAL_CTA':
        return (
          <section className="relative overflow-hidden bg-[#0b1628] px-5 sm:px-8 lg:px-12 py-16 text-white text-center">
            <div className="cms-quantal-grid pointer-events-none absolute inset-0" aria-hidden="true" />
            <div className="relative z-10 max-w-4xl mx-auto space-y-4">
              {block.badge && (
                <span className="inline-block px-3.5 py-1 rounded-full bg-sky-400/15 border border-sky-400/35 text-sky-200 text-xs font-bold">
                  {block.badge}
                </span>
              )}
              <h2 className="text-2xl md:text-4xl font-extrabold tracking-tight">{block.title}</h2>
              <p className="text-sm md:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
                {block.subtitle}
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {block.primary_cta_label && (
                  <a
                    href={resolveHref(block.primary_cta_href)}
                    onClick={(e) => {
                      if (interactiveSelection) e.preventDefault();
                    }}
                    className="px-6 py-3 bg-[#0078D4] hover:bg-sky-600 text-white text-sm font-extrabold shadow-lg transition"
                    style={{ borderRadius: '10px' }}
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
                    className="px-6 py-3 border border-white/30 bg-white/10 text-white text-sm font-bold hover:bg-white/15 transition"
                    style={{ borderRadius: '10px' }}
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
    <div
      className="w-full"
      style={{
        fontFamily: tokens?.font_family || 'Manrope, IBM Plex Sans, Inter, system-ui, sans-serif',
        backgroundColor: surfaceBg,
        color: textColor,
      }}
    >
      <style>{`
        .cms-quantal-grid {
          background-image:
            linear-gradient(rgba(148, 163, 184, 0.09) 1px, transparent 1px),
            linear-gradient(90deg, rgba(148, 163, 184, 0.09) 1px, transparent 1px);
          background-size: 36px 36px;
          mask-image: radial-gradient(circle at 70% 35%, black 25%, transparent 80%);
          animation: cmsGridDrift 22s linear infinite;
        }
        @keyframes cmsGridDrift {
          from { background-position: 0 0; }
          to { background-position: 36px 36px; }
        }
        .cms-pulse-dot {
          box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.7);
          animation: cmsPulseRing 2s infinite;
        }
        @keyframes cmsPulseRing {
          0% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.7); }
          70% { box-shadow: 0 0 0 8px rgba(52, 211, 153, 0); }
          100% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0); }
        }
      `}</style>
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
              <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded bg-slate-900/90 text-white font-mono text-[10px] font-bold">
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
