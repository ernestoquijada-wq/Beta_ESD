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
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from '../../shared/ui/EnterpriseSelect';
import {
  SmartFilterExportBar,
  buildDynamicFacetOptions,
} from '../../shared/ui/SmartFilterExportBar';
import { openRevisionLedgerDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';
import {
  exportTabularDatasetReport,
  type OperationalExportFormat,
} from '../../shared/utils/multiFormatReportExporter';
import { SaasPlatformOrchestrationPanel } from '../admin/SaasPlatformOrchestrationPanel';
import { ControlPlaneHelpdeskPanel } from '../support/ControlPlaneHelpdeskPanel';
import { AiFinOpsQuotaMonitorPanel } from './AiFinOpsQuotaMonitorPanel';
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

type CatalogExplorerMode = 'plans' | 'catalog' | 'suppliers';

type CatalogInspectorTarget =
  | { kind: 'plan'; planCode: string }
  | { kind: 'item'; itemId: string | null }
  | { kind: 'supplier'; supplierId: string | null };

/**
 * ============================================================================
 * ESPACIO 4 · CATÁLOGO DE PRODUCTOS, PROVEEDORES Y PRECIOS — SYNAPSE 3 PANELES
 * ============================================================================
 * Decisión 2 del PO (estrictamente preservada):
 * - `SAAS_OWNER`: administra proveedores, costos unitarios, márgenes y catálogo maestro.
 * - `SAAS_MARKETING_GROWTH`: gestiona precios de planes SaaS (vía Editor Web/Precios);
 *   costos de proveedores y márgenes permanecen estrictamente ocultos.
 * - `SAAS_SALES_B2B`: consulta comercial sin exposición de costos ni márgenes.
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
  const [activeBranch, setActiveBranch] = useState<CatalogExplorerMode>('catalog');
  const [inspectorTarget, setInspectorTarget] = useState<CatalogInspectorTarget>({
    kind: 'item',
    itemId: null,
  });
  const [searchFilter, setSearchFilter] = useState('');
  const [adminFacets, setAdminFacets] = useState<Record<string, string>>({
    tipo: 'ALL',
    proveedor: 'ALL',
    region: 'ALL',
    categoriaSup: 'ALL',
  });
  const [loading, setLoading] = useState(true);

  // Form Proveedor (solo SAAS_OWNER)
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [supNombre, setSupNombre] = useState('');
  const [supCat, setSupCat] = useState<SaasSupplierCategory>('CONSUMIBLES_ESD');
  const [supRegion, setSupRegion] = useState('MX-BAJIO');
  const [supContacto, setSupContacto] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supLeadDays, setSupLeadDays] = useState('4');

  // Form Artículo Catálogo (solo SAAS_OWNER)
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemSku, setItemSku] = useState('');
  const [itemNombre, setItemNombre] = useState('');
  const [itemTipo, setItemTipo] = useState<SaasCommercialItemType>('CONSUMIBLE_ESD');
  const [itemSupplierId, setItemSupplierId] = useState('');
  const [itemCostUsd, setItemCostUsd] = useState('120');
  const [itemPriceUsd, setItemPriceUsd] = useState('220');
  const [itemStock, setItemStock] = useState('25');

  const hydrateItemForm = (item: SaasCommercialCatalogItemDto) => {
    setEditingItemId(item.item_id);
    setItemSku(item.sku);
    setItemNombre(item.nombre);
    setItemTipo(item.tipo_item);
    setItemSupplierId(item.supplier_id || '');
    setItemCostUsd(String(item.costo_unitario_usd ?? 0));
    setItemPriceUsd(String(item.precio_lista_usd));
    setItemStock(String(item.stock_referencia ?? 0));
  };

  const resetNewItemForm = () => {
    setEditingItemId(null);
    setItemSku('');
    setItemNombre('');
    setItemTipo('CONSUMIBLE_ESD');
    setItemSupplierId('');
    setItemCostUsd('120');
    setItemPriceUsd('220');
    setItemStock('25');
    setActiveBranch('catalog');
    setInspectorTarget({ kind: 'item', itemId: null });
  };

  const hydrateSupplierForm = (sup: SaasSupplierDto) => {
    setEditingSupplierId(sup.supplier_id);
    setSupNombre(sup.nombre_comercial);
    setSupCat(sup.categoria_principal);
    setSupRegion(sup.pais_region);
    setSupContacto(sup.contacto_nombre || '');
    setSupEmail(sup.contacto_email || '');
    setSupLeadDays(String(sup.lead_time_dias || 4));
  };

  const resetNewSupplierForm = () => {
    setEditingSupplierId(null);
    setSupNombre('');
    setSupCat('CONSUMIBLES_ESD');
    setSupRegion('MX-BAJIO');
    setSupContacto('');
    setSupEmail('');
    setSupLeadDays('4');
    setActiveBranch('suppliers');
    setInspectorTarget({ kind: 'supplier', supplierId: null });
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [catRes, cmsRes] = await Promise.all([
        repositories.executive.getCatalogAndSuppliers(),
        repositories.cms.getStudioWorkspace().catch(() => null),
      ]);
      const planList =
        cmsRes?.success && Array.isArray(cmsRes.pricing_plans) ? cmsRes.pricing_plans : [];
      setPlans(planList);

      if (catRes?.success) {
        const manageSup = Boolean(catRes.can_manage_suppliers);
        setCanManageSuppliers(manageSup);
        setCanViewMargins(Boolean(catRes.can_view_margins));
        const supList = catRes.suppliers || [];
        const catList = catRes.catalog || [];
        setSuppliers(supList);
        setCatalog(catList);

        if (!manageSup) {
          setActiveBranch('plans');
          if (planList[0]) {
            setInspectorTarget({ kind: 'plan', planCode: planList[0].plan_codigo });
          }
        } else if (catList[0] && !editingItemId) {
          hydrateItemForm(catList[0]);
          setInspectorTarget({ kind: 'item', itemId: catList[0].item_id });
        }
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

  const filteredCatalog = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return catalog.filter((c) => {
      if (adminFacets.tipo !== 'ALL' && c.tipo_item !== adminFacets.tipo) return false;
      if (adminFacets.proveedor !== 'ALL' && (c.supplier_id || 'DIRECTO') !== adminFacets.proveedor) return false;
      if (!q) return true;
      return (
        c.nombre.toLowerCase().includes(q) ||
        c.sku.toLowerCase().includes(q) ||
        c.tipo_item.toLowerCase().includes(q)
      );
    });
  }, [catalog, searchFilter, adminFacets.tipo, adminFacets.proveedor]);

  const filteredSuppliers = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (adminFacets.region !== 'ALL' && s.pais_region !== adminFacets.region) return false;
      if (adminFacets.categoriaSup !== 'ALL' && s.categoria_principal !== adminFacets.categoriaSup) return false;
      if (!q) return true;
      return (
        s.nombre_comercial.toLowerCase().includes(q) ||
        s.pais_region.toLowerCase().includes(q) ||
        s.categoria_principal.toLowerCase().includes(q)
      );
    });
  }, [suppliers, searchFilter, adminFacets.region, adminFacets.categoriaSup]);

  const handleExportMasterCatalog = async (format: OperationalExportFormat) => {
    if (activeBranch === 'suppliers') {
      const res = await exportTabularDatasetReport(format, {
        filePrefix: 'ESD_Proveedores_Maestros',
        title: 'Catálogo Maestro de Proveedores Aliados',
        filterSummary:
          Object.entries(adminFacets)
            .filter(([, v]) => v !== 'ALL')
            .map(([k, v]) => `${k.toUpperCase()}: ${v}`)
            .join(' · ') || 'Todos los proveedores',
        generatedAt: new Date().toLocaleString('es-MX'),
        columns: ['ID', 'Proveedor', 'Categoría', 'Región', 'Contacto', 'Email', 'Entrega (días)', 'SLA %'],
        rows: filteredSuppliers.map((s) => [
          s.supplier_id,
          s.nombre_comercial,
          s.categoria_principal,
          s.pais_region,
          s.contacto_nombre || '—',
          s.contacto_email || '—',
          s.lead_time_dias,
          `${s.sla_cumplimiento_pct}%`,
        ]),
        kpis: [
          { label: 'Proveedores', value: filteredSuppliers.length, accent: 'indigo' },
          { label: 'Artículos Catálogo', value: filteredCatalog.length, accent: 'blue' },
          { label: 'Planes SaaS', value: plans.length, accent: 'emerald' },
        ],
      });
      if (!res.requiresGoogleSetup) {
        toast.success(`Reporte ${res.fileName} exportado`, { description: res.hint });
      }
      return;
    }

    const supNameById = new Map(suppliers.map((s) => [s.supplier_id, s.nombre_comercial]));
    const cols = [
      'SKU',
      'Nombre',
      'Tipo',
      'Proveedor',
      ...(canViewMargins ? ['Costo USD'] : []),
      'Precio Lista USD',
      'Precio Lista MXN',
      ...(canViewMargins ? ['Margen %'] : []),
      'Stock Ref.',
    ];
    const rows = filteredCatalog.map((c) => {
      const margin = computeGrossMarginPct(Number(c.costo_unitario_usd ?? 0), Number(c.precio_lista_usd ?? 0));
      return [
        c.sku,
        c.nombre,
        c.tipo_item,
        c.supplier_id ? supNameById.get(c.supplier_id) || c.supplier_id : 'Directo Plataforma',
        ...(canViewMargins ? [Number(c.costo_unitario_usd ?? 0)] : []),
        c.precio_lista_usd,
        c.precio_lista_mxn ?? Math.round(c.precio_lista_usd * 19.8),
        ...(canViewMargins ? [`${margin}%`] : []),
        c.stock_referencia ?? 0,
      ];
    });
    const res = await exportTabularDatasetReport(format, {
      filePrefix: 'ESD_Catalogo_Maestro',
      title: 'Catálogo Maestro de Productos y Servicios',
      filterSummary:
        Object.entries(adminFacets)
          .filter(([, v]) => v !== 'ALL')
          .map(([k, v]) => `${k.toUpperCase()}: ${v}`)
          .join(' · ') || 'Catálogo completo',
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: cols,
      rows,
      kpis: [
        { label: 'Artículos', value: filteredCatalog.length, accent: 'indigo' },
        { label: 'Proveedores', value: filteredSuppliers.length, accent: 'blue' },
        { label: 'Planes SaaS', value: plans.length, accent: 'emerald' },
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ${res.fileName} exportado`, { description: res.hint });
    }
  };

  const selectedPlan = useMemo(
    () =>
      inspectorTarget.kind === 'plan'
        ? plans.find((p) => p.plan_codigo === inspectorTarget.planCode) || plans[0] || null
        : null,
    [plans, inspectorTarget]
  );

  const selectedCatalogItem = useMemo(
    () =>
      inspectorTarget.kind === 'item' && inspectorTarget.itemId
        ? catalog.find((c) => c.item_id === inspectorTarget.itemId) || null
        : null,
    [catalog, inspectorTarget]
  );

  const previewMargin = computeGrossMarginPct(Number(itemCostUsd || 0), Number(itemPriceUsd || 0));

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supNombre.trim()) return;
    const existingSup = editingSupplierId
      ? suppliers.find((s) => s.supplier_id === editingSupplierId)
      : null;
    const res = await repositories.executive.saveSupplier({
      supplier_id: editingSupplierId || undefined,
      nombre_comercial: supNombre.trim(),
      categoria_principal: supCat,
      pais_region: supRegion,
      contacto_nombre: supContacto.trim(),
      contacto_email: supEmail.trim(),
      lead_time_dias: Number(supLeadDays || 5),
      sla_cumplimiento_pct: existingSup?.sla_cumplimiento_pct ?? 100,
      activo: true,
    });
    if (res?.success) {
      toast.success(`Proveedor "${supNombre.trim()}" guardado`);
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
      item_id: editingItemId || undefined,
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
      toast.success(`Artículo "${itemNombre.trim()}" guardado en el catálogo maestro`);
      await loadData();
    } else {
      toast.error(res?.error || 'No se pudo guardar el artículo.');
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Studio Header Bar */}
      <Card className="p-4 border-t-[3px] border-t-[#0F4C81] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <BrandIcon name="tag" size={18} duotone badged />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900">
                Catálogo de Productos, Proveedores y Precios
              </h2>
              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                {canViewMargins ? 'DIRECCIÓN GENERAL · MÁRGENES HABILITADOS' : 'VISTA COMERCIAL PROTEGIDA'}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {canManageSuppliers
                ? 'Administra planes SaaS, catálogo físico/servicios, proveedores aliados y márgenes protegidos desde el estudio de 3 paneles.'
                : 'Consulta planes comerciales y precios de lista. Los costos de proveedores y márgenes están restringidos a Dirección General.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageSuppliers && (
            <>
              <button
                type="button"
                onClick={resetNewItemForm}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-xs font-bold cursor-pointer"
              >
                <BrandIcon name="plus" size={13} />
                <span>Nuevo Artículo</span>
              </button>
              <button
                type="button"
                onClick={resetNewSupplierForm}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold cursor-pointer"
              >
                <BrandIcon name="building" size={13} />
                <span>Nuevo Proveedor</span>
              </button>
            </>
          )}
          {onOpenWebPricingEditor && (
            <button
              type="button"
              onClick={onOpenWebPricingEditor}
              className="px-3.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] text-xs font-bold cursor-pointer"
            >
              Editar Precios en Editor Web →
            </button>
          )}
        </div>
      </Card>

      <SmartFilterExportBar
        title="Filtro Inteligente de Catálogo y Proveedores"
        subtitle="Filtra dinámicamente artículos, tipos de ítem, proveedores y regiones según la configuración viva; respeta la protección RBAC de márgenes al exportar."
        searchValue={searchFilter}
        onSearchChange={setSearchFilter}
        searchPlaceholder="Buscar SKU, producto, proveedor o región..."
        facets={[
          {
            key: 'tipo',
            label: 'Tipo de Artículo',
            value: adminFacets.tipo,
            options: buildDynamicFacetOptions([...ITEM_TYPE_OPTIONS.map((i) => i.value), ...catalog.map((c) => c.tipo_item)]),
          },
          {
            key: 'proveedor',
            label: 'Proveedor Asignado',
            value: adminFacets.proveedor,
            options: [
              { value: 'DIRECTO', label: 'Directo Plataforma' },
              ...suppliers.map((s) => ({ value: s.supplier_id, label: s.nombre_comercial })),
            ],
          },
          {
            key: 'region',
            label: 'Región Proveedor',
            value: adminFacets.region,
            options: buildDynamicFacetOptions([...REGION_OPTIONS.map((r) => r.value), ...suppliers.map((s) => s.pais_region)]),
          },
          {
            key: 'categoriaSup',
            label: 'Categoría Proveedor',
            value: adminFacets.categoriaSup,
            options: buildDynamicFacetOptions([...SUPPLIER_CATEGORY_OPTIONS.map((s) => s.value), ...suppliers.map((s) => s.categoria_principal)]),
          },
        ]}
        onFacetChange={(k, v) => setAdminFacets((prev) => ({ ...prev, [k]: v }))}
        totalCount={activeBranch === 'suppliers' ? suppliers.length : catalog.length}
        filteredCount={activeBranch === 'suppliers' ? filteredSuppliers.length : filteredCatalog.length}
        onClearAll={() => {
          setSearchFilter('');
          setAdminFacets({ tipo: 'ALL', proveedor: 'ALL', region: 'ALL', categoriaSup: 'ALL' });
        }}
        onExport={handleExportMasterCatalog}
        compact
      />

      {loading ? (
        <Card className="p-6 text-xs text-slate-500">Cargando catálogo maestro...</Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* ================================================================= */}
          {/* PANEL IZQUIERDO (3 cols): EXPLORADOR COMERCIAL                    */}
          {/* ================================================================= */}
          <Card className="xl:col-span-3 p-3.5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5">
                <BrandIcon name="layers" size={14} duotone />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                  Explorador Comercial
                </span>
              </div>
              <span className="font-mono text-[10px] font-bold text-slate-500">
                {plans.length + catalog.length + (canManageSuppliers ? suppliers.length : 0)} reg.
              </span>
            </div>

            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Buscar SKU, producto o proveedor..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs focus:bg-white focus:border-[#0078D4] outline-none"
            />

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setActiveBranch('plans');
                  if (plans[0]) setInspectorTarget({ kind: 'plan', planCode: plans[0].plan_codigo });
                }}
                className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer flex items-center justify-between transition ${
                  activeBranch === 'plans'
                    ? 'border-[#0078D4] bg-[#EFF6FF] text-[#0F4C81]'
                    : 'border-transparent hover:bg-slate-50 text-slate-700'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <BrandIcon name="crown" size={14} duotone />
                  <span>Planes SaaS</span>
                </span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200">
                  {plans.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveBranch('catalog');
                  if (catalog[0]) {
                    hydrateItemForm(catalog[0]);
                    setInspectorTarget({ kind: 'item', itemId: catalog[0].item_id });
                  }
                }}
                className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer flex items-center justify-between transition ${
                  activeBranch === 'catalog'
                    ? 'border-[#0078D4] bg-[#EFF6FF] text-[#0F4C81]'
                    : 'border-transparent hover:bg-slate-50 text-slate-700'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <BrandIcon name="tag" size={14} duotone />
                  <span>Catálogo Comercial</span>
                </span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200">
                  {catalog.length}
                </span>
              </button>

              {canManageSuppliers && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveBranch('suppliers');
                    if (suppliers[0]) {
                      hydrateSupplierForm(suppliers[0]);
                      setInspectorTarget({ kind: 'supplier', supplierId: suppliers[0].supplier_id });
                    }
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer flex items-center justify-between transition ${
                    activeBranch === 'suppliers'
                      ? 'border-[#0078D4] bg-[#EFF6FF] text-[#0F4C81]'
                      : 'border-transparent hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <BrandIcon name="building" size={14} duotone />
                    <span>Proveedores Aliados</span>
                  </span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200">
                    {suppliers.length}
                  </span>
                </button>
              )}
            </div>

            {/* Vista rápida de Planes en el árbol */}
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 px-1">
                Acceso Rápido · Planes
              </div>
              {plans.map((p) => {
                const selected =
                  inspectorTarget.kind === 'plan' && inspectorTarget.planCode === p.plan_codigo;
                return (
                  <button
                    key={p.plan_codigo}
                    type="button"
                    onClick={() => {
                      setActiveBranch('plans');
                      setInspectorTarget({ kind: 'plan', planCode: p.plan_codigo });
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer flex items-center justify-between ${
                      selected
                        ? 'border-sky-300 bg-sky-50/70 font-bold text-slate-900'
                        : 'border-transparent hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <span className="truncate">{p.nombre_comercial}</span>
                    <span className="font-mono text-[11px] font-bold text-slate-900">
                      ${p.price_usd_monthly}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* ================================================================= */}
          {/* PANEL CENTRAL (6 cols): LIENZO DE CATÁLOGO / PLANES / PROVEEDORES */}
          {/* ================================================================= */}
          <Card className="xl:col-span-6 p-4 space-y-3">
            {activeBranch === 'plans' && (
              <>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Planes Comerciales SaaS Publicados
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Selecciona un plan para inspeccionar límites, monedas y enlace directo al Editor Web.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {plans.map((plan) => {
                    const selected =
                      inspectorTarget.kind === 'plan' &&
                      inspectorTarget.planCode === plan.plan_codigo;
                    return (
                      <button
                        key={plan.plan_codigo}
                        type="button"
                        onClick={() =>
                          setInspectorTarget({ kind: 'plan', planCode: plan.plan_codigo })
                        }
                        className={`text-left p-4 rounded-xl border transition cursor-pointer space-y-2 ${
                          selected
                            ? 'border-[#0078D4] bg-[#EFF6FF]/60 ring-1 ring-[#0078D4]/30'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold text-slate-900">
                            {plan.nombre_comercial}
                          </span>
                          {plan.recommended && (
                            <span className="px-1.5 py-0.5 rounded-full bg-sky-100 text-[#0F4C81] text-[9px] font-extrabold">
                              TOP
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-2xl font-extrabold text-slate-900">
                          ${plan.price_usd_monthly}
                          <span className="text-[11px] font-sans font-semibold text-slate-500">
                            {' '}
                            USD/mes
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">
                          MXN {plan.price_mxn_monthly.toLocaleString('en-US')} · EUR {plan.price_eur_monthly}
                        </div>
                        <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                          {plan.max_sites ? `Hasta ${plan.max_sites} plantas` : 'Plantas ilimitadas'} ·{' '}
                          {plan.max_assets ? `Hasta ${plan.max_assets} activos` : 'Activos ilimitados'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {activeBranch === 'catalog' && (
              <>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Catálogo Comercial Maestro ({filteredCatalog.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Haz clic en cualquier fila para abrir su inspector de propiedades
                      {canViewMargins ? ' y margen en el panel derecho.' : ' en el panel derecho.'}
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                        <th className="py-2 pr-3 font-bold">SKU / Producto</th>
                        <th className="py-2 pr-3 font-bold">Tipo</th>
                        <th className="py-2 pr-3 font-bold">Proveedor</th>
                        {canViewMargins && (
                          <th className="py-2 pr-3 font-bold text-right text-indigo-700">Costo USD</th>
                        )}
                        <th className="py-2 pr-3 font-bold text-right">Precio USD</th>
                        <th className="py-2 pr-3 font-bold text-right">Precio MXN</th>
                        {canViewMargins && (
                          <th className="py-2 font-bold text-right text-emerald-700">Margen</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCatalog.map((item) => {
                        const selected =
                          inspectorTarget.kind === 'item' &&
                          inspectorTarget.itemId === item.item_id;
                        return (
                          <tr
                            key={item.item_id}
                            onClick={() => {
                              hydrateItemForm(item);
                              setInspectorTarget({ kind: 'item', itemId: item.item_id });
                            }}
                            className={`cursor-pointer transition ${
                              selected ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td className="py-2.5 pr-3">
                              <div className="font-bold text-slate-900">{item.nombre}</div>
                              <div className="text-[10px] font-mono text-slate-500">{item.sku}</div>
                            </td>
                            <td className="py-2.5 pr-3 text-slate-600">
                              {item.tipo_item.replace(/_/g, ' ')}
                            </td>
                            <td className="py-2.5 pr-3 text-slate-600">
                              {item.supplier_nombre || 'Directo'}
                            </td>
                            {canViewMargins && (
                              <td className="py-2.5 pr-3 text-right font-mono font-semibold text-indigo-700">
                                {item.costo_unitario_usd !== null
                                  ? `$${item.costo_unitario_usd}`
                                  : '—'}
                              </td>
                            )}
                            <td className="py-2.5 pr-3 text-right font-mono font-bold text-slate-900">
                              ${item.precio_lista_usd}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-slate-700">
                              ${item.precio_lista_mxn.toLocaleString('en-US')}
                            </td>
                            {canViewMargins && (
                              <td className="py-2.5 text-right font-mono font-extrabold text-emerald-700">
                                {item.margen_estimado_pct !== null
                                  ? `${item.margen_estimado_pct}%`
                                  : '—'}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {activeBranch === 'suppliers' && canManageSuppliers && (
              <>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Proveedores Aliados ({filteredSuppliers.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Haz clic en un proveedor para editar sus datos operativos, tiempos de entrega y correo de pedidos.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredSuppliers.map((sup) => {
                    const selected =
                      inspectorTarget.kind === 'supplier' &&
                      inspectorTarget.supplierId === sup.supplier_id;
                    return (
                      <button
                        key={sup.supplier_id}
                        type="button"
                        onClick={() => {
                          hydrateSupplierForm(sup);
                          setInspectorTarget({ kind: 'supplier', supplierId: sup.supplier_id });
                        }}
                        className={`text-left p-3.5 rounded-xl border transition cursor-pointer space-y-1.5 ${
                          selected
                            ? 'border-[#0078D4] bg-[#EFF6FF]/60 ring-1 ring-[#0078D4]/30'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-extrabold text-slate-900">
                            {sup.nombre_comercial}
                          </h4>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono text-[10px] font-bold">
                            {sup.sla_cumplimiento_pct}% SLA
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          {sup.categoria_principal.replace(/_/g, ' ')} · Región {sup.pais_region} ·{' '}
                          {sup.lead_time_dias} días
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {sup.contacto_nombre || 'Contacto general'} ·{' '}
                          {sup.contacto_email || 'Sin correo'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </Card>

          {/* ================================================================= */}
          {/* PANEL DERECHO (3 cols): INSPECTOR DE PROPIEDADES Y MÁRGENES       */}
          {/* ================================================================= */}
          <Card className="xl:col-span-3 p-4 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5">
                <BrandIcon name="sliders" size={14} duotone />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                  Inspector de Propiedades
                </span>
              </div>
              {canViewMargins && inspectorTarget.kind === 'item' && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-extrabold">
                  Margen {previewMargin}%
                </span>
              )}
            </div>

            {inspectorTarget.kind === 'plan' && selectedPlan && (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[10px] font-mono uppercase text-slate-500">
                    {selectedPlan.plan_codigo}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {selectedPlan.nombre_comercial}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Prueba comercial: <strong>{selectedPlan.trial_days} días</strong>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg border border-slate-200 bg-white">
                    <div className="text-[10px] text-slate-500">USD</div>
                    <div className="font-mono font-extrabold text-slate-900">
                      ${selectedPlan.price_usd_monthly}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg border border-slate-200 bg-white">
                    <div className="text-[10px] text-slate-500">MXN</div>
                    <div className="font-mono font-extrabold text-slate-900">
                      ${selectedPlan.price_mxn_monthly.toLocaleString('en-US')}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg border border-slate-200 bg-white">
                    <div className="text-[10px] text-slate-500">EUR</div>
                    <div className="font-mono font-extrabold text-slate-900">
                      €{selectedPlan.price_eur_monthly}
                    </div>
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-1 text-[11px] text-slate-600">
                  <div>
                    Plantas:{' '}
                    <strong className="text-slate-900">
                      {selectedPlan.max_sites ? `Hasta ${selectedPlan.max_sites}` : 'Ilimitadas'}
                    </strong>
                  </div>
                  <div>
                    Activos:{' '}
                    <strong className="text-slate-900">
                      {selectedPlan.max_assets ? `Hasta ${selectedPlan.max_assets}` : 'Ilimitados'}
                    </strong>
                  </div>
                </div>
                {onOpenWebPricingEditor && (
                  <button
                    type="button"
                    onClick={onOpenWebPricingEditor}
                    className="w-full py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white font-bold cursor-pointer"
                  >
                    Editar Plan en Editor Web →
                  </button>
                )}
              </div>
            )}

            {inspectorTarget.kind === 'item' && (
              <>
                {canManageSuppliers ? (
                  <form onSubmit={handleSaveCatalogItem} className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        {editingItemId ? 'Editar Artículo' : 'Registrar Nuevo Artículo'}
                      </span>
                      {editingItemId && (
                        <button
                          type="button"
                          onClick={resetNewItemForm}
                          className="text-[10px] font-bold text-[#0F4C81] hover:underline cursor-pointer"
                        >
                          + Limpiar para nuevo
                        </button>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">SKU *</label>
                      <input
                        value={itemSku}
                        onChange={(e) => setItemSku(e.target.value)}
                        required
                        placeholder="ESD-KIT-2026"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Nombre Comercial *
                      </label>
                      <input
                        value={itemNombre}
                        onChange={(e) => setItemNombre(e.target.value)}
                        required
                        placeholder="Kit Pulseras + Monitor Continuo"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Categoría</label>
                      <EnterpriseSelect
                        value={itemTipo}
                        onChange={(v) => setItemTipo(v as SaasCommercialItemType)}
                        options={ITEM_TYPE_OPTIONS}
                        size="xs"
                        searchable={false}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Proveedor Asociado
                      </label>
                      <EnterpriseSelect
                        value={itemSupplierId}
                        onChange={setItemSupplierId}
                        options={supplierOptions}
                        size="xs"
                      />
                    </div>
                    {/* Bloque protegido de Costos y Márgenes — exclusivo SAAS_OWNER */}
                    <div className="p-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase text-indigo-900">
                          Estructura Financiera (Solo Owner)
                        </span>
                        <span className="font-mono text-[10px] font-extrabold text-emerald-700">
                          {previewMargin}% margen
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-indigo-800 mb-0.5">
                            Costo USD
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={itemCostUsd}
                            onChange={(e) => setItemCostUsd(e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-indigo-200 bg-white font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                            Precio USD
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={itemPriceUsd}
                            onChange={(e) => setItemPriceUsd(e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                          Stock de Referencia
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={itemStock}
                          onChange={(e) => setItemStock(e.target.value)}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white font-bold cursor-pointer"
                    >
                      Guardar en Catálogo
                    </button>
                  </form>
                ) : selectedCatalogItem ? (
                  <div className="space-y-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-slate-500">
                          {selectedCatalogItem.sku}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            openRevisionLedgerDrawer({
                              entityType: 'CATALOG_ITEM',
                              entityId: selectedCatalogItem.item_id || selectedCatalogItem.sku,
                              entityLabel: `${selectedCatalogItem.sku} · ${selectedCatalogItem.nombre}`,
                              fallbackSnapshot: selectedCatalogItem as unknown as Record<string, unknown>,
                            })
                          }
                          className="px-2 py-0.5 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] font-mono text-[10px] font-extrabold cursor-pointer"
                        >
                          Rev/Diff
                        </button>
                      </div>
                      <div className="font-extrabold text-slate-900">
                        {selectedCatalogItem.nombre}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {selectedCatalogItem.tipo_item.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
                        <div className="text-[10px] text-slate-500">Precio Lista USD</div>
                        <div className="font-mono text-base font-extrabold text-slate-900">
                          ${selectedCatalogItem.precio_lista_usd}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
                        <div className="text-[10px] text-slate-500">Precio Lista MXN</div>
                        <div className="font-mono text-base font-extrabold text-slate-900">
                          ${selectedCatalogItem.precio_lista_mxn.toLocaleString('en-US')}
                        </div>
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-600 flex items-start gap-2">
                      <BrandIcon name="lock" size={14} duotone />
                      <span>
                        Costos unitarios de proveedores y márgenes están protegidos exclusivamente para Dirección General (`SAAS_OWNER`).
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-400">
                    Selecciona cualquier artículo en el catálogo central para ver su detalle comercial.
                  </div>
                )}
              </>
            )}

            {inspectorTarget.kind === 'supplier' && canManageSuppliers && (
              <form onSubmit={handleSaveSupplier} className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    {editingSupplierId ? 'Editar Proveedor' : 'Alta de Proveedor Aliado'}
                  </span>
                  {editingSupplierId && (
                    <button
                      type="button"
                      onClick={resetNewSupplierForm}
                      className="text-[10px] font-bold text-[#0F4C81] hover:underline cursor-pointer"
                    >
                      + Nuevo
                    </button>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    Nombre Comercial *
                  </label>
                  <input
                    value={supNombre}
                    onChange={(e) => setSupNombre(e.target.value)}
                    required
                    placeholder="Ej. ElectroStatic Supply Norte"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Especialidad</label>
                  <EnterpriseSelect
                    value={supCat}
                    onChange={(v) => setSupCat(v as SaasSupplierCategory)}
                    options={SUPPLIER_CATEGORY_OPTIONS}
                    size="xs"
                    searchable={false}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Región</label>
                  <EnterpriseSelect
                    value={supRegion}
                    onChange={setSupRegion}
                    options={REGION_OPTIONS}
                    size="xs"
                    searchable={false}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    Ejecutivo de Contacto
                  </label>
                  <input
                    value={supContacto}
                    onChange={(e) => setSupContacto(e.target.value)}
                    placeholder="Nombre completo"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    Correo de Pedidos
                  </label>
                  <input
                    type="email"
                    value={supEmail}
                    onChange={(e) => setSupEmail(e.target.value)}
                    placeholder="pedidos@proveedor.com"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    Tiempo de Entrega (días)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={supLeadDays}
                    onChange={(e) => setSupLeadDays(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white font-bold cursor-pointer"
                >
                  Guardar Proveedor
                </button>
              </form>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};

/**
 * ============================================================================
 * ESPACIO 4 · REGLAS, FLUJOS Y MOTORES IA (Unificado)
 * ============================================================================
 */
export const RulesAiConsolidatedView: React.FC = () => {
  const [section, setSection] = useState<'ai' | 'finops' | 'sla_forms'>('ai');

  return (
    <div className="w-full space-y-4">
      <Card className="p-4 border-t-[3px] border-t-[#0F4C81] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <BrandIcon name="cpu" size={18} duotone badged />
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Reglas, Flujos y Motores IA</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Configura modelos de IA activos, cuotas globales y personalizadas por empresa (FinOps), tiempos de respuesta y formularios dinámicos.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-lg">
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
            onClick={() => setSection('finops')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              section === 'finops' ? 'bg-indigo-700 text-white' : 'text-slate-700 hover:bg-white'
            }`}
          >
            ⚡ FinOps y Cuotas IA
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

      {section === 'ai' && (
        <SaasPlatformOrchestrationPanel key="exec-rules-ai" initialTab="ai_registry" />
      )}
      {section === 'finops' && (
        <AiFinOpsQuotaMonitorPanel mode="master" />
      )}
      {section === 'sla_forms' && (
        <ControlPlaneHelpdeskPanel key="exec-rules-sla" focusSection="sla_forms" initialSubTab="sla_forms" />
      )}
    </div>
  );
};

/**
 * ============================================================================
 * ESPACIO 4 · ORQUESTADOR DE MÓDULOS NO-CODE (Tarjeta Resumen)
 * ============================================================================
 */
export const NoCodeOrchestratorPreviewCard: React.FC = () => {
  return (
    <Card className="p-6 space-y-4 border-indigo-200 bg-indigo-50/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-wider">
            Orquestador Activo
          </span>
          <h2 className="text-base font-extrabold text-slate-900 mt-2">
            Orquestador de Módulos y Flujos Sin Código
          </h2>
          <p className="text-xs text-slate-600 mt-1 max-w-2xl">
            Enciende módulos por plan/empresa con precedencia en cascada y publica nuevos flujos operativos directamente bajo &quot;Módulos Corporativos&quot;.
          </p>
        </div>
      </div>
    </Card>
  );
};
