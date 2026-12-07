import React, { useMemo, useState } from 'react';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import { EsdAssetIcon } from '../../../shared/ui/EsdAssetIcon';
import {
  filterVerificationFeed,
  type KioskFailureAlertItem,
  type KioskFeedFilter,
  type KioskVerificationFeedItem,
} from '../kioskFeedHelpers';

export interface KioskLiveFeedPanelsProps {
  recentVerifications: readonly KioskVerificationFeedItem[];
  failureAlerts: readonly KioskFailureAlertItem[];
  onVerifyAsset: (assetId: string, quickMode?: boolean) => void;
  onCloseAction?: (ticketId: string) => void;
  onViewAllActions?: () => void;
}

const FEED_FILTER_OPTIONS: ReadonlyArray<{ id: KioskFeedFilter; label: string }> = [
  { id: 'ALL', label: 'Todas' },
  { id: 'CUMPLE', label: 'Cumple' },
  { id: 'FALLA', label: 'Falla' },
];

export const KioskLiveFeedPanels: React.FC<KioskLiveFeedPanelsProps> = ({
  recentVerifications,
  failureAlerts,
  onVerifyAsset,
  onCloseAction,
  onViewAllActions,
}) => {
  const [feedFilter, setFeedFilter] = useState<KioskFeedFilter>('ALL');

  const visibleFeed = useMemo(
    () => filterVerificationFeed(recentVerifications, feedFilter),
    [recentVerifications, feedFilter]
  );

  const hasAlerts = failureAlerts.length > 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
      {/* Panel Izquierdo: Últimas 10 Verificaciones (Feed Dinámico con Scrollbar Interno) */}
      <Card className="p-4 border-l-4 border-l-[#0F4C81] bg-gradient-to-r from-sky-50/50 via-white to-white flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="inline-flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#0078D4] shrink-0" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F4C81]">
              Últimas 10 Verificaciones ({visibleFeed.length})
            </h3>
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
            {FEED_FILTER_OPTIONS.map((opt) => {
              const active = feedFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFeedFilter(opt.id)}
                  className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                    active
                      ? 'bg-[#0F4C81] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="max-h-[250px] overflow-y-auto pr-1 space-y-2 flex-1">
          {visibleFeed.length === 0 ? (
            <div className="h-full min-h-[120px] flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center text-xs text-slate-500">
              {recentVerifications.length === 0
                ? 'Aún no hay verificaciones registradas en esta planta.'
                : 'No hay verificaciones que coincidan con el filtro seleccionado.'}
            </div>
          ) : (
            visibleFeed.map((item) => {
              const isPass = item.result === 'CUMPLE';
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 flex items-center justify-between gap-3 hover:border-sky-300 transition"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200/80 text-[#0F4C81] flex items-center justify-center shrink-0 mt-0.5">
                      <EsdAssetIcon
                        tipoActivo={item.tipoActivo}
                        descripcion={item.stationName}
                        size={16}
                      />
                    </span>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-extrabold text-[#0F4C81]">
                          {item.assetId}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isPass
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-rose-50 border-rose-200 text-rose-800'
                          }`}
                        >
                          {item.resultLabel}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-slate-700">
                          {item.reading}
                        </span>
                      </div>

                      <div className="text-xs font-semibold text-slate-900 leading-snug">
                        {item.stationName}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="font-mono font-semibold text-slate-600">
                          {item.exactTimeLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-700 font-medium">
                          {item.inspectorBadge}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onVerifyAsset(item.assetId, false)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-[11px] font-bold cursor-pointer shrink-0 transition"
                  >
                    Verificar
                  </button>
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* Panel Derecho: Alertas de Fallas y Cierres Pendientes (Simétrico max-h-[250px]) */}
      <Card
        className={`p-4 border-l-4 flex flex-col gap-3 ${
          hasAlerts
            ? 'border-l-rose-500 bg-gradient-to-r from-rose-50/55 via-white to-white'
            : 'border-l-emerald-500 bg-gradient-to-r from-emerald-50/50 via-white to-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="inline-flex items-center gap-2 min-w-0">
            <BrandIcon
              name={hasAlerts ? 'alert' : 'checkCircle'}
              size={14}
              className={hasAlerts ? 'text-rose-600 shrink-0' : 'text-emerald-600 shrink-0'}
            />
            <h3
              className={`text-xs font-extrabold uppercase tracking-wider ${
                hasAlerts ? 'text-rose-800' : 'text-emerald-800'
              }`}
            >
              Alertas de Fallas y Cierres Pendientes ({failureAlerts.length})
            </h3>
          </div>

          {onViewAllActions && hasAlerts && (
            <button
              type="button"
              onClick={onViewAllActions}
              className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer shrink-0"
            >
              Ver todas →
            </button>
          )}
        </div>

        <div className="max-h-[250px] overflow-y-auto pr-1 space-y-2 flex-1">
          {!hasAlerts ? (
            <div className="h-full min-h-[120px] flex items-center justify-center rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 px-4 py-6 text-center text-xs font-semibold text-emerald-800">
              Sin fallas activas ni acciones correctivas pendientes de cierre en piso.
            </div>
          ) : (
            failureAlerts.map((al) => (
              <div
                key={al.key}
                className="rounded-xl border border-rose-200/80 bg-white px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-extrabold text-rose-700">
                      {al.ticketId || al.assetId}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                      {al.badge}
                    </span>
                    <span className="text-xs font-bold text-slate-900">
                      {al.stationName}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed break-words">
                    <span className="font-semibold text-slate-700">{al.area}</span>
                    {' · '}
                    {al.readingOrNote}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => onVerifyAsset(al.assetId, true)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer transition"
                  >
                    Verificar
                  </button>
                  {al.ticketId && onCloseAction && (
                    <button
                      type="button"
                      onClick={() => onCloseAction(al.ticketId!)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer transition"
                    >
                      Cerrar Acción
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};
