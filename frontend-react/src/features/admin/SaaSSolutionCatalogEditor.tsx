import React, { useState } from 'react';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import type {
  B2BSolutionCatalogItem,
  PrescriptiveCategory,
} from '../../core/types/domain';

export interface SaaSSolutionCatalogEditorProps {
  solutions: B2BSolutionCatalogItem[];
  onSaveSolution: (solution: B2BSolutionCatalogItem) => Promise<void> | void;
}

const EMPTY_SOLUTION: B2BSolutionCatalogItem = {
  id_solucion: '',
  categoria: 'PROTOCOLO_LIMPIEZA',
  titulo_prescriptivo: '',
  resumen_tecnico: '',
  mensaje_plantilla: '',
  sku_o_servicio_ref: '',
  precio_referencia_usd: null,
  accion_cta_json: { tipo: 'COTIZACION_B2B', label: 'Solicitar Cotización / Asesoría Técnica' },
  trigger_rules_json: { tipo_activo: 'TAPETE_DISIPATIVO', min_fallas_30d: 3 },
  trigger_pattern_text: '',
  similitud_minima: 0.78,
  prioridad_ranking: 50,
  activo: true,
};

/**
 * CRUD Autogestionable del Catálogo de Soluciones B2B (Control Plane).
 * Al guardar, el backend genera automáticamente `trigger_embedding HALFVEC(768)`.
 */
export const SaaSSolutionCatalogEditor: React.FC<SaaSSolutionCatalogEditorProps> = ({
  solutions,
  onSaveSolution,
}) => {
  const [draft, setDraft] = useState<B2BSolutionCatalogItem>(EMPTY_SOLUTION);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.id_solucion.trim() || !draft.titulo_prescriptivo.trim()) return;
    setIsSaving(true);
    try {
      await onSaveSolution({
        ...draft,
        id_solucion: draft.id_solucion.trim().toUpperCase(),
      });
      setDraft(EMPTY_SOLUTION);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--token-border-subtle)]">
        <div className="flex items-center gap-2">
          <BrandIcon name="sparkles" size={15} className="text-[var(--token-brand-primary)]" />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-primary)]">
              Catálogo Prescriptivo B2B (Auto-Embedding pgvector)
            </h3>
            <p className="text-[11px] text-[var(--token-text-muted)]">
              Cada alta o edición regenera automáticamente su vector `halfvec(768)` para cruce semántico.
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
        <input
          type="text"
          required
          value={draft.id_solucion}
          onChange={(e) => setDraft({ ...draft, id_solucion: e.target.value })}
          placeholder="ID (ej. SOL-CLEAN-FLUX-SMT)"
          className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5 font-mono"
        />
        <select
          value={draft.categoria}
          onChange={(e) =>
            setDraft({ ...draft, categoria: e.target.value as PrescriptiveCategory })
          }
          className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5"
        >
          <option value="PROTOCOLO_LIMPIEZA">PROTOCOLO_LIMPIEZA</option>
          <option value="CONSUMIBLE_CERTIFICADO">CONSUMIBLE_CERTIFICADO</option>
          <option value="SERVICIO_CALIBRACION">SERVICIO_CALIBRACION</option>
          <option value="CAPACITACION_SOP">CAPACITACION_SOP</option>
          <option value="UPGRADE_EQUIPO">UPGRADE_EQUIPO</option>
        </select>
        <input
          type="text"
          value={draft.sku_o_servicio_ref || ''}
          onChange={(e) => setDraft({ ...draft, sku_o_servicio_ref: e.target.value })}
          placeholder="SKU / Ref Comercial"
          className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5"
        />

        <input
          type="text"
          required
          value={draft.titulo_prescriptivo}
          onChange={(e) => setDraft({ ...draft, titulo_prescriptivo: e.target.value })}
          placeholder="Título comercial/técnico visible al cliente"
          className="md:col-span-2 rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5"
        />
        <input
          type="text"
          value={draft.trigger_rules_json?.tipo_activo || ''}
          onChange={(e) =>
            setDraft({
              ...draft,
              trigger_rules_json: {
                ...draft.trigger_rules_json,
                tipo_activo: e.target.value.toUpperCase(),
              },
            })
          }
          placeholder="Tipo Activo Trigger (ej. TAPETE_DISIPATIVO)"
          className="rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5 font-mono"
        />

        <textarea
          required
          rows={2}
          value={draft.trigger_pattern_text}
          onChange={(e) => setDraft({ ...draft, trigger_pattern_text: e.target.value })}
          placeholder="Patrón semántico de falla para embedding (ej. residuo aislante de flux, lectura punto a tierra > 1E9 Ohms)..."
          className="md:col-span-2 rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2.5 py-1.5"
        />
        <div className="flex flex-col justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="text-[11px] text-[var(--token-text-secondary)]">
              Similitud mín:
            </label>
            <input
              type="number"
              step="0.01"
              min="0.50"
              max="0.98"
              value={draft.similitud_minima}
              onChange={(e) =>
                setDraft({ ...draft, similitud_minima: Number(e.target.value) || 0.78 })
              }
              className="w-20 rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] px-2 py-1 font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--token-brand-primary)] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
          >
            <BrandIcon name="check" size={13} />
            <span>{isSaving ? 'Vectorizando...' : 'Guardar y Vectorizar'}</span>
          </button>
        </div>
      </form>

      {solutions.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2">
          {solutions.map((sol) => (
            <button
              key={sol.id_solucion}
              type="button"
              onClick={() => setDraft(sol)}
              className="text-left rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] p-2.5 hover:border-[var(--token-brand-primary)]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono font-bold text-[var(--token-text-primary)]">
                  {sol.id_solucion}
                </span>
                <span className="text-[10px] font-semibold text-[var(--token-text-muted)]">
                  {sol.categoria}
                </span>
              </div>
              <div className="mt-0.5 text-xs font-semibold text-[var(--token-text-primary)]">
                {sol.titulo_prescriptivo}
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--token-text-muted)] truncate">
                {sol.trigger_pattern_text}
              </div>
            </button>
          ))}
        </div>
      )}
    </Card>
  );
};
