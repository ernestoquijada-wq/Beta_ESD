/**
 * ============================================================================
 * ⚙️ TYPED VITE ENVIRONMENT ACCESSOR (Single Source of Truth)
 * ============================================================================
 * Elimina los casts repetidos `(import.meta as any).env` en adaptadores y
 * servicios de seguridad, funcionando de forma segura en Vite, SSR y Node.
 */

export interface EnterpriseViteEnv {
  VITE_API_PROVIDER?: 'GAS_BRIDGE' | 'AWS_POSTGRES_REST';
  VITE_GAS_WEBAPP_URL?: string;
  VITE_AWS_API_BASE_URL?: string;
  VITE_IDENTITY_BROKER_ISSUER?: string;
  VITE_OIDC_CLIENT_ID?: string;
  VITE_OIDC_REDIRECT_URI?: string;
  VITE_DEFAULT_TENANT_ID?: string;
}

type ImportMetaWithEnv = ImportMeta & { env?: EnterpriseViteEnv };

export function getViteEnv<K extends keyof EnterpriseViteEnv>(
  key: K,
  fallback = ''
): string {
  const env = (import.meta as ImportMetaWithEnv).env;
  const val = env?.[key];
  return typeof val === 'string' && val.trim().length > 0 ? val : fallback;
}
