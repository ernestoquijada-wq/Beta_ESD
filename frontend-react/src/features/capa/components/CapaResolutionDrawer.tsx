import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { DrawerDialog } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';
import { resolveVaultUrl } from '../../../core/config/viteEnv';
import type {
  CapaCorrectiveActionType,
  CapaRcaSuggestion,
  CapaRootCauseCategory,
} from '../../../core/types/domain';
import {
  CAPA_ACTION_TYPE_CATALOG,
  CAPA_ROOT_CAUSE_CATALOG,
  evaluateCapaClosureQuality,
  generateTechnicalCapaDraft,
  getComponentsForAssetCategory,
} from '../../../../../src/domain/services/CapaQualityGatekeeperService';
import type { CapaTicketRecord } from '../CapaTicketsView';
import { CapaRcaSuggestionsPanel } from './CapaRcaSuggestionsPanel';

export interface CapaMatchedSopCitation {
  id_sop_doc?: string;
  codigo_documento: string;
  titulo: string;
  section_ref: string;
  excerpt?: string;
  authority_tier: 1 | 2 | 3 | 4;
  source_scope: string;
}

export interface CapaResolutionDrawerProps {
  ticket: CapaTicketRecord | null;
  rcaSuggestions?: CapaRcaSuggestion[];
  matchedSop?: CapaMatchedSopCitation | null;
  onClose: () => void;
  onUploadPhoto?: (payload: {
    id_ticket: string;
    fileName: string;
    mimeType: string;
    base64Data: string;
  }) => Promise<{ success: boolean; url: string }>;
  onResolve: (payload: {
    id_ticket: string;
    causa_raiz: string;
    acciones_correctivas: string;
    causa_raiz_categoria: CapaRootCauseCategory;
    componente_afectado: string;
    accion_correctiva_tipo: CapaCorrectiveActionType;
    lectura_post_mantisa: number | null;
    lectura_post_exponente: number | null;
    ai_quality_score: number;
    ai_assisted_draft: boolean;
    medicion_cierre: string;
    medicion_cierre_log10: number | null;
    evidencias: string[];
  }) => Promise<void>;
}

interface LocalPhoto {
  name: string;
  mimeType: string;
  dataUrl: string;
}

const AUTHORITY_TIER_BADGE: Record<1 | 2 | 3 | 4, { label: string; className: string }> = {
  1: { label: 'N1 · SOP Interno', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  2: { label: 'N2 · Norma S20.20', className: 'bg-sky-50 text-sky-800 border-sky-200' },
  3: { label: 'N3 · CAPA Planta', className: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  4: { label: 'N4 · Ref. Industria', className: 'bg-amber-50 text-amber-800 border-amber-200' },
};

export const CapaResolutionDrawer: React.FC<CapaResolutionDrawerProps> = ({
  ticket,
  rcaSuggestions = [],
  matchedSop = null,
  onClose,
  onUploadPhoto,
  onResolve,
}) => {
  const [causaCategoria, setCausaCategoria] = useState<CapaRootCauseCategory>('CONEXION_TIERRA');
  const [componenteAfectado, setComponenteAfectado] = useState('');
  const [accionTipo, setAccionTipo] = useState<CapaCorrectiveActionType>('REEMPLAZO_PIEZA');
  const [val1, setVal1] = useState('1.4');
  const [val2, setVal2] = useState('7');
  const [causaRaiz, setCausaRaiz] = useState('');
  const [acciones, setAcciones] = useState('');
  const [aiAssistedDraft, setAiAssistedDraft] = useState(false);
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [saving, setSaving] = useState(false);

  const componentOptions = useMemo(
    () => getComponentsForAssetCategory(ticket?.tipo_activo, ticket?.descripcion_activo),
    [ticket?.tipo_activo, ticket?.descripcion_activo]
  );

  useEffect(() => {
    if (!ticket) return;
    setCausaCategoria('CONEXION_TIERRA');
    setComponenteAfectado(componentOptions[0]?.codigo || '');
    setAccionTipo('REEMPLAZO_PIEZA');
    setCausaRaiz(ticket.causa_raiz || '');
    setAcciones(ticket.notas_reparacion || '');
    setAiAssistedDraft(false);
    setVal1('1.4');
    setVal2('7');
    setPhotos([]);
  }, [ticket?.id_ticket]);

  const parsedMantissa = val1.trim() !== '' && Number.isFinite(Number(val1)) ? Number(val1) : null;
  const parsedExponent = val2.trim() !== '' && Number.isFinite(Number(val2)) ? Number(val2) : null;

  const gateResult = useMemo(
    () =>
      evaluateCapaClosureQuality({
        tipo_activo: ticket?.tipo_activo,
        causa_raiz_categoria: causaCategoria,
        componente_afectado: componenteAfectado,
        accion_correctiva_tipo: accionTipo,
        causa_raiz: causaRaiz,
        acciones_correctivas: acciones,
        lectura_post_mantisa: parsedMantissa,
        lectura_post_exponente: parsedExponent,
      }),
    [ticket?.tipo_activo, causaCategoria, componenteAfectado, accionTipo, causaRaiz, acciones, parsedMantissa, parsedExponent]
  );

  const handleGenerateAiDraft = () => {
    if (!ticket) return;
    if (!componenteAfectado) {
      toast.warning('Selecciona primero el Componente Afectado.');
      return;
    }
    const medicionPreview =
      accionTipo === 'BAJA_ACTIVO'
        ? 'N/A (Baja definitiva)'
        : parsedMantissa !== null && parsedExponent !== null
          ? `${parsedMantissa} × 10^${parsedExponent} Ω`
          : undefined;

    const resolvedSopRef = matchedSop
      ? `${AUTHORITY_TIER_BADGE[matchedSop.authority_tier].label} (${matchedSop.codigo_documento}${matchedSop.section_ref ? ` ${matchedSop.section_ref}` : ''})`
      : 'N2 · Norma ANSI/ESD S20.20';

    const draft = generateTechnicalCapaDraft({
      id_ticket: ticket.id_ticket,
      id_activo: ticket.id_activo,
      descripcion_activo: ticket.descripcion_activo,
      tipo_activo: ticket.tipo_activo,
      sintoma_inicial: ticket.notas,
      causa_raiz_categoria: causaCategoria,
      componente_afectado: componenteAfectado,
      accion_correctiva_tipo: accionTipo,
      medicion_cierre: medicionPreview,
      sop_referencia: resolvedSopRef,
    });
    setCausaRaiz(draft.causa_raiz);
    setAcciones(draft.acciones_correctivas);
    setAiAssistedDraft(true);
    toast.success('Reporte técnico auditable redactado — revisa y confirma antes de cerrar.');
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const remaining = Math.max(0, 3 - photos.length);
    for (const file of files.slice(0, remaining)) {
      const reader = new FileReader();
      reader.onload = () => {
        setPhotos((prev) =>
          prev.length < 3
            ? [...prev, { name: file.name, mimeType: file.type || 'image/png', dataUrl: String(reader.result || '') }]
            : prev
        );
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket) return;

    if (!gateResult.passed) {
      toast.error('Bloqueado por AI Quality Gatekeeper', {
        description: gateResult.issues[0] || 'Completa los 4 campos estructurados y la evidencia técnica.',
      });
      return;
    }

    setSaving(true);
    try {
      const uploadedUrls: string[] = [];
      for (const ph of photos) {
        if (onUploadPhoto) {
          const up = await onUploadPhoto({
            id_ticket: ticket.id_ticket,
            fileName: ph.name,
            mimeType: ph.mimeType,
            base64Data: ph.dataUrl,
          }).catch(() => null);
          uploadedUrls.push(up?.url || ph.dataUrl);
        } else {
          uploadedUrls.push(ph.dataUrl);
        }
      }

      await onResolve({
        id_ticket: ticket.id_ticket,
        causa_raiz: causaRaiz.trim(),
        acciones_correctivas: acciones.trim(),
        causa_raiz_categoria: causaCategoria,
        componente_afectado: componenteAfectado,
        accion_correctiva_tipo: accionTipo,
        lectura_post_mantisa: accionTipo === 'BAJA_ACTIVO' ? null : parsedMantissa,
        lectura_post_exponente: accionTipo === 'BAJA_ACTIVO' ? null : parsedExponent,
        ai_quality_score: gateResult.score,
        ai_assisted_draft: aiAssistedDraft,
        medicion_cierre: gateResult.medicion_cierre_formatted,
        medicion_cierre_log10: gateResult.medicion_cierre_log10,
        evidencias: uploadedUrls,
      });
    } finally {
      setSaving(false);
    }
  };

  const isClosed = ticket?.estado === 'CERRADO';

  return (
    <DrawerDialog
      open={Boolean(ticket)}
      onClose={onClose}
      title={
        ticket
          ? `${isClosed ? 'Expediente CAPA Certificado' : 'Cierre Estructurado CAPA'} · ${ticket.id_ticket}`
          : ''
      }
      subtitle={ticket ? `${ticket.id_activo} · ${ticket.descripcion_activo}` : undefined}
    >
      {ticket && (
        <div className="space-y-4">
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2 text-rose-800 font-bold">
              <span>Hallazgo inicial ({ticket.origen === 'VERIFICACION' ? 'Verificación Rápida' : 'Auditoría Kiosco'})</span>
              <span className="font-mono">{ticket.fecha_creacion}</span>
            </div>
            <p className="text-slate-900 font-semibold">{ticket.notas}</p>
          </div>

          {!isClosed ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {rcaSuggestions.length > 0 && (
                <CapaRcaSuggestionsPanel
                  ticketId={ticket.id_ticket}
                  suggestions={rcaSuggestions}
                  onApplySuggestion={(_id, sug) => {
                    setCausaRaiz(sug.causa_raiz);
                    setAcciones(sug.acciones_correctivas);
                    toast.info('Sugerencia RCA aplicada al formulario');
                  }}
                />
              )}

              {/* TAXONOMÍA OBLIGATORIA EN 4 CAMPOS ESTRUCTURADOS */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-blue-950">
                    Taxonomía Estructurada CAPA (4 Campos Obligatorios)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-blue-200 text-[10px] font-bold text-blue-800">
                    Cero "Basura en BD"
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      1. Categoría de Causa Raíz *
                    </label>
                    <EnterpriseSelect
                      value={causaCategoria}
                      onChange={(v) => setCausaCategoria(v as CapaRootCauseCategory)}
                      options={CAPA_ROOT_CAUSE_CATALOG.map((c) => ({
                        value: c.value,
                        label: c.label,
                        description: c.description,
                      }))}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      2. Componente Afectado (contextualizado al activo) *
                    </label>
                    <EnterpriseSelect
                      searchable
                      value={componenteAfectado}
                      placeholder="Selecciona componente afectado..."
                      onChange={(v) => setComponenteAfectado(v)}
                      options={componentOptions.map((c) => ({
                        value: c.codigo,
                        label: c.nombre,
                        meta: c.codigo,
                        badge: c.tipo_activo,
                        badgeTone: c.tipo_activo === 'GENERAL' ? 'slate' : 'blue',
                      }))}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      3. Tipo de Acción Correctiva *
                    </label>
                    <EnterpriseSelect
                      value={accionTipo}
                      onChange={(v) => setAccionTipo(v as CapaCorrectiveActionType)}
                      options={CAPA_ACTION_TYPE_CATALOG.map((a) => ({
                        value: a.value,
                        label: a.label,
                        description: a.description,
                      }))}
                    />
                  </div>
                </div>

                {/* Campo 4: Lectura científica post-verificación */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold text-slate-700">
                      4. Lectura de Verificación Post-Reparación (M × 10^n) *
                    </label>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                        gateResult.validacion_post_ok
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {gateResult.validacion_post_ok ? 'DENTRO DE NORMA S20.20' : 'FUERA DE NORMA'}
                    </span>
                  </div>

                  {accionTipo === 'BAJA_ACTIVO' ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-semibold text-amber-900">
                      Baja definitiva seleccionada: la lectura post-verificación se marca como N/A y el activo saldrá de operación.
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                      <div className="text-center flex-1">
                        <label className="block text-[11px] font-bold text-emerald-800 mb-1">Mantisa (M)</label>
                        <input
                          type="number"
                          step="any"
                          required
                          value={val1}
                          onChange={(e) => setVal1(e.target.value)}
                          placeholder="1.4"
                          className="w-full rounded-lg border border-emerald-300 bg-white py-1.5 text-center font-mono text-base font-extrabold text-emerald-900"
                        />
                      </div>
                      <span className="font-mono font-extrabold text-emerald-700 pt-4">× 10^</span>
                      <div className="text-center w-24">
                        <label className="block text-[11px] font-bold text-emerald-800 mb-1">Exp. (n)</label>
                        <input
                          type="number"
                          required
                          value={val2}
                          onChange={(e) => setVal2(e.target.value)}
                          placeholder="7"
                          className="w-full rounded-lg border border-emerald-300 bg-white py-1.5 text-center font-mono text-base font-extrabold text-emerald-900"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* BOTÓN DE REDACCIÓN TÉCNICA ASISTIDA EN 1 CLIC */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-indigo-950">
                    <p className="font-extrabold">Asistente de Redacción Técnica ISO / S20.20</p>
                    <p className="text-indigo-700">Genera una nota auditable a partir de los 4 campos y la lectura verificada.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateAiDraft}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs cursor-pointer shrink-0"
                  >
                    ✨ Redactar Reporte Técnico en 1 Clic
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-indigo-200/70 text-[10px]">
                  <span className="font-bold text-indigo-900">Fuente de Autoridad RAG:</span>
                  {matchedSop ? (
                    <span
                      title={matchedSop.excerpt || matchedSop.titulo}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-extrabold ${
                        AUTHORITY_TIER_BADGE[matchedSop.authority_tier].className
                      }`}
                    >
                      <span>{AUTHORITY_TIER_BADGE[matchedSop.authority_tier].label}</span>
                      <span>·</span>
                      <span className="font-mono">{matchedSop.codigo_documento}</span>
                      {matchedSop.section_ref && <span>{matchedSop.section_ref}</span>}
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-extrabold ${AUTHORITY_TIER_BADGE[2].className}`}
                    >
                      <span>{AUTHORITY_TIER_BADGE[2].label}</span>
                      <span>·</span>
                      <span>ANSI/ESD S20.20 (sin SOP interno N1 para este equipo)</span>
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Descripción Técnica de Causa Raíz (RCA) *
                </label>
                <textarea
                  rows={3}
                  required
                  value={causaRaiz}
                  onChange={(e) => {
                    setCausaRaiz(e.target.value);
                    setAiAssistedDraft(false);
                  }}
                  placeholder="Detalla la causa raíz física/eléctrica (evita notas genéricas como 'equipo reparado' o 'listo')..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Acción Correctiva y Verificación Ejecutada *
                </label>
                <textarea
                  rows={3}
                  required
                  value={acciones}
                  onChange={(e) => {
                    setAcciones(e.target.value);
                    setAiAssistedDraft(false);
                  }}
                  placeholder="Detalla la intervención ejecutada sobre el componente y la verificación final en norma..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              {/* AI QUALITY GATEKEEPER EN TIEMPO REAL */}
              <div
                className={`rounded-xl border p-3 text-xs space-y-2 ${
                  gateResult.passed
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : 'border-amber-200 bg-amber-50/80 text-amber-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold">
                    AI Quality Gatekeeper · Puntaje de Calidad: {gateResult.score}/100
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      gateResult.passed ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
                    }`}
                  >
                    {gateResult.passed ? 'APROBADO PARA CIERRE' : 'REQUIERE DETALLE TÉCNICO'}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      gateResult.passed ? 'bg-emerald-600' : gateResult.score >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${gateResult.score}%` }}
                  />
                </div>
                {gateResult.issues.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-900">
                    {gateResult.issues.map((iss, idx) => (
                      <li key={idx}>{iss}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">Evidencia Fotográfica (máx. 3 fotos)</span>
                  <span className="font-mono text-slate-500">{photos.length} / 3</span>
                </div>
                {photos.length < 3 && (
                  <label className="block rounded-xl border border-dashed border-slate-300 p-4 text-center hover:bg-slate-50 cursor-pointer text-xs font-semibold text-slate-600">
                    <input type="file" multiple accept="image/*" onChange={handlePhotoChange} className="hidden" />
                    <span>+ Seleccionar o tomar fotografía de evidencia</span>
                  </label>
                )}
                {photos.length > 0 && (
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {photos.map((ph, idx) => (
                      <div key={idx} className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 shrink-0">
                        <img src={ph.dataUrl} alt={ph.name} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || !gateResult.passed}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-45 cursor-pointer"
                >
                  {saving ? 'Certificando...' : 'Certificar y Cerrar CAPA'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              {(ticket.causa_raiz_categoria || ticket.componente_afectado || ticket.accion_correctiva_tipo) && (
                <div className="flex flex-wrap gap-1.5">
                  {ticket.causa_raiz_categoria && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-bold text-blue-800">
                      RCA: {ticket.causa_raiz_categoria}
                    </span>
                  )}
                  {ticket.componente_afectado && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
                      Componente: {ticket.componente_afectado}
                    </span>
                  )}
                  {ticket.accion_correctiva_tipo && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800">
                      Acción: {ticket.accion_correctiva_tipo}
                    </span>
                  )}
                  {typeof ticket.ai_quality_score === 'number' && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-800">
                      AI Gatekeeper: {ticket.ai_quality_score}/100
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <span className="text-[11px] font-semibold text-emerald-800 block">Medición Post-Reparación</span>
                  <span className="text-sm font-mono font-extrabold text-emerald-900 mt-0.5 block">
                    {ticket.medicion_cierre || 'PASA (Certificado)'}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-[11px] font-semibold text-slate-500 block">Certificado Por</span>
                  <span className="text-xs font-bold text-slate-900 mt-0.5 block truncate">
                    {ticket.reparado_por || 'Ingeniería CAPA'}
                  </span>
                  {ticket.fecha_cierre && (
                    <span className="text-[11px] font-mono text-slate-500 block">{ticket.fecha_cierre}</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 block">Causa Raíz (RCA)</span>
                <p className="text-xs text-slate-900">{ticket.causa_raiz || '—'}</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 block">Acción Correctiva Implementada</span>
                <p className="text-xs text-slate-900">{ticket.notas_reparacion || '—'}</p>
              </div>

              {ticket.evidencias && ticket.evidencias.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <span className="text-[11px] font-bold text-slate-700 block">
                    Evidencias Resguardadas ({ticket.evidencias.length})
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {ticket.evidencias.map((ev, i) =>
                      ev.startsWith('data:image') || ev.startsWith('/v1/vault/') ? (
                        <img
                          key={i}
                          src={resolveVaultUrl(ev)}
                          alt={`Evidencia ${i + 1}`}
                          className="w-20 h-20 rounded-lg object-cover border border-slate-200"
                        />
                      ) : (
                        <span key={i} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-mono text-slate-700">
                          Evidencia #{i + 1}: {ev.split('/').pop()}
                        </span>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </DrawerDialog>
  );
};
