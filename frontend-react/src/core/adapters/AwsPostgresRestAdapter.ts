import { toast } from 'sonner';
import { ITransportAdapter } from '../contracts/IRepositories';
import { IdentityBrokerService } from '../security/IdentityBrokerService';
import { getViteEnv } from '../config/viteEnv';
import { notifyAdapterFailure } from './adapterPolicy';

function isFailedEnvelope(data: unknown): data is { success: false; error?: string } {
  return typeof data === 'object' && data !== null && (data as { success?: unknown }).success === false;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

const BOOTSTRAP_OR_PUBLIC_OPS = new Set([
  'getInitialWorkspacePayload',
  'getUserSession',
  'refreshCorporateSsoToken',
  'getCommercialPlansCatalog',
  'provisionCommercialTrialSignup',
]);

/**
 * ============================================================================
 * ☁️ ADAPTADOR CLOUD PRODUCTIVO: AWS API GATEWAY + AURORA POSTGRESQL (RLS)
 * ============================================================================
 * Inyecta automáticamente en cada petición:
 *  - Authorization: Bearer <JWT emitido por AWS Cognito / Entra ID>
 *  - X-Tenant-ID: <custom:tenant_id para Row-Level Security en PostgreSQL>
 */
export class AwsPostgresRestAdapter implements ITransportAdapter {
  public readonly providerName = 'AWS_POSTGRES_REST' as const;
  private readonly apiBaseUrl: string;
  private readonly identityBroker: IdentityBrokerService;

  constructor(identityBroker: IdentityBrokerService) {
    this.identityBroker = identityBroker;
    this.apiBaseUrl = getViteEnv(
      'VITE_AWS_API_BASE_URL',
      'https://api.esd-control.enterprise.internal/v1'
    );
  }

  public async invoke<T = unknown>(
    operation: string,
    args: readonly unknown[] = [],
    options: { silent?: boolean; skipInterceptor?: boolean } = {}
  ): Promise<T> {
    try {
      const accessToken = this.identityBroker.getAccessToken();
      const claims = this.identityBroker.getClaims();
      const canUseDefaultBootstrapTenant = !claims && BOOTSTRAP_OR_PUBLIC_OPS.has(operation);
      const tenantId = canUseDefaultBootstrapTenant
        ? getViteEnv('VITE_DEFAULT_TENANT_ID', '')
        : this.identityBroker.getTenantId();

      const res = await fetch(`${this.apiBaseUrl}/rpc/${operation}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
        },
        body: JSON.stringify({
          operation,
          arguments: args,
          tenantId
        })
      });

      if (res.status === 401 || res.status === 403) {
        throw new Error('Sesión corporativa expirada o sin permisos RBAC suficientes.');
      }

      if (!res.ok) {
        throw new Error(`Error HTTP ${res.status} en AWS API Gateway`);
      }

      const data: unknown = await res.json();

      if (data && typeof data === 'object') {
        const envelope = data as { jwt_token?: string; userSession?: { jwt_token?: string } };
        if (envelope.jwt_token) {
          this.identityBroker.hydrateFromSession(envelope as never);
        } else if (envelope.userSession?.jwt_token) {
          this.identityBroker.hydrateFromSession(envelope.userSession as never);
        }
      }

      if (!options.silent && !options.skipInterceptor && isFailedEnvelope(data)) {
        notifyAdapterFailure({
          notifier: toast,
          title: `Error de API Cloud (${operation})`,
          description: data.error || 'Incidencia reportada por AWS Aurora PostgreSQL.',
          operation,
          onRetry: () => this.invoke(operation, args, options),
        });
      }

      return data as T;
    } catch (error: unknown) {
      if (!options.silent && !options.skipInterceptor) {
        notifyAdapterFailure({
          notifier: toast,
          title: 'Error de Red Cloud (AWS API Gateway)',
          description: getErrorMessage(error, `Fallo al invocar ${operation}`),
          operation,
          onRetry: () => this.invoke(operation, args, options),
        });
      }
      throw error;
    }
  }
}
