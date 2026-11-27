import { ITransportClient, TransportOptions } from './ITransportClient';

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

  async invoke<TResponse = any>(
    operation: string,
    args: any[] = [],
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

      const data = await response.json();
      if (data && data.success === false) {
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
