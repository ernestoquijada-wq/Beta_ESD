import React from 'react';
import { Clock, ShieldCheck, TrendingUp, XCircle, CheckCircle2 } from 'lucide-react';

const IMPACT_METRICS = [
  {
    icon: Clock,
    metric: '< 45 seg',
    label: 'Por estación verificada en piso',
    detail: 'Captura guiada desde Kiosco con validación automática de rangos 10ⁿ Ω y cero transcripción en papel.'
  },
  {
    icon: ShieldCheck,
    metric: '100%',
    label: 'Trazabilidad de cierre CAPA',
    detail: 'Cada lectura fuera de especificación abre un ticket con evidencia, causa raíz y verificación final antes de liberar.'
  },
  {
    icon: TrendingUp,
    metric: '14 días',
    label: 'De anticipación predictiva (log10)',
    detail: 'Detecta la degradación gradual en tapetes, muñequeras, taloneras e ionizadores antes de detener la línea.'
  }
] as const;

const BEFORE_VS_AFTER = [
  {
    before: 'Hojas de cálculo dispersas y formatos impresos difíciles de auditar.',
    after: 'Bitácora centralizada en tiempo real con exportación normativa S20.20 en 1 clic.'
  },
  {
    before: 'Errores al escribir potencias científicas (10⁶ vs 10⁹ Ω) durante auditorías.',
    after: 'Entrada guiada de mantisa + exponente con evaluación instantánea Pass/Fail.'
  },
  {
    before: 'Tickets de reparación cerrados por correo sin medición post-mantenimiento.',
    after: 'Flujo CAPA con RCA sugerido por IA y bloqueo de liberación hasta confirmar PASS.'
  }
] as const;

export const BenefitsSection: React.FC = () => {
  return (
    <section id="beneficios" className="border-b border-slate-200 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="mx-auto max-w-3xl text-center space-y-3">
          <span className="inline-block font-mono text-xs font-semibold uppercase tracking-wider text-[#1e40af]">
            Impacto Operativo Medible
          </span>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Diseñado para que Calidad apruebe auditorías sin fricción y Operaciones nunca detenga la línea
          </h2>
          <p className="text-base text-slate-600">
            Reemplaza listas manuales reactivas por telemetría verificable desde piso hasta dirección corporativa.
          </p>
        </div>

        {/* 3 High-Impact Metric Cards */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {IMPACT_METRICS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.label}
                className="landing-card-hover rounded-2xl border border-slate-200 bg-[#f8fafc] p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                    {item.metric}
                  </span>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200 text-[#1e40af] shadow-2xs">
                    <Icon className="h-5 w-5" />
                  </span>
                </div>
                <h3 className="mt-4 text-sm font-bold text-slate-900">{item.label}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.detail}</p>
              </article>
            );
          })}
        </div>

        {/* Concise Before vs After Comparison */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="grid grid-cols-1 border-b border-slate-200 bg-slate-50/80 md:grid-cols-2">
            <div className="px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500 border-b md:border-b-0 md:border-r border-slate-200">
              Operación Tradicional (Hojas sueltas)
            </div>
            <div className="px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-[#1e40af]">
              Con ESD Control SaaS
            </div>
          </div>
          <div className="divide-y divide-slate-200">
            {BEFORE_VS_AFTER.map((row) => (
              <div key={row.before} className="grid grid-cols-1 md:grid-cols-2">
                <div className="flex items-start gap-3 px-6 py-4 text-sm text-slate-600 border-b md:border-b-0 md:border-r border-slate-200">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                  <span>{row.before}</span>
                </div>
                <div className="flex items-start gap-3 px-6 py-4 text-sm font-medium text-slate-900 bg-blue-50/25">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{row.after}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
