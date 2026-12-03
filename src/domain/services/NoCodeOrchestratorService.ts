import type {
  BiDatasetKey,
  CorporateRole,
  DynamicWorkflowAutomationDto,
  DynamicWorkflowFieldType,
  DynamicWorkflowModuleDto,
  EffectiveModuleResolutionDto,
  PlatformModuleRegistryEntryDto,
} from '../contracts/sharedDomain';
import { normalizeControlPlaneRole } from './SaasOrchestrationService';

/**
 * ============================================================================
 * 🧩 NO-CODE ORCHESTRATOR SERVICE — SPRINT B (MÓDULOS, FLUJOS Y AUTOMATIZACIÓN)
 * ============================================================================
 * Servicio isomórfico puro (cero `any`, cero dependencias Node):
 * 1. Precedencia en cascada en 3 niveles para interruptores de módulos:
 *    `Override por Cliente > Política del Plan Comercial > Interruptor Global`.
 * 2. Validación de definiciones de módulos dinámicos No-Code (campos, máquina
 *    de estados y reglas de automatización).
 * 3. Evaluación determinística de transiciones por rol y disparadores
 *    (`ON_CREATE`, `ON_STATE_CHANGE`, `ON_FIELD_THRESHOLD` con soporte 10^n).
 * 4. Generación de identificadores de dataset BI 360° (`DYN_<SLUG>`).
 */

export const DYNAMIC_FIELD_TYPE_CATALOG: ReadonlyArray<{
  type: DynamicWorkflowFieldType;
  label: string;
  description: string;
}> = [
  { type: 'TEXT', label: 'Texto Corto', description: 'Folio, responsable, número de lote o referencia' },
  { type: 'TEXTAREA', label: 'Texto Largo', description: 'Observaciones, instrucciones o hallazgos detallados' },
  { type: 'NUMBER', label: 'Número', description: 'Cantidad, piezas, voltaje, temperatura o costo' },
  { type: 'SELECT', label: 'Lista Desplegable', description: 'Opciones predefinidas sin errores de captura' },
  { type: 'DATE', label: 'Fecha', description: 'Fecha compromiso, vencimiento o programación' },
  { type: 'PHOTO_EVIDENCE', label: 'Evidencia Fotográfica', description: 'URL o carga de foto verificable' },
  { type: 'SCIENTIFIC_READING', label: 'Lectura Científica (10^n)', description: 'Resistencia ESD en notación exponencial (ej. 1.2e9)' },
  { type: 'ASSET_REF', label: 'Referencia a Activo', description: 'Vincula directamente con una estación o equipo del inventario' },
  { type: 'ORG_NODE_REF', label: 'Nodo Organizacional', description: 'Vincula con planta, nave, línea o celda configurada' },
  { type: 'BOOLEAN', label: 'Sí / No (Verificación)', description: 'Interruptor binario de confirmación' },
];

export function resolveEffectiveModuleState(
  entry: PlatformModuleRegistryEntryDto,
  planCode?: string | null,
  tenantId?: string | null
): EffectiveModuleResolutionDto {
  const cleanTenant = tenantId ? String(tenantId).trim() : '';
  const cleanPlan = planCode ? String(planCode).trim().toUpperCase() : '';

  if (cleanTenant && typeof entry.tenant_overrides_json?.[cleanTenant] === 'boolean') {
    return {
      module_key: entry.module_key,
      enabled: entry.tenant_overrides_json[cleanTenant],
      source: 'TENANT_OVERRIDE',
      sub_capabilities: { ...(entry.sub_capabilities_json || {}) },
    };
  }

  // Master Kill Switch: si el interruptor global está apagado, pausa el módulo para todos los planes
  // (solo un Override explícito por Empresa = FORCE_ON puede habilitarlo).
  if (entry.enabled_global === false) {
    return {
      module_key: entry.module_key,
      enabled: false,
      source: 'GLOBAL_SWITCH',
      sub_capabilities: { ...(entry.sub_capabilities_json || {}) },
    };
  }

  if (cleanPlan && typeof entry.plan_entitlements_json?.[cleanPlan] === 'boolean') {
    return {
      module_key: entry.module_key,
      enabled: entry.plan_entitlements_json[cleanPlan],
      source: 'PLAN_ENTITLEMENT',
      sub_capabilities: { ...(entry.sub_capabilities_json || {}) },
    };
  }

  return {
    module_key: entry.module_key,
    enabled: Boolean(entry.enabled_global),
    source: 'GLOBAL_SWITCH',
    sub_capabilities: { ...(entry.sub_capabilities_json || {}) },
  };
}

export function computeDisabledModuleKeysForContext(params: {
  registry: readonly PlatformModuleRegistryEntryDto[];
  plane: 'CONTROL' | 'TENANT';
  planCode?: string | null;
  tenantId?: string | null;
}): Set<string> {
  const disabled = new Set<string>();
  for (const entry of params.registry) {
    if (entry.plane_scope !== 'BOTH' && entry.plane_scope !== params.plane) continue;
    const resolved = resolveEffectiveModuleState(entry, params.planCode, params.tenantId);
    if (!resolved.enabled) {
      disabled.add(entry.module_key);
    }
  }
  return disabled;
}

export function normalizeWorkflowSlug(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export function toBiDatasetKeyForWorkflow(slug: string): BiDatasetKey {
  const clean = normalizeWorkflowSlug(slug).toUpperCase() || 'CUSTOM';
  return `DYN_${clean}`;
}

export function isDynamicModuleEnabledForTenant(
  mod: DynamicWorkflowModuleDto,
  planCode?: string | null
): boolean {
  if (!mod.activo) return false;
  if (mod.target_plane !== 'TENANT') return false;
  if (!Array.isArray(mod.enabled_plans_json) || mod.enabled_plans_json.length === 0) return true;
  const cleanPlan = String(planCode || 'PRO_MULTI_SITE').trim().toUpperCase();
  return mod.enabled_plans_json.map((p) => String(p).toUpperCase()).includes(cleanPlan);
}

export function validateDynamicWorkflowDefinition(
  def: Partial<DynamicWorkflowModuleDto>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const name = String(def.nombre_ejecutivo || '').trim();
  const slug = normalizeWorkflowSlug(def.slug || name);
  if (name.length < 3) errors.push('El nombre ejecutivo del módulo debe tener al menos 3 caracteres.');
  if (slug.length < 3) errors.push('El identificador (slug) del módulo es inválido.');

  const fields = Array.isArray(def.fields_schema_json) ? def.fields_schema_json : [];
  if (fields.length === 0) errors.push('Agrega al menos 1 campo dinámico en el formulario del módulo.');
  const fieldKeys = new Set<string>();
  for (const f of fields) {
    const key = normalizeWorkflowSlug(f.field_key);
    if (!key) errors.push('Todos los campos deben tener una clave válida.');
    else if (fieldKeys.has(key)) errors.push(`Clave de campo duplicada: '${key}'.`);
    else fieldKeys.add(key);
  }

  const states = Array.isArray(def.workflow_states_json) ? def.workflow_states_json : [];
  if (states.length === 0) errors.push('Define al menos 1 etapa en la máquina de estados.');
  const stateKeys = new Set<string>();
  for (const st of states) {
    const k = String(st.state_key || '').trim().toUpperCase();
    if (!k) errors.push('Todas las etapas deben tener una clave.');
    else if (stateKeys.has(k)) errors.push(`Clave de etapa duplicada: '${k}'.`);
    else stateKeys.add(k);
  }

  for (const st of states) {
    for (const target of st.allowed_transitions || []) {
      if (!stateKeys.has(String(target).trim().toUpperCase())) {
        errors.push(`Transición hacia etapa inexistente '${target}' desde '${st.state_key}'.`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function canRoleTransitionWorkflowState(params: {
  moduleDef: DynamicWorkflowModuleDto;
  fromStateKey: string;
  toStateKey: string;
  role: CorporateRole | string | null | undefined;
}): { allowed: boolean; reason?: string } {
  const fromUpper = String(params.fromStateKey || '').trim().toUpperCase();
  const toUpper = String(params.toStateKey || '').trim().toUpperCase();
  const states = params.moduleDef.workflow_states_json || [];
  const current = states.find((s) => s.state_key.toUpperCase() === fromUpper);
  const next = states.find((s) => s.state_key.toUpperCase() === toUpper);

  if (!current) return { allowed: false, reason: `Etapa actual '${fromUpper}' no existe.` };
  if (!next) return { allowed: false, reason: `Etapa destino '${toUpper}' no existe.` };
  if (current.is_final) return { allowed: false, reason: `La etapa '${current.label}' es final y no admite cambios.` };

  if (Array.isArray(current.allowed_transitions) && current.allowed_transitions.length > 0) {
    const allowedSet = new Set(current.allowed_transitions.map((t) => String(t).toUpperCase()));
    if (!allowedSet.has(toUpper)) {
      return {
        allowed: false,
        reason: `Transición no permitida de '${current.label}' hacia '${next.label}'.`,
      };
    }
  }

  const rawRole = String(params.role || '').trim().toUpperCase();
  const canonicalCp = normalizeControlPlaneRole(rawRole);
  if (rawRole === 'CLIENT_ADMIN' || rawRole === 'ADMIN' || canonicalCp === 'SAAS_OWNER') {
    return { allowed: true };
  }

  const requiredRole = String(next.responsible_role || 'ANY').trim().toUpperCase();
  if (requiredRole === 'ANY' || requiredRole === rawRole || (canonicalCp && requiredRole === canonicalCp)) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: `Solo el rol '${requiredRole}' (o Administrador) puede avanzar hacia '${next.label}'.`,
  };
}

function parseComparableNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function evaluateWorkflowAutomationRules(params: {
  moduleDef: DynamicWorkflowModuleDto;
  trigger: 'ON_CREATE' | 'ON_STATE_CHANGE' | 'ON_FIELD_THRESHOLD';
  formData: Record<string, string | number | boolean | null | undefined>;
  prevState?: string | null;
  nextState?: string | null;
}): DynamicWorkflowAutomationDto[] {
  const rules = params.moduleDef.automation_rules_json || [];
  const matched: DynamicWorkflowAutomationDto[] = [];

  for (const rule of rules) {
    if (rule.trigger !== params.trigger) continue;

    if (rule.trigger === 'ON_CREATE') {
      matched.push(rule);
      continue;
    }

    if (rule.trigger === 'ON_STATE_CHANGE') {
      const expected = String(rule.condition_value || '').trim().toUpperCase();
      const actual = String(params.nextState || '').trim().toUpperCase();
      if (!expected || expected === actual) {
        matched.push(rule);
      }
      continue;
    }

    if (rule.trigger === 'ON_FIELD_THRESHOLD' && rule.condition_field) {
      const rawVal = params.formData[rule.condition_field];
      if (rawVal === undefined || rawVal === null || rawVal === '') continue;
      const op = rule.condition_operator || 'GT';
      const targetStr = String(rule.condition_value ?? '').trim();
      const numVal = parseComparableNumber(rawVal);
      const numTarget = parseComparableNumber(targetStr);

      let hit = false;
      if (op === 'GT' && numVal !== null && numTarget !== null) hit = numVal > numTarget;
      else if (op === 'LT' && numVal !== null && numTarget !== null) hit = numVal < numTarget;
      else if (op === 'EQ') {
        hit = numVal !== null && numTarget !== null ? numVal === numTarget : String(rawVal).toLowerCase() === targetStr.toLowerCase();
      } else if (op === 'NEQ') {
        hit = numVal !== null && numTarget !== null ? numVal !== numTarget : String(rawVal).toLowerCase() !== targetStr.toLowerCase();
      } else if (op === 'CONTAINS') {
        hit = String(rawVal).toLowerCase().includes(targetStr.toLowerCase());
      }

      if (hit) matched.push(rule);
    }
  }

  return matched;
}
