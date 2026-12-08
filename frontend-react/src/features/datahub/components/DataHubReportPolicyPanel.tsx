import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  ReportExportFormat,
  ReportExportPolicy,
  ReportExportTimeScope,
} from '../../../core/types/domain';
import { Card, Switch } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';

const DEFAULT_REPORT_POLICY: ReportExportPolicy = {
  default_format: 'PDF',
  time_scope: 'LAST_90_DAYS',
  max_records_per_section: 25,
  allow_user_override_in_drawer: true,
  include_compliance_kpi_header: true,
  sections: {
    general_info: true,
    technical_readings: true,
    capa_resolutions: true,
  },
};

interface DataHubReportPolicyPanelProps {
  onPolicySaved?: (policy: ReportExportPolicy) => void;
}

export const DataHubReportPolicyPanel: React.FC<DataHubReportPolicyPanelProps> = ({
  onPolicySaved,
}) => {
  const { repositories } = useEnterpriseContext();
  const [policy, setPolicy] = useState<ReportExportPolicy>(DEFAULT_REPORT_POLICY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await repositories.admin.getReportExportPolicy?.();
        if (active && res?.success && res.policy) {
          setPolicy(res.policy);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [repositories]);

  const updatePolicy = (patch: Partial<ReportExportPolicy>) => {
    setPolicy((prev) => ({
      ...prev,
      ...patch,
      sections: {
        ...prev.sections,
        ...(patch.sections || {}),
      },
    }));
  };

  const handleSave = async () => {
    if (!repositories.admin.saveReportExportPolicy) return;
    setSaving(true);
    try {
      const res = await repositories.admin.saveReportExportPolicy(policy);
      if (res?.success && res.policy) {
        setPolicy(res.policy);
        onPolicySaved?.(res.policy);
        toast.success('Política de Reportes PDF/Excel guardada correctamente');
      } else {
        toast.error(res?.error || 'No se pudo guardar la política de reportes.');
      }
    } finally {
      setSaving(false);
    }
  };

  const enabledSegmentsCount = [
    policy.sections.general_info,
    policy.sections.technical_readings,
    policy.sections.capa_resolutions,
  ].filter(Boolean).length;

  if (loading) {
    return (
      <Card className="p-6 text-xs text-[var(--token-text-muted)]">
        Cargando política de reportes y exportación de expedientes...
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
        <div>
          <h3 className="text-sm font-bold text-[var(--token-text-primary)]">
            Política Corporativa de Reportes y Expedientes (PDF / Excel)
          </h3>
          <p className="text-xs text-[var(--token-text-muted)]">
            Gobierno centralizado en Configuración Organizacional: controla el formato, alcance histórico y trazabilidad de los expedientes técnicos.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          {saving ? 'Guardando...' : 'Guardar Política de Reportes'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-5 space-y-4">
          <div>
            <h4 className="text-sm font-semibold text-[var(--token-text-primary)]">
              Alcance y Formato Corporativo
            </h4>
            <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
              Evita lecturas innecesarias a la base de datos acotando los expedientes técnicos S20.20.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--token-text-secondary)] mb-1">
              Formato por defecto
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['PDF', 'XLSX'] as ReportExportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => updatePolicy({ default_format: fmt })}
                  className={`px-3 py-2 rounded-[var(--token-radius-md)] border text-xs font-medium transition-colors cursor-pointer ${
                    policy.default_format === fmt
                      ? 'bg-[var(--token-brand-primary)] text-[var(--token-brand-primary-fg)] border-[var(--token-brand-primary)]'
                      : 'bg-[var(--token-surface-card)] text-[var(--token-text-secondary)] border-[var(--token-border-subtle)] hover:bg-[var(--token-surface-hover)]'
                  }`}
                >
                  {fmt === 'PDF' ? 'PDF Ejecutivo' : 'Excel (.xlsx)'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--token-text-secondary)] mb-1">
              Ventana histórica
            </label>
            <EnterpriseSelect
              searchable={false}
              value={policy.time_scope}
              onChange={(v) =>
                updatePolicy({
                  time_scope: v as ReportExportTimeScope,
                })
              }
              options={[
                { value: 'LAST_30_DAYS', label: 'Últimos 30 días' },
                { value: 'LAST_90_DAYS', label: 'Últimos 90 días (Trimestral)' },
                { value: 'LAST_10_AUDITS', label: 'Últimas 10 auditorías' },
                { value: 'LAST_12_MONTHS', label: 'Últimos 12 meses' },
                { value: 'ALL_HISTORY', label: 'Historial completo' },
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--token-text-secondary)] mb-1">
              Máximo de registros por sección ({policy.max_records_per_section})
            </label>
            <input
              type="number"
              min={5}
              max={200}
              value={policy.max_records_per_section}
              onChange={(e) =>
                updatePolicy({
                  max_records_per_section: Math.max(5, Math.min(200, Number(e.target.value) || 25)),
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
            />
          </div>

          <div className="pt-2 border-t border-[var(--token-border-subtle)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--token-text-primary)]">
                  Incluir encabezado KPI de cumplimiento
                </p>
                <p className="text-[11px] text-[var(--token-text-muted)]">
                  Agrega resumen ejecutivo S20.20 al inicio del reporte.
                </p>
              </div>
              <Switch
                checked={policy.include_compliance_kpi_header}
                onChange={(next) => updatePolicy({ include_compliance_kpi_header: next })}
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--token-text-primary)]">
                  Permitir ajuste rápido en Drawer
                </p>
                <p className="text-[11px] text-[var(--token-text-muted)]">
                  Autoriza elegir segmentos puntuales al descargar.
                </p>
              </div>
              <Switch
                checked={policy.allow_user_override_in_drawer}
                onChange={(next) => updatePolicy({ allow_user_override_in_drawer: next })}
              />
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-7 divide-y divide-[var(--token-border-subtle)] overflow-hidden">
          <div className="px-5 py-4 bg-[var(--token-surface-subtle)]">
            <h4 className="text-sm font-semibold text-[var(--token-text-primary)]">
              Trazabilidad Segmentada del Expediente ({enabledSegmentsCount}/3 activas)
            </h4>
          </div>

          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div>
              <h5 className="text-sm font-medium text-[var(--token-text-primary)]">
                1. Información General y Vigencia
              </h5>
              <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                Identidad del activo, zona EPA, protocolo ANSI/ESD S20.20 y % cumplimiento.
              </p>
            </div>
            <Switch
              checked={policy.sections.general_info}
              onChange={(next) =>
                updatePolicy({
                  sections: { ...policy.sections, general_info: next },
                })
              }
            />
          </div>

          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div>
              <h5 className="text-sm font-medium text-[var(--token-text-primary)]">
                2. Lecturas Técnicas (Magnitudes Científicas)
              </h5>
              <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                Mediciones cuantitativas (Ohms / Volts) e iteraciones por auditoría.
              </p>
            </div>
            <Switch
              checked={policy.sections.technical_readings}
              onChange={(next) =>
                updatePolicy({
                  sections: { ...policy.sections, technical_readings: next },
                })
              }
            />
          </div>

          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div>
              <h5 className="text-sm font-medium text-[var(--token-text-primary)]">
                3. Historial de Resoluciones y CAPA
              </h5>
              <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                Causa raíz (RCA), acciones correctivas y lecturas post-reparación.
              </p>
            </div>
            <Switch
              checked={policy.sections.capa_resolutions}
              onChange={(next) =>
                updatePolicy({
                  sections: { ...policy.sections, capa_resolutions: next },
                })
              }
            />
          </div>
        </Card>
      </div>
    </div>
  );
};
