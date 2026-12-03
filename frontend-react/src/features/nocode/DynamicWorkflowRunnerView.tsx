import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  DashboardStationDto,
  DynamicWorkflowFieldDto,
  DynamicWorkflowModuleDto,
  DynamicWorkflowRecordDto,
  OrgHierarchyNodeDto,
} from '../../core/types/domain';
import { Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from '../../shared/ui/EnterpriseSelect';
import {
  canRoleTransitionWorkflowState,
  toBiDatasetKeyForWorkflow,
} from '../../../../src/domain/services/NoCodeOrchestratorService';

/**
 * ============================================================================
 * 🚀 DYNAMIC WORKFLOW RUNNER VIEW — EJECUCIÓN EN VIVO ("MÓDULOS CORPORATIVOS")
 * ============================================================================
 * Renderiza cualquier módulo No-Code publicado, estrictamente aislado por
 * `tenant_id` (`FORCE RLS`), soportando los 10 tipos de campo (incluyendo
 * lecturas científicas 10^n, referencias a activos y nodos organizacionales),
 * transiciones de etapa validadas por rol y trazabilidad de automatizaciones.
 */
export const DynamicWorkflowRunnerView: React.FC<{
  moduleDef: DynamicWorkflowModuleDto;
  stations: DashboardStationDto[];
  orgNodes: OrgHierarchyNodeDto[];
  onDataMutated?: () => void | Promise<void>;
}> = ({ moduleDef, stations, orgNodes, onDataMutated }) => {
  const { repositories, session } = useEnterpriseContext();
  const [records, setRecords] = useState<DynamicWorkflowRecordDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formValues, setFormValues] = useState<Record<string, string | number | boolean | null>>({});
  const [transitionComment, setTransitionComment] = useState<Record<string, string>>({});

  const loadRecords = async () => {
    setLoading(true);
    try {
      const res = await repositories.nocode.listDynamicWorkflowRecords(moduleDef.workflow_module_id);
      if (res?.success) setRecords(res.records || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setFormValues({});
    setShowCreateForm(false);
    loadRecords();
  }, [moduleDef.workflow_module_id, repositories]);

  const assetOptions = useMemo<EnterpriseSelectOption[]>(
    () =>
      stations.map((s) => ({
        value: s.id_activo,
        label: `${s.id_activo} · ${s.descripcion}`,
        meta: s.nombre_area || s.id_planta,
      })),
    [stations]
  );

  const orgNodeOptions = useMemo<EnterpriseSelectOption[]>(
    () =>
      orgNodes.map((n) => ({
        value: n.node_id,
        label: `${n.nombre} (${n.level_type_label})`,
        meta: n.path_materialized,
      })),
    [orgNodes]
  );

  const stateMap = useMemo(
    () => new Map(moduleDef.workflow_states_json.map((s) => [s.state_key.toUpperCase(), s])),
    [moduleDef.workflow_states_json]
  );

  const handleFieldChange = (fieldKey: string, value: string | number | boolean | null) => {
    setFormValues((prev) => ({ ...prev, [fieldKey]: value }));
  };

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payloadData: Record<string, string | number | boolean | null> = {};
      for (const f of moduleDef.fields_schema_json) {
        const raw = formValues[f.field_key];
        if (f.field_type === 'NUMBER' || f.field_type === 'SCIENTIFIC_READING') {
          payloadData[f.field_key] = raw !== undefined && raw !== '' && raw !== null ? Number(raw) : null;
        } else if (f.field_type === 'BOOLEAN') {
          payloadData[f.field_key] = Boolean(raw);
        } else {
          payloadData[f.field_key] = raw === undefined ? null : raw;
        }
      }

      const res = await repositories.nocode.createDynamicWorkflowRecord({
        workflow_module_id: moduleDef.workflow_module_id,
        form_data_json: payloadData,
      });

      if (res?.success) {
        const autoNote =
          res.automations_fired && res.automations_fired > 0
            ? ` · ${res.automations_fired} automatización(es) ejecutada(s)`
            : '';
        toast.success(`Registro ${res.record?.record_id || ''} guardado${autoNote}`);
        setFormValues({});
        setShowCreateForm(false);
        await loadRecords();
        await onDataMutated?.();
      } else {
        toast.error(res?.error || 'No se pudo crear el registro.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransition = async (rec: DynamicWorkflowRecordDto, toState: string) => {
    const res = await repositories.nocode.transitionDynamicWorkflowRecord({
      record_id: rec.record_id,
      to_state: toState,
      comment: transitionComment[rec.record_id]?.trim() || undefined,
    });
    if (res?.success) {
      const autoNote =
        res.automations_fired && res.automations_fired > 0
          ? ` · ${res.automations_fired} automatización(es) activada(s)`
          : '';
      toast.success(`Registro ${rec.record_id} movido a ${stateMap.get(toState.toUpperCase())?.label || toState}${autoNote}`);
      setTransitionComment((prev) => ({ ...prev, [rec.record_id]: '' }));
      await loadRecords();
      await onDataMutated?.();
    } else {
      toast.error(res?.error || 'No se pudo cambiar de etapa.');
    }
  };

  const renderFieldInput = (field: DynamicWorkflowFieldDto) => {
    const val = formValues[field.field_key];

    if (field.field_type === 'SELECT') {
      const opts: EnterpriseSelectOption[] = (field.options || []).map((o) => ({ value: o, label: o }));
      return (
        <EnterpriseSelect
          value={String(val || '')}
          onChange={(v) => handleFieldChange(field.field_key, v)}
          options={opts}
          size="sm"
          placeholder={`Seleccionar ${field.label.toLowerCase()}...`}
        />
      );
    }

    if (field.field_type === 'ASSET_REF') {
      return (
        <EnterpriseSelect
          value={String(val || '')}
          onChange={(v) => handleFieldChange(field.field_key, v)}
          options={assetOptions}
          size="sm"
          placeholder="Seleccionar estación o equipo..."
        />
      );
    }

    if (field.field_type === 'ORG_NODE_REF') {
      return (
        <EnterpriseSelect
          value={String(val || '')}
          onChange={(v) => handleFieldChange(field.field_key, v)}
          options={orgNodeOptions}
          size="sm"
          placeholder="Seleccionar nodo organizacional..."
        />
      );
    }

    if (field.field_type === 'BOOLEAN') {
      return (
        <div className="flex items-center gap-2 pt-1">
          <Switch checked={Boolean(val)} onChange={(checked) => handleFieldChange(field.field_key, checked)} />
          <span className="text-xs text-slate-600">{val ? 'Sí' : 'No'}</span>
        </div>
      );
    }

    if (field.field_type === 'TEXTAREA') {
      return (
        <textarea
          rows={2}
          required={field.required}
          value={String(val || '')}
          onChange={(e) => handleFieldChange(field.field_key, e.target.value)}
          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
        />
      );
    }

    if (field.field_type === 'SCIENTIFIC_READING') {
      return (
        <div className="space-y-1">
          <input
            type="text"
            required={field.required}
            value={String(val ?? '')}
            onChange={(e) => handleFieldChange(field.field_key, e.target.value)}
            placeholder="Ej. 4.5e7 o 2.5e10"
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
          />
          <span className="text-[10px] text-slate-500">Acepta notación científica 10^n (ej. 1.5e8, 2.0e10).</span>
        </div>
      );
    }

    if (field.field_type === 'DATE') {
      return (
        <input
          type="date"
          required={field.required}
          value={String(val || '')}
          onChange={(e) => handleFieldChange(field.field_key, e.target.value)}
          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
        />
      );
    }

    if (field.field_type === 'NUMBER') {
      return (
        <input
          type="number"
          step="any"
          min={field.min_value}
          max={field.max_value}
          required={field.required}
          value={String(val ?? '')}
          onChange={(e) => handleFieldChange(field.field_key, e.target.value)}
          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
        />
      );
    }

    return (
      <input
        type={field.field_type === 'PHOTO_EVIDENCE' ? 'url' : 'text'}
        required={field.required}
        value={String(val || '')}
        onChange={(e) => handleFieldChange(field.field_key, e.target.value)}
        placeholder={field.field_type === 'PHOTO_EVIDENCE' ? 'https://... o s3://evidencia.jpg' : ''}
        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
      />
    );
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-extrabold text-slate-900">{moduleDef.nombre_ejecutivo}</h2>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold">
              Módulo Corporativo · v{moduleDef.version_num}
            </span>
            {moduleDef.expose_in_bi_canvas && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                Conectado a BI 360° ({toBiDatasetKeyForWorkflow(moduleDef.slug)})
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 mt-0.5">{moduleDef.descripcion}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
        >
          {showCreateForm ? 'Cerrar Formulario' : '+ Nuevo Registro'}
        </button>
      </Card>

      {/* Flujo de Etapas Visual */}
      <Card className="p-3.5 flex flex-wrap items-center gap-2 text-xs">
        <span className="text-[11px] font-bold text-slate-500 mr-1">Etapas del Proceso:</span>
        {moduleDef.workflow_states_json.map((st, idx) => (
          <React.Fragment key={st.state_key}>
            <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 font-semibold">
              {st.label}
              <span className="ml-1 text-[10px] text-slate-500">({st.responsible_role})</span>
            </span>
            {idx < moduleDef.workflow_states_json.length - 1 && <span className="text-slate-400">→</span>}
          </React.Fragment>
        ))}
      </Card>

      {showCreateForm && (
        <Card className="p-4 border-sky-200 bg-sky-50/30">
          <form onSubmit={handleCreateRecord} className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
              Capturar Registro en {moduleDef.nombre_ejecutivo}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {moduleDef.fields_schema_json.map((field) => (
                <div key={field.field_key} className={field.field_type === 'TEXTAREA' ? 'md:col-span-2' : ''}>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    {field.label} {field.required && <span className="text-rose-600">*</span>}
                  </label>
                  {renderFieldInput(field)}
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-bold hover:bg-sky-800 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Guardando...' : 'Guardar y Ejecutar Automatizaciones'}
              </button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <Card className="p-6 text-xs text-slate-500">Cargando registros aislados de tu empresa...</Card>
      ) : records.length === 0 ? (
        <Card className="p-6 text-xs text-slate-500">
          Aún no hay registros capturados en este módulo. Haz clic en &quot;+ Nuevo Registro&quot; para iniciar.
        </Card>
      ) : (
        <div className="space-y-3">
          {records.map((rec) => {
            const currentSt = stateMap.get(rec.current_state.toUpperCase());
            const nextKeys = currentSt?.allowed_transitions || [];

            return (
              <Card key={rec.record_id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-extrabold text-slate-900">{rec.record_id}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          currentSt?.is_final
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-sky-50 text-sky-800 border-sky-200'
                        }`}
                      >
                        {currentSt?.label || rec.current_state}
                      </span>
                      {rec.id_activo_ref && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-700">
                          Activo: {rec.id_activo_ref}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Creado por {rec.created_by_email} · {rec.created_at.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>

                  {!currentSt?.is_final && nextKeys.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={transitionComment[rec.record_id] || ''}
                        onChange={(e) =>
                          setTransitionComment((prev) => ({ ...prev, [rec.record_id]: e.target.value }))
                        }
                        placeholder="Comentario de avance (opcional)..."
                        className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] w-[200px]"
                      />
                      {nextKeys.map((targetKey) => {
                        const targetSt = stateMap.get(targetKey.toUpperCase());
                        const check = canRoleTransitionWorkflowState({
                          moduleDef,
                          fromStateKey: rec.current_state,
                          toStateKey: targetKey,
                          role: session?.rol,
                        });
                        return (
                          <button
                            key={targetKey}
                            type="button"
                            disabled={!check.allowed}
                            title={check.reason || `Avanzar a ${targetSt?.label || targetKey}`}
                            onClick={() => {
                              if (targetSt?.require_comment && !(transitionComment[rec.record_id] || '').trim()) {
                                toast.warning(`La etapa "${targetSt.label}" requiere un comentario técnico obligatorio.`);
                                return;
                              }
                              handleTransition(rec, targetKey);
                            }}
                            className="px-3 py-1 rounded-md bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                          >
                            Avanzar → {targetSt?.label || targetKey}
                            {targetSt?.require_comment ? ' *' : ''}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-xs">
                  {moduleDef.fields_schema_json.map((f) => {
                    const v = rec.form_data_json?.[f.field_key];
                    const formatted =
                      v === undefined || v === null || v === ''
                        ? '—'
                        : typeof v === 'boolean'
                          ? v
                            ? 'Sí'
                            : 'No'
                          : f.field_type === 'SCIENTIFIC_READING' && typeof v === 'number'
                            ? v.toExponential(2)
                            : String(v);
                    return (
                      <div key={f.field_key} className="p-2 rounded-lg bg-slate-50">
                        <div className="text-[10px] font-bold text-slate-500">{f.label}</div>
                        <div className="font-semibold text-slate-900 truncate mt-0.5">{formatted}</div>
                      </div>
                    );
                  })}
                </div>

                {rec.automation_logs_json && rec.automation_logs_json.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wide text-amber-800">
                      Automatizaciones Disparadas ({rec.automation_logs_json.length})
                    </div>
                    {rec.automation_logs_json.map((log, i) => (
                      <div key={`${log.rule_id}-${i}`} className="text-[11px] text-amber-900 bg-amber-50/70 px-2.5 py-1 rounded-md border border-amber-100">
                        <span className="font-bold">{log.action}:</span> {log.summary}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
