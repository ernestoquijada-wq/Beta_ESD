/**
 * ============================================================================
 * 🛡️ ZERO-PII PRIVACY FUNNEL & DETERMINISTIC LOG10 DRIFT ENGINE
 * ============================================================================
 * 1. Garantiza anonimización unidireccional (Zero Data Leakage) antes de
 *    consolidar patrones CAPA o Knowledge Gaps en `saas_analytics`.
 * 2. Normaliza mediciones ESD (10^4 a 10^11 Ohms) en escala log10 para calcular
 *    pendientes de degradación y Time-To-Failure (TTF) sin usar LLMs.
 */

import type { PredictiveRiskTier, TelemetrySignalType } from '../contracts/sharedDomain';

export type { PredictiveRiskTier, TelemetrySignalType };

export interface Log10SamplePoint {
  fecha_auditoria: string | Date;
  valor_log10: number;
}

export interface Log10DriftThresholds {
  min_log10?: number | null;
  max_log10?: number | null;
}

export interface Log10DriftResult {
  muestras_analizadas: number;
  ultima_lectura_log10: number;
  umbral_min_log10: number | null;
  umbral_max_log10: number | null;
  pendiente_log10_dia: number;
  desviacion_log10: number;
  dias_estimados_ttf: number | null;
  probabilidad_falla_30d: number;
  nivel_riesgo: PredictiveRiskTier;
}

export interface AnonymizedTelemetryEnvelope {
  periodo_semana: string;
  region_macro: string;
  industria_vertical: string;
  tipo_senal: TelemetrySignalType;
  tipo_activo: string;
  norma_referencia: string;
  etiqueta_canonica: string;
  metricas_json: Record<string, unknown>;
}

const DEFAULT_K_ANONYMITY = 3;

const FORBIDDEN_METRIC_KEY_PATTERN =
  /^(tenant_id|id_cliente|id_planta|email|auditor_email|nombre_planta|telefono|phone)$/i;

const PII_REPLACEMENT_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]'],
  [/https?:\/\/\S+/gi, '[URL]'],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP]'],
  [/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-])\d{3,4}[\s.-]\d{4}\b/g, '[TELEFONO]'],
  [/\b(?:TNT|PLT|AREA|ACT|ESD|CAPA|TKT|AUD|SOP)-[A-Z0-9_-]{2,24}\b/gi, '[CODIGO_INTERNO]'],
  [/\b(?:planta|sede|nave|linea|línea|celda)\s+[A-ZÁÉÍÓÚÑ0-9_-]{1,24}\b/gi, '[UBICACION]'],
  [/\b\d{6,}\b/g, '[FOLIO]'],
];

/**
 * Compuerta 2 del embudo de privacidad: elimina correos, URLs, IPs, teléfonos,
 * códigos de activos/tickets y nombres de líneas/plantas de cualquier texto libre.
 */
export function scrubTechnicalTextPii(rawText: string, maxLength = 200): string {
  if (maxLength <= 0) return '';
  let clean = String(rawText || '').trim();
  if (!clean) return '';

  for (const [pattern, replacement] of PII_REPLACEMENT_RULES) {
    clean = clean.replace(pattern, replacement);
  }

  clean = clean.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  if (maxLength <= 3) return clean.slice(0, maxLength);
  return `${clean.slice(0, maxLength - 3)}...`;
}

function sanitizeTelemetryValue(value: unknown): unknown {
  if (typeof value === 'string') return scrubTechnicalTextPii(value, 200);
  if (Array.isArray(value)) return value.map((item) => sanitizeTelemetryValue(item));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_METRIC_KEY_PATTERN.test(k)) continue;
      out[k] = sanitizeTelemetryValue(v);
    }
    return out;
  }
  return value;
}

/**
 * Trunca cualquier marca temporal al lunes de la semana (YYYY-MM-DD UTC) para
 * impedir correlación temporal exacta con turnos o auditorías de un cliente.
 */
export function toMondayIsoWeek(dateInput: string | Date = new Date()): string {
  const parsed = dateInput instanceof Date ? new Date(dateInput.getTime()) : new Date(dateInput);
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const day = safeDate.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  safeDate.setUTCDate(safeDate.getUTCDate() + diffToMonday);
  return safeDate.toISOString().slice(0, 10);
}

/**
 * Compuerta 1 + 2: construye un sobre de telemetría estrictamente sin tenant_id ni PII.
 */
export function buildZeroPiiTelemetryEnvelope(input: {
  region_macro?: string;
  industria_vertical?: string;
  tipo_senal: 'CAPA_CLUSTER' | 'PREDICTIVE_DRIFT' | 'KNOWLEDGE_GAP';
  tipo_activo?: string;
  norma_referencia?: string;
  etiqueta_cruda: string;
  metricas?: Record<string, unknown>;
  fecha_evento?: string | Date;
}): AnonymizedTelemetryEnvelope {
  const normalizeCode = (v: string | undefined, fallback: string) =>
    String(v || fallback)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_/-]/g, '_') || fallback;

  return {
    periodo_semana: toMondayIsoWeek(input.fecha_evento),
    region_macro: normalizeCode(input.region_macro, 'GLOBAL'),
    industria_vertical: normalizeCode(input.industria_vertical, 'MANUFACTURA_ELECTRONICA'),
    tipo_senal: input.tipo_senal,
    tipo_activo: normalizeCode(input.tipo_activo, 'GENERAL'),
    norma_referencia: String(input.norma_referencia || 'ANSI/ESD S20.20').trim().slice(0, 80),
    etiqueta_canonica: scrubTechnicalTextPii(input.etiqueta_cruda, 200) || 'CONSULTA_TECNICA_GENERAL',
    metricas_json: input.metricas
      ? (sanitizeTelemetryValue(input.metricas) as Record<string, unknown>)
      : {},
  };
}

/**
 * Compuerta 4: valida el umbral de k-anonimato antes de exponer cualquier patrón
 * en el Mapa de Calor Global del SuperAdmin.
 */
export function meetsKAnonymityThreshold(
  distinctTenantsCount: number,
  k = DEFAULT_K_ANONYMITY
): boolean {
  return Number.isFinite(distinctTenantsCount) && distinctTenantsCount >= k;
}

/**
 * Normaliza lecturas científicas ESD (M * 10^n) a escala logarítmica base 10.
 */
export function normalizeScientificToLog10(
  mantisa?: number | null,
  exponent?: number | null,
  expandedDecimal?: number | null
): number | null {
  if (typeof mantisa === 'number' && Number.isFinite(mantisa) && mantisa > 0) {
    const exp = typeof exponent === 'number' && Number.isFinite(exponent) ? exponent : 0;
    return Number((Math.log10(mantisa) + exp).toFixed(4));
  }
  if (typeof expandedDecimal === 'number' && Number.isFinite(expandedDecimal) && expandedDecimal > 0) {
    return Number(Math.log10(expandedDecimal).toFixed(4));
  }
  return null;
}

export function computeLinearRegression(points: ReadonlyArray<{ x: number; y: number }>): {
  slopeDay: number;
  stddev: number;
} {
  const n = points.length;
  if (n < 2) return { slopeDay: 0, stddev: 0 };

  const meanX = points.reduce((acc, p) => acc + p.x, 0) / n;
  const meanY = points.reduce((acc, p) => acc + p.y, 0) / n;

  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }

  return {
    slopeDay: sxx > 0 ? sxy / sxx : 0,
    stddev: Math.sqrt(syy / (n - 1)),
  };
}

export function estimateTimeToFailureDays(
  latest: number,
  slopeDay: number,
  minLim: number | null,
  maxLim: number | null
): number | null {
  if (slopeDay > 0.002 && maxLim !== null && latest < maxLim) {
    return Number(((maxLim - latest) / slopeDay).toFixed(2));
  }
  if (slopeDay < -0.002 && minLim !== null && latest > minLim) {
    return Number(((latest - minLim) / Math.abs(slopeDay)).toFixed(2));
  }
  return null;
}

const TTF_RISK_TIERS: ReadonlyArray<{
  maxDays: number;
  prob30d: number;
  risk: PredictiveRiskTier;
}> = [
  { maxDays: 7, prob30d: 0.9, risk: 'CRITICO_INMINENTE' },
  { maxDays: 10, prob30d: 0.82, risk: 'CRITICO_INMINENTE' },
  { maxDays: 15, prob30d: 0.72, risk: 'ALTO_PREVENTIVO' },
  { maxDays: 21, prob30d: 0.58, risk: 'ALTO_PREVENTIVO' },
  { maxDays: 30, prob30d: 0.48, risk: 'OBSERVACION' },
  { maxDays: 45, prob30d: 0.25, risk: 'OBSERVACION' },
];

export function classifyDriftRisk(
  outOfBounds: boolean,
  ttfDays: number | null
): { prob30d: number; risk: PredictiveRiskTier } {
  if (outOfBounds) return { prob30d: 0.99, risk: 'CRITICO_INMINENTE' };
  if (ttfDays === null) return { prob30d: 0.05, risk: 'ESTABLE' };

  const tier = TTF_RISK_TIERS.find((t) => ttfDays <= t.maxDays);
  return tier ? { prob30d: tier.prob30d, risk: tier.risk } : { prob30d: 0.15, risk: 'ESTABLE' };
}

/**
 * Motor estadístico determinístico de deriva sobre series de tiempo log10(Ohms).
 * Replica exactamente la lógica de `compute_asset_log10_drift` en PostgreSQL para
 * entornos híbridos (GAS Beta / Node Worker / Previsualización local).
 */
export function computeLog10DriftSummary(
  samples: Log10SamplePoint[],
  thresholds: Log10DriftThresholds = { min_log10: 5.0, max_log10: 9.0 }
): Log10DriftResult | null {
  const valid = samples
    .map((s) => ({
      ts: new Date(s.fecha_auditoria).getTime(),
      y: Number(s.valor_log10),
    }))
    .filter((s) => Number.isFinite(s.ts) && Number.isFinite(s.y))
    .sort((a, b) => a.ts - b.ts);

  if (valid.length === 0) return null;

  const minLim = thresholds.min_log10 ?? null;
  const maxLim = thresholds.max_log10 ?? null;
  if (minLim !== null && maxLim !== null && minLim > maxLim) {
    throw new RangeError(`Umbrales log10 inválidos: min_log10 (${minLim}) > max_log10 (${maxLim}).`);
  }

  const t0 = valid[0].ts;
  const points = valid.map((v) => ({ x: (v.ts - t0) / 86400000, y: v.y }));
  const { slopeDay, stddev } = computeLinearRegression(points);
  const latest = points[points.length - 1].y;
  const ttfDays = estimateTimeToFailureDays(latest, slopeDay, minLim, maxLim);
  const outOfBounds =
    (maxLim !== null && latest >= maxLim) || (minLim !== null && latest <= minLim);
  const { prob30d, risk } = classifyDriftRisk(outOfBounds, ttfDays);

  return {
    muestras_analizadas: valid.length,
    ultima_lectura_log10: Number(latest.toFixed(4)),
    umbral_min_log10: minLim,
    umbral_max_log10: maxLim,
    pendiente_log10_dia: Number(slopeDay.toFixed(6)),
    desviacion_log10: Number(stddev.toFixed(4)),
    dias_estimados_ttf: ttfDays,
    probabilidad_falla_30d: prob30d,
    nivel_riesgo: risk,
  };
}
