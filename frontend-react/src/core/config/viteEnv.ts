/**
 * ============================================================================
 * ⚙️ TYPED VITE ENVIRONMENT ACCESSOR (Single Source of Truth)
 * ============================================================================
 * Elimina los casts repetidos `(import.meta as any).env` en adaptadores y
 * servicios de seguridad, funcionando de forma segura en Vite, SSR y Node.
 */

export interface EnterpriseViteEnv {
  VITE_API_PROVIDER?: 'AWS_POSTGRES_REST';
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
  const viteVal = env?.[key];
  if (typeof viteVal === 'string' && viteVal.trim().length > 0) {
    return viteVal;
  }
  const nodeEnv = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env;
  const nodeVal = nodeEnv?.[key];
  return typeof nodeVal === 'string' && nodeVal.trim().length > 0 ? nodeVal : fallback;
}

export function resolveVaultUrl(rawUrl?: string | null): string {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('/v1/vault/')) {
    const origin = getViteEnv('VITE_AWS_API_BASE_URL', 'http://localhost:4000')
      .replace(/\/+$/, '')
      .replace(/\/v1$/i, '');
    return `${origin}${rawUrl}`;
  }
  return rawUrl;
}
