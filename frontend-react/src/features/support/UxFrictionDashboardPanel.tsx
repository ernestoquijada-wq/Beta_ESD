import React, { useEffect, useState } from 'react';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type { UxFrictionDashboardResponse } from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';

export const UxFrictionDashboardPanel: React.FC = () => {
  const { repositories } = useEnterpriseContext();
  const [data, setData] = useState<UxFrictionDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await repositories.support.getUxFrictionDashboard();
      if (res?.success) setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [repositories]);

  if (loading) {
    return <Card className="p-6 text-xs text-slate-500">Consolidando telemetría Zero-PII (k ≥ 3)...</Card>;
  }

  if (!data) {
    return <Card className="p-6 text-xs text-rose-600">No autorizado para consultar Fricción UX.</Card>;
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">
            Dashboard de Fricción UX &amp; Adopción de Producto (Zero-PII · k ≥ {data.k_anonymity_min})
          </h2>
          <p className="text-xs text-slate-500">
            Consolida dudas frecuentes del Copiloto (`PRODUCT_DOCS`), bloqueos de validación (Gatekeeper CAPA, calibración) y tiempos de resolución sin exponer identidades ni datos de planta.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
            k-Anonymity Activo (k ≥ {data.k_anonymity_min})
          </span>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-bold">
            Suprimidos &lt; k: {data.suppressed_below_k}
          </span>
        </div>
      </Card>

      {/* Clústeres de Fricción UX Anonimizados */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
          Clústeres de Fricción UX Validados ({data.clusters.length} publicados de {data.total_raw_clusters} crudos)
        </div>
        <div className="divide-y divide-slate-100">
          {data.clusters.map((c) => (
            <div key={c.cluster_id} className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold uppercase">
                    {c.modulo}
                  </span>
                  <span className="font-bold text-slate-900">{c.componente}</span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-mono text-[10px] font-bold">
                    {c.event_type}
                  </span>
                </div>
                <p className="text-slate-600">{c.etiqueta_anonimizada}</p>
              </div>
              <div className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                <span className="px-2 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 font-bold">
                  {c.total_eventos} eventos
                </span>
                <span className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                  {c.distinct_tenants} tenants
                </span>
                <span className="px-2 py-1 rounded bg-slate-100 text-slate-700">
                  {c.avg_resolution_min} min avg
                </span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Roadmap de Producto */}
        <Card className="p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">Prioridades para Roadmap de Producto</h3>
          <div className="space-y-2 text-xs">
            {data.roadmap_priorities.map((r, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] font-bold uppercase text-indigo-700">
                    Módulo {r.modulo} · Impacto: {r.impacto_tenants} clientes
                  </div>
                  <div className="text-slate-800 font-semibold mt-0.5">{r.accion_producto}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold shrink-0 ${
                    r.prioridad === 'ALTA'
                      ? 'bg-rose-100 text-rose-700'
                      : r.prioridad === 'MEDIA'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {r.prioridad}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Oportunidades B2B de Capacitación */}
        <Card className="p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">Oportunidades B2B de Capacitación &amp; Servicios</h3>
          <div className="space-y-2 text-xs">
            {data.b2b_training_opportunities.map((op, idx) => (
              <div key={idx} className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-950">{op.titulo}</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold">
                    {op.tenants_impactados} tenants
                  </span>
                </div>
                <p className="text-slate-700">{op.propuesta_servicio}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};
