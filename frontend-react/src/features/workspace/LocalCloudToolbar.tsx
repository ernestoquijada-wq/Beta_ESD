import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import { getViteEnv } from '../../core/config/viteEnv';
import type { CommercialRoute } from '../commercial/CommercialOnboardingPortal';
import type { SubscriptionStatus } from '../../core/types/domain';
import { NotificationsBellPopover } from './NotificationsBellPopover';

interface PersonaSummary {
  email: string;
  nombre: string;
  rol: string;
  tenant_id: string;
}

export interface LocalCloudToolbarProps {
  onOpenCopilot: () => void;
  onNavigateCommercial: (route: CommercialRoute) => void;
  onDataChanged: () => Promise<void> | void;
  onOpenAssetInKiosk?: (assetId: string) => void;
}

export const LocalCloudToolbar: React.FC<LocalCloudToolbarProps> = ({
  onOpenCopilot,
  onNavigateCommercial,
  onDataChanged,
  onOpenAssetInKiosk,
}) => {
  const { session, planeScope, subscriptionStatus, revalidateWorkspace } = useEnterpriseContext();
  const [personas, setPersonas] = useState<PersonaSummary[]>([]);
  const [tenants, setTenants] = useState<Array<{ tenant_id: string; razon_social: string }>>([]);
  const apiBase = getViteEnv('VITE_AWS_API_BASE_URL', 'http://localhost:4000/v1');
  const landingUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_LANDING_URL || 'http://localhost:5175/';
  const enabled = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_ENABLE_LOCAL_PERSONA_SWITCHER === 'true';

  const loadDevList = () => {
    if (!enabled) return;
    fetch(`${apiBase}/dev/personas`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.success) {
          setPersonas(d.personas || []);
          setTenants(d.tenants || []);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadDevList();
  }, [session?.email, session?.tenant_id]);

  const switchPersona = async (email: string, tenantId?: string) => {
    const res = await fetch(`${apiBase}/dev/switch-persona`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, tenant_id: tenantId }),
    }).then((r) => r.json());

    if (res?.success && res.session?.jwt_token) {
      sessionStorage.setItem(
        'ESD_CORPORATE_JWT_SESSION',
        JSON.stringify({ jwtToken: res.session.jwt_token, jwtClaims: res.session.jwt_claims })
      );
      toast.success(`Sesión cambiada: ${res.session.rol}`, { description: res.session.email });
      window.location.reload();
    }
  };

  const toggleSubState = async (nextStatus: SubscriptionStatus) => {
    const token = JSON.parse(sessionStorage.getItem('ESD_CORPORATE_JWT_SESSION') || '{}')?.jwtToken;
    const res = await fetch(`${apiBase}/rpc/updateTenantSubscriptionState`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Tenant-ID': session?.tenant_id || 'TNT-PLEXUS-01',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ operation: 'updateTenantSubscriptionState', arguments: [{ tenant_id: session?.tenant_id, estado_suscripcion: nextStatus }] }),
    }).then((r) => r.json());

    if (res?.success) {
      await revalidateWorkspace({ forceRefresh: true });
      await onDataChanged();
      toast.info(`Suscripción cambiada a ${nextStatus}`);
    } else {
      toast.error(res?.error || 'Solo SAAS_OWNER puede simular el estado.');
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {enabled && personas.length > 0 && (
        <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]">
          <span className="font-mono font-bold text-slate-500">Cloud QA:</span>
          <select
            aria-label="Cambiar rol demo"
            value={session?.email || ''}
            onChange={(e) => switchPersona(e.target.value)}
            className="bg-transparent font-semibold text-slate-800 outline-none cursor-pointer"
          >
            {personas.map((p) => (
              <option key={p.email} value={p.email}>
                {p.rol} · {p.email.split('@')[0]}
              </option>
            ))}
          </select>
          {tenants.length > 1 && (
            <select
              aria-label="Cambiar tenant demo"
              value={session?.tenant_id || ''}
              onChange={(e) => switchPersona(session?.email || personas[0].email, e.target.value)}
              className="border-l border-slate-300 pl-1.5 bg-transparent font-mono text-slate-700 outline-none cursor-pointer"
            >
              {tenants.map((t) => (
                <option key={t.tenant_id} value={t.tenant_id}>
                  {t.tenant_id}
                </option>
              ))}
            </select>
          )}
          {planeScope === 'CONTROL' && (
            <select
              aria-label="Simular estado suscripción"
              value={subscriptionStatus}
              onChange={(e) => toggleSubState(e.target.value as SubscriptionStatus)}
              className="border-l border-slate-300 pl-1.5 bg-transparent font-mono font-bold text-[#1e40af] outline-none cursor-pointer"
            >
              <option value="ACTIVO">Sub: ACTIVO</option>
              <option value="TRIAL">Sub: TRIAL</option>
              <option value="PAST_DUE">Sub: PAST_DUE</option>
              <option value="SUSPENDIDO">Sub: SUSPENDIDO</option>
            </select>
          )}
        </div>
      )}

      <a
        href={landingUrl}
        target="_blank"
        rel="noreferrer"
        className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
      >
        <span>Landing Pública</span>
      </a>

      <button
        type="button"
        onClick={() => onNavigateCommercial('/pricing')}
        className="hidden md:inline-flex items-center px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
      >
        /pricing
      </button>

      <NotificationsBellPopover onOpenAssetInKiosk={onOpenAssetInKiosk} />

      <button
        type="button"
        onClick={onOpenCopilot}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e40af] hover:bg-[#1e3a8a] text-white text-xs font-bold shadow-xs"
      >
        <span>Copiloto IA</span>
      </button>
    </div>
  );
};
