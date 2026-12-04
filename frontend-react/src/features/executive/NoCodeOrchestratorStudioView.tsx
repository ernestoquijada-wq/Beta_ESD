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
import { BrandIcon, Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from '../../shared/ui/EnterpriseSelect';
import { openRevisionLedgerDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';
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

type ExplorerSelection =
  | { kind: 'platform'; moduleKey: string }
  | { kind: 'workflow'; workflowId: string | null };

/**
 * ============================================================================
 * ORQUESTADOR DE MÓDULOS Y FLUJOS NO-CODE — AZURE SYNAPSE STUDIO (3 PANELES)
 * ============================================================================
 * Panel Izquierdo (3 cols): Explorador de Recursos (Módulos + Flujos No-Code)
 * Panel Central   (6 cols): Lienzo Interactivo (Cascada / Diagrama de Estados / Reglas)
 * Panel Derecho   (3 cols): Inspector de Propiedades en vivo + Publicación
 */
export const NoCodeOrchestratorStudioView: React.FC<{
  onRuntimeChanged?: () => void | Promise<void>;
}> = ({ onRuntimeChanged }) => {
  const { repositories } = useEnterpriseContext();
  const [registry, setRegistry] = useState<PlatformModuleRegistryEntryDto[]>([]);
  const [dynamicModules, setDynamicModules] = useState<DynamicWorkflowModuleDto[]>([]);
  const [tenants, setTenants] = useState<SaasTenantOnboardingAccountDto[]>([]);
  const [selectedOverrideTenantId, setSelectedOverrideTenantId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Synapse 3-Panel Selection State
  const [explorerQuery, setExplorerQuery] = useState('');
  const [selection, setSelection] = useState<ExplorerSelection>({ kind: 'platform', moduleKey: '' });
  const [selectedStateKey, setSelectedStateKey] = useState<string | null>(null);

  // Builder State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<DynamicWorkflowModuleDto, 'workflow_module_id' | 'version_num'>>(
    EMPTY_WORKFLOW_DRAFT
  );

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

  const hydrateDraftFromModule = (mod: DynamicWorkflowModuleDto) => {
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
    setSelectedStateKey(mod.workflow_states_json[0]?.state_key || null);
  };

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const [rtRes, accRes] = await Promise.all([
        repositories.nocode.getRuntimeWorkspace(),
        repositories.executive.getOnboardingAccounts().catch(() => null),
      ]);
      if (rtRes?.success) {
        const regList = rtRes.registry || [];
        const dynList = rtRes.dynamic_modules || [];
        setRegistry(regList);
        setDynamicModules(dynList);

        setSelection((prev) => {
          if (prev.kind === 'platform' && !prev.moduleKey && regList[0]) {
            return { kind: 'platform', moduleKey: regList[0].module_key };
          }
          return prev;
        });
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

  const filteredRegistry = useMemo(() => {
    const q = explorerQuery.trim().toLowerCase();
    if (!q) return registry;
    return registry.filter(
      (r) =>
        r.nombre_ejecutivo.toLowerCase().includes(q) ||
        r.module_key.toLowerCase().includes(q) ||
        r.workspace_group.toLowerCase().includes(q)
    );
  }, [registry, explorerQuery]);

  const filteredDynamicModules = useMemo(() => {
    const q = explorerQuery.trim().toLowerCase();
    if (!q) return dynamicModules;
    return dynamicModules.filter(
      (m) => m.nombre_ejecutivo.toLowerCase().includes(q) || m.slug.toLowerCase().includes(q)
    );
  }, [dynamicModules, explorerQuery]);

  const selectedPlatformModule = useMemo(() => {
    if (selection.kind !== 'platform') return null;
    return registry.find((r) => r.module_key === selection.moduleKey) || registry[0] || null;
  }, [registry, selection]);

  const selectedStage = useMemo(
    () => draft.workflow_states_json.find((st) => st.state_key === selectedStateKey) || null,
    [draft.workflow_states_json, selectedStateKey]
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

  const handleSelectWorkflow = (mod: DynamicWorkflowModuleDto) => {
    hydrateDraftFromModule(mod);
    setSelection({ kind: 'workflow', workflowId: mod.workflow_module_id });
  };

  const handleStartNewModule = () => {
    setEditingId(null);
    setDraft({
      ...EMPTY_WORKFLOW_DRAFT,
      fields_schema_json: [...EMPTY_WORKFLOW_DRAFT.fields_schema_json],
      workflow_states_json: [...EMPTY_WORKFLOW_DRAFT.workflow_states_json],
      automation_rules_json: [],
    });
    setSelectedStateKey(EMPTY_WORKFLOW_DRAFT.workflow_states_json[0]?.state_key || null);
    setSelection({ kind: 'workflow', workflowId: null });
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
    setSelectedStateKey(key);
    setNewStateLabel('');
    setNewStateFinal(false);
  };

  const handleUpdateSelectedStage = (patch: Partial<DynamicWorkflowStateDto>) => {
    if (!selectedStateKey) return;
    setDraft((prev) => ({
      ...prev,
      workflow_states_json: prev.workflow_states_json.map((st) =>
        st.state_key === selectedStateKey ? { ...st, ...patch } : st
      ),
    }));
  };

  const handleToggleStageTransition = (targetStateKey: string) => {
    if (!selectedStage) return;
    const existing = selectedStage.allowed_transitions || [];
    const next = existing.includes(targetStateKey)
      ? existing.filter((k) => k !== targetStateKey)
      : [...existing, targetStateKey];
    handleUpdateSelectedStage({ allowed_transitions: next });
  };

  const handleAddRule = () => {
    const msg = newRuleMsg.trim() || `Acción ${newRuleAction} ejecutada automáticamente`;
    const rule: DynamicWorkflowAutomationDto = {
      rule_id: `RULE-${Date.now().toString(36).toUpperCase()}`,
      trigger: newRuleTrigger,
      condition_field:
        newRuleTrigger === 'ON_FIELD_THRESHOLD' ? newRuleField || draft.fields_schema_json[0]?.field_key : undefined,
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

  const handlePublishModule = async (e?: React.FormEvent) => {
    e?.preventDefault();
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
        setSelection({ kind: 'workflow', workflowId: res.module.workflow_module_id });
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
      if (editingId === mod.workflow_module_id) {
        if (registry[0]) {
          setSelection({ kind: 'platform', moduleKey: registry[0].module_key });
        } else {
          handleStartNewModule();
        }
      }
      await loadWorkspace();
      await onRuntimeChanged?.();
    }
  };

  const draftFieldOptions = useMemo<EnterpriseSelectOption[]>(
    () => draft.fields_schema_json.map((f) => ({ value: f.field_key, label: `${f.label} (${f.field_key})` })),
    [draft.fields_schema_json]
  );

  const selectedPlatformEff = useMemo(() => {
    if (!selectedPlatformModule) return null;
    return resolveEffectiveModuleState(
      selectedPlatformModule,
      selectedTenantAccount?.plan_codigo,
      selectedTenantAccount?.tenant_id
    );
  }, [selectedPlatformModule, selectedTenantAccount]);

  const selectedPlatformOverrideValue = useMemo(() => {
    if (!selectedPlatformModule || !selectedOverrideTenantId) return 'INHERIT';
    const raw = selectedPlatformModule.tenant_overrides_json?.[selectedOverrideTenantId];
    return raw === true ? 'FORCE_ON' : raw === false ? 'FORCE_OFF' : 'INHERIT';
  }, [selectedPlatformModule, selectedOverrideTenantId]);

  const activeEditingModuleRecord = useMemo(
    () => (editingId ? dynamicModules.find((m) => m.workflow_module_id === editingId) || null : null),
    [dynamicModules, editingId]
  );

  return (
    <div className="w-full space-y-4">
      {/* Studio Top Command Bar (Full-Bleed Azure Synapse Style) */}
      <Card className="p-4 border-t-[3px] border-t-[#0F4C81] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <BrandIcon name="layers" size={18} duotone badged />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900">
                Orquestador de Módulos y Flujos Sin Código
              </h2>
              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                SYNAPSE STUDIO · 3 PANELES
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Precedencia en cascada (<span className="font-semibold text-slate-800">Empresa &gt; Plan &gt; Global</span>) y ensamblador visual de máquinas de estado en tiempo real.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-[270px]">
            <EnterpriseSelect
              value={selectedOverrideTenantId}
              onChange={setSelectedOverrideTenantId}
              options={tenantOptions}
              size="sm"
              placeholder="Simular contexto de empresa..."
            />
          </div>
          <button
            type="button"
            onClick={handleStartNewModule}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold cursor-pointer"
          >
            <BrandIcon name="plus" size={13} />
            <span>Nuevo Flujo No-Code</span>
          </button>
          {selection.kind === 'workflow' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handlePublishModule()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              <BrandIcon name="play" size={13} />
              <span>{saving ? 'Publicando...' : 'Publicar en Vivo'}</span>
            </button>
          )}
        </div>
      </Card>

      {loading ? (
        <Card className="p-6 text-xs text-slate-500">Cargando orquestador modular...</Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* ================================================================= */}
          {/* PANEL IZQUIERDO (3 cols): EXPLORADOR DE RECURSOS                  */}
          {/* ================================================================= */}
          <Card className="xl:col-span-3 p-3.5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5">
                <BrandIcon name="database" size={14} duotone />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                  Explorador de Recursos
                </span>
              </div>
              <span className="font-mono text-[10px] font-bold text-slate-500">
                {registry.length + dynamicModules.length} ítems
              </span>
            </div>

            <div className="relative">
              <input
                type="text"
                value={explorerQuery}
                onChange={(e) => setExplorerQuery(e.target.value)}
                placeholder="Filtrar módulos o flujos..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs focus:bg-white focus:border-[#0078D4] outline-none"
              />
            </div>

            {/* Rama 1: Módulos de Plataforma */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Módulos de Plataforma ({filteredRegistry.length})
                </span>
              </div>
              <div className="space-y-1 max-h-[260px] overflow-y-auto pr-0.5">
                {filteredRegistry.map((entry) => {
                  const eff = resolveEffectiveModuleState(
                    entry,
                    selectedTenantAccount?.plan_codigo,
                    selectedTenantAccount?.tenant_id
                  );
                  const active =
                    selection.kind === 'platform' &&
                    selectedPlatformModule?.module_key === entry.module_key;

                  return (
                    <button
                      key={entry.module_key}
                      type="button"
                      onClick={() => setSelection({ kind: 'platform', moduleKey: entry.module_key })}
                      className={`w-full text-left px-2.5 py-2 rounded-lg border transition cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'border-[#0078D4] bg-[#EFF6FF] text-slate-900'
                          : 'border-transparent hover:border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            eff.enabled ? 'bg-emerald-500' : 'bg-rose-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{entry.nombre_ejecutivo}</div>
                          <div className="text-[10px] font-mono text-slate-500 truncate">
                            {entry.plane_scope === 'CONTROL' ? 'CTRL' : 'TENANT'} · {entry.workspace_group}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold shrink-0 ${
                          eff.source === 'TENANT_OVERRIDE'
                            ? 'bg-amber-100 text-amber-800'
                            : eff.enabled
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {eff.source === 'TENANT_OVERRIDE' ? 'OVR' : eff.enabled ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Rama 2: Flujos Dinámicos No-Code */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Flujos No-Code ({filteredDynamicModules.length})
                </span>
                <div className="flex items-center gap-1.5">
                  {editingId && (
                    <button
                      type="button"
                      onClick={() =>
                        openRevisionLedgerDrawer({
                          entityType: 'WORKFLOW_RULE',
                          entityId: editingId,
                          entityLabel: draft.nombre_ejecutivo || editingId,
                          fallbackSnapshot: draft as unknown as Record<string, unknown>,
                        })
                      }
                      className="px-1.5 py-0.5 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] font-mono text-[9px] font-extrabold cursor-pointer"
                    >
                      Rev/Diff
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleStartNewModule}
                    className="text-[10px] font-bold text-[#0F4C81] hover:underline cursor-pointer"
                  >
                    + Crear
                  </button>
                </div>
              </div>
              <div className="space-y-1 max-h-[260px] overflow-y-auto pr-0.5">
                {filteredDynamicModules.length === 0 ? (
                  <div className="px-2 py-3 text-[11px] text-slate-400 text-center">
                    Sin flujos ensamblados todavía.
                  </div>
                ) : (
                  filteredDynamicModules.map((mod) => {
                    const active =
                      selection.kind === 'workflow' && selection.workflowId === mod.workflow_module_id;
                    return (
                      <button
                        key={mod.workflow_module_id}
                        type="button"
                        onClick={() => handleSelectWorkflow(mod)}
                        className={`w-full text-left px-2.5 py-2 rounded-lg border transition cursor-pointer space-y-0.5 ${
                          active
                            ? 'border-[#0078D4] bg-[#EFF6FF]'
                            : 'border-transparent hover:border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {mod.nombre_ejecutivo}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[9px] font-bold text-slate-600 shrink-0">
                            v{mod.version_num}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center justify-between">
                          <span>
                            {mod.fields_schema_json.length} campos · {mod.workflow_states_json.length} etapas
                          </span>
                          {mod.expose_in_bi_canvas && (
                            <span className="font-mono font-bold text-emerald-700">BI 360°</span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </Card>

          {/* ================================================================= */}
          {/* PANEL CENTRAL (6 cols): LIENZO INTERACTIVO                        */}
          {/* ================================================================= */}
          <Card className="xl:col-span-6 p-4 space-y-4">
            {selection.kind === 'platform' && selectedPlatformModule && selectedPlatformEff ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <BrandIcon name="sliders" size={16} duotone badged />
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {selectedPlatformModule.nombre_ejecutivo}
                      </h3>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {selectedPlatformModule.module_key}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{selectedPlatformModule.descripcion}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                      selectedPlatformEff.enabled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    Efectivo: {selectedPlatformEff.enabled ? 'ACTIVO' : 'PAUSADO'}
                  </span>
                </div>

                {/* Diagrama Visual de Precedencia en Cascada */}
                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Matriz de Precedencia en Cascada (Empresa &gt; Plan &gt; Global)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <div
                      className={`p-3 rounded-xl border ${
                        selectedPlatformEff.source === 'TENANT_OVERRIDE'
                          ? 'border-amber-400 bg-amber-50/70 ring-1 ring-amber-300'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono font-bold text-slate-500">
                        <span>NIVEL 1 · PRIORIDAD MÁX.</span>
                        {selectedPlatformEff.source === 'TENANT_OVERRIDE' && (
                          <span className="text-amber-800">GANADOR</span>
                        )}
                      </div>
                      <div className="text-xs font-extrabold text-slate-900 mt-1">Override por Empresa</div>
                      <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                        {selectedTenantAccount ? selectedTenantAccount.razon_social : 'Sin empresa seleccionada'}
                      </div>
                      <div className="mt-2 font-mono text-[11px] font-bold text-slate-800">
                        {selectedPlatformOverrideValue === 'FORCE_ON'
                          ? 'FORZAR ACTIVO'
                          : selectedPlatformOverrideValue === 'FORCE_OFF'
                            ? 'FORZAR PAUSADO'
                            : 'Heredar del Plan'}
                      </div>
                    </div>

                    <div
                      className={`p-3 rounded-xl border ${
                        selectedPlatformEff.source === 'PLAN_ENTITLEMENT'
                          ? 'border-[#0078D4] bg-[#EFF6FF] ring-1 ring-sky-200'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono font-bold text-slate-500">
                        <span>NIVEL 2 · COMERCIAL</span>
                        {selectedPlatformEff.source === 'PLAN_ENTITLEMENT' && (
                          <span className="text-[#0F4C81]">GANADOR</span>
                        )}
                      </div>
                      <div className="text-xs font-extrabold text-slate-900 mt-1">Política del Plan</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        Plan activo: {selectedTenantAccount?.plan_codigo || 'ENTERPRISE_AI'}
                      </div>
                      <div className="mt-2 font-mono text-[11px] font-bold text-slate-800">
                        {selectedPlatformModule.plan_entitlements_json?.[
                          selectedTenantAccount?.plan_codigo || 'ENTERPRISE_AI'
                        ] !== false
                          ? 'PERMITIDO'
                          : 'BLOQUEADO'}
                      </div>
                    </div>

                    <div
                      className={`p-3 rounded-xl border ${
                        selectedPlatformEff.source === 'GLOBAL_SWITCH'
                          ? 'border-rose-400 bg-rose-50/70 ring-1 ring-rose-200'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono font-bold text-slate-500">
                        <span>NIVEL 3 · INTERRUPTOR BASE</span>
                        {selectedPlatformEff.source === 'GLOBAL_SWITCH' && (
                          <span className="text-rose-700">GANADOR</span>
                        )}
                      </div>
                      <div className="text-xs font-extrabold text-slate-900 mt-1">Interruptor Global</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">Gobierno maestro de plataforma</div>
                      <div className="mt-2 font-mono text-[11px] font-bold text-slate-800">
                        {selectedPlatformModule.enabled_global ? 'ENCENDIDO' : 'APAGADO GLOBAL'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Matriz interactiva por Plan */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Habilitación por Plan Comercial
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {PLAN_CODES.map((planCode) => {
                      const on = selectedPlatformModule.plan_entitlements_json?.[planCode] !== false;
                      return (
                        <button
                          key={planCode}
                          type="button"
                          onClick={() => handleTogglePlan(selectedPlatformModule, planCode, !on)}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                            on
                              ? 'border-sky-200 bg-sky-50/60 hover:bg-sky-50'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="font-mono text-xs font-extrabold text-slate-900">{planCode}</div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {on ? 'Incluido en el plan' : 'No incluido'}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              on ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {on ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-Capacidades */}
                {Object.keys(selectedPlatformModule.sub_capabilities_json || {}).length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Sub-Capacidades Granulares del Módulo
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(selectedPlatformModule.sub_capabilities_json || {}).map(
                        ([capKey, capVal]) => (
                          <button
                            key={capKey}
                            type="button"
                            onClick={() =>
                              handleToggleSubCapability(selectedPlatformModule, capKey, !capVal)
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${
                              capVal
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70'
                                : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <BrandIcon name={capVal ? 'checkCircle' : 'xCircle'} size={13} />
                            <span>{capKey.replace(/_/g, ' ')}</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* LIENZO DEL CONSTRUCTOR VISUAL DE FLUJOS NO-CODE */
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <BrandIcon name="network" size={16} duotone badged />
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {editingId
                          ? `Lienzo de Flujo: ${draft.nombre_ejecutivo || 'Sin título'}`
                          : 'Nuevo Flujo No-Code'}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Haz clic en cualquier etapa del diagrama para editar su rol responsable y transiciones en el Inspector Derecho.
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[#0F4C81]">
                    {draft.target_plane === 'TENANT' ? 'Módulos Corporativos' : 'Centro Corporativo'}
                  </span>
                </div>

                {/* 1. Diagrama Visual Interactivo de la Máquina de Estados */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                      1. Diagrama de Máquina de Estados ({draft.workflow_states_json.length} etapas)
                    </h4>
                    <span className="text-[10px] text-slate-500">Selecciona un nodo para inspeccionarlo</span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2">
                    {draft.workflow_states_json.map((st, idx) => {
                      const isSelected = st.state_key === selectedStateKey;
                      return (
                        <React.Fragment key={st.state_key}>
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedStateKey(st.state_key)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') setSelectedStateKey(st.state_key);
                            }}
                            className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer min-w-[148px] ${
                              isSelected
                                ? 'border-[#0078D4] bg-white ring-2 ring-[#0078D4]/25 shadow-sm'
                                : st.is_final
                                  ? 'border-emerald-300 bg-emerald-50/70 hover:bg-emerald-50'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-bold text-slate-400">
                                0{idx + 1}
                              </span>
                              {st.is_final && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">
                                  FINAL
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-extrabold text-slate-900 mt-0.5">{st.label}</div>
                            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                              Rol: {st.responsible_role}
                            </div>
                          </div>
                          {idx < draft.workflow_states_json.length - 1 && (
                            <span className="text-slate-400 font-bold text-sm select-none">→</span>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>

                  {/* Quick Add Stage */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end bg-emerald-50/40 p-2.5 rounded-xl border border-emerald-100">
                    <div className="md:col-span-4">
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Nueva Etapa</label>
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
                      <span className="text-[11px] font-semibold text-slate-700">Final</span>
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

                {/* 2. Campos Dinámicos del Formulario */}
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    2. Esquema de Campos Dinámicos ({draft.fields_schema_json.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {draft.fields_schema_json.map((f) => (
                      <div
                        key={f.field_key}
                        className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{f.label}</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[9px] font-mono text-slate-600">
                              {f.field_type}
                            </span>
                            {f.required && (
                              <span className="text-[9px] font-bold text-rose-600">OBLIGATORIO</span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              fields_schema_json: p.fields_schema_json.filter(
                                (x) => x.field_key !== f.field_key
                              ),
                            }))
                          }
                          className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer shrink-0 ml-2"
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end bg-sky-50/40 p-2.5 rounded-xl border border-sky-100">
                    <div className="md:col-span-4">
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Etiqueta</label>
                      <input
                        value={newFieldLabel}
                        onChange={(e) => setNewFieldLabel(e.target.value)}
                        placeholder="Ej. Lectura Post-Servicio (Ω)"
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div className="md:col-span-4">
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Tipo</label>
                      <EnterpriseSelect
                        value={newFieldType}
                        onChange={(v) => setNewFieldType(v as DynamicWorkflowFieldType)}
                        options={FIELD_TYPE_OPTIONS}
                        size="xs"
                      />
                    </div>
                    {newFieldType === 'SELECT' ? (
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Opciones</label>
                        <input
                          value={newFieldOptions}
                          onChange={(e) => setNewFieldOptions(e.target.value)}
                          placeholder="Alta, Media"
                          className="w-full px-2 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                        />
                      </div>
                    ) : (
                      <div className="md:col-span-2 flex items-center gap-1.5 pb-1">
                        <Switch checked={newFieldRequired} onChange={setNewFieldRequired} />
                        <span className="text-[11px] font-semibold text-slate-700">Req.</span>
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

                {/* 3. Reglas de Automatización */}
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    3. Reglas de Automatización ({draft.automation_rules_json.length})
                  </h4>
                  {draft.automation_rules_json.map((r) => (
                    <div
                      key={r.rule_id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-amber-50/50 border border-amber-200 text-xs"
                    >
                      <div>
                        <span className="font-mono font-extrabold text-amber-900">{r.trigger}</span>
                        {r.condition_field && (
                          <span className="ml-1.5 font-mono text-[11px] text-slate-700">
                            [{r.condition_field} {r.condition_operator || 'GT'} {r.condition_value}]
                          </span>
                        )}
                        {r.trigger === 'ON_STATE_CHANGE' && r.condition_value && (
                          <span className="ml-1.5 font-mono text-[11px] text-slate-700">
                            → {r.condition_value}
                          </span>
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
                            automation_rules_json: p.automation_rules_json.filter(
                              (x) => x.rule_id !== r.rule_id
                            ),
                          }))
                        }
                        className="text-[11px] font-bold text-rose-600 cursor-pointer shrink-0 ml-2"
                      >
                        Quitar
                      </button>
                    </div>
                  ))}

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end bg-amber-50/30 p-2.5 rounded-xl border border-amber-100">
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
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Umbral</label>
                          <input
                            value={newRuleVal}
                            onChange={(e) => setNewRuleVal(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-mono"
                          />
                        </div>
                      </>
                    )}
                    {newRuleTrigger === 'ON_STATE_CHANGE' && (
                      <div className="md:col-span-4">
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Etapa Destino</label>
                        <input
                          value={newRuleVal}
                          onChange={(e) => setNewRuleVal(e.target.value)}
                          placeholder="Ej. RECHAZADO"
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-mono"
                        />
                      </div>
                    )}
                    <div className="md:col-span-5">
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Acción</label>
                      <EnterpriseSelect
                        value={newRuleAction}
                        onChange={(v) => setNewRuleAction(v as DynamicWorkflowAutomationAction)}
                        options={ACTION_OPTIONS}
                        size="xs"
                        searchable={false}
                      />
                    </div>
                    <div className="md:col-span-5">
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Mensaje</label>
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
              </div>
            )}
          </Card>

          {/* ================================================================= */}
          {/* PANEL DERECHO (3 cols): INSPECTOR DE PROPIEDADES EN VIVO          */}
          {/* ================================================================= */}
          <Card className="xl:col-span-3 p-4 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5">
                <BrandIcon name="settings" size={14} duotone />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                  Inspector de Propiedades
                </span>
              </div>
              <span className="font-mono text-[10px] font-bold text-[#0F4C81]">EN VIVO</span>
            </div>

            {selection.kind === 'platform' && selectedPlatformModule && selectedPlatformEff ? (
              <div className="space-y-4 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="text-[10px] font-mono uppercase text-slate-500">Clave del Módulo</div>
                  <div className="font-mono font-bold text-slate-900">
                    {selectedPlatformModule.module_key}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Plano: <strong>{selectedPlatformModule.plane_scope}</strong> · Grupo:{' '}
                    <strong>{selectedPlatformModule.workspace_group}</strong>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-white">
                  <div>
                    <div className="font-bold text-slate-900">Interruptor Global</div>
                    <div className="text-[10px] text-slate-500">Disponibilidad general SaaS</div>
                  </div>
                  <Switch
                    checked={selectedPlatformModule.enabled_global}
                    onChange={(next) => handleToggleGlobal(selectedPlatformModule, next)}
                  />
                </div>

                {selectedOverrideTenantId && (
                  <div className="space-y-1.5 p-3 rounded-xl border border-amber-200 bg-amber-50/40">
                    <label className="block text-[11px] font-extrabold text-amber-950">
                      Excepción Individual (Override)
                    </label>
                    <p className="text-[10px] text-amber-800">
                      Aplica exclusivamente a{' '}
                      <strong>{selectedTenantAccount?.razon_social || selectedOverrideTenantId}</strong>.
                    </p>
                    <EnterpriseSelect
                      value={selectedPlatformOverrideValue}
                      onChange={(v) =>
                        handleTenantOverrideChange(selectedPlatformModule.module_key, v)
                      }
                      options={OVERRIDE_OPTIONS}
                      size="xs"
                      searchable={false}
                    />
                  </div>
                )}

                <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-1">
                  <div className="text-[10px] font-extrabold uppercase text-slate-500">
                    Resolución Efectiva Actual
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {selectedPlatformEff.enabled ? 'Visible y Operativo' : 'Oculto / Pausado'}
                    </span>
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      {selectedPlatformEff.source}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handlePublishModule} className="space-y-4 text-xs">
                {/* Identidad y Publicación */}
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nombre Ejecutivo *
                    </label>
                    <input
                      value={draft.nombre_ejecutivo}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          nombre_ejecutivo: e.target.value,
                          slug: editingId ? p.slug : normalizeWorkflowSlug(e.target.value),
                        }))
                      }
                      required
                      placeholder="Ej. Control de Cambio (ECN)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Descripción</label>
                    <textarea
                      rows={2}
                      value={draft.descripcion}
                      onChange={(e) => setDraft((p) => ({ ...p, descripcion: e.target.value }))}
                      placeholder="Resumen operativo del flujo..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Destino de Publicación
                    </label>
                    <EnterpriseSelect
                      value={draft.target_plane}
                      onChange={(v) =>
                        setDraft((p) => ({ ...p, target_plane: v as 'TENANT' | 'CONTROL' }))
                      }
                      options={TARGET_PLANE_OPTIONS}
                      size="xs"
                      searchable={false}
                    />
                  </div>
                </div>

                {/* Exposición BI 360° */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">Exponer en BI Canvas 360°</div>
                    <div className="font-mono text-[10px] text-emerald-700 truncate">
                      {toBiDatasetKeyForWorkflow(draft.slug || draft.nombre_ejecutivo || 'nuevo')}
                    </div>
                  </div>
                  <Switch
                    checked={draft.expose_in_bi_canvas}
                    onChange={(v) => setDraft((p) => ({ ...p, expose_in_bi_canvas: v }))}
                  />
                </div>

                {/* Planes Habilitados */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-700">Planes Habilitados</div>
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
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold border cursor-pointer ${
                            active
                              ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                              : 'bg-white text-slate-500 border-slate-200'
                          }`}
                        >
                          {code}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Inspector de la Etapa Seleccionada */}
                {selectedStage && (
                  <div className="p-3 rounded-xl border border-sky-200 bg-sky-50/40 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0F4C81]">
                        Etapa Seleccionada
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const removedKey = selectedStage.state_key;
                          setDraft((p) => ({
                            ...p,
                            workflow_states_json: p.workflow_states_json
                              .filter((x) => x.state_key !== removedKey)
                              .map((st) => ({
                                ...st,
                                allowed_transitions: (st.allowed_transitions || []).filter(
                                  (k) => k !== removedKey
                                ),
                              })),
                          }));
                          setSelectedStateKey(null);
                        }}
                        className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Eliminar etapa
                      </button>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Nombre de la Etapa
                      </label>
                      <input
                        value={selectedStage.label}
                        onChange={(e) => handleUpdateSelectedStage({ label: e.target.value })}
                        className="w-full px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        Rol Responsable
                      </label>
                      <EnterpriseSelect
                        value={selectedStage.responsible_role}
                        onChange={(v) => handleUpdateSelectedStage({ responsible_role: v })}
                        options={ROLE_OPTIONS}
                        size="xs"
                        searchable={false}
                      />
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[11px] font-semibold text-slate-700">Marcar como Etapa Final</span>
                      <Switch
                        checked={Boolean(selectedStage.is_final)}
                        onChange={(v) => handleUpdateSelectedStage({ is_final: v })}
                      />
                    </div>
                    {draft.workflow_states_json.length > 1 && (
                      <div className="space-y-1 pt-1 border-t border-sky-100">
                        <div className="text-[10px] font-bold text-slate-600">Transiciones Permitidas</div>
                        <div className="flex flex-wrap gap-1">
                          {draft.workflow_states_json
                            .filter((st) => st.state_key !== selectedStage.state_key)
                            .map((target) => {
                              const allowed = (selectedStage.allowed_transitions || []).includes(
                                target.state_key
                              );
                              return (
                                <button
                                  key={target.state_key}
                                  type="button"
                                  onClick={() => handleToggleStageTransition(target.state_key)}
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                    allowed
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-white text-slate-600 border-slate-200'
                                  }`}
                                >
                                  → {target.label}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Botón de Publicación en Vivo */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? 'Publicando...' : 'Publicar Módulo en Vivo'}
                  </button>
                  {activeEditingModuleRecord && (
                    <button
                      type="button"
                      onClick={() => handleDeleteModule(activeEditingModuleRecord)}
                      className="w-full py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-bold cursor-pointer"
                    >
                      Eliminar Flujo Publicado
                    </button>
                  )}
                </div>
              </form>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
