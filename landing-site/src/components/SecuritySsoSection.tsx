import React from 'react';
import { KeyRound, Lock, FileCheck2, Database } from 'lucide-react';

const SECURITY_PILLARS = [
  {
    icon: KeyRound,
    title: 'SSO Corporativo & RBAC',
    description:
      'Compatible con Microsoft Entra ID y Google Workspace (OIDC / SAML 2.0) y perfiles granulares: CLIENT_ADMIN, SUPERVISOR, TECNICO_CAPA y AUDITOR.'
  },
  {
    icon: Lock,
    title: 'Aislamiento Multi-Tenant (RLS)',
    description:
      'Cada planta y organización opera bajo fronteras lógicas estrictas para que ningún usuario de piso acceda a datos de otras plantas ni a paneles de facturación.'
  },
  {
    icon: FileCheck2,
    title: 'Integridad Criptográfica SHA-256',
    description:
      'Evidencias fotográficas de reparación, documentos SOP indexados y aceptaciones legales clickwrap (v2026.11) sellados con trazabilidad auditable.'
  },
  {
    icon: Database,
    title: 'Exportación ETL sin Bloqueo',
    description:
      'Tus datos son tuyos: extrae sábanas planas vía DataHub en notación científica o decimal para Power BI, Looker Studio o auditorías corporativas.'
  }
] as const;

export const SecuritySsoSection: React.FC = () => {
  return (
    <section id="seguridad" className="bg-[#0f172a] py-20 sm:py-24 text-slate-100">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="flex flex-col justify-between gap-6 border-b border-slate-800 pb-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-3">
            <span className="inline-block font-mono text-xs font-semibold uppercase tracking-wider text-amber-400">
              Seguridad · TI · Cumplimiento Legal
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              Seguridad diseñada para pasar el escrutinio de TI, Legal y Calidad
            </h2>
            <p className="text-base text-slate-300">
              Separación arquitectónica estricta entre superficie pública, Control Plane, gobierno de suscripción y
              operación diaria en piso.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 font-mono text-[11px]">
            <span className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200">
              OIDC / SAML 2.0
            </span>
            <span className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200">
              Audit Trail ISO
            </span>
            <span className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-amber-300">
              Clickwrap v2026.11
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {SECURITY_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-3"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-950 text-blue-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-white">{item.title}</h3>
                <p className="text-sm leading-relaxed text-slate-300">{item.description}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
