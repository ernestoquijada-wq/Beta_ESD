import type {
  DynamicWorkflowModuleDto,
  ModuleFeatureFlag,
  ModuleId,
  TenantFeatureFlagsConfig,
} from '../types/domain';

export type ClientModuleCategoryId =
  | 'OPERACION'
  | 'CALIDAD_DOCUMENTACION'
  | 'ADMINISTRACION_SOPORTE'
  | 'MODULOS_CORPORATIVOS';

export interface ClientModuleCategorySpec {
  id: ClientModuleCategoryId;
  label: string;
  sidebarLabel: string;
}

export interface ClientSubFeatureSpec {
  key: string;
  label: string;
  defaultEnabled: boolean;
}

export interface ClientModuleDefinition {
  id: Exclude<ModuleId, 'control_plane'>;
  moduleId: Exclude<ModuleId, 'control_plane'>;
  label: string;
  description: string;
  icon: string;
  category: Exclude<ClientModuleCategoryId, 'MODULOS_CORPORATIVOS'>;
  essential: boolean;
  orchestratorKeys: readonly string[];
  subFeatures: readonly ClientSubFeatureSpec[];
}

export interface ClientSubFeatureItem {
  key: string;
  label: string;
  enabled: boolean;
}

export interface ClientModuleFlagItem {
  id: string;
  moduleId: ModuleId;
  label: string;
  description: string;
  icon: string;
  category: ClientModuleCategoryId;
  categoryLabel: string;
  enabled: boolean;
  locked: boolean;
  isDynamic: boolean;
  subFeatures: ClientSubFeatureItem[];
}

export interface ClientSidebarItemDescriptor {
  id: string;
  moduleId: ModuleId;
  label: string;
  description: string;
  icon: string;
  category: ClientModuleCategoryId;
  isDynamic: boolean;
}

export interface ClientSidebarGroupDescriptor {
  id: ClientModuleCategoryId;
  label: string;
  items: ClientSidebarItemDescriptor[];
}

/**
 * Categorías oficiales compartidas entre el menú lateral del cliente
 * y la pantalla de Módulos de la Plataforma (Fuente Única de Verdad).
 */
export const CLIENT_MODULE_CATEGORIES: readonly ClientModuleCategorySpec[] = [
  {
    id: 'OPERACION',
    label: 'Operación',
    sidebarLabel: 'Operación',
  },
  {
    id: 'CALIDAD_DOCUMENTACION',
    label: 'Calidad y Documentación',
    sidebarLabel: 'Calidad y Documentación',
  },
  {
    id: 'ADMINISTRACION_SOPORTE',
    label: 'Administración y Soporte',
    sidebarLabel: 'Administración y Soporte',
  },
  {
    id: 'MODULOS_CORPORATIVOS',
    label: 'Módulos Adicionales / Corporativos Habilitados',
    sidebarLabel: 'Módulos Corporativos',
  },
];

export const CLIENT_CATEGORY_LABEL_MAP: Readonly<Record<ClientModuleCategoryId, string>> = {
  OPERACION: 'Operación',
  CALIDAD_DOCUMENTACION: 'Calidad y Documentación',
  ADMINISTRACION_SOPORTE: 'Administración y Soporte',
  MODULOS_CORPORATIVOS: 'Módulos Adicionales / Corporativos Habilitados',
};

/**
 * Catálogo maestro único de módulos del cliente.
 * Nunca incluye módulos internos exclusivos del panel corporativo del proveedor.
 */
export const CLIENT_STANDARD_MODULES: readonly ClientModuleDefinition[] = [
  // ── Operación ──
  {
    id: 'dashboard',
    moduleId: 'dashboard',
    label: 'Centro de Control',
    description: 'Indicadores operativos y gráficas en tiempo real',
    icon: 'gauge',
    category: 'OPERACION',
    essential: true,
    orchestratorKeys: ['dashboard'],
    subFeatures: [
      { key: 'bi_analytics', label: 'Tableros y análisis operativo', defaultEnabled: true },
      { key: 'predictive_log10', label: 'Alertas predictivas de tendencia', defaultEnabled: true },
      { key: 'cad_2d', label: 'Mapa interactivo de planta', defaultEnabled: true },
    ],
  },
  {
    id: 'kiosco',
    moduleId: 'kiosco',
    label: 'Verificaciones y Auditorías',
    description: 'Verificaciones técnicas y auditorías de proceso en piso',
    icon: 'qr',
    category: 'OPERACION',
    essential: true,
    orchestratorKeys: ['kiosco'],
    subFeatures: [
      { key: 'quick_check', label: 'Verificación rápida por código QR', defaultEnabled: true },
    ],
  },
  {
    id: 'capa',
    moduleId: 'capa',
    label: 'Acciones Correctivas',
    description: 'Seguimiento de hallazgos, causa raíz y cierres',
    icon: 'wrench',
    category: 'OPERACION',
    essential: false,
    orchestratorKeys: ['capa'],
    subFeatures: [],
  },
  {
    id: 'estructura',
    moduleId: 'estructura',
    label: 'Inventario de Activos',
    description: 'Equipos, estaciones y ubicaciones de planta',
    icon: 'cpu',
    category: 'OPERACION',
    essential: false,
    orchestratorKeys: ['estructura'],
    subFeatures: [],
  },

  // ── Calidad y Documentación ──
  {
    id: 'calidad',
    moduleId: 'calidad',
    label: 'Protocolos y Criterios',
    description: 'Parámetros normativos y listas de verificación',
    icon: 'clipboardCheck',
    category: 'CALIDAD_DOCUMENTACION',
    essential: false,
    orchestratorKeys: ['calidad'],
    subFeatures: [],
  },
  {
    id: 'sops',
    moduleId: 'sops',
    label: 'Procedimientos (SOP)',
    description: 'Manuales, instructivos vigentes y control de versiones',
    icon: 'filePdf',
    category: 'CALIDAD_DOCUMENTACION',
    essential: false,
    orchestratorKeys: ['sops'],
    subFeatures: [],
  },
  {
    id: 'datahub',
    moduleId: 'datahub',
    label: 'Reportes e Inteligencia',
    description: 'Exportación Excel/PDF, expedientes de auditoría y tableros',
    icon: 'database',
    category: 'CALIDAD_DOCUMENTACION',
    essential: false,
    orchestratorKeys: ['datahub'],
    subFeatures: [],
  },
  {
    id: 'copiloto_ia',
    moduleId: 'copiloto_ia',
    label: 'Asistente Normativo IA',
    description: 'Consultas guiadas sobre tus procedimientos aprobados',
    icon: 'sparkles',
    category: 'CALIDAD_DOCUMENTACION',
    essential: false,
    orchestratorKeys: ['copiloto_ia', 'copilot_ia'],
    subFeatures: [],
  },

  // ── Administración y Soporte ──
  {
    id: 'admin',
    moduleId: 'admin',
    label: 'Configuración Organizacional',
    description: 'Estructura, equipos, turnos y permisos',
    icon: 'settings',
    category: 'ADMINISTRACION_SOPORTE',
    essential: true,
    orchestratorKeys: ['admin'],
    subFeatures: [],
  },
  {
    id: 'billing',
    moduleId: 'billing',
    label: 'Suscripción y Facturación',
    description: 'Plan contratado, usuarios y comprobantes',
    icon: 'fileCheck',
    category: 'ADMINISTRACION_SOPORTE',
    essential: true,
    orchestratorKeys: ['billing'],
    subFeatures: [],
  },
  {
    id: 'soporte',
    moduleId: 'soporte',
    label: 'Centro de Soporte',
    description: 'Tickets de ayuda y asistencia técnica',
    icon: 'shieldCheck',
    category: 'ADMINISTRACION_SOPORTE',
    essential: false,
    orchestratorKeys: ['soporte'],
    subFeatures: [],
  },
];

const ESSENTIAL_CLIENT_MODULE_IDS = new Set<string>(
  CLIENT_STANDARD_MODULES.filter((m) => m.essential).map((m) => m.id)
);

const STANDARD_MODULE_BY_ID = new Map<string, ClientModuleDefinition>(
  CLIENT_STANDARD_MODULES.map((m) => [m.id, m])
);

const SUBFEATURE_LABELS: Readonly<Record<string, string>> = {
  bi_analytics: 'Tableros y análisis operativo',
  predictive_log10: 'Alertas predictivas de tendencia',
  cad_2d: 'Mapa interactivo de planta',
  quick_check: 'Verificación rápida por código QR',
};

export function isEssentialClientModule(moduleId: string): boolean {
  return ESSENTIAL_CLIENT_MODULE_IDS.has(moduleId);
}

export function isOrchestratorDisabled(
  keys: readonly string[],
  disabledOrchestratorKeys?: ReadonlySet<string>
): boolean {
  if (!disabledOrchestratorKeys || disabledOrchestratorKeys.size === 0) return false;
  return keys.some((k) => disabledOrchestratorKeys.has(k));
}

export function isClientModuleActive(
  id: string,
  featureFlags: TenantFeatureFlagsConfig | null | undefined,
  disabledOrchestratorKeys?: ReadonlySet<string>
): boolean {
  if (id === 'control_plane') return false;
  if (isEssentialClientModule(id)) return true;

  const def = STANDARD_MODULE_BY_ID.get(id);
  const orchKeys = def ? def.orchestratorKeys : [id];
  if (isOrchestratorDisabled(orchKeys, disabledOrchestratorKeys)) {
    return false;
  }

  const stored = featureFlags?.modules?.[id];
  if (!stored) return true;
  return stored.enabled !== false;
}

function buildSubFeaturesForModule(
  def: ClientModuleDefinition,
  stored?: ModuleFeatureFlag
): ClientSubFeatureItem[] {
  const storedSubs = stored?.sub_features || {};
  const knownKeys = new Set<string>();
  const items: ClientSubFeatureItem[] = def.subFeatures.map((sf) => {
    knownKeys.add(sf.key);
    const hasOverride = Object.prototype.hasOwnProperty.call(storedSubs, sf.key);
    return {
      key: sf.key,
      label: sf.label,
      enabled: hasOverride ? Boolean(storedSubs[sf.key]) : sf.defaultEnabled,
    };
  });

  Object.entries(storedSubs).forEach(([key, val]) => {
    if (knownKeys.has(key)) return;
    items.push({
      key,
      label: SUBFEATURE_LABELS[key] || key.replace(/_/g, ' '),
      enabled: Boolean(val),
    });
  });

  return items;
}

function mapStandardModuleToFlagItem(
  def: ClientModuleDefinition,
  featureFlags: TenantFeatureFlagsConfig | null | undefined,
  disabledOrchestratorKeys?: ReadonlySet<string>
): ClientModuleFlagItem {
  const stored = featureFlags?.modules?.[def.id];
  const enabled = isClientModuleActive(def.id, featureFlags, disabledOrchestratorKeys);
  return {
    id: def.id,
    moduleId: def.moduleId,
    label: def.label,
    description: def.description,
    icon: def.icon,
    category: def.category,
    categoryLabel: CLIENT_CATEGORY_LABEL_MAP[def.category],
    enabled,
    locked: def.essential,
    isDynamic: false,
    subFeatures: buildSubFeaturesForModule(def, stored),
  };
}

function mapDynamicModuleToFlagItem(
  dyn: DynamicWorkflowModuleDto,
  featureFlags: TenantFeatureFlagsConfig | null | undefined,
  disabledOrchestratorKeys?: ReadonlySet<string>
): ClientModuleFlagItem {
  const id = `dyn_${dyn.workflow_module_id}`;
  const enabled = isClientModuleActive(id, featureFlags, disabledOrchestratorKeys);
  return {
    id,
    moduleId: 'dashboard',
    label: dyn.nombre_ejecutivo,
    description:
      dyn.descripcion || 'Módulo corporativo adicional habilitado para tu organización',
    icon: dyn.icon_name || 'layers',
    category: 'MODULOS_CORPORATIVOS',
    categoryLabel: CLIENT_CATEGORY_LABEL_MAP.MODULOS_CORPORATIVOS,
    enabled,
    locked: false,
    isDynamic: true,
    subFeatures: [],
  };
}

/**
 * Construye la lista completa de módulos gobernables por la empresa cliente.
 * Filtra automáticamente cualquier módulo exclusivo de administración interna SaaS.
 */
export function buildClientModuleCatalog(
  featureFlags: TenantFeatureFlagsConfig | null | undefined,
  dynamicModules: readonly DynamicWorkflowModuleDto[] = [],
  disabledOrchestratorKeys?: ReadonlySet<string>
): ClientModuleFlagItem[] {
  const standardItems = CLIENT_STANDARD_MODULES.map((def) =>
    mapStandardModuleToFlagItem(def, featureFlags, disabledOrchestratorKeys)
  );

  const dynamicItems = dynamicModules
    .filter((m) => m.activo && m.target_plane === 'TENANT')
    .map((m) => mapDynamicModuleToFlagItem(m, featureFlags, disabledOrchestratorKeys));

  return [...standardItems, ...dynamicItems];
}

/**
 * Construye exactamente los grupos e ítems visibles en el menú lateral del cliente
 * a partir de la misma Fuente Única de Verdad que Módulos de la Plataforma.
 */
export function buildClientSidebarGroups(
  featureFlags: TenantFeatureFlagsConfig | null | undefined,
  dynamicModules: readonly DynamicWorkflowModuleDto[] = [],
  disabledOrchestratorKeys?: ReadonlySet<string>
): ClientSidebarGroupDescriptor[] {
  const catalog = buildClientModuleCatalog(
    featureFlags,
    dynamicModules,
    disabledOrchestratorKeys
  ).filter((item) => item.enabled && item.id !== 'copiloto_ia');

  return CLIENT_MODULE_CATEGORIES.map((cat) => ({
    id: cat.id,
    label: cat.sidebarLabel,
    items: catalog
      .filter((item) => item.category === cat.id)
      .map((item) => ({
        id: item.id,
        moduleId: item.moduleId,
        label: item.label,
        description: item.description,
        icon: item.icon,
        category: item.category,
        isDynamic: item.isDynamic,
      })),
  })).filter((grp) => grp.items.length > 0);
}

/**
 * Serializa el estado editable de Módulos de la Plataforma en un objeto
 * TenantFeatureFlagsConfig limpio y sin módulos internos del proveedor.
 */
export function serializeClientModuleFlags(
  modules: readonly ClientModuleFlagItem[]
): TenantFeatureFlagsConfig {
  const modulesMap: Record<string, ModuleFeatureFlag> = {};
  for (const mod of modules) {
    if (mod.id === 'control_plane') continue;
    const subMap: Record<string, boolean> = {};
    for (const sf of mod.subFeatures) {
      subMap[sf.key] = sf.enabled;
    }
    modulesMap[mod.id] = {
      enabled: mod.locked ? true : mod.enabled,
      locked_core: mod.locked,
      label: mod.label,
      description: mod.description,
      ...(mod.subFeatures.length > 0 ? { sub_features: subMap } : {}),
    };
  }
  return {
    schema_version: 'saas-tenant-config-v3',
    modules: modulesMap,
  };
}

/**
 * Resuelve el nombre amigable en español de un módulo del cliente a partir de su ID.
 */
export function resolveClientModuleLabel(
  id: string,
  dynamicModules: readonly DynamicWorkflowModuleDto[] = []
): string {
  const standard = STANDARD_MODULE_BY_ID.get(id);
  if (standard) return standard.label;
  if (id.startsWith('dyn_')) {
    const targetId = id.slice(4);
    const dyn = dynamicModules.find((m) => m.workflow_module_id === targetId);
    if (dyn) return dyn.nombre_ejecutivo;
  }
  return id;
}
