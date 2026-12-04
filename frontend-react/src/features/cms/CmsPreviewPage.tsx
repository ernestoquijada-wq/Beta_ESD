import React, { useEffect, useState } from 'react';
import type {
  CmsLandingVersionDto,
  PublicCmsPublishedResponse,
  SaasPricingAddonDto,
  SaasPricingPlanRecordDto,
} from '../../core/types/domain';
import { getViteEnv } from '../../core/config/viteEnv';
import { CmsLandingRenderer } from '../../../../src/shared/cms/CmsLandingRenderer';
import {
  createDefaultPricingAddons,
  createDefaultPricingPlansCatalog,
  createFallbackPublishedCmsSnapshot,
} from '../../../../src/domain/services/CmsPricingOrchestrationService';

export const CmsPreviewPage: React.FC<{
  onBackToWorkspace: () => void;
}> = ({ onBackToWorkspace }) => {
  const [version, setVersion] = useState<CmsLandingVersionDto>(createFallbackPublishedCmsSnapshot);
  const [plans, setPlans] = useState<SaasPricingPlanRecordDto[]>(createDefaultPricingPlansCatalog);
  const [addons, setAddons] = useState<SaasPricingAddonDto[]>(createDefaultPricingAddons);
  const [source, setSource] = useState<'LIVE_API' | 'FALLBACK_SNAPSHOT'>('FALLBACK_SNAPSHOT');

  useEffect(() => {
    const rawBase = getViteEnv('VITE_AWS_API_BASE_URL', 'http://localhost:4000').replace(/\/+$/, '');
    const apiBase = rawBase.replace(/\/v1$/i, '');
    const previewId =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('v') || '' : '';
    const url = `${apiBase}/v1/public/cms/published${previewId ? `?preview=${encodeURIComponent(previewId)}` : ''}`;

    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PublicCmsPublishedResponse | null) => {
        if (data?.success && data.version) {
          setVersion(data.version);
          if (Array.isArray(data.pricing_plans) && data.pricing_plans.length > 0) {
            setPlans(data.pricing_plans);
          }
          if (Array.isArray(data.addons)) setAddons(data.addons);
          setSource('LIVE_API');
        }
      })
      .catch(() => {
        setSource('FALLBACK_SNAPSHOT');
      });
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <div className="sticky top-0 z-40 bg-slate-950 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-mono">
          <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-extrabold">VISTA PREVIA /preview</span>
          <span>
            {version.title} (v{version.version_number} · {version.status}) · Fuente: {source}
          </span>
        </div>
        <button
          type="button"
          onClick={onBackToWorkspace}
          className="px-3 py-1 rounded-lg bg-white text-slate-950 font-bold cursor-pointer"
        >
          ← Volver al Studio
        </button>
      </div>
      <div className="flex-1">
        <CmsLandingRenderer version={version} pricingPlans={plans} addons={addons} />
      </div>
    </div>
  );
};
