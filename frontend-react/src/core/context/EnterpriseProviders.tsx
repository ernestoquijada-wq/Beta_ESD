import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { createEnterpriseRepositoryContainer } from '../adapters/RepositoryContainer';
import {
  setActiveReportTemplateConfig,
  type ReportTemplateConfig,
} from '../../shared/utils/multiFormatReportExporter';
import { IEnterpriseRepositories } from '../contracts/IRepositories';
import {
  BrandingThemeConfig,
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

import {
  buildWorkspaceSwrKey,
  extractBrandingUpdates,
  indexEtlProfilesByModule,
  isModuleEntitled,
  isModuleFeatureEnabled,
  isSubFeatureFlagEnabled,
  readCachedWorkspacePayload,
  resolveSubscriptionGovernance,
  writeCachedWorkspacePayload,
  type WorkspaceThemeMode
} from './workspaceContextHelpers';

export type ThemeMode = WorkspaceThemeMode;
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
  brandingTheme: BrandingThemeConfig | null;
  featureFlags: TenantFeatureFlagsConfig | null;
  applyFeatureFlags: (nextFlags: TenantFeatureFlagsConfig) => void;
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

/**
 * ============================================================================
 * 🛡️ GLOBAL PROVIDERS: REPOSITORY + SSO AUTH + FEATURE FLAGS + THEME ENGINE
 * ============================================================================
 */
export const EnterpriseRootProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [{ repositories, identityBroker }] = useState(() => createEnterpriseRepositoryContainer());
  const bootstrapSeqRef = useRef(0);
  const hasHydratedSessionRef = useRef(false);
  const [session, setSession] = useState<CorporateUserSession | null>(null);
  const [jwtClaims, setJwtClaims] = useState<CorporateJwtClaims | null>(identityBroker.getClaims());
  const [entitlements, setEntitlements] = useState<TenantEntitlements | null>(null);
  const [workspaceCatalogs, setWorkspaceCatalogs] = useState<WorkspaceCatalogs>(EMPTY_CATALOGS);
  const [kpiSnapshot, setKpiSnapshot] = useState<DashboardKpiSnapshot | null>(null);
  const [brandingTheme, setBrandingTheme] = useState<BrandingThemeConfig | null>(null);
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
        hasHydratedSessionRef.current = true;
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

      if (payload.brandingTheme) {
        setBrandingTheme(payload.brandingTheme);
        const tplCfg = (payload.brandingTheme.ui as Record<string, unknown> | undefined)?.report_template_config as
          | Partial<ReportTemplateConfig>
          | undefined;
        if (tplCfg) setActiveReportTemplateConfig(tplCfg);
      }
      const brandingUpdates = extractBrandingUpdates(payload.brandingTheme);
      if (brandingUpdates.featureFlags) setFeatureFlags(brandingUpdates.featureFlags);
      if (brandingUpdates.etlProfiles) setEtlProfiles(brandingUpdates.etlProfiles);
      if (brandingUpdates.brandColor) setBrandColor(brandingUpdates.brandColor);
      if (brandingUpdates.themeMode) setThemeMode(brandingUpdates.themeMode);

      setLastSyncedAt(payload.cachedAt || new Date().toISOString());
    },
    [identityBroker]
  );

  const bootstrapEnterpriseContext = useCallback(
    async (options?: { forceRefresh?: boolean; id_planta?: string; skipLocalCache?: boolean; isAuthRetry?: boolean }) => {
      const reqSeq = ++bootstrapSeqRef.current;
      const cached = !options?.skipLocalCache
        ? readCachedWorkspacePayload(identityBroker.getClaims())
        : null;

      if (cached) {
        // Stale-While-Revalidate: pinta de inmediato solo tras validar coincidencia de tenant/usuario
        applyWorkspacePayload(cached, { skipExpiredJwt: true });
        setIsLoadingAuth(false);
        setIsRevalidating(true);
      } else if (!hasHydratedSessionRef.current) {
        setIsLoadingAuth(true);
      } else {
        setIsRevalidating(true);
      }

      const purgeStaleLocalStorageCaches = () => {
        try {
          for (let i = window.localStorage.length - 1; i >= 0; i--) {
            const k = window.localStorage.key(i);
            if (k && k.startsWith('ESD_INIT_PAYLOAD_')) {
              window.localStorage.removeItem(k);
            }
          }
        } catch {}
      };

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
          const errText = String(freshPayload?.error || '');
          const isStaleSession =
            !options?.isAuthRetry &&
            Boolean(identityBroker.getAccessToken()) &&
            /(AUTH_|401|403|TENANT_NOT_FOUND|Identidad JWT|inexistente|expirado|rechazada)/i.test(errText);
          if (isStaleSession) {
            identityBroker.clearSession();
            setJwtClaims(null);
            purgeStaleLocalStorageCaches();
            await bootstrapEnterpriseContext({
              forceRefresh: true,
              id_planta: options?.id_planta,
              skipLocalCache: true,
              isAuthRetry: true,
            });
            return;
          }
          toast.error('Error al inicializar contexto corporativo', {
            description: freshPayload?.error
          });
        }
      } catch (err: unknown) {
        if (reqSeq !== bootstrapSeqRef.current) return;
        const errMsg = err instanceof Error ? err.message : String(err);
        const isStaleSession =
          !options?.isAuthRetry &&
          Boolean(identityBroker.getAccessToken()) &&
          /(AUTH_|401|403|TENANT_NOT_FOUND|Identidad JWT|inexistente|expirado|rechazada)/i.test(errMsg);
        if (isStaleSession) {
          identityBroker.clearSession();
          setJwtClaims(null);
          purgeStaleLocalStorageCaches();
          await bootstrapEnterpriseContext({
            forceRefresh: true,
            id_planta: options?.id_planta,
            skipLocalCache: true,
            isAuthRetry: true,
          });
          return;
        }
        toast.error('Error al inicializar contexto corporativo', {
          description: errMsg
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
        skipLocalCache: Boolean(options?.forceRefresh)
      });
    },
    [bootstrapEnterpriseContext]
  );

  const applyFeatureFlags = useCallback((nextFlags: TenantFeatureFlagsConfig) => {
    setFeatureFlags(nextFlags);
    setBrandingTheme((prev) =>
      prev
        ? {
            ...prev,
            ui: {
              ...(prev.ui || {}),
              feature_flags: nextFlags,
            },
          }
        : prev
    );
  }, []);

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
        toast.warning('Acceso exclusivo Centro Corporativo', {
          description: 'Solo el equipo interno autorizado puede acceder a la vista Corporativa.'
        });
        return;
      }
      const roleUpper = String(session?.rol || '').toUpperCase();
      if (nextPlane === 'TENANT' && planeScope === 'CONTROL' && roleUpper !== 'SAAS_OWNER') {
        toast.warning('Acceso restringido por seguridad', {
          description: 'Solo Dirección General puede cambiar libremente a la operación de planta. El equipo de soporte debe operar con un pase de acceso temporal (24 h).'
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
    [planeScope, session?.rol]
  );

  const { subscriptionStatus, isReadOnlyBillingLock, canManageBilling } = useMemo(
    () => resolveSubscriptionGovernance(entitlements, session?.rol),
    [entitlements, session?.rol]
  );

  const isEntitledModule = useCallback(
    (moduleId: ModuleId): boolean =>
      isModuleEntitled(moduleId, planeScope, canManageBilling, entitlements),
    [entitlements, planeScope, canManageBilling]
  );

  const isModuleEnabled = useCallback(
    (moduleId: ModuleId): boolean =>
      isModuleFeatureEnabled(moduleId, isEntitledModule(moduleId), featureFlags),
    [featureFlags, isEntitledModule]
  );

  const isSubFeatureEnabled = useCallback(
    (moduleId: ModuleId, subKey: string): boolean =>
      isSubFeatureFlagEnabled(moduleId, subKey, isModuleEnabled(moduleId), featureFlags),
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

  const etlProfilesByModule = useMemo(
    () => indexEtlProfilesByModule(etlProfiles),
    [etlProfiles]
  );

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
      brandingTheme,
      featureFlags,
      applyFeatureFlags,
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
      brandingTheme,
      featureFlags,
      applyFeatureFlags,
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
