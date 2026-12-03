import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  DynamicWorkflowAutomationAction,
  DynamicWorkflowAutomationDto,
  DynamicWorkflowConditionOperator,
  DynamicWorkflowFieldDto,
  DynamicWorkflowFieldType,
  DynamicWorkflowModuleDto,
  DynamicWorkflowStateDto,
  PlatformModuleRegistryEntryDto,
  SaasTenantOnboardingAccountDto,
} from '../../core/types/domain';
import { Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from '../../shared/ui/EnterpriseSelect';
import {
  DYNAMIC_FIELD_TYPE_CATALOG,
  normalizeWorkflowSlug,
  resolveEffectiveModuleState,
  toBiDatasetKeyForWorkflow,
  validateDynamicWorkflowDefinition,
} from '../../../../src/domain/services/NoCodeOrchestratorService';

const PLAN_CODES = ['STARTER_EPA', 'PRO_MULTI_SITE', 'ENTERPRISE_AI'] as const;

const FIELD_TYPE_OPTIONS: EnterpriseSelectOption[] = DYNAMIC_FIELD_TYPE_CATALOG.map((f) => ({
  value: f.type,
  label: f.label,
  meta: f.description,
}));

const TARGET_PLANE_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'TENANT', label: 'Empresas Clientes ("Módulos Corporativos")' },
  { value: 'CONTROL', label: 'Centro Corporativo SaaS (Uso Interno)' },
];

const ROLE_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'ANY', label: 'Cualquier usuario autorizado' },
  { value: 'AUDITOR', label: 'Auditor de Piso' },
  { value: 'TECNICO_CAPA', label: 'Técnico de Mantenimiento / CAPA' },
  { value: 'SUPERVISOR', label: 'Supervisor de Planta' },
  { value: 'CLIENT_ADMIN', label: 'Administrador del Cliente' },
  { value: 'SAAS_OWNER', label: 'Dirección General SaaS' },
];

const TRIGGER_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'ON_CREATE', label: 'Al crear un registro nuevo' },
  { value: 'ON_STATE_CHANGE', label: 'Al cambiar a una etapa específica' },
  { value: 'ON_FIELD_THRESHOLD', label: 'Cuando un campo supera/cumple un umbral' },
];

const OPERATOR_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'GT', label: 'Mayor que (>)' },
  { value: 'LT', label: 'Menor que (<)' },
  { value: 'EQ', label: 'Igual a (=)' },
  { value: 'NEQ', label: 'Distinto de (≠)' },
  { value: 'CONTAINS', label: 'Contiene texto' },
];

const ACTION_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'CREATE_CAPA_TICKET', label: 'Crear Ticket CAPA automático' },
  { value: 'SEND_SHIFT_ALERT', label: 'Enviar Alerta al Turno / Responsable' },
  { value: 'NOTIFY_SALES_OPPORTUNITY', label: 'Notificar Oportunidad Comercial B2B' },
  { value: 'DISPATCH_WEBHOOK', label: 'Disparar Webhook Corporativo' },
  { value: 'CREATE_SUPPORT_TICKET', label: 'Registrar Aviso en Mesa de Soporte' },
];

const OVERRIDE_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'INHERIT', label: 'Heredar política del plan' },
  { value: 'FORCE_ON', label: 'Forzar Activo (Override)' },
  { value: 'FORCE_OFF', label: 'Forzar Pausado (Override)' },
];

const EMPTY_WORKFLOW_DRAFT: Omit<DynamicWorkflowModuleDto, 'workflow_module_id' | 'version_num'> = {
  slug: '',
  nombre_ejecutivo: '',
  descripcion: '',
  target_plane: 'TENANT',
  workspace_group: 'Módulos Corporativos',
  icon_name: 'layers',
  fields_schema_json: [
    { field_key: 'equipo_ref', label: 'Estación / Activo', field_type: 'ASSET_REF', required: true },
    { field_key: 'observaciones', label: 'Detalle Operativo', field_type: 'TEXTAREA', required: false },
  ],
  workflow_states_json: [
    { state_key: 'ABIERTO', label: 'Abierto', responsible_role: 'ANY', allowed_transitions: ['EN_REVISION'] },
    { state_key: 'EN_REVISION', label: 'En Revisión', responsible_role: 'SUPERVISOR', allowed_transitions: ['CERRADO'] },
    { state_key: 'CERRADO', label: 'Cerrado', responsible_role: 'CLIENT_ADMIN', allowed_transitions: [], is_final: true },
  ],
  automation_rules_json: [],
  expose_in_bi_canvas: true,
  enabled_plans_json: ['PRO_MULTI_SITE', 'ENTERPRISE_AI'],
  activo: true,
};

/**
 * ============================================================================
 * 🧩 ORQUESTADOR DE MÓDULOS Y CONSTRUCTOR VISUAL NO-CODE (SPRINT B)
 * ============================================================================
 */
export const NoCodeOrchestratorStudioView: React.FC<{
  onRuntimeChanged?: () => void | Promise<void>;
}> = ({ onRuntimeChanged }) => {
  const { repositories } = useEnterpriseContext();
  const [subTab, setSubTab] = useState<'switches' | 'builder'>('switches');
  const [registry, setRegistry] = useState<PlatformModuleRegistryEntryDto[]>([]);
  const [dynamicModules, setDynamicModules] = useState<DynamicWorkflowModuleDto[]>([]);
  const [tenants, setTenants] = useState<SaasTenantOnboardingAccountDto[]>([]);
  const [selectedOverrideTenantId, setSelectedOverrideTenantId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Builder State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<DynamicWorkflowModuleDto, 'workflow_module_id' | 'version_num'>>(EMPTY_WORKFLOW_DRAFT);

  // Sub-forms para agregar campo, estado y regla
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<DynamicWorkflowFieldType>('TEXT');
  const [newFieldOptions, setNewFieldOptions] = useState('');
  const [newFieldRequired, setNewFieldRequired] = useState(true);

  const [newStateLabel, setNewStateLabel] = useState('');
  const [newStateRole, setNewStateRole] = useState('SUPERVISOR');
  const [newStateFinal, setNewStateFinal] = useState(false);

  const [newRuleTrigger, setNewRuleTrigger] = useState<DynamicWorkflowAutomationDto['trigger']>('ON_FIELD_THRESHOLD');
  const [newRuleField, setNewRuleField] = useState('');
  const [newRuleOp, setNewRuleOp] = useState<DynamicWorkflowConditionOperator>('GT');
  const [newRuleVal, setNewRuleVal] = useState('1e9');
  const [newRuleAction, setNewRuleAction] = useState<DynamicWorkflowAutomationAction>('CREATE_CAPA_TICKET');
  const [newRuleMsg, setNewRuleMsg] = useState('');

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const [rtRes, accRes] = await Promise.all([
        repositories.nocode.getRuntimeWorkspace(),
        repositories.executive.getOnboardingAccounts().catch(() => null),
      ]);
      if (rtRes?.success) {
        setRegistry(rtRes.registry || []);
        setDynamicModules(rtRes.dynamic_modules || []);
      }
      if (accRes?.success) {
        const list = accRes.accounts || [];
        setTenants(list);
        if (!selectedOverrideTenantId && list[0]) {
          setSelectedOverrideTenantId(list[0].tenant_id);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [repositories]);

  const tenantOptions = useMemo<EnterpriseSelectOption[]>(
    () => tenants.map((t) => ({ value: t.tenant_id, label: `${t.razon_social} (${t.plan_codigo})` })),
    [tenants]
  );

  const selectedTenantAccount = useMemo(
    () => tenants.find((t) => t.tenant_id === selectedOverrideTenantId) || null,
    [tenants, selectedOverrideTenantId]
  );

  const handleToggleGlobal = async (entry: PlatformModuleRegistryEntryDto, nextVal: boolean) => {
    const res = await repositories.nocode.saveModuleRegistryEntry({
      ...entry,
      enabled_global: nextVal,
    });
    if (res?.success) {
      toast.success(`Módulo "${entry.nombre_ejecutivo}" ${nextVal ? 'activado' : 'pausado'} globalmente`);
      await loadWorkspace();
      await onRuntimeChanged?.();
    } else {
      toast.error(res?.error || 'Error guardando interruptor global.');
    }
  };

  const handleTogglePlan = async (entry: PlatformModuleRegistryEntryDto, planCode: string, nextVal: boolean) => {
    const res = await repositories.nocode.saveModuleRegistryEntry({
      ...entry,
      plan_entitlements_json: { ...entry.plan_entitlements_json, [planCode]: nextVal },
    });
    if (res?.success) {
      toast.success(`Política de plan ${planCode} actualizada para "${entry.nombre_ejecutivo}"`);
      await loadWorkspace();
      await onRuntimeChanged?.();
    }
  };

  const handleToggleSubCapability = async (entry: PlatformModuleRegistryEntryDto, capKey: string, nextVal: boolean) => {
    const res = await repositories.nocode.saveModuleRegistryEntry({
      ...entry,
      sub_capabilities_json: { ...entry.sub_capabilities_json, [capKey]: nextVal },
    });
    if (res?.success) {
      toast.success(`Sub-función "${capKey}" actualizada`);
      await loadWorkspace();
      await onRuntimeChanged?.();
    }
  };

  const handleTenantOverrideChange = async (moduleKey: string, mode: string) => {
    if (!selectedOverrideTenantId) return;
    const enabled = mode === 'FORCE_ON' ? true : mode === 'FORCE_OFF' ? false : null;
    const res = await repositories.nocode.setModuleTenantOverride({
      module_key: moduleKey,
      tenant_id: selectedOverrideTenantId,
      enabled,
    });
    if (res?.success) {
      toast.success('Override por empresa aplicado en tiempo real');
      await loadWorkspace();
      await onRuntimeChanged?.();
    } else {
      toast.error(res?.error || 'Error aplicando override.');
    }
  };

  const handleSelectModuleToEdit = (mod: DynamicWorkflowModuleDto) => {
    setEditingId(mod.workflow_module_id);
    setDraft({
      slug: mod.slug,
      nombre_ejecutivo: mod.nombre_ejecutivo,
      descripcion: mod.descripcion,
      target_plane: mod.target_plane,
      workspace_group: mod.workspace_group,
      icon_name: mod.icon_name,
      fields_schema_json: [...mod.fields_schema_json],
      workflow_states_json: [...mod.workflow_states_json],
      automation_rules_json: [...mod.automation_rules_json],
      expose_in_bi_canvas: mod.expose_in_bi_canvas,
      enabled_plans_json: [...mod.enabled_plans_json],
      activo: mod.activo,
    });
  };

  const handleStartNewModule = () => {
    setEditingId(null);
    setDraft({ ...EMPTY_WORKFLOW_DRAFT, fields_schema_json: [...EMPTY_WORKFLOW_DRAFT.fields_schema_json], workflow_states_json: [...EMPTY_WORKFLOW_DRAFT.workflow_states_json], automation_rules_json: [] });
  };

  const handleAddField = () => {
    const label = newFieldLabel.trim();
    if (!label) return;
    const key = normalizeWorkflowSlug(label);
    const nextField: DynamicWorkflowFieldDto = {
      field_key: key,
      label,
      field_type: newFieldType,
      required: newFieldRequired,
      options:
        newFieldType === 'SELECT'
          ? newFieldOptions
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
    };
    setDraft((prev) => ({
      ...prev,
      fields_schema_json: [...prev.fields_schema_json.filter((f) => f.field_key !== key), nextField],
    }));
    setNewFieldLabel('');
    setNewFieldOptions('');
  };

  const handleAddState = () => {
    const label = newStateLabel.trim();
    if (!label) return;
    const key = normalizeWorkflowSlug(label).toUpperCase();
    const nextState: DynamicWorkflowStateDto = {
      state_key: key,
      label,
      responsible_role: newStateRole,
      allowed_transitions: [],
      is_final: newStateFinal,
    };
    setDraft((prev) => {
      const updatedPrev = prev.workflow_states_json.map((st, idx) =>
        idx === prev.workflow_states_json.length - 1 && !st.is_final
          ? { ...st, allowed_transitions: Array.from(new Set([...(st.allowed_transitions || []), key])) }
          : st
      );
      return {
        ...prev,
        workflow_states_json: [...updatedPrev.filter((s) => s.state_key !== key), nextState],
      };
    });
    setNewStateLabel('');
    setNewStateFinal(false);
  };

  const handleAddRule = () => {
    const msg = newRuleMsg.trim() || `Acción ${newRuleAction} ejecutada automáticamente`;
    const rule: DynamicWorkflowAutomationDto = {
      rule_id: `RULE-${Date.now().toString(36).toUpperCase()}`,
      trigger: newRuleTrigger,
      condition_field: newRuleTrigger === 'ON_FIELD_THRESHOLD' ? newRuleField || draft.fields_schema_json[0]?.field_key : undefined,
      condition_operator: newRuleTrigger === 'ON_FIELD_THRESHOLD' ? newRuleOp : undefined,
      condition_value: newRuleTrigger === 'ON_CREATE' ? undefined : newRuleVal.trim(),
      action: newRuleAction,
      action_message: msg,
    };
    setDraft((prev) => ({
      ...prev,
      automation_rules_json: [...prev.automation_rules_json, rule],
    }));
    setNewRuleMsg('');
  };

  const handlePublishModule = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = normalizeWorkflowSlug(draft.slug || draft.nombre_ejecutivo);
    const payload: Partial<DynamicWorkflowModuleDto> = {
      ...draft,
      workflow_module_id: editingId || undefined,
      slug,
      workspace_group: draft.target_plane === 'CONTROL' ? 'Administración Maestra' : 'Módulos Corporativos',
    };
    const check = validateDynamicWorkflowDefinition(payload);
    if (!check.valid) {
      toast.error(check.errors[0]);
      return;
    }

    setSaving(true);
    try {
      const res = await repositories.nocode.saveDynamicWorkflowModule(payload);
      if (res?.success && res.module) {
        toast.success(`Módulo "${res.module.nombre_ejecutivo}" publicado en vivo (v${res.module.version_num})`);
        setEditingId(res.module.workflow_module_id);
        await loadWorkspace();
        await onRuntimeChanged?.();
      } else {
        toast.error(res?.error || 'No se pudo publicar el módulo.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteModule = async (mod: DynamicWorkflowModuleDto) => {
    const res = await repositories.nocode.deleteDynamicWorkflowModule(mod.workflow_module_id);
    if (res?.success) {
      toast.success(`Módulo "${mod.nombre_ejecutivo}" eliminado`);
      if (editingId === mod.workflow_module_id) handleStartNewModule();
      await loadWorkspace();
      await onRuntimeChanged?.();
    }
  };

  const draftFieldOptions = useMemo<EnterpriseSelectOption[]>(
    () => draft.fields_schema_json.map((f) => ({ value: f.field_key, label: `${f.label} (${f.field_key})` })),
    [draft.fields_schema_json]
  );

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Orquestador de Módulos y Flujos Sin Código</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Enciende o pausa módulos con precedencia en cascada (Empresa &gt; Plan &gt; Global) y ensambla nuevos procesos operativos listos para ejecutarse sin desplegar código.
          </p>
        </div>
        <div className="flex gap-1.5 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('switches')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              subTab === 'switches' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
            }`}
          >
            Interruptores Maestros ({registry.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('builder')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
              subTab === 'builder' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
            }`}
          >
            Ensamblador Visual de Flujos ({dynamicModules.length})
          </button>
        </div>
      </Card>

      {loading ? (
        <Card className="p-6 text-xs text-slate-500">Cargando orquestador modular...</Card>
      ) : subTab === 'switches' ? (
        <div className="space-y-4">
          <Card className="p-4 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-slate-900">
                Precedencia en Cascada: Override por Empresa &gt; Política del Plan &gt; Interruptor Global
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Selecciona una empresa para inspeccionar su estado efectivo o aplicar una excepción individual sin afectar a otros clientes.
              </p>
            </div>
            <div className="w-[290px]">
              <EnterpriseSelect
                value={selectedOverrideTenantId}
                onChange={setSelectedOverrideTenantId}
                options={tenantOptions}
                size="sm"
                placeholder="Seleccionar empresa..."
              />
            </div>
          </Card>

          <div className="space-y-3">
            {registry.map((entry) => {
              const eff = resolveEffectiveModuleState(
                entry,
                selectedTenantAccount?.plan_codigo,
                selectedTenantAccount?.tenant_id
              );
              const rawOverride = selectedOverrideTenantId
                ? entry.tenant_overrides_json?.[selectedOverrideTenantId]
                : undefined;
              const overrideValue =
                rawOverride === true ? 'FORCE_ON' : rawOverride === false ? 'FORCE_OFF' : 'INHERIT';

              return (
                <Card key={entry.module_key} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-slate-900">{entry.nombre_ejecutivo}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                          {entry.plane_scope === 'CONTROL' ? 'Centro Corporativo' : 'Empresas Clientes'} · {entry.workspace_group}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            eff.enabled
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          Efectivo: {eff.enabled ? 'ACTIVO' : 'PAUSADO'} ({eff.source})
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{entry.descripcion}</p>
                    </div>

                    <div className="flex items-center gap-4 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-700">Global</span>
                        <Switch
                          checked={entry.enabled_global}
                          onChange={(next) => handleToggleGlobal(entry, next)}
                        />
                      </div>

                      {selectedOverrideTenantId && (
                        <div className="w-[205px]">
                          <EnterpriseSelect
                            value={overrideValue}
                            onChange={(v) => handleTenantOverrideChange(entry.module_key, v)}
                            options={OVERRIDE_OPTIONS}
                            size="xs"
                            searchable={false}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500">Política por Plan:</span>
                      {PLAN_CODES.map((planCode) => {
                        const on = entry.plan_entitlements_json?.[planCode] !== false;
                        return (
                          <button
                            key={planCode}
                            type="button"
                            onClick={() => handleTogglePlan(entry, planCode, !on)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer transition ${
                              on
                                ? 'bg-sky-50 text-sky-800 border-sky-200'
                                : 'bg-white text-slate-400 border-slate-200 line-through'
                            }`}
                          >
                            {planCode}
                          </button>
                        );
                      })}
                    </div>

                    {Object.keys(entry.sub_capabilities_json || {}).length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500">Sub-funciones:</span>
                        {Object.entries(entry.sub_capabilities_json || {}).map(([capKey, capVal]) => (
                          <button
                            key={capKey}
                            type="button"
                            onClick={() => handleToggleSubCapability(entry, capKey, !capVal)}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                              capVal
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-50 text-slate-400 border-slate-200'
                            }`}
                          >
                            {capVal ? '✓ ' : '✕ '}
                            {capKey.replace(/_/g, ' ')}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Lista de Módulos Dinámicos */}
          <Card className="p-4 lg:col-span-4 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">Módulos Ensamblados</h3>
              <button
                type="button"
                onClick={handleStartNewModule}
                className="px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-bold cursor-pointer hover:bg-slate-800"
              >
                + Nuevo Módulo
              </button>
            </div>
            <div className="space-y-2">
              {dynamicModules.map((mod) => (
                <div
                  key={mod.workflow_module_id}
                  onClick={() => handleSelectModuleToEdit(mod)}
                  className={`p-3 rounded-xl border cursor-pointer transition space-y-1 ${
                    editingId === mod.workflow_module_id
                      ? 'border-sky-500 bg-sky-50/50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900">{mod.nombre_ejecutivo}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-600">
                      v{mod.version_num}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {mod.target_plane === 'TENANT' ? 'Módulos Corporativos' : 'Centro Corporativo'} ·{' '}
                    {mod.fields_schema_json.length} campos · {mod.workflow_states_json.length} etapas
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-semibold text-emerald-700">
                      {mod.expose_in_bi_canvas ? `BI 360°: ${toBiDatasetKeyForWorkflow(mod.slug)}` : 'Sin BI'}
                    </span>
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        handleDeleteModule(mod);
                      }}
                      className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Ensamblador Visual de 4 Secciones */}
          <Card className="p-4 lg:col-span-8">
            <form onSubmit={handlePublishModule} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {editingId ? `Editando: ${draft.nombre_ejecutivo}` : 'Ensamblar Nuevo Módulo No-Code'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Al publicar, los clientes con plan autorizado verán el módulo en vivo bajo &quot;Módulos Corporativos&quot;.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-sky-700 text-white text-xs font-bold hover:bg-sky-800 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Publicando...' : 'Publicar Módulo en Vivo'}
                </button>
              </div>

              {/* A. Identidad y Publicación */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Nombre Ejecutivo del Módulo *</label>
                  <input
                    value={draft.nombre_ejecutivo}
                    onChange={(e) => setDraft((p) => ({ ...p, nombre_ejecutivo: e.target.value, slug: editingId ? p.slug : normalizeWorkflowSlug(e.target.value) }))}
                    required
                    placeholder="Ej. Control de Cambio de Ingeniería (ECN)"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Destino de Publicación</label>
                  <EnterpriseSelect
                    value={draft.target_plane}
                    onChange={(v) => setDraft((p) => ({ ...p, target_plane: v as 'TENANT' | 'CONTROL' }))}
                    options={TARGET_PLANE_OPTIONS}
                    size="sm"
                    searchable={false}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Descripción para el Usuario Final</label>
                  <input
                    value={draft.descripcion}
                    onChange={(e) => setDraft((p) => ({ ...p, descripcion: e.target.value }))}
                    placeholder="Explica en una frase qué resuelve este flujo operativo..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div>
                    <div className="text-xs font-bold text-slate-800">Exponer en Analítica Ejecutiva 360° (BI Canvas)</div>
                    <div className="text-[10px] text-slate-500">
                      Fuente automática: {toBiDatasetKeyForWorkflow(draft.slug || draft.nombre_ejecutivo || 'nuevo')}
                    </div>
                  </div>
                  <Switch
                    checked={draft.expose_in_bi_canvas}
                    onChange={(v) => setDraft((p) => ({ ...p, expose_in_bi_canvas: v }))}
                  />
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-700">Planes Habilitados:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {PLAN_CODES.map((code) => {
                      const active = draft.enabled_plans_json.includes(code);
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              enabled_plans_json: active
                                ? p.enabled_plans_json.filter((x) => x !== code)
                                : [...p.enabled_plans_json, code],
                            }))
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                            active ? 'bg-sky-700 text-white border-sky-700' : 'bg-white text-slate-500 border-slate-200'
                          }`}
                        >
                          {code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* B. Campos Dinámicos */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                  1. Campos Dinámicos del Formulario ({draft.fields_schema_json.length})
                </h4>
                <div className="space-y-1.5">
                  {draft.fields_schema_json.map((f) => (
                    <div key={f.field_key} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <div>
                        <span className="font-bold text-slate-900">{f.label}</span>
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-600">
                          {f.field_type}
                        </span>
                        {f.required && <span className="ml-1.5 text-[10px] font-bold text-rose-600">*Obligatorio</span>}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            fields_schema_json: p.fields_schema_json.filter((x) => x.field_key !== f.field_key),
                          }))
                        }
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end bg-sky-50/40 p-2.5 rounded-lg border border-sky-100">
                  <div className="md:col-span-4">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Etiqueta del Campo</label>
                    <input
                      value={newFieldLabel}
                      onChange={(e) => setNewFieldLabel(e.target.value)}
                      placeholder="Ej. Lectura Post-Servicio (Ω)"
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Tipo de Campo</label>
                    <EnterpriseSelect
                      value={newFieldType}
                      onChange={(v) => setNewFieldType(v as DynamicWorkflowFieldType)}
                      options={FIELD_TYPE_OPTIONS}
                      size="xs"
                    />
                  </div>
                  {newFieldType === 'SELECT' ? (
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Opciones (coma)</label>
                      <input
                        value={newFieldOptions}
                        onChange={(e) => setNewFieldOptions(e.target.value)}
                        placeholder="Alta, Media, Baja"
                        className="w-full px-2 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                      />
                    </div>
                  ) : (
                    <div className="md:col-span-2 flex items-center gap-1.5 pb-1">
                      <Switch checked={newFieldRequired} onChange={setNewFieldRequired} />
                      <span className="text-[11px] font-semibold text-slate-700">Obligatorio</span>
                    </div>
                  )}
                  <div className="md:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddField}
                      className="w-full px-2.5 py-1.5 rounded-md bg-slate-900 text-white text-xs font-bold cursor-pointer hover:bg-slate-800"
                    >
                      + Campo
                    </button>
                  </div>
                </div>
              </div>

              {/* C. Máquina de Estados */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                  2. Máquina de Estados y Roles Responsables ({draft.workflow_states_json.length})
                </h4>
                <div className="flex flex-wrap gap-2">
                  {draft.workflow_states_json.map((st, idx) => (
                    <div key={st.state_key} className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs flex items-center gap-2">
                      <span className="font-extrabold text-slate-400">{idx + 1}.</span>
                      <div>
                        <div className="font-bold text-slate-900">
                          {st.label} {st.is_final && <span className="text-[10px] text-emerald-700">(Final)</span>}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Responsable: {st.responsible_role}
                          {st.allowed_transitions && st.allowed_transitions.length > 0 && (
                            <> → {st.allowed_transitions.join(', ')}</>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            workflow_states_json: p.workflow_states_json.filter((x) => x.state_key !== st.state_key),
                          }))
                        }
                        className="text-[10px] font-bold text-rose-600 cursor-pointer ml-1"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end bg-emerald-50/40 p-2.5 rounded-lg border border-emerald-100">
                  <div className="md:col-span-4">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Nombre de la Etapa</label>
                    <input
                      value={newStateLabel}
                      onChange={(e) => setNewStateLabel(e.target.value)}
                      placeholder="Ej. Aprobado por Ingeniería"
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Rol Responsable</label>
                    <EnterpriseSelect
                      value={newStateRole}
                      onChange={setNewStateRole}
                      options={ROLE_OPTIONS}
                      size="xs"
                      searchable={false}
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5 pb-1">
                    <Switch checked={newStateFinal} onChange={setNewStateFinal} />
                    <span className="text-[11px] font-semibold text-slate-700">Etapa Final</span>
                  </div>
                  <div className="md:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddState}
                      className="w-full px-2.5 py-1.5 rounded-md bg-emerald-700 text-white text-xs font-bold cursor-pointer hover:bg-emerald-800"
                    >
                      + Etapa
                    </button>
                  </div>
                </div>
              </div>

              {/* D. Reglas de Automatización */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                  3. Reglas de Automatización ({draft.automation_rules_json.length})
                </h4>
                {draft.automation_rules_json.map((r) => (
                  <div key={r.rule_id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-amber-50/50 border border-amber-200 text-xs">
                    <div>
                      <span className="font-extrabold text-amber-900">{r.trigger}</span>
                      {r.condition_field && (
                        <span className="ml-1.5 font-mono text-[11px] text-slate-700">
                          [{r.condition_field} {r.condition_operator || 'GT'} {r.condition_value}]
                        </span>
                      )}
                      {r.trigger === 'ON_STATE_CHANGE' && r.condition_value && (
                        <span className="ml-1.5 font-mono text-[11px] text-slate-700">→ {r.condition_value}</span>
                      )}
                      <span className="mx-1.5 text-slate-400">⇒</span>
                      <span className="font-bold text-slate-900">{r.action}</span>
                      <div className="text-[11px] text-slate-600">{r.action_message}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          automation_rules_json: p.automation_rules_json.filter((x) => x.rule_id !== r.rule_id),
                        }))
                      }
                      className="text-[11px] font-bold text-rose-600 cursor-pointer"
                    >
                      Quitar
                    </button>
                  </div>
                ))}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end bg-amber-50/30 p-2.5 rounded-lg border border-amber-100">
                  <div className="md:col-span-4">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Disparador</label>
                    <EnterpriseSelect
                      value={newRuleTrigger}
                      onChange={(v) => setNewRuleTrigger(v as DynamicWorkflowAutomationDto['trigger'])}
                      options={TRIGGER_OPTIONS}
                      size="xs"
                      searchable={false}
                    />
                  </div>
                  {newRuleTrigger === 'ON_FIELD_THRESHOLD' && (
                    <>
                      <div className="md:col-span-3">
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Campo</label>
                        <EnterpriseSelect
                          value={newRuleField || draftFieldOptions[0]?.value || ''}
                          onChange={setNewRuleField}
                          options={draftFieldOptions}
                          size="xs"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Condición</label>
                        <EnterpriseSelect
                          value={newRuleOp}
                          onChange={(v) => setNewRuleOp(v as DynamicWorkflowConditionOperator)}
                          options={OPERATOR_OPTIONS}
                          size="xs"
                          searchable={false}
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Valor / Umbral (ej. 1e9)</label>
                        <input
                          value={newRuleVal}
                          onChange={(e) => setNewRuleVal(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                        />
                      </div>
                    </>
                  )}
                  {newRuleTrigger === 'ON_STATE_CHANGE' && (
                    <div className="md:col-span-4">
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Etapa Destino (Clave)</label>
                      <input
                        value={newRuleVal}
                        onChange={(e) => setNewRuleVal(e.target.value)}
                        placeholder="Ej. RECHAZADO"
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                      />
                    </div>
                  )}
                  <div className="md:col-span-5">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Acción a Ejecutar</label>
                    <EnterpriseSelect
                      value={newRuleAction}
                      onChange={(v) => setNewRuleAction(v as DynamicWorkflowAutomationAction)}
                      options={ACTION_OPTIONS}
                      size="xs"
                      searchable={false}
                    />
                  </div>
                  <div className="md:col-span-5">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Mensaje de la Acción</label>
                    <input
                      value={newRuleMsg}
                      onChange={(e) => setNewRuleMsg(e.target.value)}
                      placeholder="Ej. Crear CAPA por lectura fuera de especificación"
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddRule}
                      className="w-full px-2.5 py-1.5 rounded-md bg-amber-600 text-white text-xs font-bold cursor-pointer hover:bg-amber-700"
                    >
                      + Regla
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};
