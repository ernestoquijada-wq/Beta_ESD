import React from 'react';
import { Mail } from 'lucide-react';
import { LegalDocId, SITE_LINKS } from '../config/siteConfig';

interface FooterSectionProps {
  onOpenLegalDoc: (docId: LegalDocId) => void;
}

export const FooterSection: React.FC<FooterSectionProps> = ({ onOpenLegalDoc }) => {
  return (
    <>
      {/* Corporate 4-Column Footer (Full-Bleed Quantal Navy) */}
      <footer className="border-t border-slate-800 bg-[#0b1628] py-14 text-slate-400">
        <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1e40af]">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M12 2.5L4.5 6v5.5c0 4.9 3.2 9.4 7.5 10.5 4.3-1.1 7.5-5.6 7.5-10.5V6L12 2.5Z"
                      stroke="#ffffff"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M12 7v6M8.5 13h7M10 15.5h4M11.2 18h1.6"
                      stroke="#f59e0b"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <span className="text-sm font-bold text-white">ESD Control SaaS</span>
              </div>
              <p className="max-w-sm text-xs leading-relaxed text-slate-400">
                Inteligencia operativa, telemetría científica y cumplimiento normativo ANSI/ESD S20.20 para áreas
                protegidas contra descargas electrostáticas.
              </p>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Plataforma</h3>
              <ul className="space-y-2 text-xs">
                <li>
                  <a href="#beneficios" className="hover:text-white transition">
                    Beneficios
                  </a>
                </li>
                <li>
                  <a href="#beneficios" className="hover:text-white transition">
                    Kiosco y CAPA
                  </a>
                </li>
                <li>
                  <a href="#seguridad" className="hover:text-white transition">
                    Seguridad &amp; SSO
                  </a>
                </li>
                <li>
                  <a href="#precios" className="hover:text-white transition">
                    Precios Multi-Moneda
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Legal &amp; Confianza</h3>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegalDoc('terms')}
                    className="text-left hover:text-white transition"
                  >
                    Términos y Condiciones (v2026.11)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegalDoc('privacy')}
                    className="text-left hover:text-white transition"
                  >
                    Aviso de Privacidad (v2026.11)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegalDoc('dpa')}
                    className="text-left hover:text-white transition"
                  >
                    Seguridad &amp; DPA (v2026.11)
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Contacto Comercial</h3>
              <ul className="space-y-2 text-xs">
                <li>
                  <a
                    href={`mailto:${SITE_LINKS.salesEmail}?subject=Demo%20Enterprise%20ESD%20Control%20SaaS`}
                    className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition"
                  >
                    <Mail className="h-3.5 w-3.5 text-amber-400" />
                    <span>{SITE_LINKS.salesEmail}</span>
                  </a>
                </li>
                <li>
                  <a href={SITE_LINKS.appLoginUrl} className="hover:text-white transition">
                    Acceso Clientes (SSO)
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-slate-800/80 pt-6 text-[11px] text-slate-500 sm:flex-row">
            <span>© {new Date().getFullYear()} ESD Control SaaS. Todos los derechos reservados.</span>
            <span className="font-mono">Superficie Pública Desacoplada · ANSI/ESD S20.20 Ready</span>
          </div>
        </div>
      </footer>
    </>
  );
};
