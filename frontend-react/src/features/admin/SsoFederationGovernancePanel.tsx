import React, { useState } from 'react';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import type {
  SsoGroupMapping,
  TenantPlaneRole,
  TenantStorageConfig,
} from '../../core/types/domain';

export interface SsoFederationGovernancePanelProps {
  mappings: SsoGroupMapping[];
  storageConfig?: TenantStorageConfig | null;
  availableSites: Array<{ id_planta: string; nombre_planta: string }>;
  onSaveMapping: (mapping: SsoGroupMapping) => Promise<void> | void;
}

/**
 * Tenant Plane (Client Admin): Gobernanza de Group Claims AD/Google -> Roles/Sites
 * y visibilidad del modo de custodia binaria (BYOS / Managed KMS).
 */
export const SsoFederationGovernancePanel: React.FC<
  SsoFederationGovernancePanelProps
> = ({ mappings, storageConfig, availableSites, onSaveMapping }) => {
  const [groupId, setGroupId] = useState('');
  const [groupLabel, setGroupLabel] = useState('');
  const [role, setRole] = useState<TenantPlaneRole>('SUPERVISOR');
  const [siteId, setSiteId] = useState('GLOBAL');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupId.trim() || !groupLabel.trim()) return;
    setSaving(true);
    try {
      await onSaveMapping({
        id_sso: 'DEFAULT_SSO',
        external_group_id: groupId.trim(),
        external_group_label: groupLabel.trim(),
        mapped_role: role,
        mapped_site_id: siteId,
        precedence_order: 50,
        activo: true,
      });
      setGroupId('');
      setGroupLabel('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <Card className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
          <div className="flex items-center gap-2">
            <BrandIcon name="lock" size={15} className="text-[var(--token-brand-primary)]" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-primary)]">
                Mapeo de Grupos Corporativos (Entra ID / Google / Okta)
              </h3>
              <p className="text-[11px] text-[var(--token-text-muted)]">
                Las bajas y cambios de grupo en tu AD se sincronizan vía JIT y SCIM 2.0.
              </p>
            </div>
          </div>

          {storageConfig && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--token-text-secondary)]">
                <BrandIcon name="database" size={12} />
                Custodia: {storageConfig.storage_provider}
              </span>
              {storageConfig.regulatory_profile && (
                <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-800">
                  WORM: {storageConfig.regulatory_profile}
                </span>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
          <input
            type="text"
            required
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            placeholder="OID / ID Grupo AD o Google"
            className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5 font-mono"
          />
          <input
            type="text"
            required
            value={groupLabel}
            onChange={(e) => setGroupLabel(e.target.value)}
            placeholder="Nombre legible (ej. SG-ESD-GDL)"
            className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as TenantPlaneRole)}
            className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5"
          >
            <option value="CLIENT_ADMIN">CLIENT_ADMIN</option>
            <option value="SUPERVISOR">SUPERVISOR</option>
            <option value="TECNICO_CAPA">TECNICO_CAPA</option>
            <option value="AUDITOR">AUDITOR</option>
          </select>
          <div className="flex gap-2">
            <select
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              className="flex-1 rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2 py-1.5"
            >
              <option value="GLOBAL">GLOBAL (Todas las Plantas)</option>
              {availableSites.map((s) => (
                <option key={s.id_planta} value={s.id_planta}>
                  {s.nombre_planta}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[var(--token-brand-primary)] px-3 py-1.5 font-semibold text-white shrink-0"
            >
              {saving ? '...' : 'Mapear'}
            </button>
          </div>
        </form>

        <div className="divide-y divide-[var(--token-border-subtle)]">
          {mappings.map((m, idx) => (
            <div
              key={m.id_mapping || `${m.external_group_id}-${idx}`}
              className="py-2 flex items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-semibold text-[var(--token-text-primary)]">
                  {m.external_group_label}
                </span>
                <span className="ml-2 font-mono text-[11px] text-[var(--token-text-muted)]">
                  {m.external_group_id}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="rounded bg-[var(--token-surface-subtle)] px-2 py-0.5 font-bold">
                  {m.mapped_role}
                </span>
                <span className="font-mono text-[var(--token-text-secondary)]">
                  Site: {m.mapped_site_id}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
