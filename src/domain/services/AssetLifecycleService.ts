import type {
  AssetLifecycleComponentMtbf,
  AssetLifecycleProfileDto,
  AssetLifecycleRiskLevel,
  AssetLifecycleTimelineEvent,
  CommercialEngineType,
  DualCommercialRadarResponse,
  DualRadarOpportunityDto,
  GlobalPainTelemetryCluster,
  PreventiveMaintenanceOrderDto,
  TelemetrySignalType,
  TriajeFindingDto,
  ZeroPiiKnowledgeGapSignal,
} from '../contracts/sharedDomain';

/**
 * ============================================================================
 * 📈 ASSET LIFECYCLE ENGINE (RUL & MTBF) + DUAL B2B COMMERCIAL RADAR
 * ============================================================================
 * Isomórfico (puro TypeScript sin dependencias Node) para:
 * 1. Proyección de Días Restantes antes de Falla (Estimated Days to Failure / RUL)
 *    mediante regresión lineal OLS en escala log10 frente al umbral ANSI/ESD S20.20.
 * 2. Cálculo de MTBF (Mean Time Between Failures) por activo y por componente
 *    estructurado de tickets CAPA, con alertas de mantenimiento preventivo.
 * 3. Clasificación Dual del Radar Comercial B2B (Control Plane SAAS_OWNER):
 *    - Motor 1: HARDWARE_PRODUCTS (consumibles, kits de reemplazo, RTLS)
 *    - Motor 2: CONSULTING_SERVICES (Knowledge Gaps SOP, pre-auditoría S20.20)
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface Log10MeasurementSample {
  timestampMs: number;
  valueLog10: number;
}

export interface LifecycleAuditInput {
  id_auditoria: string;
  fecha: string;
  dictamen: string;
  motivo?: string;
  auditor?: string;
  valor_log10?: number | null;
}

export interface LifecycleCapaInput {
  id_ticket: string;
  estado: string;
  fecha_creacion: string;
  fecha_cierre?: string | null;
  sintoma_notas?: string;
  causa_raiz?: string;
  acciones_correctivas?: string;
  causa_raiz_categoria?: string;
  componente_afectado?: string;
  accion_correctiva_tipo?: string;
  medicion_cierre?: string;
  medicion_cierre_log10?: number | null;
  reparado_por?: string;
}

export interface BuildAssetLifecycleInput {
  asset: {
    id_activo: string;
    descripcion: string;
    tipo_activo?: string;
    id_planta: string;
    nombre_planta?: string;
    id_area: string;
    nombre_area?: string;
    estado?: string;
    estado_kpi?: string;
  };
  audits: readonly LifecycleAuditInput[];
  tickets: readonly LifecycleCapaInput[];
  triajeFindings?: readonly TriajeFindingDto[];
  preventiveOrders?: readonly PreventiveMaintenanceOrderDto[];
  thresholdLog10?: number;
  now?: Date;
}

function parseDateMs(raw?: string | null): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Extrae una lectura log10 desde el texto de motivo/lectura si no vino numérica.
 */
export function extractLog10FromText(text?: string | null): number | null {
  const raw = String(text || '');
  const sci = raw.match(/(\d+(?:[.,]\d+)?)\s*(?:[x×*]\s*10\^?|[eE])\s*([+-]?\d{1,2})/);
  if (sci) {
    const m = Number(sci[1].replace(',', '.'));
    const e = Number(sci[2]);
    if (Number.isFinite(m) && m > 0 && Number.isFinite(e)) {
      return Number((Math.log10(m) + e).toFixed(3));
    }
  }
  const logDirect = raw.match(/log10[:=\s]+(\d+(?:\.\d+)?)/i);
  if (logDirect) {
    const val = Number(logDirect[1]);
    if (Number.isFinite(val)) return Number(val.toFixed(3));
  }
  return null;
}

/**
 * Regresión lineal OLS para calcular pendiente de deriva eléctrica (log10 / día).
 */
export function computeLinearLog10DriftSlope(samples: readonly Log10MeasurementSample[]): number {
  if (samples.length < 2) return 0;
  const sorted = [...samples].sort((a, b) => a.timestampMs - b.timestampMs);
  const t0 = sorted[0].timestampMs;
  const xs = sorted.map((s) => (s.timestampMs - t0) / MS_PER_DAY);
  const ys = sorted.map((s) => s.valueLog10);

  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    num += dx * (ys[i] - meanY);
    den += dx * dx;
  }
  if (den <= 1e-9) return 0;
  return Number((num / den).toFixed(5));
}

/**
 * Calcula MTBF global y desglosado por componente afectado a partir del historial CAPA.
 */
export function computeComponentMtbfBreakdown(
  tickets: readonly LifecycleCapaInput[]
): {
  overallMtbfDays: number | null;
  topCriticalComponent: string | null;
  daysSinceLastFailure: number | null;
  components: AssetLifecycleComponentMtbf[];
} {
  const datedTickets = tickets
    .map((t) => ({
      ticket: t,
      ms: parseDateMs(t.fecha_creacion),
      comp: String(t.componente_afectado || t.causa_raiz_categoria || 'GENERAL').trim().toUpperCase(),
    }))
    .filter((entry): entry is { ticket: LifecycleCapaInput; ms: number; comp: string } => entry.ms !== null)
    .sort((a, b) => a.ms - b.ms);

  let overallMtbfDays: number | null = null;
  if (datedTickets.length >= 2) {
    let totalGapDays = 0;
    for (let i = 1; i < datedTickets.length; i++) {
      totalGapDays += Math.max(0.5, (datedTickets[i].ms - datedTickets[i - 1].ms) / MS_PER_DAY);
    }
    overallMtbfDays = Number((totalGapDays / (datedTickets.length - 1)).toFixed(1));
  }

  const byComp = new Map<string, number[]>();
  for (const item of datedTickets) {
    const arr = byComp.get(item.comp) || [];
    arr.push(item.ms);
    byComp.set(item.comp, arr);
  }

  const components: AssetLifecycleComponentMtbf[] = [];
  for (const [comp, times] of byComp.entries()) {
    let compMtbf: number | null = null;
    if (times.length >= 2) {
      let gap = 0;
      for (let i = 1; i < times.length; i++) {
        gap += Math.max(0.5, (times[i] - times[i - 1]) / MS_PER_DAY);
      }
      compMtbf = Number((gap / (times.length - 1)).toFixed(1));
    }
    components.push({
      componente: comp,
      total_fallas: times.length,
      mtbf_dias: compMtbf,
      ultima_intervencion: new Date(times[times.length - 1]).toISOString().slice(0, 10),
    });
  }

  components.sort((a, b) => b.total_fallas - a.total_fallas || (a.mtbf_dias ?? 9999) - (b.mtbf_dias ?? 9999));

  const lastFailureMs = datedTickets.length > 0 ? datedTickets[datedTickets.length - 1].ms : null;

  return {
    overallMtbfDays,
    topCriticalComponent: components[0]?.componente || null,
    daysSinceLastFailure: lastFailureMs,
    components,
  };
}

/**
 * Combina proyección por deriva eléctrica log10 y ciclo histórico MTBF para estimar RUL (días).
 */
export function estimateRulDaysToThreshold(params: {
  latestLog10: number | null;
  slopeLog10PerDay: number;
  thresholdLog10: number;
  mtbfDays: number | null;
  daysSinceLastFailure: number | null;
}): number | null {
  const candidates: number[] = [];

  if (params.latestLog10 !== null) {
    if (params.latestLog10 >= params.thresholdLog10) {
      candidates.push(0);
    } else if (params.slopeLog10PerDay > 0.0005) {
      const driftDays = (params.thresholdLog10 - params.latestLog10) / params.slopeLog10PerDay;
      candidates.push(Math.max(0, Math.min(365, driftDays)));
    }
  }

  if (params.mtbfDays !== null && params.daysSinceLastFailure !== null) {
    const remainingCycle = Math.max(0, params.mtbfDays - params.daysSinceLastFailure);
    candidates.push(Math.min(365, remainingCycle));
  }

  if (candidates.length === 0) return null;
  return Number(Math.min(...candidates).toFixed(1));
}

export function classifyLifecycleRisk(
  rulDays: number | null,
  openCapaCount: number,
  latestLog10: number | null,
  thresholdLog10: number
): AssetLifecycleRiskLevel {
  if (openCapaCount > 0 || (latestLog10 !== null && latestLog10 >= thresholdLog10)) {
    return 'REEMPLAZO_INMINENTE';
  }
  if (rulDays !== null) {
    if (rulDays <= 7) return 'REEMPLAZO_INMINENTE';
    if (rulDays <= 21) return 'PREVENTIVO_PROXIMO';
    if (rulDays <= 45) return 'VIGILANCIA';
  }
  return 'OPTIMO';
}

/**
 * Construye el expediente integral ("Hoja de Vida RUL/MTBF") de un activo ESD.
 */
export function buildAssetLifecycleProfile(input: BuildAssetLifecycleInput): AssetLifecycleProfileDto {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const thresholdLog10 = input.thresholdLog10 ?? 9.0; // 1.0 x 10^9 Ohms límite ANSI/ESD S20.20

  const samples: Log10MeasurementSample[] = [];
  for (const au of input.audits) {
    const ms = parseDateMs(au.fecha);
    const val = typeof au.valor_log10 === 'number' ? au.valor_log10 : extractLog10FromText(au.motivo);
    if (ms !== null && val !== null) {
      samples.push({ timestampMs: ms, valueLog10: val });
    }
  }
  for (const tk of input.tickets) {
    if (typeof tk.medicion_cierre_log10 === 'number') {
      const ms = parseDateMs(tk.fecha_cierre || tk.fecha_creacion);
      if (ms !== null) {
        samples.push({ timestampMs: ms, valueLog10: tk.medicion_cierre_log10 });
      }
    }
  }
  samples.sort((a, b) => a.timestampMs - b.timestampMs);

  const slope = computeLinearLog10DriftSlope(samples);
  const latestLog10 = samples.length > 0 ? samples[samples.length - 1].valueLog10 : null;

  const mtbfInfo = computeComponentMtbfBreakdown(input.tickets);
  const daysSinceLastFailure =
    mtbfInfo.daysSinceLastFailure !== null
      ? Math.max(0, (nowMs - mtbfInfo.daysSinceLastFailure) / MS_PER_DAY)
      : null;

  const rulDays = estimateRulDaysToThreshold({
    latestLog10,
    slopeLog10PerDay: slope,
    thresholdLog10,
    mtbfDays: mtbfInfo.overallMtbfDays,
    daysSinceLastFailure,
  });

  const openCapaCount = input.tickets.filter((t) => String(t.estado).toUpperCase() !== 'CERRADO').length;
  const riskLevel = classifyLifecycleRisk(rulDays, openCapaCount, latestLog10, thresholdLog10);

  const totalAudits = input.audits.length;
  const passedAudits = input.audits.filter((a) => String(a.dictamen).toUpperCase() === 'CUMPLE').length;
  const compliancePct = totalAudits > 0 ? Math.round((passedAudits / totalAudits) * 100) : 100;

  let preventiveAlert: string | null = null;
  if (riskLevel === 'REEMPLAZO_INMINENTE' || riskLevel === 'PREVENTIVO_PROXIMO') {
    const compLabel = mtbfInfo.topCriticalComponent || 'componente crítico ESD';
    if (rulDays !== null && mtbfInfo.overallMtbfDays !== null) {
      preventiveAlert = `Mantenimiento preventivo recomendado: RUL proyectado en ${rulDays} días (MTBF ${mtbfInfo.overallMtbfDays}d en ${compLabel}). Programar intervención antes del paro en línea.`;
    } else if (rulDays !== null) {
      preventiveAlert = `Deriva eléctrica detectada (+${slope.toFixed(4)} log10/día): cruce estimado de límite S20.20 en ${rulDays} días. Programar preventivo.`;
    } else {
      preventiveAlert = `Estación con incidente CAPA abierto o fuera de especificación. Requiere inspección preventiva inmediata en ${compLabel}.`;
    }
  }

  // Línea de tiempo unificada (Auditorías + CAPA + Hallazgos Triaje + Órdenes Preventivas)
  const timeline: AssetLifecycleTimelineEvent[] = [];

  for (const au of input.audits) {
    const ok = String(au.dictamen).toUpperCase() === 'CUMPLE';
    timeline.push({
      id: `AUD-${au.id_auditoria}`,
      fecha: au.fecha,
      tipo: 'AUDITORIA',
      titulo: ok ? 'Auditoría S20.20 Conforme' : 'Auditoría S20.20 No Conforme',
      detalle: au.motivo || (ok ? 'Lectura dentro de tolerancia normativa.' : 'Desviación fuera de rango.'),
      severity: ok ? 'OK' : 'CRITICAL',
      lectura_log10: typeof au.valor_log10 === 'number' ? au.valor_log10 : extractLog10FromText(au.motivo),
      actor: au.auditor,
    });
  }

  for (const tk of input.tickets) {
    const closed = String(tk.estado).toUpperCase() === 'CERRADO';
    timeline.push({
      id: `CAPA-${tk.id_ticket}`,
      fecha: closed ? tk.fecha_cierre || tk.fecha_creacion : tk.fecha_creacion,
      tipo: closed ? 'CAPA_CERRADO' : 'CAPA_ABIERTO',
      titulo: closed
        ? `CAPA ${tk.id_ticket} Certificado (${tk.accion_correctiva_tipo || 'REPARACIÓN'})`
        : `CAPA ${tk.id_ticket} Abierto`,
      detalle: closed
        ? `${tk.componente_afectado ? `[${tk.componente_afectado}] ` : ''}${tk.causa_raiz || tk.sintoma_notas || ''} ${tk.medicion_cierre ? `· Cierre: ${tk.medicion_cierre}` : ''}`.trim()
        : tk.sintoma_notas || 'Incidente en proceso de diagnóstico.',
      severity: closed ? 'INFO' : 'CRITICAL',
      lectura_log10: tk.medicion_cierre_log10 ?? null,
      actor: tk.reparado_por,
    });
  }

  for (const tr of input.triajeFindings || []) {
    timeline.push({
      id: `TRJ-${tr.id_hallazgo}`,
      fecha: tr.created_at,
      tipo: 'HALLAZGO_TRIAJE',
      titulo: `Hallazgo QR (${tr.motivo.replace(/_/g, ' ')})`,
      detalle: `Ubicación: ${tr.ubicacion_encontrada} · Estado: ${tr.estado_hallazgo}${tr.notas ? ` · ${tr.notas}` : ''}`,
      severity: tr.estado_hallazgo === 'DEVUELTO_A_ESTACION' ? 'OK' : 'WARN',
      actor: tr.reportado_por_nombre,
    });
  }

  for (const po of input.preventiveOrders || []) {
    timeline.push({
      id: `PRV-${po.id_orden}`,
      fecha: po.fecha_programada || po.created_at,
      tipo: 'PREVENTIVO',
      titulo: `Orden Preventiva · ${po.componente_objetivo}`,
      detalle: `${po.motivo_predictivo} (${po.estado})`,
      severity: po.estado === 'COMPLETADA' ? 'OK' : 'WARN',
    });
  }

  timeline.sort((a, b) => (parseDateMs(b.fecha) ?? 0) - (parseDateMs(a.fecha) ?? 0));

  return {
    id_activo: input.asset.id_activo,
    descripcion: input.asset.descripcion,
    tipo_activo: input.asset.tipo_activo || 'ESTACION_ESD',
    id_planta: input.asset.id_planta,
    nombre_planta: input.asset.nombre_planta,
    id_area: input.asset.id_area,
    nombre_area: input.asset.nombre_area,
    estado_operativo: input.asset.estado || 'ACTIVO',
    total_auditorias: totalAudits,
    tasa_cumplimiento_pct: compliancePct,
    total_fallas_capa: input.tickets.length,
    total_hallazgos_triaje: (input.triajeFindings || []).length,
    mtbf_dias: mtbfInfo.overallMtbfDays,
    rul_dias_estimados: rulDays,
    tasa_deriva_log10_dia: slope,
    ultima_lectura_log10: latestLog10,
    umbral_norma_log10: thresholdLog10,
    componente_critico_top: mtbfInfo.topCriticalComponent,
    riesgo_vida_util: riskLevel,
    alerta_preventiva_sugerida: preventiveAlert,
    componentes_mtbf: mtbfInfo.components,
    ordenes_preventivas: [...(input.preventiveOrders || [])],
    timeline: timeline.slice(0, 40),
    calculado_en: now.toISOString(),
  };
}

/**
 * Clasifica una señal de telemetría Zero-PII en uno de los 2 motores comerciales B2B.
 */
export function resolveCommercialEngineForSignal(
  tipoSenal: TelemetrySignalType,
  explicitEngine?: CommercialEngineType
): CommercialEngineType {
  if (explicitEngine === 'HARDWARE_PRODUCTS' || explicitEngine === 'CONSULTING_SERVICES') {
    return explicitEngine;
  }
  if (tipoSenal === 'KNOWLEDGE_GAP') return 'CONSULTING_SERVICES';
  return 'HARDWARE_PRODUCTS';
}

function offerCopyForHardwareSignal(cluster: GlobalPainTelemetryCluster): {
  title: string;
  offer: string;
} {
  if (cluster.tipo_senal === 'ASSET_LOST_TRIAJE') {
    return {
      title: `Extravío recurrente en ${cluster.tipo_activo}`,
      offer: 'Paquete RTLS (Tags RFID UHF / BLE + Portales EPA) con alertas de geofencing en vivo.',
    };
  }
  if (cluster.tipo_activo.includes('IONIZ')) {
    return {
      title: `Desgaste acelerado en ${cluster.metricas_json?.componente_afectado || 'Emisores de Ionizador'}`,
      offer: 'Kit de reemplazo de agujas emisoras de tungsteno + póliza de recalibración STM3.1.',
    };
  }
  if (cluster.tipo_activo.includes('TAPETE') || cluster.tipo_activo.includes('SUPERFICIE')) {
    return {
      title: `Degradación disipativa en ${cluster.tipo_activo}`,
      offer: 'Renovación de tapetes ESD bicapa certificados S4.1 + limpiador antiestático sin silicona.',
    };
  }
  return {
    title: `Falla recurrente de hardware en ${cluster.tipo_activo}`,
    offer:
      cluster.metricas_json?.solucion_b2b_sugerida ||
      'Kit de consumibles certificados ANSI/ESD S20.20 (cables, broches, monitores continuos).',
  };
}

/**
 * Motor del Radar Comercial B2B Dual (exclusivo Control Plane SAAS_OWNER).
 * Garantiza k-anonimato (conteo_clientes_unicos >= minKAnonymity) y Zero-PII.
 */
export function buildDualCommercialRadar(params: {
  clusters: readonly GlobalPainTelemetryCluster[];
  knowledgeGapSignals?: readonly ZeroPiiKnowledgeGapSignal[];
  minKAnonymity?: number;
}): DualCommercialRadarResponse {
  const minK = Math.max(1, params.minKAnonymity ?? 3);
  const hardwareOpportunities: DualRadarOpportunityDto[] = [];
  const consultingOpportunities: DualRadarOpportunityDto[] = [];

  let totalHardwareEvents = 0;
  let totalConsultingEvents = 0;
  let assetLostSignalsCount = 0;
  let knowledgeGapsCount = 0;

  for (const cluster of params.clusters) {
    if (cluster.conteo_clientes_unicos < minK) continue;
    const engine = resolveCommercialEngineForSignal(cluster.tipo_senal, cluster.motor_comercial);
    const priority: DualRadarOpportunityDto['prioridad_comercial'] =
      cluster.frecuencia_eventos >= 15 || cluster.conteo_clientes_unicos >= 5
        ? 'ALTA'
        : cluster.frecuencia_eventos >= 6
          ? 'MEDIA'
          : 'EXPLORATORIA';

    if (cluster.tipo_senal === 'ASSET_LOST_TRIAJE') {
      assetLostSignalsCount += cluster.frecuencia_eventos;
    }

    if (engine === 'HARDWARE_PRODUCTS') {
      totalHardwareEvents += cluster.frecuencia_eventos;
      const copy = offerCopyForHardwareSignal(cluster);
      hardwareOpportunities.push({
        id_oportunidad: `HW-${cluster.id_registro}`,
        motor_comercial: 'HARDWARE_PRODUCTS',
        titulo_oportunidad: copy.title,
        oferta_sugerida: copy.offer,
        senales_respaldo: [cluster.tipo_senal],
        tipo_activo: cluster.tipo_activo,
        componente_clave: cluster.metricas_json?.componente_afectado || null,
        total_eventos: cluster.frecuencia_eventos,
        clientes_unicos: cluster.conteo_clientes_unicos,
        prioridad_comercial: priority,
        etiqueta_resumen: cluster.etiqueta_canonica,
      });
    } else {
      totalConsultingEvents += cluster.frecuencia_eventos;
      if (cluster.tipo_senal === 'KNOWLEDGE_GAP') {
        knowledgeGapsCount += cluster.frecuencia_eventos;
      }
      consultingOpportunities.push({
        id_oportunidad: `CS-${cluster.id_registro}`,
        motor_comercial: 'CONSULTING_SERVICES',
        titulo_oportunidad: `Brecha SOP / Normativa en ${cluster.tipo_activo}`,
        oferta_sugerida:
          cluster.metricas_json?.solucion_b2b_sugerida ||
          'Paquete de Consultoría: redacción de SOPs internos, capacitación EPA y pre-auditoría ANSI/ESD S20.20.',
        senales_respaldo: [cluster.tipo_senal],
        tipo_activo: cluster.tipo_activo,
        componente_clave: null,
        total_eventos: cluster.frecuencia_eventos,
        clientes_unicos: cluster.conteo_clientes_unicos,
        prioridad_comercial: priority,
        etiqueta_resumen: cluster.etiqueta_canonica,
      });
    }
  }

  // Agrupa señales en vivo de Knowledge Gaps del Sprint 2 respetando k-anonimato por blind_tenant_hmac
  const gapGroups = new Map<
    string,
    { tipoActivo: string; sampleLabel: string; events: number; distinctHmacs: Set<string> }
  >();
  for (const sig of params.knowledgeGapSignals || []) {
    const key = String(sig.tipo_activo || 'GENERAL').toUpperCase();
    const current = gapGroups.get(key) || {
      tipoActivo: key,
      sampleLabel: sig.etiqueta_canonica,
      events: 0,
      distinctHmacs: new Set<string>(),
    };
    current.events += 1;
    current.distinctHmacs.add(sig.blind_tenant_hmac);
    gapGroups.set(key, current);
  }

  for (const [key, grp] of gapGroups.entries()) {
    if (grp.distinctHmacs.size < minK) continue;
    knowledgeGapsCount += grp.events;
    totalConsultingEvents += grp.events;
    consultingOpportunities.push({
      id_oportunidad: `CS-KG-${key}`,
      motor_comercial: 'CONSULTING_SERVICES',
      titulo_oportunidad: `Consultas sin SOP interno N1 (${grp.tipoActivo})`,
      oferta_sugerida:
        'Servicio de Estandarización Documental: creación de Work Instructions (SOP N1) + validación en piso ANSI/ESD S20.20.',
      senales_respaldo: ['KNOWLEDGE_GAP'],
      tipo_activo: grp.tipoActivo,
      componente_clave: null,
      total_eventos: grp.events,
      clientes_unicos: grp.distinctHmacs.size,
      prioridad_comercial: grp.events >= 10 ? 'ALTA' : 'MEDIA',
      etiqueta_resumen: grp.sampleLabel,
    });
  }

  hardwareOpportunities.sort((a, b) => b.total_eventos - a.total_eventos);
  consultingOpportunities.sort((a, b) => b.total_eventos - a.total_eventos);

  return {
    success: true,
    hardware_opportunities: hardwareOpportunities,
    consulting_opportunities: consultingOpportunities,
    summary: {
      total_hardware_events: totalHardwareEvents,
      total_consulting_events: totalConsultingEvents,
      knowledge_gaps_count: knowledgeGapsCount,
      asset_lost_signals_count: assetLostSignalsCount,
      k_anonymity_min_clients: minK,
    },
  };
}
