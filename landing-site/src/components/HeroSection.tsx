import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles, ShieldCheck, Activity, AlertTriangle } from 'lucide-react';
import { buildPricingUrl, buildSignupUrl } from '../config/siteConfig';

type PreviewTab = 'operacion' | 'predictivo';

export const HeroSection: React.FC = () => {
  const [previewTab, setPreviewTab] = useState<PreviewTab>('operacion');

  return (
    <section className="relative overflow-hidden bg-[#020617] engineering-grid-dark pt-14 pb-20 sm:pt-20 sm:pb-24">
      {/* Subtle top Cobalt glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[780px] -translate-x-1/2 rounded-full bg-[#1e40af]/20 blur-3xl"
      />

      <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
        {/* Left: Copy & Conversion CTAs */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 text-[11px] font-semibold tracking-wide text-slate-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="uppercase">Cumplimiento ANSI/ESD S20.20 · Manufactura Electrónica</span>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.08]">
            Cero paros de línea por fallas electrostáticas. Auditorías ESD automatizadas en tiempo real.
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Digitaliza las verificaciones científicas de tus áreas EPA, resuelve no conformidades CAPA con causa raíz
            asistida por IA y anticipa derivas de resistencia (<code className="font-mono text-amber-300">log10</code>)
            antes de que detengan tu producción o comprometan una certificación.
          </p>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
            <a
              href={buildSignupUrl({ plan: 'PRO_MULTI_SITE' })}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1e40af] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/50 ring-1 ring-blue-400/30 transition hover:bg-[#1e3a8a]"
            >
              <span>Prueba Gratis 14 Días</span>
              <ArrowRight className="h-4 w-4" />
            </a>

            <a
              href="#precios"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
            >
              <span>Ver Planes y Precios</span>
            </a>

            <a
              href={buildPricingUrl()}
              className="inline-flex items-center justify-center px-2 py-2 text-xs font-medium text-slate-400 underline-offset-4 hover:text-slate-200 hover:underline"
            >
              Comparativa /pricing
            </a>
          </div>

          <p className="text-xs text-slate-400">
            Sin tarjeta de crédito para iniciar el Trial · Despliegue inmediato para tu primera planta EPA.
          </p>

          {/* Trust Micro-Proof Strip */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 border-t border-slate-800/90 pt-5 text-xs text-slate-300 sm:grid-cols-4">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>ANSI/ESD S20.20</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Notación 10ⁿ Ω</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Entra ID &amp; Google</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Aislamiento RLS</span>
            </div>
          </div>
        </div>

        {/* Right: Clean Interactive Product Dashboard Mockup */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-slate-800 bg-[#0b1222] shadow-2xl shadow-black/60 overflow-hidden">
            {/* Mockup Window Chrome */}
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/90 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                <span className="ml-2 font-mono text-[11px] text-slate-400">
                  Planta Norte · Celda SMT-A · Operación en Vivo
                </span>
              </div>
              <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewTab('operacion')}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    previewTab === 'operacion' ? 'bg-[#1e40af] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Operación EPA
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('predictivo')}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    previewTab === 'predictivo' ? 'bg-[#1e40af] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Deriva log10
                </button>
              </div>
            </div>

            {/* Mockup Body */}
            <div className="p-5 space-y-4">
              {/* 3 Compact High-Density KPIs */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <span className="text-[11px] text-slate-400">Cumplimiento EPA</span>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="font-mono text-xl font-bold text-white tabular-nums">98.4%</span>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-400">
                      +2.1%
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <span className="text-[11px] text-slate-400">Tickets CAPA</span>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="font-mono text-xl font-bold text-white tabular-nums">2</span>
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                      En RCA
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <span className="text-[11px] text-slate-400">Deriva log10</span>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="font-mono text-xl font-bold text-white tabular-nums">10⁷·² Ω</span>
                    <span className="rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-300">
                      Estable
                    </span>
                  </div>
                </div>
              </div>

              {/* Scientific Curve + Predictive Alert Card */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 font-semibold text-slate-200">
                    <Activity className="h-3.5 w-3.5 text-blue-400" />
                    <span>
                      {previewTab === 'operacion'
                        ? 'Superficie de Trabajo EPA · Tendencia Semanal'
                        : 'Proyección de Deriva Logarítmica (14 Días)'}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">Límite S20.20: ≤ 1.0 × 10⁹ Ω</span>
                </div>

                {/* Clean Vector Scientific Sparkline */}
                <div className="relative h-28 w-full rounded-lg border border-slate-800/80 bg-[#070d19] px-3 py-2">
                  <svg viewBox="0 0 420 96" className="h-full w-full overflow-visible" aria-hidden="true">
                    {/* Upper S20.20 limit dashed line */}
                    <line x1="0" y1="20" x2="420" y2="20" stroke="#f59e0b" strokeDasharray="4 4" strokeOpacity="0.55" />
                    <text x="6" y="15" fill="#fbbf24" fontSize="9" fontFamily="JetBrains Mono, monospace">
                      Umbral 1.0×10⁹ Ω
                    </text>

                    {/* Lower healthy floor */}
                    <line x1="0" y1="78" x2="420" y2="78" stroke="#334155" strokeDasharray="2 3" />
                    <text x="6" y="90" fill="#64748b" fontSize="9" fontFamily="JetBrains Mono, monospace">
                      1.0×10⁶ Ω
                    </text>

                    {previewTab === 'operacion' ? (
                      <>
                        <path
                          d="M 10 66 C 70 63, 120 56, 175 58 C 230 60, 285 48, 345 45 L 410 42"
                          fill="none"
                          stroke="#3b82f6"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                        <circle cx="175" cy="58" r="3.5" fill="#60a5fa" />
                        <circle cx="345" cy="45" r="3.5" fill="#60a5fa" />
                        <circle cx="410" cy="42" r="4.5" fill="#10b981" stroke="#022c22" strokeWidth="1.5" />
                      </>
                    ) : (
                      <>
                        <path
                          d="M 10 66 C 85 60, 155 52, 230 43 C 290 36, 330 29, 410 22"
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                        <circle cx="230" cy="43" r="3.5" fill="#fbbf24" />
                        <circle cx="410" cy="22" r="4.5" fill="#ef4444" stroke="#450a0a" strokeWidth="1.5" />
                      </>
                    )}
                  </svg>
                </div>

                {/* Predictive AI Toast Inside Mockup */}
                <div className="flex items-start justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div>
                      <p className="font-semibold text-amber-200">
                        Alerta Predictiva IA · Estación SMT-04
                      </p>
                      <p className="text-[11px] text-amber-100/80">
                        Tendencia hacia <span className="font-mono font-semibold">9.2 × 10⁸ Ω</span> en 14 días —
                        Inspección preventiva sugerida antes de cierre de turno.
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded border border-amber-400/30 bg-slate-950/70 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                    log10
                  </span>
                </div>
              </div>

              {/* Mini Station Status Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-[11px]">
                <div className="flex items-center gap-2 text-slate-300">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  <span>142 estaciones monitoreadas · Kiosco v3 activo</span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-slate-400">
                  <Sparkles className="h-3 w-3 text-blue-400" />
                  <span>RAG SOP conectado</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
