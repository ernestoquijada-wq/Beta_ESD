import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  SaasCommercialCatalogItemDto,
  SaasCommercialItemType,
  SaasPricingPlanRecordDto,
  SaasSupplierCategory,
  SaasSupplierDto,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from '../../shared/ui/EnterpriseSelect';
import { SaasPlatformOrchestrationPanel } from '../admin/SaasPlatformOrchestrationPanel';
import { ControlPlaneHelpdeskPanel } from '../support/ControlPlaneHelpdeskPanel';
import { computeGrossMarginPct } from '../../../../src/domain/services/ControlPlaneExecutiveService';

const ITEM_TYPE_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'CONSUMIBLE_ESD', label: 'Consumible ESD (Tapetes, Pulseras, Químicos)' },
  { value: 'HARDWARE_RTLS', label: 'Hardware RTLS (Portales RFID, Antenas BLE)' },
  { value: 'SERVICIO_CALIBRACION', label: 'Servicio de Calibración Trazable' },
  { value: 'CONSULTORIA', label: 'Consultoría y Pre-Auditoría' },
];

const SUPPLIER_CATEGORY_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'HARDWARE_RTLS', label: 'Hardware RTLS / RFID / BLE' },
  { value: 'CONSUMIBLES_ESD', label: 'Consumibles y Materiales ESD' },
  { value: 'CALIBRACION', label: 'Laboratorio de Calibración' },
  { value: 'CONSULTORIA', label: 'Consultoría Especializada' },
];

const REGION_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'MX-NORTE', label: 'MX-NORTE' },
  { value: 'MX-BAJIO', label: 'MX-BAJIO' },
  { value: 'LATAM', label: 'LATAM' },
  { value: 'NA-EU', label: 'NA-EU' },
];

type MasterCatalogSubTab = 'catalog' | 'suppliers' | 'plans';

/**
 * ============================================================================
 * 🏷️ ESPACIO 4 · CATÁLOGO DE PRODUCTOS, PROVEEDORES Y PRECIOS
 * ============================================================================
 * Decisión 2 del PO:
 * - `SAAS_OWNER`: administra proveedores, costos unitarios, márgenes y catálogo maestro.
 * - `SAAS_MARKETING_GROWTH`: gestiona precios de planes SaaS (vía Editor Web/Precios);
 *   costos de proveedores y márgenes permanecen estrictamente ocultos.
 */
export const MasterCatalogSuppliersView: React.FC<{
  onOpenWebPricingEditor?: () => void;
}> = ({ onOpenWebPricingEditor }) => {
  const { repositories } = useEnterpriseContext();
  const [canManageSuppliers, setCanManageSuppliers] = useState(false);
  const [canViewMargins, setCanViewMargins] = useState(false);
  const [suppliers, setSuppliers] = useState<SaasSupplierDto[]>([]);
  const [catalog, setCatalog] = useState<SaasCommercialCatalogItemDto[]>([]);
  const [plans, setPlans] = useState<SaasPricingPlanRecordDto[]>([]);
  const [subTab, setSubTab] = useState<MasterCatalogSubTab>('catalog');
  const [loading, setLoading] = useState(true);

  // Form Proveedor (solo SAAS_OWNER)
  const [supNombre, setSupNombre] = useState('');
  const [supCat, setSupCat] = useState<SaasSupplierCategory>('CONSUMIBLES_ESD');
  const [supRegion, setSupRegion] = useState('MX-BAJIO');
  const [supContacto, setSupContacto] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supLeadDays, setSupLeadDays] = useState('4');

  // Form Artículo Catálogo (solo SAAS_OWNER)
  const [itemSku, setItemSku] = useState('');
  const [itemNombre, setItemNombre] = useState('');
  const [itemTipo, setItemTipo] = useState<SaasCommercialItemType>('CONSUMIBLE_ESD');
  const [itemSupplierId, setItemSupplierId] = useState('');
  const [itemCostUsd, setItemCostUsd] = useState('120');
  const [itemPriceUsd, setItemPriceUsd] = useState('220');
  const [itemStock, setItemStock] = useState('25');

  const loadData = async () => {
    setLoading(true);
    try {
      const [catRes, cmsRes] = await Promise.all([
        repositories.executive.getCatalogAndSuppliers(),
        repositories.cms.getStudioWorkspace().catch(() => null),
      ]);
      if (catRes?.success) {
        setCanManageSuppliers(Boolean(catRes.can_manage_suppliers));
        setCanViewMargins(Boolean(catRes.can_view_margins));
        setSuppliers(catRes.suppliers || []);
        setCatalog(catRes.catalog || []);
        if (!catRes.can_manage_suppliers) {
          setSubTab('plans');
        }
      }
      if (cmsRes?.success && Array.isArray(cmsRes.pricing_plans)) {
        setPlans(cmsRes.pricing_plans);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [repositories]);

  const supplierOptions = useMemo<EnterpriseSelectOption[]>(
    () => [
      { value: '', label: 'Directo Plataforma (Sin proveedor externo)' },
      ...suppliers.map((s) => ({ value: s.supplier_id, label: `${s.nombre_comercial} (${s.pais_region})` })),
    ],
    [suppliers]
  );

  const previewMargin = computeGrossMarginPct(Number(itemCostUsd || 0), Number(itemPriceUsd || 0));

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supNombre.trim()) return;
    const res = await repositories.executive.saveSupplier({
      nombre_comercial: supNombre.trim(),
      categoria_principal: supCat,
      pais_region: supRegion,
      contacto_nombre: supContacto.trim(),
      contacto_email: supEmail.trim(),
      lead_time_dias: Number(supLeadDays || 5),
      sla_cumplimiento_pct: 98.5,
      activo: true,
    });
    if (res?.success) {
      toast.success(`Proveedor "${supNombre.trim()}" guardado`);
      setSupNombre('');
      setSupContacto('');
      setSupEmail('');
      await loadData();
    } else {
      toast.error(res?.error || 'No se pudo guardar el proveedor.');
    }
  };

  const handleSaveCatalogItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemSku.trim() || !itemNombre.trim()) return;
    const priceUsd = Number(itemPriceUsd || 0);
    const res = await repositories.executive.saveCatalogItem({
      sku: itemSku.trim().toUpperCase(),
      nombre: itemNombre.trim(),
      tipo_item: itemTipo,
      supplier_id: itemSupplierId || null,
      costo_unitario_usd: Number(itemCostUsd || 0),
      precio_lista_usd: priceUsd,
      precio_lista_mxn: Math.round(priceUsd * 19.8),
      stock_referencia: Number(itemStock || 0),
      activo: true,
    });
    if (res?.success) {
      toast.success(`Artículo "${itemNombre.trim()}" agregado al catálogo maestro`);
      setItemSku('');
      setItemNombre('');
      await loadData();
    } else {
      toast.error(res?.error || 'No se pudo guardar el artículo.');
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Catálogo de Productos, Proveedores y Precios</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {canManageSuppliers
              ? 'Administra en un solo lugar tus planes SaaS, productos físicos, servicios, proveedores aliados y márgenes.'
              : 'Consulta planes comerciales y precios de lista. Los costos de proveedores están restringidos a Dirección General.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('plans')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              subTab === 'plans' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
            }`}
          >
            Precios de Planes SaaS
          </button>
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              subTab === 'catalog' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
            }`}
          >
            Catálogo Comercial
          </button>
          {canManageSuppliers && (
            <button
              type="button"
              onClick={() => setSubTab('suppliers')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                subTab === 'suppliers' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
              }`}
            >
              Proveedores ({suppliers.length})
            </button>
          )}
        </div>
      </Card>

      {loading ? (
        <Card className="p-6 text-xs text-slate-500">Cargando catálogo maestro...</Card>
      ) : (
        <>
          {subTab === 'plans' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-xs text-slate-600">
                  Planes publicados en tiempo real hacia la vitrina pública y la página de contratación.
                </p>
                {onOpenWebPricingEditor && (
                  <button
                    type="button"
                    onClick={onOpenWebPricingEditor}
                    className="px-3.5 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-bold hover:bg-sky-800 cursor-pointer"
                  >
                    Editar Precios y Beneficios en Editor Web →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {plans.map((plan) => (
                  <Card key={plan.plan_codigo} className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900">{plan.nombre_comercial}</span>
                      {plan.recommended && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                          Recomendado
                        </span>
                      )}
                    </div>
                    <div className="text-2xl font-extrabold text-slate-900">
                      USD {plan.price_usd_monthly}
                      <span className="text-xs font-semibold text-slate-500"> /mes</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      MXN {plan.price_mxn_monthly.toLocaleString('en-US')} · EUR {plan.price_eur_monthly} · Prueba:{' '}
                      {plan.trial_days} días
                    </div>
                    <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                      {plan.max_sites ? `Hasta ${plan.max_sites} plantas` : 'Plantas ilimitadas'} ·{' '}
                      {plan.max_assets ? `Hasta ${plan.max_assets} activos` : 'Activos ilimitados'}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {subTab === 'catalog' && (
            <div className="space-y-4">
              {canManageSuppliers && (
                <Card className="p-4">
                  <form onSubmit={handleSaveCatalogItem} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                        Registrar Producto o Servicio en Catálogo
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-[11px] font-bold">
                        Margen estimado: {previewMargin}%
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">SKU *</label>
                        <input
                          value={itemSku}
                          onChange={(e) => setItemSku(e.target.value)}
                          required
                          placeholder="ESD-KIT-2026"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Nombre Comercial *</label>
                        <input
                          value={itemNombre}
                          onChange={(e) => setItemNombre(e.target.value)}
                          required
                          placeholder="Kit Pulseras Doble Conductor + Monitor Continuo"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Categoría</label>
                        <EnterpriseSelect
                          value={itemTipo}
                          onChange={(v) => setItemTipo(v as SaasCommercialItemType)}
                          options={ITEM_TYPE_OPTIONS}
                          size="sm"
                          searchable={false}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Proveedor Asociado</label>
                        <EnterpriseSelect
                          value={itemSupplierId}
                          onChange={setItemSupplierId}
                          options={supplierOptions}
                          size="sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-indigo-800 mb-1">Costo Proveedor (USD)</label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={itemCostUsd}
                          onChange={(e) => setItemCostUsd(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/30 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Precio Venta USD</label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={itemPriceUsd}
                            onChange={(e) => setItemPriceUsd(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">Stock</label>
                          <input
                            type="number"
                            min={0}
                            value={itemStock}
                            onChange={(e) => setItemStock(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
                      >
                        Guardar en Catálogo
                      </button>
                    </div>
                  </form>
                </Card>
              )}

              <Card className="p-4 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                      <th className="py-2 pr-3 font-bold">SKU / Producto</th>
                      <th className="py-2 pr-3 font-bold">Tipo</th>
                      <th className="py-2 pr-3 font-bold">Proveedor</th>
                      {canViewMargins && <th className="py-2 pr-3 font-bold text-right text-indigo-700">Costo USD</th>}
                      <th className="py-2 pr-3 font-bold text-right">Precio USD</th>
                      <th className="py-2 pr-3 font-bold text-right">Precio MXN</th>
                      {canViewMargins && <th className="py-2 font-bold text-right text-emerald-700">Margen</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {catalog.map((item) => (
                      <tr key={item.item_id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-slate-900">{item.nombre}</div>
                          <div className="text-[10px] font-mono text-slate-500">{item.sku}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">{item.tipo_item.replace(/_/g, ' ')}</td>
                        <td className="py-2.5 pr-3 text-slate-600">{item.supplier_nombre || 'Directo'}</td>
                        {canViewMargins && (
                          <td className="py-2.5 pr-3 text-right font-semibold text-indigo-700">
                            {item.costo_unitario_usd !== null ? `$${item.costo_unitario_usd}` : '—'}
                          </td>
                        )}
                        <td className="py-2.5 pr-3 text-right font-bold text-slate-900">${item.precio_lista_usd}</td>
                        <td className="py-2.5 pr-3 text-right text-slate-700">
                          ${item.precio_lista_mxn.toLocaleString('en-US')}
                        </td>
                        {canViewMargins && (
                          <td className="py-2.5 text-right font-extrabold text-emerald-700">
                            {item.margen_estimado_pct !== null ? `${item.margen_estimado_pct}%` : '—'}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </div>
          )}

          {subTab === 'suppliers' && canManageSuppliers && (
            <div className="space-y-4">
              <Card className="p-4">
                <form onSubmit={handleSaveSupplier} className="space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                    Alta de Proveedor Aliado
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Nombre Comercial *</label>
                      <input
                        value={supNombre}
                        onChange={(e) => setSupNombre(e.target.value)}
                        required
                        placeholder="Ej. ElectroStatic Supply Norte"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Especialidad</label>
                      <EnterpriseSelect
                        value={supCat}
                        onChange={(v) => setSupCat(v as SaasSupplierCategory)}
                        options={SUPPLIER_CATEGORY_OPTIONS}
                        size="sm"
                        searchable={false}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Región</label>
                      <EnterpriseSelect
                        value={supRegion}
                        onChange={setSupRegion}
                        options={REGION_OPTIONS}
                        size="sm"
                        searchable={false}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Ejecutivo de Contacto</label>
                      <input
                        value={supContacto}
                        onChange={(e) => setSupContacto(e.target.value)}
                        placeholder="Nombre completo"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Correo de Pedidos</label>
                      <input
                        type="email"
                        value={supEmail}
                        onChange={(e) => setSupEmail(e.target.value)}
                        placeholder="pedidos@proveedor.com"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Tiempo de Entrega (días)</label>
                      <input
                        type="number"
                        min={1}
                        value={supLeadDays}
                        onChange={(e) => setSupLeadDays(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
                    >
                      Guardar Proveedor
                    </button>
                  </div>
                </form>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {suppliers.map((sup) => (
                  <Card key={sup.supplier_id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-extrabold text-slate-900">{sup.nombre_comercial}</h4>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                        {sup.sla_cumplimiento_pct}% SLA
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {sup.categoria_principal.replace(/_/g, ' ')} · Región {sup.pais_region} · Entrega {sup.lead_time_dias}{' '}
                      días
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {sup.contacto_nombre || 'Contacto general'} · {sup.contacto_email || 'Sin correo'}
                    </p>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

/**
 * ============================================================================
 * ⚙️ ESPACIO 4 · REGLAS, FLUJOS Y MOTORES IA (Unificado)
 * ============================================================================
 */
export const RulesAiConsolidatedView: React.FC = () => {
  const [section, setSection] = useState<'ai' | 'sla_forms'>('ai');

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Reglas, Flujos y Motores IA</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Configura los modelos de inteligencia artificial activos por plan, los tiempos de respuesta de soporte y los formularios dinámicos.
          </p>
        </div>
        <div className="flex gap-1.5 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setSection('ai')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              section === 'ai' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
            }`}
          >
            Motores de Inteligencia (IA)
          </button>
          <button
            type="button"
            onClick={() => setSection('sla_forms')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              section === 'sla_forms' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
            }`}
          >
            Tiempos de Respuesta y Formularios
          </button>
        </div>
      </Card>

      {section === 'ai' ? (
        <SaasPlatformOrchestrationPanel key="exec-rules-ai" initialTab="ai_registry" />
      ) : (
        <ControlPlaneHelpdeskPanel key="exec-rules-sla" focusSection="sla_forms" initialSubTab="sla_forms" />
      )}
    </div>
  );
};

/**
 * ============================================================================
 * 🧩 ESPACIO 4 · ORQUESTADOR DE MÓDULOS NO-CODE (Listo para Sprint B)
 * ============================================================================
 */
export const NoCodeOrchestratorPreviewCard: React.FC = () => {
  return (
    <Card className="p-6 space-y-4 border-indigo-200 bg-indigo-50/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-wider">
            Infraestructura SQL 012 Lista · Activación en Sprint B
          </span>
          <h2 className="text-base font-extrabold text-slate-900 mt-2">
            Orquestador de Módulos y Flujos Sin Código
          </h2>
          <p className="text-xs text-slate-600 mt-1 max-w-2xl">
            Las tablas maestras de encendido de módulos por plan/empresa y el constructor de flujos dinámicos con aislamiento por cliente ya fueron creadas en la Migración 012. En el Sprint B se habilitará aquí la consola interactiva de encendido y publicación en 1 clic hacia &quot;Módulos Corporativos&quot;.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white border border-slate-200">
          <div className="font-extrabold text-slate-900">1. Interruptores Maestros</div>
          <p className="text-slate-600 mt-1">
            Enciende o pausa módulos (RTLS IoT, Copiloto IA, Analítica 360°, Calidad) globalmente, por plan o por cliente individual.
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200">
          <div className="font-extrabold text-slate-900">2. Ensamblador Visual de Flujos</div>
          <p className="text-slate-600 mt-1">
            Arma nuevos módulos (ej. Solicitud de Muestras, Calibración Externa, Auditorías LPA) sin escribir código ni desplegar.
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200">
          <div className="font-extrabold text-slate-900">3. Publicación Inmediata</div>
          <p className="text-slate-600 mt-1">
            Los módulos publicados aparecen automáticamente bajo &quot;Módulos Corporativos&quot; en el menú lateral de las empresas autorizadas.
          </p>
        </div>
      </div>
    </Card>
  );
};
