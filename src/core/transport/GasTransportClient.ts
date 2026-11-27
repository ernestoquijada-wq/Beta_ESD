import { ITransportClient, TransportOptions } from './ITransportClient';

/**
 * ============================================================================
 * ADAPTADOR BETA: GOOGLE APPS SCRIPT (Único archivo que toca google.script.run)
 * ============================================================================
 */
export class GasTransportClient implements ITransportClient {
  constructor(private readonly onPendingChange?: (delta: number) => void) {}

  async invoke<TResponse = any>(
    operation: string,
    args: any[] = [],
    options: TransportOptions = {}
  ): Promise<TResponse> {
    if (!options.silent && this.onPendingChange) {
      this.onPendingChange(1);
    }

    try {
      return await new Promise<TResponse>((resolve, reject) => {
        const gasRunner = (window as any)?.google?.script?.run;
        if (!gasRunner) {
          return reject(new Error('El contenedor Google Apps Script no está activo en este entorno.'));
        }

        gasRunner
          .withSuccessHandler((res: any) => {
            if (res && res.success === false) {
              reject(new Error(res.error || `Error en operación [${operation}]`));
            } else {
              resolve(res as TResponse);
            }
          })
          .withFailureHandler((err: Error) => reject(err))
          [operation](...args);
      });
    } finally {
      if (!options.silent && this.onPendingChange) {
        this.onPendingChange(-1);
      }
    }
  }
}
