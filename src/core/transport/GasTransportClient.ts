import { ITransportClient, TransportOptions } from './ITransportClient';

interface GasScriptRunner {
  withSuccessHandler: (cb: (res: unknown) => void) => {
    withFailureHandler: (errCb: (err: Error) => void) => Record<string, (...args: readonly unknown[]) => void>;
  };
}

interface WindowWithGas {
  google?: {
    script?: {
      run?: GasScriptRunner;
    };
  };
}

function isFailedEnvelope(res: unknown): res is { success: false; error?: string } {
  return typeof res === 'object' && res !== null && (res as { success?: unknown }).success === false;
}

/**
 * ============================================================================
 * ADAPTADOR BETA: GOOGLE APPS SCRIPT (Único archivo que toca google.script.run)
 * ============================================================================
 */
export class GasTransportClient implements ITransportClient {
  constructor(private readonly onPendingChange?: (delta: number) => void) {}

  async invoke<TResponse = unknown>(
    operation: string,
    args: readonly unknown[] = [],
    options: TransportOptions = {}
  ): Promise<TResponse> {
    if (!options.silent && this.onPendingChange) {
      this.onPendingChange(1);
    }

    try {
      return await new Promise<TResponse>((resolve, reject) => {
        const gasRunner = (window as unknown as WindowWithGas)?.google?.script?.run;
        if (!gasRunner) {
          return reject(new Error('El contenedor Google Apps Script no está activo en este entorno.'));
        }

        gasRunner
          .withSuccessHandler((res: unknown) => {
            if (isFailedEnvelope(res)) {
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
