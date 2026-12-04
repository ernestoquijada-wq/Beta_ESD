import React from 'react';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import type {
  B2BCommercialLead,
  CommercialLeadCrmStatus,
  RadarSaludTenant,
} from '../../core/types/domain';

export interface CustomerSuccessRadarPanelProps {
  radarEntries: RadarSaludTenant[];
  commercialLeads: B2BCommercialLead[];
  onUpdateLeadStatus?: (idSolicitud: string, nextStatus: CommercialLeadCrmStatus) => void;
  onConvertLeadToOrder?: (idSolicitud: string) => void;
}

/**
 * Control Plane: Radar de Salud por Organización -> Tenant -> Site + Embudo CRM In-App.
 */
export const CustomerSuccessRadarPanel: React.FC<CustomerSuccessRadarPanelProps> = ({
  radarEntries,
  commercialLeads,
  onUpdateLeadStatus,
  onConvertLeadToOrder,
}) => {
  return (
    <div className="space-y-4">
      <Card className="p-3.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
          <div className="flex items-center gap-2">
            <BrandIcon name="activity" size={15} className="text-amber-600" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-primary)]">
                Radar de Salud Operativa (Org / Tenant / Site)
              </h3>
              <p className="text-[11px] text-[var(--token-text-muted)]">
                Identifica plantas con mayor deriva predictiva log10 y reincidencia CAPA para soporte proactivo.
              </p>
            </div>
          </div>
          <span className="font-mono text-[11px] font-semibold text-[var(--token-text-secondary)]">
            {radarEntries.length} sites monitoreados
          </span>
        </div>

        <div className="mt-2 divide-y divide-[var(--token-border-subtle)]">
          {radarEntries.length === 0 ? (
            <div className="py-5 text-center text-xs text-[var(--token-text-muted)]">
              Sin alertas activas en el radar de Customer Success.
            </div>
          ) : (
            radarEntries.map((row) => {
              const critical = row.health_score < 60;
              return (
                <div
                  key={row.id_radar}
                  className="py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-bold text-[var(--token-text-primary)]">
                        {row.razon_social || row.org_id}
                      </span>
                      <span className="text-[var(--token-text-muted)]">/</span>
                      <span className="font-mono text-[var(--token-text-secondary)]">
                        {row.tenant_id}
                      </span>
                      <span className="text-[var(--token-text-muted)]">/</span>
                      <span className="rounded bg-[var(--token-surface-subtle)] px-1.5 py-0.5 font-semibold">
                        {row.nombre_planta || row.id_planta}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--token-text-secondary)]">
                      Síntoma dominante: {row.sintoma_dominante || 'Sin anomalía dominante'} ·{' '}
                      Rechazo 30d: {row.tasa_rechazo_30d_pct}% · Derivas log10:{' '}
                      {row.activos_deriva_critica} · Reincidentes CAPA: {row.tickets_reincidentes}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-bold tabular-nums ${
                      critical
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    Health {row.health_score}/100
                  </span>
                </div>
              );
            })
          )}
        </div>
      </Card>

      <Card className="p-3.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
          <div className="flex items-center gap-2">
            <BrandIcon name="wrench" size={15} className="text-[var(--token-brand-primary)]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-primary)]">
              Solicitudes Comerciales & Asesorías B2B ({commercialLeads.length})
            </h3>
          </div>
        </div>

        <div className="mt-2 divide-y divide-[var(--token-border-subtle)]">
          {commercialLeads.length === 0 ? (
            <div className="py-5 text-center text-xs text-[var(--token-text-muted)]">
              No hay solicitudes comerciales registradas aún.
            </div>
          ) : (
            commercialLeads.map((lead) => (
              <div
                key={lead.id_solicitud}
                className="py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-mono font-bold text-[var(--token-text-primary)]">
                      {lead.id_solicitud}
                    </span>
                    <span className="rounded bg-[var(--token-surface-subtle)] px-1.5 py-0.5 font-semibold">
                      {lead.origen_disparo}
                    </span>
                    <span className="text-[var(--token-text-muted)]">
                      {lead.tenant_id} · {lead.id_planta} · {lead.solicitante_email}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-[var(--token-text-primary)]">
                    {lead.titulo_solucion || lead.id_solucion}
                  </p>
                  <p className="text-[11px] text-[var(--token-text-muted)] truncate">
                    {lead.contexto_tecnico_json?.sintoma_detectado || 'Contexto técnico adjunto'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onConvertLeadToOrder && (
                    <button
                      type="button"
                      onClick={() => onConvertLeadToOrder(lead.id_solicitud)}
                      className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-100 cursor-pointer"
                    >
                      Convertir en Pedido
                    </button>
                  )}
                  {onUpdateLeadStatus ? (
                    <div className="w-44 shrink-0">
                      <EnterpriseSelect
                        size="xs"
                        searchable={false}
                        value={lead.estado_crm}
                        onChange={(v) =>
                          onUpdateLeadStatus(lead.id_solicitud, v as CommercialLeadCrmStatus)
                        }
                        options={[
                          { value: 'NUEVA', label: 'NUEVA', badgeTone: 'blue' },
                          { value: 'ASIGNADA_INGENIERIA', label: 'ASIGNADA_INGENIERIA', badgeTone: 'amber' },
                          { value: 'COTIZACION_ENVIADA', label: 'COTIZACION_ENVIADA', badgeTone: 'blue' },
                          { value: 'CERRADA_GANADA', label: 'CERRADA_GANADA', badgeTone: 'emerald' },
                          { value: 'DESCARTADA', label: 'DESCARTADA', badgeTone: 'rose' },
                        ]}
                      />
                    </div>
                  ) : (
                    <span className="rounded bg-[var(--token-surface-subtle)] px-2 py-1 text-[11px] font-bold">
                      {lead.estado_crm}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};
