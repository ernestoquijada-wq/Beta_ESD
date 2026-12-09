import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  SaasCommercialCatalogItemDto,
  SaasCustomerOrderDto,
  SaasOrderStatus,
  SaasTenantOnboardingAccountDto,
  SupportedCurrency,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from '../../shared/ui/EnterpriseSelect';
import {
  SmartFilterExportBar,
  buildDynamicFacetOptions,
} from '../../shared/ui/SmartFilterExportBar';
import { openRevisionLedgerDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';
import {
  exportTabularDatasetReport,
  type OperationalExportFormat,
} from '../../shared/utils/multiFormatReportExporter';

const FALLBACK_PLAN_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'STARTER_EPA', label: 'Starter EPA (USD 149/mes)' },
  { value: 'PRO_MULTI_SITE', label: 'Pro Multi-Site (USD 399/mes)' },
  { value: 'ENTERPRISE_AI', label: 'Enterprise AI (USD 899/mes)' },
];

const POD_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'MX-NORTE', label: 'MX-NORTE · Monterrey / Frontera' },
  { value: 'MX-BAJIO', label: 'MX-BAJIO · Querétaro / Guadalajara' },
  { value: 'LATAM', label: 'LATAM · Sudamérica y Caribe' },
  { value: 'NA-EU', label: 'NA-EU · Norteamérica y Europa' },
];

const CURRENCY_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'USD', label: 'USD (Dólares)' },
  { value: 'MXN', label: 'MXN (Pesos Mexicanos)' },
  { value: 'EUR', label: 'EUR (Euros)' },
];

const SUBSCRIPTION_STATUS_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'TRIAL', label: 'En Prueba (Trial)', badgeTone: 'blue' },
  { value: 'ACTIVO', label: 'Suscripción Activa', badgeTone: 'emerald' },
  { value: 'PAST_DUE', label: 'Pago Vencido', badgeTone: 'amber' },
  { value: 'SUSPENDIDO', label: 'Suspendida', badgeTone: 'rose' },
];

const ORDER_STATUS_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'COTIZACION', label: 'Cotización', badgeTone: 'slate' },
  { value: 'APROBADO_CLIENTE', label: 'Aprobado por Cliente', badgeTone: 'blue' },
  { value: 'ORDEN_PROVEEDOR', label: 'Orden a Proveedor', badgeTone: 'amber' },
  { value: 'EN_TRANSITO', label: 'En Tránsito', badgeTone: 'blue' },
  { value: 'ENTREGADO', label: 'Entregado', badgeTone: 'emerald' },
  { value: 'CERRADO_GANADO', label: 'Cerrado Ganado', badgeTone: 'emerald' },
  { value: 'CANCELADO', label: 'Cancelado', badgeTone: 'rose' },
];

const STATUS_BADGE_MAP: Record<string, string> = {
  ACTIVO: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  TRIAL: 'bg-sky-50 text-sky-700 border-sky-200',
  PAST_DUE: 'bg-amber-50 text-amber-800 border-amber-200',
  SUSPENDIDO: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELADO: 'bg-slate-100 text-slate-600 border-slate-200',
};

function formatUsd(val: number): string {
  return `$${Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/**
 * ============================================================================
 * 🏢 ESPACIO 1 · ALTAS Y ACCESOS (Onboarding, Pruebas, Planes y Checklist)
 * ============================================================================
 */
export const OnboardingAccountsView: React.FC = () => {
  const { repositories } = useEnterpriseContext();
  const [accounts, setAccounts] = useState<SaasTenantOnboardingAccountDto[]>([]);
  const [planOptions, setPlanOptions] = useState<EnterpriseSelectOption[]>(FALLBACK_PLAN_OPTIONS);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Formulario Alta de Empresa
  const [razonSocial, setRazonSocial] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminNombre, setAdminNombre] = useState('');
  const [planCodigo, setPlanCodigo] = useState('PRO_MULTI_SITE');
  const [podCode, setPodCode] = useState('MX-BAJIO');
  const [trialDays, setTrialDays] = useState('14');
  const [currencyCode, setCurrencyCode] = useState<SupportedCurrency>('USD');

  // Filtro Inteligente Dinámico para Cuentas/Empresas
  const [searchTerm, setSearchTerm] = useState('');
  const [facetFilters, setFacetFilters] = useState<Record<string, string>>({
    pod: 'ALL',
    plan: 'ALL',
    status: 'ALL',
    onboarding: 'ALL',
  });

  const loadAccounts = async () => {
    setLoading(true);
    try {
      const [res, catalogRes] = await Promise.all([
        repositories.executive.getOnboardingAccounts(),
        repositories.billing.getPlansCatalog().catch(() => null),
      ]);
      if (res?.success) setAccounts(res.accounts || []);
      if (catalogRes?.success && Array.isArray(catalogRes.plans) && catalogRes.plans.length > 0) {
        setPlanOptions(
          catalogRes.plans.map((pl) => ({
            value: pl.plan_codigo,
            label: `${pl.nombre_comercial} (USD ${pl.prices_monthly?.USD ?? 0}/mes · ${pl.max_sites || 'Ilim.'} plantas)`,
          }))
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, [repositories]);

  const dynamicPodOptions = useMemo<EnterpriseSelectOption[]>(() => {
    const known = new Map(POD_OPTIONS.map((p) => [p.value, p.label]));
    for (const acc of accounts) {
      if (acc.pod_code && !known.has(acc.pod_code)) {
        known.set(acc.pod_code, acc.pod_code);
      }
    }
    return Array.from(known.entries()).map(([value, label]) => ({ value, label }));
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return accounts.filter((a) => {
      if (facetFilters.pod !== 'ALL' && a.pod_code !== facetFilters.pod) return false;
      if (facetFilters.plan !== 'ALL' && a.plan_codigo !== facetFilters.plan) return false;
      if (facetFilters.status !== 'ALL' && a.estado_suscripcion !== facetFilters.status) return false;
      if (facetFilters.onboarding === 'COMPLETO' && a.onboarding_progress_pct < 100) return false;
      if (facetFilters.onboarding === 'PENDIENTE' && a.onboarding_progress_pct >= 100) return false;
      if (!q) return true;
      return `${a.razon_social} ${a.admin_email} ${a.tenant_id} ${a.pod_code} ${a.plan_codigo}`
        .toLowerCase()
        .includes(q);
    });
  }, [accounts, searchTerm, facetFilters]);

  const kpis = useMemo(() => {
    const active = filteredAccounts.filter((a) => a.estado_suscripcion === 'ACTIVO').length;
    const trial = filteredAccounts.filter((a) => a.estado_suscripcion === 'TRIAL').length;
    const mrr = filteredAccounts.reduce((acc, a) => acc + Number(a.mrr_usd_estimado || 0), 0);
    return { total: filteredAccounts.length, active, trial, mrr };
  }, [filteredAccounts]);

  const handleExportAccounts = async (format: OperationalExportFormat) => {
    const res = await exportTabularDatasetReport(format, {
      filePrefix: 'ESD_Cartera_Empresas',
      title: 'Cartera de Empresas y Onboarding',
      filterSummary: Object.entries(facetFilters)
        .filter(([, v]) => v !== 'ALL')
        .map(([k, v]) => `${k.toUpperCase()}: ${v}`)
        .join(' · ') || 'Todas las cuentas',
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: ['ID Empresa', 'Razón Social', 'Región', 'Plan', 'Estado', 'Plantas', 'Equipos', 'Ingreso Mensual USD', 'Avance Alta %', 'Correo Admin'],
      rows: filteredAccounts.map((a) => [
        a.tenant_id,
        a.razon_social,
        a.pod_code,
        a.plan_codigo,
        a.estado_suscripcion,
        a.total_plantas,
        a.total_activos,
        a.mrr_usd_estimado,
        `${a.onboarding_progress_pct}%`,
        a.admin_email,
      ]),
      kpis: [
        { label: 'Empresas', value: kpis.total, accent: 'indigo' },
        { label: 'Activas', value: kpis.active, accent: 'emerald' },
        { label: 'En Prueba', value: kpis.trial, accent: 'blue' },
        { label: 'MRR Total', value: formatUsd(kpis.mrr), accent: 'amber' },
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ${res.fileName} exportado`, { description: res.hint });
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!razonSocial.trim() || !adminEmail.trim()) return;
    setCreating(true);
    try {
      const res = await repositories.executive.createTenantAccount({
        razon_social: razonSocial.trim(),
        admin_email: adminEmail.trim(),
        admin_nombre: adminNombre.trim() || adminEmail.trim().split('@')[0] || 'Administrador',
        plan_codigo: planCodigo,
        pod_code: podCode,
        trial_days: Number(trialDays || 14),
        currency_code: currencyCode,
      });
      if (res?.success) {
        toast.success(`Empresa "${razonSocial.trim()}" dada de alta en prueba de ${trialDays} días`);
        setRazonSocial('');
        setAdminEmail('');
        setAdminNombre('');
        setShowCreateForm(false);
        await loadAccounts();
      } else {
        toast.error(res?.error || 'No se pudo dar de alta la cuenta.');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleQuickUpdate = async (
    tenantId: string,
    patch: Parameters<typeof repositories.executive.updateTenantAccount>[0],
    successMsg: string
  ) => {
    const res = await repositories.executive.updateTenantAccount({
      ...patch,
      tenant_id: tenantId,
    });
    if (res?.success && res.account) {
      setAccounts((prev) => prev.map((a) => (a.tenant_id === tenantId ? res.account! : a)));
      toast.success(successMsg);
    } else {
      toast.error(res?.error || 'Error actualizando cuenta.');
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Altas y Accesos de Empresas</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Crea cuentas nuevas, activa o extiende periodos de prueba, cambia planes y supervisa el avance inicial de cada planta.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
        >
          {showCreateForm ? 'Cerrar Formulario' : '+ Alta de Nueva Empresa'}
        </button>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Empresas Registradas</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.total}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Suscripciones Activas</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{kpis.active}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Pruebas en Curso</div>
          <div className="text-2xl font-extrabold text-sky-700 mt-1">{kpis.trial}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Ingreso Mensual (MRR)</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{formatUsd(kpis.mrr)}</div>
        </Card>
      </div>

      <SmartFilterExportBar
        title="Filtro Inteligente"
        subtitle="Filtra cuentas dinámicamente por Región/Pod, Plan comercial, Estado de suscripción o avance de Onboarding."
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Buscar empresa, correo administrador o ID..."
        facets={[
          { key: 'pod', label: 'Región / Pod', value: facetFilters.pod, options: dynamicPodOptions },
          {
            key: 'plan',
            label: 'Plan Comercial',
            value: facetFilters.plan,
            options: buildDynamicFacetOptions([...planOptions.map((p) => p.value), ...accounts.map((a) => a.plan_codigo)]),
          },
          {
            key: 'status',
            label: 'Estado Suscripción',
            value: facetFilters.status,
            options: buildDynamicFacetOptions([...SUBSCRIPTION_STATUS_OPTIONS.map((s) => s.value), ...accounts.map((a) => a.estado_suscripcion)]),
          },
          {
            key: 'onboarding',
            label: 'Avance Onboarding',
            value: facetFilters.onboarding,
            options: [
              { value: 'PENDIENTE', label: 'En proceso (< 100%)' },
              { value: 'COMPLETO', label: 'Completado (100%)' },
            ],
          },
        ]}
        onFacetChange={(k, v) => setFacetFilters((prev) => ({ ...prev, [k]: v }))}
        totalCount={accounts.length}
        filteredCount={filteredAccounts.length}
        onClearAll={() => {
          setSearchTerm('');
          setFacetFilters({ pod: 'ALL', plan: 'ALL', status: 'ALL', onboarding: 'ALL' });
        }}
        onExport={handleExportAccounts}
      />

      {showCreateForm && (
        <Card className="p-4 border-sky-200 bg-sky-50/30">
          <form onSubmit={handleCreateAccount} className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
              Registro Rápido de Nueva Empresa Cliente
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Razón Social *</label>
                <input
                  value={razonSocial}
                  onChange={(e) => setRazonSocial(e.target.value)}
                  required
                  placeholder="Ej. Continental Electrónica Bajío S.A."
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Correo Administrador *</label>
                <input
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  required
                  placeholder="admin.calidad@empresa.com"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Nombre del Responsable</label>
                <input
                  value={adminNombre}
                  onChange={(e) => setAdminNombre(e.target.value)}
                  placeholder="Ing. Laura Mendoza"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Plan Comercial</label>
                <EnterpriseSelect
                  value={planCodigo}
                  onChange={setPlanCodigo}
                  options={planOptions}
                  size="sm"
                  searchable={false}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Región de Atención</label>
                <EnterpriseSelect
                  value={podCode}
                  onChange={setPodCode}
                  options={dynamicPodOptions}
                  size="sm"
                  searchable
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Días de Prueba</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={trialDays}
                    onChange={(e) => setTrialDays(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Moneda</label>
                  <EnterpriseSelect
                    value={currencyCode}
                    onChange={(v) => setCurrencyCode(v as SupportedCurrency)}
                    options={CURRENCY_OPTIONS}
                    size="sm"
                    searchable={false}
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-bold hover:bg-sky-800 disabled:opacity-50 cursor-pointer"
              >
                {creating ? 'Creando Cuenta...' : 'Crear Empresa y Activar Prueba'}
              </button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <Card className="p-6 text-xs text-slate-500">Cargando cartera de empresas...</Card>
      ) : (
        <div className="space-y-3">
          {filteredAccounts.length === 0 ? (
            <Card className="p-6 text-center text-xs text-slate-500">
              No se encontraron empresas para los criterios seleccionados.
            </Card>
          ) : filteredAccounts.map((acc) => {
            const checklistItems: Array<{
              key: keyof SaasTenantOnboardingAccountDto['onboarding_checklist'];
              label: string;
            }> = [
              { key: 'sso_configurado', label: 'Acceso Corporativo (SSO)' },
              { key: 'sops_cargados', label: 'Manuales y SOPs' },
              { key: 'primera_auditoria', label: 'Primera Auditoría' },
              { key: 'turnos_definidos', label: 'Turnos Definidos' },
            ];

            return (
              <Card key={acc.tenant_id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-extrabold text-slate-900">{acc.razon_social}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                          STATUS_BADGE_MAP[acc.estado_suscripcion] || 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {acc.estado_suscripcion}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        Región: {acc.pod_code}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          openRevisionLedgerDrawer({
                            entityType: 'TENANT_ACCOUNT',
                            entityId: acc.tenant_id,
                            entityLabel: acc.razon_social,
                            fallbackSnapshot: acc as unknown as Record<string, unknown>,
                          })
                        }
                        className="px-2 py-0.5 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] text-[10px] font-bold cursor-pointer"
                      >
                        Historial / Diff
                      </button>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Admin: <span className="font-semibold text-slate-700">{acc.admin_email}</span> ·{' '}
                      {acc.total_plantas} planta(s) · {acc.total_activos} estación(es) · Ingreso Mensual (MRR):{' '}
                      <span className="font-bold text-slate-900">{formatUsd(acc.mrr_usd_estimado)}</span>
                      {acc.trial_ends_at && acc.estado_suscripcion === 'TRIAL' && (
                        <> · Fin prueba: {acc.trial_ends_at.slice(0, 10)}</>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-[195px]">
                      <EnterpriseSelect
                        value={acc.plan_codigo}
                        onChange={(nextPlan) =>
                          handleQuickUpdate(
                            acc.tenant_id,
                            { tenant_id: acc.tenant_id, plan_codigo: nextPlan },
                            `Plan actualizado para ${acc.razon_social}`
                          )
                        }
                        options={planOptions}
                        size="xs"
                        searchable={false}
                      />
                    </div>
                    <div className="w-[155px]">
                      <EnterpriseSelect
                        value={acc.estado_suscripcion}
                        onChange={(nextStatus) =>
                          handleQuickUpdate(
                            acc.tenant_id,
                            {
                              tenant_id: acc.tenant_id,
                              estado_suscripcion: nextStatus as SaasTenantOnboardingAccountDto['estado_suscripcion'],
                            },
                            `Estado actualizado a ${nextStatus}`
                          )
                        }
                        options={SUBSCRIPTION_STATUS_OPTIONS}
                        size="xs"
                        searchable={false}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickUpdate(
                          acc.tenant_id,
                          { tenant_id: acc.tenant_id, extend_trial_days: 14 },
                          `Prueba extendida +14 días para ${acc.razon_social}`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md border border-sky-200 bg-sky-50 text-sky-800 text-[11px] font-bold hover:bg-sky-100 cursor-pointer"
                    >
                      +14d Prueba
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-700">Avance de Puesta en Marcha</span>
                    <span className="font-extrabold text-slate-900">{acc.onboarding_progress_pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${acc.onboarding_progress_pct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {checklistItems.map((ci) => {
                      const done = Boolean(acc.onboarding_checklist[ci.key]);
                      return (
                        <button
                          key={ci.key}
                          type="button"
                          onClick={() =>
                            handleQuickUpdate(
                              acc.tenant_id,
                              {
                                tenant_id: acc.tenant_id,
                                onboarding_checklist: { [ci.key]: !done },
                              },
                              `Hito "${ci.label}" actualizado`
                            )
                          }
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition ${
                            done
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {done ? '✓ ' : '○ '}
                          {ci.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

/**
 * ============================================================================
 * 📦 ESPACIO 1 · PEDIDOS Y COTIZACIONES (Seguimiento Comercial hasta el Cierre)
 * ============================================================================
 * Decisión 2 del PO: La columna de margen estimado se renderiza EXCLUSIVAMENTE
 * cuando `canViewMargins === true` (`SAAS_OWNER`).
 */
export interface CustomerOrdersPipelineViewProps {
  onNavigateSupport?: () => void;
}

export const CustomerOrdersPipelineView: React.FC<CustomerOrdersPipelineViewProps> = ({
  onNavigateSupport,
}) => {
  const { repositories } = useEnterpriseContext();
  const [orders, setOrders] = useState<SaasCustomerOrderDto[]>([]);
  const [canViewMargins, setCanViewMargins] = useState(false);
  const [accounts, setAccounts] = useState<SaasTenantOnboardingAccountDto[]>([]);
  const [catalog, setCatalog] = useState<SaasCommercialCatalogItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingSupportOrderId, setSendingSupportOrderId] = useState<string | null>(null);
  const [sentToSupportIds, setSentToSupportIds] = useState<Record<string, string>>({});

  // Form nueva cotización / pedido
  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [moneda, setMoneda] = useState<SupportedCurrency>('USD');
  const [notas, setNotas] = useState('');

  // Filtro Inteligente Dinámico para Pedidos y Cotizaciones
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFacets, setOrderFacets] = useState<Record<string, string>>({
    pod: 'ALL',
    cliente: 'ALL',
    proveedor: 'ALL',
    estado: 'ALL',
    moneda: 'ALL',
  });
  const [orderDateFrom, setOrderDateFrom] = useState('');
  const [orderDateTo, setOrderDateTo] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ordRes, accRes, catRes] = await Promise.all([
        repositories.executive.getCustomerOrders(),
        repositories.executive.getOnboardingAccounts(),
        repositories.executive.getCatalogAndSuppliers(),
      ]);
      if (ordRes?.success) {
        setOrders(ordRes.orders || []);
        setCanViewMargins(Boolean(ordRes.can_view_margins));
      }
      if (accRes?.success) {
        const list = accRes.accounts || [];
        setAccounts(list);
        if (!selectedTenantId && list[0]) setSelectedTenantId(list[0].tenant_id);
      }
      if (catRes?.success) {
        const items = catRes.catalog || [];
        setCatalog(items);
        if (!selectedItemId && items[0]) setSelectedItemId(items[0].item_id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [repositories]);

  const tenantOptions = useMemo<EnterpriseSelectOption[]>(
    () => accounts.map((a) => ({ value: a.tenant_id, label: `${a.razon_social} (${a.pod_code})` })),
    [accounts]
  );

  const catalogOptions = useMemo<EnterpriseSelectOption[]>(
    () =>
      catalog.map((c) => ({
        value: c.item_id,
        label: `${c.nombre} — USD ${c.precio_lista_usd}`,
        meta: c.sku,
      })),
    [catalog]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFacets.pod !== 'ALL' && o.pod_code !== orderFacets.pod) return false;
      if (orderFacets.cliente !== 'ALL' && o.razon_social !== orderFacets.cliente) return false;
      if (orderFacets.proveedor !== 'ALL' && (o.supplier_nombre || 'Directo Plataforma') !== orderFacets.proveedor) return false;
      if (orderFacets.estado !== 'ALL' && o.estado_pedido !== orderFacets.estado) return false;
      if (orderFacets.moneda !== 'ALL' && o.moneda !== orderFacets.moneda) return false;
      const day = String(o.created_at || '').slice(0, 10);
      if (orderDateFrom && day && day < orderDateFrom) return false;
      if (orderDateTo && day && day > orderDateTo) return false;
      if (!q) return true;
      return `${o.order_id} ${o.razon_social} ${o.item_nombre || o.item_id} ${o.supplier_nombre || ''} ${o.notas_comerciales || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [orders, orderSearch, orderFacets, orderDateFrom, orderDateTo]);

  const summary = useMemo(() => {
    const active = filteredOrders.filter((o) => !['CERRADO_GANADO', 'ENTREGADO', 'CANCELADO'].includes(o.estado_pedido));
    const closed = filteredOrders.filter((o) => o.estado_pedido === 'CERRADO_GANADO' || o.estado_pedido === 'ENTREGADO');
    const sumUsd = (list: SaasCustomerOrderDto[]) =>
      list.reduce(
        (acc, o) =>
          acc + (o.moneda === 'MXN' ? o.subtotal / 19.8 : o.moneda === 'EUR' ? o.subtotal / 0.92 : o.subtotal),
        0
      );
    const totalMargin = filteredOrders
      .filter((o) => o.estado_pedido !== 'CANCELADO')
      .reduce((acc, o) => acc + Number(o.margen_estimado || 0), 0);
    return {
      totalCount: filteredOrders.length,
      pipelineUsd: sumUsd(active),
      closedUsd: sumUsd(closed),
      totalMargin,
    };
  }, [filteredOrders]);

  const handleExportOrders = async (format: OperationalExportFormat) => {
    const cols = [
      'Folio',
      'Cliente',
      'Región / Pod',
      'Producto / Servicio',
      'Proveedor',
      'Cant.',
      'Moneda',
      'Subtotal',
      ...(canViewMargins ? ['Margen USD'] : []),
      'Etapa',
    ];
    const rows = filteredOrders.map((o) => [
      o.order_id,
      o.razon_social,
      o.pod_code,
      o.item_nombre || o.item_id,
      o.supplier_nombre || 'Directo Plataforma',
      o.cantidad,
      o.moneda,
      o.subtotal,
      ...(canViewMargins ? [typeof o.margen_estimado === 'number' ? o.margen_estimado : 0] : []),
      o.estado_pedido,
    ]);
    const res = await exportTabularDatasetReport(format, {
      filePrefix: 'ESD_Pedidos_Cotizaciones',
      title: 'Pipeline de Pedidos y Cotizaciones',
      filterSummary: Object.entries(orderFacets)
        .filter(([, v]) => v !== 'ALL')
        .map(([k, v]) => `${k.toUpperCase()}: ${v}`)
        .join(' · ') || 'Todos los pedidos',
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: cols,
      rows,
      kpis: [
        { label: 'Pedidos', value: summary.totalCount, accent: 'indigo' },
        { label: 'En Negociación', value: formatUsd(summary.pipelineUsd), accent: 'blue' },
        { label: 'Cerrados', value: formatUsd(summary.closedUsd), accent: 'emerald' },
        ...(canViewMargins ? [{ label: 'Margen Bruto', value: formatUsd(summary.totalMargin), accent: 'amber' as const }] : []),
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ${res.fileName} exportado`, { description: res.hint });
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId || !selectedTenantId) return;
    setSaving(true);
    try {
      const res = await repositories.executive.saveCustomerOrder({
        tenant_id: selectedTenantId,
        item_id: selectedItemId,
        cantidad: Math.max(1, Number(cantidad || 1)),
        moneda,
        notas_comerciales: notas.trim(),
      });
      if (res?.success) {
        toast.success(`Cotización ${res.order?.order_id || ''} registrada`);
        setCantidad('1');
        setNotas('');
        await loadAll();
      } else {
        toast.error(res?.error || 'No se pudo registrar el pedido.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (orderId: string, nextStatus: SaasOrderStatus) => {
    const res = await repositories.executive.updateOrderStatus(orderId, nextStatus);
    if (res?.success) {
      setOrders((prev) => prev.map((o) => (o.order_id === orderId ? { ...o, estado_pedido: nextStatus } : o)));
      toast.success(`Pedido ${orderId} movido a ${nextStatus}`);
    } else {
      toast.error(res?.error || 'Error actualizando estado del pedido.');
    }
  };

  const handleSendOrderToSupport = async (ord: SaasCustomerOrderDto) => {
    if (!repositories.executive.createAiQuotaActivationOrder) {
      onNavigateSupport?.();
      return;
    }
    setSendingSupportOrderId(ord.order_id);
    try {
      const res = await repositories.executive.createAiQuotaActivationOrder({
        tenant_id: ord.tenant_id,
        source_signal_id: ord.source_lead_id?.startsWith('SIG-') ? ord.source_lead_id : null,
        source_quote_order_id: ord.order_id,
        requested_action: 'TOPUP_2500',
        commercial_notes: `Activación vinculada a pedido ${ord.order_id} (${ord.item_nombre || ord.item_id}).`,
      });
      if (res?.success && res.order) {
        setSentToSupportIds((prev) => ({ ...prev, [ord.order_id]: res.order!.order_id }));
        toast.success(`Orden ${res.order.order_id} enviada a Mesa de Soporte`, {
          description: `Trazabilidad completa lista para ${ord.razon_social} (1 clic en Soporte).`,
        });
      } else {
        toast.error(res?.error || 'No se pudo enviar la orden a Mesa de Soporte.');
      }
    } finally {
      setSendingSupportOrderId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h2 className="text-base font-extrabold text-slate-900">Pedidos y Cotizaciones de Clientes</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Registra cotizaciones de consumibles, equipos RTLS, calibración o consultoría y lleva su seguimiento hasta la entrega.
        </p>
      </Card>

      <div className={`grid grid-cols-2 ${canViewMargins ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3`}>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Pedidos Registrados</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{summary.totalCount}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">En Negociación / Tránsito</div>
          <div className="text-2xl font-extrabold text-sky-700 mt-1">{formatUsd(summary.pipelineUsd)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Pedidos Cerrados / Entregados</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{formatUsd(summary.closedUsd)}</div>
        </Card>
        {canViewMargins && (
          <Card className="p-3.5 border-indigo-200 bg-indigo-50/40">
            <div className="text-[11px] font-semibold text-indigo-800">Margen Bruto Estimado (Solo Dirección)</div>
            <div className="text-2xl font-extrabold text-indigo-900 mt-1">{formatUsd(summary.totalMargin)}</div>
          </Card>
        )}
      </div>

      <SmartFilterExportBar
        title="Filtro Inteligente"
        subtitle="Filtra cotizaciones y pedidos dinámicamente por región, empresa, proveedor, etapa comercial, moneda y fechas."
        searchValue={orderSearch}
        onSearchChange={setOrderSearch}
        searchPlaceholder="Buscar folio, cliente, SKU o nota..."
        facets={[
          { key: 'pod', label: 'Región', value: orderFacets.pod, options: buildDynamicFacetOptions(orders.map((o) => o.pod_code)) },
          { key: 'cliente', label: 'Empresa Cliente', value: orderFacets.cliente, options: buildDynamicFacetOptions(orders.map((o) => o.razon_social)) },
          { key: 'proveedor', label: 'Proveedor', value: orderFacets.proveedor, options: buildDynamicFacetOptions(orders.map((o) => o.supplier_nombre || 'Directo Plataforma')) },
          { key: 'estado', label: 'Etapa Comercial', value: orderFacets.estado, options: buildDynamicFacetOptions([...ORDER_STATUS_OPTIONS.map((s) => s.value), ...orders.map((o) => o.estado_pedido)]) },
          { key: 'moneda', label: 'Moneda', value: orderFacets.moneda, options: buildDynamicFacetOptions(orders.map((o) => o.moneda)) },
        ]}
        onFacetChange={(k, v) => setOrderFacets((prev) => ({ ...prev, [k]: v }))}
        enableDateRange
        dateLabel="Fecha Pedido"
        dateFrom={orderDateFrom}
        dateTo={orderDateTo}
        onDateFromChange={setOrderDateFrom}
        onDateToChange={setOrderDateTo}
        totalCount={orders.length}
        filteredCount={filteredOrders.length}
        onClearAll={() => {
          setOrderSearch('');
          setOrderFacets({ pod: 'ALL', cliente: 'ALL', proveedor: 'ALL', estado: 'ALL', moneda: 'ALL' });
          setOrderDateFrom('');
          setOrderDateTo('');
        }}
        onExport={handleExportOrders}
      />

      <Card className="p-4">
        <form onSubmit={handleCreateOrder} className="space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
            Nueva Cotización o Pedido de Cliente
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Empresa Cliente</label>
              <EnterpriseSelect
                value={selectedTenantId}
                onChange={setSelectedTenantId}
                options={tenantOptions}
                size="sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Producto o Servicio del Catálogo</label>
              <EnterpriseSelect
                value={selectedItemId}
                onChange={setSelectedItemId}
                options={catalogOptions}
                size="sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Cantidad</label>
                <input
                  type="number"
                  min={1}
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Moneda</label>
                <EnterpriseSelect
                  value={moneda}
                  onChange={(v) => setMoneda(v as SupportedCurrency)}
                  options={CURRENCY_OPTIONS}
                  size="sm"
                  searchable={false}
                />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Notas comerciales, urgencia o planta de entrega..."
              className="flex-1 min-w-[240px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Guardando...' : '+ Registrar Cotización'}
            </button>
          </div>
        </form>
      </Card>

      <Card className="p-4 overflow-x-auto">
        {loading ? (
          <div className="text-xs text-slate-500 py-4">Cargando pedidos...</div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                <th className="py-2 pr-3 font-bold">Folio</th>
                <th className="py-2 pr-3 font-bold">Cliente / Región</th>
                <th className="py-2 pr-3 font-bold">Producto o Servicio</th>
                <th className="py-2 pr-3 font-bold">Proveedor</th>
                <th className="py-2 pr-3 font-bold text-right">Cant.</th>
                <th className="py-2 pr-3 font-bold text-right">Total</th>
                {canViewMargins && <th className="py-2 pr-3 font-bold text-right text-indigo-700">Margen (USD)</th>}
                <th className="py-2 font-bold">Etapa Comercial</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.map((ord) => (
                <tr key={ord.order_id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3 font-mono font-bold text-slate-800">
                    <div>{ord.order_id}</div>
                    <button
                      type="button"
                      onClick={() =>
                        openRevisionLedgerDrawer({
                          entityType: 'COMMERCIAL_ORDER',
                          entityId: ord.order_id,
                          entityLabel: `${ord.order_id} · ${ord.razon_social}`,
                          fallbackSnapshot: ord as unknown as Record<string, unknown>,
                        })
                      }
                      className="mt-1 px-1.5 py-0.5 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] text-[9px] font-bold cursor-pointer"
                    >
                      Historial / Diff
                    </button>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-bold text-slate-900">{ord.razon_social}</div>
                    <div className="text-[11px] text-slate-500">{ord.pod_code}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-slate-800">{ord.item_nombre || ord.item_id}</div>
                    {ord.source_lead_id && (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                          {ord.source_lead_id.startsWith('SIG-')
                            ? `⚡ Señal IA ${ord.source_lead_id} → Cotización`
                            : `Hallazgo Planta ${ord.source_lead_id} → Cotización`}
                          {sentToSupportIds[ord.order_id] ? ` → Soporte (${sentToSupportIds[ord.order_id]})` : ''}
                        </span>
                      </div>
                    )}
                    {ord.notas_comerciales && (
                      <div className="text-[11px] text-slate-500 max-w-[280px] truncate mt-0.5">{ord.notas_comerciales}</div>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">{ord.supplier_nombre || 'Directo Plataforma'}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold">{ord.cantidad}</td>
                  <td className="py-2.5 pr-3 text-right font-bold text-slate-900">
                    {ord.moneda} {Number(ord.subtotal || 0).toLocaleString('en-US')}
                  </td>
                  {canViewMargins && (
                    <td className="py-2.5 pr-3 text-right font-bold text-indigo-700">
                      {typeof ord.margen_estimado === 'number' ? formatUsd(ord.margen_estimado) : '—'}
                    </td>
                  )}
                  <td className="py-2.5 min-w-[190px] space-y-1.5">
                    <EnterpriseSelect
                      value={ord.estado_pedido}
                      onChange={(next) => handleStatusChange(ord.order_id, next as SaasOrderStatus)}
                      options={ORDER_STATUS_OPTIONS}
                      size="xs"
                      searchable={false}
                    />
                    <div className="flex items-center gap-1.5">
                      {sentToSupportIds[ord.order_id] ? (
                        <button
                          type="button"
                          onClick={() => onNavigateSupport?.()}
                          className="px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px] font-bold hover:bg-emerald-100 cursor-pointer"
                        >
                          Ver en Soporte →
                        </button>
                      ) : (
                        ord.estado_pedido !== 'CANCELADO' && (
                          <button
                            type="button"
                            disabled={sendingSupportOrderId === ord.order_id}
                            onClick={() => handleSendOrderToSupport(ord)}
                            className="px-2 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 text-[10px] font-bold hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                          >
                            {sendingSupportOrderId === ord.order_id ? 'Enviando...' : 'Enviar a Soporte →'}
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
};
