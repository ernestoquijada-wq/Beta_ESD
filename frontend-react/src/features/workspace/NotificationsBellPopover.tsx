import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type { EsdNotificationDto } from '../../core/types/domain';

export interface NotificationsBellPopoverProps {
  onOpenAssetInKiosk?: (assetId: string) => void;
}

export const NotificationsBellPopover: React.FC<NotificationsBellPopoverProps> = ({
  onOpenAssetInKiosk,
}) => {
  const { repositories } = useEnterpriseContext();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<EsdNotificationDto[]>([]);
  const [unread, setUnread] = useState(0);
  const [busy, setBusy] = useState(false);

  const loadNotifications = async () => {
    try {
      const res = await repositories.admin.getNotifications?.();
      if (res?.success) {
        setItems(res.notificaciones || []);
        setUnread(res.unreadCount ?? (res.notificaciones || []).filter((n) => n.estado !== 'LEIDA').length);
      }
    } catch {
      // Silencioso en modo lectura inicial
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleEvaluateNow = async () => {
    setBusy(true);
    try {
      const res = await repositories.admin.evaluateScheduledNotifications?.();
      if (res?.success) {
        await loadNotifications();
        toast.info(
          res.generadas > 0
            ? `Se generaron ${res.generadas} notificación(es) de vencimiento`
            : 'Calendario al día: sin nuevas alertas duplicadas'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    await repositories.admin.markNotificationRead?.(id);
    await loadNotifications();
  };

  const badgeTone = (tipo: EsdNotificationDto['tipo_alerta']) => {
    if (tipo === 'VENCIDO' || tipo === 'TURNO_PENDIENTE') {
      return 'bg-rose-50 text-rose-700 border-rose-200';
    }
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) loadNotifications();
        }}
        title="Notificaciones recurrentes y vencimientos ESD"
        className="relative px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        <span className="hidden md:inline">Alertas</span>
        {unread > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white font-mono text-[10px] font-extrabold leading-tight">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[360px] max-w-[92vw] rounded-xl border border-slate-200 bg-white shadow-2xl z-50 overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-extrabold text-slate-900 block">
                Notificaciones Programadas ESD
              </span>
              <span className="text-[10px] text-slate-500">
                Vencimientos por turno, horario fijo y recurrencia S20.20
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={handleEvaluateNow}
                className="px-2 py-1 rounded bg-slate-900 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? '...' : '↻ Evaluar'}
              </button>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={() => handleMarkRead('ALL')}
                  className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 text-[10px] font-bold cursor-pointer"
                >
                  Leer todas
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Sin notificaciones pendientes. Todas las auditorías están en vigencia.
              </div>
            ) : (
              items.map((ntf) => (
                <div
                  key={ntf.id_notificacion}
                  className={`p-3 space-y-1.5 text-xs ${ntf.estado === 'LEIDA' ? 'opacity-65 bg-slate-50/50' : 'bg-white'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={`px-1.5 py-0.5 rounded border text-[9px] font-extrabold uppercase ${badgeTone(ntf.tipo_alerta)}`}>
                      {ntf.tipo_alerta.replace('_', ' ')}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {ntf.fecha_programada.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900 leading-snug">{ntf.titulo}</p>
                  <p className="text-[11px] text-slate-600 leading-snug">{ntf.mensaje}</p>
                  <div className="flex items-center justify-between pt-1">
                    {onOpenAssetInKiosk && ntf.id_activo ? (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenAssetInKiosk(ntf.id_activo);
                          handleMarkRead(ntf.id_notificacion);
                          setOpen(false);
                        }}
                        className="text-[11px] font-extrabold text-[var(--token-brand-primary)] hover:underline cursor-pointer"
                      >
                        Auditar {ntf.id_activo} en Kiosco →
                      </button>
                    ) : (
                      <span />
                    )}
                    {ntf.estado !== 'LEIDA' && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(ntf.id_notificacion)}
                        className="text-[10px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        Marcar leída
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
