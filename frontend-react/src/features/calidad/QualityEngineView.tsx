import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  BrandIcon,
  Card,
  DrawerDialog,
  Switch,
} from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  ModuleCollectionScaffold,
  type KpiCardDescriptor,
} from '../../shared/ui/ModuleCollectionScaffold';
import { UnifiedOperationalFilterBar } from '../../shared/ui/UnifiedOperationalFilterBar';
import { RevisionHistoryDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';
import {
  applyUnifiedOperationalFilters,
  INITIAL_UNIFIED_OPERATIONAL_FILTERS,
  type UnifiedOperationalFilters,
} from '../../shared/utils/hierarchicalFilterHelpers';
import {
  exportTabularDatasetReport,
  type OperationalExportFormat,
} from '../../shared/utils/multiFormatReportExporter';
import type {
  OrgHierarchyNodeDto,
  PlantShiftDto,
  QualityMetricPayload,
  QualityProtocolPayload,
  QualityProtocolRelation,
  QualityQuestionOption,
  QualityValidationRule,
  RecurrenceRuleConfig,
  RevisionEntityType,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import type { PlanStationRef } from '../../../../src/domain/services/AuditPlanScheduleEngine';
import { describeRecurrenceRule } from '../../../../src/domain/services/RecurrenceScheduler';
import { QualityCalendarSplitView } from './components/QualityCalendarSplitView';
import {
  DEFAULT_RECURRENCE_RULE,
  RecurrenceConfigEditor,
} from './components/RecurrenceConfigEditor';

export type QualityResponseType =
  | 'CIENTIFICA'
  | 'NUMERICA'
  | 'BOOLEANA'
  | 'TEXTO_CORTO'
  | 'PARRAFO'
  | 'SELECCION_UNICA'
  | 'CASILLAS'
  | 'DESPLEGABLE'
  | 'ESCALA_LINEAL'
  | 'CUADRICULA'
  | 'FECHA'
  | 'HORA'
  | 'ARCHIVO_EVIDENCIA'
  | 'OPCION_MULTIPLE'
  | 'PASA_FALLA'
  | 'MULTIPLE'
  | 'MATRIZ';

export interface QualityParameterItem {
  id_pregunta: string;
  enunciado: string;
  tipo_respuesta: QualityResponseType;
  unidad?: string;
  rango_resumen?: string;
  tiene_candado?: boolean;
  bloqueo_estricto?: boolean;
}

type QualityKpiKey = 'CUANTITATIVAS' | 'BOOLEANA' | 'CON_CANDADO' | 'STRICT_BLOCK';

const QUALITY_KPI_LABELS: Record<QualityKpiKey, string> = {
  CUANTITATIVAS: 'Notación Científica y Numéricas',
  BOOLEANA: 'Inspección Visual (Pasa/Falla)',
  CON_CANDADO: 'Con Candado CAPA Activo',
  STRICT_BLOCK: 'Bloqueo Estricto en Kiosco',
};

const RESPONSE_TYPE_OPTIONS: Array<{ value: QualityResponseType; label: string; hint: string }> = [
  { value: 'CIENTIFICA', label: 'Notación Científica (M × 10ⁿ)', hint: 'Resistencia ESD en Ohms (RtG / RtP)' },
  { value: 'NUMERICA', label: 'Numérica Directa', hint: 'Voltaje offset (V), temperatura, humedad' },
  { value: 'BOOLEANA', label: 'Botones Táctiles (Pasa / Falla)', hint: 'Botones configurables con vista previa' },
  { value: 'SELECCION_UNICA', label: 'Selección Única (Radio)', hint: 'Elegir una opción evaluable' },
  { value: 'CASILLAS', label: 'Casillas Múltiples (Checkbox)', hint: 'Múltiples verificaciones simultáneas' },
  { value: 'DESPLEGABLE', label: 'Lista Desplegable (Select)', hint: 'Catálogo compacto de opciones' },
  { value: 'TEXTO_CORTO', label: 'Texto Corto', hint: 'Serie de equipo o etiqueta corta' },
  { value: 'PARRAFO', label: 'Párrafo / Observación', hint: 'Notas detalladas de auditoría' },
  { value: 'ESCALA_LINEAL', label: 'Escala Lineal (1–5 / 1–10)', hint: 'Calificación ordinal de condición' },
  { value: 'CUADRICULA', label: 'Cuadrícula / Matriz (Filas × Cols)', hint: 'Múltiples puntos de inspección' },
  { value: 'FECHA', label: 'Fecha', hint: 'Vigencia o calibración' },
  { value: 'HORA', label: 'Hora', hint: 'Marca horaria en piso' },
  { value: 'ARCHIVO_EVIDENCIA', label: 'Evidencia Fotográfica / Archivo', hint: 'Adjunto de respaldo en auditoría' },
];

export interface QualityEngineViewProps {
  parameters: QualityParameterItem[];
  rawMetrics?: QualityMetricPayload[];
  protocols?: QualityProtocolPayload[];
  plants?: WorkspacePlantCatalogItem[];
  orgNodes?: OrgHierarchyNodeDto[];
  plantShifts?: PlantShiftDto[];
  stations?: PlanStationRef[];
  onEditParameter: (param: QualityParameterItem) => void;
  onSaveMetric?: (metric: QualityMetricPayload) => Promise<void> | void;
  onDeleteMetric?: (idPregunta: string) => Promise<void> | void;
  onSaveProtocol?: (protocol: QualityProtocolPayload) => Promise<void> | void;
  onDeleteProtocol?: (idFormulario: string) => Promise<void> | void;
  onNavigateControlCenterAnalysis?: () => void;
}

const QUALITY_KPI_CARDS: ReadonlyArray<KpiCardDescriptor<QualityKpiKey>> = [
  { key: 'CUANTITATIVAS', label: 'Científicas / Num.', subtitle: 'Magnitudes resistivas y V', icon: 'fa-wave-square', statusColor: 'blue' },
  { key: 'BOOLEANA', label: 'Inspección Visual', subtitle: 'Evaluación Pasa / Falla', icon: 'fa-check', statusColor: 'emerald' },
  { key: 'CON_CANDADO', label: 'Con Candado', subtitle: 'Disparan regla normativa', icon: 'fa-shield-halved', statusColor: 'amber' },
  { key: 'STRICT_BLOCK', label: 'Bloqueo Estricto', subtitle: 'Impiden envío fuera de norma', icon: 'fa-lock', statusColor: 'rose' },
];

const QUALITY_PREDICATES: Record<QualityKpiKey, (p: QualityParameterItem) => boolean> = {
  CUANTITATIVAS: (p) => p.tipo_respuesta === 'CIENTIFICA' || p.tipo_respuesta === 'NUMERICA',
  BOOLEANA: (p) =>
    p.tipo_respuesta === 'BOOLEANA' ||
    p.tipo_respuesta === 'OPCION_MULTIPLE' ||
    p.tipo_respuesta === 'SELECCION_UNICA' ||
    p.tipo_respuesta === 'CASILLAS' ||
    p.tipo_respuesta === 'DESPLEGABLE',
  CON_CANDADO: (p) => Boolean(p.tiene_candado),
  STRICT_BLOCK: (p) => Boolean(p.bloqueo_estricto),
};

const getQualitySearchFields = (p: QualityParameterItem) => [
  p.enunciado,
  p.id_pregunta,
  p.tipo_respuesta,
];

function splitScientific(val: number | string | null | undefined, fallbackM: number, fallbackE: number) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return { mantisa: fallbackM, exponente: fallbackE };
  const exp = Math.floor(Math.log10(num));
  const mant = Number((num / Math.pow(10, exp)).toFixed(2));
  return { mantisa: mant, exponente: exp };
}

function createEmptyMetricDraft(): QualityMetricPayload {
  return {
    texto_pregunta: '',
    tipo_dato: 'CIENTIFICA',
    valor_min: 1e6,
    valor_max: 1e9,
    unidad_medida: 'Ω',
    norma_referencia: 'ANSI/ESD S20.20 Tabla 3',
    ayuda_visual: '',
    obligatoria: true,
    activo: true,
    config: {
      unidad: 'Ω',
      opciones: [
        { label: 'Cumple / Pasa', evaluacion: 'PASS' },
        { label: 'No Cumple / Falla', evaluacion: 'FAIL' },
      ],
      escala: { min: 1, max: 5, label_min: 'Deficiente', label_max: 'Óptimo' },
      cuadricula: { filas: ['Punto A', 'Punto B'], columnas: ['Pasa', 'Falla', 'N/A'] },
      tiempo: { default_now: true },
      validacion: {
        activa: true,
        reglas: [
          {
            operador: 'BETWEEN',
            valor_min: { mantisa: 1.0, exponente: 6, simple: 0 },
            valor_max: { mantisa: 1.0, exponente: 9, simple: 100 },
            modo_incumplimiento: 'STRICT_BLOCK',
            mensaje_incumplimiento: 'Lectura fuera de rango normativo ANSI/ESD S20.20.',
          },
        ],
      },
    },
  };
}

function normalizeMetricForEditor(raw: QualityMetricPayload): QualityMetricPayload {
  const base = createEmptyMetricDraft();
  const minSci = splitScientific(raw.valor_min, 1.0, 6);
  const maxSci = splitScientific(raw.valor_max, 1.0, 9);
  const existingRules = raw.config?.validacion?.reglas;
  return {
    ...base,
    ...raw,
    obligatoria: raw.obligatoria !== false && raw.obligatoria !== 'FALSE',
    config: {
      ...base.config,
      ...(raw.config || {}),
      unidad: raw.unidad_medida || raw.config?.unidad || 'Ω',
      opciones: raw.config?.opciones?.length ? raw.config.opciones : base.config!.opciones,
      escala: raw.config?.escala || base.config!.escala,
      cuadricula: raw.config?.cuadricula || base.config!.cuadricula,
      tiempo: raw.config?.tiempo || base.config!.tiempo,
      validacion: {
        activa: raw.config?.validacion?.activa ?? (raw.valor_min !== null && raw.valor_min !== undefined),
        reglas:
          existingRules && existingRules.length > 0
            ? existingRules
            : [
                {
                  operador: 'BETWEEN',
                  valor_min: {
                    mantisa: minSci.mantisa,
                    exponente: minSci.exponente,
                    simple: Number(raw.valor_min ?? -35),
                  },
                  valor_max: {
                    mantisa: maxSci.mantisa,
                    exponente: maxSci.exponente,
                    simple: Number(raw.valor_max ?? 35),
                  },
                  modo_incumplimiento: raw.obligatoria ? 'STRICT_BLOCK' : 'SOFT_WARNING',
                  mensaje_incumplimiento: 'Valor fuera de especificación ANSI/ESD S20.20.',
                },
              ],
      },
    },
  };
}

export const QualityEngineView: React.FC<QualityEngineViewProps> = ({
  parameters,
  rawMetrics = [],
  protocols = [],
  plants = [],
  orgNodes = [],
  plantShifts = [],
  stations = [],
  onEditParameter,
  onSaveMetric,
  onDeleteMetric,
  onSaveProtocol,
  onDeleteProtocol,
  onNavigateControlCenterAnalysis,
}) => {
  const [activeTab, setActiveTab] = useState<'preguntas' | 'formularios' | 'calendario' | 'revisiones'>(() => {
    if (typeof window !== 'undefined') {
      const requested = window.sessionStorage.getItem('esd_quality_initial_tab');
      if (requested === 'preguntas' || requested === 'formularios' || requested === 'calendario' || requested === 'revisiones') {
        window.sessionStorage.removeItem('esd_quality_initial_tab');
        return requested;
      }
    }
    return 'preguntas';
  });
  const [metricDraft, setMetricDraft] = useState<QualityMetricPayload | null>(null);
  const [protocolDraft, setProtocolDraft] = useState<QualityProtocolPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [questionFilters, setQuestionFilters] = useState<UnifiedOperationalFilters>(INITIAL_UNIFIED_OPERATIONAL_FILTERS);
  const [protocolFilters, setProtocolFilters] = useState<UnifiedOperationalFilters>(INITIAL_UNIFIED_OPERATIONAL_FILTERS);
  const [revisionTarget, setRevisionTarget] = useState<{
    entityType: RevisionEntityType;
    entityId: string;
    entityLabel: string;
    fallbackSnapshot: Record<string, unknown>;
  } | null>(null);

  const metricById = useMemo(
    () => new Map(rawMetrics.map((m) => [m.id_pregunta || '', m])),
    [rawMetrics]
  );

  const filteredQuestions = useMemo(
    () =>
      applyUnifiedOperationalFilters(parameters, questionFilters, [], (p) => ({
        estado: p.bloqueo_estricto ? 'STRICT_BLOCK' : p.tiene_candado ? 'CON_CANDADO' : 'ESTANDAR',
        extraValue: p.tipo_respuesta,
        searchTokens: [p.id_pregunta, p.enunciado, p.tipo_respuesta, p.unidad, p.rango_resumen],
      })),
    [parameters, questionFilters]
  );

  const filteredProtocols = useMemo(
    () =>
      applyUnifiedOperationalFilters(protocols, protocolFilters, [], (pr) => ({
        estado: pr.activo === false ? 'INACTIVO' : 'ACTIVO',
        disciplina: String(pr.standard_pack_code || 'ANSI_S2020'),
        extraValue: String(pr.frecuencia_dias || 7),
        searchTokens: [pr.id_formulario, pr.nombre_formulario, pr.descripcion, String(pr.standard_pack_code || '')],
      })),
    [protocols, protocolFilters]
  );

  const handleExportQuestions = async (format: OperationalExportFormat) => {
    const res = await exportTabularDatasetReport(format, {
      filePrefix: 'ESD_Banco_Preguntas_S2020',
      title: 'Banco de Preguntas y Parámetros Normativos S20.20',
      filterSummary: `${filteredQuestions.length} de ${parameters.length} parámetros`,
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: ['ID Pregunta', 'Enunciado', 'Tipo Respuesta', 'Unidad', 'Rango', 'Candado CAPA', 'Bloqueo Estricto'],
      rows: filteredQuestions.map((p) => [
        p.id_pregunta,
        p.enunciado,
        p.tipo_respuesta,
        p.unidad || '—',
        p.rango_resumen || '—',
        p.tiene_candado ? 'SÍ' : 'NO',
        p.bloqueo_estricto ? 'STRICT_BLOCK' : 'Normal',
      ]),
      kpis: [
        { label: 'Parámetros', value: filteredQuestions.length, accent: 'indigo' },
        { label: 'Con Candado', value: filteredQuestions.filter((p) => p.tiene_candado).length, accent: 'amber' },
        { label: 'Bloqueo Estricto', value: filteredQuestions.filter((p) => p.bloqueo_estricto).length, accent: 'rose' },
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ${res.fileName} exportado`, { description: res.hint });
    }
  };

  const handleExportProtocols = async (format: OperationalExportFormat) => {
    const res = await exportTabularDatasetReport(format, {
      filePrefix: 'ESD_Protocolos_Calidad',
      title: 'Catálogo de Protocolos y Checklists de Calidad',
      filterSummary: `${filteredProtocols.length} de ${protocols.length} protocolos`,
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: ['ID Protocolo', 'Nombre', 'Estándar', 'Frecuencia (días)', 'Parámetros', 'Estado'],
      rows: filteredProtocols.map((pr) => [
        pr.id_formulario || '—',
        pr.nombre_formulario,
        String(pr.standard_pack_code || 'ANSI_S2020'),
        pr.frecuencia_dias || 7,
        pr.relaciones?.length || pr.preguntas_ids?.length || 0,
        pr.activo === false ? 'INACTIVO' : 'ACTIVO',
      ]),
      kpis: [
        { label: 'Protocolos', value: filteredProtocols.length, accent: 'indigo' },
        { label: 'Activos', value: filteredProtocols.filter((p) => p.activo !== false).length, accent: 'emerald' },
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ${res.fileName} exportado`, { description: res.hint });
    }
  };

  const openMetricEditor = (param?: QualityParameterItem) => {
    if (!onSaveMetric && param) {
      onEditParameter(param);
      return;
    }
    if (!param) {
      setMetricDraft(createEmptyMetricDraft());
      return;
    }
    const found = metricById.get(param.id_pregunta);
    if (found) {
      setMetricDraft(normalizeMetricForEditor(found));
    } else {
      setMetricDraft(
        normalizeMetricForEditor({
          id_pregunta: param.id_pregunta,
          texto_pregunta: param.enunciado,
          tipo_dato: param.tipo_respuesta,
          unidad_medida: param.unidad,
          obligatoria: param.bloqueo_estricto,
        })
      );
    }
  };

  const openProtocolEditor = (protocol?: QualityProtocolPayload) => {
    if (!protocol) {
      setProtocolDraft({
        nombre_formulario: '',
        descripcion: '',
        frecuencia_dias: 7,
        preguntas_ids: [],
        relaciones: [],
        activo: true,
      });
      return;
    }
    const existingRels: QualityProtocolRelation[] =
      protocol.relaciones && protocol.relaciones.length > 0
        ? protocol.relaciones
        : (protocol.preguntas_ids || []).map((pid) => {
            const m = metricById.get(pid);
            return {
              id_pregunta: pid,
              num_iteraciones: 1,
              limite_inferior: m?.valor_min != null ? String(m.valor_min) : '',
              limite_superior: m?.valor_max != null ? String(m.valor_max) : '',
              tolerancia: 0.85,
              aplica_auditoria: true,
              aplica_verificacion: true,
              alerta_ok: 'Dentro de norma ANSI/ESD S20.20',
              alerta_risk: 'Cercano al límite de tolerancia',
              alerta_fail_up: 'Excede límite superior (aislante)',
              alerta_fail_down: 'Por debajo de límite inferior',
            };
          });

    setProtocolDraft({
      ...protocol,
      frecuencia_dias: protocol.frecuencia_dias || 7,
      relaciones: existingRels,
    });
  };

  const handleSaveMetricSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metricDraft || !onSaveMetric || !metricDraft.texto_pregunta.trim()) return;
    setSaving(true);
    try {
      const rule0 = metricDraft.config?.validacion?.reglas?.[0];
      let valMin: number | null = null;
      let valMax: number | null = null;
      if (metricDraft.tipo_dato === 'CIENTIFICA' && rule0) {
        const mMin = Number(rule0.valor_min?.mantisa ?? 1);
        const eMin = Number(rule0.valor_min?.exponente ?? 6);
        const mMax = Number(rule0.valor_max?.mantisa ?? 1);
        const eMax = Number(rule0.valor_max?.exponente ?? 9);
        valMin = mMin * Math.pow(10, eMin);
        valMax = mMax * Math.pow(10, eMax);
      } else if (metricDraft.tipo_dato === 'NUMERICA' && rule0) {
        valMin = Number(rule0.valor_min?.simple ?? -35);
        valMax = Number(rule0.valor_max?.simple ?? 35);
      }

      await onSaveMetric({
        ...metricDraft,
        texto_pregunta: metricDraft.texto_pregunta.trim(),
        valor_min: valMin,
        valor_max: valMax,
        unidad_medida:
          metricDraft.tipo_dato === 'BOOLEANA'
            ? 'PASS/FAIL'
            : metricDraft.unidad_medida || metricDraft.config?.unidad || '',
      });
      setMetricDraft(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProtocolSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!protocolDraft || !onSaveProtocol || !protocolDraft.nombre_formulario.trim()) return;
    setSaving(true);
    try {
      const rels = protocolDraft.relaciones || [];
      await onSaveProtocol({
        ...protocolDraft,
        nombre_formulario: protocolDraft.nombre_formulario.trim(),
        preguntas_ids: rels.map((r) => r.id_pregunta),
        relaciones: rels,
      });
      setProtocolDraft(null);
    } finally {
      setSaving(false);
    }
  };

  const updateRule = (idx: number, patch: Partial<QualityValidationRule>) => {
    setMetricDraft((prev) => {
      if (!prev) return prev;
      const rules = [...(prev.config?.validacion?.reglas || [])];
      rules[idx] = { ...rules[idx], ...patch };
      return {
        ...prev,
        config: {
          ...prev.config,
          validacion: { activa: true, reglas: rules },
        },
      };
    });
  };

  const updateOption = (idx: number, patch: Partial<QualityQuestionOption>) => {
    setMetricDraft((prev) => {
      if (!prev) return prev;
      const opts = [...(prev.config?.opciones || [])];
      opts[idx] = { ...opts[idx], ...patch };
      return { ...prev, config: { ...prev.config, opciones: opts } };
    });
  };

  const cycleOptionEval = (idx: number) => {
    const order: Array<QualityQuestionOption['evaluacion']> = ['PASS', 'FAIL', 'NEUTRAL'];
    const current = metricDraft?.config?.opciones?.[idx]?.evaluacion || 'PASS';
    const next = order[(order.indexOf(current) + 1) % order.length];
    updateOption(idx, { evaluacion: next });
  };

  return (
    <div className="space-y-4">
      {/* Cabecera secuencial estricta 1 → 4: Preguntas → Listas → Calendario → Revisiones */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center bg-[var(--token-surface-subtle)] p-1 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)] gap-1"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'preguntas'}
            onClick={() => setActiveTab('preguntas')}
            className={`px-3 py-1.5 rounded-[var(--token-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'preguntas'
                ? 'bg-[var(--token-brand-primary)] text-white shadow-xs'
                : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
            }`}
          >
            <span>1. Preguntas y Criterios</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums ${activeTab === 'preguntas' ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'}`}>
              {parameters.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'formularios'}
            onClick={() => setActiveTab('formularios')}
            className={`px-3 py-1.5 rounded-[var(--token-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'formularios'
                ? 'bg-[var(--token-brand-primary)] text-white shadow-xs'
                : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
            }`}
          >
            <span>2. Listas de Verificación (Checklists)</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums ${activeTab === 'formularios' ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'}`}>
              {protocols.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calendario'}
            onClick={() => setActiveTab('calendario')}
            className={`px-3 py-1.5 rounded-[var(--token-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'calendario'
                ? 'bg-[var(--token-brand-primary)] text-white shadow-xs'
                : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
            }`}
          >
            <span>3. Calendario y Programación</span>
            {protocols.length === 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                Paso 2
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'revisiones'}
            onClick={() => setActiveTab('revisiones')}
            className={`px-3 py-1.5 rounded-[var(--token-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'revisiones'
                ? 'bg-[var(--token-brand-primary)] text-white shadow-xs'
                : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
            }`}
          >
            <span>4. Historial de Revisiones</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'preguntas' && onSaveMetric && (
            <button
              type="button"
              onClick={() => openMetricEditor()}
              className="px-3.5 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold hover:opacity-95 cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
            >
              <span>+ Nueva Pregunta</span>
            </button>
          )}
          {activeTab === 'formularios' && onSaveProtocol && (
            <button
              type="button"
              onClick={() => openProtocolEditor()}
              className="px-3.5 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold hover:opacity-95 cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
            >
              <span>+ Nueva Lista de Verificación</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'preguntas' && (
        <div className="space-y-3">
          <UnifiedOperationalFilterBar
            moduleLabel="Banco de Preguntas S20.20"
            filters={questionFilters}
            onChange={setQuestionFilters}
            totalCount={parameters.length}
            filteredCount={filteredQuestions.length}
            showPlanta={false}
            showOrgNode={false}
            showArea={false}
            showTurno={false}
            showDisciplina={false}
            estadoLabel="Nivel de Candado"
            estadoOptions={[
              { value: 'STRICT_BLOCK', label: 'Bloqueo Estricto (STRICT_BLOCK)' },
              { value: 'CON_CANDADO', label: 'Con Candado CAPA' },
              { value: 'ESTANDAR', label: 'Parámetro Estándar' },
            ]}
            extraFacetLabel="Tipo de Respuesta"
            extraFacetOptions={RESPONSE_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            onExport={handleExportQuestions}
          />
          <ModuleCollectionScaffold
          items={filteredQuestions}
          predicates={QUALITY_PREDICATES}
          kpiCards={QUALITY_KPI_CARDS}
          kpiLabels={QUALITY_KPI_LABELS}
          defaultTitle="Catálogo de Parámetros Normativos"
          subtitle="Haz clic en cualquier parámetro para configurar tipo de respuesta, límites 10ⁿ y candados de validación."
          defaultStatusDotColor="bg-sky-500"
          searchPlaceholder="Buscar parámetro o ID..."
          getSearchableFields={getQualitySearchFields}
          renderContent={({ visibleItems: visibleParams, layout }) =>
            layout === 'grid' ? (
              <div className="mwg-subgrid-cards">
                {visibleParams.map((param) => (
                  <button
                    key={param.id_pregunta}
                    type="button"
                    onClick={() => openMetricEditor(param)}
                    className="mwg-subgrid-item group text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--token-border-focus)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)] truncate">
                        {param.enunciado}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs shrink-0 tabular-nums">
                        {param.id_pregunta}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--token-text-muted)]">
                      {param.tipo_respuesta}
                      {param.unidad ? ` · ${param.unidad}` : ''}
                      {param.rango_resumen ? ` · ${param.rango_resumen}` : ''}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--token-border-subtle)]">
                      {param.tiene_candado ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                          Candado CAPA
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--token-text-muted)]">
                          Parámetro estándar
                        </span>
                      )}
                      <BrandIcon
                        name="chevronRight"
                        size={13}
                        className="text-[var(--token-text-muted)] group-hover:text-[var(--token-text-primary)]"
                      />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
                {visibleParams.map((param) => (
                  <button
                    key={param.id_pregunta}
                    type="button"
                    onClick={() => openMetricEditor(param)}
                    className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--token-surface-hover)] transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--token-border-focus)]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)] truncate">
                          {param.enunciado}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs tabular-nums">
                          {param.id_pregunta}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                        {param.tipo_respuesta}
                        {param.unidad ? ` · ${param.unidad}` : ''}
                        {param.rango_resumen ? ` · ${param.rango_resumen}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {(() => {
                        const rawM = metricById.get(param.id_pregunta);
                        const rec = rawM?.recurrencia || rawM?.config?.recurrencia;
                        if (!rec) return null;
                        return (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-bold">
                            {describeRecurrenceRule(rec)}
                          </span>
                        );
                      })()}
                      {param.tiene_candado && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                          Candado CAPA
                        </span>
                      )}
                      <span
                        role="button"
                        tabIndex={0}
                        title="Ver revisiones Rev A/B/C, Git Diff y narrativa de esta pregunta"
                        onClick={(e) => {
                          e.stopPropagation();
                          const rawM = metricById.get(param.id_pregunta);
                          setRevisionTarget({
                            entityType: 'QUALITY_METRIC',
                            entityId: param.id_pregunta,
                            entityLabel: param.enunciado,
                            fallbackSnapshot: (rawM || param) as unknown as Record<string, unknown>,
                          });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.stopPropagation();
                            const rawM = metricById.get(param.id_pregunta);
                            setRevisionTarget({
                              entityType: 'QUALITY_METRIC',
                              entityId: param.id_pregunta,
                              entityLabel: param.enunciado,
                              fallbackSnapshot: (rawM || param) as unknown as Record<string, unknown>,
                            });
                          }
                        }}
                        className="px-2 py-0.5 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] font-mono text-[10px] font-extrabold cursor-pointer"
                      >
                        Rev/Diff
                      </span>
                      <BrandIcon
                        name="chevronRight"
                        size={13}
                        className="text-[var(--token-text-muted)] group-hover:text-[var(--token-text-primary)] group-hover:translate-x-0.5 transition-transform"
                      />
                    </div>
                  </button>
                ))}
              </Card>
            )
          }
          />
        </div>
      )}

      {activeTab === 'formularios' && (
        <div className="space-y-3">
          <UnifiedOperationalFilterBar
            moduleLabel="Calidad y Protocolos"
            filters={protocolFilters}
            onChange={setProtocolFilters}
            totalCount={protocols.length}
            filteredCount={filteredProtocols.length}
            showPlanta={false}
            showOrgNode={false}
            showArea={false}
            showTurno={false}
            disciplinaLabel="Estándar / Pack"
            disciplinaOptions={[
              { value: 'ANSI_S2020', label: 'ANSI/ESD S20.20' },
              { value: 'IEC_61340', label: 'IEC 61340-5-1' },
              { value: 'IATF_16949', label: 'IATF 16949' },
              { value: 'ISO_13485', label: 'ISO 13485' },
            ]}
            estadoOptions={[
              { value: 'ACTIVO', label: 'Activos en Kiosco' },
              { value: 'INACTIVO', label: 'Inactivos' },
            ]}
            onExport={handleExportProtocols}
          />
          {filteredProtocols.length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--token-text-primary)]">
                Sin checklists configurados para este filtro
              </p>
              <p className="text-xs text-[var(--token-text-muted)]">
                Crea tu primer protocolo combinando parámetros del Banco de Preguntas o limpia los filtros.
              </p>
            </Card>
          ) : (
            <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
              {filteredProtocols.map((prot) => (
                <button
                  key={prot.id_formulario || prot.nombre_formulario}
                  type="button"
                  onClick={() => openProtocolEditor(prot)}
                  className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--token-surface-hover)] transition-colors cursor-pointer group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)]">
                        {prot.nombre_formulario}
                      </span>
                      {prot.id_formulario && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs">
                          {prot.id_formulario}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--token-text-muted)] mt-0.5">
                      {prot.descripcion || 'Protocolo ANSI/ESD S20.20'} · Programación:{' '}
                      <strong className="text-indigo-700">
                        {prot.recurrencia ? describeRecurrenceRule(prot.recurrencia) : `Cada ${prot.frecuencia_dias || 7} días`}
                      </strong>{' '}
                      · <strong>{(prot.relaciones?.length || prot.preguntas_ids?.length || 0)} parámetros</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      role="button"
                      tabIndex={0}
                      title="Ver revisiones Rev A/B/C, Git Diff y narrativa de este protocolo"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRevisionTarget({
                          entityType: 'QUALITY_PROTOCOL',
                          entityId: prot.id_formulario || prot.nombre_formulario,
                          entityLabel: prot.nombre_formulario,
                          fallbackSnapshot: prot as unknown as Record<string, unknown>,
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.stopPropagation();
                          setRevisionTarget({
                            entityType: 'QUALITY_PROTOCOL',
                            entityId: prot.id_formulario || prot.nombre_formulario,
                            entityLabel: prot.nombre_formulario,
                            fallbackSnapshot: prot as unknown as Record<string, unknown>,
                          });
                        }
                      }}
                      className="px-2 py-0.5 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] font-mono text-[10px] font-extrabold cursor-pointer"
                    >
                      Rev/Diff
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                      Listo en Kiosco
                    </span>
                    <BrandIcon name="chevronRight" size={13} className="text-[var(--token-text-muted)]" />
                  </div>
                </button>
              ))}
            </Card>
          )}
        </div>
      )}

      {activeTab === 'calendario' && (
        <QualityCalendarSplitView
          protocols={protocols}
          plants={plants}
          orgNodes={orgNodes}
          shifts={plantShifts}
          stations={stations}
          onGoToChecklists={() => setActiveTab('formularios')}
          onNavigateControlCenterAnalysis={onNavigateControlCenterAnalysis}
        />
      )}

      {activeTab === 'revisiones' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <Card className="p-4 space-y-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Revisiones de Preguntas y Criterios ({parameters.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Selecciona cualquier criterio para comparar sus revisiones (Rev A → Rev B) y leer la narrativa de auditoría.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {parameters.map((p) => (
                <div key={p.id_pregunta} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{p.enunciado}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {p.id_pregunta} · {p.rango_resumen || p.tipo_respuesta}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setRevisionTarget({
                        entityType: 'QUALITY_METRIC',
                        entityId: p.id_pregunta,
                        entityLabel: p.enunciado,
                        fallbackSnapshot: p as unknown as Record<string, unknown>,
                      })
                    }
                    className="px-2.5 py-1 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] font-bold cursor-pointer shrink-0"
                  >
                    Ver Rev / Diff
                  </button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Revisiones de Listas de Verificación ({protocols.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Trazabilidad inmutable de cambios aprobados en cuestionarios de Auditoría y Verificación.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {protocols.map((prot) => (
                <div key={prot.id_formulario} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{prot.nombre_formulario}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {prot.id_formulario} · {prot.relaciones?.length || prot.preguntas_ids?.length || 0} criterios
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setRevisionTarget({
                        entityType: 'QUALITY_PROTOCOL',
                        entityId: prot.id_formulario || prot.nombre_formulario,
                        entityLabel: prot.nombre_formulario,
                        fallbackSnapshot: prot as unknown as Record<string, unknown>,
                      })
                    }
                    className="px-2.5 py-1 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] font-bold cursor-pointer shrink-0"
                  >
                    Ver Rev / Diff
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* DRAWER COMPLETO: CONFIGURADOR DE PREGUNTA / PARÁMETRO NORMATIVO */}
      <DrawerDialog
        open={Boolean(metricDraft)}
        onClose={() => setMetricDraft(null)}
        title={metricDraft?.id_pregunta ? `Editar Parámetro · ${metricDraft.id_pregunta}` : 'Nuevo Parámetro Normativo'}
        subtitle="Configura tipo de entrada, rangos científicos 10ⁿ, opciones táctiles y candados lógicos."
      >
        {metricDraft && (
          <form onSubmit={handleSaveMetricSubmit} className="space-y-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Enunciado de la Pregunta *</label>
                <input
                  type="text"
                  required
                  value={metricDraft.texto_pregunta}
                  onChange={(e) => setMetricDraft({ ...metricDraft, texto_pregunta: e.target.value })}
                  placeholder="Ej. Resistencia Punto a Tierra de Tapete EPA (RtG)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de Respuesta *</label>
                  <EnterpriseSelect
                    searchable
                    value={metricDraft.tipo_dato}
                    onChange={(v) => setMetricDraft({ ...metricDraft, tipo_dato: v })}
                    options={RESPONSE_TYPE_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                      meta: opt.value,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Norma de Referencia</label>
                  <input
                    type="text"
                    value={metricDraft.norma_referencia || ''}
                    onChange={(e) => setMetricDraft({ ...metricDraft, norma_referencia: e.target.value })}
                    placeholder="ANSI/ESD S20.20 Tabla 3"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {['CIENTIFICA', 'NUMERICA'].includes(metricDraft.tipo_dato) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">Límites de Aceptación y Unidad</span>
                    <input
                      type="text"
                      value={metricDraft.unidad_medida || ''}
                      onChange={(e) => setMetricDraft({ ...metricDraft, unidad_medida: e.target.value })}
                      placeholder="Ω / V / s"
                      className="w-24 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-center"
                    />
                  </div>

                  {metricDraft.tipo_dato === 'CIENTIFICA' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5">
                        <span className="text-[11px] font-bold text-slate-600 block">Límite Inferior (Mín.)</span>
                        <div className="flex items-center gap-1.5 font-mono text-xs">
                          <input
                            type="number"
                            step="any"
                            value={metricDraft.config?.validacion?.reglas?.[0]?.valor_min?.mantisa ?? 1}
                            onChange={(e) =>
                              updateRule(0, {
                                valor_min: {
                                  ...(metricDraft.config?.validacion?.reglas?.[0]?.valor_min || {}),
                                  mantisa: Number(e.target.value),
                                },
                              })
                            }
                            className="w-16 rounded border border-slate-300 px-2 py-1 text-center font-bold"
                          />
                          <span>× 10^</span>
                          <input
                            type="number"
                            value={metricDraft.config?.validacion?.reglas?.[0]?.valor_min?.exponente ?? 6}
                            onChange={(e) =>
                              updateRule(0, {
                                valor_min: {
                                  ...(metricDraft.config?.validacion?.reglas?.[0]?.valor_min || {}),
                                  exponente: Number(e.target.value),
                                },
                              })
                            }
                            className="w-14 rounded border border-slate-300 px-2 py-1 text-center font-bold"
                          />
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5">
                        <span className="text-[11px] font-bold text-slate-600 block">Límite Superior (Máx.)</span>
                        <div className="flex items-center gap-1.5 font-mono text-xs">
                          <input
                            type="number"
                            step="any"
                            value={metricDraft.config?.validacion?.reglas?.[0]?.valor_max?.mantisa ?? 1}
                            onChange={(e) =>
                              updateRule(0, {
                                valor_max: {
                                  ...(metricDraft.config?.validacion?.reglas?.[0]?.valor_max || {}),
                                  mantisa: Number(e.target.value),
                                },
                              })
                            }
                            className="w-16 rounded border border-slate-300 px-2 py-1 text-center font-bold"
                          />
                          <span>× 10^</span>
                          <input
                            type="number"
                            value={metricDraft.config?.validacion?.reglas?.[0]?.valor_max?.exponente ?? 9}
                            onChange={(e) =>
                              updateRule(0, {
                                valor_max: {
                                  ...(metricDraft.config?.validacion?.reglas?.[0]?.valor_max || {}),
                                  exponente: Number(e.target.value),
                                },
                              })
                            }
                            className="w-14 rounded border border-slate-300 px-2 py-1 text-center font-bold"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">Valor Mínimo</label>
                        <input
                          type="number"
                          step="any"
                          value={metricDraft.config?.validacion?.reglas?.[0]?.valor_min?.simple ?? -35}
                          onChange={(e) =>
                            updateRule(0, {
                              valor_min: {
                                ...(metricDraft.config?.validacion?.reglas?.[0]?.valor_min || {}),
                                simple: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">Valor Máximo</label>
                        <input
                          type="number"
                          step="any"
                          value={metricDraft.config?.validacion?.reglas?.[0]?.valor_max?.simple ?? 35}
                          onChange={(e) =>
                            updateRule(0, {
                              valor_max: {
                                ...(metricDraft.config?.validacion?.reglas?.[0]?.valor_max || {}),
                                simple: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                        />
                      </div>
                    </div>
                  )}

                  {/* Severidad del candado */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                    <span className="text-[11px] font-bold text-slate-700">Severidad del Candado:</span>
                    <div className="flex gap-1.5">
                      {(['SOFT_WARNING', 'STRICT_BLOCK'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => updateRule(0, { modo_incumplimiento: mode })}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            metricDraft.config?.validacion?.reglas?.[0]?.modo_incumplimiento === mode
                              ? mode === 'STRICT_BLOCK'
                                ? 'bg-rose-50 border-rose-500 text-rose-800'
                                : 'bg-amber-50 border-amber-500 text-amber-800'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          {mode === 'STRICT_BLOCK' ? 'Bloqueo Strict' : 'Alerta Soft'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {['BOOLEANA', 'SELECCION_UNICA', 'CASILLAS', 'DESPLEGABLE'].includes(metricDraft.tipo_dato) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">Opciones / Botones Táctiles</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setMetricDraft({
                            ...metricDraft,
                            config: {
                              ...metricDraft.config,
                              opciones: [
                                { label: 'Cumple / Pasa', evaluacion: 'PASS' },
                                { label: 'No Cumple / Falla', evaluacion: 'FAIL' },
                              ],
                            },
                          })
                        }
                        className="px-2 py-1 rounded border border-slate-200 bg-white text-[10px] font-bold cursor-pointer"
                      >
                        Pasa / Falla
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMetricDraft({
                            ...metricDraft,
                            config: {
                              ...metricDraft.config,
                              opciones: [
                                { label: 'Cumple / Pasa', evaluacion: 'PASS' },
                                { label: 'No Cumple / Falla', evaluacion: 'FAIL' },
                                { label: 'N/A', evaluacion: 'NEUTRAL' },
                              ],
                            },
                          })
                        }
                        className="px-2 py-1 rounded border border-slate-200 bg-white text-[10px] font-bold cursor-pointer"
                      >
                        + N/A
                      </button>
                    </div>
                  </div>

                  {(metricDraft.config?.opciones || []).map((op, idx) => (
                    <div key={idx} className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200">
                      <input
                        type="text"
                        value={op.label}
                        onChange={(e) => updateOption(idx, { label: e.target.value })}
                        className="flex-1 text-xs font-semibold outline-none border-b border-transparent focus:border-blue-500 px-1"
                        placeholder={`Opción #${idx + 1}`}
                      />
                      <button
                        type="button"
                        onClick={() => cycleOptionEval(idx)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                          op.evaluacion === 'PASS'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : op.evaluacion === 'FAIL'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        {op.evaluacion === 'PASS' ? 'Aprueba' : op.evaluacion === 'FAIL' ? 'Falla' : 'Neutro'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = (metricDraft.config?.opciones || []).filter((_, i) => i !== idx);
                          setMetricDraft({ ...metricDraft, config: { ...metricDraft.config, opciones: next } });
                        }}
                        className="text-slate-400 hover:text-rose-600 px-1 text-xs cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setMetricDraft({
                        ...metricDraft,
                        config: {
                          ...metricDraft.config,
                          opciones: [
                            ...(metricDraft.config?.opciones || []),
                            { label: `Opción ${(metricDraft.config?.opciones?.length || 0) + 1}`, evaluacion: 'NEUTRAL' },
                          ],
                        },
                      })
                    }
                    className="text-xs font-bold text-[var(--token-brand-primary)] hover:underline cursor-pointer"
                  >
                    + Agregar opción / botón
                  </button>
                </div>
              )}

              {metricDraft.tipo_dato === 'ESCALA_LINEAL' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Mínimo</label>
                    <input
                      type="number"
                      value={metricDraft.config?.escala?.min ?? 1}
                      onChange={(e) =>
                        setMetricDraft({
                          ...metricDraft,
                          config: {
                            ...metricDraft.config,
                            escala: { ...(metricDraft.config?.escala || { min: 1, max: 5 }), min: Number(e.target.value) },
                          },
                        })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Máximo</label>
                    <input
                      type="number"
                      value={metricDraft.config?.escala?.max ?? 5}
                      onChange={(e) =>
                        setMetricDraft({
                          ...metricDraft,
                          config: {
                            ...metricDraft.config,
                            escala: { ...(metricDraft.config?.escala || { min: 1, max: 5 }), max: Number(e.target.value) },
                          },
                        })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              {metricDraft.tipo_dato === 'CUADRICULA' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Filas (separadas por coma)</label>
                    <input
                      type="text"
                      value={(metricDraft.config?.cuadricula?.filas || []).join(', ')}
                      onChange={(e) =>
                        setMetricDraft({
                          ...metricDraft,
                          config: {
                            ...metricDraft.config,
                            cuadricula: {
                              filas: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                              columnas: metricDraft.config?.cuadricula?.columnas || ['Pasa', 'Falla'],
                            },
                          },
                        })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Columnas (separadas por coma)</label>
                    <input
                      type="text"
                      value={(metricDraft.config?.cuadricula?.columnas || []).join(', ')}
                      onChange={(e) =>
                        setMetricDraft({
                          ...metricDraft,
                          config: {
                            ...metricDraft.config,
                            cuadricula: {
                              filas: metricDraft.config?.cuadricula?.filas || ['Punto A'],
                              columnas: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                            },
                          },
                        })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              {metricDraft.tipo_dato === 'ARCHIVO_EVIDENCIA' && (() => {
                const evCfg = {
                  permitir_foto: true,
                  permitir_video: true,
                  permitir_archivo_local: true,
                  permitir_enlace_nube: true,
                  max_archivos: 3,
                  max_video_segundos: 30,
                  ...(metricDraft.config?.evidencia || {}),
                };
                const patchEv = (patch: Partial<typeof evCfg>) =>
                  setMetricDraft({
                    ...metricDraft,
                    config: {
                      ...(metricDraft.config || {}),
                      evidencia: { ...evCfg, ...patch },
                    },
                  });

                return (
                  <div className="rounded-xl border border-cyan-200 bg-cyan-50/40 p-3.5 space-y-3 text-xs">
                    <div>
                      <span className="font-extrabold text-cyan-950 block">
                        Modos de Captura de Evidencia Permitidos en Kiosco
                      </span>
                      <span className="text-[11px] text-cyan-800/80">
                        Configura si el auditor puede abrir cámara en vivo (foto/video), subir archivo local o pegar enlace en la nube.
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { key: 'permitir_foto', label: 'Cámara en vivo (Fotografía)' },
                          { key: 'permitir_video', label: 'Grabadora en vivo (Video)' },
                          { key: 'permitir_archivo_local', label: 'Subir archivo local (Foto/Video/PDF)' },
                          { key: 'permitir_enlace_nube', label: 'Enlace en la nube (Drive/SharePoint)' },
                        ] as const
                      ).map((opt) => (
                        <label
                          key={opt.key}
                          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-semibold text-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(evCfg[opt.key])}
                            onChange={(e) => patchEv({ [opt.key]: e.target.checked })}
                            className="rounded border-slate-300"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="text-[11px] font-bold text-slate-700 block mb-1">
                          Máx. evidencias por pregunta
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={evCfg.max_archivos}
                          onChange={(e) => patchEv({ max_archivos: Math.min(5, Math.max(1, Number(e.target.value) || 1)) })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-bold text-slate-700 block mb-1">
                          Duración máx. video (seg)
                        </span>
                        <input
                          type="number"
                          min={5}
                          max={120}
                          value={evCfg.max_video_segundos}
                          onChange={(e) => patchEv({ max_video_segundos: Math.min(120, Math.max(5, Number(e.target.value) || 30)) })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                        />
                      </label>
                    </div>
                  </div>
                );
              })()}

              <RecurrenceConfigEditor
                title="Recurrencia y Notificaciones de esta Pregunta"
                value={metricDraft.recurrencia || metricDraft.config?.recurrencia || DEFAULT_RECURRENCE_RULE}
                plantShifts={plantShifts}
                onChange={(nextRec: RecurrenceRuleConfig) =>
                  setMetricDraft({
                    ...metricDraft,
                    recurrencia: nextRec,
                    config: { ...(metricDraft.config || {}), recurrencia: nextRec },
                  })
                }
              />

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Instrucción / Ayuda Visual (Opcional)</label>
                <input
                  type="text"
                  value={metricDraft.ayuda_visual || ''}
                  onChange={(e) => setMetricDraft({ ...metricDraft, ayuda_visual: e.target.value })}
                  placeholder="Ej. Colocar electrodos de 5 lb a 25 cm de separación"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">Obligatoria en Kiosco</span>
                  <span className="text-[11px] text-slate-500">Exige captura antes de finalizar auditoría</span>
                </div>
                <Switch
                  checked={Boolean(metricDraft.obligatoria)}
                  onChange={(next) => setMetricDraft({ ...metricDraft, obligatoria: next })}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
              <div>
                {metricDraft.id_pregunta && onDeleteMetric && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`¿Eliminar el parámetro ${metricDraft.id_pregunta}?`)) return;
                      await onDeleteMetric(metricDraft.id_pregunta!);
                      setMetricDraft(null);
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Eliminar parámetro
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMetricDraft(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Guardando...' : 'Guardar Métrica'}
                </button>
              </div>
            </div>
          </form>
        )}
      </DrawerDialog>

      {/* DRAWER CONSTRUCTOR DE CHECKLIST / PROTOCOLO */}
      <DrawerDialog
        open={Boolean(protocolDraft)}
        onClose={() => setProtocolDraft(null)}
        title={protocolDraft?.id_formulario ? `Editar Checklist · ${protocolDraft.id_formulario}` : 'Nuevo Checklist Normativo'}
        subtitle="Asigna parámetros del catálogo, define iteraciones, tolerancias y modos de ejecución."
      >
        {protocolDraft && (
          <form onSubmit={handleSaveProtocolSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Checklist *</label>
                <input
                  type="text"
                  required
                  value={protocolDraft.nombre_formulario}
                  onChange={(e) => setProtocolDraft({ ...protocolDraft, nombre_formulario: e.target.value })}
                  placeholder="Ej. Auditoría Diaria Estaciones SMT"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Frecuencia (días)</label>
                <input
                  type="number"
                  min={1}
                  value={protocolDraft.frecuencia_dias || 7}
                  onChange={(e) => setProtocolDraft({ ...protocolDraft, frecuencia_dias: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-center"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Descripción / Alcance</label>
              <input
                type="text"
                value={protocolDraft.descripcion || ''}
                onChange={(e) => setProtocolDraft({ ...protocolDraft, descripcion: e.target.value })}
                placeholder="Ej. Verificación periódica ANSI/ESD S20.20"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <RecurrenceConfigEditor
              title="Programación Recurrente del Protocolo / Checklist"
              value={protocolDraft.recurrencia || {
                ...DEFAULT_RECURRENCE_RULE,
                frecuencia_tipo: (protocolDraft.frecuencia_dias || 7) <= 1 ? 'DIARIA' : (protocolDraft.frecuencia_dias || 7) >= 28 ? 'MENSUAL' : 'SEMANAL',
              }}
              plantShifts={plantShifts}
              onChange={(nextRec: RecurrenceRuleConfig) => {
                const approxDays =
                  nextRec.frecuencia_tipo === 'POR_TURNO' || nextRec.frecuencia_tipo === 'DIARIA'
                    ? 1
                    : nextRec.frecuencia_tipo === 'SEMANAL'
                      ? 7 * (nextRec.frecuencia_intervalo || 1)
                      : nextRec.frecuencia_tipo === 'QUINCENAL'
                        ? 15
                        : nextRec.frecuencia_tipo === 'MENSUAL'
                          ? 30
                          : nextRec.frecuencia_tipo === 'TRIMESTRAL'
                            ? 90
                            : nextRec.frecuencia_tipo === 'SEMESTRAL'
                              ? 180
                              : nextRec.frecuencia_tipo === 'ANUAL'
                                ? 365
                                : nextRec.frecuencia_intervalo || 7;
                setProtocolDraft({
                  ...protocolDraft,
                  frecuencia_dias: approxDays,
                  recurrencia: nextRec,
                });
              }}
            />

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Métricas asignadas ({(protocolDraft.relaciones || []).length})
                </span>
                <div className="w-72">
                  <EnterpriseSelect
                    searchable
                    value=""
                    placeholder="+ Agregar pregunta al checklist..."
                    searchPlaceholder="Buscar pregunta o código..."
                    onChange={(pid) => {
                      if (!pid) return;
                      const m = metricById.get(pid);
                      const nextRel: QualityProtocolRelation = {
                        id_pregunta: pid,
                        num_iteraciones: 1,
                        limite_inferior: m?.valor_min != null ? String(m.valor_min) : '',
                        limite_superior: m?.valor_max != null ? String(m.valor_max) : '',
                        tolerancia: 0.85,
                        aplica_auditoria: true,
                        aplica_verificacion: true,
                      };
                      setProtocolDraft({
                        ...protocolDraft,
                        relaciones: [...(protocolDraft.relaciones || []), nextRel],
                      });
                    }}
                    options={rawMetrics.map((m) => ({
                      value: m.id_pregunta || '',
                      label: m.texto_pregunta,
                      meta: m.id_pregunta,
                      badge: m.tipo_dato,
                      badgeTone: 'blue',
                    }))}
                  />
                </div>
              </div>

              {(protocolDraft.relaciones || []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                  Agrega al menos un parámetro del menú superior.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(protocolDraft.relaciones || []).map((rel, idx) => {
                    const m = metricById.get(rel.id_pregunta);
                    return (
                      <div key={`${rel.id_pregunta}-${idx}`} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded bg-blue-100 text-blue-800 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {m?.texto_pregunta || rel.id_pregunta}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setProtocolDraft({
                                ...protocolDraft,
                                relaciones: (protocolDraft.relaciones || []).filter((_, i) => i !== idx),
                              })
                            }
                            className="text-xs font-bold text-rose-600 hover:underline cursor-pointer shrink-0"
                          >
                            Quitar
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500">Iteraciones</label>
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={rel.num_iteraciones}
                              onChange={(e) => {
                                const next = [...(protocolDraft.relaciones || [])];
                                next[idx] = { ...next[idx], num_iteraciones: Math.max(1, Number(e.target.value)) };
                                setProtocolDraft({ ...protocolDraft, relaciones: next });
                              }}
                              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-center"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500">Lím. Inferior</label>
                            <input
                              type="text"
                              value={rel.limite_inferior || ''}
                              onChange={(e) => {
                                const next = [...(protocolDraft.relaciones || [])];
                                next[idx] = { ...next[idx], limite_inferior: e.target.value };
                                setProtocolDraft({ ...protocolDraft, relaciones: next });
                              }}
                              placeholder="1E6"
                              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500">Lím. Superior</label>
                            <input
                              type="text"
                              value={rel.limite_superior || ''}
                              onChange={(e) => {
                                const next = [...(protocolDraft.relaciones || [])];
                                next[idx] = { ...next[idx], limite_superior: e.target.value };
                                setProtocolDraft({ ...protocolDraft, relaciones: next });
                              }}
                              placeholder="1E9"
                              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rel.aplica_auditoria}
                              onChange={(e) => {
                                const next = [...(protocolDraft.relaciones || [])];
                                next[idx] = { ...next[idx], aplica_auditoria: e.target.checked };
                                setProtocolDraft({ ...protocolDraft, relaciones: next });
                              }}
                            />
                            <span>Auditoría Completa</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rel.aplica_verificacion}
                              onChange={(e) => {
                                const next = [...(protocolDraft.relaciones || [])];
                                next[idx] = { ...next[idx], aplica_verificacion: e.target.checked };
                                setProtocolDraft({ ...protocolDraft, relaciones: next });
                              }}
                            />
                            <span>Verificación Rápida</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
              <div>
                {protocolDraft.id_formulario && onDeleteProtocol && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`¿Eliminar el checklist ${protocolDraft.nombre_formulario}?`)) return;
                      await onDeleteProtocol(protocolDraft.id_formulario!);
                      setProtocolDraft(null);
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Eliminar checklist
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProtocolDraft(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Guardando...' : 'Guardar Checklist'}
                </button>
              </div>
            </div>
          </form>
        )}
      </DrawerDialog>

      <RevisionHistoryDrawer
        target={revisionTarget}
        onClose={() => setRevisionTarget(null)}
      />
    </div>
  );
};
