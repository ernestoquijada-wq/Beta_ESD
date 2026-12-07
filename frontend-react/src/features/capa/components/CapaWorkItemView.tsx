import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';
import { getViteEnv } from '../../../core/config/viteEnv';
import { downloadCertifiedCapa8dPdf } from '../../../shared/utils/certifiedPdfExporter';
import type {
  AuditTrailEntryDto,
  CalibratedInstrumentDto,
  CapaCorrectiveActionType,
  CapaDiscussionCommentDto,
  CapaRcaSuggestion,
  CapaRootCauseCategory,
  MultidisciplinaryDiscipline,
  MultidisciplinaryTeamDto,
  StepUpMfaEvidence,
} from '../../../core/types/domain';
import {
  CAPA_ACTION_TYPE_CATALOG,
  CAPA_ROOT_CAUSE_CATALOG,
  evaluateCapaClosureQuality,
  generateTechnicalCapaDraft,
  getComponentsForAssetCategory,
} from '../../../../../src/domain/services/CapaQualityGatekeeperService';
import type { CapaTicketRecord } from '../CapaTicketsView';
import type { CapaMatchedSopCitation } from './CapaResolutionDrawer';
import { CapaRcaSuggestionsPanel } from './CapaRcaSuggestionsPanel';

export interface CapaWorkItemViewProps {
  ticket: CapaTicketRecord & {
    evidencias?: string[];
    sop_referencia?: string;
    mfa_verified_at_utc?: string | null;
    discussion_comments?: CapaDiscussionCommentDto[];
  };
  rcaSuggestions?: CapaRcaSuggestion[];
  matchedSop?: CapaMatchedSopCitation | null;
  teams?: MultidisciplinaryTeamDto[];
  calibratedInstruments?: CalibratedInstrumentDto[];
  actorEmail?: string;
  onBack: () => void;
  onOpenAssetLifecycle?: (assetId: string) => void;
  onRouteTicket?: (payload: {
    id_ticket: string;
    disciplina_responsable: MultidisciplinaryDiscipline;
    team_id?: string;
    nota_enrutamiento?: string;
  }) => Promise<void>;
  onRequestMfaChallenge?: (action?: string) => Promise<{
    success: boolean;
    challenge_id?: string;
    method?: string;
    expires_at?: string;
    totp_preview_code?: string;
    error?: string;
  }>;
  onLoadAuditTrail?: () => Promise<{ success: boolean; logs: AuditTrailEntryDto[] }>;
  onAddComment?: (payload: { id_ticket: string; body: string }) => Promise<{
    success: boolean;
    comment?: DiscussionEntry;
    discussion_comments?: DiscussionEntry[];
    error?: string;
  }>;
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
    lectura_post_voltios?: number | null;
    ai_quality_score: number;
    ai_assisted_draft: boolean;
    sop_referencia?: string;
    instrument_id?: string | null;
    step_up_mfa?: StepUpMfaEvidence;
    medicion_cierre: string;
    medicion_cierre_log10: number | null;
    evidencias: string[];
  }) => Promise<void>;
}

interface DiscussionEntry {
  id: string;
  author: string;
  role: string;
  body: string;
  timestamp: string;
}

interface LocalPhoto {
  name: string;
  mimeType: string;
  dataUrl: string;
}

type WorkItemTab = 'evidencia' | 'discusion' | 'historial';

const AUTHORITY_TIER_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'N1 · SOP Interno',
  2: 'N2 · Norma S20.20',
  3: 'N3 · CAPA Planta',
  4: 'N4 · Ref. Industria',
};

/**
 * ============================================================================
 * 🗂️ CAPA WORK ITEM VIEW — PANTALLA COMPLETA ESTILO AZURE DEVOPS (FASE 2)
 * ============================================================================
 * Aprovecha el 100% del ancho fluido:
 * - Cabecera unificada con folio monoespaciado, estado, responsable y acción.
 * - Columna principal (68%): Evidencia y Diagnóstico / Discusión / Historial ISO.
 * - Panel lateral derecho (32%): Metadatos, reloj SLA, enlace a Hoja de Vida y SOP.
 */
export const CapaWorkItemView: React.FC<CapaWorkItemViewProps> = ({
  ticket,
  rcaSuggestions = [],
  matchedSop = null,
  teams = [],
  calibratedInstruments = [],
  actorEmail = 'ingenieria.esd@empresa.com',
  onBack,
  onOpenAssetLifecycle,
  onRouteTicket,
  onRequestMfaChallenge,
  onLoadAuditTrail,
  onAddComment,
  onUploadPhoto,
  onResolve,
}) => {
  const isOpen = ticket.estado === 'ABIERTO';
  const isIonizer = String(ticket.tipo_activo || ticket.descripcion_activo || '')
    .toUpperCase()
    .includes('IONIZ');
  const [activeTab, setActiveTab] = useState<WorkItemTab>('evidencia');
  const [selectedInstrumentId, setSelectedInstrumentId] = useState<string>(ticket.instrument_id || '');
  const [routingDiscipline, setRoutingDiscipline] = useState<MultidisciplinaryDiscipline>(
    ticket.disciplina_responsable || 'MANTENIMIENTO'
  );
  const [routingBusy, setRoutingBusy] = useState(false);

  // Formulario estructurado CAPA (consciente de tipo de activo: Ohms o Voltaje STM3.1)
  const [causaCategoria, setCausaCategoria] = useState<CapaRootCauseCategory>('CONEXION_TIERRA');
  const [componenteAfectado, setComponenteAfectado] = useState('');
  const [accionTipo, setAccionTipo] = useState<CapaCorrectiveActionType>('REEMPLAZO_PIEZA');
  const [val1, setVal1] = useState('1.4');
  const [val2, setVal2] = useState('7');
  const [voltageOffset, setVoltageOffset] = useState('8');
  const [mfaChallengeId, setMfaChallengeId] = useState<string | null>(null);
  const [mfaPreviewCode, setMfaPreviewCode] = useState<string | null>(null);
  const [mfaInputCode, setMfaInputCode] = useState('');
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaSigned, setMfaSigned] = useState(false);
  const [realAuditEntries, setRealAuditEntries] = useState<AuditTrailEntryDto[]>([]);
  const [causaRaiz, setCausaRaiz] = useState(ticket.causa_raiz || '');
  const [acciones, setAcciones] = useState(ticket.notas_reparacion || '');
  const [aiAssistedDraft, setAiAssistedDraft] = useState(false);
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [saving, setSaving] = useState(false);
  const [postingNote, setPostingNote] = useState(false);

  const apiOrigin = getViteEnv('VITE_AWS_API_BASE_URL', 'http://localhost:4000')
    .replace(/\/+$/, '')
    .replace(/\/v1$/i, '');

  const resolveEvidenceSrc = (rawUrl: string): string => {
    if (!rawUrl) return '';
    if (rawUrl.startsWith('data:') || rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
      return rawUrl;
    }
    if (rawUrl.startsWith('/v1/vault/')) return `${apiOrigin}${rawUrl}`;
    return rawUrl;
  };

  // Discusión persistente del equipo
  const [noteInput, setNoteInput] = useState('');
  const buildInitialDiscussion = (): DiscussionEntry[] => {
    const persisted = Array.isArray(ticket.discussion_comments) ? ticket.discussion_comments : [];
    return [
      ...persisted,
      {
        id: `d-${ticket.id_ticket}`,
        author: 'Sistema de Auditoría ESD',
        role: ticket.origen || 'Bloqueo Preventivo Automático',
        body: ticket.notas || 'Desviación detectada en estación EPA; bloqueada hasta certificación post-reparación.',
        timestamp: ticket.fecha_creacion,
      },
    ];
  };
  const [discussion, setDiscussion] = useState<DiscussionEntry[]>(buildInitialDiscussion);

  const componentOptions = useMemo(
    () => getComponentsForAssetCategory(ticket.tipo_activo, ticket.descripcion_activo),
    [ticket.tipo_activo, ticket.descripcion_activo]
  );

  useEffect(() => {
    setCausaCategoria('CONEXION_TIERRA');
    setComponenteAfectado(componentOptions[0]?.codigo || '');
    setAccionTipo('REEMPLAZO_PIEZA');
    setCausaRaiz(ticket.causa_raiz || '');
    setAcciones(ticket.notas_reparacion || '');
    setAiAssistedDraft(false);
    setVal1('1.4');
    setVal2('7');
    setVoltageOffset('8');
    setMfaChallengeId(null);
    setMfaPreviewCode(null);
    setMfaInputCode('');
    setMfaSigned(false);
    setPhotos([]);
    setActiveTab('evidencia');
    setDiscussion(buildInitialDiscussion());
  }, [ticket.id_ticket]);

  useEffect(() => {
    if (activeTab !== 'historial' || !onLoadAuditTrail) return;
    let cancelled = false;
    onLoadAuditTrail()
      .then((res) => {
        if (!cancelled && res?.success && Array.isArray(res.logs)) {
          const relevant = res.logs.filter(
            (l) =>
              l.detalle.includes(ticket.id_ticket) ||
              l.detalle.includes(ticket.id_activo)
          );
          setRealAuditEntries(relevant.slice(0, 25));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeTab, onLoadAuditTrail, ticket.id_ticket, ticket.id_activo]);

  const handleRequestStepUpMfa = async () => {
    if (!onRequestMfaChallenge) {
      setMfaSigned(true);
      return;
    }
    setMfaLoading(true);
    try {
      const res = await onRequestMfaChallenge('CAPA_CLOSURE');
      if (res?.success && res.challenge_id) {
        setMfaChallengeId(res.challenge_id);
        setMfaPreviewCode(res.totp_preview_code || null);
        setMfaInputCode(res.totp_preview_code || '');
        setMfaSigned(true);
        toast.success('Desafío Step-Up MFA emitido', {
          description: res.totp_preview_code
            ? `Código TOTP vigente (300s): ${res.totp_preview_code}`
            : 'Ingresa tu código TOTP de 6 dígitos para sellar el cierre.',
        });
      } else {
        toast.error(res?.error || 'No se pudo emitir desafío Step-Up MFA.');
      }
    } finally {
      setMfaLoading(false);
    }
  };

  const parsedMantissa = val1.trim() !== '' && Number.isFinite(Number(val1)) ? Number(val1) : null;
  const parsedExponent = val2.trim() !== '' && Number.isFinite(Number(val2)) ? Number(val2) : null;
  const parsedVoltage =
    voltageOffset.trim() !== '' && Number.isFinite(Number(voltageOffset)) ? Number(voltageOffset) : null;

  const gateResult = useMemo(
    () =>
      evaluateCapaClosureQuality({
        causa_raiz_categoria: causaCategoria,
        componente_afectado: componenteAfectado,
        accion_correctiva_tipo: accionTipo,
        causa_raiz: causaRaiz,
        acciones_correctivas: acciones,
        tipo_activo: isIonizer ? 'IONIZADOR' : ticket.tipo_activo,
        lectura_post_mantisa: isIonizer ? null : parsedMantissa,
        lectura_post_exponente: isIonizer ? null : parsedExponent,
        lectura_post_voltios: isIonizer ? parsedVoltage : null,
      }),
    [causaCategoria, componenteAfectado, accionTipo, causaRaiz, acciones, isIonizer, ticket.tipo_activo, parsedMantissa, parsedExponent, parsedVoltage]
  );

  const handleGenerateAiDraft = () => {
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
    const sopRef = matchedSop
      ? `${AUTHORITY_TIER_LABELS[matchedSop.authority_tier]} (${matchedSop.codigo_documento} ${matchedSop.section_ref || ''})`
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
      sop_referencia: sopRef,
    });
    setCausaRaiz(draft.causa_raiz);
    setAcciones(draft.acciones_correctivas);
    setAiAssistedDraft(true);
    toast.success('Borrador técnico auditable redactado con referencia normativa');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => [...prev, { name: file.name, mimeType: file.type || 'image/jpeg', dataUrl: reader.result as string }]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSubmitCertification = async () => {
    const chosenInst = calibratedInstruments.find((i) => i.id_instrumento === selectedInstrumentId);
    if (chosenInst && (chosenInst.estado === 'VENCIDO' || chosenInst.estado === 'FUERA_DE_SERVICIO')) {
      toast.error('Bloqueo Metrológico ANSI/ESD S20.20', {
        description: `El instrumento ${chosenInst.id_instrumento} (${chosenInst.certificado_nist}) está ${chosenInst.estado}. Selecciona un instrumento calibrado vigente.`,
      });
      return;
    }
    if (!gateResult.passed) {
      toast.error(gateResult.issues[0] || 'Completa todos los criterios de la Validación Automática de Calidad.');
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
          });
          if (up?.success && up.url) uploadedUrls.push(up.url);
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
        lectura_post_mantisa: accionTipo === 'BAJA_ACTIVO' || isIonizer ? null : parsedMantissa,
        lectura_post_exponente: accionTipo === 'BAJA_ACTIVO' || isIonizer ? null : parsedExponent,
        lectura_post_voltios: accionTipo === 'BAJA_ACTIVO' || !isIonizer ? null : parsedVoltage,
        ai_quality_score: gateResult.score,
        ai_assisted_draft: aiAssistedDraft,
        sop_referencia: matchedSop ? `${matchedSop.codigo_documento} ${matchedSop.section_ref}` : undefined,
        instrument_id: selectedInstrumentId || undefined,
        step_up_mfa: mfaSigned
          ? {
              verified: true,
              method: mfaChallengeId ? 'TOTP' : 'WEBAUTHN',
              challenge_id: mfaChallengeId,
              challenge_code: mfaInputCode.trim() || undefined,
              verified_at_utc: new Date().toISOString(),
            }
          : undefined,
        medicion_cierre: gateResult.medicion_cierre_formatted,
        medicion_cierre_log10: gateResult.medicion_cierre_log10,
        evidencias: uploadedUrls,
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePostNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = noteInput.trim();
    if (!clean) return;
    if (onAddComment) {
      setPostingNote(true);
      try {
        const res = await onAddComment({ id_ticket: ticket.id_ticket, body: clean });
        if (res?.success) {
          if (Array.isArray(res.discussion_comments)) {
            setDiscussion([
              ...res.discussion_comments,
              {
                id: `d-${ticket.id_ticket}`,
                author: 'Sistema de Auditoría ESD',
                role: ticket.origen || 'Bloqueo Preventivo Automático',
                body: ticket.notas || 'Desviación detectada en estación EPA; bloqueada hasta certificación post-reparación.',
                timestamp: ticket.fecha_creacion,
              },
            ]);
          } else if (res.comment) {
            setDiscussion((prev) => [res.comment!, ...prev]);
          }
          setNoteInput('');
          toast.success('Nota guardada en el seguimiento de la acción correctiva');
        } else {
          toast.error(res?.error || 'No se pudo guardar la nota.');
        }
      } finally {
        setPostingNote(false);
      }
      return;
    }
    setDiscussion((prev) => [
      {
        id: `n-${Date.now()}`,
        author: actorEmail,
        role: 'Ingeniería / Calidad',
        body: clean,
        timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
      },
      ...prev,
    ]);
    setNoteInput('');
    toast.success('Nota añadida al seguimiento de la acción correctiva');
  };

  return (
    <div className="space-y-4 w-full">
      {/* CABECERA UNIFICADA WORK ITEM (AZURE DEVOPS) */}
      <Card className="p-4 md:p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              ← Volver al Listado CAPA
            </button>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-mono text-xs font-bold">
              {ticket.id_ticket}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full border text-xs font-bold ${
                isOpen
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {isOpen ? 'ABIERTO · ACCIÓN REQUERIDA' : 'CERRADO · CERTIFICADO'}
            </span>
            {isOpen && (
              <span
                className={`px-2.5 py-0.5 rounded-full border font-mono text-xs font-bold ${
                  gateResult.passed
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-sky-50 text-sky-800 border-sky-200'
                }`}
              >
                Validación de Calidad: {gateResult.score}/100
              </span>
            )}
          </div>
          <h1 className="text-lg md:text-xl font-extrabold text-slate-900">
            {ticket.descripcion_activo || ticket.id_activo} — {ticket.notas || 'Incidente Normativo ESD'}
          </h1>
          <p className="text-xs text-slate-500">
            Estación <span className="font-mono font-bold text-slate-700">{ticket.id_activo}</span> · Origen:{' '}
            <span className="font-semibold text-slate-700">{ticket.origen}</span> · Creado:{' '}
            <span className="font-mono">{ticket.fecha_creacion}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              downloadCertifiedCapa8dPdf({
                idTicket: ticket.id_ticket,
                idActivo: ticket.id_activo,
                descripcionActivo: ticket.descripcion_activo,
                origen: ticket.origen,
                estado: ticket.estado,
                fechaCreacion: ticket.fecha_creacion,
                fechaCierre: ticket.estado === 'CERRADO' ? ticket.fecha_cierre : null,
                sintoma: ticket.notas,
                causaRaiz: ticket.causa_raiz || causaRaiz,
                accionesCorrectivas: ticket.notas_reparacion || acciones,
                medicionCierre: ticket.medicion_cierre || gateResult.medicion_cierre_formatted,
                sopReferencia:
                  ticket.sop_referencia ||
                  (matchedSop ? `${matchedSop.codigo_documento} ${matchedSop.section_ref}` : undefined),
                mfaVerifiedAt: ticket.mfa_verified_at_utc,
                actorEmail,
              });
              toast.success(`Reporte PDF 8D de ${ticket.id_ticket} descargado`);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer inline-flex items-center gap-1.5"
          >
            <BrandIcon name="filePdf" size={13} duotone />
            <span>PDF 8D</span>
          </button>
          {onOpenAssetLifecycle && (
            <button
              type="button"
              onClick={() => onOpenAssetLifecycle(ticket.id_activo)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Vida Útil Estimada e Historial
            </button>
          )}
          {isOpen && (
            <button
              type="button"
              disabled={saving || !gateResult.passed}
              onClick={handleSubmitCertification}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-45"
            >
              {saving ? 'Certificando...' : 'Certificar Cierre CAPA'}
            </button>
          )}
        </div>
      </Card>

      {/* CUERPO 2 COLUMNAS FULL-BLEED: 68% PRINCIPAL + 32% PANEL DERECHO */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* COLUMNA PRINCIPAL (8 / 12 = ~67%) */}
        <Card className="xl:col-span-8 overflow-hidden">
          <div className="flex items-center gap-6 px-5 border-b border-slate-200 bg-slate-50/50">
            {([
              ['evidencia', 'Evidencia y Diagnóstico'],
              ['discusion', `Discusión del Equipo (${discussion.length})`],
              ['historial', 'Historial ISO'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`py-3 text-xs font-bold border-b-2 -mb-px cursor-pointer transition ${
                  activeTab === key
                    ? 'border-[#0f4c81] text-[#0f4c81]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'evidencia' && (
            <div className="p-5 space-y-5">
              {!isOpen ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="text-[11px] font-bold text-emerald-800">Lectura Post-Reparación</div>
                      <div className="font-mono text-lg font-extrabold text-emerald-900 mt-1">
                        {ticket.medicion_cierre || 'Verificada'}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200">
                      <div className="text-[11px] font-bold text-sky-800">Calidad de Cierre IA</div>
                      <div className="font-mono text-lg font-extrabold text-sky-900 mt-1">
                        {ticket.ai_quality_score ?? 92} / 100
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[11px] font-bold text-slate-600">Certificado Por</div>
                      <div className="text-sm font-extrabold text-slate-900 mt-1 truncate">
                        {ticket.reparado_por || 'Ingeniería ESD'}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                      Causa Raíz Certificada
                    </h3>
                    <p className="text-sm text-slate-700 leading-relaxed">{ticket.causa_raiz}</p>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                      Acciones Correctivas Ejecutadas
                    </h3>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {ticket.notas_reparacion || 'Acción correctiva verificada conforme a ANSI/ESD S20.20.'}
                    </p>
                  </div>
                  {(ticket.evidencias || []).length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                        Evidencia Fotográfica en Archivo Certificado Protegido ({(ticket.evidencias || []).length})
                      </h3>
                      <div className="flex flex-wrap gap-3">
                        {(ticket.evidencias || []).map((evUrl, idx) => (
                          <a
                            key={`${evUrl}-${idx}`}
                            href={resolveEvidenceSrc(evUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="block rounded-lg border border-slate-200 overflow-hidden bg-slate-50 hover:border-[#0078D4]"
                          >
                            <img
                              src={resolveEvidenceSrc(evUrl)}
                              alt={`Evidencia ${idx + 1}`}
                              className="w-28 h-20 object-cover"
                            />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {rcaSuggestions.length > 0 && (
                    <CapaRcaSuggestionsPanel
                      ticketId={ticket.id_ticket}
                      suggestions={rcaSuggestions}
                      onApplySuggestion={(_tid, sug) => {
                        setCausaRaiz(sug.causa_raiz);
                        setAcciones(sug.acciones_correctivas);
                        toast.success('Sugerencia RCA aplicada al formulario');
                      }}
                    />
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Categoría de Causa Raíz *</label>
                      <EnterpriseSelect
                        value={causaCategoria}
                        onChange={(v) => setCausaCategoria(v as CapaRootCauseCategory)}
                        options={CAPA_ROOT_CAUSE_CATALOG.map((c) => ({ value: c.value, label: c.label }))}
                        size="sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Componente Afectado *</label>
                      <EnterpriseSelect
                        value={componenteAfectado}
                        onChange={setComponenteAfectado}
                        options={componentOptions.map((c) => ({ value: c.codigo, label: c.nombre }))}
                        size="sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Tipo de Acción Correctiva *</label>
                      <EnterpriseSelect
                        value={accionTipo}
                        onChange={(v) => setAccionTipo(v as CapaCorrectiveActionType)}
                        options={CAPA_ACTION_TYPE_CATALOG.map((a) => ({ value: a.value, label: a.label }))}
                        size="sm"
                      />
                    </div>
                  </div>

                  {accionTipo !== 'BAJA_ACTIVO' && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 items-end">
                      {isIonizer ? (
                        <div className="col-span-2">
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Voltaje Residual Offset Balance (±35 V · STM3.1)
                          </label>
                          <input
                            type="number"
                            step="1"
                            value={voltageOffset}
                            onChange={(e) => setVoltageOffset(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                          />
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">Mantisa (M)</label>
                            <input
                              type="number"
                              step="0.1"
                              value={val1}
                              onChange={(e) => setVal1(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">Exponente (10^n)</label>
                            <input
                              type="number"
                              value={val2}
                              onChange={(e) => setVal2(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                            />
                          </div>
                        </>
                      )}
                      <div className="col-span-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-bold text-slate-500">Vista Científica Post-Reparación</div>
                          <div className="font-mono text-sm font-extrabold text-[#0f4c81]">
                            {isIonizer
                              ? `${Number(voltageOffset) > 0 ? '+' : ''}${voltageOffset || '—'} V (STM3.1)`
                              : `${val1 || '—'} × 10^${val2 || '—'} Ω`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleGenerateAiDraft}
                          className="px-3 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0078d4] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <BrandIcon name="sparkles" size={13} />
                          <span>Redactar con IA</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Diagnóstico de Causa Raíz *
                      </label>
                      <textarea
                        rows={4}
                        value={causaRaiz}
                        onChange={(e) => setCausaRaiz(e.target.value)}
                        placeholder="Describe el origen técnico de la desviación..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Acciones Correctivas Verificadas *
                      </label>
                      <textarea
                        rows={4}
                        value={acciones}
                        onChange={(e) => setAcciones(e.target.value)}
                        placeholder="Detalla la reparación ejecutada y el criterio de liberación..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    {calibratedInstruments.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Instrumento Calibrado NIST (Verificación de Cierre)
                          </label>
                          <EnterpriseSelect
                            value={selectedInstrumentId}
                            onChange={setSelectedInstrumentId}
                            options={[
                              { value: '', label: 'Seleccionar instrumento calibrado...' },
                              ...calibratedInstruments.map((i) => ({
                                value: i.id_instrumento,
                                label: `${i.id_instrumento} · ${i.marca_modelo}`,
                                badge: i.estado,
                                meta: `NIST ${i.certificado_nist} · Vence ${i.fecha_vencimiento}`,
                              })),
                            ]}
                          />
                        </div>
                        <div className="flex items-end">
                          {selectedInstrumentId && (() => {
                            const inst = calibratedInstruments.find((i) => i.id_instrumento === selectedInstrumentId);
                            if (!inst) return null;
                            const expired = inst.estado === 'VENCIDO' || inst.estado === 'FUERA_DE_SERVICIO';
                            return (
                              <span
                                className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold w-full ${
                                  expired
                                    ? 'bg-rose-50 border-rose-300 text-rose-800'
                                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                }`}
                              >
                                {expired
                                  ? `⛔ BLOQUEADO: Certificado ${inst.certificado_nist} venció el ${inst.fecha_vencimiento}`
                                  : `✓ Certificado ${inst.certificado_nist} vigente hasta ${inst.fecha_vencimiento}`}
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">
                        <BrandIcon name="upload" size={13} />
                        <span>Adjuntar Evidencia Fotográfica ({photos.length})</span>
                        <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} className="hidden" />
                      </label>

                      <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/60 text-xs">
                        {!mfaChallengeId ? (
                          <button
                            type="button"
                            disabled={mfaLoading}
                            onClick={handleRequestStepUpMfa}
                            className="inline-flex items-center gap-1.5 font-bold text-indigo-950 hover:text-indigo-700 cursor-pointer disabled:opacity-50"
                          >
                            <BrandIcon name="shield" size={13} />
                            <span>
                              {mfaLoading
                                ? 'Emitiendo desafío MFA...'
                                : 'Solicitar Firma Step-Up MFA (21 CFR Part 11 / ISO 13485)'}
                            </span>
                          </button>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-emerald-800">
                              ✓ MFA TOTP activo ({mfaChallengeId})
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={mfaInputCode}
                              onChange={(e) => setMfaInputCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder="Código 6 dígitos"
                              className="w-28 px-2 py-0.5 rounded border border-indigo-300 bg-white font-mono text-xs text-slate-900"
                            />
                            {mfaPreviewCode && (
                              <span className="text-[10px] font-mono text-indigo-700">
                                TOTP: {mfaPreviewCode}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {photos.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {photos.map((ph, idx) => (
                          <div key={`${ph.name}-${idx}`} className="relative rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
                            <img src={ph.dataUrl} alt={ph.name} className="w-20 h-16 object-cover" />
                            <button
                              type="button"
                              onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/80 text-white text-[10px] font-bold flex items-center justify-center cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {!gateResult.passed && gateResult.issues.length > 0 && (
                      <span className="block text-xs font-semibold text-amber-800">
                        Pendiente para certificar: {gateResult.issues[0]}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'discusion' && (
            <div className="p-5 space-y-4">
              <form onSubmit={handlePostNote} className="flex gap-2">
                <input
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Agregar comentario técnico o actualización de turno..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <button
                  type="submit"
                  disabled={postingNote || !noteInput.trim()}
                  className="px-4 py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0078d4] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {postingNote ? 'Guardando...' : 'Publicar Nota'}
                </button>
              </form>
              <div className="space-y-2.5">
                {discussion.map((d) => (
                  <div key={d.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">
                        {d.author} <span className="text-slate-500 font-medium">· {d.role}</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">{d.timestamp}</span>
                    </div>
                    <p className="text-xs text-slate-700">{d.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'historial' && (
            <div className="p-5 divide-y divide-slate-100 text-xs">
              {realAuditEntries.length > 0 ? (
                realAuditEntries.map((ev) => (
                  <div key={ev.id_evento} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <span className="font-mono font-bold text-slate-800">
                        {String(ev.fecha || '').slice(0, 19).replace('T', ' ')} · {ev.modulo} / {ev.accion}
                      </span>
                      <p className="text-slate-600">{ev.detalle}</p>
                    </div>
                    <div className="text-right">
                      <span className="block text-[11px] font-semibold text-slate-700">{ev.usuario}</span>
                      {ev.record_hash && (
                        <span className="font-mono text-[10px] text-emerald-700">
                          SHA-256: {ev.record_hash.slice(0, 16)}…
                        </span>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-700">{ticket.fecha_creacion} · CREACIÓN</span>
                    <span className="text-slate-600">Ticket originado por {ticket.origen} en {ticket.id_activo}</span>
                  </div>
                  {!isOpen && ticket.fecha_cierre && (
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="font-mono font-bold text-emerald-700">{ticket.fecha_cierre} · CERTIFICACIÓN</span>
                      <span className="text-emerald-800 font-semibold">
                        Estación liberada · Puntaje de Calidad: {ticket.ai_quality_score ?? 'N/D'}/100
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </Card>

        {/* PANEL LATERAL DERECHO (4 / 12 = ~33% — METADATOS, SLA Y TRAZABILIDAD) */}
        <Card className="xl:col-span-4 p-4 space-y-4">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 mb-2">Metadatos y Trazabilidad</h2>
            <div className="divide-y divide-slate-100 text-xs">
              <div className="py-2 flex justify-between gap-2">
                <span className="text-slate-500">Folio</span>
                <span className="font-mono font-bold text-slate-900">{ticket.id_ticket}</span>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-slate-500">Activo EPA</span>
                <span className="font-mono font-bold text-[#0f4c81]">{ticket.id_activo}</span>
              </div>
              {ticket.org_node_path && (
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-slate-500">Cuadrante / Ruta</span>
                  <span className="font-mono font-bold text-slate-800">{ticket.org_node_path}</span>
                </div>
              )}
              <div className="py-2 flex justify-between gap-2">
                <span className="text-slate-500">Disciplina</span>
                <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold text-[11px]">
                  {ticket.disciplina_responsable || 'MANTENIMIENTO'}
                </span>
              </div>
              {ticket.asignado_a_nombre && (
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-slate-500">Responsable</span>
                  <span className="font-semibold text-slate-800">{ticket.asignado_a_nombre}</span>
                </div>
              )}
              {isOpen && onRouteTicket && (
                <div className="py-2.5 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Enrutar a Disciplina Inter-Área
                  </label>
                  <div className="flex gap-1.5">
                    <div className="flex-1">
                      <EnterpriseSelect
                        value={routingDiscipline}
                        onChange={(v) => setRoutingDiscipline(v as MultidisciplinaryDiscipline)}
                        options={[
                          { value: 'CALIDAD', label: 'Calidad' },
                          { value: 'MANTENIMIENTO', label: 'Mantenimiento' },
                          { value: 'INGENIERIA', label: 'Ingeniería' },
                          { value: 'PRODUCCION', label: 'Producción' },
                        ]}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={routingBusy}
                      onClick={async () => {
                        setRoutingBusy(true);
                        try {
                          const matchedTeam = teams.find((t) => t.disciplina === routingDiscipline);
                          await onRouteTicket({
                            id_ticket: ticket.id_ticket,
                            disciplina_responsable: routingDiscipline,
                            team_id: matchedTeam?.team_id,
                          });
                        } finally {
                          setRoutingBusy(false);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {routingBusy ? '...' : 'Enrutar'}
                    </button>
                  </div>
                </div>
              )}
              <div className="py-2 flex justify-between gap-2">
                <span className="text-slate-500">Categoría</span>
                <span className="font-semibold text-slate-800">{ticket.tipo_activo || 'ESTACION_EPA'}</span>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-slate-500">Norma Aplicable</span>
                <span className="font-semibold text-slate-800">ANSI/ESD S20.20</span>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-slate-500">Estado SLA</span>
                <span className={`font-mono font-bold ${isOpen ? 'text-amber-700' : 'text-emerald-700'}`}>
                  {isOpen ? 'En Atención Activa' : 'Cumplido y Cerrado'}
                </span>
              </div>
            </div>
          </div>

          {matchedSop && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
              <div className="text-[11px] font-bold text-emerald-800">
                {AUTHORITY_TIER_LABELS[matchedSop.authority_tier]}
              </div>
              <div className="text-xs font-extrabold text-slate-900">
                {matchedSop.codigo_documento} · {matchedSop.titulo}
              </div>
              {matchedSop.section_ref && (
                <div className="font-mono text-[11px] text-emerald-700">{matchedSop.section_ref}</div>
              )}
              {matchedSop.excerpt && (
                <p className="text-[11px] text-slate-600 line-clamp-3 pt-1">{matchedSop.excerpt}</p>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
