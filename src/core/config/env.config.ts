/**
 * ============================================================================
 * ENTERPRISE CONFIG: Selector de Proveedor de Infraestructura e Identidad
 * ============================================================================
 */
export type BackendProviderType = 'GAS_BETA' | 'CLOUD_REST';
export type SsoIdentityProvider = 'GOOGLE_WORKSPACE_GAS' | 'MICROSOFT_ENTRA_OIDC' | 'GOOGLE_CLOUD_IDENTITY';

export interface EnterpriseEnvironmentConfig {
  provider: BackendProviderType;
  ssoProvider: SsoIdentityProvider;
  apiBaseUrl: string;
  cacheTtlMs: number;
  deltaPollingIntervalMs: number;
}

export const ENV_CONFIG: EnterpriseEnvironmentConfig = {
  provider: 'GAS_BETA', // Cambiar a 'CLOUD_REST' al migrar a AWS / Azure / GCP
  ssoProvider: 'GOOGLE_WORKSPACE_GAS',
  apiBaseUrl: 'https://api.esd-control.enterprise.internal/v1',
  cacheTtlMs: 20000,
  deltaPollingIntervalMs: 30000
};
