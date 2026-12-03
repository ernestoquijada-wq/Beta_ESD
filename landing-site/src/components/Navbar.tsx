import React, { useState } from 'react';
import { Menu, X, ArrowRight } from 'lucide-react';
import { buildSignupUrl, SITE_LINKS } from '../config/siteConfig';

const NAV_ITEMS = [
  { href: '#simulador', label: 'Simulador en Vivo' },
  { href: '#beneficios', label: 'Plataforma' },
  { href: '#roi', label: 'Calculadora ROI' },
  { href: '#pricing', label: 'Precios' }
] as const;

export const Navbar: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0b1628]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
        {/* Brand Identity */}
        <a href="#" className="flex items-center gap-2.5 shrink-0 focus:outline-none">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0078D4] ring-1 ring-sky-400/30 shadow-sm">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
          <span className="flex items-center gap-2">
            <span className="text-sm font-bold tracking-tight text-white">ESD Control</span>
            <span className="hidden sm:inline-flex items-center rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-400">
              S20.20
            </span>
          </span>
        </a>

        {/* Desktop Anchor Links */}
        <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-xs font-medium text-slate-300 transition-colors hover:text-white"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Desktop CTAs */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <a
            href={SITE_LINKS.appLoginUrl}
            className="rounded-lg px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800/80 hover:text-white"
          >
            Iniciar Sesión
          </a>
          <a
            href={buildSignupUrl({ plan: 'PRO_MULTI_SITE' })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0078D4] px-4 py-2 text-xs font-bold text-white shadow-sm ring-1 ring-sky-400/25 transition hover:bg-sky-600"
          >
            <span>Prueba Gratis 14 Días</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Mobile Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-200 md:hidden"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-800 bg-[#020617] px-4 py-4 md:hidden">
          <nav className="flex flex-col space-y-2">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-800 pt-4">
            <a
              href={SITE_LINKS.appLoginUrl}
              className="w-full rounded-lg border border-slate-700 px-4 py-2.5 text-center text-xs font-semibold text-slate-200"
            >
              Iniciar Sesión
            </a>
            <a
              href={buildSignupUrl({ plan: 'PRO_MULTI_SITE' })}
              className="w-full rounded-lg bg-[#1e40af] px-4 py-2.5 text-center text-xs font-semibold text-white"
            >
              Prueba Gratis 14 Días
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
