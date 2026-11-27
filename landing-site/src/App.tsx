import React, { useEffect, useState } from 'react';
import { X, FileCheck2 } from 'lucide-react';
import { LEGAL_DOCUMENTS, LegalDocId, buildSignupUrl } from './config/siteConfig';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { BenefitsSection } from './components/BenefitsSection';
import { PlatformBentoSection } from './components/PlatformBentoSection';
import { SecuritySsoSection } from './components/SecuritySsoSection';
import { PricingSection } from './components/PricingSection';
import { FooterSection } from './components/FooterSection';

export const App: React.FC = () => {
  const [activeLegalDocId, setActiveLegalDocId] = useState<LegalDocId | null>(null);
  const activeDoc = activeLegalDocId ? LEGAL_DOCUMENTS[activeLegalDocId] : null;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && activeLegalDocId) {
        setActiveLegalDocId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeLegalDocId]);

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] text-[#0f172a]">
      <Navbar />

      <main className="flex-1">
        <HeroSection />
        <BenefitsSection />
        <PlatformBentoSection />
        <SecuritySsoSection />
        <PricingSection />
      </main>

      <FooterSection onOpenLegalDoc={(docId) => setActiveLegalDocId(docId)} />

      {/* Legal Policy Preview Dialog (v2026.11) */}
      {activeDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveLegalDocId(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1e40af]">
                  <FileCheck2 className="h-4 w-4" />
                </span>
                <div>
                  <h2 id="legal-modal-title" className="text-base font-extrabold text-slate-900">
                    {activeDoc.title}
                  </h2>
                  <p className="font-mono text-[11px] text-slate-500">
                    Versión {activeDoc.version} · Actualizado {activeDoc.updatedAt}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveLegalDocId(null)}
                aria-label="Cerrar documento legal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul className="space-y-2.5 text-sm leading-relaxed text-slate-600">
              {activeDoc.summaryPoints.map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1e40af]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setActiveLegalDocId(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cerrar
              </button>
              <a
                href={buildSignupUrl({ plan: 'PRO_MULTI_SITE' })}
                className="rounded-lg bg-[#1e40af] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e3a8a]"
              >
                Aceptar en Trial (/signup)
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default App;
