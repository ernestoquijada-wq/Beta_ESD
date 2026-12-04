import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AiModelProviderType,
  AiModelRegistryEntryDto,
  AiModelTaskTier,
  AiPlatformPolicyDto,
  CanonicalControlPlaneRole,
  RegionalPodDto,
  SaasStaffMemberDto,
} from '../../core/types/domain';
import { Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  AI_PROVIDER_CATALOG,
  CANONICAL_SAAS_ROLES,
} from '../../../../src/domain/services/SaasOrchestrationService';

type OrchestrationSubTab = 'ai_registry' | 'staff_pods';

const ROLE_LABELS: Record<CanonicalControlPlaneRole, string> = {
  SAAS_OWNER: 'SaaS Owner (Superadmin General · Control Total)',
  SAAS_CORPORATE_DIRECTOR: 'Dirección Corporativa (Finanzas MRR/ARR, Demanda y Mejora)',
  SAAS_SALES_B2B: 'Ventas B2B (Altas, Oportunidades y Pedidos Comerciales)',
  SAAS_MARKETING_GROWTH: 'Marketing & Growth (CMS Web & Catálogo de Precios)',
  SAAS_SUPPORT_L1: 'Soporte L1 (Regional · Diagnóstico JIT Read-Only)',
  SAAS_SUPPORT_L2: 'Soporte L2 / Ops (Regional · Asistencia Config JIT)',
  SAAS_PRODUCT_ANALYST: 'Product & UX Analyst (Telemetría Anonimizada)',
};

export const SaasPlatformOrchestrationPanel: React.FC<{
  initialTab?: OrchestrationSubTab;
}> = ({ initialTab = 'ai_registry' }) => {
  const { repositories } = useEnterpriseContext();
  const [subTab, setSubTab] = useState<OrchestrationSubTab>(initialTab);

  // IA Multi-Modelo State
  const [registry, setRegistry] = useState<AiModelRegistryEntryDto[]>([]);
  const [policies, setPolicies] = useState<AiPlatformPolicyDto[]>([]);
  const [loadingAi, setLoadingAi] = useState(true);
  const [savingAi, setSavingAi] = useState(false);

  // Form: Nuevo / Editar Modelo
  const [regId, setRegId] = useState('');
  const [provider, setProvider] = useState<AiModelProviderType>('GOOGLE_GEMINI');
  const [modelId, setModelId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [taskTier, setTaskTier] = useState<AiModelTaskTier>('LIGHT_GATEKEEPER');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [maxCtx, setMaxCtx] = useState('128000');
  const [costTier, setCostTier] = useState('STANDARD');

  // Staff & Pods State
  const [pods, setPods] = useState<RegionalPodDto[]>([]);
  const [staff, setStaff] = useState<SaasStaffMemberDto[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [savingStaff, setSavingStaff] = useState(false);

  // Form: Pod Regional
  const [podCode, setPodCode] = useState('');
  const [podName, setPodName] = useState('');
  const [podIdiomas, setPodIdiomas] = useState('es-MX, en-US');
  const [podTz, setPodTz] = useState('America/Mexico_City');

  // Form: Staff SaaS
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<CanonicalControlPlaneRole>('SAAS_SUPPORT_L1');
  const [staffPods, setStaffPods] = useState<string[]>(['MX-BAJIO']);

  const loadAiConfig = async () => {
    setLoadingAi(true);
    try {
      const res = await repositories.superAdmin.getAiPlatformConfig();
      if (res?.success) {
        setRegistry(res.registry || []);
        setPolicies(res.policies || []);
      }
    } finally {
      setLoadingAi(false);
    }
  };

  const loadStaffAndPods = async () => {
    setLoadingStaff(true);
    try {
      const res = await repositories.superAdmin.getSaasStaffAndPods();
      if (res?.success) {
        setPods(res.pods || []);
        setStaff(res.staff || []);
      }
    } finally {
      setLoadingStaff(false);
    }
  };

  useEffect(() => {
    loadAiConfig();
    loadStaffAndPods();
  }, [repositories]);

  const handleSaveModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modelId.trim() || !displayName.trim()) return;
    setSavingAi(true);
    try {
      const res = await repositories.superAdmin.saveAiModelRegistryEntry({
        registry_id: regId.trim() || undefined,
        provider_type: provider,
        model_id: modelId.trim(),
        display_name: displayName.trim(),
        task_tier: taskTier,
        endpoint_base_url: endpointUrl.trim() || null,
        max_context_tokens: Number(maxCtx || 128000),
        cost_tier_label: costTier.trim() || 'STANDARD',
        activo: true,
      });
      if (res?.success) {
        toast.success(`Modelo ${res.entry?.model_id} registrado en caliente`);
        setRegId('');
        setModelId('');
        setDisplayName('');
        setEndpointUrl('');
        await loadAiConfig();
      } else {
        toast.error(res?.error || 'Error al guardar el modelo.');
      }
    } finally {
      setSavingAi(false);
    }
  };

  const handleToggleModelActive = async (entry: AiModelRegistryEntryDto) => {
    const res = await repositories.superAdmin.saveAiModelRegistryEntry({
      ...entry,
      activo: !entry.activo,
    });
    if (res?.success) {
      toast.success(`${entry.display_name} ${!entry.activo ? 'activado' : 'pausado'}`);
      await loadAiConfig();
    }
  };

  const handleDeleteModel = async (registryId: string) => {
    if (!window.confirm(`¿Eliminar el registro de modelo ${registryId}?`)) return;
    const res = await repositories.superAdmin.deleteAiModelRegistryEntry(registryId);
    if (res?.success) {
      toast.success('Modelo eliminado del registro dinámico');
      await loadAiConfig();
    } else {
      toast.error(res?.error || 'No se pudo eliminar el modelo.');
    }
  };

  const handleSavePolicy = async (policy: AiPlatformPolicyDto) => {
    setSavingAi(true);
    try {
      const res = await repositories.superAdmin.saveAiPlatformPolicy(policy);
      if (res?.success) {
        toast.success(`Política IA del plan ${policy.plan_codigo} actualizada`);
        await loadAiConfig();
      } else {
        toast.error(res?.error || 'Error guardando política.');
      }
    } finally {
      setSavingAi(false);
    }
  };

  const handleSavePod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podCode.trim() || !podName.trim()) return;
    setSavingStaff(true);
    try {
      const res = await repositories.superAdmin.saveRegionalPod({
        pod_code: podCode.trim().toUpperCase(),
        nombre: podName.trim(),
        timezone_default: podTz.trim() || 'America/Mexico_City',
        idiomas: podIdiomas
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        activo: true,
      });
      if (res?.success) {
        toast.success(`Pod Regional ${res.pod?.pod_code} guardado`);
        setPodCode('');
        setPodName('');
        setPodIdiomas('es-MX, en-US');
        await loadStaffAndPods();
      } else {
        toast.error(res?.error || 'No se pudo guardar el Pod.');
      }
    } finally {
      setSavingStaff(false);
    }
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffEmail.trim() || !staffName.trim()) return;
    setSavingStaff(true);
    try {
      const res = await repositories.superAdmin.saveSaasStaffMember({
        email: staffEmail.trim(),
        nombre_completo: staffName.trim(),
        saas_role: staffRole,
        assigned_pods: staffPods,
        mfa_enforced: true,
        activo: true,
      });
      if (res?.success) {
        toast.success(`Colaborador SaaS ${res.staff?.email} guardado (${res.staff?.saas_role})`);
        setStaffEmail('');
        setStaffName('');
        await loadStaffAndPods();
      } else {
        toast.error(res?.error || 'Error guardando miembro del equipo SaaS.');
      }
    } finally {
      setSavingStaff(false);
    }
  };

  const activeRegistryOptions = registry
    .filter((r) => r.activo && r.task_tier !== 'EMBEDDING')
    .map((r) => ({
      value: r.registry_id,
      label: `${r.display_name} (${r.model_id})`,
      badge: r.provider_type,
      meta: `${r.task_tier} · ${r.cost_tier_label}`,
    }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">
            Orquestación de Plataforma SaaS (Exclusivo SAAS_OWNER)
          </h2>
          <p className="text-xs text-slate-500">
            Gobierno centralizado de modelos LLM en caliente (Capa 1), cuotas por plan comercial y equipos departamentales por Pod Regional.
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-bold">
          <button
            type="button"
            onClick={() => setSubTab('ai_registry')}
            className={`px-3 py-1.5 rounded-md cursor-pointer ${
              subTab === 'ai_registry' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Registro Multi-Modelo IA (Capa 1)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('staff_pods')}
            className={`px-3 py-1.5 rounded-md cursor-pointer ${
              subTab === 'staff_pods' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Staff Departamental &amp; Pods Regionales
          </button>
        </div>
      </div>

      {subTab === 'ai_registry' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-5 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Registrar / Actualizar Modelo en Caliente
                </h3>
                <p className="text-xs text-slate-500">
                  Sin versiones hardcodeadas en código: incorpora cualquier proveedor o model_id líder del mercado.
                </p>
              </div>
              <form onSubmit={handleSaveModel} className="space-y-2.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Proveedor de IA</label>
                  <EnterpriseSelect
                    searchable={false}
                    value={provider}
                    onChange={(v) => setProvider(v as AiModelProviderType)}
                    options={AI_PROVIDER_CATALOG.map((p) => ({
                      value: p.provider,
                      label: p.label,
                      meta: p.requiresEndpointUrl ? 'HTTPS Custom' : 'API Directa',
                    }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">model_id Dinámico *</label>
                    <input
                      type="text"
                      required
                      value={modelId}
                      onChange={(e) => setModelId(e.target.value)}
                      placeholder="Ej. modelo-vigente-id"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nivel de Tarea</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={taskTier}
                      onChange={(v) => setTaskTier(v as AiModelTaskTier)}
                      options={[
                        { value: 'LIGHT_GATEKEEPER', label: 'Ligero / Gatekeeper' },
                        { value: 'DEEP_REASONING', label: 'Razonamiento Profundo' },
                        { value: 'EMBEDDING', label: 'Embeddings Vectoriales' },
                      ]}
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nombre Visible *</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ej. Motor Principal RCA Ingeniería"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Endpoint Base URL (opcional, HTTPS)</label>
                  <input
                    type="url"
                    value={endpointUrl}
                    onChange={(e) => setEndpointUrl(e.target.value)}
                    placeholder="https://api.proveedor.com/v1"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Contexto Máximo (Tokens)</label>
                    <input
                      type="number"
                      min="1024"
                      value={maxCtx}
                      onChange={(e) => setMaxCtx(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Etiqueta de Costo</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={costTier}
                      onChange={setCostTier}
                      options={[
                        { value: 'LOW_COST', label: 'Bajo Costo (Gatekeeper)' },
                        { value: 'STANDARD', label: 'Estándar' },
                        { value: 'PRO_REASONING', label: 'Pro Reasoning' },
                        { value: 'EMBEDDING_TIER', label: 'Vector / Embedding' },
                      ]}
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingAi}
                  className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingAi ? 'Guardando...' : regId ? `Actualizar ${regId}` : 'Registrar Modelo en Caliente'}
                </button>
              </form>
            </Card>

            <Card className="lg:col-span-7 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
                Catálogo Dinámico `ai_model_registry` ({registry.length} modelos)
              </div>
              {loadingAi ? (
                <div className="p-5 text-xs text-slate-500">Cargando registro dinámico...</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {registry.map((m) => (
                    <div key={m.registry_id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{m.display_name}</span>
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-mono text-[10px] font-bold">
                            {m.provider_type}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[10px]">
                            {m.task_tier}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                          {m.registry_id} · model_id: {m.model_id} · {m.cost_tier_label} · ctx {m.max_context_tokens.toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Switch checked={m.activo} onChange={() => handleToggleModelActive(m)} />
                        <button
                          type="button"
                          onClick={() => {
                            setRegId(m.registry_id);
                            setProvider(m.provider_type);
                            setModelId(m.model_id);
                            setDisplayName(m.display_name);
                            setTaskTier(m.task_tier);
                            setEndpointUrl(m.endpoint_base_url || '');
                            setMaxCtx(String(m.max_context_tokens));
                            setCostTier(m.cost_tier_label);
                          }}
                          className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteModel(m.registry_id)}
                          className="px-2 py-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card className="p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Políticas IA por Plan Comercial (`ai_platform_policies`)
              </h3>
              <p className="text-xs text-slate-500">
                Asigna dinámicamente qué modelo del registro atiende el Gatekeeper Ligero vs. Razonamiento Profundo, cuota mensual de tokens y banderas N4.
              </p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {policies.map((pol) => (
                <div key={pol.plan_codigo} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-extrabold text-slate-900">{pol.plan_codigo}</span>
                    <span className="text-[10px] font-bold text-slate-500">
                      {pol.enable_industry_bp_n4 ? 'RAG N1–N4 Completo' : 'RAG N1–N3'}
                    </span>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Modelo Ligero / Gatekeeper</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={pol.light_model_registry_id || ''}
                      onChange={(v) =>
                        setPolicies((prev) =>
                          prev.map((p) =>
                            p.plan_codigo === pol.plan_codigo ? { ...p, light_model_registry_id: v || null } : p
                          )
                        )
                      }
                      options={activeRegistryOptions}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Modelo Razonamiento Profundo</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={pol.reasoning_model_registry_id || ''}
                      onChange={(v) =>
                        setPolicies((prev) =>
                          prev.map((p) =>
                            p.plan_codigo === pol.plan_codigo ? { ...p, reasoning_model_registry_id: v || null } : p
                          )
                        )
                      }
                      options={activeRegistryOptions}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Cuota Tokens/Mes</label>
                      <input
                        type="number"
                        value={pol.monthly_token_quota}
                        onChange={(e) =>
                          setPolicies((prev) =>
                            prev.map((p) =>
                              p.plan_codigo === pol.plan_codigo
                                ? { ...p, monthly_token_quota: Number(e.target.value) || 100000 }
                                : p
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Max Output Tokens</label>
                      <input
                        type="number"
                        value={pol.max_output_tokens}
                        onChange={(e) =>
                          setPolicies((prev) =>
                            prev.map((p) =>
                              p.plan_codigo === pol.plan_codigo
                                ? { ...p, max_output_tokens: Number(e.target.value) || 2048 }
                                : p
                            )
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-semibold text-slate-700">Habilitar Buenas Prácticas N4</span>
                    <Switch
                      size="sm"
                      checked={pol.enable_industry_bp_n4}
                      onChange={(next) =>
                        setPolicies((prev) =>
                          prev.map((p) =>
                            p.plan_codigo === pol.plan_codigo ? { ...p, enable_industry_bp_n4: next } : p
                          )
                        )
                      }
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingAi}
                    onClick={() => handleSavePolicy(pol)}
                    className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    Guardar {pol.plan_codigo}
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {subTab === 'staff_pods' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-5 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Alta / Edición de Pod Regional</h3>
                <p className="text-xs text-slate-500">
                  Segmenta la atención de Soporte L1/L2 por territorio (iniciales: MX-NORTE, MX-BAJIO, LATAM, NA-EU).
                </p>
              </div>
              <form onSubmit={handleSavePod} className="space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Código Pod *</label>
                    <input
                      type="text"
                      required
                      value={podCode}
                      onChange={(e) => setPodCode(e.target.value)}
                      placeholder="Ej. MX-SUR"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Zona Horaria IANA</label>
                    <input
                      type="text"
                      value={podTz}
                      onChange={(e) => setPodTz(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nombre del Pod *</label>
                  <input
                    type="text"
                    required
                    value={podName}
                    onChange={(e) => setPodName(e.target.value)}
                    placeholder="Ej. México Sureste & Península"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Idiomas Soportados (separados por coma)</label>
                  <input
                    type="text"
                    value={podIdiomas}
                    onChange={(e) => setPodIdiomas(e.target.value)}
                    placeholder="es-MX, en-US"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="w-full py-2 rounded-lg bg-slate-900 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  Guardar Pod Regional
                </button>
              </form>
            </Card>

            <Card className="lg:col-span-7 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
                Pods Regionales Activos ({pods.length})
              </div>
              {loadingStaff ? (
                <div className="p-4 text-xs text-slate-500">Cargando pods...</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pods.map((p) => (
                    <div key={p.pod_code} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-extrabold text-slate-900 mr-2">{p.pod_code}</span>
                        <span className="font-semibold text-slate-700">{p.nombre}</span>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {p.timezone_default} · {(p.idiomas || []).join(', ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPodCode(p.pod_code);
                          setPodName(p.nombre);
                          setPodIdiomas((p.idiomas || []).join(', '));
                          setPodTz(p.timezone_default);
                        }}
                        className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                      >
                        Editar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-5 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Alta / Asignación de Staff SaaS</h3>
                <p className="text-xs text-slate-500">
                  Estas cuentas operan exclusivamente en el Control Plane y son invisibles para cualquier `CLIENT_ADMIN`.
                </p>
              </div>
              <form onSubmit={handleSaveStaff} className="space-y-2.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Correo Corporativo SaaS *</label>
                  <input
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="colaborador@esdcloud.io"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nombre Completo *</label>
                  <input
                    type="text"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="Ej. Andrea Morales"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Rol Departamental SaaS</label>
                  <EnterpriseSelect
                    searchable={false}
                    value={staffRole}
                    onChange={(v) => setStaffRole(v as CanonicalControlPlaneRole)}
                    options={CANONICAL_SAAS_ROLES.map((r) => ({
                      value: r,
                      label: ROLE_LABELS[r],
                      badge: r,
                    }))}
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pods Regionales Asignados</label>
                  <div className="flex flex-wrap gap-1.5">
                    {pods.map((pod) => {
                      const selected = staffPods.includes(pod.pod_code);
                      return (
                        <button
                          key={pod.pod_code}
                          type="button"
                          onClick={() =>
                            setStaffPods((prev) =>
                              selected
                                ? prev.filter((c) => c !== pod.pod_code)
                                : [...prev, pod.pod_code]
                            )
                          }
                          className={`px-2.5 py-1 rounded-full border font-mono text-[11px] font-bold cursor-pointer ${
                            selected
                              ? 'bg-[var(--token-brand-primary)] text-white border-[var(--token-brand-primary)]'
                              : 'bg-white text-slate-600 border-slate-300'
                          }`}
                        >
                          {selected ? '✓ ' : ''}
                          {pod.pod_code}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  Guardar Miembro Staff SaaS
                </button>
              </form>
            </Card>

            <Card className="lg:col-span-7 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
                Equipo Interno Control Plane ({staff.length} miembros)
              </div>
              <div className="divide-y divide-slate-100">
                {staff.map((m) => (
                  <div key={m.staff_id} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{m.nombre_completo}</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">{m.email}</div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {(m.assigned_pods || []).map((pod) => (
                          <span
                            key={pod}
                            className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-700 font-mono text-[10px] font-bold"
                          >
                            {pod}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white font-mono text-[10px] font-bold">
                        {m.saas_role}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setStaffEmail(m.email);
                          setStaffName(m.nombre_completo);
                          setStaffRole(m.saas_role);
                          setStaffPods(m.assigned_pods || []);
                        }}
                        className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                      >
                        Editar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};
