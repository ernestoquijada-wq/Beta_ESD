import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AiFinOpsOverviewResponse,
  AiFinOpsTenantRowDto,
  AiQuotaActivationOrderDto,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { openRevisionLedgerDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';

export interface AiFinOpsQuotaMonitorPanelProps {
  mode?: 'executive' | 'master';
}

export const AiFinOpsQuotaMonitorPanel: React.FC<AiFinOpsQuotaMonitorPanelProps> = ({
  mode = 'master',
}) => {
  const { repositories } = useEnterpriseContext();
  const [data, setData] = useState<AiFinOpsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingDefaults, setSavingDefaults] = useState(false);

  // Formulario de cuotas estándar globales por plan (ADMIN_MAESTRA / SAAS_OWNER)
  const [starterQuota, setStarterQuota] = useState('300');
  const [proQuota, setProQuota] = useState('1500');
  const [enterpriseQuota, setEnterpriseQuota] = useState('6000');
  const [defaultsReason, setDefaultsReason] = useState('');

  // Editor de cuota personalizada por empresa individual
  const [editingTenant, setEditingTenant] = useState<AiFinOpsTenantRowDto | null>(null);
  const [customQuotaInput, setCustomQuotaInput] = useState('');
  const [topupDeltaInput, setTopupDeltaInput] = useState('0');
  const [customReason, setCustomReason] = useState('');
  const [savingTenantQuota, setSavingTenantQuota] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (!repositories.executive.getAiFinOpsMonitorWorkspace) return;
    setLoading(true);
    try {
      const res = await repositories.executive.getAiFinOpsMonitorWorkspace();
      if (res?.success) {
        setData(res);
        setStarterQuota(String(res.plan_defaults.STARTER_EPA));
        setProQuota(String(res.plan_defaults.PRO_MULTI_SITE));
        setEnterpriseQuota(String(res.plan_defaults.ENTERPRISE_AI));
      } else {
        toast.error(res?.error || 'No se pudo cargar el Monitor FinOps IA.');
      }
    } finally {
      setLoading(false);
    }
  }, [repositories]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleSavePlanDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repositories.executive.saveAiPlanQuotaDefaults) return;
    setSavingDefaults(true);
    try {
      const res = await repositories.executive.saveAiPlanQuotaDefaults({
        STARTER_EPA: Number(starterQuota),
        PRO_MULTI_SITE: Number(proQuota),
        ENTERPRISE_AI: Number(enterpriseQuota),
        reason: defaultsReason.trim(),
      });
      if (res?.success) {
        toast.success('Cuotas estándar globales de Consultas Inteligentes actualizadas');
        setDefaultsReason('');
        await loadWorkspace();
      } else {
        toast.error(res?.error || 'No se pudieron guardar las cuotas globales.');
      }
    } finally {
      setSavingDefaults(false);
    }
  };

  const openTenantQuotaEditor = (row: AiFinOpsTenantRowDto) => {
    setEditingTenant(row);
    setCustomQuotaInput(row.custom_quota !== null ? String(row.custom_quota) : String(row.base_quota));
    setTopupDeltaInput('0');
    setCustomReason(row.custom_quota_reason || '');
  };

  const handleSaveTenantCustomQuota = async (e: React.FormEvent, clearOverride = false) => {
    e.preventDefault();
    if (!editingTenant || !repositories.executive.setTenantCustomAiQuota) return;
    setSavingTenantQuota(true);
    try {
      const res = await repositories.executive.setTenantCustomAiQuota({
        tenant_id: editingTenant.tenant_id,
        custom_quota: clearOverride ? null : Number(customQuotaInput),
        topup_delta: Number(topupDeltaInput || 0),
        reason: customReason.trim() || (clearOverride ? 'Restablecimiento a cuota estándar de plan' : ''),
      });
      if (res?.success) {
        toast.success(
          clearOverride
            ? `Cuota de ${editingTenant.tenant_name} restablecida al plan estándar`
            : `Cuota personalizada aplicada a ${editingTenant.tenant_name} (${res.quota_snapshot?.max_queries?.toLocaleString('es-MX')} consultas/mes)`
        );
        setEditingTenant(null);
        await loadWorkspace();
      } else {
        toast.error(res?.error || 'No se pudo actualizar la cuota de la empresa.');
      }
    } finally {
      setSavingTenantQuota(false);
    }
  };

  const handleResolveEscalation = async (
    order: AiQuotaActivationOrderDto,
    decision: 'APPROVE_APPLY' | 'REJECT'
  ) => {
    if (!repositories.executive.resolveAiQuotaActivationOrder) return;
    setBusyOrderId(order.order_id);
    try {
      const res = await repositories.executive.resolveAiQuotaActivationOrder({
        order_id: order.order_id,
        decision,
        resolution_notes:
          decision === 'APPROVE_APPLY'
            ? 'Excepción de cuota autorizada por Administrador Maestro en Monitor FinOps.'
            : 'Excepción rechazada por Administrador Maestro.',
      });
      if (res?.success) {
        toast.success(
          decision === 'APPROVE_APPLY'
            ? `Excepción ${order.order_id} autorizada y activada para ${order.tenant_name}`
            : `Excepción ${order.order_id} rechazada`
        );
        await loadWorkspace();
      } else {
        toast.error(res?.error || 'Error resolviendo escalamiento.');
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  if (loading && !data) {
    return (
      <Card className="p-6 text-xs text-slate-500">
        Cargando Monitor FinOps y Cuotas Inteligentes IA...
      </Card>
    );
  }

  if (!data) return null;

  const canManage = data.can_manage_quotas && mode === 'master';
  const showManageControls = data.can_manage_quotas;
  const s = data.summary;

  return (
    <div className="space-y-4">
      {/* Encabezado + KPIs FinOps */}
      <Card className="p-4 border-t-[3px] border-t-indigo-700 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              ⚡ Monitor FinOps de IA y Cuotas de Consultas Inteligentes ({data.month_key})
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Control ejecutivo de consumo mensual de AgenteESD, ahorro real por caché semántico, cuentas BYOM a costo $0 y gobierno de cuotas globales y personalizadas por empresa.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              openRevisionLedgerDrawer({
                entityType: 'DOMAIN_AREA_CONFIG',
                entityId: 'AI_PLAN_QUOTA_DEFAULTS',
                entityLabel: 'Cuotas Estándar IA (AgenteESD ⚡)',
              })
            }
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Historial de Cambios
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] font-semibold text-slate-500">Consultas Mes</div>
            <div className="text-xl font-extrabold text-slate-900">
              {s.total_queries_month.toLocaleString('es-MX')}
            </div>
            {data.can_view_cost_margins && (
              <div className="text-[10px] text-slate-500 mt-0.5">
                Costo est.: ${s.estimated_ai_cost_usd.toFixed(2)} USD
              </div>
            )}
          </div>
          <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
            <div className="text-[11px] font-semibold text-emerald-700">Ahorro Caché Semántico</div>
            <div className="text-xl font-extrabold text-emerald-800">{s.cache_savings_pct}%</div>
            <div className="text-[10px] text-emerald-700 mt-0.5">
              {s.total_cache_hits_month} hits · ${s.estimated_cache_savings_usd.toFixed(2)} USD ahorrados
            </div>
          </div>
          <div className="p-3 rounded-xl border border-sky-200 bg-sky-50/50">
            <div className="text-[11px] font-semibold text-sky-800">Cuentas BYOM ($0 Costo)</div>
            <div className="text-xl font-extrabold text-sky-900">{s.byom_tenants_count}</div>
            <div className="text-[10px] text-sky-700 mt-0.5">Llave propia ilimitada</div>
          </div>
          <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/50">
            <div className="text-[11px] font-semibold text-amber-800">Alertas 80% / 100%</div>
            <div className="text-xl font-extrabold text-amber-900">
              {s.alert_80_count} / {s.limit_100_count}
            </div>
            <div className="text-[10px] text-amber-800 mt-0.5">Oportunidades de recarga</div>
          </div>
          <div className="p-3 rounded-xl border border-purple-200 bg-purple-50/50">
            <div className="text-[11px] font-semibold text-purple-800">Escaladas a Maestro</div>
            <div className="text-xl font-extrabold text-purple-900">{s.pending_master_escalations}</div>
            <div className="text-[10px] text-purple-700 mt-0.5">Excepciones pendientes</div>
          </div>
        </div>
      </Card>

      {/* Bandeja de Excepciones Escaladas desde Mesa de Soporte */}
      {data.pending_escalations.length > 0 && showManageControls && (
        <Card className="p-4 border-purple-200 bg-purple-50/40 space-y-2.5">
          <h4 className="text-xs font-extrabold uppercase tracking-wide text-purple-900">
            Autorización Exclusiva Admin Maestro — Órdenes Escaladas desde Soporte ({data.pending_escalations.length})
          </h4>
          {data.pending_escalations.map((ord) => (
            <div
              key={ord.order_id}
              className="p-3 rounded-xl border border-purple-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="space-y-0.5 text-xs">
                <div className="font-extrabold text-slate-900">
                  {ord.order_id} · {ord.tenant_name} — {ord.action_label}
                </div>
                <div className="text-slate-600">
                  Solicitado por {ord.requested_by_name}: {ord.commercial_notes}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyOrderId === ord.order_id}
                  onClick={() => handleResolveEscalation(ord, 'APPROVE_APPLY')}
                  className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  ✓ Autorizar y Activar
                </button>
                <button
                  type="button"
                  disabled={busyOrderId === ord.order_id}
                  onClick={() => handleResolveEscalation(ord, 'REJECT')}
                  className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Rechazar
                </button>
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* Configurador Global de Cuotas Base por Plan (ADMIN_MAESTRA / SAAS_OWNER) */}
      {showManageControls && (
        <Card className="p-4 space-y-3">
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
              Cuotas Estándar Globales por Plan ({canManage ? 'Administrador Maestro' : 'Edición Maestro Habilitada'})
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Define la capacidad mensual base incluida en cada plan comercial. Las empresas con cuota personalizada mantienen su ajuste independiente.
            </p>
          </div>
          <form onSubmit={handleSavePlanDefaults} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end text-xs">
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Plan Starter (consultas/mes)</span>
              <input
                type="number"
                min={50}
                value={starterQuota}
                onChange={(e) => setStarterQuota(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                required
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Plan Pro (consultas/mes)</span>
              <input
                type="number"
                min={50}
                value={proQuota}
                onChange={(e) => setProQuota(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                required
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Plan Enterprise (consultas/mes)</span>
              <input
                type="number"
                min={50}
                value={enterpriseQuota}
                onChange={(e) => setEnterpriseQuota(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                required
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Motivo Auditable</span>
              <input
                type="text"
                value={defaultsReason}
                onChange={(e) => setDefaultsReason(e.target.value)}
                placeholder="Ej. Ajuste trimestral de capacidad"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
                required
              />
            </label>
            <button
              type="submit"
              disabled={savingDefaults}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {savingDefaults ? 'Guardando...' : 'Guardar Estándares'}
            </button>
          </form>
        </Card>
      )}

      {/* Tabla de Consumo y Cuotas Personalizadas por Empresa Cliente */}
      <Card className="p-4 overflow-x-auto space-y-3">
        <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
          Consumo, Margen y Cuotas Personalizadas por Empresa Cliente ({data.tenants.length})
        </h4>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] text-slate-500">
              <th className="py-2 pr-3 font-bold">Empresa Cliente</th>
              <th className="py-2 pr-3 font-bold">Plan / Modo</th>
              <th className="py-2 pr-3 font-bold">Consumo Mensual</th>
              <th className="py-2 pr-3 font-bold text-right">Caché Hits</th>
              {data.can_view_cost_margins && (
                <th className="py-2 pr-3 font-bold text-right">Margen IA Est.</th>
              )}
              <th className="py-2 font-bold text-right">Gobierno Cuota</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.tenants.map((row) => (
              <tr key={row.tenant_id} className="hover:bg-slate-50/70">
                <td className="py-2.5 pr-3">
                  <div className="font-bold text-slate-900">{row.tenant_name}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {row.tenant_id} · {row.pod_code}
                    {row.custom_quota !== null && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-sans font-bold">
                        Cuota a la medida ({row.custom_quota.toLocaleString('es-MX')})
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 pr-3">
                  <div className="font-semibold text-slate-800">{row.plan_codigo}</div>
                  <div className="text-[10px] text-slate-500">
                    {row.byom_enabled
                      ? 'BYOM ($0 costo plataforma)'
                      : row.topup_balance > 0
                        ? `Incluye +${row.topup_balance.toLocaleString('es-MX')} Top-Up`
                        : row.billing_mode}
                  </div>
                </td>
                <td className="py-2.5 pr-3 min-w-[180px]">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span>
                      {row.used_queries.toLocaleString('es-MX')} / {row.total_quota.toLocaleString('es-MX')}
                    </span>
                    <span
                      className={
                        row.alert_level === 'LIMIT_100'
                          ? 'text-rose-700 font-extrabold'
                          : row.alert_level === 'WARNING_80'
                            ? 'text-amber-700 font-extrabold'
                            : 'text-emerald-700'
                      }
                    >
                      {row.byom_enabled ? '∞ BYOM' : `${row.pct}%`}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1">
                    <div
                      className={`h-full rounded-full ${
                        row.byom_enabled
                          ? 'bg-sky-500'
                          : row.alert_level === 'LIMIT_100'
                            ? 'bg-rose-600'
                            : row.alert_level === 'WARNING_80'
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                      }`}
                      style={{ width: `${row.byom_enabled ? 100 : Math.min(100, row.pct)}%` }}
                    />
                  </div>
                </td>
                <td className="py-2.5 pr-3 text-right font-mono font-semibold text-emerald-700">
                  {row.cache_hits_month}
                </td>
                {data.can_view_cost_margins && (
                  <td className="py-2.5 pr-3 text-right">
                    <div className="font-extrabold text-indigo-700">{row.ai_margin_pct}%</div>
                    <div className="text-[10px] text-slate-500">${row.estimated_cost_usd.toFixed(2)} USD</div>
                  </td>
                )}
                <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() =>
                      openRevisionLedgerDrawer({
                        entityType: 'TENANT_ACCOUNT',
                        entityId: row.tenant_id,
                        entityLabel: `${row.tenant_name} · Cuota IA`,
                      })
                    }
                    className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-600 cursor-pointer"
                  >
                    Bitácora
                  </button>
                  {showManageControls && (
                    <button
                      type="button"
                      onClick={() => openTenantQuotaEditor(row)}
                      className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Ajustar Cuota
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Modal de Cuota Personalizada por Empresa */}
      {editingTenant && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-5 space-y-4 bg-white shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Cuota Personalizada — {editingTenant.tenant_name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Plan actual: {editingTenant.plan_codigo} · Top-Up actual: +{editingTenant.topup_balance}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={(e) => handleSaveTenantCustomQuota(e, false)} className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Cuota Mensual Personalizada (consultas/mes)</span>
                <input
                  type="number"
                  min={50}
                  max={500000}
                  value={customQuotaInput}
                  onChange={(e) => setCustomQuotaInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Bonificación Top-Up Adicional (opcional)</span>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  value={topupDeltaInput}
                  onChange={(e) => setTopupDeltaInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Motivo Auditable (Obligatorio)</span>
                <textarea
                  rows={2}
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder="Ej. Contrato anual con volumen ampliado o bonificación de auditoría ISO..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {editingTenant.custom_quota !== null ? (
                  <button
                    type="button"
                    disabled={savingTenantQuota}
                    onClick={(e) => handleSaveTenantCustomQuota(e, true)}
                    className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 font-bold cursor-pointer"
                  >
                    Volver a Estándar
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTenant(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingTenantQuota}
                    className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingTenantQuota ? 'Guardando...' : 'Aplicar Ajuste'}
                  </button>
                </div>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};
