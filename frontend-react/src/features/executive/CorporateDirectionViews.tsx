import React, { useEffect, useState } from 'react';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type { ExecutiveDirectionOverviewResponse } from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { UxFrictionDashboardPanel } from '../support/UxFrictionDashboardPanel';
import { SelfServiceBiCanvasPanel } from '../bi/SelfServiceBiCanvasPanel';

function fmtUsd(v: number): string {
  return `$${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/**
 * ============================================================================
 * 📊 ESPACIO 3 · INGRESOS Y SUSCRIPCIONES (Dirección Corporativa)
 * ============================================================================
 */
export const RevenueSubscriptionsView: React.FC = () => {
  const { repositories } = useEnterpriseContext();
  const [overview, setOverview] = useState<ExecutiveDirectionOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    repositories.executive
      .getDirectionOverview()
      .then((res) => {
        if (res?.success) setOverview(res);
      })
      .finally(() => setLoading(false));
  }, [repositories]);

  if (loading || !overview) {
    return <Card className="p-6 text-xs text-slate-500">Cargando tablero ejecutivo de ingresos...</Card>;
  }

  const { kpis, regional_growth: regional, can_view_margins: canMargins } = overview;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h2 className="text-base font-extrabold text-slate-900">Ingresos y Suscripciones</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Resumen ejecutivo de ingresos recurrentes, cuentas activas, ventas de catálogo y crecimiento por región comercial.
        </p>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="text-[11px] font-semibold text-slate-500">Ingreso Mensual Recurrente (MRR)</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{fmtUsd(kpis.mrr_usd)}</div>
          <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">ARR Estimado: {fmtUsd(kpis.arr_usd)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold text-slate-500">Cuentas Activas / En Prueba</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {kpis.cuentas_activas} <span className="text-sm font-bold text-sky-700">/ {kpis.cuentas_trial} trial</span>
          </div>
          <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
            En riesgo de cobro: {kpis.cuentas_riesgo_pago}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold text-slate-500">Pedidos Cerrados / Entregados</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{fmtUsd(kpis.pedidos_cerrados_usd)}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Pipeline abierto: {fmtUsd(kpis.pipeline_cotizaciones_usd)}
          </div>
        </Card>
        {canMargins ? (
          <Card className="p-4 border-indigo-200 bg-indigo-50/40">
            <div className="text-[11px] font-semibold text-indigo-800">Margen Promedio de Pedidos</div>
            <div className="text-2xl font-extrabold text-indigo-900 mt-1">
              {kpis.margen_promedio_pct !== null ? `${kpis.margen_promedio_pct}%` : '—'}
            </div>
            <div className="text-[11px] text-indigo-700 mt-0.5">Visibilidad exclusiva Dirección</div>
          </Card>
        ) : (
          <Card className="p-4">
            <div className="text-[11px] font-semibold text-slate-500">Cotizaciones en Curso</div>
            <div className="text-2xl font-extrabold text-sky-700 mt-1">{fmtUsd(kpis.pipeline_cotizaciones_usd)}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Oportunidades comerciales activas</div>
          </Card>
        )}
      </div>

      <Card className="p-4 overflow-x-auto">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-3">
          Crecimiento por Región Operativa
        </h3>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] text-slate-500">
              <th className="py-2 pr-3 font-bold">Región</th>
              <th className="py-2 pr-3 font-bold text-right">Cuentas Activas</th>
              <th className="py-2 pr-3 font-bold text-right">En Prueba</th>
              <th className="py-2 pr-3 font-bold text-right">MRR Mensual</th>
              <th className="py-2 font-bold text-right">Pedidos Cerrados</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {regional.map((r) => (
              <tr key={r.pod_code} className="hover:bg-slate-50/70">
                <td className="py-2.5 pr-3">
                  <div className="font-bold text-slate-900">{r.pod_nombre}</div>
                  <div className="text-[10px] font-mono text-slate-500">{r.pod_code}</div>
                </td>
                <td className="py-2.5 pr-3 text-right font-bold text-emerald-700">{r.cuentas_activas}</td>
                <td className="py-2.5 pr-3 text-right font-semibold text-sky-700">{r.cuentas_trial}</td>
                <td className="py-2.5 pr-3 text-right font-bold text-slate-900">{fmtUsd(r.mrr_usd)}</td>
                <td className="py-2.5 text-right font-bold text-slate-800">{fmtUsd(r.pedidos_cerrados_usd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

/**
 * ============================================================================
 * 🏭 ESPACIO 3 · PRODUCTOS, DEMANDA Y PROVEEDORES
 * ============================================================================
 */
export const ProductDemandSuppliersView: React.FC = () => {
  const { repositories } = useEnterpriseContext();
  const [overview, setOverview] = useState<ExecutiveDirectionOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    repositories.executive
      .getDirectionOverview()
      .then((res) => {
        if (res?.success) setOverview(res);
      })
      .finally(() => setLoading(false));
  }, [repositories]);

  if (loading || !overview) {
    return <Card className="p-6 text-xs text-slate-500">Cargando ranking de productos y proveedores...</Card>;
  }

  const { product_demand_ranking: ranking, suppliers_summary: suppliers, can_view_margins: canMargins } = overview;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h2 className="text-base font-extrabold text-slate-900">Productos, Demanda y Proveedores</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Descubre qué insumos, equipos RTLS y servicios solicitan más tus clientes, junto con el cumplimiento de entrega de tus proveedores.
        </p>
      </Card>

      <Card className="p-4 overflow-x-auto">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-3">
          Ranking de Productos y Servicios más Solicitados
        </h3>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] text-slate-500">
              <th className="py-2 pr-3 font-bold">#</th>
              <th className="py-2 pr-3 font-bold">Artículo / SKU</th>
              <th className="py-2 pr-3 font-bold">Proveedor</th>
              <th className="py-2 pr-3 font-bold text-right">Unidades</th>
              <th className="py-2 pr-3 font-bold text-right">Pedidos</th>
              <th className="py-2 pr-3 font-bold text-right">Ingresos USD</th>
              {canMargins && (
                <>
                  <th className="py-2 pr-3 font-bold text-right text-indigo-700">Margen Bruto</th>
                  <th className="py-2 font-bold text-right text-indigo-700">Margen %</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ranking.map((row, idx) => (
              <tr key={row.item_id} className="hover:bg-slate-50/70">
                <td className="py-2.5 pr-3 font-extrabold text-slate-400">{idx + 1}</td>
                <td className="py-2.5 pr-3">
                  <div className="font-bold text-slate-900">{row.nombre}</div>
                  <div className="text-[10px] font-mono text-slate-500">{row.sku}</div>
                </td>
                <td className="py-2.5 pr-3 text-slate-600">{row.supplier_nombre}</td>
                <td className="py-2.5 pr-3 text-right font-semibold">{row.unidades_solicitadas}</td>
                <td className="py-2.5 pr-3 text-right font-semibold">{row.total_pedidos}</td>
                <td className="py-2.5 pr-3 text-right font-bold text-slate-900">{fmtUsd(row.ingresos_usd)}</td>
                {canMargins && (
                  <>
                    <td className="py-2.5 pr-3 text-right font-bold text-indigo-700">
                      {typeof row.margen_bruto_usd === 'number' ? fmtUsd(row.margen_bruto_usd) : '—'}
                    </td>
                    <td className="py-2.5 text-right font-extrabold text-emerald-700">
                      {typeof row.margen_pct === 'number' ? `${row.margen_pct}%` : '—'}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="p-4">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-3">
          Desempeño de Proveedores Aliados
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {suppliers.map((sup) => (
            <div
              key={sup.supplier_id}
              className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs font-extrabold text-slate-900">{sup.nombre_comercial}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Categoría: {sup.categoria_principal.replace(/_/g, ' ')} · Entrega: {sup.lead_time_dias} días
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-extrabold text-emerald-700">{sup.sla_cumplimiento_pct}% SLA</div>
                <div className="text-[11px] text-slate-500">{sup.pedidos_asociados} pedido(s)</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

/**
 * ============================================================================
 * ✨ ESPACIO 3 · MEJORA CONTINUA DEL PRODUCTO (Experiencia UX + Analítica 360°)
 * ============================================================================
 */
export const ProductImprovementView: React.FC = () => {
  const [subView, setSubView] = useState<'ux' | 'bi'>('ux');

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Mejora Continua del Producto</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Analiza la experiencia real de los usuarios en plataforma y construye reportes ejecutivos 360° sin depender de TI.
          </p>
        </div>
        <div className="flex gap-1.5 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setSubView('ux')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition ${
              subView === 'ux' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
            }`}
          >
            Experiencia y Adopción
          </button>
          <button
            type="button"
            onClick={() => setSubView('bi')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition ${
              subView === 'bi' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
            }`}
          >
            Analítica Ejecutiva 360°
          </button>
        </div>
      </Card>

      {subView === 'ux' ? <UxFrictionDashboardPanel /> : <SelfServiceBiCanvasPanel planeScope="CONTROL" />}
    </div>
  );
};
