import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { createEnterpriseRepositoryContainer } from '../adapters/RepositoryContainer';
import { IEnterpriseRepositories } from '../contracts/IRepositories';
import {
  CorporateJwtClaims,
  CorporateUserSession,
  DashboardKpiSnapshot,
  IdentityProviderType,
  InitialWorkspacePayload,
  ModuleId,
  PlaneScope,
  SavedEtlProfile,
  SubscriptionStatus,
  TenantEntitlements,
  TenantFeatureFlagsConfig,
  WorkspaceCatalogs
} from '../types/domain';

export type ThemeMode = 'light' | 'dark';
export type BrandPreset =
  | 'default'
  | 'epa-cobalt'
  | 'cleanroom-petrol'
  | 'ansi-graphite'
  | 'emerald-industrial'
  | 'crimson-corporate'
  | 'cobalt-aero';

interface EnterpriseContextValue {
  repositories: IEnterpriseRepositories;
  session: CorporateUserSession | null;
  jwtClaims: CorporateJwtClaims | null;
  planeScope: PlaneScope;
  activePlaneView: PlaneScope;
  activeSiteId: string;
  switchWorkspaceContext: (plane: PlaneScope, siteId?: string) => void;
  entitlements: TenantEntitlements | null;
  subscriptionStatus: SubscriptionStatus;
  isReadOnlyBillingLock: boolean;
  canManageBilling: boolean;
  workspaceCatalogs: WorkspaceCatalogs;
  kpiSnapshot: DashboardKpiSnapshot | null;
  isLoadingAuth: boolean;
  isRevalidating: boolean;
  lastSyncedAt: string | null;
  revalidateWorkspace: (options?: { forceRefresh?: boolean; id_planta?: string }) => Promise<void>;
  featureFlags: TenantFeatureFlagsConfig | null;
  etlProfiles: SavedEtlProfile[];
  themeMode: ThemeMode;
  brandPreset: BrandPreset;
  brandColor: string | null;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  setBrandPreset: (preset: BrandPreset) => void;
  setBrandColor: (hexColor: string | null) => void;
  isEntitledModule: (moduleId: ModuleId) => boolean;
  isModuleEnabled: (moduleId: ModuleId) => boolean;
  isSubFeatureEnabled: (moduleId: ModuleId, subKey: string) => boolean;
  canAccessSite: (siteId?: string) => boolean;
  canAccessModule: (moduleId: ModuleId, requiredPlane?: PlaneScope) => boolean;
  getEtlProfilesForModule: (moduleId: ModuleId) => SavedEtlProfile[];
  executeEtlProfileById: (
    profileId: string,
    runtimeFilters?: Partial<SavedEtlProfile['filters']>
  ) => Promise<void>;
  refreshSsoToken: (preferredIdp?: IdentityProviderType) => Promise<void>;
}

const EnterpriseContext = createContext<EnterpriseContextValue | null>(null);

const EMPTY_PROFILES: SavedEtlProfile[] = [];
const EMPTY_CATALOGS: WorkspaceCatalogs = { plantas: [], areas: [], formularios: [] };
const SWR_LAST_KEY_PTR = 'ESD_INIT_PAYLOAD_LAST_KEY';

function buildWorkspaceSwrKey(tenantId?: string, plantId?: string): string {
  const safeTenant = String(tenantId || 'TNT-PLEXUS-01')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  const safePlant = String(plantId || 'GLOBAL')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  return `ESD_INIT_PAYLOAD_${safeTenant || 'TNT-PLEXUS-01'}_${safePlant || 'GLOBAL'}`;
}

function readCachedWorkspacePayload(expectedClaims: CorporateJwtClaims | null): InitialWorkspacePayload | null {
  if (typeof window === 'undefined' || !window.localStorage || !expectedClaims) return null;
  try {
    const lastKey = window.localStorage.getItem(SWR_LAST_KEY_PTR);
    if (!lastKey) return null;
    const raw = window.localStorage.getItem(lastKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InitialWorkspacePayload;
    if (!parsed || parsed.success === false || !parsed.userSession) return null;
    // Guardia Zero-Leak: solo hidratar caché si coincide exactamente con el tenant y usuario autenticado
    const expectedTenant = expectedClaims['custom:tenant_id'];
    const cachedTenant = parsed.userSession.tenant_id || parsed.userSession.id_cliente;
    if (!expectedTenant || cachedTenant !== expectedTenant) return null;
    if (expectedClaims.email && parsed.userSession.email !== expectedClaims.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedWorkspacePayload(payload: InitialWorkspacePayload): void {
  if (typeof window === 'undefined' || !window.localStorage || !payload?.userSession) return;
  try {
    const tenantId = payload.userSession.tenant_id || payload.userSession.id_cliente || 'TNT-PLEXUS-01';
    const plantId = payload.userSession.id_planta || 'GLOBAL';
    const swrKey = buildWorkspaceSwrKey(tenantId, plantId);
    window.localStorage.setItem(swrKey, JSON.stringify(payload));
    window.localStorage.setItem(SWR_LAST_KEY_PTR, swrKey);
  } catch {}
}

/**
 * ============================================================================
 * 🛡️ GLOBAL PROVIDERS: REPOSITORY + SSO AUTH + FEATURE FLAGS + THEME ENGINE
 * ============================================================================
 */
export const EnterpriseRootProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [{ repositories, identityBroker }] = useState(() => createEnterpriseRepositoryContainer());
  const bootstrapSeqRef = useRef(0);
  const [session, setSession] = useState<CorporateUserSession | null>(null);
  const [jwtClaims, setJwtClaims] = useState<CorporateJwtClaims | null>(identityBroker.getClaims());
  const [entitlements, setEntitlements] = useState<TenantEntitlements | null>(null);
  const [workspaceCatalogs, setWorkspaceCatalogs] = useState<WorkspaceCatalogs>(EMPTY_CATALOGS);
  const [kpiSnapshot, setKpiSnapshot] = useState<DashboardKpiSnapshot | null>(null);
  const [featureFlags, setFeatureFlags] = useState<TenantFeatureFlagsConfig | null>(null);
  const [etlProfiles, setEtlProfiles] = useState<SavedEtlProfile[]>([]);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);
  const [isRevalidating, setIsRevalidating] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [brandPreset, setBrandPreset] = useState<BrandPreset>('default');
  const [brandColor, setBrandColor] = useState<string | null>(null);

  const applyWorkspacePayload = useCallback(
    (payload: InitialWorkspacePayload, options?: { skipExpiredJwt?: boolean }) => {
      if (!payload || payload.success === false) return;

      if (payload.userSession && payload.userSession.success !== false) {
        const rawToken = payload.userSession.jwt_token;
        const claims = rawToken ? identityBroker.parseJwtClaims(rawToken) : null;
        const nowSec = Math.floor(Date.now() / 1000);
        const isExpired = Boolean(claims?.exp && claims.exp <= nowSec);

        if (!(options?.skipExpiredJwt && isExpired)) {
          identityBroker.hydrateFromSession(payload.userSession);
          setJwtClaims(identityBroker.getClaims());
        } else if (claims) {
          setJwtClaims(claims);
        }
        setSession(payload.userSession);
      }

      if (payload.entitlements) {
        setEntitlements(payload.entitlements);
      }
      if (payload.catalogos) {
        setWorkspaceCatalogs({
          plantas: Array.isArray(payload.catalogos.plantas) ? payload.catalogos.plantas : [],
          areas: Array.isArray(payload.catalogos.areas) ? payload.catalogos.areas : [],
          formularios: Array.isArray(payload.catalogos.formularios) ? payload.catalogos.formularios : []
        });
      }
      if (payload.kpiSnapshot) {
        setKpiSnapshot(payload.kpiSnapshot);
      }

      const brandingRes = payload.brandingTheme;
      const ui = brandingRes?.ui;
      if (ui) {
        if (ui.feature_flags) {
          setFeatureFlags(ui.feature_flags);
        }
        if (Array.isArray(ui.etl_profiles)) {
          setEtlProfiles(ui.etl_profiles);
        }
        const tenantPrimary = ui.tokens?.colors?.primary || ui.color_primario || brandingRes?.color_primario || brandingRes?.primario;
        if (typeof tenantPrimary === 'string' && tenantPrimary.trim()) {
          setBrandColor(tenantPrimary.trim());
        }
        if (ui.theme_mode === 'dark' || ui.theme_mode === 'light') {
          setThemeMode(ui.theme_mode);
        }
      } else {
        const fallbackPrimary = brandingRes?.color_primario || brandingRes?.primario;
        if (typeof fallbackPrimary === 'string' && fallbackPrimary.trim()) {
          setBrandColor(fallbackPrimary.trim());
        }
      }

      setLastSyncedAt(payload.cachedAt || new Date().toISOString());
    },
    [identityBroker]
  );

  const bootstrapEnterpriseContext = useCallback(
    async (options?: { forceRefresh?: boolean; id_planta?: string; skipLocalCache?: boolean }) => {
      const reqSeq = ++bootstrapSeqRef.current;
      const cached = !options?.skipLocalCache
        ? readCachedWorkspacePayload(identityBroker.getClaims())
        : null;

      if (cached) {
        // Stale-While-Revalidate: pinta de inmediato solo tras validar coincidencia de tenant/usuario
        applyWorkspacePayload(cached, { skipExpiredJwt: true });
        setIsLoadingAuth(false);
        setIsRevalidating(true);
      } else {
        setIsLoadingAuth(true);
      }

      try {
        // Única llamada consolidada: elimina el waterfall (getSession + getBranding + getEntitlements + KPIs)
        const freshPayload = await repositories.dashboard.getInitialWorkspacePayload({
          forceRefresh: Boolean(options?.forceRefresh),
          id_planta: options?.id_planta,
          silent: Boolean(cached)
        });

        if (reqSeq !== bootstrapSeqRef.current) return;

        if (freshPayload && freshPayload.success !== false) {
          // Guardia RLS en cliente: si cambió usuario, tenant o planta, descartar caché previo
          if (
            cached?.userSession &&
            (cached.userSession.email !== freshPayload.userSession?.email ||
              cached.userSession.tenant_id !== freshPayload.userSession?.tenant_id ||
              cached.userSession.id_planta !== freshPayload.userSession?.id_planta)
          ) {
            try {
              const staleKey = buildWorkspaceSwrKey(
                cached.userSession.tenant_id || cached.userSession.id_cliente,
                cached.userSession.id_planta
              );
              window.localStorage.removeItem(staleKey);
            } catch {}
          }

          applyWorkspacePayload(freshPayload, { skipExpiredJwt: false });
          writeCachedWorkspacePayload(freshPayload);
        } else {
          toast.error('Error al inicializar contexto corporativo', {
            description: freshPayload?.error
          });
        }
      } catch (err: any) {
        if (reqSeq !== bootstrapSeqRef.current) return;
        toast.error('Error al inicializar contexto corporativo', {
          description: err?.message
        });
      } finally {
        if (reqSeq === bootstrapSeqRef.current) {
          setIsLoadingAuth(false);
          setIsRevalidating(false);
        }
      }
    },
    [repositories, identityBroker, applyWorkspacePayload]
  );

  const revalidateWorkspace = useCallback(
    async (options?: { forceRefresh?: boolean; id_planta?: string }) => {
      await bootstrapEnterpriseContext({
        forceRefresh: options?.forceRefresh ?? true,
        id_planta: options?.id_planta,
        skipLocalCache: false
      });
    },
    [bootstrapEnterpriseContext]
  );

  useEffect(() => {
    bootstrapEnterpriseContext();
  }, [bootstrapEnterpriseContext]);

  // White-Label & Light/Dark synchronization zero-reload via native CSS Tokens
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.themeMode = themeMode;
    if (brandPreset === 'default') {
      delete root.dataset.brand;
    } else {
      root.dataset.brand = brandPreset;
    }

    if (brandColor) {
      root.style.setProperty('--token-brand-primary', brandColor);
    } else {
      root.style.removeProperty('--token-brand-primary');
    }
  }, [themeMode, brandPreset, brandColor]);

  const toggleThemeMode = useCallback(() => {
    setThemeMode((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const planeScope = useMemo<PlaneScope>(
    () => identityBroker.getPlaneScope(),
    [identityBroker, jwtClaims]
  );

  const [activePlaneView, setActivePlaneView] = useState<PlaneScope>(planeScope);
  const [activeSiteId, setActiveSiteId] = useState<string>('ALL');

  useEffect(() => {
    setActivePlaneView(planeScope);
    if (session?.id_planta && session.id_planta !== 'GLOBAL') {
      setActiveSiteId(session.id_planta);
    }
  }, [planeScope, session?.id_planta]);

  const switchWorkspaceContext = useCallback(
    (nextPlane: PlaneScope, nextSiteId?: string) => {
      if (nextPlane === 'CONTROL' && planeScope !== 'CONTROL') {
        toast.warning('Acceso exclusivo Control Plane', {
          description: 'Solo un perfil SAAS_OWNER puede cambiar a la vista Global B2B.'
        });
        return;
      }
      setActivePlaneView(nextPlane);
      if (nextSiteId) {
        setActiveSiteId(nextSiteId);
      } else if (nextPlane === 'CONTROL') {
        setActiveSiteId('GLOBAL');
      }
    },
    [planeScope]
  );

  const subscriptionStatus = useMemo<SubscriptionStatus>(
    () => (entitlements?.estado_suscripcion as SubscriptionStatus) || 'ACTIVO',
    [entitlements?.estado_suscripcion]
  );

  const isReadOnlyBillingLock = useMemo<boolean>(
    () =>
      Boolean(entitlements?.read_only_mode) ||
      subscriptionStatus === 'PAST_DUE' ||
      subscriptionStatus === 'SUSPENDIDO' ||
      subscriptionStatus === 'CANCELADO',
    [entitlements?.read_only_mode, subscriptionStatus]
  );

  const canManageBilling = useMemo<boolean>(() => {
    const rol = String(session?.rol || '').toUpperCase();
    return rol === 'CLIENT_ADMIN' || rol === 'ADMIN' || rol === 'SAAS_OWNER';
  }, [session?.rol]);

  const isEntitledModule = useCallback(
    (moduleId: ModuleId): boolean => {
      if (moduleId === 'control_plane') return planeScope === 'CONTROL';
      // Superficie Operativa: Suscripción y Facturación exclusiva para CLIENT_ADMIN
      if (moduleId === 'billing') return canManageBilling;
      if (moduleId === 'admin' || moduleId === 'dashboard') return true;
      const entitledMap = entitlements?.modules_entitled;
      if (!entitledMap || !(moduleId in entitledMap)) return true;
      return entitledMap[moduleId] !== false;
    },
    [entitlements, planeScope, canManageBilling]
  );

  const isModuleEnabled = useCallback(
    (moduleId: ModuleId): boolean => {
      if (!isEntitledModule(moduleId)) return false;
      if (moduleId === 'admin' || moduleId === 'dashboard' || moduleId === 'control_plane' || moduleId === 'billing') {
        return true;
      }
      const modCfg = featureFlags?.modules?.[moduleId];
      if (!modCfg) return true;
      return modCfg.enabled !== false;
    },
    [featureFlags, isEntitledModule]
  );

  const isSubFeatureEnabled = useCallback(
    (moduleId: ModuleId, subKey: string): boolean => {
      if (!isModuleEnabled(moduleId)) return false;
      const subCfg = featureFlags?.modules?.[moduleId]?.sub_features;
      if (!subCfg || !(subKey in subCfg)) return true;
      return subCfg[subKey] !== false;
    },
    [featureFlags, isModuleEnabled]
  );

  const canAccessSite = useCallback(
    (siteId?: string): boolean => identityBroker.canAccessSite(siteId),
    [identityBroker, jwtClaims]
  );

  const canAccessModule = useCallback(
    (moduleId: ModuleId, requiredPlane: PlaneScope = 'TENANT'): boolean => {
      return isModuleEnabled(moduleId) && identityBroker.canAccessModule(moduleId, requiredPlane);
    },
    [isModuleEnabled, identityBroker, jwtClaims]
  );

  // Precomputa índice O(1) por módulo para evitar filtrado repetido en cada render
  const etlProfilesByModule = useMemo(() => {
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
  }, [etlProfiles]);

  const getEtlProfilesForModule = useCallback(
    (moduleId: ModuleId): SavedEtlProfile[] => {
      return etlProfilesByModule.get(moduleId) ?? EMPTY_PROFILES;
    },
    [etlProfilesByModule]
  );

  const executeEtlProfileById = useCallback(
    async (profileId: string, runtimeFilters?: Partial<SavedEtlProfile['filters']>) => {
      const found = etlProfiles.find((p) => p.profile_id === profileId);
      if (!found) {
        toast.warning('Perfil ETL no encontrado', {
          description: `No existe el perfil '${profileId}' en la configuración del Tenant.`
        });
        return;
      }

      const payload: SavedEtlProfile = {
        ...found,
        filters: {
          ...found.filters,
          ...(runtimeFilters || {})
        }
      };

      toast.promise(
        async () => {
          const res = await repositories.datahub.exportReport(payload);
          if (!res || !res.success) {
            throw new Error(res?.error || 'Error en pipeline ETL.');
          }
          if (res.destination === 'GOOGLE_SHEET' && res.url) {
            window.open(res.url, '_blank');
          }
          return res;
        },
        {
          loading: `Ejecutando perfil '${found.button_label || found.profile_name}'...`,
          success: (res) =>
            `Sábana exportada (${res.rowsExported} filas × ${res.columnsExported} columnas)`,
          error: (err) => `Fallo en exportación ETL: ${err.message}`
        }
      );
    },
    [etlProfiles, repositories]
  );

  const refreshSsoToken = useCallback(
    async (preferredIdp?: IdentityProviderType) => {
      const updated = await repositories.auth.refreshSsoToken(preferredIdp);
      if (updated && updated.jwt_token) {
        identityBroker.hydrateFromSession(updated);
        setSession(updated);
        setJwtClaims(identityBroker.getClaims());
      }
    },
    [repositories, identityBroker]
  );

  const value = useMemo<EnterpriseContextValue>(
    () => ({
      repositories,
      session,
      jwtClaims,
      planeScope,
      activePlaneView,
      activeSiteId,
      switchWorkspaceContext,
      entitlements,
      subscriptionStatus,
      isReadOnlyBillingLock,
      canManageBilling,
      workspaceCatalogs,
      kpiSnapshot,
      isLoadingAuth,
      isRevalidating,
      lastSyncedAt,
      revalidateWorkspace,
      featureFlags,
      etlProfiles,
      themeMode,
      brandPreset,
      brandColor,
      setThemeMode,
      toggleThemeMode,
      setBrandPreset,
      setBrandColor,
      isEntitledModule,
      isModuleEnabled,
      isSubFeatureEnabled,
      canAccessSite,
      canAccessModule,
      getEtlProfilesForModule,
      executeEtlProfileById,
      refreshSsoToken
    }),
    [
      repositories,
      session,
      jwtClaims,
      planeScope,
      activePlaneView,
      activeSiteId,
      switchWorkspaceContext,
      entitlements,
      subscriptionStatus,
      isReadOnlyBillingLock,
      canManageBilling,
      workspaceCatalogs,
      kpiSnapshot,
      isLoadingAuth,
      isRevalidating,
      lastSyncedAt,
      revalidateWorkspace,
      featureFlags,
      etlProfiles,
      themeMode,
      brandPreset,
      brandColor,
      toggleThemeMode,
      isEntitledModule,
      isModuleEnabled,
      isSubFeatureEnabled,
      canAccessSite,
      canAccessModule,
      getEtlProfilesForModule,
      executeEtlProfileById,
      refreshSsoToken
    ]
  );

  return (
    <EnterpriseContext.Provider value={value}>
      <Toaster position="bottom-right" richColors closeButton expand />
      {children}
    </EnterpriseContext.Provider>
  );
};

export function useEnterpriseContext(): EnterpriseContextValue {
  const ctx = useContext(EnterpriseContext);
  if (!ctx) {
    throw new Error('useEnterpriseContext debe usarse dentro de <EnterpriseRootProvider />');
  }
  return ctx;
}

/**
 * Guard de Ruta Protegida (Plano + Entitlement Contractual + Feature Flag Tenant + RBAC + Site)
 */
export const ProtectedModuleRoute: React.FC<{
  moduleId: ModuleId;
  planeScope?: PlaneScope;
  requiredSiteId?: string;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}> = ({ moduleId, planeScope = 'TENANT', requiredSiteId, fallback = null, children }) => {
  const { canAccessModule, canAccessSite, isLoadingAuth } = useEnterpriseContext();
  if (isLoadingAuth) return null;
  if (!canAccessModule(moduleId, planeScope)) return <>{fallback}</>;
  if (requiredSiteId && !canAccessSite(requiredSiteId)) return <>{fallback}</>;
  return <>{children}</>;
};
