/**
 * ============================================================================
 * PUERTO DE TRANSPORTE AGNÓSTICO (API-First Contract, Zero `any`)
 * ============================================================================
 * Ningún componente visual o servicio de dominio conoce si el transporte
 * subyacente es Google Apps Script (Beta) o REST/GraphQL (Cloud Enterprise).
 */
export interface TransportOptions {
  silent?: boolean;
}

export interface ITransportClient {
  invoke<TResponse = unknown>(
    operation: string,
    args?: readonly unknown[],
    options?: TransportOptions
  ): Promise<TResponse>;
}
