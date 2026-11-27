/**
 * Política compartida de errores y reintentos seguros para adaptadores de transporte.
 * Garantiza que nunca se ofrezca un reintento automático sobre mutaciones no idempotentes
 * y evita unhandled promise rejections en callbacks de toast.
 */

const READ_ONLY_OPERATION_PREFIXES = /^(get|list|fetch|query|read|load|search|preview|discover)/i;

export function isSafeToRetryOperation(operation: string): boolean {
  return READ_ONLY_OPERATION_PREFIXES.test(String(operation || '').trim());
}

export interface ToastNotifier {
  error: (
    title: string,
    options?: {
      description?: string;
      action?: { label: string; onClick: () => void };
    }
  ) => void;
}

export function notifyAdapterFailure(params: {
  notifier: ToastNotifier;
  title: string;
  description: string;
  operation: string;
  onRetry?: () => Promise<unknown>;
}): void {
  const canRetry = Boolean(params.onRetry && isSafeToRetryOperation(params.operation));
  params.notifier.error(params.title, {
    description: params.description,
    ...(canRetry && params.onRetry
      ? {
          action: {
            label: 'Reintentar',
            onClick: () => {
              void params.onRetry!().catch(() => {
                // Error ya notificado por el interceptor del reintento; evita unhandled rejection.
              });
            },
          },
        }
      : {}),
  });
}
