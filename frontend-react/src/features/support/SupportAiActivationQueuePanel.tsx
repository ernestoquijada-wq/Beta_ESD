import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AiQuotaActivationOrderDto,
  SupportActivationQueueResponse,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { canRoleResolveActivationOrder } from '../../../../src/domain/services/SaasOrchestrationService';

const STATUS_PILLS: Record<string, { label: string; cls: string }> = {
  PENDING_SUPPORT: { label: 'Lista para Soporte (1 clic)', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  ESCALATED_MASTER: { label: 'Escalada a Admin Maestro', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
  APPLIED: { label: 'Aplicada y Sincronizada', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'Rechazada', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export interface SupportAiActivationQueuePanelProps {
  onPendingCountChange?: (pendingCount: number) => void;
}

export const SupportAiActivationQueuePanel: React.FC<SupportAiActivationQueuePanelProps> = ({
  onPendingCountChange,
}) => {
  const { repositories, session } = useEnterpriseContext();
  const [queue, setQueue] = useState<SupportActivationQueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const loadQueue = useCallback(async () => {
    if (!repositories.executive.getSupportAiActivationQueue) return;
    setLoading(true);
    try {
      const res = await repositories.executive.getSupportAiActivationQueue();
      if (res?.success) {
        setQueue(res);
        onPendingCountChange?.(
          (res.summary?.pending_support || 0) + (res.summary?.escalated_master || 0)
        );
      } else {
        toast.error(res?.error || 'No se pudo cargar la bandeja de activaciones IA.');
      }
    } finally {
      setLoading(false);
    }
  }, [repositories, onPendingCountChange]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleResolve = async (
    order: AiQuotaActivationOrderDto,
    decision: 'APPROVE_APPLY' | 'ESCALATE_TO_MASTER' | 'REJECT'
  ) => {
    if (!repositories.executive.resolveAiQuotaActivationOrder) return;
    setBusyOrderId(order.order_id);
    try {
      const res = await repositories.executive.resolveAiQuotaActivationOrder({
        order_id: order.order_id,
        decision,
        resolution_notes:
          decision === 'APPROVE_APPLY'
            ? `Activación aplicada desde Mesa de Soporte por ${session?.email || 'agente'}.`
            : decision === 'ESCALATE_TO_MASTER'
              ? 'Escalada desde Mesa de Soporte por validación de excepción comercial.'
              : 'Rechazada en verificación operativa.',
      });
      if (res?.success) {
        if (decision === 'APPROVE_APPLY') {
          toast.success(`Orden ${order.order_id} activada en 1 clic`, {
            description: `Medidor de ${order.tenant_name} actualizado (${res.quota_snapshot?.max_queries?.toLocaleString('es-MX') || ''} consultas/mes) y aviso enviado a Ventas y cliente.`,
          });
        } else if (decision === 'ESCALATE_TO_MASTER') {
          toast.info(`Orden ${order.order_id} escalada al Administrador Maestro`);
        } else {
          toast.warning(`Orden ${order.order_id} marcada como rechazada`);
        }
        await loadQueue();
      } else {
        toast.error(res?.error || 'No se pudo procesar la orden.');
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  if (loading && !queue) {
    return (
      <Card className="p-6 text-xs text-slate-500">
        Cargando Órdenes de Activación de Cuotas IA...
      </Card>
    );
  }

  const orders = (queue?.orders || []).filter((o) =>
    statusFilter === 'ALL' ? true : o.status === statusFilter
  );
  const summary = queue?.summary;

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              ⚡ Órdenes de Activación de Cuotas IA (Recibidas desde Comercial y Ventas)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Aplica en 1 clic paquetes estándar (+500 / +2,500 Consultas o Upgrade de Plan). Las excepciones de cuota personalizada escalan automáticamente al Administrador Maestro.
            </p>
          </div>
          <button
            type="button"
            onClick={loadQueue}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            ↻ Actualizar Bandeja
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'PENDING_SUPPORT' ? 'ALL' : 'PENDING_SUPPORT')}
            className={`p-3 rounded-xl border text-left cursor-pointer ${
              statusFilter === 'PENDING_SUPPORT' ? 'border-amber-500 bg-amber-50' : 'border-amber-200 bg-amber-50/40'
            }`}
          >
            <div className="text-[11px] font-semibold text-amber-800">Pendientes Soporte</div>
            <div className="text-xl font-extrabold text-amber-900">{summary?.pending_support ?? 0}</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'ESCALATED_MASTER' ? 'ALL' : 'ESCALATED_MASTER')}
            className={`p-3 rounded-xl border text-left cursor-pointer ${
              statusFilter === 'ESCALATED_MASTER' ? 'border-purple-500 bg-purple-50' : 'border-purple-200 bg-purple-50/40'
            }`}
          >
            <div className="text-[11px] font-semibold text-purple-800">Escaladas Admin Maestro</div>
            <div className="text-xl font-extrabold text-purple-900">{summary?.escalated_master ?? 0}</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'APPLIED' ? 'ALL' : 'APPLIED')}
            className={`p-3 rounded-xl border text-left cursor-pointer ${
              statusFilter === 'APPLIED' ? 'border-emerald-500 bg-emerald-50' : 'border-emerald-200 bg-emerald-50/40'
            }`}
          >
            <div className="text-[11px] font-semibold text-emerald-700">Aplicadas</div>
            <div className="text-xl font-extrabold text-emerald-800">{summary?.applied ?? 0}</div>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`p-3 rounded-xl border text-left cursor-pointer ${
              statusFilter === 'ALL' ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="text-[11px] font-semibold text-slate-600">Total Órdenes</div>
            <div className="text-xl font-extrabold text-slate-900">{queue?.orders?.length ?? 0}</div>
          </button>
        </div>
      </Card>

      {orders.length === 0 ? (
        <Card className="p-6 text-center text-xs text-slate-500">
          No hay órdenes de activación IA en esta vista. Cuando Comercial y Ventas cierre un paquete, aparecerá aquí al instante.
        </Card>
      ) : (
        <div className="space-y-2.5">
          {orders.map((ord) => {
            const pill = STATUS_PILLS[ord.status] || STATUS_PILLS.PENDING_SUPPORT;
            const isOpen = ord.status === 'PENDING_SUPPORT' || ord.status === 'ESCALATED_MASTER';
            const canApplyDirectly = canRoleResolveActivationOrder(
              session?.rol,
              ord.is_catalog_exception || ord.status === 'ESCALATED_MASTER'
            );

            return (
              <Card key={ord.order_id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-slate-900">{ord.order_id}</span>
                    <span className="text-xs font-bold text-[#0F4C81]">{ord.tenant_name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      Región {ord.pod_code}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${pill.cls}`}>
                      {pill.label}
                    </span>
                    {ord.is_catalog_exception && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-900">
                        Excepción fuera de catálogo
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-extrabold text-slate-900">{ord.action_label}</div>
                  <p className="text-xs text-slate-600">
                    Solicitado por <strong>{ord.requested_by_name}</strong> ({ord.requested_by_email}) — {ord.commercial_notes}
                  </p>
                  {ord.resolution_notes && (
                    <p className="text-[11px] text-slate-500">
                      Resolución ({ord.resolved_by_email || 'Control Plane'}): {ord.resolution_notes}
                    </p>
                  )}
                </div>

                {isOpen && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canApplyDirectly ? (
                      <button
                        type="button"
                        disabled={busyOrderId === ord.order_id}
                        onClick={() => handleResolve(ord, 'APPROVE_APPLY')}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {busyOrderId === ord.order_id
                          ? 'Aplicando...'
                          : ord.is_catalog_exception
                            ? 'Autorizar y Aplicar (Admin Maestro)'
                            : '✓ Aplicar Activación (1 clic)'}
                      </button>
                    ) : (
                      <span className="px-2.5 py-1.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-900 text-[11px] font-bold">
                        En espera de autorización Admin Maestro
                      </span>
                    )}

                    {ord.status === 'PENDING_SUPPORT' && (
                      <button
                        type="button"
                        disabled={busyOrderId === ord.order_id}
                        onClick={() => handleResolve(ord, 'ESCALATE_TO_MASTER')}
                        className="px-3 py-1.5 rounded-lg border border-purple-300 bg-white hover:bg-purple-50 text-purple-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Escalar a Maestro
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyOrderId === ord.order_id}
                      onClick={() => handleResolve(ord, 'REJECT')}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Rechazar
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
