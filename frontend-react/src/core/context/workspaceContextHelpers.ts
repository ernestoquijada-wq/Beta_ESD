import type {
  CorporateJwtClaims,
  InitialWorkspacePayload,
  ModuleId,
  PlaneScope,
  SavedEtlProfile,
  SubscriptionStatus,
  TenantEntitlements,
  TenantFeatureFlagsConfig,
} from '../types/domain';

export type WorkspaceThemeMode = 'light' | 'dark';

export const SWR_LAST_KEY_PTR = 'ESD_INIT_PAYLOAD_LAST_KEY';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage;
}

export function buildWorkspaceSwrKey(tenantId?: string, plantId?: string): string {
  const safeTenant = String(tenantId || 'TNT-ELECTRO-01')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  const safePlant = String(plantId || 'GLOBAL')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  return `ESD_INIT_PAYLOAD_${safeTenant || 'TNT-ELECTRO-01'}_${safePlant || 'GLOBAL'}`;
}

export function readCachedWorkspacePayload(
  expectedClaims: CorporateJwtClaims | null,
  storage: StorageLike | null = getDefaultStorage()
): InitialWorkspacePayload | null {
  if (!storage || !expectedClaims) return null;
  try {
    const lastKey = storage.getItem(SWR_LAST_KEY_PTR);
    if (!lastKey) return null;
    const raw = storage.getItem(lastKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InitialWorkspacePayload;
    if (!parsed || parsed.success === false || !parsed.userSession) return null;

    const expectedTenant = expectedClaims['custom:tenant_id'];
    const cachedTenant = parsed.userSession.tenant_id || parsed.userSession.id_cliente;
    if (!expectedTenant || cachedTenant !== expectedTenant) return null;
    if (expectedClaims.email && parsed.userSession.email !== expectedClaims.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedWorkspacePayload(
  payload: InitialWorkspacePayload,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage || !payload?.userSession) return;
  try {
    const tenantId = payload.userSession.tenant_id || payload.userSession.id_cliente || 'TNT-ELECTRO-01';
    const plantId = payload.userSession.id_planta || 'GLOBAL';
    const swrKey = buildWorkspaceSwrKey(tenantId, plantId);
    storage.setItem(swrKey, JSON.stringify(payload));
    storage.setItem(SWR_LAST_KEY_PTR, swrKey);
  } catch {
    // Storage quota or restricted iframe
  }
}

export function extractBrandingUpdates(brandingRes: InitialWorkspacePayload['brandingTheme']): {
  featureFlags?: TenantFeatureFlagsConfig;
  etlProfiles?: SavedEtlProfile[];
  brandColor?: string;
  themeMode?: WorkspaceThemeMode;
} {
  const updates: {
    featureFlags?: TenantFeatureFlagsConfig;
    etlProfiles?: SavedEtlProfile[];
    brandColor?: string;
    themeMode?: WorkspaceThemeMode;
  } = {};

  const ui = brandingRes?.ui;
  if (ui) {
    if (ui.feature_flags) updates.featureFlags = ui.feature_flags;
    if (Array.isArray(ui.etl_profiles)) updates.etlProfiles = ui.etl_profiles;
    const primary = ui.tokens?.colors?.primary || ui.color_primario || brandingRes?.color_primario || brandingRes?.primario;
    if (typeof primary === 'string' && primary.trim()) updates.brandColor = primary.trim();
    if (ui.theme_mode === 'dark' || ui.theme_mode === 'light') updates.themeMode = ui.theme_mode;
    return updates;
  }

  const fallbackPrimary = brandingRes?.color_primario || brandingRes?.primario;
  if (typeof fallbackPrimary === 'string' && fallbackPrimary.trim()) {
    updates.brandColor = fallbackPrimary.trim();
  }
  return updates;
}

export function resolveSubscriptionGovernance(
  entitlements: TenantEntitlements | null,
  sessionRole?: string
): {
  subscriptionStatus: SubscriptionStatus;
  isReadOnlyBillingLock: boolean;
  canManageBilling: boolean;
} {
  const subscriptionStatus: SubscriptionStatus =
    (entitlements?.estado_suscripcion as SubscriptionStatus) || 'ACTIVO';
  const isReadOnlyBillingLock =
    Boolean(entitlements?.read_only_mode) ||
    subscriptionStatus === 'PAST_DUE' ||
    subscriptionStatus === 'SUSPENDIDO' ||
    subscriptionStatus === 'CANCELADO';
  const rol = String(sessionRole || '').toUpperCase();
  const canManageBilling = rol === 'CLIENT_ADMIN' || rol === 'ADMIN' || rol === 'SAAS_OWNER';

  return { subscriptionStatus, isReadOnlyBillingLock, canManageBilling };
}

export function isModuleEntitled(
  moduleId: ModuleId,
  planeScope: PlaneScope,
  canManageBilling: boolean,
  entitlements: TenantEntitlements | null
): boolean {
  if (moduleId === 'control_plane') return planeScope === 'CONTROL';
  if (moduleId === 'billing') return canManageBilling;
  if (moduleId === 'admin' || moduleId === 'dashboard') return true;
  const entitledMap = entitlements?.modules_entitled;
  if (!entitledMap || !(moduleId in entitledMap)) return true;
  return entitledMap[moduleId] !== false;
}

export function isModuleFeatureEnabled(
  moduleId: ModuleId | string,
  entitled: boolean,
  featureFlags: TenantFeatureFlagsConfig | null
): boolean {
  if (!entitled) return false;
  if (
    moduleId === 'admin' ||
    moduleId === 'dashboard' ||
    moduleId === 'kiosco' ||
    moduleId === 'control_plane' ||
    moduleId === 'billing'
  ) {
    return true;
  }
  const modCfg = featureFlags?.modules?.[moduleId];
  if (!modCfg) return true;
  return modCfg.enabled !== false;
}

export function isSubFeatureFlagEnabled(
  moduleId: ModuleId,
  subKey: string,
  moduleEnabled: boolean,
  featureFlags: TenantFeatureFlagsConfig | null
): boolean {
  if (!moduleEnabled) return false;
  const subCfg = featureFlags?.modules?.[moduleId]?.sub_features;
  if (!subCfg || !(subKey in subCfg)) return true;
  return subCfg[subKey] !== false;
}

export function indexEtlProfilesByModule(
  etlProfiles: ReadonlyArray<SavedEtlProfile>
): Map<ModuleId, SavedEtlProfile[]> {
  const index = new Map<ModuleId, SavedEtlProfile[]>();
  for (const profile of etlProfiles) {
    if (!Array.isArray(profile.quick_action_targets)) continue;
    for (const target of profile.quick_action_targets) {
      const list = index.get(target);
      if (list) {
        list.push(profile);
      } else {
        index.set(target, [profile]);
      }
    }
  }
  return index;
}
