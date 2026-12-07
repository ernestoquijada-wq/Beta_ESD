import React, { useState } from 'react';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import type {
  SsoGroupMapping,
  TenantPlaneRole,
  TenantStorageConfig,
  TriajePolicyConfig,
} from '../../core/types/domain';

export interface SsoFederationGovernancePanelProps {
  mappings: SsoGroupMapping[];
  storageConfig?: TenantStorageConfig | null;
  triajePolicy?: TriajePolicyConfig | null;
  availableSites: Array<{ id_planta: string; nombre_planta: string }>;
  onSaveMapping: (mapping: SsoGroupMapping) => Promise<void> | void;
  onSaveTriajePolicy?: (policy: Partial<TriajePolicyConfig>) => Promise<void> | void;
}

/**
 * Tenant Plane (Client Admin): Gobernanza de Group Claims AD/Google -> Roles/Sites,
 * custodia binaria (BYOS / Managed KMS) y política híbrida InfoSec de Triaje QR (`/report`).
 */
export const SsoFederationGovernancePanel: React.FC<
  SsoFederationGovernancePanelProps
> = ({ mappings, storageConfig, triajePolicy, availableSites, onSaveMapping, onSaveTriajePolicy }) => {
  const [groupId, setGroupId] = useState('');
  const [groupLabel, setGroupLabel] = useState('');
  const [role, setRole] = useState<TenantPlaneRole>('SUPERVISOR');
  const [siteId, setSiteId] = useState('GLOBAL');
  const [saving, setSaving] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);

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
                Inicio de Sesión Corporativo (Microsoft Entra ID / Google / Okta)
              </h3>
              <p className="text-[11px] text-[var(--token-text-muted)]">
                Asocia los grupos de tu directorio corporativo para asignar perfiles y plantas automáticamente al iniciar sesión.
              </p>
            </div>
          </div>

          {storageConfig && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--token-text-secondary)]">
                <BrandIcon name="database" size={12} />
                Resguardo de evidencias: {storageConfig.storage_provider}
              </span>
              {storageConfig.regulatory_profile && (
                <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-800">
                  Archivo inmutable: {storageConfig.regulatory_profile}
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
            placeholder="ID de Grupo Corporativo (Entra ID / Google)"
            className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5 font-mono"
          />
          <input
            type="text"
            required
            value={groupLabel}
            onChange={(e) => setGroupLabel(e.target.value)}
            placeholder="Nombre legible (ej. Calidad Planta GDL)"
            className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5"
          />
          <EnterpriseSelect
            searchable={false}
            value={role}
            onChange={(v) => setRole(v as TenantPlaneRole)}
            options={[
              { value: 'CLIENT_ADMIN', label: 'Administrador General' },
              { value: 'SUPERVISOR', label: 'Supervisor de Planta' },
              { value: 'TECNICO_CAPA', label: 'Especialista Acciones Correctivas (CAPA)' },
              { value: 'AUDITOR', label: 'Auditor de Piso' },
            ]}
          />
          <div className="flex gap-2">
            <div className="flex-1">
              <EnterpriseSelect
                value={siteId}
                onChange={(v) => setSiteId(v)}
                options={[
                  { value: 'GLOBAL', label: 'Todas las Plantas', badge: 'TODAS', badgeTone: 'blue' },
                  ...availableSites.map((s) => ({ value: s.id_planta, label: s.nombre_planta, meta: s.id_planta })),
                ]}
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[var(--token-brand-primary)] px-3 py-1.5 font-semibold text-white shrink-0"
            >
              {saving ? '...' : 'Asociar'}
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
                  Planta: {m.mapped_site_id}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Seguridad para Reporte Rápido por Código QR */}
      <Card className="p-3.5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <BrandIcon name="qr" size={16} className="text-[var(--token-brand-primary)] mt-0.5 shrink-0" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-primary)]">
                Seguridad para Reporte Rápido por Código QR
              </h3>
              <p className="text-[11px] text-[var(--token-text-muted)]">
                Por defecto se permite <strong>código QR verificado sin contraseña</strong> (con protección anti-spam) para reportar fallas en segundos desde piso. Activa este control si tu política de seguridad exige sesión corporativa para reportar hallazgos.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={savingPolicy || !onSaveTriajePolicy}
            onClick={async () => {
              if (!onSaveTriajePolicy) return;
              setSavingPolicy(true);
              try {
                await onSaveTriajePolicy({
                  require_sso_for_qr_report: !triajePolicy?.require_sso_for_qr_report,
                  rate_limit_max_per_10m: triajePolicy?.rate_limit_max_per_10m ?? 5,
                });
              } finally {
                setSavingPolicy(false);
              }
            }}
            className={`px-3 py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer shrink-0 transition-colors disabled:opacity-50 ${
              triajePolicy?.require_sso_for_qr_report
                ? 'bg-indigo-600 text-white border-indigo-700'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            {savingPolicy
              ? 'Guardando...'
              : triajePolicy?.require_sso_for_qr_report
                ? 'Exigiendo Sesión Corporativa'
                : 'QR Verificado (Sin Contraseña)'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--token-border-subtle)] text-[11px] text-[var(--token-text-secondary)]">
          <span>
            Protección anti-spam activa: máx.{' '}
            <strong className="font-mono">{triajePolicy?.rate_limit_max_per_10m ?? 5} reportes</strong>{' '}
            por estación cada 10 minutos.
          </span>
          <span className="font-mono text-[10px] text-[var(--token-text-muted)]">
            Modo actual: {triajePolicy?.require_sso_for_qr_report ? 'Solo sesión corporativa' : 'QR verificado con protección anti-spam'}
          </span>
        </div>
      </Card>
    </div>
  );
};
