import type {
  ControlPlaneExecutiveViewId,
  ControlPlaneExecutiveWorkspaceId,
  ControlPlaneGovernanceDomain,
  CorporateRole,
  ExecutiveProductDemandRowDto,
  SaasCommercialCatalogItemDto,
  SaasCustomerOrderDto,
  SaasSupplierDto,
  SupportedCurrency,
} from '../contracts/sharedDomain';
import { canSaasRolePerform, normalizeControlPlaneRole } from './SaasOrchestrationService';

/**
 * ============================================================================
 * 🏛️ CONTROL PLANE EXECUTIVE SERVICE — 4 ESPACIOS, GLOSARIO, MÁRGENES Y PEDIDOS
 * ============================================================================
 * Isomórfico (cero `any`, cero dependencias Node):
 * 1. Define la navegación lateral ejecutiva en 4 Espacios de Negocio sin
 *    tecnicismos, filtrada estrictamente por rol departamental SaaS.
 * 2. Implementa Decisión 2 aprobada por el PO:
 *    - Costos de proveedores y márgenes de pedidos: EXCLUSIVO `SAAS_OWNER`.
 *    - `SAAS_SALES_B2B`: vista comercial de catálogo/pedidos sin costos ni márgenes.
 *    - `SAAS_MARKETING_GROWTH`: precios de planes SaaS y Editor Web (CMS), sin costos de proveedores.
 * 3. Cálculos determinísticos de margen bruto, totales de pedido y ranking de demanda.
 */

export interface ExecutiveNavItemDescriptor {
  id: ControlPlaneExecutiveViewId;
  workspace: ControlPlaneExecutiveWorkspaceId;
  label: string;
  subtitle: string;
  iconName: string;
  moduleKey: string;
}

export interface ExecutiveNavWorkspaceGroup {
  workspaceId: ControlPlaneExecutiveWorkspaceId;
  label: string;
  items: ExecutiveNavItemDescriptor[];
}

export const EXECUTIVE_CONTROL_PLANE_CATALOG: ReadonlyArray<ExecutiveNavWorkspaceGroup> = [
  {
    workspaceId: 'COMERCIAL_CLIENTES',
    label: 'Comercial y Clientes',
    items: [
      {
        id: 'cp_onboarding',
        workspace: 'COMERCIAL_CLIENTES',
        label: 'Altas y Accesos',
        subtitle: 'Empresas, pruebas activas, planes y avance de configuración',
        iconName: 'users',
        moduleKey: 'cp_onboarding',
      },
      {
        id: 'cp_opportunities',
        workspace: 'COMERCIAL_CLIENTES',
        label: 'Oportunidades en Plantas',
        subtitle: 'Necesidades detectadas de consumibles, hardware RTLS y consultoría',
        iconName: 'activity',
        moduleKey: 'cp_opportunities',
      },
      {
        id: 'cp_orders',
        workspace: 'COMERCIAL_CLIENTES',
        label: 'Pedidos y Cotizaciones',
        subtitle: 'Seguimiento comercial de productos solicitados hasta el cierre',
        iconName: 'fileCheck',
        moduleKey: 'cp_orders',
      },
    ],
  },
  {
    workspaceId: 'MESA_SOPORTE',
    label: 'Mesa de Soporte',
    items: [
      {
        id: 'cp_support_inbox',
        workspace: 'MESA_SOPORTE',
        label: 'Bandeja por Región',
        subtitle: 'Atención de fallas y solicitudes con relojes de respuesta',
        iconName: 'shield',
        moduleKey: 'cp_support',
      },
      {
        id: 'cp_support_assist',
        workspace: 'MESA_SOPORTE',
        label: 'Asistente de Solución',
        subtitle: 'Guía asistida para resolver incidencias más rápido',
        iconName: 'sparkles',
        moduleKey: 'cp_support',
      },
      {
        id: 'cp_support_remote',
        workspace: 'MESA_SOPORTE',
        label: 'Accesos Remotos Autorizados',
        subtitle: 'Sesiones temporales aprobadas por el cliente con bitácora',
        iconName: 'lock',
        moduleKey: 'cp_support',
      },
    ],
  },
  {
    workspaceId: 'DIRECCION_CORPORATIVA',
    label: 'Dirección Corporativa',
    items: [
      {
        id: 'cp_revenue',
        workspace: 'DIRECCION_CORPORATIVA',
        label: 'Ingresos y Suscripciones',
        subtitle: 'Ventas cerradas, ingresos recurrentes y crecimiento regional',
        iconName: 'gauge',
        moduleKey: 'cp_revenue',
      },
      {
        id: 'cp_demand_suppliers',
        workspace: 'DIRECCION_CORPORATIVA',
        label: 'Productos, Demanda y Proveedores',
        subtitle: 'Ranking de artículos solicitados, proveedores y márgenes',
        iconName: 'database',
        moduleKey: 'cp_demand',
      },
      {
        id: 'cp_product_improvement',
        workspace: 'DIRECCION_CORPORATIVA',
        label: 'Mejora Continua del Producto',
        subtitle: 'Experiencia de usuarios y Analítica Ejecutiva 360°',
        iconName: 'clipboardCheck',
        moduleKey: 'cp_product_ux',
      },
    ],
  },
  {
    workspaceId: 'ADMIN_MAESTRA',
    label: 'Administración Maestra',
    items: [
      {
        id: 'cp_nocode_orchestrator',
        workspace: 'ADMIN_MAESTRA',
        label: 'Orquestador de Módulos',
        subtitle: 'Encendido de funciones y flujos sin código',
        iconName: 'cpu',
        moduleKey: 'cp_nocode',
      },
      {
        id: 'cp_master_catalog',
        workspace: 'ADMIN_MAESTRA',
        label: 'Catálogo, Proveedores y Precios',
        subtitle: 'Planes, insumos, hardware, servicios y proveedores',
        iconName: 'wrench',
        moduleKey: 'cp_catalog',
      },
      {
        id: 'cp_web_editor',
        workspace: 'ADMIN_MAESTRA',
        label: 'Editor de Página Web y Venta',
        subtitle: 'Constructor visual de vitrina pública y precios',
        iconName: 'globe',
        moduleKey: 'cp_web_editor',
      },
      {
        id: 'cp_rules_ai',
        workspace: 'ADMIN_MAESTRA',
        label: 'Reglas, Flujos y Motores IA',
        subtitle: 'Tiempos de respuesta, formularios y modelos de inteligencia',
        iconName: 'settings',
        moduleKey: 'cp_rules_ai',
      },
      {
        id: 'cp_internal_team',
        workspace: 'ADMIN_MAESTRA',
        label: 'Equipo Interno y Permisos',
        subtitle: 'Personal por departamento y región operativa',
        iconName: 'users',
        moduleKey: 'cp_team',
      },
    ],
  },
];

/**
 * Decisión 2 aprobada por el PO:
 * Costos unitarios de proveedores y márgenes brutos son visibles EXCLUSIVAMENTE para SAAS_OWNER.
 */
export function canRoleViewCostsAndMargins(role: CorporateRole | string | null | undefined): boolean {
  return normalizeControlPlaneRole(role) === 'SAAS_OWNER';
}

export function canRoleManageSuppliersAndCatalog(role: CorporateRole | string | null | undefined): boolean {
  return normalizeControlPlaneRole(role) === 'SAAS_OWNER';
}

export function canRoleManagePricingPlansOnly(role: CorporateRole | string | null | undefined): boolean {
  const canonical = normalizeControlPlaneRole(role);
  return canonical === 'SAAS_OWNER' || canonical === 'SAAS_MARKETING_GROWTH';
}

export function resolveAllowedGovernanceDomainsForRole(
  role: CorporateRole | string | null | undefined
): ControlPlaneGovernanceDomain[] {
  const canonical = normalizeControlPlaneRole(role);
  if (!canonical) return [];
  if (canonical === 'SAAS_OWNER') {
    return ['COMMERCIAL', 'SUPPORT', 'CORPORATE', 'MASTER'];
  }
  if (canonical === 'SAAS_SALES_B2B' || canonical === 'SAAS_MARKETING_GROWTH') {
    return ['COMMERCIAL'];
  }
  if (canonical === 'SAAS_SUPPORT_L1' || canonical === 'SAAS_SUPPORT_L2') {
    return ['SUPPORT'];
  }
  if (canonical === 'SAAS_CORPORATE_DIRECTOR' || canonical === 'SAAS_PRODUCT_ANALYST') {
    return ['CORPORATE'];
  }
  return [];
}

export function canRoleManageGovernanceDomain(
  role: CorporateRole | string | null | undefined,
  domain: ControlPlaneGovernanceDomain
): boolean {
  return resolveAllowedGovernanceDomainsForRole(role).includes(domain);
}

export function canRoleAccessExecutiveView(
  role: CorporateRole | string | null | undefined,
  viewId: ControlPlaneExecutiveViewId
): boolean {
  const canonical = normalizeControlPlaneRole(role);
  if (!canonical) return false;
  if (canonical === 'SAAS_OWNER') return true;

  switch (viewId) {
    case 'cp_onboarding':
    case 'cp_opportunities':
    case 'cp_orders':
      return canSaasRolePerform(canonical, 'RADAR_B2B');

    case 'cp_revenue':
    case 'cp_demand_suppliers':
      return canSaasRolePerform(canonical, 'CORPORATE_FINANCE_DEMAND');

    case 'cp_support_inbox':
    case 'cp_support_assist':
    case 'cp_support_remote':
      return canSaasRolePerform(canonical, 'HELPDESK_REGIONAL');

    case 'cp_product_improvement':
      return canSaasRolePerform(canonical, 'UX_FRICTION_ANALYTICS');

    case 'cp_web_editor':
      return canSaasRolePerform(canonical, 'CMS_STUDIO');

    case 'cp_master_catalog':
      return canSaasRolePerform(canonical, 'PRICING_PLANS');

    case 'cp_nocode_orchestrator':
    case 'cp_rules_ai':
    case 'cp_internal_team':
      return false;
  }
}

export function resolveExecutiveNavForRole(
  role: CorporateRole | string | null | undefined,
  disabledModuleKeys?: ReadonlySet<string>
): ExecutiveNavWorkspaceGroup[] {
  const groups: ExecutiveNavWorkspaceGroup[] = [];
  for (const grp of EXECUTIVE_CONTROL_PLANE_CATALOG) {
    const allowedItems = grp.items.filter((item) => {
      if (!canRoleAccessExecutiveView(role, item.id)) return false;
      if (disabledModuleKeys && disabledModuleKeys.has(item.moduleKey) && normalizeControlPlaneRole(role) !== 'SAAS_OWNER') {
        return false;
      }
      return true;
    });
    if (allowedItems.length > 0) {
      groups.push({ ...grp, items: allowedItems });
    }
  }
  return groups;
}

export function computeGrossMarginPct(costUsd: number, priceUsd: number): number {
  const price = Math.max(0, Number(priceUsd || 0));
  const cost = Math.max(0, Number(costUsd || 0));
  if (price <= 0) return 0;
  return Number((((price - cost) / price) * 100).toFixed(1));
}

export function computeOrderEconomics(params: {
  item: Pick<SaasCommercialCatalogItemDto, 'costo_unitario_usd' | 'precio_lista_usd' | 'precio_lista_mxn'>;
  cantidad: number;
  moneda: SupportedCurrency;
}): { precio_unitario: number; subtotal: number; margen_estimado_usd: number } {
  const qty = Math.max(1, Math.round(Number(params.cantidad || 1)));
  const unitPrice =
    params.moneda === 'MXN'
      ? Number(params.item.precio_lista_mxn || 0)
      : params.moneda === 'EUR'
        ? Math.round(Number(params.item.precio_lista_usd || 0) * 0.92)
        : Number(params.item.precio_lista_usd || 0);
  const subtotal = Number((unitPrice * qty).toFixed(2));
  const unitMarginUsd = Math.max(0, Number(params.item.precio_lista_usd || 0) - Number(params.item.costo_unitario_usd || 0));
  return {
    precio_unitario: unitPrice,
    subtotal,
    margen_estimado_usd: Number((unitMarginUsd * qty).toFixed(2)),
  };
}

export function stripSensitiveCostFieldsForRole(
  item: SaasCommercialCatalogItemDto,
  role: CorporateRole | string | null | undefined
): SaasCommercialCatalogItemDto {
  if (canRoleViewCostsAndMargins(role)) return item;
  return {
    ...item,
    costo_unitario_usd: null,
    margen_estimado_pct: null,
  };
}

export function stripSensitiveOrderMarginForRole(
  order: SaasCustomerOrderDto,
  role: CorporateRole | string | null | undefined
): SaasCustomerOrderDto {
  if (canRoleViewCostsAndMargins(role)) return order;
  return {
    ...order,
    margen_estimado: null,
  };
}

export function computeProductDemandRanking(params: {
  orders: readonly SaasCustomerOrderDto[];
  catalog: readonly SaasCommercialCatalogItemDto[];
  suppliers: readonly SaasSupplierDto[];
  includeMargins: boolean;
}): ExecutiveProductDemandRowDto[] {
  const catMap = new Map(params.catalog.map((c) => [c.item_id, c]));
  const supMap = new Map(params.suppliers.map((s) => [s.supplier_id, s]));
  const agg = new Map<
    string,
    {
      units: number;
      ordersCount: number;
      revenueUsd: number;
      marginUsd: number;
    }
  >();

  for (const ord of params.orders) {
    if (ord.estado_pedido === 'CANCELADO') continue;
    const prev = agg.get(ord.item_id) || { units: 0, ordersCount: 0, revenueUsd: 0, marginUsd: 0 };
    const revUsd =
      ord.moneda === 'MXN'
        ? ord.subtotal / 19.8
        : ord.moneda === 'EUR'
          ? ord.subtotal / 0.92
          : ord.subtotal;
    prev.units += Number(ord.cantidad || 1);
    prev.ordersCount += 1;
    prev.revenueUsd += revUsd;
    prev.marginUsd += Number(ord.margen_estimado || 0);
    agg.set(ord.item_id, prev);
  }

  const rows: ExecutiveProductDemandRowDto[] = [];
  for (const [itemId, stats] of agg.entries()) {
    const item = catMap.get(itemId);
    if (!item) continue;
    const sup = item.supplier_id ? supMap.get(item.supplier_id) : undefined;
    rows.push({
      item_id: item.item_id,
      sku: item.sku,
      nombre: item.nombre,
      tipo_item: item.tipo_item,
      supplier_nombre: sup?.nombre_comercial || 'Directo Plataforma',
      unidades_solicitadas: stats.units,
      total_pedidos: stats.ordersCount,
      ingresos_usd: Number(stats.revenueUsd.toFixed(2)),
      margen_bruto_usd: params.includeMargins ? Number(stats.marginUsd.toFixed(2)) : null,
      margen_pct: params.includeMargins
        ? computeGrossMarginPct(Number(item.costo_unitario_usd || 0), Number(item.precio_lista_usd || 0))
        : null,
    });
  }

  return rows.sort((a, b) => b.ingresos_usd - a.ingresos_usd);
}
