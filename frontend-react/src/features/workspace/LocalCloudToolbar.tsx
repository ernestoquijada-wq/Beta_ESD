import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import { getViteEnv } from '../../core/config/viteEnv';
import type { CommercialRoute } from '../commercial/CommercialOnboardingPortal';
import type { SubscriptionStatus } from '../../core/types/domain';
import { NotificationsBellPopover } from './NotificationsBellPopover';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { EmployeeWebAuthModal } from './EmployeeWebAuthModal';

interface PersonaSummary {
  email: string;
  nombre: string;
  rol: string;
  tenant_id: string;
}

export interface LocalCloudToolbarProps {
  onOpenCopilot: () => void;
  showCopilotButton?: boolean;
  onOpenChat?: () => void;
  unreadChatCount?: number;
  onOpenQuickFailureReport?: () => void;
  onNavigateCommercial: (route: CommercialRoute) => void;
  onDataChanged: () => Promise<void> | void;
  onOpenAssetInKiosk?: (assetId: string) => void;
}

export const LocalCloudToolbar: React.FC<LocalCloudToolbarProps> = ({
  onOpenCopilot,
  showCopilotButton = true,
  onOpenChat,
  unreadChatCount = 0,
  onOpenQuickFailureReport,
  onNavigateCommercial,
  onDataChanged,
  onOpenAssetInKiosk,
}) => {
  const { session, planeScope, subscriptionStatus, revalidateWorkspace } = useEnterpriseContext();
  const [personas, setPersonas] = useState<PersonaSummary[]>([]);
  const [tenants, setTenants] = useState<Array<{ tenant_id: string; razon_social: string }>>([]);
  const [empAuthOpen, setEmpAuthOpen] = useState(false);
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
          <span className="font-mono font-bold text-slate-500 shrink-0">Cloud QA:</span>
          <div className="w-44">
            <EnterpriseSelect
              size="xs"
              ariaLabel="Cambiar rol demo"
              value={session?.email || ''}
              onChange={(email) => switchPersona(email)}
              options={personas.map((p) => ({
                value: p.email,
                label: `${p.rol} · ${p.email.split('@')[0]}`,
                meta: p.email,
              }))}
            />
          </div>
          {tenants.length > 1 && (
            <div className="w-36">
              <EnterpriseSelect
                size="xs"
                searchable={false}
                ariaLabel="Cambiar tenant demo"
                value={session?.tenant_id || ''}
                onChange={(tid) => switchPersona(session?.email || personas[0].email, tid)}
                options={tenants.map((t) => ({ value: t.tenant_id, label: t.tenant_id }))}
              />
            </div>
          )}
          {planeScope === 'CONTROL' && (
            <div className="w-32">
              <EnterpriseSelect
                size="xs"
                searchable={false}
                ariaLabel="Simular estado suscripción"
                value={subscriptionStatus}
                onChange={(v) => toggleSubState(v as SubscriptionStatus)}
                options={[
                  { value: 'ACTIVO', label: 'Sub: ACTIVO', badgeTone: 'emerald' },
                  { value: 'TRIAL', label: 'Sub: TRIAL', badgeTone: 'blue' },
                  { value: 'PAST_DUE', label: 'Sub: PAST_DUE', badgeTone: 'amber' },
                  { value: 'SUSPENDIDO', label: 'Sub: SUSPENDIDO', badgeTone: 'rose' },
                ]}
              />
            </div>
          )}
        </div>
      )}

      <a
        href={landingUrl}
        target="_blank"
        rel="noreferrer"
        className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
      >
        <span>Portal Comercial</span>
      </a>

      <button
        type="button"
        onClick={() => onNavigateCommercial('/pricing')}
        className="hidden md:inline-flex items-center px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
      >
        Planes
      </button>

      <button
        type="button"
        onClick={() => setEmpAuthOpen(true)}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-[11px] font-bold text-indigo-800 cursor-pointer"
      >
        <span>Iniciar Sesión</span>
      </button>

      {onOpenChat && (
        <button
          type="button"
          onClick={onOpenChat}
          className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[11px] font-bold text-sky-900 cursor-pointer"
        >
          <span>Mensajes</span>
          {unreadChatCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-sky-700 text-white text-[10px] font-extrabold tabular-nums">
              {unreadChatCount}
            </span>
          )}
        </button>
      )}

      <NotificationsBellPopover onOpenAssetInKiosk={onOpenAssetInKiosk} />

      {showCopilotButton && (
        <button
          type="button"
          onClick={onOpenCopilot}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e40af] hover:bg-[#1e3a8a] text-white text-xs font-bold shadow-xs"
        >
          <span>Asistente Normativo IA</span>
        </button>
      )}

      <EmployeeWebAuthModal
        open={empAuthOpen}
        tenantId={session?.tenant_id}
        onClose={() => setEmpAuthOpen(false)}
        onOpenQuickFailureReport={onOpenQuickFailureReport}
        onOpenAdminChat={onOpenChat}
      />
    </div>
  );
};
