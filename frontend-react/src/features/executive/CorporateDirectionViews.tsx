import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type { ExecutiveDirectionOverviewResponse } from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import {
  SmartFilterExportBar,
  buildDynamicFacetOptions,
} from '../../shared/ui/SmartFilterExportBar';
import {
  exportTabularDatasetReport,
  type OperationalExportFormat,
} from '../../shared/utils/multiFormatReportExporter';
import { UxFrictionDashboardPanel } from '../support/UxFrictionDashboardPanel';
import { SelfServiceBiCanvasPanel } from '../bi/SelfServiceBiCanvasPanel';
import { AiFinOpsQuotaMonitorPanel } from './AiFinOpsQuotaMonitorPanel';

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
  const [revSearch, setRevSearch] = useState('');
  const [revTab, setRevTab] = useState<'revenue' | 'ai_finops'>('revenue');
  const [revFacets, setRevFacets] = useState<Record<string, string>>({
    pod: 'ALL',
    actividad: 'ALL',
  });

  useEffect(() => {
    setLoading(true);
    repositories.executive
      .getDirectionOverview()
      .then((res) => {
        if (res?.success) setOverview(res);
      })
      .finally(() => setLoading(false));
  }, [repositories]);

  const regionalAll = overview?.regional_growth || [];
  const filteredRegional = useMemo(() => {
    const q = revSearch.trim().toLowerCase();
    return regionalAll.filter((r) => {
      if (revFacets.pod !== 'ALL' && r.pod_code !== revFacets.pod) return false;
      if (revFacets.actividad === 'CON_INGRESO' && r.mrr_usd <= 0 && r.pedidos_cerrados_usd <= 0) return false;
      if (revFacets.actividad === 'CON_TRIAL' && r.cuentas_trial <= 0) return false;
      if (!q) return true;
      return `${r.pod_nombre} ${r.pod_code}`.toLowerCase().includes(q);
    });
  }, [regionalAll, revSearch, revFacets]);

  if (loading || !overview) {
    return <Card className="p-6 text-xs text-slate-500">Cargando tablero ejecutivo de ingresos...</Card>;
  }

  const { kpis, can_view_margins: canMargins } = overview;
  const scopedMrr = filteredRegional.reduce((acc, r) => acc + Number(r.mrr_usd || 0), 0);
  const scopedActive = filteredRegional.reduce((acc, r) => acc + Number(r.cuentas_activas || 0), 0);
  const scopedTrial = filteredRegional.reduce((acc, r) => acc + Number(r.cuentas_trial || 0), 0);
  const scopedClosedOrders = filteredRegional.reduce((acc, r) => acc + Number(r.pedidos_cerrados_usd || 0), 0);

  const handleExportRevenue = async (format: OperationalExportFormat) => {
    const res = await exportTabularDatasetReport(format, {
      filePrefix: 'ESD_Direccion_Ingresos_Regiones',
      title: 'Dirección Corporativa — Ingresos y Crecimiento Regional',
      filterSummary:
        Object.entries(revFacets)
          .filter(([, v]) => v !== 'ALL')
          .map(([k, v]) => `${k.toUpperCase()}: ${v}`)
          .join(' · ') || 'Todas las regiones comerciales',
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: ['Región / Pod', 'Código Pod', 'Cuentas Activas', 'En Prueba (Trial)', 'MRR USD', 'ARR Estimado USD', 'Pedidos Cerrados USD'],
      rows: filteredRegional.map((r) => [
        r.pod_nombre,
        r.pod_code,
        r.cuentas_activas,
        r.cuentas_trial,
        r.mrr_usd,
        r.mrr_usd * 12,
        r.pedidos_cerrados_usd,
      ]),
      kpis: [
        { label: 'MRR Mensual', value: fmtUsd(scopedMrr), accent: 'indigo' },
        { label: 'ARR Estimado', value: fmtUsd(scopedMrr * 12), accent: 'blue' },
        { label: 'Cuentas Activas', value: scopedActive, accent: 'emerald' },
        { label: 'Pedidos Cerrados', value: fmtUsd(scopedClosedOrders), accent: 'amber' },
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ejecutivo ${res.fileName} generado`, { description: res.hint });
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Ingresos y Suscripciones</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Resumen ejecutivo de ingresos recurrentes, cuentas activas, ventas de catálogo, crecimiento regional y costos/margen IA.
          </p>
        </div>
        <div className="flex gap-1.5 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setRevTab('revenue')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              revTab === 'revenue' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
            }`}
          >
            Ingresos y Regiones
          </button>
          <button
            type="button"
            onClick={() => setRevTab('ai_finops')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              revTab === 'ai_finops' ? 'bg-indigo-700 text-white' : 'text-slate-700 hover:bg-white'
            }`}
          >
            ⚡ Monitor FinOps IA
          </button>
        </div>
      </Card>

      {revTab === 'ai_finops' ? (
        <AiFinOpsQuotaMonitorPanel mode="executive" />
      ) : (
        <>

      <SmartFilterExportBar
        title="Filtro Ejecutivo"
        subtitle="Segmenta indicadores de MRR, ARR y cuentas por Pod regional y nivel de actividad, con exportación directa para junta directiva."
        searchValue={revSearch}
        onSearchChange={setRevSearch}
        searchPlaceholder="Buscar región comercial o código Pod..."
        facets={[
          { key: 'pod', label: 'Región / Pod', value: revFacets.pod, options: buildDynamicFacetOptions(regionalAll.map((r) => r.pod_code)) },
          {
            key: 'actividad',
            label: 'Foco de Crecimiento',
            value: revFacets.actividad,
            options: [
              { value: 'CON_INGRESO', label: 'Con ingresos activos (MRR / Pedidos)' },
              { value: 'CON_TRIAL', label: 'Con pruebas activas (Trial)' },
            ],
          },
        ]}
        onFacetChange={(k, v) => setRevFacets((prev) => ({ ...prev, [k]: v }))}
        totalCount={regionalAll.length}
        filteredCount={filteredRegional.length}
        onClearAll={() => {
          setRevSearch('');
          setRevFacets({ pod: 'ALL', actividad: 'ALL' });
        }}
        onExport={handleExportRevenue}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="text-[11px] font-semibold text-slate-500">Ingreso Mensual Recurrente (MRR)</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{fmtUsd(scopedMrr)}</div>
          <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">ARR Estimado: {fmtUsd(scopedMrr * 12)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold text-slate-500">Cuentas Activas / En Prueba</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {scopedActive} <span className="text-sm font-bold text-sky-700">/ {scopedTrial} trial</span>
          </div>
          <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
            En riesgo de cobro: {kpis.cuentas_riesgo_pago}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold text-slate-500">Pedidos Cerrados / Entregados</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{fmtUsd(scopedClosedOrders)}</div>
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
          Crecimiento por Región Operativa ({filteredRegional.length})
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
            {filteredRegional.map((r) => (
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
        </>
      )}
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
  const [demandSearch, setDemandSearch] = useState('');
  const [demandFacets, setDemandFacets] = useState<Record<string, string>>({
    proveedor: 'ALL',
    categoria: 'ALL',
  });

  useEffect(() => {
    setLoading(true);
    repositories.executive
      .getDirectionOverview()
      .then((res) => {
        if (res?.success) setOverview(res);
      })
      .finally(() => setLoading(false));
  }, [repositories]);

  const rankingAll = overview?.product_demand_ranking || [];
  const suppliersAll = overview?.suppliers_summary || [];

  const filteredRanking = useMemo(() => {
    const q = demandSearch.trim().toLowerCase();
    return rankingAll.filter((r) => {
      if (demandFacets.proveedor !== 'ALL' && r.supplier_nombre !== demandFacets.proveedor) return false;
      if (!q) return true;
      return `${r.nombre} ${r.sku} ${r.supplier_nombre}`.toLowerCase().includes(q);
    });
  }, [rankingAll, demandSearch, demandFacets.proveedor]);

  const filteredSuppliers = useMemo(() => {
    const q = demandSearch.trim().toLowerCase();
    return suppliersAll.filter((s) => {
      if (demandFacets.proveedor !== 'ALL' && s.nombre_comercial !== demandFacets.proveedor) return false;
      if (demandFacets.categoria !== 'ALL' && s.categoria_principal !== demandFacets.categoria) return false;
      if (!q) return true;
      return `${s.nombre_comercial} ${s.categoria_principal}`.toLowerCase().includes(q);
    });
  }, [suppliersAll, demandSearch, demandFacets]);

  if (loading || !overview) {
    return <Card className="p-6 text-xs text-slate-500">Cargando ranking de productos y proveedores...</Card>;
  }

  const { can_view_margins: canMargins } = overview;

  const handleExportDemand = async (format: OperationalExportFormat) => {
    const cols = [
      'SKU',
      'Artículo / Servicio',
      'Proveedor',
      'Unidades',
      'Pedidos',
      'Ingresos USD',
      ...(canMargins ? ['Margen Bruto USD', 'Margen %'] : []),
    ];
    const rows = filteredRanking.map((row) => [
      row.sku,
      row.nombre,
      row.supplier_nombre,
      row.unidades_solicitadas,
      row.total_pedidos,
      row.ingresos_usd,
      ...(canMargins
        ? [
            typeof row.margen_bruto_usd === 'number' ? row.margen_bruto_usd : 0,
            typeof row.margen_pct === 'number' ? `${row.margen_pct}%` : '—',
          ]
        : []),
    ]);
    const totalRev = filteredRanking.reduce((acc, r) => acc + Number(r.ingresos_usd || 0), 0);
    const totalUnits = filteredRanking.reduce((acc, r) => acc + Number(r.unidades_solicitadas || 0), 0);
    const res = await exportTabularDatasetReport(format, {
      filePrefix: 'ESD_Demanda_Productos_Proveedores',
      title: 'Ranking de Demanda de Productos y Proveedores',
      filterSummary:
        Object.entries(demandFacets)
          .filter(([, v]) => v !== 'ALL')
          .map(([k, v]) => `${k.toUpperCase()}: ${v}`)
          .join(' · ') || 'Todos los productos y proveedores',
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: cols,
      rows,
      kpis: [
        { label: 'Productos Ranking', value: filteredRanking.length, accent: 'indigo' },
        { label: 'Unidades Solicitadas', value: totalUnits, accent: 'blue' },
        { label: 'Ingresos Totales', value: fmtUsd(totalRev), accent: 'emerald' },
        { label: 'Proveedores Activos', value: filteredSuppliers.length, accent: 'amber' },
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ${res.fileName} exportado`, { description: res.hint });
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h2 className="text-base font-extrabold text-slate-900">Productos, Demanda y Proveedores</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Descubre qué insumos, equipos RTLS y servicios solicitan más tus clientes, junto con el cumplimiento de entrega de tus proveedores.
        </p>
      </Card>

      <SmartFilterExportBar
        title="Filtro de Demanda y Proveedores"
        subtitle="Filtra dinámicamente por proveedor aliado y categoría de catálogo, y exporta el ranking ejecutivo."
        searchValue={demandSearch}
        onSearchChange={setDemandSearch}
        searchPlaceholder="Buscar SKU, producto o proveedor..."
        facets={[
          {
            key: 'proveedor',
            label: 'Proveedor Aliado',
            value: demandFacets.proveedor,
            options: buildDynamicFacetOptions([...rankingAll.map((r) => r.supplier_nombre), ...suppliersAll.map((s) => s.nombre_comercial)]),
          },
          {
            key: 'categoria',
            label: 'Categoría Proveedor',
            value: demandFacets.categoria,
            options: buildDynamicFacetOptions(suppliersAll.map((s) => s.categoria_principal)),
          },
        ]}
        onFacetChange={(k, v) => setDemandFacets((prev) => ({ ...prev, [k]: v }))}
        totalCount={rankingAll.length}
        filteredCount={filteredRanking.length}
        onClearAll={() => {
          setDemandSearch('');
          setDemandFacets({ proveedor: 'ALL', categoria: 'ALL' });
        }}
        onExport={handleExportDemand}
      />

      <Card className="p-4 overflow-x-auto">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-3">
          Ranking de Productos y Servicios más Solicitados ({filteredRanking.length})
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
            {filteredRanking.map((row, idx) => (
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
          {filteredSuppliers.map((sup) => (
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
