import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  CalibratedInstrumentDto,
  CapaTicketDto,
  DashboardAuditRecordDto,
  DashboardStationDto,
  InspectionExecutionMode,
  KioskAuditAnswerPayload,
  OrgHierarchyLevelLabelsConfig,
  QualityMetricPayload,
  QualityProtocolPayload,
  QualityQuestionOption,
} from '../../core/types/domain';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { EsdAssetIcon, getEsdAssetCategoryMeta } from '../../shared/ui/EsdAssetIcon';
import { EvidenceCaptureField } from './components/EvidenceCaptureField';
import {
  KioskEmployeePinGate,
  type KioskAuthenticatedOperator,
} from './components/KioskEmployeePinGate';
import {
  type CapturedEvidenceItem,
  getPrimaryEvidenceUrl,
  summarizeCapturedEvidences,
} from './evidenceHelpers';

export interface KioskAuditViewProps {
  stations: DashboardStationDto[];
  recentAudits?: DashboardAuditRecordDto[];
  capaTickets?: CapaTicketDto[];
  calibratedInstruments?: CalibratedInstrumentDto[];
  orgLevelLabels?: OrgHierarchyLevelLabelsConfig;
  preselectedAssetId?: string;
  preselectedMode?: InspectionExecutionMode;
  onAuditCompleted: () => Promise<void> | void;
  onOpenCopilot?: (assetId?: string) => void;
  onOpenCapaTicket?: (ticketId: string) => void;
  onNavigateToCapa?: () => void;
}

interface WizardStep {
  key: string;
  question: QualityMetricPayload;
  iteration: number;
  totalIterations: number;
  minOverride?: number | null;
  maxOverride?: number | null;
}

interface StepInputState {
  val1: string;
  val2: string;
  selectedMulti: string[];
  gridAnswers: Record<string, string>;
  fileName: string;
  evidences: CapturedEvidenceItem[];
}

type KioskScreenState = 'SCAN' | 'SELECT_MODE' | 'AUDITING' | 'SUCCESS';

function parseLimitNumber(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function getBooleanOptions(q: QualityMetricPayload): QualityQuestionOption[] {
  if (q.config?.opciones && q.config.opciones.length > 0) return q.config.opciones;
  return [
    { label: 'Cumple / Pasa', evaluacion: 'PASS' },
    { label: 'No Cumple / Falla', evaluacion: 'FAIL' },
  ];
}

function evaluateStepAnswer(
  step: WizardStep,
  input: StepInputState
): { valid: boolean; cumple: boolean; display: string; log10: number | null; badgeText: string } {
  const q = step.question;
  const tipo = q.tipo_dato;

  if (tipo === 'CIENTIFICA') {
    const m = Number(input.val1);
    const exp = Number(input.val2);
    if (input.val1 === '' || input.val2 === '' || !Number.isFinite(m) || !Number.isFinite(exp)) {
      return { valid: false, cumple: true, display: '', log10: null, badgeText: '' };
    }
    const val = m * Math.pow(10, exp);
    const min = step.minOverride ?? parseLimitNumber(q.valor_min) ?? 1e6;
    const max = step.maxOverride ?? parseLimitNumber(q.valor_max) ?? 1e9;
    const cumple = val >= min && val <= max;
    const log10 = Number(Math.log10(Math.max(1e-6, val)).toFixed(2));
    return {
      valid: true,
      cumple,
      display: `${m} × 10^${exp} ${q.unidad_medida || 'Ω'}`.trim(),
      log10,
      badgeText: cumple
        ? `CUMPLE NORMA (log10 = ${log10})`
        : val > max
          ? `FALLA: Excede límite superior (${max.toExponential(1)})`
          : `FALLA: Debajo del límite inferior (${min.toExponential(1)})`,
    };
  }

  if (tipo === 'NUMERICA') {
    const val = Number(input.val1);
    if (input.val1 === '' || !Number.isFinite(val)) {
      return { valid: false, cumple: true, display: '', log10: null, badgeText: '' };
    }
    const min = step.minOverride ?? parseLimitNumber(q.valor_min);
    const max = step.maxOverride ?? parseLimitNumber(q.valor_max);
    const cumple = (min === null || val >= min) && (max === null || val <= max);
    return {
      valid: true,
      cumple,
      display: `${val} ${q.unidad_medida || ''}`.trim(),
      log10: null,
      badgeText: cumple ? 'CUMPLE RANGO NORMATIVO' : 'FUERA DE TOLERANCIA NORMATIVA',
    };
  }

  if (tipo === 'BOOLEANA' || tipo === 'SELECCION_UNICA' || tipo === 'DESPLEGABLE') {
    if (!input.val1) return { valid: false, cumple: true, display: '', log10: null, badgeText: '' };
    const opts = getBooleanOptions(q);
    const matched = opts.find((o) => o.label === input.val1);
    const cumple = matched ? matched.evaluacion !== 'FAIL' : input.val1 !== 'FAIL';
    return {
      valid: true,
      cumple,
      display: input.val1,
      log10: null,
      badgeText: cumple ? 'CONFORME' : 'HALLAZGO DETECTADO (APERTURA CAPA)',
    };
  }

  if (tipo === 'CASILLAS') {
    if (input.selectedMulti.length === 0) return { valid: false, cumple: true, display: '', log10: null, badgeText: '' };
    const opts = q.config?.opciones || [];
    const hasFail = input.selectedMulti.some((lbl) => opts.find((o) => o.label === lbl)?.evaluacion === 'FAIL');
    return {
      valid: true,
      cumple: !hasFail,
      display: input.selectedMulti.join(', '),
      log10: null,
      badgeText: !hasFail ? 'SELECCIÓN CONFORME' : 'INCLUYE CONDICIÓN DE FALLA',
    };
  }

  if (tipo === 'CUADRICULA') {
    const filas = q.config?.cuadricula?.filas || [];
    const answered = filas.filter((f) => Boolean(input.gridAnswers[f]));
    if (answered.length < filas.length) return { valid: false, cumple: true, display: '', log10: null, badgeText: '' };
    const hasFail = Object.values(input.gridAnswers).some((v) => /falla|fail|no/i.test(v));
    return {
      valid: true,
      cumple: !hasFail,
      display: Object.entries(input.gridAnswers).map(([k, v]) => `${k}: ${v}`).join(' | '),
      log10: null,
      badgeText: !hasFail ? 'MATRIZ CONFORME' : 'MATRIZ CON PUNTO EN FALLA',
    };
  }

  if (tipo === 'ARCHIVO_EVIDENCIA') {
    const count = input.evidences?.length || 0;
    const summary = count > 0 ? summarizeCapturedEvidences(input.evidences) : input.fileName || input.val1;
    const hasFile = count > 0 || Boolean(input.fileName || input.val1);
    return {
      valid: hasFile || !q.obligatoria,
      cumple: true,
      display: summary || 'Sin archivo',
      log10: null,
      badgeText: hasFile ? `EVIDENCIA ADJUNTA${count > 1 ? ` (${count})` : ''}` : '',
    };
  }

  const textVal = input.val1.trim();
  return {
    valid: Boolean(textVal) || !q.obligatoria,
    cumple: true,
    display: textVal || 'N/A',
    log10: null,
    badgeText: textVal ? 'CAPTURADO' : '',
  };
}

export const KioskAuditView: React.FC<KioskAuditViewProps> = ({
  stations,
  recentAudits = [],
  capaTickets = [],
  calibratedInstruments = [],
  orgLevelLabels,
  preselectedAssetId,
  preselectedMode,
  onAuditCompleted,
  onOpenCopilot,
  onOpenCapaTicket,
  onNavigateToCapa,
}) => {
  const { repositories, isReadOnlyBillingLock } = useEnterpriseContext();
  const [screen, setScreen] = useState<KioskScreenState>('SCAN');
  const [scanInput, setScanInput] = useState(preselectedAssetId || '');
  const [quickFilter, setQuickFilter] = useState<'ALL' | 'DUE' | 'FAIL_CAPA' | 'EXPIRING' | 'COMPLIANT'>('ALL');
  const [loadingStation, setLoadingStation] = useState(false);
  const [stationData, setStationData] = useState<{
    activo?: DashboardStationDto;
    formulario?: QualityProtocolPayload;
    preguntas?: QualityMetricPayload[];
  } | null>(null);
  const [execMode, setExecMode] = useState<InspectionExecutionMode>(preselectedMode || 'AUDITORIA');
  const [stepIdx, setStepIdx] = useState(0);
  const [inputsByStep, setInputsByStep] = useState<Record<string, StepInputState>>({});
  const [notes, setNotes] = useState('');
  const [instrumentId, setInstrumentId] = useState('');
  const [instrumentCalUntil, setInstrumentCalUntil] = useState('');
  const [floorEvidences, setFloorEvidences] = useState<CapturedEvidenceItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<{ ok: boolean; message: string; hasFailure: boolean } | null>(null);
  const [kioskOperator, setKioskOperator] = useState<KioskAuthenticatedOperator | null>(null);
  const startedAtRef = useRef<number>(Date.now());

  const loadStationByCode = async (code: string, autoStartMode?: InspectionExecutionMode) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setLoadingStation(true);
    try {
      const res = await repositories.kiosk.getStation(clean);
      if (res?.success && res.activo) {
        setStationData(res);
        setInputsByStep({});
        setStepIdx(0);
        setNotes('');
        setFloorEvidences([]);
        if (autoStartMode) {
          setExecMode(autoStartMode);
          startedAtRef.current = Date.now();
          setScreen('AUDITING');
        } else {
          setScreen('SELECT_MODE');
        }
      } else {
        toast.error('Estación no encontrada', { description: res?.error || `No existe el código ${clean}.` });
      }
    } finally {
      setLoadingStation(false);
    }
  };

  useEffect(() => {
    if (preselectedAssetId) {
      setScanInput(preselectedAssetId);
      loadStationByCode(preselectedAssetId, preselectedMode);
    }
  }, [preselectedAssetId, preselectedMode]);

  const stepsQueue = useMemo<WizardStep[]>(() => {
    if (!stationData?.preguntas) return [];
    const relations = stationData.formulario?.relaciones || [];
    const relMap = new Map(relations.map((r) => [r.id_pregunta, r]));
    const queue: WizardStep[] = [];

    for (const q of stationData.preguntas) {
      const qid = q.id_pregunta || q.texto_pregunta;
      const rel = relMap.get(qid);
      if (rel) {
        if (execMode === 'AUDITORIA' && !rel.aplica_auditoria) continue;
        if (execMode === 'VERIFICACION' && !rel.aplica_verificacion) continue;
      }
      const totalIter = execMode === 'VERIFICACION' ? 1 : Math.max(1, rel?.num_iteraciones || 1);
      for (let i = 1; i <= totalIter; i++) {
        queue.push({
          key: `${qid}__${i}`,
          question: q,
          iteration: i,
          totalIterations: totalIter,
          minOverride: parseLimitNumber(rel?.limite_inferior),
          maxOverride: parseLimitNumber(rel?.limite_superior),
        });
      }
    }
    return queue;
  }, [stationData, execMode]);

  const currentStep = stepsQueue[stepIdx];
  const currentInput: StepInputState = (currentStep && inputsByStep[currentStep.key]) || {
    val1: currentStep?.question.tipo_dato === 'FECHA' && currentStep.question.config?.tiempo?.default_now
      ? new Date().toISOString().slice(0, 10)
      : currentStep?.question.tipo_dato === 'HORA' && currentStep.question.config?.tiempo?.default_now
        ? new Date().toTimeString().slice(0, 5)
        : '',
    val2: currentStep?.question.tipo_dato === 'CIENTIFICA' ? '7' : '',
    selectedMulti: [],
    gridAnswers: {},
    fileName: '',
    evidences: [],
  };

  const setCurrentInput = (patch: Partial<StepInputState>) => {
    if (!currentStep) return;
    setInputsByStep((prev) => ({
      ...prev,
      [currentStep.key]: { ...currentInput, ...patch },
    }));
  };

  const liveEval = currentStep ? evaluateStepAnswer(currentStep, currentInput) : null;
  const isLastStep = stepIdx >= stepsQueue.length - 1;
  const progressPct = stepsQueue.length > 0 ? Math.round(((stepIdx + 1) / stepsQueue.length) * 100) : 0;

  const resetKiosco = () => {
    setScreen('SCAN');
    setStationData(null);
    setScanInput('');
    setInputsByStep({});
    setStepIdx(0);
    setNotes('');
    setFloorEvidences([]);
    setInstrumentId('');
    setInstrumentCalUntil('');
    setLastResult(null);
  };

  const handleFinishAudit = async () => {
    if (!stationData?.activo) return;
    const matchedInst = calibratedInstruments.find((i) => i.id_instrumento === instrumentId);
    if (matchedInst && (matchedInst.estado === 'VENCIDO' || matchedInst.estado === 'FUERA_DE_SERVICIO')) {
      toast.error('Bloqueo Metrológico ANSI/ESD S20.20', {
        description: `El instrumento ${matchedInst.id_instrumento} (${matchedInst.certificado_nist}) está ${matchedInst.estado}. Selecciona un equipo con calibración vigente.`,
      });
      return;
    }
    setSubmitting(true);
    try {
      const stepEvidencesAll: CapturedEvidenceItem[] = [];
      const respuestas: KioskAuditAnswerPayload[] = stepsQueue.map((st) => {
        const inp = inputsByStep[st.key] || {
          val1: '',
          val2: '',
          selectedMulti: [],
          gridAnswers: {},
          fileName: '',
          evidences: [],
        };
        if (inp.evidences?.length) {
          stepEvidencesAll.push(...inp.evidences);
        }
        const ev = evaluateStepAnswer(st, inp);
        return {
          id_pregunta: st.question.id_pregunta || st.key,
          valor_medido: ev.display || 'N/A',
          valor_log10: ev.log10,
          cumple: ev.cumple,
        };
      });
      const hasFailure = respuestas.some((r) => !r.cumple);
      const elapsedMin = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 60000));
      const primaryEvidenceUrl =
        getPrimaryEvidenceUrl(floorEvidences) || getPrimaryEvidenceUrl(stepEvidencesAll);
      const allEvidenceUrls = Array.from(
        new Set(
          [...floorEvidences, ...stepEvidencesAll]
            .map((ev) => ev.url || '')
            .filter(Boolean)
        )
      );

      const res = await repositories.kiosk.submitAudit({
        id_activo: stationData.activo.id_activo,
        id_formulario: stationData.formulario?.id_formulario || 'FRM-S2020-DIARIO',
        modo_ejecucion: execMode,
        respuestas,
        notas_generales: notes.trim() || undefined,
        evidencia_url: primaryEvidenceUrl,
        ...( {
          minutos_ciclo: elapsedMin,
          evidencias: allEvidenceUrls,
          instrument_id: instrumentId.trim() || undefined,
          instrument_cal_valid_until: instrumentCalUntil.trim() || undefined,
          operator_employee_number: kioskOperator?.employee_number || undefined,
          operator_nombre: kioskOperator?.nombre || undefined,
          auth_method: kioskOperator?.auth_method || undefined,
        } as Record<string, unknown> ),
      });

      if (res?.success) {
        setLastResult({ ok: true, message: res.message || 'Auditoría sincronizada.', hasFailure });
        setScreen('SUCCESS');
        if (kioskOperator?.auto_lock_after_audit) {
          setKioskOperator(null);
        }
        toast.success(hasFailure ? 'Falla registrada · Ticket CAPA abierto' : 'Auditoría aprobada S20.20', {
          description: res.message,
        });
        await onAuditCompleted();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextStep = () => {
    if (!currentStep) return;
    if (!liveEval?.valid && currentStep.question.obligatoria !== false) {
      toast.warning('Captura requerida', { description: 'Ingresa una lectura o selección válida antes de continuar.' });
      return;
    }
    const strictRule = currentStep.question.config?.validacion?.activa
      ? currentStep.question.config.validacion.reglas?.find((r) => r.modo_incumplimiento === 'STRICT_BLOCK')
      : undefined;
    if (strictRule && liveEval && !liveEval.cumple && !notes.trim()) {
      toast.error('Candado Estricto (STRICT_BLOCK)', {
        description:
          strictRule.mensaje_incumplimiento ||
          'Lectura fuera de especificación con bloqueo estricto: documenta obligatoriamente las notas de hallazgo antes de continuar.',
      });
      return;
    }
    if (isLastStep) {
      handleFinishAudit();
    } else {
      setStepIdx((i) => i + 1);
    }
  };

  const stationById = useMemo(
    () => new Map(stations.map((s) => [s.id_activo, s])),
    [stations]
  );

  const openCapaByAssetId = useMemo(() => {
    const map = new Map<string, CapaTicketDto[]>();
    for (const t of capaTickets) {
      if (t.estado === 'CERRADO') continue;
      const list = map.get(t.id_activo) || [];
      list.push(t);
      map.set(t.id_activo, list);
    }
    return map;
  }, [capaTickets]);

  const latestRetroFeedback = useMemo(() => {
    const sortedAudits = [...recentAudits]
      .filter((a) => stationById.has(a.id_activo) || Boolean(a.id_activo))
      .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));

    if (sortedAudits.length > 0) {
      const latest = sortedAudits[0];
      const st = stationById.get(latest.id_activo);
      return {
        kind: 'AUDIT' as const,
        assetId: latest.id_activo,
        title: st?.descripcion || latest.id_activo,
        area: st?.nombre_area || st?.id_area || 'Zona EPA',
        tipoActivo: st?.tipo_activo || 'Tapete',
        status: String(latest.dictamen || st?.estado_kpi || 'CUMPLE').toUpperCase(),
        reading: latest.lectura_resumen || st?.ultima_lectura || 'Sin lectura',
        timestamp: latest.fecha,
        actor: latest.auditor || 'Inspector ESD',
        mode: latest.modo_ejecucion || 'AUDITORIA',
      };
    }

    if (stations.length > 0) {
      const sortedStations = [...stations].sort((a, b) =>
        String(b.ultima_auditoria || b.id_activo).localeCompare(String(a.ultima_auditoria || a.id_activo))
      );
      const st = sortedStations[0];
      return {
        kind: 'ASSET' as const,
        assetId: st.id_activo,
        title: st.descripcion,
        area: st.nombre_area || st.id_area || 'Zona EPA',
        tipoActivo: st.tipo_activo,
        status: String(st.estado_kpi || 'PENDIENTE').toUpperCase(),
        reading: st.ultima_lectura || 'Sin lectura registrada',
        timestamp: st.ultima_auditoria || 'Registro reciente',
        actor: 'Alta en inventario',
        mode: 'ACTIVO',
      };
    }
    return null;
  }, [recentAudits, stations, stationById]);

  const capaFailureAlerts = useMemo(() => {
    const items: Array<{
      key: string;
      ticketId?: string;
      assetId: string;
      stationName: string;
      area: string;
      badge: string;
      readingOrNote: string;
      createdAt?: string;
      severity: 'CRITICAL' | 'WARNING';
    }> = [];
    const seenAssets = new Set<string>();

    const openTickets = [...capaTickets]
      .filter((t) => t.estado !== 'CERRADO')
      .sort((a, b) => String(b.fecha_creacion || '').localeCompare(String(a.fecha_creacion || '')));

    for (const t of openTickets) {
      const st = stationById.get(t.id_activo);
      seenAssets.add(t.id_activo);
      items.push({
        key: `capa-${t.id_ticket}`,
        ticketId: t.id_ticket,
        assetId: t.id_activo,
        stationName: st?.descripcion || t.id_activo,
        area: st?.nombre_area || st?.id_area || t.id_area || 'Zona EPA',
        badge: t.estado === 'EN_VERIFICACION' ? 'EN VERIFICACIÓN CAPA' : 'CAPA ABIERTO',
        readingOrNote: t.lectura_resumen || t.sintoma_notas || st?.ultima_lectura || 'Desviación ESD pendiente de cierre',
        createdAt: t.fecha_creacion,
        severity: 'CRITICAL',
      });
    }

    for (const st of stations) {
      if (seenAssets.has(st.id_activo)) continue;
      if (st.estado_kpi === 'FALLA' || st.estado_kpi === 'VENCIDO') {
        items.push({
          key: `st-${st.id_activo}`,
          assetId: st.id_activo,
          stationName: st.descripcion,
          area: st.nombre_area || st.id_area || 'Zona EPA',
          badge: st.estado_kpi === 'FALLA' ? 'FALLA ESD ACTIVA' : 'VIGENCIA VENCIDA',
          readingOrNote: st.ultima_lectura || 'Requiere auditoría de verificación inmediata',
          createdAt: st.ultima_auditoria || undefined,
          severity: st.estado_kpi === 'FALLA' ? 'CRITICAL' : 'WARNING',
        });
      }
    }

    return items;
  }, [capaTickets, stations, stationById]);

  const filterCounts = useMemo(
    () => ({
      all: stations.length,
      due: stations.filter(
        (s) =>
          s.estado_kpi === 'FALLA' ||
          s.estado_kpi === 'VENCIDO' ||
          s.estado_kpi === 'POR_VENCER' ||
          openCapaByAssetId.has(s.id_activo)
      ).length,
      failCapa: stations.filter(
        (s) => s.estado_kpi === 'FALLA' || s.estado_kpi === 'VENCIDO' || openCapaByAssetId.has(s.id_activo)
      ).length,
      expiring: stations.filter((s) => s.estado_kpi === 'POR_VENCER').length,
      compliant: stations.filter((s) => s.estado_kpi === 'CUMPLE').length,
    }),
    [stations, openCapaByAssetId]
  );

  const visibleQuickStations = useMemo(() => {
    if (quickFilter === 'DUE') {
      return stations.filter(
        (s) =>
          s.estado_kpi === 'FALLA' ||
          s.estado_kpi === 'VENCIDO' ||
          s.estado_kpi === 'POR_VENCER' ||
          openCapaByAssetId.has(s.id_activo)
      );
    }
    if (quickFilter === 'FAIL_CAPA') {
      return stations.filter(
        (s) => s.estado_kpi === 'FALLA' || s.estado_kpi === 'VENCIDO' || openCapaByAssetId.has(s.id_activo)
      );
    }
    if (quickFilter === 'EXPIRING') {
      return stations.filter((s) => s.estado_kpi === 'POR_VENCER');
    }
    if (quickFilter === 'COMPLIANT') {
      return stations.filter((s) => s.estado_kpi === 'CUMPLE');
    }
    return stations;
  }, [stations, quickFilter, openCapaByAssetId]);

  const statusPillClass = (kpi?: string) => {
    const k = String(kpi || '').toUpperCase();
    if (k === 'CUMPLE') return 'bg-emerald-50 border-emerald-200 text-emerald-800';
    if (k === 'POR_VENCER') return 'bg-amber-50 border-amber-200 text-amber-800';
    if (k === 'FALLA' || k === 'VENCIDO') return 'bg-rose-50 border-rose-200 text-rose-800';
    return 'bg-slate-100 border-slate-200 text-slate-700';
  };

  return (
    <div className="w-full space-y-4">
      <KioskEmployeePinGate
        activeOperator={kioskOperator}
        plantId={stationData?.activo?.id_planta || stations[0]?.id_planta}
        assetId={stationData?.activo?.id_activo}
        onAuthenticated={(op) => setKioskOperator(op)}
        onLocked={() => setKioskOperator(null)}
      />
      {/* PANTALLA 1: DISPOSICIÓN VERTICAL — TERMINAL SUPERIOR + RETROALIMENTACIÓN / CIERRE CAPA + ACCESO RÁPIDO INFERIOR */}
      {screen === 'SCAN' && (
        <div className="space-y-4 w-full">
          {/* 1. TERMINAL DE AUDITORÍA Y VERIFICACIÓN (ANCHO COMPLETO SUPERIOR) */}
          <div className="rounded-2xl p-5 sm:p-6 bg-slate-900 text-white border border-slate-800 shadow-lg">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
              <div className="xl:col-span-7 space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--token-brand-primary)] flex items-center justify-center shadow-lg shrink-0">
                    <BrandIcon name="qr" size={24} className="text-white" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                      Auditorías y Verificaciones ESD
                    </h2>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Escanea código QR / Code 128 o ingresa el folio del activo para iniciar inspección ANSI/ESD S20.20.
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadStationByCode(scanInput);
                  }}
                  className="flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value.toUpperCase())}
                    placeholder="ESCANEA O INGRESA FOLIO (EJ. ESD-0001)"
                    className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 font-mono text-sm sm:text-base font-bold uppercase text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={loadingStation || !scanInput.trim()}
                    className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs disabled:opacity-40 cursor-pointer shrink-0 transition"
                  >
                    {loadingStation ? 'Buscando...' : 'Iniciar Inspección'}
                  </button>
                </form>
              </div>

              <div className="xl:col-span-5 space-y-3 xl:border-l xl:border-slate-800 xl:pl-5">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
                    <div className="text-lg font-extrabold font-mono text-emerald-400">
                      {filterCounts.compliant}
                    </div>
                    <div className="text-[10px] font-bold text-slate-300 uppercase">En Norma</div>
                  </div>
                  <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
                    <div className="text-lg font-extrabold font-mono text-amber-400">
                      {filterCounts.expiring}
                    </div>
                    <div className="text-[10px] font-bold text-slate-300 uppercase">Por Vencer</div>
                  </div>
                  <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
                    <div className="text-lg font-extrabold font-mono text-rose-400">
                      {filterCounts.failCapa}
                    </div>
                    <div className="text-[10px] font-bold text-slate-300 uppercase">Críticas / CAPA</div>
                  </div>
                </div>

                {onOpenCopilot && (
                  <button
                    type="button"
                    onClick={() => onOpenCopilot()}
                    className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <BrandIcon name="sparkles" size={14} />
                    <span>Consultar Guía Normativa en Copiloto IA</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 2. CINTA PERMANENTE DE RETROALIMENTACIÓN OPERATIVA (ÚLTIMO ACTIVO + FALLAS PARA CIERRE CAPA) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            {/* Retroalimentación A: Último activo registrado / auditado */}
            <Card className="p-4 border-l-4 border-l-[#0F4C81] bg-gradient-to-r from-sky-50/60 via-white to-white flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#0078D4]" />
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0F4C81]">
                    {latestRetroFeedback?.kind === 'AUDIT'
                      ? 'Retroalimentación · Última Verificación Registrada'
                      : 'Retroalimentación · Último Activo Registrado'}
                  </span>
                </div>
                {latestRetroFeedback?.timestamp && (
                  <span className="text-[10px] font-mono text-slate-500">
                    {latestRetroFeedback.timestamp.slice(0, 16).replace('T', ' ')}
                  </span>
                )}
              </div>

              {latestRetroFeedback ? (
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-sky-100/80 border border-sky-200 text-[#0F4C81] flex items-center justify-center shrink-0">
                      <EsdAssetIcon
                        tipoActivo={latestRetroFeedback.tipoActivo}
                        descripcion={latestRetroFeedback.title}
                        size={20}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-extrabold text-[#0F4C81]">
                          {latestRetroFeedback.assetId}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${statusPillClass(
                            latestRetroFeedback.status
                          )}`}
                        >
                          {latestRetroFeedback.status}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-slate-700">
                          {latestRetroFeedback.reading}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 truncate mt-0.5">
                        {latestRetroFeedback.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {latestRetroFeedback.area} · {latestRetroFeedback.actor}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadStationByCode(latestRetroFeedback.assetId)}
                    className="px-3 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-[11px] font-bold cursor-pointer shrink-0 transition"
                  >
                    Verificar →
                  </button>
                </div>
              ) : (
                <div className="text-xs text-slate-500">
                  Aún no hay activos ni auditorías registradas en este alcance.
                </div>
              )}
            </Card>

            {/* Retroalimentación B: Alertas de fallas y cierre CAPA */}
            <Card
              className={`p-4 border-l-4 flex flex-col justify-between gap-2.5 ${
                capaFailureAlerts.length > 0
                  ? 'border-l-rose-500 bg-gradient-to-r from-rose-50/70 via-white to-white'
                  : 'border-l-emerald-500 bg-gradient-to-r from-emerald-50/60 via-white to-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <BrandIcon
                    name={capaFailureAlerts.length > 0 ? 'alert' : 'checkCircle'}
                    size={14}
                    className={capaFailureAlerts.length > 0 ? 'text-rose-600' : 'text-emerald-600'}
                  />
                  <span
                    className={`text-[11px] font-extrabold uppercase tracking-wider ${
                      capaFailureAlerts.length > 0 ? 'text-rose-800' : 'text-emerald-800'
                    }`}
                  >
                    Alertas de Fallas y Cierre CAPA ({capaFailureAlerts.length})
                  </span>
                </div>
                {onNavigateToCapa && capaFailureAlerts.length > 0 && (
                  <button
                    type="button"
                    onClick={onNavigateToCapa}
                    className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                  >
                    Ir a Gestión CAPA →
                  </button>
                )}
              </div>

              {capaFailureAlerts.length === 0 ? (
                <div className="text-xs font-semibold text-emerald-800">
                  Sin fallas ESD activas ni tickets CAPA pendientes de cierre en piso.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[124px] overflow-y-auto pr-1">
                  {capaFailureAlerts.slice(0, 4).map((al) => (
                    <div
                      key={al.key}
                      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-lg border border-rose-200/80 bg-white/90 px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-extrabold text-rose-700">
                            {al.ticketId || al.assetId}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-extrabold">
                            {al.badge}
                          </span>
                          <span className="text-[11px] font-bold text-slate-800 truncate">
                            {al.stationName}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {al.area} · {al.readingOrNote}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => loadStationByCode(al.assetId, 'VERIFICACION')}
                          className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[10px] font-bold cursor-pointer"
                        >
                          Re-auditar
                        </button>
                        {al.ticketId && onOpenCapaTicket && (
                          <button
                            type="button"
                            onClick={() => onOpenCapaTicket(al.ticketId!)}
                            className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Cerrar CAPA
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* 3. ACCESO RÁPIDO A ESTACIONES EN PISO (ANCHO COMPLETO INFERIOR + FILTROS RÁPIDOS CON ETIQUETAS) */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Acceso rápido a estaciones en piso ({visibleQuickStations.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Filtra por etiqueta operativa y selecciona cualquier estación para iniciar su auditoría o verificación rápida.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                {(
                  [
                    ['ALL', `Todas (${filterCounts.all})`, 'bg-[#0F4C81] text-white border-[#0F4C81]', 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'],
                    ['DUE', `Prioritarias (${filterCounts.due})`, 'bg-rose-600 text-white border-rose-600', 'bg-rose-50/70 text-rose-800 border-rose-200 hover:bg-rose-100'],
                    ['FAIL_CAPA', `Falla / CAPA (${filterCounts.failCapa})`, 'bg-red-700 text-white border-red-700', 'bg-red-50/70 text-red-800 border-red-200 hover:bg-red-100'],
                    ['EXPIRING', `Por Vencer (${filterCounts.expiring})`, 'bg-amber-600 text-white border-amber-600', 'bg-amber-50/70 text-amber-900 border-amber-200 hover:bg-amber-100'],
                    ['COMPLIANT', `En Norma (${filterCounts.compliant})`, 'bg-emerald-600 text-white border-emerald-600', 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100'],
                  ] as const
                ).map(([key, label, activeCls, idleCls]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setQuickFilter(key)}
                    className={`px-3 py-1.5 rounded-full border text-[11px] font-bold cursor-pointer transition ${
                      quickFilter === key ? activeCls : idleCls
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {visibleQuickStations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-8 text-center text-xs text-slate-500">
                No hay estaciones que coincidan con la etiqueta seleccionada.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {visibleQuickStations.map((st) => {
                  const catMeta = getEsdAssetCategoryMeta(st.tipo_activo, st.descripcion);
                  const openCapas = openCapaByAssetId.get(st.id_activo) || [];
                  return (
                    <button
                      key={st.id_activo}
                      type="button"
                      onClick={() => loadStationByCode(st.id_activo)}
                      className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-[var(--token-brand-primary)] hover:bg-blue-50/30 transition space-y-2.5 cursor-pointer group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${catMeta.accentBg} ${catMeta.accentText}`}>
                          <EsdAssetIcon tipoActivo={st.tipo_activo} descripcion={st.descripcion} size={18} />
                        </span>
                        <div className="flex flex-wrap justify-end gap-1">
                          {openCapas.length > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-rose-600 text-white shrink-0">
                              CAPA ({openCapas.length})
                            </span>
                          )}
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${statusPillClass(st.estado_kpi)}`}>
                            {st.estado_kpi}
                          </span>
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-extrabold text-[var(--token-brand-primary)]">
                          {st.id_activo}
                        </div>
                        <div className="text-xs font-bold text-slate-900 group-hover:text-[var(--token-brand-primary)] truncate">
                          {st.descripcion}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {st.nombre_area || st.id_area}
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] font-mono text-slate-500">
                        <span>{catMeta.shortLabel}</span>
                        <span className="font-bold text-slate-700">{st.ultima_lectura || 'Sin lectura'}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* PANTALLA 2: SELECCIÓN DE MODO (FULL-WIDTH 40% / 60% SIN COLISIÓN .mwg-card) */}
      {screen === 'SELECT_MODE' && stationData?.activo && (() => {
        const catMeta = getEsdAssetCategoryMeta(stationData.activo.tipo_activo, stationData.activo.descripcion);
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch w-full">
            <div className="lg:col-span-5 rounded-2xl p-6 bg-slate-900 text-white border border-slate-800 shadow-lg flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
                    Estación Identificada
                  </span>
                  <span className="font-mono text-xs text-slate-400">{catMeta.shortLabel}</span>
                </div>
                <div className="flex items-center gap-3.5">
                  <span className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 text-cyan-300 flex items-center justify-center shrink-0">
                    <EsdAssetIcon tipoActivo={stationData.activo.tipo_activo} descripcion={stationData.activo.descripcion} size={28} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-2xl font-mono font-extrabold text-white">{stationData.activo.id_activo}</h2>
                    <p className="text-sm font-semibold text-slate-200">{stationData.activo.descripcion}</p>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Área EPA:</span>
                    <span className="font-bold text-white">{stationData.activo.nombre_area || stationData.activo.id_area}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Protocolo:</span>
                    <span className="font-bold text-cyan-300">{stationData.formulario?.nombre_formulario || 'ANSI/ESD S20.20'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Última lectura:</span>
                    <span className="font-mono font-bold text-white">{stationData.activo.ultima_lectura || 'Sin lectura'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={resetKiosco}
                  className="text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                >
                  ← Escanear otro activo
                </button>
                {onOpenCopilot && (
                  <button
                    type="button"
                    onClick={() => onOpenCopilot(stationData.activo?.id_activo)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold cursor-pointer"
                  >
                    Copiloto IA
                  </button>
                )}
              </div>
            </div>

            <Card className="lg:col-span-7 p-6 flex flex-col justify-center space-y-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Selecciona el Tipo de Inspección</h3>
                <p className="text-xs text-slate-500">
                  Elige entre auditoría normativa completa (renueva vigencia) o verificación rápida en turno.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setExecMode('AUDITORIA');
                    setStepIdx(0);
                    startedAtRef.current = Date.now();
                    setScreen('AUDITING');
                  }}
                  className="p-6 rounded-2xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-800 hover:border-cyan-400 text-left transition cursor-pointer space-y-3"
                >
                  <div className="w-11 h-11 rounded-xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center">
                    <BrandIcon name="clipboardCheck" size={22} />
                  </div>
                  <h4 className="text-base font-extrabold text-white">Auditoría Completa</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Ejecuta todas las métricas e iteraciones del protocolo S20.20 y calcula automáticamente la próxima vigencia programada.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setExecMode('VERIFICACION');
                    setStepIdx(0);
                    startedAtRef.current = Date.now();
                    setScreen('AUDITING');
                  }}
                  className="p-6 rounded-2xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-800 hover:border-purple-400 text-left transition cursor-pointer space-y-3"
                >
                  <div className="w-11 h-11 rounded-xl bg-purple-500/20 text-purple-300 flex items-center justify-center">
                    <BrandIcon name="sparkles" size={22} />
                  </div>
                  <h4 className="text-base font-extrabold text-white">Verificación Rápida</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Chequeo express (1 lectura por parámetro crítico) ideal para arranque de turno sin alterar el ciclo mayor.
                  </p>
                </button>
              </div>
            </Card>
          </div>
        );
      })()}

      {/* PANTALLA 3: WIZARD FULL-WIDTH 40% (CONTEXTO & GUÍA) / 60% (CAPTURA RÁPIDA) */}
      {screen === 'AUDITING' && stationData?.activo && currentStep && (() => {
        const catMeta = getEsdAssetCategoryMeta(stationData.activo.tipo_activo, stationData.activo.descripcion);
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start w-full">
            {/* COLUMNA IZQUIERDA (40% / 5 COLS): CONTEXTO FIJO, GUÍA S20.20, PROGRESO Y COPILOTO IA */}
            <aside className="lg:col-span-5 lg:sticky lg:top-4 space-y-3.5">
              <div className="rounded-2xl bg-slate-900 text-white border border-slate-800 p-5 space-y-4 shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 text-cyan-300 flex items-center justify-center shrink-0">
                      <EsdAssetIcon tipoActivo={stationData.activo.tipo_activo} descripcion={stationData.activo.descripcion} size={24} />
                    </span>
                    <div className="min-w-0">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold uppercase">
                        Modo {execMode}
                      </span>
                      <div className="font-mono font-extrabold text-lg text-white leading-tight mt-0.5">
                        {stationData.activo.id_activo}
                      </div>
                      <div className="text-xs text-slate-300 truncate">{stationData.activo.descripcion}</div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200 shrink-0">
                    {catMeta.shortLabel}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
                    <span className="text-[10px] uppercase text-slate-400 font-bold block">
                      {orgLevelLabels?.level_3 || 'Cuadrante / Área EPA'}
                    </span>
                    <span className="font-bold text-white truncate block">
                      {stationData.activo.org_node_path || stationData.activo.nombre_area || stationData.activo.id_area}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
                    <span className="text-[10px] uppercase text-slate-400 font-bold block">Última Lectura</span>
                    <span className="font-mono font-bold text-cyan-300 truncate block">
                      {stationData.activo.ultima_lectura || 'Sin lectura'}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-cyan-950/50 border border-cyan-500/30 p-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-cyan-200 uppercase text-[10px]">
                      Guía Normativa · {currentStep.question.norma_referencia || 'ANSI/ESD S20.20'}
                    </span>
                    <span className="font-mono text-[10px] text-cyan-300">
                      {currentStep.question.tipo_dato}
                    </span>
                  </div>
                  {(currentStep.minOverride ?? currentStep.question.valor_min) != null &&
                  (currentStep.maxOverride ?? currentStep.question.valor_max) != null ? (
                    <div className="font-mono font-extrabold text-white text-sm">
                      Rango permitido: {currentStep.minOverride ?? currentStep.question.valor_min} ..{' '}
                      {currentStep.maxOverride ?? currentStep.question.valor_max}{' '}
                      {currentStep.question.unidad_medida || ''}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-200">
                      Inspección cualitativa / criterio operativo obligatorio.
                    </div>
                  )}
                  {currentStep.question.ayuda_visual && (
                    <p className="text-[11px] text-cyan-100/90 pt-0.5">{currentStep.question.ayuda_visual}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-300">Progreso del Checklist</span>
                    <span className="font-mono text-emerald-300 tabular-nums">
                      Paso {stepIdx + 1} / {stepsQueue.length} ({progressPct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="space-y-1 max-h-44 overflow-y-auto pr-1 pt-1">
                    {stepsQueue.map((st, idx) => {
                      const inp = inputsByStep[st.key];
                      const ev = inp ? evaluateStepAnswer(st, inp) : null;
                      const isCurrent = idx === stepIdx;
                      return (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() => setStepIdx(idx)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between gap-2 cursor-pointer transition ${
                            isCurrent
                              ? 'bg-slate-800 border-cyan-400 text-white font-bold'
                              : 'bg-slate-950/50 border-slate-800 text-slate-300 hover:bg-slate-800/60'
                          }`}
                        >
                          <span className="truncate">
                            {idx + 1}. {st.question.texto_pregunta}
                            {st.totalIterations > 1 ? ` (#${st.iteration})` : ''}
                          </span>
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              ev?.valid
                                ? ev.cumple
                                  ? 'bg-emerald-400'
                                  : 'bg-rose-500'
                                : isCurrent
                                  ? 'bg-cyan-400'
                                  : 'bg-slate-600'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {onOpenCopilot && (
                  <button
                    type="button"
                    onClick={() => onOpenCopilot(stationData.activo?.id_activo)}
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition shadow-sm"
                  >
                    <BrandIcon name="sparkles" size={14} />
                    <span>Consultar Copiloto IA sobre {stationData.activo.id_activo}</span>
                  </button>
                )}
              </div>
            </aside>

            {/* COLUMNA DERECHA (60% / 7 COLS): ÁREA DE CAPTURA RÁPIDA SIN DESPERDICIO HORIZONTAL */}
            <Card className="lg:col-span-7 p-6 sm:p-7 space-y-5">
              <div className="space-y-1.5 border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-extrabold font-mono">
                    PARÁMETRO {stepIdx + 1} DE {stepsQueue.length}
                    {currentStep.totalIterations > 1 ? ` · LECTURA ${currentStep.iteration}/${currentStep.totalIterations}` : ''}
                  </span>
                  <span className="text-xs font-mono text-slate-500">
                    {currentStep.question.norma_referencia || 'ANSI/ESD S20.20'}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                  {currentStep.question.texto_pregunta}
                </h3>
                {currentStep.question.ayuda_visual && (
                  <p className="text-xs text-slate-600">{currentStep.question.ayuda_visual}</p>
                )}
              </div>

            {/* ENTRADA DINÁMICA SEGÚN TIPO DE PREGUNTA */}
            {currentStep.question.tipo_dato === 'CIENTIFICA' && (
              <div className="flex items-center justify-center gap-3">
                <div className="w-36 text-center">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Mantisa</label>
                  <input
                    type="number"
                    step="any"
                    value={currentInput.val1}
                    onChange={(e) => setCurrentInput({ val1: e.target.value })}
                    placeholder="1.4"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3.5 text-center font-mono text-2xl font-extrabold text-[var(--token-brand-primary)]"
                  />
                </div>
                <span className="font-mono text-xl font-extrabold text-slate-400 pt-5">× 10^</span>
                <div className="w-24 text-center">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Exponente</label>
                  <input
                    type="number"
                    value={currentInput.val2}
                    onChange={(e) => setCurrentInput({ val2: e.target.value })}
                    placeholder="7"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3.5 text-center font-mono text-2xl font-extrabold text-[var(--token-brand-primary)]"
                  />
                </div>
                <span className="font-mono text-sm font-bold text-slate-500 pt-5">
                  {currentStep.question.unidad_medida || 'Ω'}
                </span>
              </div>
            )}

            {currentStep.question.tipo_dato === 'NUMERICA' && (
              <div className="flex items-center justify-center gap-2">
                <input
                  type="number"
                  step="any"
                  value={currentInput.val1}
                  onChange={(e) => setCurrentInput({ val1: e.target.value })}
                  placeholder="0.0"
                  className="w-48 rounded-xl border border-slate-300 bg-slate-50 py-3.5 text-center font-mono text-3xl font-extrabold text-[var(--token-brand-primary)]"
                />
                <span className="font-mono text-base font-bold text-slate-500">
                  {currentStep.question.unidad_medida || 'V'}
                </span>
              </div>
            )}

            {currentStep.question.tipo_dato === 'BOOLEANA' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {getBooleanOptions(currentStep.question).map((op, bIdx) => (
                  <button
                    key={bIdx}
                    type="button"
                    onClick={() => setCurrentInput({ val1: op.label })}
                    className={`rounded-2xl py-6 px-4 border-2 font-extrabold text-sm transition cursor-pointer ${
                      currentInput.val1 === op.label
                        ? op.evaluacion === 'PASS'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                          : op.evaluacion === 'FAIL'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-md'
                            : 'bg-slate-800 text-white border-slate-800'
                        : op.evaluacion === 'PASS'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                          : op.evaluacion === 'FAIL'
                            ? 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            )}

            {currentStep.question.tipo_dato === 'SELECCION_UNICA' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(currentStep.question.config?.opciones || []).map((op, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCurrentInput({ val1: op.label })}
                    className={`p-3.5 rounded-xl border text-xs font-bold text-left cursor-pointer ${
                      currentInput.val1 === op.label
                        ? 'bg-[var(--token-brand-primary)] text-white border-[var(--token-brand-primary)]'
                        : 'bg-slate-50 text-slate-800 border-slate-200'
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            )}

            {currentStep.question.tipo_dato === 'CASILLAS' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(currentStep.question.config?.opciones || []).map((op, i) => {
                  const checked = currentInput.selectedMulti.includes(op.label);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() =>
                        setCurrentInput({
                          selectedMulti: checked
                            ? currentInput.selectedMulti.filter((x) => x !== op.label)
                            : [...currentInput.selectedMulti, op.label],
                        })
                      }
                      className={`p-3.5 rounded-xl border text-xs font-bold text-left cursor-pointer ${
                        checked
                          ? 'bg-[var(--token-brand-primary)] text-white border-[var(--token-brand-primary)]'
                          : 'bg-slate-50 text-slate-800 border-slate-200'
                      }`}
                    >
                      {checked ? '☑ ' : '☐ '}
                      {op.label}
                    </button>
                  );
                })}
              </div>
            )}

            {currentStep.question.tipo_dato === 'DESPLEGABLE' && (
              <EnterpriseSelect
                size="md"
                value={currentInput.val1}
                placeholder="Selecciona una opción..."
                onChange={(v) => setCurrentInput({ val1: v })}
                options={(currentStep.question.config?.opciones || []).map((op) => ({
                  value: op.label,
                  label: op.label,
                  badge: op.evaluacion === 'FAIL' ? 'FALLA' : undefined,
                  badgeTone: op.evaluacion === 'FAIL' ? 'rose' : 'emerald',
                }))}
              />
            )}

            {currentStep.question.tipo_dato === 'ESCALA_LINEAL' && (
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {Array.from(
                  { length: (currentStep.question.config?.escala?.max || 5) - (currentStep.question.config?.escala?.min || 1) + 1 },
                  (_, i) => String((currentStep.question.config?.escala?.min || 1) + i)
                ).map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setCurrentInput({ val1: num })}
                    className={`w-12 h-12 rounded-xl border font-mono text-base font-extrabold cursor-pointer ${
                      currentInput.val1 === num
                        ? 'bg-[var(--token-brand-primary)] text-white border-[var(--token-brand-primary)]'
                        : 'bg-slate-50 text-slate-800 border-slate-300'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            )}

            {currentStep.question.tipo_dato === 'CUADRICULA' && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border border-slate-200 rounded-xl overflow-hidden">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="p-2.5 text-left">Punto</th>
                      {(currentStep.question.config?.cuadricula?.columnas || []).map((col) => (
                        <th key={col} className="p-2.5 text-center">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(currentStep.question.config?.cuadricula?.filas || []).map((fila) => (
                      <tr key={fila}>
                        <td className="p-2.5 font-semibold">{fila}</td>
                        {(currentStep.question.config?.cuadricula?.columnas || []).map((col) => (
                          <td key={col} className="p-2.5 text-center">
                            <input
                              type="radio"
                              name={`grid-${currentStep.key}-${fila}`}
                              checked={currentInput.gridAnswers[fila] === col}
                              onChange={() =>
                                setCurrentInput({
                                  gridAnswers: { ...currentInput.gridAnswers, [fila]: col },
                                })
                              }
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {['TEXTO_CORTO', 'PARRAFO', 'TEXTO'].includes(currentStep.question.tipo_dato) && (
              <textarea
                rows={currentStep.question.tipo_dato === 'TEXTO_CORTO' ? 2 : 4}
                value={currentInput.val1}
                onChange={(e) => setCurrentInput({ val1: e.target.value })}
                placeholder={currentStep.question.config?.placeholder || 'Registra la observación técnica...'}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm"
              />
            )}

            {(currentStep.question.tipo_dato === 'FECHA' || currentStep.question.tipo_dato === 'HORA') && (
              <div className="flex justify-center">
                <input
                  type={currentStep.question.tipo_dato === 'FECHA' ? 'date' : 'time'}
                  value={currentInput.val1}
                  onChange={(e) => setCurrentInput({ val1: e.target.value })}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-5 py-3 font-mono text-lg font-bold"
                />
              </div>
            )}

            {currentStep.question.tipo_dato === 'ARCHIVO_EVIDENCIA' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <EvidenceCaptureField
                  value={currentInput.evidences || []}
                  config={currentStep.question.config?.evidencia}
                  label="Captura o adjunta evidencia de esta inspección"
                  helperText="Puedes usar cámara en vivo (foto/video), subir archivos locales o vincular evidencia en la nube."
                  onChange={(nextEvidences) => {
                    const summary = summarizeCapturedEvidences(nextEvidences);
                    setCurrentInput({
                      evidences: nextEvidences,
                      fileName: summary,
                      val1: summary,
                    });
                  }}
                />
              </div>
            )}

            {/* EVALUACIÓN EN TIEMPO REAL */}
            {liveEval?.valid && liveEval.badgeText && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-center text-xs font-extrabold ${
                  liveEval.cumple
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {liveEval.badgeText}
              </div>
            )}

            {/* ADJUNTO DE EVIDENCIA MULTIMEDIA Y OBSERVACIONES */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <EvidenceCaptureField
                compact
                value={floorEvidences}
                onChange={setFloorEvidences}
                config={{
                  permitir_foto: true,
                  permitir_video: true,
                  permitir_archivo_local: true,
                  permitir_enlace_nube: true,
                  max_archivos: 3,
                  max_video_segundos: 30,
                }}
                label="Evidencia Multimedia en Piso (Opcional)"
                helperText="Foto o video en vivo, archivo local o enlace HTTPS con vista previa inmediata."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Instrumento Calibrado NIST (Catálogo Metrológico)
                  </label>
                  {calibratedInstruments.length > 0 ? (
                    <EnterpriseSelect
                      value={instrumentId}
                      onChange={(val) => {
                        setInstrumentId(val);
                        const inst = calibratedInstruments.find((i) => i.id_instrumento === val);
                        setInstrumentCalUntil(inst ? inst.fecha_vencimiento : '');
                      }}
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
                  ) : (
                    <input
                      type="text"
                      value={instrumentId}
                      onChange={(e) => setInstrumentId(e.target.value)}
                      placeholder="Ej. INST-PRS801-01"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Vigencia Calibración Instrumento
                  </label>
                  <input
                    type="date"
                    value={instrumentCalUntil}
                    onChange={(e) => setInstrumentCalUntil(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Observaciones de Auditoría (Opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notas adicionales del auditor..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetKiosco}
                  className="px-3 py-2 rounded-lg text-xs font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  Cancelar
                </button>
                {stepIdx > 0 && (
                  <button
                    type="button"
                    onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    ← Anterior
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleNextStep}
                className="px-6 py-2.5 rounded-xl bg-[var(--token-brand-primary)] hover:opacity-95 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {submitting
                  ? 'Enviando...'
                  : isLastStep
                    ? isReadOnlyBillingLock
                      ? 'Intentar Guardar (Solo Lectura)'
                      : 'Finalizar y Registrar Auditoría'
                    : 'Siguiente Parámetro →'}
              </button>
            </div>
          </Card>
          </div>
        );
      })()}

      {/* PANTALLA 4: CONFIRMACIÓN (FULL-WIDTH LIMPIA) */}
      {screen === 'SUCCESS' && lastResult && (
        <Card className="w-full p-8 text-center space-y-4">
          <div
            className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center text-white text-2xl font-bold ${
              lastResult.hasFailure ? 'bg-rose-600' : 'bg-emerald-600'
            }`}
          >
            {lastResult.hasFailure ? '!' : '✓'}
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">
            {lastResult.hasFailure ? 'Falla Registrada · CAPA Abierto' : 'Auditoría Registrada Correctamente'}
          </h2>
          <p className="text-xs text-slate-600 max-w-xl mx-auto">{lastResult.message}</p>
          <button
            type="button"
            onClick={resetKiosco}
            className="px-6 py-2.5 rounded-xl bg-[var(--token-brand-primary)] hover:opacity-95 text-white text-xs font-bold cursor-pointer"
          >
            Auditar otra estación
          </button>
        </Card>
      )}
    </div>
  );
};
