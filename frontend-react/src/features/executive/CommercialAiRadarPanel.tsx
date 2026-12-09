import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AiQuotaOrderActionType,
  CommercialAiRadarWorkspaceResponse,
  CommercialAiSignalCategory,
  CommercialAiSignalDto,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from '../../shared/ui/EnterpriseSelect';

const QUOTA_ACTION_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'TOPUP_500', label: 'Paquete Estándar +500 Consultas Inteligentes (1 clic Soporte)' },
  { value: 'TOPUP_2500', label: 'Paquete Estándar +2,500 Consultas Inteligentes (1 clic Soporte)' },
  { value: 'UPGRADE_PLAN', label: 'Upgrade de Plan Estándar (1 clic Soporte)' },
  { value: 'CUSTOM_QUOTA_OVERRIDE', label: 'Cuota Personalizada a la Medida (Escala a Admin Maestro)' },
];

const UPGRADE_PLAN_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'PRO_MULTI_SITE', label: 'Pro Multi-Site (1,500 consultas/mes)' },
  { value: 'ENTERPRISE_AI', label: 'Enterprise AI (6,000 consultas/mes + BYOM)' },
];

const CATEGORY_FILTERS: ReadonlyArray<{
  key: 'ALL' | CommercialAiSignalCategory;
  label: string;
}> = [
  { key: 'ALL', label: 'Todas las señales' },
  { key: 'CALIBRATION_NEED', label: 'Calibración Externa' },
  { key: 'CONSUMABLE_SPIKE', label: 'Suministros ESD' },
  { key: 'QUOTA_EXPANSION', label: 'Ampliación de Cuota IA' },
  { key: 'MODULE_UPSELL', label: 'Upgrade de Módulo' },
  { key: 'CONSULTING_AUDIT_GAP', label: 'Consultoría / Auditoría' },
];

const URGENCY_BADGE: Record<string, string> = {
  ALTA: 'bg-rose-50 text-rose-700 border-rose-200',
  MEDIA: 'bg-amber-50 text-amber-800 border-amber-200',
  BAJA: 'bg-slate-100 text-slate-700 border-slate-200',
};

const SIGNAL_STATUS_META: Record<string, { label: string; cls: string }> = {
  NEW: { label: 'Nueva señal', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  QUOTED: { label: 'Cotización creada', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  SENT_TO_SUPPORT: { label: 'Enviada a Soporte', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  ACTIVATED: { label: 'Activada', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  DISMISSED: { label: 'Descartada', cls: 'bg-slate-100 text-slate-500 border-slate-200' },
};

const ORDER_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING_SUPPORT: { label: 'Pendiente Soporte (1 clic)', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  ESCALATED_MASTER: { label: 'Escalada a Admin Maestro', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
  APPLIED: { label: 'Activada en Producción', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'Rechazada', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export interface CommercialAiRadarPanelProps {
  onNavigateOrders?: () => void;
}

export const CommercialAiRadarPanel: React.FC<CommercialAiRadarPanelProps> = ({
  onNavigateOrders,
}) => {
  const { repositories } = useEnterpriseContext();
  const [workspace, setWorkspace] = useState<CommercialAiRadarWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | CommercialAiSignalCategory>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [busySignalId, setBusySignalId] = useState<string | null>(null);

  // Modal / formulario de Orden de Activación a Mesa de Soporte
  const [activationTarget, setActivationTarget] = useState<{
    tenant_id: string;
    tenant_name: string;
    source_signal_id?: string | null;
    source_quote_order_id?: string | null;
  } | null>(null);
  const [requestedAction, setRequestedAction] = useState<AiQuotaOrderActionType>('TOPUP_2500');
  const [targetPlan, setTargetPlan] = useState<string>('ENTERPRISE_AI');
  const [customQuotaVal, setCustomQuotaVal] = useState<string>('3000');
  const [commercialNotes, setCommercialNotes] = useState<string>('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!repositories.executive.getCommercialAiRadarWorkspace) return;
    setLoading(true);
    try {
      const res = await repositories.executive.getCommercialAiRadarWorkspace();
      if (res?.success) {
        setWorkspace(res);
      } else {
        toast.error(res?.error || 'No se pudo cargar el Radar de Oportunidades IA.');
      }
    } finally {
      setLoading(false);
    }
  }, [repositories]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const filteredSignals = useMemo(() => {
    const list = workspace?.signals || [];
    const q = searchTerm.trim().toLowerCase();
    return list.filter((sig) => {
      if (categoryFilter !== 'ALL' && sig.category !== categoryFilter) return false;
      if (!q) return true;
      return `${sig.tenant_name} ${sig.category_label} ${sig.recommended_sku} ${sig.structured_summary}`
        .toLowerCase()
        .includes(q);
    });
  }, [workspace?.signals, categoryFilter, searchTerm]);

  const handleCreateQuote = async (signal: CommercialAiSignalDto) => {
    if (!repositories.executive.createQuoteFromAiSignal) return;
    setBusySignalId(signal.signal_id);
    try {
      const res = await repositories.executive.createQuoteFromAiSignal({
        signal_id: signal.signal_id,
        cantidad: 1,
        moneda: 'USD',
      });
      if (res?.success && res.order) {
        toast.success(`Cotización ${res.order.order_id} creada para ${signal.tenant_name}`, {
          description: 'Vinculada en Pedidos y Cotizaciones. Cuando el cliente apruebe, envía la Orden de Activación a Soporte.',
        });
        await loadWorkspace();
      } else {
        toast.error(res?.error || 'No se pudo crear la cotización.');
      }
    } finally {
      setBusySignalId(null);
    }
  };

  const openActivationModalForSignal = (signal: CommercialAiSignalDto) => {
    setActivationTarget({
      tenant_id: signal.tenant_id,
      tenant_name: signal.tenant_name,
      source_signal_id: signal.signal_id,
      source_quote_order_id: signal.linked_quote_order_id || null,
    });
    setRequestedAction(signal.category === 'MODULE_UPSELL' ? 'UPGRADE_PLAN' : 'TOPUP_2500');
    setCommercialNotes(`Cierre comercial derivado de señal ${signal.signal_id} (${signal.category_label}).`);
  };

  const openManualActivationModal = () => {
    const firstTenant = workspace?.tenants_catalog?.[0];
    if (!firstTenant) return;
    setActivationTarget({
      tenant_id: firstTenant.tenant_id,
      tenant_name: firstTenant.tenant_name,
      source_signal_id: null,
      source_quote_order_id: null,
    });
    setRequestedAction('TOPUP_500');
    setCommercialNotes('Ampliación comercial directa acordada con el cliente.');
  };

  const handleSubmitActivationOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activationTarget || !repositories.executive.createAiQuotaActivationOrder) return;
    setSubmittingOrder(true);
    try {
      const res = await repositories.executive.createAiQuotaActivationOrder({
        tenant_id: activationTarget.tenant_id,
        source_signal_id: activationTarget.source_signal_id,
        source_quote_order_id: activationTarget.source_quote_order_id,
        requested_action: requestedAction,
        target_plan_codigo: requestedAction === 'UPGRADE_PLAN' ? targetPlan : null,
        custom_quota_value: requestedAction === 'CUSTOM_QUOTA_OVERRIDE' ? Number(customQuotaVal || 0) : null,
        commercial_notes: commercialNotes.trim() || 'Orden comercial cerrada.',
      });
      if (res?.success && res.order) {
        const escalated = res.order.status === 'ESCALATED_MASTER';
        toast.success(
          escalated
            ? `Orden ${res.order.order_id} escalada automáticamente a Administrador Maestro`
            : `Orden ${res.order.order_id} enviada a Mesa de Soporte Operativo`,
          {
            description: escalated
              ? 'Al ser cuota personalizada fuera de catálogo, quedó en cola de autorización de Admin Maestro.'
              : 'El agente de soporte podrá aplicarla en 1 clic y recibirás confirmación automática.',
          }
        );
        setActivationTarget(null);
        await loadWorkspace();
      } else {
        toast.error(res?.error || 'No se pudo enviar la orden de activación.');
      }
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (loading && !workspace) {
    return (
      <Card className="p-6 text-xs text-slate-500">
        Cargando Radar de Oportunidades IA (AgenteESD ⚡)...
      </Card>
    );
  }

  const summary = workspace?.summary;
  const activationOrders = workspace?.activation_orders || [];
  const notifications = workspace?.sales_notifications || [];

  return (
    <div className="space-y-4">
      <Card className="p-4 border-t-[3px] border-t-[#0F4C81] space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-extrabold text-slate-900">
                ⚡ Radar de Oportunidades IA (Señales Estructuradas de AgenteESD)
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Privacidad Zero-PII verificada · Sin texto de chat
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Detecta necesidades reales de calibración, suministros, cuotas IA o módulos por empresa cliente, cotiza al instante y envía la Orden de Activación a Mesa de Soporte.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onNavigateOrders && (
              <button
                type="button"
                onClick={onNavigateOrders}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Ver Pedidos y Cotizaciones →
              </button>
            )}
            <button
              type="button"
              onClick={openManualActivationModal}
              className="px-3 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3A63] text-white text-xs font-bold cursor-pointer"
            >
              + Nueva Orden de Activación IA
            </button>
          </div>
        </div>

        {/* KPIs Resumen */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] font-semibold text-slate-500">Señales Activas</div>
            <div className="text-xl font-extrabold text-slate-900 mt-0.5">{summary?.total_signals ?? 0}</div>
          </div>
          <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/50">
            <div className="text-[11px] font-semibold text-rose-700">Prioridad Alta</div>
            <div className="text-xl font-extrabold text-rose-800 mt-0.5">{summary?.high_urgency ?? 0}</div>
          </div>
          <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/50">
            <div className="text-[11px] font-semibold text-amber-800">Órdenes en Soporte / Maestro</div>
            <div className="text-xl font-extrabold text-amber-900 mt-0.5">{summary?.orders_pending ?? 0}</div>
          </div>
          <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
            <div className="text-[11px] font-semibold text-emerald-700">Activaciones Completadas</div>
            <div className="text-xl font-extrabold text-emerald-800 mt-0.5">{summary?.orders_applied ?? 0}</div>
          </div>
        </div>

        {/* Filtros por categoría + buscador */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setCategoryFilter(cat.key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition ${
                  categoryFilter === cat.key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar empresa, SKU o necesidad..."
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs w-full sm:w-64"
          />
        </div>
      </Card>

      {/* Avisos de Activación Completada para Ventas */}
      {notifications.length > 0 && (
        <Card className="p-3.5 border-emerald-200 bg-emerald-50/40 space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-800">
            Confirmaciones Recientes de Mesa de Soporte / Admin Maestro ({notifications.length})
          </div>
          <div className="space-y-1.5">
            {notifications.slice(0, 3).map((ntf) => (
              <div
                key={ntf.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950 bg-white/80 border border-emerald-100 rounded-lg px-3 py-2"
              >
                <span>{ntf.message}</span>
                <span className="text-[10px] font-mono text-emerald-700 shrink-0">
                  {new Date(ntf.created_at).toLocaleString('es-MX')}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Listado de Señales Comerciales */}
      <div className="space-y-2.5">
        {filteredSignals.length === 0 ? (
          <Card className="p-6 text-center text-xs text-slate-500">
            No hay señales estructuradas que coincidan con el filtro seleccionado.
          </Card>
        ) : (
          filteredSignals.map((sig) => {
            const st = SIGNAL_STATUS_META[sig.status] || SIGNAL_STATUS_META.NEW;
            return (
              <Card key={sig.signal_id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-900">{sig.tenant_name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {sig.plan_codigo} · {sig.pod_code || 'MX-BAJIO'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${URGENCY_BADGE[sig.urgency] || URGENCY_BADGE.MEDIA}`}>
                      Urgencia {sig.urgency}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.cls}`}>
                      {st.label}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {sig.occurrences} ocurrencia(s)
                    </span>
                  </div>
                  <div className="text-xs font-bold text-[#0F4C81]">
                    {sig.category_label} — Oferta sugerida: {sig.recommended_sku}
                  </div>
                  <p className="text-xs text-slate-600">{sig.structured_summary}</p>
                  {(sig.linked_quote_order_id || sig.linked_activation_order_id) && (
                    <div className="flex flex-wrap gap-2 text-[10px] font-mono text-slate-500 pt-0.5">
                      {sig.linked_quote_order_id && <span>Cotización: {sig.linked_quote_order_id}</span>}
                      {sig.linked_activation_order_id && <span>Orden Soporte: {sig.linked_activation_order_id}</span>}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busySignalId === sig.signal_id}
                    onClick={() => handleCreateQuote(sig)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    {busySignalId === sig.signal_id ? 'Creando...' : '+ Crear Cotización'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openActivationModalForSignal(sig)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Enviar Orden de Activación a Soporte →
                  </button>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Historial de Órdenes Enviadas a Soporte */}
      {activationOrders.length > 0 && (
        <Card className="p-4 space-y-2.5">
          <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
            Órdenes de Activación Enviadas a Mesa de Soporte ({activationOrders.length})
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 pr-3 font-bold">Folio</th>
                  <th className="py-2 pr-3 font-bold">Empresa Cliente</th>
                  <th className="py-2 pr-3 font-bold">Activación Solicitada</th>
                  <th className="py-2 pr-3 font-bold">Estado</th>
                  <th className="py-2 font-bold">Notas / Resolución</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activationOrders.map((ord) => {
                  const badge = ORDER_STATUS_BADGE[ord.status] || ORDER_STATUS_BADGE.PENDING_SUPPORT;
                  return (
                    <tr key={ord.order_id}>
                      <td className="py-2 pr-3 font-mono font-bold text-slate-800">{ord.order_id}</td>
                      <td className="py-2 pr-3 font-semibold text-slate-900">{ord.tenant_name}</td>
                      <td className="py-2 pr-3 text-slate-700">{ord.action_label}</td>
                      <td className="py-2 pr-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-2 text-slate-600">
                        {ord.resolution_notes || ord.commercial_notes}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modal de Orden de Activación a Mesa de Soporte */}
      {activationTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg p-5 space-y-4 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Enviar Orden de Activación a Mesa de Soporte
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Empresa: <strong>{activationTarget.tenant_name}</strong>
                  {activationTarget.source_signal_id ? ` · Señal ${activationTarget.source_signal_id}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivationTarget(null)}
                className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitActivationOrder} className="space-y-3 text-xs">
              {!activationTarget.source_signal_id && (workspace?.tenants_catalog?.length || 0) > 1 && (
                <div className="space-y-1">
                  <span className="font-bold text-slate-700 block">Empresa Cliente</span>
                  <EnterpriseSelect
                    value={activationTarget.tenant_id}
                    onChange={(val) => {
                      const picked = workspace?.tenants_catalog.find((t) => t.tenant_id === val);
                      if (picked) {
                        setActivationTarget({
                          ...activationTarget,
                          tenant_id: picked.tenant_id,
                          tenant_name: picked.tenant_name,
                        });
                      }
                    }}
                    options={(workspace?.tenants_catalog || []).map((t) => ({
                      value: t.tenant_id,
                      label: `${t.tenant_name} (${t.plan_codigo})`,
                    }))}
                  />
                </div>
              )}

              <div className="space-y-1">
                <span className="font-bold text-slate-700 block">Tipo de Paquete / Activación</span>
                <EnterpriseSelect
                  value={requestedAction}
                  onChange={(val) => setRequestedAction(val as AiQuotaOrderActionType)}
                  options={QUOTA_ACTION_OPTIONS}
                />
              </div>

              {requestedAction === 'UPGRADE_PLAN' && (
                <div className="space-y-1">
                  <span className="font-bold text-slate-700 block">Plan Destino</span>
                  <EnterpriseSelect
                    value={targetPlan}
                    onChange={(val) => setTargetPlan(val)}
                    options={UPGRADE_PLAN_OPTIONS}
                  />
                </div>
              )}

              {requestedAction === 'CUSTOM_QUOTA_OVERRIDE' && (
                <div className="space-y-1.5 p-3 rounded-lg border border-purple-200 bg-purple-50/50">
                  <label className="block space-y-1">
                    <span className="font-bold text-purple-900">Nueva Cuota Mensual Personalizada (consultas/mes)</span>
                    <input
                      type="number"
                      min={50}
                      max={500000}
                      value={customQuotaVal}
                      onChange={(e) => setCustomQuotaVal(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-purple-300 bg-white"
                      required
                    />
                  </label>
                  <p className="text-[11px] text-purple-800">
                    Por gobierno FinOps, esta excepción fuera de catálogo se escalará automáticamente al <strong>Administrador Maestro (SAAS_OWNER)</strong> para autorización.
                  </p>
                </div>
              )}

              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Notas Comerciales / Referencia de Cierre</span>
                <textarea
                  rows={3}
                  value={commercialNotes}
                  onChange={(e) => setCommercialNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  placeholder="Ej. Cliente aprobó cotización ORD-2026-105 para paquete adicional..."
                  required
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActivationTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingOrder}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {submittingOrder ? 'Enviando...' : 'Confirmar y Enviar Orden'}
                </button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};
