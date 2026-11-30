import { ITransportClient, TransportOptions } from './ITransportClient';

function isFailedEnvelope(data: unknown): data is { success: false; error?: string } {
  return typeof data === 'object' && data !== null && (data as { success?: unknown }).success === false;
}

/**
 * ============================================================================
 * ADAPTADOR CLOUD ENTERPRISE: CLIENTE HTTP REST / OIDC JWT (AWS / Azure / GCP)
 * ============================================================================
 */
export class HttpRestClient implements ITransportClient {
  constructor(
    private readonly baseUrl: string,
    private readonly getAccessToken: () => Promise<string | null>,
    private readonly onPendingChange?: (delta: number) => void
  ) {}

  async invoke<TResponse = unknown>(
    operation: string,
    args: readonly unknown[] = [],
    options: TransportOptions = {}
  ): Promise<TResponse> {
    if (!options.silent && this.onPendingChange) {
      this.onPendingChange(1);
    }

    try {
      const token = await this.getAccessToken();
      const response = await fetch(`${this.baseUrl}/${operation}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ arguments: args })
      });

      if (!response.ok) {
        throw new Error(`Error HTTP ${response.status} al invocar ${operation}`);
      }

      const data: unknown = await response.json();
      if (isFailedEnvelope(data)) {
        throw new Error(data.error || `Error de negocio en ${operation}`);
      }
      return data as TResponse;
    } finally {
      if (!options.silent && this.onPendingChange) {
        this.onPendingChange(-1);
      }
    }
  }
}
