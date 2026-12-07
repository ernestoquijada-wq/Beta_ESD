import React from 'react';
import { Gauge, Wrench, BookOpenCheck, Shield, ArrowRight } from 'lucide-react';

export const PlatformBentoSection: React.FC = () => {
  return (
    <section id="plataforma" className="border-b border-slate-200 bg-[#f8fafc] engineering-grid-light py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="max-w-2xl space-y-3">
          <span className="inline-block font-mono text-xs font-semibold uppercase tracking-wider text-[#1e40af]">
            Arquitectura Operativa
          </span>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Todo el ciclo de vida ESD, en una sola plataforma auditada
          </h2>
          <p className="text-base text-slate-600">
            Cuatro pilares diseñados para unir la ejecución rápida de piso con el gobierno multi-planta de ingeniería y TI.
          </p>
        </div>

        {/* 12-Col Asymmetric Bento Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Pillar 1 (7 Cols) */}
          <article className="landing-card-hover lg:col-span-7 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
            <div className="space-y-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1e40af] border border-blue-100">
                <Gauge className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">1. Kiosco de Auditoría Científica en Piso</h3>
              <p className="text-sm leading-relaxed text-slate-600">
                Ejecuta verificaciones diarias y auditorías programadas con entrada científica directa (mantisa y exponente{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">10ⁿ</code>). El
                sistema evalúa tolerancias <strong className="text-slate-900">ANSI/ESD S20.20</strong> al instante y
                ubica cada estación en tu mapa 2D de planta.
              </p>
            </div>

            {/* Mini Scientific Kiosk Preview */}
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Tapete Conductivo · ESD-0042
                  </span>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">1.4 × 10⁷ Ω</span>
                    <span className="text-xs text-slate-500 font-mono">(Rango: 10⁶ – 10⁹ Ω)</span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  CUMPLE · S20.20
                </span>
              </div>
            </div>
          </article>

          {/* Pillar 2 (5 Cols) */}
          <article className="landing-card-hover lg:col-span-5 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
            <div className="space-y-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
                <Wrench className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">2. Gestión de Fallas CAPA + RCA con IA</h3>
              <p className="text-sm leading-relaxed text-slate-600">
                Olvídate del seguimiento por correo. Ante cualquier desviación, el motor genera el ticket CAPA, sugiere
                causas raíz basadas en historial técnico y exige medición de aprobación antes de liberar el activo.
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="font-bold text-slate-800">TKT-CAPA-109</span>
                <span className="text-amber-700 font-semibold">RCA Sugerido IA</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 flex-wrap">
                <span className="rounded bg-rose-100 px-2 py-0.5 text-rose-700">Falla</span>
                <ArrowRight className="h-3 w-3 text-slate-400" />
                <span className="rounded bg-blue-100 px-2 py-0.5 text-[#1e40af]">Diagnóstico IA</span>
                <ArrowRight className="h-3 w-3 text-slate-400" />
                <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-700">Verificación PASS</span>
              </div>
            </div>
          </article>

          {/* Pillar 3 (5 Cols) */}
          <article className="landing-card-hover lg:col-span-5 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
            <div className="space-y-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100">
                <BookOpenCheck className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">3. Copiloto Técnico conectado a SOPs</h3>
              <p className="text-sm leading-relaxed text-slate-600">
                Tus ingenieros y auditores consultan procedimientos internos, criterios de prueba y guías de remediación
                en lenguaje natural, respaldados con citas exactas de tus propios documentos SOP (RAG v2).
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs text-slate-200 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>Copiloto Normativo · RAG v2</span>
                <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-blue-300">SOP-EPA-014 §3.2</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                “Para tapetes en línea SMT, verificar punto a tierra entre{' '}
                <span className="font-mono text-amber-300">1.0×10⁶</span> y{' '}
                <span className="font-mono text-amber-300">1.0×10⁹ Ω</span> con electrodo de 5 lb.”
              </p>
            </div>
          </article>

          {/* Pillar 4 (7 Cols) */}
          <article className="landing-card-hover lg:col-span-7 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
            <div className="space-y-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Shield className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">4. Seguridad Enterprise y Aislamiento Multi-Planta</h3>
              <p className="text-sm leading-relaxed text-slate-600">
                Gobernanza lista para auditorías de TI: autenticación federada SSO (Microsoft Entra ID y Google
                Workspace), aislamiento estricto de datos por cliente y planta, custodia BYOS con huella{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">SHA-256</code> y
                bitácora inmutable <strong className="text-slate-900">Audit Trail ISO</strong>.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { title: 'OIDC / SAML 2.0', sub: 'Entra ID & Google' },
                { title: 'Privacidad Total', sub: 'Datos por Empresa' },
                { title: 'SHA-256 Evidencia', sub: 'Custodia BYOS' },
                { title: 'Zero Ruido Comercial', sub: 'Piso 100% Operativo' }
              ].map((badge) => (
                <div key={badge.title} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <div className="text-xs font-bold text-slate-900">{badge.title}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{badge.sub}</div>
                </div>
              ))}
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};
