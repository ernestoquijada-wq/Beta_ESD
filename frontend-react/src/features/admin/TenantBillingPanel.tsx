import React, { useEffect, useMemo, useState } from 'react';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type { TenantBillingOverview } from '../../core/types/domain';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';

export interface TenantBillingPanelProps {
  onNavigateToCheckout: () => void;
}

function formatMinorUnits(minorUnits: number, currency: string = 'USD'): string {
  const major = (Number(minorUnits) || 0) / 100;
  try {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(major);
  } catch {
    return `$${major.toFixed(2)} ${currency}`;
  }
}

/**
 * ============================================================================
 * 🧾 TENANT PLANE — VISTA ADMINISTRATIVA: SUSCRIPCIÓN Y FACTURACIÓN
 * ============================================================================
 * Visible EXCLUSIVAMENTE para CLIENT_ADMIN (y ADMIN / SAAS_OWNER).
 * Mantiene limpia la interfaz operativa para supervisores, técnicos y auditores.
 */
export const TenantBillingPanel: React.FC<TenantBillingPanelProps> = ({
  onNavigateToCheckout,
}) => {
  const { repositories, canManageBilling, entitlements } = useEnterpriseContext();
  const [overview, setOverview] = useState<TenantBillingOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!canManageBilling) {
      setLoading(false);
      return;
    }
    let active = true;
    repositories.billing
      .getTenantBillingOverview()
      .then((res) => {
        if (active && res?.success) setOverview(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canManageBilling, repositories]);

  const sub = overview?.subscription || entitlements;

  const trialDaysRemaining = useMemo(() => {
    if (!sub?.trial_ends_at) return null;
    const diffMs = new Date(sub.trial_ends_at).getTime() - Date.now();
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }, [sub?.trial_ends_at]);

  if (!canManageBilling) {
    return (
      <Card className="p-5 text-xs text-[var(--token-text-muted)]">
        Acceso restringido: solo el rol <strong>CLIENT_ADMIN</strong> puede consultar la suscripción y facturación de la organización.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--token-border-subtle)]">
          <div className="flex items-center gap-2">
            <BrandIcon name="shield" size={16} className="text-[var(--token-brand-primary)]" />
            <div>
              <h2 className="text-sm font-bold">Suscripción y Facturación</h2>
              <p className="text-[11px] text-[var(--token-text-muted)]">
                Administración contractual exclusiva de CLIENT_ADMIN · Tenant {sub?.tenant_id || 'N/A'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onNavigateToCheckout}
            className="px-3 py-1.5 rounded-md bg-[var(--token-brand-primary)] text-white text-xs font-semibold hover:opacity-95 transition"
          >
            {sub?.estado_suscripcion === 'PAST_DUE' || sub?.estado_suscripcion === 'SUSPENDIDO'
              ? 'Regularizar pago ahora'
              : 'Actualizar plan o método de pago'}
          </button>
        </div>

        {loading ? (
          <div className="py-4 text-xs text-[var(--token-text-muted)]">Cargando estado de facturación...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-3 text-xs">
            <div className="p-3 rounded-lg bg-[var(--token-surface-canvas)] border border-[var(--token-border-subtle)]">
              <div className="text-[11px] text-[var(--token-text-muted)]">Plan Contratado</div>
              <div className="font-bold text-sm mt-0.5">{sub?.plan_nombre || sub?.plan_codigo || 'ENTERPRISE_AI'}</div>
            </div>
            <div className="p-3 rounded-lg bg-[var(--token-surface-canvas)] border border-[var(--token-border-subtle)]">
              <div className="text-[11px] text-[var(--token-text-muted)]">Estado</div>
              <div className="font-bold text-sm mt-0.5">
                {sub?.estado_suscripcion || 'ACTIVO'}
                {sub?.estado_suscripcion === 'TRIAL' && trialDaysRemaining !== null
                  ? ` (${trialDaysRemaining} días)`
                  : ''}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[var(--token-surface-canvas)] border border-[var(--token-border-subtle)]">
              <div className="text-[11px] text-[var(--token-text-muted)]">Moneda / Ciclo</div>
              <div className="font-bold font-mono text-sm mt-0.5">
                {sub?.currency_code || 'USD'} · {sub?.billing_cycle || 'MONTHLY'}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[var(--token-surface-canvas)] border border-[var(--token-border-subtle)]">
              <div className="text-[11px] text-[var(--token-text-muted)]">Método de Pago</div>
              <div className="font-bold font-mono text-sm mt-0.5">
                {sub?.payment_last4 ? `${sub.payment_brand || 'CARD'} •••• ${sub.payment_last4}` : 'Sin tarjeta vinculada'}
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Evidencia legal Clickwrap */}
      {overview?.clickwrap && (
        <Card className="p-4 text-xs space-y-1.5">
          <div className="font-bold">Evidencia de Aceptación Legal (Clickwrap)</div>
          <div className="text-[var(--token-text-secondary)]">
            Firmante: <strong>{overview.clickwrap.signer_name}</strong> ({overview.clickwrap.signer_email}) ·{' '}
            Terms {overview.clickwrap.terms_version} · Privacy {overview.clickwrap.privacy_version} · DPA {overview.clickwrap.dpa_version}
          </div>
          <div className="font-mono text-[11px] text-[var(--token-text-muted)] truncate">
            SHA-256: {overview.clickwrap.consent_digest_sha256}
          </div>
        </Card>
      )}

      {/* Historial de facturas */}
      <Card className="p-4 text-xs">
        <div className="font-bold pb-2 border-b border-[var(--token-border-subtle)]">
          Historial de Facturas
        </div>
        {!overview?.invoices || overview.invoices.length === 0 ? (
          <div className="py-4 text-[var(--token-text-muted)]">
            No existen facturas emitidas aún para este Tenant.
          </div>
        ) : (
          <div className="divide-y divide-[var(--token-border-subtle)]">
            {overview.invoices.map((inv) => (
              <div key={inv.id_invoice} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold">{inv.id_invoice}</span>
                  <span className="ml-2 text-[var(--token-text-muted)]">
                    {new Date(inv.issued_at).toLocaleDateString()} · {inv.plan_codigo}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold">
                    {formatMinorUnits(inv.total_minor_units, inv.currency_code)}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10px]">
                    {inv.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
