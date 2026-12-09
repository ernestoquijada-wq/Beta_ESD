import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import { getViteEnv } from '../../core/config/viteEnv';
import type { CommercialRoute } from '../commercial/CommercialOnboardingPortal';
import type { SubscriptionStatus } from '../../core/types/domain';
import { NotificationsBellPopover } from './NotificationsBellPopover';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { EmployeeWebAuthModal, UNASSIGNED_BASIC_BANNER_STORAGE_KEY } from './EmployeeWebAuthModal';
import { formatCorporateRoleLabel } from '../../shared/utils/roleDisplayLabel';

interface PersonaSummary {
  email: string;
  nombre: string;
  rol: string;
  tenant_id: string;
}

export interface LocalCloudToolbarProps {
  onOpenCopilot?: () => void;
  showCopilotButton?: boolean;
  onOpenChat?: () => void;
  unreadChatCount?: number;
  onOpenQuickFailureReport?: () => void;
  onNavigateCommercial: (route: CommercialRoute) => void;
  onDataChanged: () => Promise<void> | void;
  onOpenAssetInKiosk?: (assetId: string) => void;
}

export const LocalCloudToolbar: React.FC<LocalCloudToolbarProps> = ({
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
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const apiBase = getViteEnv('VITE_AWS_API_BASE_URL', 'http://localhost:4000/v1');
  const landingUrl =
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_LANDING_URL ||
    'http://localhost:5175/';
  const enabled =
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_ENABLE_LOCAL_PERSONA_SWITCHER === 'true';

  useEffect(() => {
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
  }, [apiBase, enabled, session?.email, session?.tenant_id]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [accountMenuOpen]);

  const switchPersona = async (email: string, tenantId?: string) => {
    const res = await fetch(`${apiBase}/dev/switch-persona`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, tenant_id: tenantId }),
    }).then((r) => r.json());

    if (res?.success && res.session?.jwt_token) {
      sessionStorage.removeItem(UNASSIGNED_BASIC_BANNER_STORAGE_KEY);
      sessionStorage.setItem(
        'ESD_CORPORATE_JWT_SESSION',
        JSON.stringify({ jwtToken: res.session.jwt_token, jwtClaims: res.session.jwt_claims })
      );
      toast.success(`Sesión cambiada: ${formatCorporateRoleLabel(res.session.rol)}`, {
        description: res.session.email,
      });
      window.location.reload();
    }
  };

  const toggleSubState = async (nextStatus: SubscriptionStatus) => {
    const token = JSON.parse(sessionStorage.getItem('ESD_CORPORATE_JWT_SESSION') || '{}')?.jwtToken;
    const res = await fetch(`${apiBase}/rpc/updateTenantSubscriptionState`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Tenant-ID': session?.tenant_id || 'TNT-ELECTRO-01',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        operation: 'updateTenantSubscriptionState',
        arguments: [{ tenant_id: session?.tenant_id, estado_suscripcion: nextStatus }],
      }),
    }).then((r) => r.json());

    if (res?.success) {
      await revalidateWorkspace({ forceRefresh: true });
      await onDataChanged();
      toast.info(`Suscripción cambiada a ${nextStatus}`);
    } else {
      toast.error(res?.error || 'Solo el Administrador Corporativo puede simular el estado.');
    }
  };

  const displayName = session?.email
    ? session.email
        .split('@')[0]
        .split(/[._-]/)
        .filter(Boolean)
        .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
    : 'Usuario Corporativo';
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part: string) => part[0]?.toUpperCase() || '')
      .join('') || 'US';

  return (
    <div className="flex items-center gap-2">
      {onOpenChat && (
        <button
          type="button"
          onClick={onOpenChat}
          className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
        >
          <span>Mensajes</span>
          {unreadChatCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-[#0F4C81] text-white text-[10px] font-bold tabular-nums">
              {unreadChatCount}
            </span>
          )}
        </button>
      )}

      <NotificationsBellPopover onOpenAssetInKiosk={onOpenAssetInKiosk} />

      <div ref={menuRef} className="relative">
        <button
          type="button"
          onClick={() => setAccountMenuOpen((o) => !o)}
          aria-expanded={accountMenuOpen}
          aria-haspopup="menu"
          className={`inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
            accountMenuOpen
              ? 'border-[#0F4C81] bg-[#eef4fb] text-[#0F4C81]'
              : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
          }`}
        >
          <span className="w-6 h-6 rounded-md bg-[#0F4C81] text-white text-[10px] font-extrabold grid place-items-center">
            {initials}
          </span>
          <span className="hidden sm:inline text-[11px] font-semibold">Cuenta</span>
          <span className="text-[10px] text-slate-400">▾</span>
        </button>

        {accountMenuOpen && (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-3 space-y-3 z-50 text-xs"
          >
            <div className="pb-2 border-b border-slate-100">
              <div className="font-bold text-slate-900 truncate">{displayName}</div>
              <div className="text-[11px] text-slate-500 truncate">
                {session?.email || 'Sesión corporativa'} · {formatCorporateRoleLabel(session?.rol)}
              </div>
            </div>

            {enabled && personas.length > 0 && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Modo Pruebas (Cloud QA)
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                    Simular Rol / Persona
                  </label>
                  <EnterpriseSelect
                    size="xs"
                    ariaLabel="Cambiar rol demo"
                    value={session?.email || ''}
                    onChange={(email) => switchPersona(email)}
                    options={personas.map((p) => ({
                      value: p.email,
                      label: `${formatCorporateRoleLabel(p.rol)} · ${p.email.split('@')[0]}`,
                      meta: p.email,
                    }))}
                  />
                </div>
                {(tenants.length > 1 || planeScope === 'CONTROL') && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {tenants.length > 1 && (
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          Empresa
                        </label>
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
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          Suscripción
                        </label>
                        <EnterpriseSelect
                          size="xs"
                          searchable={false}
                          ariaLabel="Simular estado suscripción"
                          value={subscriptionStatus}
                          onChange={(v) => toggleSubState(v as SubscriptionStatus)}
                          options={[
                            { value: 'ACTIVO', label: 'Activa', badgeTone: 'emerald' },
                            { value: 'TRIAL', label: 'Prueba', badgeTone: 'blue' },
                            { value: 'PAST_DUE', label: 'Pago pendiente', badgeTone: 'amber' },
                            { value: 'SUSPENDIDO', label: 'Suspendida', badgeTone: 'rose' },
                          ]}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  setEmpAuthOpen(true);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
              >
                Cambiar usuario / Acceso de empleado
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  onNavigateCommercial('/pricing');
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
              >
                Ver planes y facturación
              </button>
              <a
                href={landingUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setAccountMenuOpen(false)}
                className="block w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 font-semibold text-slate-700"
              >
                Abrir Portal Comercial ↗
              </a>
            </div>
          </div>
        )}
      </div>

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
