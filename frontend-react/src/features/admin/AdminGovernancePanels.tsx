import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AdminDirectoryResponse,
  AiApiConfigResponse,
  AiLogEntryDto,
  AiModelProviderType,
  AuditTrailEntryDto,
  CorporateRole,
  OrgHierarchyNodeDto,
  PlantShiftDto,
  TenantAiGovernancePolicyDto,
  TenantAiOperationalTone,
  TenantPlaneRole,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  AI_PROVIDER_CATALOG,
  ALL_TENANT_ASSIGNABLE_ROLES,
  TENANT_ROLE_METADATA,
  filterDirectoryForTenantPlane,
} from '../../../../src/domain/services/SaasOrchestrationService';

const ASSIGNABLE_ROLES: ReadonlyArray<TenantPlaneRole> = ALL_TENANT_ASSIGNABLE_ROLES;

export const UsersRbacPanel: React.FC<{ plants: WorkspacePlantCatalogItem[] }> = ({ plants }) => {
  const { repositories } = useEnterpriseContext();
  const [users, setUsers] = useState<AdminDirectoryResponse['usuarios']>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [nombre, setNombre] = useState('');
  const [rol, setRol] = useState<CorporateRole>('AUDITOR');
  const [idPlanta, setIdPlanta] = useState('GLOBAL');
  const [saving, setSaving] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await repositories.admin.getDirectory();
      if (res?.success) {
        setUsers(filterDirectoryForTenantPlane(res.usuarios || []));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSaving(true);
    try {
      const res = await repositories.admin.saveUser({
        email: email.trim(),
        nombre: nombre.trim() || undefined,
        rol,
        id_planta: idPlanta,
        activo: true,
      });
      if (res?.success) {
        toast.success(res.message || 'Usuario RBAC guardado');
        setEmail('');
        setNombre('');
        await loadUsers();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <Card className="lg:col-span-5 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Alta / Edición de Usuario RBAC</h3>
          <p className="text-xs text-slate-500">Asigna rol operativo y alcance de planta (RLS).</p>
        </div>
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Correo Corporativo *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre.apellido@empresa.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nombre Completo</label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Roberto Díaz"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Rol RBAC</label>
              <EnterpriseSelect
                value={rol}
                onChange={(v) => setRol(v as CorporateRole)}
                searchable
                options={ASSIGNABLE_ROLES.map((r) => ({
                  value: r,
                  label: TENANT_ROLE_METADATA[r]?.label || r,
                  meta: TENANT_ROLE_METADATA[r]?.scope,
                }))}
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Planta Asignada</label>
              <EnterpriseSelect
                value={idPlanta}
                onChange={(v) => setIdPlanta(v)}
                options={[
                  { value: 'GLOBAL', label: 'GLOBAL (Todas)', badge: 'MULTI', badgeTone: 'blue' },
                  ...plants.map((pl) => ({ value: pl.id_planta, label: pl.nombre_planta, meta: pl.id_planta })),
                ]}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar Usuario RBAC'}
          </button>
        </form>
      </Card>

      <Card className="lg:col-span-7 overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
          <span>Directorio Corporativo ({users.length} usuarios)</span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
            Aislamiento Tenant Plane Activo · Cuentas SaaS ocultas
          </span>
        </div>
        {loading ? (
          <div className="p-5 text-xs text-slate-500">Cargando directorio...</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {users.map((u) => (
              <div key={u.email} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{u.nombre || u.email}</div>
                  <div className="text-[11px] text-slate-500 font-mono truncate">
                    {u.email} · {u.id_planta}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                    {u.rol}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(u.email);
                      setNombre(u.nombre || '');
                      setRol(u.rol);
                      setIdPlanta(u.id_planta || 'GLOBAL');
                    }}
                    className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                  >
                    Editar
                  </button>
                  {repositories.admin.deleteUser && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`¿Eliminar a ${u.email}?`)) return;
                        const res = await repositories.admin.deleteUser!(u.email);
                        if (res?.success) {
                          toast.success('Usuario eliminado');
                          await loadUsers();
                        }
                      }}
                      className="px-2 py-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export const AuditTrailPanel: React.FC = () => {
  const { repositories } = useEnterpriseContext();
  const [logs, setLogs] = useState<AuditTrailEntryDto[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await repositories.admin.getAuditTrail?.();
      if (res?.success) setLogs(res.logs || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const visible = logs.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [l.modulo, l.accion, l.usuario, l.detalle].some((f) => String(f || '').toLowerCase().includes(q));
  });

  return (
    <Card className="overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-slate-800">Bitácora Inmutable ISO / Audit Trail ({visible.length})</div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar módulo, usuario o acción..."
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
          />
          <button type="button" onClick={load} className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer">
            Refrescar
          </button>
        </div>
      </div>
      {loading ? (
        <div className="p-5 text-xs text-slate-500">Cargando bitácora...</div>
      ) : visible.length === 0 ? (
        <div className="p-6 text-xs text-slate-500 text-center">Sin eventos registrados.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-white">
              <tr>
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2">Módulo</th>
                <th className="px-3 py-2">Acción</th>
                <th className="px-3 py-2">Usuario</th>
                <th className="px-3 py-2">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
              {visible.map((ev) => (
                <tr key={ev.id_evento} className="hover:bg-slate-50">
                  <td className="px-3 py-2 whitespace-nowrap">{String(ev.fecha).slice(0, 19).replace('T', ' ')}</td>
                  <td className="px-3 py-2 font-bold">{ev.modulo}</td>
                  <td className="px-3 py-2">{ev.accion}</td>
                  <td className="px-3 py-2">{ev.usuario}</td>
                  <td className="px-3 py-2">{ev.detalle}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};

export const BrandingIdentityPanel: React.FC = () => {
  const { repositories, brandColor, setBrandColor, themeMode, setThemeMode, revalidateWorkspace } = useEnterpriseContext();
  const [companyName, setCompanyName] = useState('Plexus EPA Operations');
  const [color, setColor] = useState(brandColor || '#1e40af');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    repositories.admin.getBranding().then((res) => {
      if (res?.success && res.theme) {
        if (res.theme.nombre_empresa) setCompanyName(res.theme.nombre_empresa);
        if (res.theme.color_primario || res.theme.primario) setColor(res.theme.color_primario || res.theme.primario || '#1e40af');
      }
    }).catch(() => {});
  }, [repositories]);

  const presets = ['#1e40af', '#0f766e', '#047857', '#b91c1c', '#4338ca', '#1e293b'];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await repositories.admin.saveBranding({
        nombre_empresa: companyName.trim(),
        primario: color,
        color_primario: color,
        ui: { color_primario: color, theme_mode: themeMode },
      });
      if (res?.success) {
        setBrandColor(color);
        toast.success('Identidad White-Label guardada');
        await revalidateWorkspace({ forceRefresh: true });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-5 max-w-2xl space-y-4">
      <div>
        <h3 className="text-sm font-bold text-slate-900">Identidad Corporativa &amp; Tema (White-Label)</h3>
        <p className="text-xs text-slate-500">Personaliza tokens de marca, color primario y modo visual sin recargar.</p>
      </div>
      <form onSubmit={handleSave} className="space-y-4 text-xs">
        <div>
          <label className="block font-bold text-slate-700 mb-1">Nombre de Organización / Portal</label>
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
          />
        </div>
        <div className="space-y-2">
          <label className="block font-bold text-slate-700">Color Primario Corporativo</label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="color"
              value={color}
              onChange={(e) => {
                setColor(e.target.value);
                setBrandColor(e.target.value);
              }}
              className="w-12 h-9 rounded-lg border border-slate-300 p-0.5 cursor-pointer"
            />
            {presets.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => {
                  setColor(hex);
                  setBrandColor(hex);
                }}
                className="w-7 h-7 rounded-full border-2 border-white shadow cursor-pointer"
                style={{ backgroundColor: hex }}
                title={hex}
              />
            ))}
            <span className="font-mono text-slate-600">{color}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-700">Modo de Interfaz:</span>
          {(['light', 'dark'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setThemeMode(mode)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                themeMode === mode ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              {mode === 'light' ? 'Claro (Industrial)' : 'Oscuro'}
            </button>
          ))}
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Guardar Identidad y Tema'}
        </button>
      </form>
    </Card>
  );
};

export const AiSecurityVaultPanel: React.FC = () => {
  const { repositories } = useEnterpriseContext();
  const [apiStatus, setApiStatus] = useState<AiApiConfigResponse | null>(null);
  const [govPolicy, setGovPolicy] = useState<TenantAiGovernancePolicyDto | null>(null);
  const [byomRawKey, setByomRawKey] = useState('');
  const [savingGov, setSavingGov] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState<AiLogEntryDto[]>([]);
  const [stats, setStats] = useState<{ total: number; knowledgeGaps: number; positivos: number; neutrales: number; frustrados: number } | null>(null);

  const loadAll = async () => {
    const [cfg, ana, gov] = await Promise.all([
      repositories.admin.getAiApiConfig?.().catch(() => null),
      repositories.admin.getCopilotAnalytics?.().catch(() => null),
      repositories.admin.getTenantAiGovernance?.().catch(() => null),
    ]);
    if (cfg?.success) setApiStatus(cfg);
    if (ana?.success) {
      setLogs(ana.logs || []);
      setStats(ana.stats || null);
    }
    if (gov?.success && gov.policy) {
      setGovPolicy(gov.policy);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveGovernance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!govPolicy || !repositories.admin.saveTenantAiGovernance) return;
    setSavingGov(true);
    try {
      const res = await repositories.admin.saveTenantAiGovernance({
        copilot_enabled: govPolicy.copilot_enabled,
        allowed_roles: govPolicy.allowed_roles,
        operational_tone: govPolicy.operational_tone,
        strict_sop_only_mode: govPolicy.strict_sop_only_mode,
        byom_enabled: govPolicy.byom_enabled,
        byom_provider_type: govPolicy.byom_provider_type,
        byom_endpoint_url: govPolicy.byom_endpoint_url,
        byom_model_id: govPolicy.byom_model_id,
        byom_api_key_raw: byomRawKey.trim() || undefined,
      });
      if (res?.success && res.policy) {
        setGovPolicy(res.policy);
        setByomRawKey('');
        toast.success('Gobernanza IA (Capa Cliente + BYOM) guardada', {
          description: res.policy.byom_enabled
            ? `Enrutamiento BYOM activo hacia ${res.policy.byom_provider_type} (${res.policy.byom_model_id}).`
            : 'Usando motor Multi-Modelo gestionado por la plataforma bajo FORCE RLS.',
        });
      } else {
        toast.error(res?.error || 'No se pudo guardar la configuración IA.');
      }
    } finally {
      setSavingGov(false);
    }
  };

  const toggleAllowedRole = (role: TenantPlaneRole) => {
    if (!govPolicy) return;
    const exists = govPolicy.allowed_roles.includes(role);
    const nextRoles = exists
      ? govPolicy.allowed_roles.filter((r) => r !== role)
      : [...govPolicy.allowed_roles, role];
    setGovPolicy({
      ...govPolicy,
      allowed_roles: nextRoles.length > 0 ? nextRoles : ['CLIENT_ADMIN'],
    });
  };

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !repositories.admin.saveAiApiConfig) return;
    setSaving(true);
    try {
      const res = await repositories.admin.saveAiApiConfig(newKey.trim());
      if (res?.success) {
        toast.success('API Key de bóveda local actualizada', {
          description: 'El Copiloto IA ahora usará inferencia en vivo con grounding S20.20.',
        });
        setNewKey('');
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {govPolicy && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Gobernanza IA Corporativa — Capa Cliente &amp; BYOM (Bring Your Own Model)
              </h3>
              <p className="text-xs text-slate-500">
                Controla qué roles usan el Copiloto, el tono operativo y opcionalmente conecta tu propio endpoint corporativo HTTPS. El motor gestionado y las cuotas globales (Capa 1) son gobernados en el Control Plane.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold shrink-0">
              {govPolicy.byom_enabled ? `BYOM: ${govPolicy.byom_provider_type}` : 'Motor Gestionado SaaS'}
            </span>
          </div>

          <form onSubmit={handleSaveGovernance} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <div className="font-bold text-slate-900">Habilitar Copiloto IA en este Tenant</div>
                    <div className="text-[11px] text-slate-500">Interruptor maestro de visibilidad para todas las plantas.</div>
                  </div>
                  <Switch
                    checked={govPolicy.copilot_enabled}
                    onChange={(next) => setGovPolicy({ ...govPolicy, copilot_enabled: next })}
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Roles del Cliente Autorizados</label>
                  <div className="grid grid-cols-2 gap-2">
                    {ASSIGNABLE_ROLES.map((r) => {
                      const active = govPolicy.allowed_roles.includes(r);
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => toggleAllowedRole(r)}
                          className={`px-3 py-2 rounded-lg border text-left font-mono text-[11px] font-bold cursor-pointer transition ${
                            active
                              ? 'bg-[var(--token-brand-tint)] border-[var(--token-brand-primary)] text-[var(--token-brand-primary)]'
                              : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                          }`}
                        >
                          {active ? '✓ ' : '○ '}
                          {r}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tono Operativo del Copiloto</label>
                  <EnterpriseSelect
                    searchable={false}
                    value={govPolicy.operational_tone}
                    onChange={(v) =>
                      setGovPolicy({ ...govPolicy, operational_tone: v as TenantAiOperationalTone })
                    }
                    options={[
                      { value: 'TECNICO_AUDITOR', label: 'Técnico Auditor (ANSI/ESD S20.20)' },
                      { value: 'OPERATIVO_CONCISO', label: 'Operativo Conciso (Acción en Piso)' },
                      { value: 'DIDACTICO_PISO', label: 'Didáctico Piso (Entrenamiento de Auditores)' },
                    ]}
                  />
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <div className="font-bold text-slate-900">Modo Estricto Solo SOPs Internos (Nivel 1)</div>
                    <div className="text-[11px] text-slate-500">
                      Restringe respuestas cuando no exista un procedimiento N1 indexado para tu empresa.
                    </div>
                  </div>
                  <Switch
                    checked={govPolicy.strict_sop_only_mode}
                    onChange={(next) => setGovPolicy({ ...govPolicy, strict_sop_only_mode: next })}
                  />
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900">BYOM — Conectar Endpoint / Modelo Propio</div>
                    <div className="text-[11px] text-slate-500">
                      Usa tu propia instancia (Azure OpenAI, Bedrock, Gemini, OpenAI, Anthropic o vLLM privado HTTPS).
                    </div>
                  </div>
                  <Switch
                    checked={govPolicy.byom_enabled}
                    onChange={(next) => setGovPolicy({ ...govPolicy, byom_enabled: next })}
                  />
                </div>

                <div className={govPolicy.byom_enabled ? 'space-y-3' : 'space-y-3 opacity-50 pointer-events-none'}>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Proveedor BYOM</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={govPolicy.byom_provider_type || ''}
                      placeholder="Selecciona proveedor..."
                      onChange={(v) =>
                        setGovPolicy({
                          ...govPolicy,
                          byom_provider_type: (v || null) as AiModelProviderType | null,
                        })
                      }
                      options={AI_PROVIDER_CATALOG.map((p) => ({
                        value: p.provider,
                        label: p.label,
                        meta: p.requiresEndpointUrl ? 'Requiere URL HTTPS' : 'API Gestionada',
                      }))}
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Identificador de Modelo (model_id)</label>
                    <input
                      type="text"
                      value={govPolicy.byom_model_id || ''}
                      onChange={(e) => setGovPolicy({ ...govPolicy, byom_model_id: e.target.value })}
                      placeholder="Ej. deployment-esd-prod / modelo vigente de tu proveedor"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Endpoint URL Privado (HTTPS · Anti-SSRF)</label>
                    <input
                      type="url"
                      value={govPolicy.byom_endpoint_url || ''}
                      onChange={(e) => setGovPolicy({ ...govPolicy, byom_endpoint_url: e.target.value })}
                      placeholder="https://mi-empresa.openai.azure.com/openai/deployments/..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Credencial API BYOM (cifrada KMS · nunca se retorna en texto plano)
                    </label>
                    <input
                      type="password"
                      value={byomRawKey}
                      onChange={(e) => setByomRawKey(e.target.value)}
                      placeholder={
                        govPolicy.byom_has_api_key
                          ? `Configurada (${govPolicy.byom_api_key_masked}) — escribe para rotar`
                          : 'Pega aquí tu API Key o Bearer Token'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingGov}
                className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {savingGov ? 'Guardando Gobernanza IA...' : 'Guardar Gobernanza IA & BYOM'}
              </button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-6 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Bóveda API Key Local (Fallback Demo)</h3>
            <p className="text-xs text-slate-500">
              Conecta una llave de inferencia local si operas en modo simulador offline. Sin llave, opera el motor determinístico S20.20.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs flex items-center justify-between">
            <span>Estado actual:</span>
            <span className={`font-mono font-bold ${apiStatus?.hasKey ? 'text-emerald-700' : 'text-amber-700'}`}>
              {apiStatus?.hasKey ? `Activa (${apiStatus.maskedKey} · ${apiStatus.source})` : 'Sin API Key (Modo Local S20.20)'}
            </span>
          </div>
          <form onSubmit={handleSaveKey} className="flex gap-2">
            <input
              type="password"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="API Key..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={saving || !newKey.trim()}
              className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? '...' : 'Guardar Key'}
            </button>
          </form>
        </Card>

        <Card className="lg:col-span-6 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Analítica y Sentimiento del Copiloto</h3>
            <button type="button" onClick={loadAll} className="text-xs font-semibold text-[var(--token-brand-primary)] hover:underline cursor-pointer">
              Actualizar
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-lg font-extrabold text-slate-900">{stats?.total ?? logs.length}</div>
              <div className="text-[10px] text-slate-500">Consultas</div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
              <div className="text-lg font-extrabold text-emerald-700">{stats?.positivos ?? 0}</div>
              <div className="text-[10px] text-emerald-700">Positivo</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-2.5">
              <div className="text-lg font-extrabold text-slate-700">{stats?.neutrales ?? 0}</div>
              <div className="text-[10px] text-slate-500">Neutral</div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5">
              <div className="text-lg font-extrabold text-amber-700">{stats?.knowledgeGaps ?? 0}</div>
              <div className="text-[10px] text-amber-700">Knowledge Gaps</div>
            </div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
          Historial de Conversaciones IA (DB_IA_Logs · últimos {logs.length})
        </div>
        {logs.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 text-center">
            Aún no hay consultas registradas. Abre el botón <strong>Copiloto IA</strong> en la barra superior para probarlo.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.map((l) => (
              <div key={l.id} className="px-4 py-3 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{l.pregunta}</span>
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{l.modulo}</span>
                    <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700">{l.tags}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">{l.sentimiento}</span>
                  </div>
                </div>
                <p className="text-slate-600 line-clamp-2">{l.respuesta}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

const IANA_TIMEZONES = [
  'America/Mexico_City',
  'America/Monterrey',
  'America/Tijuana',
  'America/Merida',
  'America/Chihuahua',
  'America/Cancun',
  'America/Chicago',
  'America/New_York',
  'America/Los_Angeles',
  'America/Bogota',
  'Europe/Madrid',
];

const WEEKDAYS_SHORT = [
  { id: 1, label: 'Lun' },
  { id: 2, label: 'Mar' },
  { id: 3, label: 'Mié' },
  { id: 4, label: 'Jue' },
  { id: 5, label: 'Vie' },
  { id: 6, label: 'Sáb' },
  { id: 0, label: 'Dom' },
];

export const PlantShiftsPanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  onShiftsChanged?: () => Promise<void> | void;
}> = ({ plants, onShiftsChanged }) => {
  const { repositories } = useEnterpriseContext();
  const [selectedPlantId, setSelectedPlantId] = useState<string>(plants[0]?.id_planta || 'PLT-AZT-01');
  const [timezoneIana, setTimezoneIana] = useState<string>(
    plants[0]?.timezone_iana || 'America/Mexico_City'
  );
  const [shifts, setShifts] = useState<PlantShiftDto[]>([]);
  const [orgNodes, setOrgNodes] = useState<OrgHierarchyNodeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string>('');
  const [codigo, setCodigo] = useState<string>('T1');
  const [nombre, setNombre] = useState<string>('Matutino');
  const [idAreaONodo, setIdAreaONodo] = useState<string>('');
  const [responsableNombre, setResponsableNombre] = useState<string>('');
  const [responsableEmail, setResponsableEmail] = useState<string>('');
  const [responsableTelefono, setResponsableTelefono] = useState<string>('');
  const [responsableExtension, setResponsableExtension] = useState<string>('');
  const [horaInicio, setHoraInicio] = useState<string>('06:00');
  const [horaFin, setHoraFin] = useState<string>('14:00');
  const [dias, setDias] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [orden, setOrden] = useState<number>(1);
  const [activo, setActivo] = useState<boolean>(true);

  const loadShifts = async (plantId: string) => {
    setLoading(true);
    try {
      const [res, orgRes] = await Promise.all([
        repositories.admin.getPlantShifts?.(plantId),
        repositories.admin.getOrgHierarchyAndSequences?.(),
      ]);
      if (res?.success) setShifts(res.turnos || []);
      if (orgRes?.success) setOrgNodes(orgRes.nodes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const pl = plants.find((p) => p.id_planta === selectedPlantId);
    if (pl?.timezone_iana) setTimezoneIana(pl.timezone_iana);
    loadShifts(selectedPlantId);
  }, [selectedPlantId, plants]);

  const crossesMidnight = horaFin <= horaInicio;

  const resetForm = () => {
    setEditingId('');
    const nextNum = shifts.length + 1;
    setCodigo(`T${nextNum}`);
    setNombre(`Turno ${nextNum}`);
    setIdAreaONodo('');
    setResponsableNombre('');
    setResponsableEmail('');
    setResponsableTelefono('');
    setResponsableExtension('');
    setHoraInicio('06:00');
    setHoraFin('14:00');
    setDias([1, 2, 3, 4, 5, 6]);
    setOrden(nextNum);
    setActivo(true);
  };

  const handleEditShift = (sh: PlantShiftDto) => {
    setEditingId(sh.id_turno);
    setCodigo(sh.codigo_turno);
    setNombre(sh.nombre_turno);
    setIdAreaONodo(sh.id_area_o_nodo || '');
    setResponsableNombre(sh.responsable_nombre || '');
    setResponsableEmail(sh.responsable_email || '');
    setResponsableTelefono(sh.responsable_telefono || '');
    setResponsableExtension(sh.responsable_extension || '');
    setHoraInicio(sh.hora_inicio);
    setHoraFin(sh.hora_fin);
    setDias(sh.dias_operacion?.length ? sh.dias_operacion : [1, 2, 3, 4, 5, 6]);
    setOrden(sh.orden ?? 1);
    setActivo(sh.activo !== false);
  };

  const toggleDay = (dayId: number) => {
    setDias((prev) => (prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]));
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigo.trim() || !nombre.trim()) return;
    setSaving(true);
    try {
      const res = await repositories.admin.savePlantShift?.({
        id_turno: editingId,
        id_planta: selectedPlantId,
        id_area_o_nodo: idAreaONodo || null,
        codigo_turno: codigo.trim().toUpperCase(),
        nombre_turno: nombre.trim(),
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        cruza_medianoche: crossesMidnight,
        dias_operacion: dias.length > 0 ? dias : [1, 2, 3, 4, 5],
        responsable_nombre: responsableNombre.trim() || null,
        responsable_email: responsableEmail.trim() || null,
        responsable_telefono: responsableTelefono.trim() || null,
        responsable_extension: responsableExtension.trim() || null,
        orden,
        activo,
        timezone_iana: timezoneIana,
      });
      if (res?.success) {
        toast.success(res.message || 'Turno operativo guardado');
        resetForm();
        await loadShifts(selectedPlantId);
        await onShiftsChanged?.();
      } else {
        toast.error(res?.error || 'No se pudo guardar el turno');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteShift = async (idTurno: string) => {
    if (!window.confirm(`¿Eliminar el turno ${idTurno}?`)) return;
    const res = await repositories.admin.deletePlantShift?.(idTurno);
    if (res?.success) {
      toast.success('Turno eliminado');
      await loadShifts(selectedPlantId);
      await onShiftsChanged?.();
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Turnos Operativos y Zona Horaria por Planta</h3>
          <p className="text-xs text-slate-500">
            Alimenta dinámicamente el cálculo de turno en Kiosco, las auditorías de inicio de turno, Piso en Vivo y el Heatmap BI.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="min-w-[200px]">
            <EnterpriseSelect
              value={selectedPlantId}
              onChange={(v) => setSelectedPlantId(v)}
              options={plants.map((pl) => ({ value: pl.id_planta, label: pl.nombre_planta, meta: pl.id_planta }))}
            />
          </div>
          <div className="min-w-[210px]">
            <EnterpriseSelect
              value={timezoneIana}
              onChange={(v) => setTimezoneIana(v)}
              searchable
              ariaLabel="Zona horaria IANA de la planta"
              options={IANA_TIMEZONES.map((tz) => ({ value: tz, label: tz }))}
            />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900">
              {editingId ? `Editando Turno (${codigo})` : 'Agregar Nuevo Turno'}
            </h4>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Cancelar edición
              </button>
            )}
          </div>
          <form onSubmit={handleSaveShift} className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Código *</label>
                <input
                  type="text"
                  required
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                  placeholder="T1"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono font-bold uppercase"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Nombre del Turno *</label>
                <input
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Matutino, Mixto, Nocturno"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Hora Inicio *</label>
                <input
                  type="time"
                  required
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Hora Fin *</label>
                <input
                  type="time"
                  required
                  value={horaFin}
                  onChange={(e) => setHoraFin(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Orden</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={orden}
                  onChange={(e) => setOrden(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
            </div>

            {crossesMidnight && (
              <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-[11px] font-semibold text-indigo-800">
                Turno nocturno detectado: cruza la medianoche ({horaInicio} → {horaFin} del día siguiente).
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-1.5">Días de Operación</label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS_SHORT.map((d) => {
                  const selected = dias.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => toggleDay(d.id)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer transition ${
                        selected
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Nodo / Área / Proyecto Vinculado (Opcional)</label>
              <EnterpriseSelect
                value={idAreaONodo}
                onChange={setIdAreaONodo}
                options={[
                  { value: '', label: 'Toda la Planta (Turno General)' },
                  ...orgNodes
                    .filter((n) => !n.id_planta_ref || n.id_planta_ref === selectedPlantId)
                    .map((n) => ({
                      value: n.node_id,
                      label: `N${n.level_depth} · ${n.nombre}`,
                      badge: n.codigo_unico,
                      meta: n.path_materialized,
                    })),
                ]}
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div className="font-bold text-slate-800 text-[11px]">
                Contacto del Responsable en Turno (Alertas Dirigidas)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Nombre Responsable</label>
                  <input
                    type="text"
                    value={responsableNombre}
                    onChange={(e) => setResponsableNombre(e.target.value)}
                    placeholder="Ej. Laura Torres"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Correo Corporativo</label>
                  <input
                    type="email"
                    value={responsableEmail}
                    onChange={(e) => setResponsableEmail(e.target.value)}
                    placeholder="responsable@empresa.com"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-600 mb-0.5">Celular / WhatsApp</label>
                  <input
                    type="tel"
                    value={responsableTelefono}
                    onChange={(e) => setResponsableTelefono(e.target.value)}
                    placeholder="+52 33 1450 2200"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-0.5">Extensión</label>
                  <input
                    type="text"
                    value={responsableExtension}
                    onChange={(e) => setResponsableExtension(e.target.value)}
                    placeholder="4101"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                  />
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={activo}
                onChange={(e) => setActivo(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Turno habilitado para operación y calendarización</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Guardando turno...' : editingId ? 'Actualizar Turno' : 'Guardar Turno Operativo'}
            </button>
          </form>
        </Card>

        <Card className="lg:col-span-7 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              Turnos Configurados ({shifts.length}) · {timezoneIana}
            </span>
          </div>
          {loading ? (
            <div className="p-6 text-xs text-slate-500">Cargando turnos...</div>
          ) : shifts.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 text-center">
              Sin turnos configurados para esta planta. Agrega al menos un turno a la izquierda.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {shifts.map((sh) => (
                <div key={sh.id_turno} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono font-extrabold text-[11px]">
                        {sh.codigo_turno}
                      </span>
                      <span className="font-bold text-slate-900">{sh.nombre_turno}</span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-mono font-semibold text-[11px]">
                        {sh.hora_inicio} – {sh.hora_fin}
                      </span>
                      {sh.cruza_medianoche && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                          Nocturno (+1d)
                        </span>
                      )}
                      {!sh.activo && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">
                          Inactivo
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Días:{' '}
                      {WEEKDAYS_SHORT.filter((d) => (sh.dias_operacion || []).includes(d.id))
                        .map((d) => d.label)
                        .join(', ') || 'Todos'}
                      {sh.id_area_o_nodo && (
                        <span className="ml-2 font-mono text-indigo-700 font-semibold">
                          · Nodo: {orgNodes.find((n) => n.node_id === sh.id_area_o_nodo)?.nombre || sh.id_area_o_nodo}
                        </span>
                      )}
                    </p>
                    {(sh.responsable_nombre || sh.responsable_email || sh.responsable_telefono) && (
                      <p className="text-[11px] text-slate-600 font-mono">
                        Resp: <strong>{sh.responsable_nombre || 'N/A'}</strong>
                        {sh.responsable_email ? ` · ${sh.responsable_email}` : ''}
                        {sh.responsable_telefono ? ` · Tel/WA: ${sh.responsable_telefono}` : ''}
                        {sh.responsable_extension ? ` ext. ${sh.responsable_extension}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditShift(sh)}
                      className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteShift(sh.id_turno)}
                      className="px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 font-bold text-rose-700 cursor-pointer"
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
    </div>
  );
};
