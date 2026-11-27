/**
 * ============================================================================
 * PUERTO DE TRANSPORTE AGNÓSTICO (API-First Contract)
 * ============================================================================
 * Ningún componente visual o servicio de dominio conoce si el transporte
 * subyacente es Google Apps Script (Beta) o REST/GraphQL (Cloud Enterprise).
 */
export interface TransportOptions {
  silent?: boolean;
}

export interface ITransportClient {
  invoke<TResponse = any>(operation: string, args?: any[], options?: TransportOptions): Promise<TResponse>;
}
