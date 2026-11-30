import { toast } from 'sonner';
import { ITransportAdapter } from '../contracts/IRepositories';
import { IdentityBrokerService } from '../security/IdentityBrokerService';
import { CorporateUserSession } from '../types/domain';
import { getViteEnv } from '../config/viteEnv';
import { notifyAdapterFailure } from './adapterPolicy';

declare global {
  interface Window {
    google?: {
      script?: {
        run?: {
          withSuccessHandler: (cb: (res: unknown) => void) => {
            withFailureHandler: (errCb: (err: unknown) => void) => Record<string, (...args: readonly unknown[]) => void>;
          };
        };
      };
    };
  }
}

interface GasEnvelopeLike {
  success?: boolean;
  error?: string;
  jwt_token?: string;
  userSession?: CorporateUserSession;
}

function asEnvelope(res: unknown): GasEnvelopeLike | null {
  return typeof res === 'object' && res !== null ? (res as GasEnvelopeLike) : null;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * ============================================================================
 * 🔌 ADAPTADOR PROVISIONAL: GOOGLE APPS SCRIPT BRIDGE (GasBridgeAdapter)
 * ============================================================================
 * Conecta el Frontend React a Google Apps Script de dos maneras transparentes:
 *  A) En contenedor iframe de Apps Script: invoca `window.google.script.run`.
 *  B) En desarrollo local o hosting externo (Vite / CloudFront): invoca el
 *     endpoint `doPost(e)` JSON-RPC pasando el JWT Corporativo firmado.
 */
export class GasBridgeAdapter implements ITransportAdapter {
  public readonly providerName = 'GAS_BRIDGE' as const;
  private readonly gasWebAppUrl: string;
  private readonly identityBroker: IdentityBrokerService;

  constructor(identityBroker: IdentityBrokerService) {
    this.identityBroker = identityBroker;
    this.gasWebAppUrl = getViteEnv('VITE_GAS_WEBAPP_URL', '');
  }

  public async invoke<T = unknown>(
    operation: string,
    args: readonly unknown[] = [],
    options: { silent?: boolean; skipInterceptor?: boolean } = {}
  ): Promise<T> {
    try {
      let response: unknown;

      // Modo A: Contenedor Nativo Google Apps Script (HtmlService)
      if (typeof window !== 'undefined' && window.google?.script?.run) {
        response = await new Promise<unknown>((resolve, reject) => {
          window.google!.script!.run!
            .withSuccessHandler(resolve)
            .withFailureHandler(reject)
            [operation](...args);
        });
      } else {
        // Modo B: Puente HTTPS JSON-RPC hacia `doPost(e)` en 1_Config.js
        if (!this.gasWebAppUrl) {
          throw new Error(
            'VITE_GAS_WEBAPP_URL no está configurada para ejecutar fuera del contenedor Apps Script.'
          );
        }
        const httpRes = await fetch(this.gasWebAppUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            operation,
            arguments: args,
            jwtToken: this.identityBroker.getAccessToken()
          })
        });
        if (!httpRes.ok) {
          throw new Error(`Error HTTP ${httpRes.status} en puente Google Apps Script`);
        }
        response = await httpRes.json();
      }

      const envelope = asEnvelope(response);

      // Hidratación automática del JWT Corporativo si la respuesta incluye sesión
      if (envelope?.jwt_token) {
        this.identityBroker.hydrateFromSession(envelope as unknown as CorporateUserSession);
      } else if (envelope?.userSession?.jwt_token) {
        this.identityBroker.hydrateFromSession(envelope.userSession);
      }

      // Interceptor Global de Errores de Negocio
      if (!options.silent && !options.skipInterceptor && envelope && envelope.success === false) {
        notifyAdapterFailure({
          notifier: toast,
          title: `Error en operación (${operation})`,
          description: envelope.error || 'El servidor rechazó la operación.',
          operation,
          onRetry: () => this.invoke(operation, args, options),
        });
      }

      return response as T;
    } catch (error: unknown) {
      if (!options.silent && !options.skipInterceptor) {
        notifyAdapterFailure({
          notifier: toast,
          title: 'Fallo de sincronización con Google Apps Script',
          description: getErrorMessage(error, `No fue posible ejecutar ${operation}`),
          operation,
          onRetry: () => this.invoke(operation, args, options),
        });
      }
      throw error;
    }
  }
}
