import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchProductDocs, recordAnonymizedUxFrictionSignal } from './ola5Sprint3Engine.mjs';
import { decryptByomSecret } from './vaultStorageEngine.mjs';
import {
  buildTenantSopCacheFingerprint,
  classifyAndEmitCommercialSignal,
  detectRayitoNavigationActions,
  isLiveTelemetryQuery,
  lookupRayitoSemanticCache,
  recordRayitoCacheHit,
  resolveRayitoQuotaSnapshot,
  scrubStrictZeroPiiText,
  selectComplexityRoutingTier,
  storeRayitoSemanticCache,
  toMondayWeekKey,
} from './rayitoAssistantEngine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const GEMINI_CASCADE_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash'
];

const modelCooldownUntil = new Map();

export const GLOBAL_STANDARD_KNOWLEDGE = [
  {
    source_scope: 'GLOBAL_STANDARD',
    priority_tier: 2,
    citation_ref: 'ANSI/ESD S20.20 Tabla 3',
    doc_title: 'Superficies de Trabajo Disipativas (Worksurfaces)',
    tipo_activo: 'TAPETE_DISIPATIVO',
    excerpt_text:
      'La resistencia punto a tierra (RtG) y punto a punto (RtP) en tapetes y superficies de trabajo EPA debe mantenerse entre 1.0×10^6 Ω y < 1.0×10^9 Ω bajo verificación periódica con electrodos de 2.27 kg (5 lb) según ANSI/ESD STM4.1.'
  },
  {
    source_scope: 'GLOBAL_STANDARD',
    priority_tier: 2,
    citation_ref: 'ANSI/ESD S20.20 Tabla 1',
    doc_title: 'Puesta a Tierra de Personal (Muñequeras y Calzado)',
    tipo_activo: 'MUNIEQUERA_DUAL',
    excerpt_text:
      'El sistema correa de muñeca + cable debe medir entre 8.0×10^5 Ω (0.8 MΩ) y 3.5×10^7 Ω (35 MΩ). El sistema calzado/talonera-piso debe mantenerse < 1.0×10^9 Ω (o < 3.5×10^7 Ω según plan de control).'
  },
  {
    source_scope: 'GLOBAL_STANDARD',
    priority_tier: 2,
    citation_ref: 'ANSI/ESD STM3.1',
    doc_title: 'Ionización de Aire y Voltaje de Balance (Offset)',
    tipo_activo: 'IONIZADOR',
    excerpt_text:
      'El voltaje residual (offset balance) de ionizadores de banco/techo debe permanecer dentro de ±35 V (ideal < ±15 V) y el tiempo de descarga de 1000 V a 100 V debe cumplir el límite del plan EPA (típico < 5 s).'
  },
  {
    source_scope: 'GLOBAL_STANDARD',
    priority_tier: 2,
    citation_ref: 'ESD STM7.1',
    doc_title: 'Pisos Conductivos y Estantería Metálica Aterrizada',
    tipo_activo: 'PISO_CONDUCTIVO',
    excerpt_text:
      'Los pisos ESD y racks metálicos aterrizados deben mantener resistencia a tierra < 1.0×10^9 Ω (rango disipativo 1.0×10^6 a 1.0×10^9 Ω) con continuidad verificada hacia el punto común de tierra.'
  },
  {
    source_scope: 'GLOBAL_STANDARD',
    priority_tier: 2,
    citation_ref: 'ESD TR53',
    doc_title: 'Verificación de Cumplimiento y Etiquetado de Áreas EPA',
    tipo_activo: 'GENERAL',
    excerpt_text:
      'Cada Área Protegida ESD (EPA) requiere señalización visible en accesos, integridad mecánica de broches y cables banana, registro trazable de mediciones y apertura de acción correctiva (CAPA) ante cualquier lectura fuera de tolerancia.'
  }
];

export const CURATED_INDUSTRY_BEST_PRACTICES = [
  {
    source_scope: 'CURATED_INDUSTRY_BP',
    priority_tier: 4,
    citation_ref: 'BP-ESD-RH-01',
    doc_title: 'Control de Humedad Relativa en Líneas SMT y Ensamble EPA',
    tipo_activo: 'GENERAL',
    excerpt_text:
      'Referencia general de industria: mantener humedad relativa entre 35% y 55% RH minimiza carga triboeléctrica; evitar operar debajo de 30% RH sin compensación activa con ionizadores.'
  },
  {
    source_scope: 'CURATED_INDUSTRY_BP',
    priority_tier: 4,
    citation_ref: 'BP-ESD-MAT-02',
    doc_title: 'Mantenimiento Preventivo de Tapetes Disipativos sin Silicona',
    tipo_activo: 'TAPETE',
    excerpt_text:
      'Referencia general de industria: limpiar tapetes ESD con soluciones libres de silicona e IPA; los residuos de flux elevan RtG por encima de 1.0×10^9 Ω.'
  },
  {
    source_scope: 'CURATED_INDUSTRY_BP',
    priority_tier: 4,
    citation_ref: 'BP-ESD-ION-03',
    doc_title: 'Frecuencia de Limpieza de Emisores de Tungsteno en Ionizadores',
    tipo_activo: 'IONIZADOR',
    excerpt_text:
      'Referencia general de industria: en zonas SMT con reflujo, limpiar emisores cada 2–4 semanas con hisopo libre de pelusa y verificar balance ±15 V.'
  },
  {
    source_scope: 'CURATED_INDUSTRY_BP',
    priority_tier: 4,
    citation_ref: 'BP-ESD-SMT-04',
    doc_title: 'Manejo y Aterrizamiento de Stencils y Marcos SMT',
    tipo_activo: 'STENCIL',
    excerpt_text:
      'Referencia general de industria: almacenar marcos stencil en racks conductivos aterrizados (< 1×10^9 Ω) y validar continuidad antes del montaje en impresora de pasta.'
  },
  {
    source_scope: 'CURATED_INDUSTRY_BP',
    priority_tier: 4,
    citation_ref: 'BP-ESD-OPT-05',
    doc_title: 'Control Electroestático en Lupas y Microscopios de Inspección',
    tipo_activo: 'LUPA',
    excerpt_text:
      'Referencia general de industria: emplear lentes con recubrimiento antiestático y verificar continuidad a tierra del brazo articulado para evitar acumulación > 1,000 V.'
  }
];

function readDotEnvKey(filePath, keyName) {
  try {
    if (!fs.existsSync(filePath)) return '';
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const k = line.slice(0, eqIdx).trim();
      if (k !== keyName) continue;
      return line.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    }
  } catch {
    return '';
  }
  return '';
}

export function resolveGeminiApiKey(db) {
  const fromDb = String(db?.aiConfig?.geminiApiKey || '').trim();
  if (fromDb) return fromDb;
  const fromEnv = String(process.env.GEMINI_API_KEY || '').trim();
  if (fromEnv) return fromEnv;
  const fromLocalEnv = readDotEnvKey(path.join(__dirname, '.env'), 'GEMINI_API_KEY');
  if (fromLocalEnv) return fromLocalEnv;
  return readDotEnvKey(path.join(ROOT_DIR, '.env'), 'GEMINI_API_KEY');
}

export function maskApiKey(rawKey) {
  const clean = String(rawKey || '').trim();
  if (!clean) return '';
  if (clean.length < 8) return '••••••••••••';
  return `${clean.slice(0, 4)}••••••••••••${clean.slice(-4)}`;
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const STOPWORDS = new Set([
  'que', 'como', 'cual', 'cuales', 'para', 'con', 'sin', 'del', 'las', 'los', 'una', 'uno',
  'por', 'este', 'esta', 'estos', 'estas', 'sobre', 'tiene', 'tienen', 'esta', 'estan',
  'hay', 'puedo', 'hacer', 'debo', 'dime', 'dame', 'quiero', 'saber', 'ver', 'mas', 'muy',
  'pero', 'todo', 'todos', 'todas', 'hoy', 'ahora', 'aqui', 'eso', 'esa', 'esd'
]);

function tokenize(text) {
  return normalizeText(text)
    .replace(/[^a-z0-9.\-_^\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

export function computeLexicalScore(queryText, targetText) {
  const qTokens = tokenize(queryText);
  if (qTokens.length === 0) return 0;
  const tNorm = normalizeText(targetText);
  const tSet = new Set(tokenize(targetText));
  const seen = new Set();
  let hits = 0;
  for (const qt of qTokens) {
    if (seen.has(qt)) continue;
    seen.add(qt);
    if (tSet.has(qt) || (qt.length >= 4 && tNorm.includes(qt))) {
      hits += 1;
    }
  }
  const denom = Math.max(Math.min(seen.size, 6), 2);
  return Number(Math.min(0.96, (hits / denom) * 0.92).toFixed(4));
}

function formatScientificOhms(val) {
  if (!Number.isFinite(val) || val <= 0) return String(val);
  const exp = Math.floor(Math.log10(val));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(2)}×10^${exp} Ω`;
}

function parseMeasurementFromQuery(query) {
  const raw = String(query || '');
  // Scientific notation: 4.2e9, 4.2x10^9, 4.2 * 10^9, 10^10
  const sciMatch = raw.match(/(\d+(?:[.,]\d+)?)\s*(?:[x×*]\s*10\^?|[eE])\s*([+-]?\d{1,2})/);
  if (sciMatch) {
    const m = Number(sciMatch[1].replace(',', '.'));
    const e = Number(sciMatch[2]);
    if (Number.isFinite(m) && Number.isFinite(e)) {
      const val = m * Math.pow(10, e);
      return { kind: 'RESISTANCE', value: val, log10: Math.log10(Math.max(1e-6, val)), raw: sciMatch[0] };
    }
  }
  const powOnly = raw.match(/10\^\s*(\d{1,2})/);
  if (powOnly) {
    const e = Number(powOnly[1]);
    const val = Math.pow(10, e);
    return { kind: 'RESISTANCE', value: val, log10: e, raw: powOnly[0] };
  }
  // Voltage offset: +58V, -42 V, 60 volts
  const voltMatch = raw.match(/([+-]?\d+(?:[.,]\d+)?)\s*(?:v|volt|volts|voltios)\b/i);
  if (voltMatch) {
    const v = Number(voltMatch[1].replace(',', '.'));
    if (Number.isFinite(v)) {
      return { kind: 'VOLTAGE', value: v, raw: voltMatch[0] };
    }
  }
  return null;
}

function buildLiveOperationalContext(tenant, session, query, meta = {}) {
  const siteScope = session?.id_planta && session.id_planta !== 'GLOBAL' ? session.id_planta : null;
  const scopedAssets = (tenant.activos || []).filter((a) => !siteScope || a.id_planta === siteScope);
  const assetIds = new Set(scopedAssets.map((a) => a.id_activo));
  const scopedTickets = (tenant.tickets || []).filter((t) => !siteScope || t.id_planta === siteScope || assetIds.has(t.id_activo));
  const scopedAudits = (tenant.auditorias || []).filter((au) => assetIds.has(au.id_activo));
  const scopedRisks = (tenant.predictiveRisks || []).filter((r) => assetIds.has(r.id_activo));

  const plantMap = new Map((tenant.plantas || []).map((p) => [p.id_planta, p.nombre_planta]));
  const areaMap = new Map((tenant.areas || []).map((a) => [a.id_area, a.nombre_area]));

  const historyTexts = Array.isArray(meta.history)
    ? meta.history.slice(-6).map((h) => String(h?.text || ''))
    : [];
  const fullContextText = [query, meta.id_activo || '', ...historyTexts].join('\n');
  const normQuery = normalizeText(query);
  const normFull = normalizeText(fullContextText);

  // Match assets mentioned explicitly in query first, then history/active asset
  const matchedAssets = [];
  const seenAsset = new Set();
  const pushAsset = (asset) => {
    if (!asset || seenAsset.has(asset.id_activo)) return;
    seenAsset.add(asset.id_activo);
    matchedAssets.push(asset);
  };

  for (const code of query.match(/\bESD-\d+\b/gi) || []) {
    pushAsset(scopedAssets.find((a) => a.id_activo.toUpperCase() === code.toUpperCase()));
  }
  // Match by station code fragments (SMT-04, SIMCO-03, ICT-02, ENS-07, ALM-01) or description tokens
  for (const asset of scopedAssets) {
    const descNorm = normalizeText(asset.descripcion);
    const shortCodes = descNorm.match(/\b[a-z]{2,6}-\d{2,3}\b/g) || [];
    if (shortCodes.some((c) => normQuery.includes(c))) {
      pushAsset(asset);
      continue;
    }
    if (computeLexicalScore(query, `${asset.id_activo} ${asset.descripcion} ${asset.tipo_activo}`) >= 0.45) {
      pushAsset(asset);
    }
  }
  if (matchedAssets.length === 0 && meta.id_activo) {
    // Only attach activeAssetId if user asks about "esta estación", "este equipo", "aquí", or mentions its code in history
    const asksActive = /\b(esta|este|activo|estacion|equipo|aqui|actual|seleccionad)\b/i.test(normQuery);
    if (asksActive) {
      pushAsset(scopedAssets.find((a) => a.id_activo.toUpperCase() === String(meta.id_activo).toUpperCase()));
    }
  }
  if (matchedAssets.length === 0) {
    for (const code of normFull.match(/\besd-\d+\b/gi) || []) {
      pushAsset(scopedAssets.find((a) => a.id_activo.toUpperCase() === code.toUpperCase()));
    }
  }

  // Match specific tickets mentioned (TKT-101, etc.)
  const matchedTickets = [];
  for (const tCode of query.match(/\bTKT-\d+\b/gi) || []) {
    const found = scopedTickets.find((t) => t.id_ticket.toUpperCase() === tCode.toUpperCase());
    if (found) {
      matchedTickets.push(found);
      pushAsset(scopedAssets.find((a) => a.id_activo === found.id_activo));
    }
  }

  // Compute KPIs
  let cumple = 0;
  let porVencer = 0;
  let vencidos = 0;
  let falla = 0;
  let baja = 0;
  for (const a of scopedAssets) {
    if (a.estado === 'BAJA') { baja++; continue; }
    if (a.estado_kpi === 'CUMPLE') cumple++;
    else if (a.estado_kpi === 'POR_VENCER') porVencer++;
    else if (a.estado_kpi === 'VENCIDO') vencidos++;
    else if (a.estado_kpi === 'FALLA') falla++;
  }
  const activeCount = Math.max(1, scopedAssets.length - baja);
  const complianceRate = Math.round((cumple / activeCount) * 100);
  const openTickets = scopedTickets.filter((t) => t.estado !== 'CERRADO');
  const closedTickets = scopedTickets.filter((t) => t.estado === 'CERRADO');

  // Hierarchical RAG retrieval — 4 strict authority levels:
  //   N1 (1.35x): TENANT_SOP (SOPs privados del tenant)
  //   N2 (1.10x): GLOBAL_STANDARD (ANSI/ESD S20.20 / IEC 61340-5-1)
  //   N3 (0.90x): VALIDATED_CAPA (Historial CAPA cerrado de la planta)
  //   N4 (0.65x): CURATED_INDUSTRY_BP (Base curada de mejores prácticas)
  const ragCandidates = [];
  const searchStr = `${query} ${matchedAssets.map((a) => `${a.tipo_activo} ${a.descripcion}`).join(' ')}`;

  const requestedAssetType = String(meta?.tipo_activo || '').trim().toUpperCase();
  const explicitDocCodeInQuery = /\b(?:SOP|WI|PRO|DOC)-[A-Z0-9-]+\b/i.test(query);

  const todayIso = new Date().toISOString().slice(0, 10);
  const sopDocById = new Map((tenant.sopDocuments || []).map((d) => [d.id_sop_doc, d]));

  for (const chunk of tenant.sopChunks || []) {
    if (siteScope && chunk.id_planta && chunk.id_planta !== siteScope) continue;
    const parentDoc = chunk.id_sop_doc ? sopDocById.get(chunk.id_sop_doc) : null;
    if (parentDoc) {
      if (String(parentDoc.estado_documento || 'APROBADO').toUpperCase() !== 'APROBADO') continue;
      if (parentDoc.vigente_hasta && String(parentDoc.vigente_hasta).slice(0, 10) < todayIso) continue;
    }
    const chunkTargetType = String(chunk.tipo_activo_aplicable || '').trim().toUpperCase();
    const targetText = explicitDocCodeInQuery
      ? `${chunk.source_doc_id || ''} ${chunk.doc_title} ${chunk.section_ref} ${chunkTargetType} ${chunk.chunk_text}`
      : `${chunk.doc_title.replace(/\b(?:SOP|WI|PRO|DOC)-[A-Z0-9-]+\b/gi, '')} ${chunkTargetType} ${chunk.chunk_text}`;
    const score = computeLexicalScore(
      searchStr.replace(/\b(?:sop|procedimiento|instructivo|interno|corporativo)\b/gi, ' '),
      targetText
    );
    const typeMismatch =
      requestedAssetType &&
      requestedAssetType !== 'ALL' &&
      requestedAssetType !== 'GENERAL' &&
      chunkTargetType &&
      chunkTargetType !== 'ALL' &&
      !chunkTargetType.includes(requestedAssetType) &&
      !requestedAssetType.includes(chunkTargetType);
    const minThreshold = typeMismatch ? 0.45 : 0.24;
    if (score >= minThreshold) {
      ragCandidates.push({
        source_scope: 'TENANT_SOP',
        priority_tier: 1,
        source_label: 'Nivel 1 · SOP Interno',
        citation_ref: `${chunk.source_doc_id} ${chunk.section_ref}`,
        doc_title: chunk.doc_title,
        excerpt_text: chunk.chunk_text,
        similitud_coseno: score,
        weighted_score: Number((score * 1.35).toFixed(4))
      });
    }
  }

  if (!meta?.strictSopOnly) {
    for (const std of GLOBAL_STANDARD_KNOWLEDGE) {
      const score = computeLexicalScore(searchStr, `${std.citation_ref} ${std.doc_title} ${std.tipo_activo} ${std.excerpt_text}`);
      if (score >= 0.15) {
        ragCandidates.push({
          source_scope: 'GLOBAL_STANDARD',
          priority_tier: 2,
          source_label: 'Nivel 2 · Norma ANSI/ESD S20.20',
          citation_ref: std.citation_ref,
          doc_title: std.doc_title,
          excerpt_text: std.excerpt_text,
          similitud_coseno: score,
          weighted_score: Number((score * 1.1).toFixed(4))
        });
      }
    }

    for (const tk of closedTickets) {
      if (!tk.causa_raiz && !tk.acciones_correctivas) continue;
      const score = computeLexicalScore(searchStr, `${tk.id_activo} ${tk.sintoma_notas || ''} ${tk.causa_raiz || ''} ${tk.acciones_correctivas || ''} ${tk.componente_afectado || ''}`);
      if (score >= 0.18) {
        ragCandidates.push({
          source_scope: 'VALIDATED_CAPA',
          priority_tier: 3,
          source_label: 'Nivel 3 · Historial CAPA Planta',
          citation_ref: `Ticket ${tk.id_ticket}`,
          doc_title: `RCA Validado (${tk.id_activo})`,
          excerpt_text: `Causa Raíz: ${tk.causa_raiz || '-'} | Acción: ${tk.acciones_correctivas || '-'}`,
          similitud_coseno: score,
          weighted_score: Number((score * 0.9).toFixed(4))
        });
      }
    }

    for (const bp of CURATED_INDUSTRY_BEST_PRACTICES) {
      const score = computeLexicalScore(searchStr, `${bp.citation_ref} ${bp.doc_title} ${bp.tipo_activo} ${bp.excerpt_text}`);
      if (score >= 0.14) {
        ragCandidates.push({
          source_scope: 'CURATED_INDUSTRY_BP',
          priority_tier: 4,
          source_label: 'Nivel 4 · Mejores Prácticas Curadas',
          citation_ref: bp.citation_ref,
          doc_title: bp.doc_title,
          excerpt_text: bp.excerpt_text,
          similitud_coseno: score,
          weighted_score: Number((score * 0.65).toFixed(4))
        });
      }
    }
  }

  // Jerarquía estricta: primero Nivel de Autoridad (1 -> 2 -> 3 -> 4), luego relevancia ponderada
  ragCandidates.sort((a, b) => a.priority_tier - b.priority_tier || b.weighted_score - a.weighted_score);
  const citations = ragCandidates.slice(0, 6);
  const hasTier1Sop = citations.some((c) => c.priority_tier === 1 && c.source_scope === 'TENANT_SOP');

  return {
    scopeLabel: siteScope ? `${plantMap.get(siteScope) || siteScope} (${siteScope})` : 'Vista GLOBAL Multisitio',
    scopedAssets,
    scopedTickets,
    openTickets,
    closedTickets,
    scopedAudits,
    scopedRisks,
    matchedAssets,
    matchedTickets,
    citations,
    hasTier1Sop,
    kpis: { total: scopedAssets.length, cumple, porVencer, vencidos, falla, baja, complianceRate, openTicketsCount: openTickets.length },
    plantMap,
    areaMap
  };
}

function matchB2BSolution(db, query, matchedAssets) {
  const catalog = (db?.controlPlane?.solutionsCatalog || []).filter((s) => s.activo !== false);
  const targetTypes = new Set(matchedAssets.map((a) => String(a.tipo_activo || '').toUpperCase()));
  const search = `${query} ${matchedAssets.map((a) => `${a.tipo_activo} ${a.descripcion}`).join(' ')}`;

  let best = null;
  let bestScore = 0;
  for (const sol of catalog) {
    let score = computeLexicalScore(
      search,
      `${sol.titulo_prescriptivo} ${sol.categoria} ${sol.trigger_pattern_text || ''} ${sol.resumen_tecnico || ''}`
    );
    const ruleType = String(sol.trigger_rules_json?.tipo_activo || '').toUpperCase();
    if (ruleType && targetTypes.has(ruleType)) {
      score = Math.min(0.95, score + 0.35);
    }
    if (score >= 0.38 && score > bestScore) {
      bestScore = score;
      best = {
        id_solucion: sol.id_solucion,
        titulo_prescriptivo: sol.titulo_prescriptivo,
        categoria: sol.categoria,
        sku_o_servicio_ref: sol.sku_o_servicio_ref,
        match_score: Number(score.toFixed(2)),
        cta_label: sol.accion_cta_json?.label || 'Solicitar Cotización'
      };
    }
  }
  return best;
}

async function callGeminiCascade(apiKey, systemInstruction, contents) {
  const trace = [];
  const now = Date.now();

  for (const model of GEMINI_CASCADE_MODELS) {
    const cooldown = modelCooldownUntil.get(model) || 0;
    if (cooldown > now) {
      trace.push(`${model}:cooldown`);
      continue;
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: {
            temperature: 0.25,
            responseMimeType: 'application/json'
          }
        })
      });

      const raw = await res.text();
      let json = {};
      try { json = JSON.parse(raw); } catch { json = {}; }

      if (res.ok && json.candidates?.length > 0) {
        const text = (json.candidates[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
        if (text) {
          trace.push(`${model}:ok`);
          return { ok: true, text, model_used: model, trace };
        }
      }

      const errMsg = json?.error?.message || `HTTP ${res.status}`;
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        trace.push(`${model}:fatal_${res.status}`);
        return { ok: false, fatalError: errMsg, trace };
      }

      if (res.status === 429 || res.status === 503 || res.status === 504) {
        modelCooldownUntil.set(model, Date.now() + 60_000);
      }
      trace.push(`${model}:err_${res.status}`);
    } catch (err) {
      trace.push(`${model}:net_err(${String(err?.message || err).slice(0, 40)})`);
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, fatalError: null, trace };
}

function buildSmartLocalResponse(db, tenant, ctx, query, meta) {
  const normQ = normalizeText(query);
  const measurement = parseMeasurementFromQuery(query);
  const toolsExecuted = ['get_site_compliance_kpis'];
  const liveCards = [];
  let severity = 'INFO';
  let summary = '';
  let steps = [];
  let isKnowledgeGap = false;
  let tags = 'Consulta General';

  const isGreeting = /^(hola|buen[oa]s|hey|saludos|que tal|ayuda|help)\b/i.test(normQ) && normQ.length < 45;
  const asksKpis = /\b(resumen|estado|estatus|kpi|cumplimiento|cuant[ao]s|general|planta|falla|fallando|vencid|por vencer|critico|riesgo|deriva|alerta)\b/i.test(normQ);
  const asksTickets = /\b(ticket|capa|incidente|abiert|cerrad|reparacion|causa raiz|rca|tkt-)\b/i.test(normQ);
  const asksProtocols = /\b(protocolo|checklist|pregunta|parametro|catalogo|frecuencia|formulario)\b/i.test(normQ);
  const productDocMatches = matchProductDocs(query);
  const isPlatformHowTo =
    ctx.matchedAssets.length === 0 &&
    !measurement &&
    productDocMatches.length > 0 &&
    productDocMatches[0].score >= 0.45 &&
    /\b(como|configur|conect|subir|activar|autoriz|revoc|zebra|impinj|meraki|minew|power\s?bi|looker|jit|token|byom|jerarquia|secuencia)\b/i.test(normQ);
  let extraCitations = [];

  // 1. Greeting
  if (isGreeting && ctx.matchedAssets.length === 0 && !measurement) {
    summary = `¡Hola! Soy tu **Copiloto Técnico ESD** conectado en tiempo real a **${tenant.razon_social}** (${ctx.scopeLabel}).\n\nActualmente monitoreas **${ctx.kpis.total} estaciones** (**${ctx.kpis.complianceRate}% en norma**): ${ctx.kpis.cumple} cumplen, ${ctx.kpis.falla} en falla, ${ctx.kpis.vencidos} vencidas y ${ctx.kpis.openTicketsCount} tickets CAPA abiertos.\n\nPuedes preguntarme por un equipo específico (ej. \`ESD-0003\`), evaluar una lectura (ej. \`4.2×10^9 Ω\` o \`+58 V\`), consultar tickets CAPA, revisar alertas de deriva log10 o preguntar límites ANSI/ESD S20.20.`;
    steps = [
      'Pregunta por un equipo específico: "¿Cuál es el estado y diagnóstico de ESD-0003?"',
      'Evalúa una medición de piso: "Mi tapete SMT marcó 4.2e9 Ohms, ¿cumple S20.20?"',
      'Consulta tickets activos: "¿Qué tickets CAPA abiertos tenemos y cómo resolverlos?"'
    ];
    liveCards.push(
      { label: 'Cumplimiento EPA', value: `${ctx.kpis.complianceRate}% (${ctx.kpis.cumple}/${ctx.kpis.total})`, status: ctx.kpis.complianceRate >= 90 ? 'OK' : 'WARNING' },
      { label: 'Tickets CAPA Abiertos', value: String(ctx.kpis.openTicketsCount), status: ctx.kpis.openTicketsCount > 0 ? 'WARNING' : 'OK' }
    );
    tags = 'Bienvenida, Resumen';
  }
  // 1b. Copiloto Dual — Guía Oficial de Plataforma (PRODUCT_DOCS) + Señal Zero-PII UX
  else if (isPlatformHowTo) {
    const topDoc = productDocMatches[0];
    toolsExecuted.push('search_product_docs');
    tags = `Guía Plataforma, PRODUCT_DOCS, ${topDoc.modulo}`;
    summary = `### ${topDoc.titulo}\n\n**[PRODUCT_DOCS · ${topDoc.doc_id}]** ${topDoc.resumen}`;
    steps = [...topDoc.pasos];
    extraCitations = productDocMatches.map((d) => ({
      source_scope: 'PRODUCT_DOCS',
      priority_tier: 2,
      citation_ref: d.doc_id,
      doc_title: d.titulo,
      excerpt_text: d.resumen,
      similitud_coseno: d.score
    }));
    liveCards.push(
      { label: 'Base Oficial', value: `PRODUCT_DOCS (${topDoc.doc_id})`, status: 'OK' },
      { label: 'Módulo Guía', value: topDoc.modulo.toUpperCase(), status: 'OK' }
    );
    recordAnonymizedUxFrictionSignal(db, {
      modulo: topDoc.modulo,
      componente: topDoc.titulo,
      event_type: 'COPILOT_PRODUCT_QUESTION'
    });
  }
  // 2. Scientific / Voltage Measurement Evaluation
  else if (measurement) {
    toolsExecuted.push('search_hierarchical_rag');
    tags = 'Evaluación Lectura, ANSI/ESD S20.20';
    if (measurement.kind === 'VOLTAGE') {
      const absV = Math.abs(measurement.value);
      const passes = absV <= 35;
      const ideal = absV <= 15;
      severity = passes ? (ideal ? 'BAJO' : 'MEDIO') : 'CRITICO';
      summary = `Evaluación de **Voltaje Residual (Offset Balance)** para lectura **${measurement.value > 0 ? '+' : ''}${measurement.value} V** bajo **ANSI/ESD STM3.1**:\n\n` +
        (passes
          ? `✅ **CUMPLE NORMA** (dentro del límite ±35 V). ${ideal ? 'Se encuentra en zona óptima (< ±15 V).' : 'Sin embargo, está cerca del umbral de alerta; conviene programar limpieza preventiva de agujas emisoras.'}`
          : `❌ **FUERA DE NORMA (FALLA ESD)**: excede el límite normativo de **±35 V** por **${(absV - 35).toFixed(1)} V**. Se debe bloquear la estación, abrir Ticket CAPA y recalibrar el ionizador antes de procesar componentes sensibles.`);
      const topSopVolt = ctx.citations.find((c) => c.priority_tier === 1 && c.source_scope === 'TENANT_SOP');
      steps = passes
        ? [
            'Registrar la medición en Kiosco y confirmar tiempo de descarga (< 5 s de 1000 V a 100 V).',
            topSopVolt
              ? `Mantener limpieza periódica de emisores de tungsteno según ${topSopVolt.citation_ref} (${topSopVolt.doc_title}).`
              : 'Mantener limpieza periódica de emisores de tungsteno según procedimiento interno de ionización.'
          ]
        : [
            'Detener el procesamiento de ensambles sensibles en la estación afectada y abrir Ticket CAPA.',
            'Limpiar las agujas emisoras de tungsteno con hisopo libre de pelusa (sin solventes residuales).',
            'Recalibrar el voltaje de balance a < ±15 V con Monitor de Placa Cargada (CPM) según ANSI/ESD STM3.1.',
            'Verificar tiempo de descarga (< 5 s) y capturar lectura post-reparación para cerrar el CAPA.'
          ];
      liveCards.push(
        { label: 'Lectura Evaluada', value: `${measurement.value > 0 ? '+' : ''}${measurement.value} V`, status: passes ? 'OK' : 'FAIL' },
        { label: 'Límite STM3.1', value: '±35 V', status: 'OK' }
      );
    } else {
      const isWrist = /\b(munequera|correa|pulsera|cable|personal|operador)\b/i.test(normQ);
      const minLim = isWrist ? 8e5 : 1e6;
      const maxLim = isWrist ? 3.5e7 : 1e9;
      const limitLabel = isWrist ? '8.0×10^5 – 3.5×10^7 Ω (Tabla 1)' : '1.0×10^6 – 1.0×10^9 Ω (Tabla 3)';
      const passes = measurement.value >= minLim && measurement.value <= maxLim;
      const tooHigh = measurement.value > maxLim;
      severity = passes ? 'BAJO' : 'ALTO';
      summary = `Evaluación científica para **${formatScientificOhms(measurement.value)}** (\`log10 = ${measurement.log10.toFixed(2)}\`) en **${isWrist ? 'Sistema Muñequera + Cable' : 'Superficie / Tapete Disipativo EPA'}**:\n\n` +
        (passes
          ? `✅ **CUMPLE ANSI/ESD S20.20** dentro del rango ${limitLabel}.${measurement.log10 >= 8.7 && !isWrist ? ' ⚠️ Atención: la lectura se acerca al límite superior (10^9 Ω), indicando posible deriva por residuo superficial.' : ''}`
          : tooHigh
            ? `❌ **FALLA POR ALTA RESISTENCIA (AISLANTE)**: supera el máximo permitido (${limitLabel}). Un valor superior impide drenar carga electrostática de forma controlada.`
            : `❌ **FALLA POR BAJA RESISTENCIA (CONDUCTIVO EXCESIVO)**: por debajo de ${formatScientificOhms(minLim)} (${limitLabel}), con riesgo de descarga rápida (CDM/HBM) o seguridad eléctrica.`);
      steps = passes
        ? [
            'Registrar lectura en Kiosco para renovar vigencia normativa de la estación.',
            'Monitorear tendencia log10 en las siguientes 3 verificaciones para prevenir deriva.'
          ]
        : isWrist
          ? [
              'Inspeccionar contacto de piel con la banda elástica y probar continuidad del cable enrollado.',
              'Reemplazar la correa o cable de muñequera (verificar resistor de seguridad de 1 MΩ).',
              'Repetir prueba en tester de personal y certificar lectura entre 8.0×10^5 y 3.5×10^7 Ω.'
            ]
          : [
              'Verificar continuidad física del broche de tierra, cable banana y punto común de tierra (Common Point Ground).',
              ctx.citations.find((c) => c.priority_tier === 1 && c.source_scope === 'TENANT_SOP')
                ? `Aplicar limpieza certificada según ${ctx.citations.find((c) => c.priority_tier === 1 && c.source_scope === 'TENANT_SOP').citation_ref}.`
                : 'Limpiar el tapete únicamente con limpiador antiestático libre de IPA y silicona.',
              'Repetir medición RtG con electrodos de 2.27 kg (5 lb) a 100 V durante 15 s según ANSI/ESD STM4.1.',
              'Si persiste fuera de rango, reemplazar el tapete y registrar la medición de cierre en el Ticket CAPA.'
            ];
      liveCards.push(
        { label: 'Magnitud Medida', value: formatScientificOhms(measurement.value), status: passes ? 'OK' : 'FAIL' },
        { label: 'Escala log10', value: measurement.log10.toFixed(2), status: passes ? 'OK' : 'CRITICAL' },
        { label: 'Rango S20.20', value: isWrist ? '8×10^5–3.5×10^7 Ω' : '10^6–10^9 Ω', status: 'OK' }
      );
    }
    if (ctx.matchedAssets.length > 0) {
      const a = ctx.matchedAssets[0];
      summary += `\n\n**Estación referenciada:** \`${a.id_activo}\` — ${a.descripcion} (Estado actual en sistema: **${a.estado_kpi}**).`;
    }
  }
  // 3. Specific Asset Dossier
  else if (ctx.matchedAssets.length > 0) {
    toolsExecuted.push('get_asset_technical_dossier', 'get_predictive_log10_alerts', 'search_hierarchical_rag');
    const targetAssets = ctx.matchedAssets.slice(0, 2);
    tags = `Diagnóstico Activo, ${targetAssets.map((a) => a.id_activo).join(', ')}`;
    const blocks = [];
    for (const a of targetAssets) {
      const aAudits = ctx.scopedAudits.filter((au) => au.id_activo === a.id_activo);
      const aTickets = ctx.scopedTickets.filter((t) => t.id_activo === a.id_activo);
      const aRisk = ctx.scopedRisks.find((r) => r.id_activo === a.id_activo);
      const lastAud = aAudits[0];
      const openTks = aTickets.filter((t) => t.estado !== 'CERRADO');
      if (a.estado_kpi === 'FALLA') severity = 'CRITICO';
      else if (a.estado_kpi === 'VENCIDO' || a.estado_kpi === 'POR_VENCER') severity = severity === 'CRITICO' ? 'CRITICO' : 'ALTO';
      else severity = severity === 'INFO' ? 'BAJO' : severity;

      const lines = [
        `### Expediente en vivo: \`${a.id_activo}\` — ${a.descripcion}`,
        `• **Ubicación:** ${ctx.plantMap.get(a.id_planta) || a.id_planta} · ${a.nombre_area || ctx.areaMap.get(a.id_area) || a.id_area}`,
        `• **Tipo / Estado:** ${a.tipo_activo} · Operación: **${a.estado}** · Estatus S20.20: **${a.estado_kpi}**`,
        lastAud
          ? `• **Última auditoría:** \`${lastAud.id_auditoria}\` (${String(lastAud.fecha).slice(0, 10)}) — Dictamen **${lastAud.dictamen}** · \`log10 = ${lastAud.valor_log10}\` (Auditor: ${lastAud.auditor})`
          : '• **Auditorías:** Sin registros recientes en base de datos.'
      ];
      if (aRisk) {
        lines.push(`• **Alerta Predictiva log10:** Riesgo **${aRisk.nivel_riesgo}** · pendiente \`+${aRisk.pendiente_log10_dia}/día\` · TTF estimado **${aRisk.dias_estimados_ttf} días** (Prob. falla 30d: ${Math.round(aRisk.probabilidad_falla_30d * 100)}%).`);
      }
      if (openTks.length > 0) {
        lines.push(`• **Tickets CAPA activos (${openTks.length}):** ${openTks.map((t) => `\`${t.id_ticket}\` [${t.estado}]: ${t.sintoma_notas}`).join(' | ')}`);
      }
      blocks.push(lines.join('\n'));

      liveCards.push(
        { label: `Estado ${a.id_activo}`, value: a.estado_kpi, status: a.estado_kpi === 'CUMPLE' ? 'OK' : a.estado_kpi === 'POR_VENCER' ? 'WARNING' : 'FAIL' },
        ...(lastAud ? [{ label: 'Último log10', value: String(lastAud.valor_log10), status: lastAud.dictamen === 'CUMPLE' ? 'OK' : 'CRITICAL' }] : []),
        ...(aRisk ? [{ label: 'TTF Estimado', value: `${aRisk.dias_estimados_ttf} días`, status: aRisk.dias_estimados_ttf <= 7 ? 'CRITICAL' : 'WARNING' }] : [])
      );
    }
    summary = blocks.join('\n\n');
    const topTier1Sop = ctx.citations.find((c) => c.priority_tier === 1 && c.source_scope === 'TENANT_SOP') || null;
    if (topTier1Sop) {
      summary += `\n\n**Procedimiento Interno Aplicable (${topTier1Sop.citation_ref} · ${topTier1Sop.doc_title}):** ${topTier1Sop.excerpt_text.slice(0, 220)}`;
    }
    const primary = targetAssets[0];
    if (primary.tipo_activo === 'IONIZADOR') {
      steps = [
        topTier1Sop
          ? `Seguir procedimiento interno ${topTier1Sop.citation_ref} (${topTier1Sop.doc_title}) para mantenimiento de ${primary.id_activo}.`
          : `Limpiar agujas emisoras de tungsteno de ${primary.id_activo} con hisopo libre de pelusa según guía de ionización.`,
        'Recalibrar offset de voltaje dentro de ±15 V (límite normativo ±35 V ANSI/ESD STM3.1).',
        'Validar tiempo de descarga (< 5 s) y cerrar Ticket CAPA con lectura post-reparación.'
      ];
    } else if (primary.estado_kpi === 'VENCIDO' || primary.estado_kpi === 'POR_VENCER') {
      steps = [
        `Programar auditoría normativa en Kiosco para ${primary.id_activo} antes de que expire su vigencia.`,
        'Verificar continuidad del punto común de tierra y limpieza de superficie disipativa.',
        'Registrar todas las iteraciones del protocolo asignado para emitir nuevo certificado S20.20.'
      ];
    } else if (primary.estado_kpi === 'FALLA') {
      steps = [
        `Mantener bloqueada ${primary.id_activo} hasta completar acción correctiva en Gestión CAPA.`,
        'Revisar causa raíz (broche de tierra, cable o degradación superficial) y aplicar limpieza certificada sin IPA.',
        'Registrar medición científica post-reparación dentro de norma y adjuntar evidencia fotográfica.'
      ];
    } else {
      steps = [
        `${primary.id_activo} opera dentro de norma; continuar verificación periódica cada ${primary.frecuencia_dias || 7} días.`,
        'Vigilar tendencia log10 para actuar preventivamente si supera 8.5.'
      ];
    }
  }
  // 4. CAPA Tickets Query
  else if (asksTickets) {
    toolsExecuted.push('search_hierarchical_rag');
    tags = 'Tickets CAPA, RCA';
    severity = ctx.openTickets.length > 0 ? 'ALTO' : 'BAJO';
    const openLines = ctx.openTickets.map(
      (t) => `• **${t.id_ticket}** (\`${t.id_activo}\` · ${t.estado} · Prioridad ${t.prioridad || 'ALTA'}): ${t.sintoma_notas}${t.causa_raiz ? ` — *RCA: ${t.causa_raiz}*` : ''}`
    );
    const closedLines = ctx.closedTickets.slice(0, 3).map(
      (t) => `• **${t.id_ticket}** (\`${t.id_activo}\` · CERRADO): RCA: ${t.causa_raiz || 'N/D'} | Acción: ${t.acciones_correctivas || 'N/D'}`
    );
    summary = `### Resumen de Gestión CAPA (${ctx.scopeLabel})\n\n` +
      `Hay **${ctx.openTickets.length} ticket(s) abierto(s)** y **${ctx.closedTickets.length} cerrado(s)**.\n\n` +
      (openLines.length > 0 ? `**Incidentes Activos:**\n${openLines.join('\n')}` : '✅ No hay incidentes CAPA abiertos en este momento.') +
      (closedLines.length > 0 ? `\n\n**Últimas Resoluciones Certificadas:**\n${closedLines.join('\n')}` : '');
    steps = ctx.openTickets.length > 0
      ? [
          `Atender con prioridad ${ctx.openTickets[0].id_ticket} (${ctx.openTickets[0].id_activo}) en el módulo Gestión CAPA.`,
          'Documentar Causa Raíz (RCA), acción correctiva y capturar la nueva medición científica post-reparación.',
          'Adjuntar evidencia fotográfica y certificar cierre para liberar la estación en el Centro de Control.'
        ]
      : ['Mantener el monitoreo diario en Kiosco y revisar alertas predictivas de deriva log10.'];
    liveCards.push(
      { label: 'CAPA Abiertos', value: String(ctx.openTickets.length), status: ctx.openTickets.length > 0 ? 'FAIL' : 'OK' },
      { label: 'CAPA Certificados', value: String(ctx.closedTickets.length), status: 'OK' }
    );
  }
  // 5. Protocols / Quality Catalog Query
  else if (asksProtocols) {
    tags = 'Calidad, Protocolos S20.20';
    const forms = tenant.formularios || [];
    const qs = tenant.preguntas || [];
    summary = `### Catálogo de Calidad y Protocolos (${ctx.scopeLabel})\n\n` +
      `Cuentas con **${qs.length} parámetros normativos** y **${forms.length} checklist(s) activos**:\n` +
      forms.map((f) => `• **${f.nombre_formulario}** (\`${f.id_formulario}\`): cada ${f.frecuencia_dias || 7} días · ${(f.preguntas_ids || []).length} parámetros asignados.`).join('\n') +
      `\n\n**Parámetros registrados:**\n` +
      qs.slice(0, 6).map((q) => `• \`${q.id_pregunta}\` ${q.texto_pregunta} (${q.tipo_dato}${q.norma_referencia ? ` · ${q.norma_referencia}` : ''})`).join('\n');
    steps = [
      'En Calidad y Protocolos puedes agregar nuevas preguntas con límites científicos M×10^n y candados de bloqueo.',
      'Vincula los parámetros a cada Checklist y asígnalo a las estaciones en Inventario de Activos.'
    ];
    liveCards.push(
      { label: 'Parámetros', value: String(qs.length), status: 'OK' },
      { label: 'Checklists', value: String(forms.length), status: 'OK' }
    );
  }
  // 6. Plant KPIs / Status / Drift Alerts Query
  else if (asksKpis) {
    toolsExecuted.push('get_predictive_log10_alerts');
    tags = 'KPIs Planta, Cumplimiento, Deriva log10';
    const problemAssets = ctx.scopedAssets.filter((a) => ['FALLA', 'VENCIDO', 'POR_VENCER'].includes(a.estado_kpi));
    severity = ctx.kpis.falla > 0 ? 'ALTO' : ctx.kpis.vencidos > 0 ? 'MEDIO' : 'BAJO';
    summary = `### Estado Operativo en Tiempo Real (${ctx.scopeLabel})\n\n` +
      `• **Cumplimiento actual:** **${ctx.kpis.complianceRate}%** (${ctx.kpis.cumple} de ${ctx.kpis.total} estaciones en norma).\n` +
      `• **Desglose:** ${ctx.kpis.cumple} Cumple · ${ctx.kpis.porVencer} Por Vencer · ${ctx.kpis.vencidos} Vencidas · ${ctx.kpis.falla} Falla ESD · ${ctx.kpis.openTicketsCount} CAPA abiertos.\n\n` +
      (problemAssets.length > 0
        ? `**Estaciones que requieren atención:**\n` + problemAssets.map((a) => `• \`${a.id_activo}\` **${a.descripcion}** (${a.nombre_area || a.id_area}) — **${a.estado_kpi}**`).join('\n')
        : '✅ Todas las estaciones están en norma ANSI/ESD S20.20.') +
      (ctx.scopedRisks.length > 0
        ? `\n\n**Alertas Predictivas de Deriva log10 (${ctx.scopedRisks.length}):**\n` + ctx.scopedRisks.map((r) => `• \`${r.id_activo}\` ${r.descripcion || ''}: \`log10=${r.ultima_lectura_log10}\`, pendiente \`+${r.pendiente_log10_dia}/día\`, TTF **${r.dias_estimados_ttf}d** (${r.nivel_riesgo}).`).join('\n')
        : '');
    steps = [
      ...(ctx.kpis.falla > 0 ? ['Resolver los tickets CAPA de las estaciones en estado FALLA antes de reanudar operación.'] : []),
      ...(ctx.kpis.vencidos > 0 ? ['Ejecutar auditoría en Kiosco para renovar la vigencia de las estaciones VENCIDAS.'] : []),
      ...(ctx.scopedRisks.length > 0 ? ['Aplicar mantenimiento preventivo en estaciones con alerta de deriva log10 positiva.'] : [])
    ];
    if (steps.length === 0) steps.push('Mantener el calendario preventivo vigente y revisar tendencias en Inteligencia BI.');
    liveCards.push(
      { label: 'Cumplimiento EPA', value: `${ctx.kpis.complianceRate}%`, status: ctx.kpis.complianceRate >= 90 ? 'OK' : 'WARNING' },
      { label: 'Fallas / Vencidas', value: `${ctx.kpis.falla} / ${ctx.kpis.vencidos}`, status: ctx.kpis.falla > 0 ? 'FAIL' : 'WARNING' },
      { label: 'Alertas Deriva log10', value: String(ctx.scopedRisks.length), status: ctx.scopedRisks.length > 0 ? 'CRITICAL' : 'OK' }
    );
  }
  // 7. Normative / SOP RAG Query
  else if (ctx.citations.length > 0 && ctx.citations[0].similitud_coseno >= 0.25) {
    toolsExecuted.push('search_hierarchical_rag');
    tags = 'Normativa, SOP, RAG';
    const top = ctx.citations[0];
    summary = `### Respuesta Normativa y Documental\n\nCon base en **${top.citation_ref} (${top.doc_title})**:\n\n${top.excerpt_text}` +
      (ctx.citations.length > 1
        ? `\n\n**Referencias complementarias:**\n` + ctx.citations.slice(1, 3).map((c) => `• **[${c.citation_ref}]** ${c.excerpt_text}`).join('\n')
        : '');
    steps = ctx.citations.slice(0, 3).map((c) => `[${c.citation_ref}] ${c.excerpt_text}`);
    liveCards.push(
      { label: 'Fuente Prioritaria', value: `Tier ${top.priority_tier} · ${top.citation_ref}`, status: 'OK' },
      { label: 'Coincidencia RAG', value: `${Math.round(top.similitud_coseno * 100)}%`, status: 'OK' }
    );
  }
  // 8. Honest Knowledge Gap (does NOT hallucinate or repeat SMT-04!)
  else {
    toolsExecuted.push('search_hierarchical_rag');
    isKnowledgeGap = true;
    severity = 'MEDIO';
    tags = 'Knowledge Gap, Sin Cobertura';
    summary = `No encontré un procedimiento interno (SOP), estación o registro específico en **${ctx.scopeLabel}** que responda con certeza a *"${query}"*.\n\n` +
      `Esta consulta quedó registrada como **brecha de conocimiento (Knowledge Gap)**. Para obtener un diagnóstico preciso con IA generativa completa, configura tu **Gemini API Key** en **Configuración y SSO → Seguridad IA**, o consulta directamente por:\n` +
      `• Código de estación (ej. \`${ctx.scopedAssets.slice(0, 3).map((a) => a.id_activo).join('`, `')}\`)\n` +
      `• Medición técnica (ej. \`4.2×10^9 Ω\` o \`+58 V\`)\n` +
      `• Estado de planta, tickets CAPA o límites ANSI/ESD S20.20 / STM3.1 / STM4.1.`;
    steps = [
      'Especifica el código del activo (ej. ESD-0001) o la magnitud medida (Ohms / Volts) para un diagnóstico puntual.',
      'Agrega un SOP interno o configura tu Gemini API Key en Administración → Seguridad IA para respuestas abiertas con LLM.'
    ];
    liveCards.push(
      { label: 'Estaciones en Planta', value: String(ctx.kpis.total), status: 'INFO' === 'INFO' ? 'OK' : 'WARNING' },
      { label: 'Cobertura Documental', value: 'Brecha detectada', status: 'WARNING' }
    );
  }

  const b2bRec = matchB2BSolution(db, query, ctx.matchedAssets);
  if (b2bRec) toolsExecuted.push('match_prescriptive_b2b_solution');

  return {
    success: true,
    summary_markdown: summary,
    severity_badge: severity,
    procedure_steps: steps,
    live_metrics_cards: liveCards,
    citations: extraCitations.length > 0 ? [...extraCitations, ...ctx.citations] : ctx.citations,
    tools_executed: toolsExecuted,
    cache_hit: false,
    is_knowledge_gap: isKnowledgeGap,
    b2b_recommendation: b2bRec,
    model_used: 'Motor Local Determinístico S20.20',
    tags,
    sentimiento: 'Neutral',
    grounding_assets: ctx.matchedAssets.map((a) => a.id_activo)
  };
}

const TONE_DIRECTIVES = {
  TECNICO_AUDITOR: 'Usa tono técnico formal de auditor certificado ANSI/ESD S20.20, citando métricas y referencias normativas exactas.',
  OPERATIVO_CONCISO: 'Usa tono operativo conciso de piso: viñetas breves, acciones directas y sin rodeos.',
  DIDACTICO_PISO: 'Usa tono didáctico y claro para operadores en entrenamiento, explicando el porqué de cada paso de seguridad ESD.'
};

async function callByomCustomEndpoint(gov, systemInstruction, userPrompt) {
  const endpoint = String(gov?.byom_endpoint_url || '').trim();
  const modelId = String(gov?.byom_model_id || '').trim();
  if (!endpoint || !endpoint.startsWith('https://') || !modelId) {
    return { ok: false, error: 'BYOM_CONFIG_INCOMPLETE' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const headers = { 'Content-Type': 'application/json' };
    const decryptedKey = decryptByomSecret(gov.byom_api_key_encrypted);
    if (decryptedKey) {
      headers.Authorization = `Bearer ${decryptedKey}`;
    }
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: modelId,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt }
        ]
      })
    });
    clearTimeout(timer);
    if (!resp.ok) return { ok: false, error: `BYOM_HTTP_${resp.status}` };
    const data = await resp.json();
    const text =
      data?.choices?.[0]?.message?.content ||
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      '';
    if (!text) return { ok: false, error: 'BYOM_EMPTY_RESPONSE' };
    return { ok: true, text, model_used: `${gov.byom_provider_type || 'BYOM'} (${modelId})` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'BYOM_NETWORK_ERROR' };
  }
}

export async function runAgenticCopilot(db, tenant, session, payload = {}) {
  const query = String(payload.pregunta || '').trim();
  if (!query) {
    return {
      success: false,
      summary_markdown: '',
      severity_badge: 'INFO',
      procedure_steps: [],
      live_metrics_cards: [],
      citations: [],
      tools_executed: [],
      cache_hit: false,
      is_knowledge_gap: false,
      error: 'Escribe una pregunta para consultar al Copiloto IA.'
    };
  }

  // Gobernanza IA del Cliente (Capa 2): kill switch, RBAC, tono, Solo SOPs N1 y BYOM
  const gov = tenant?.aiGovernancePolicy || {};
  const actorRole = String(session?.rol || '').toUpperCase();
  const isSaasOwner = actorRole === 'SAAS_OWNER';

  if (gov.copilot_enabled === false && !isSaasOwner) {
    return {
      success: false,
      code: 'COPILOT_DISABLED_BY_TENANT_POLICY',
      summary_markdown: '',
      severity_badge: 'INFO',
      procedure_steps: [],
      live_metrics_cards: [],
      citations: [],
      tools_executed: ['enforce_tenant_ai_governance'],
      cache_hit: false,
      is_knowledge_gap: false,
      error: 'COPILOT_DISABLED_BY_TENANT_POLICY: El Copiloto IA está desactivado en la Gobernanza IA de tu organización.'
    };
  }

  if (
    !isSaasOwner &&
    Array.isArray(gov.allowed_roles) &&
    gov.allowed_roles.length > 0 &&
    !gov.allowed_roles.map((r) => String(r).toUpperCase()).includes(actorRole)
  ) {
    return {
      success: false,
      code: 'COPILOT_ROLE_FORBIDDEN',
      summary_markdown: '',
      severity_badge: 'INFO',
      procedure_steps: [],
      live_metrics_cards: [],
      citations: [],
      tools_executed: ['enforce_tenant_ai_governance'],
      cache_hit: false,
      is_knowledge_gap: false,
      error: `COPILOT_ROLE_FORBIDDEN: El rol '${actorRole}' no está autorizado para usar el Copiloto IA según la política corporativa.`
    };
  }

  const strictSopOnly = Boolean(gov.strict_sop_only_mode);
  const operationalTone = TONE_DIRECTIVES[gov.operational_tone] ? gov.operational_tone : 'TECNICO_AUDITOR';

  const ctx = buildLiveOperationalContext(tenant, session, query, {
    id_activo: payload.id_activo,
    tipo_activo: payload.tipo_activo,
    history: payload.history,
    strictSopOnly
  });

  // Modo Estricto Solo SOPs N1: bloquear respuestas si no existe SOP interno indexado coincidente
  if (strictSopOnly && !ctx.hasTier1Sop) {
    return {
      success: true,
      summary_markdown:
        'Modo Estricto **Solo SOPs Internos (Nivel 1)** activo en tu organización: no se encontró ningún procedimiento interno indexado que respalde esta consulta. Para evitar respuestas no certificadas, carga o actualiza el SOP correspondiente en **Procesos y SOPs**.',
      severity_badge: 'MEDIO',
      procedure_steps: [
        'Abre el módulo Procesos y SOPs y verifica si existe un documento Nivel 1 para esta operación.',
        'Sube o actualiza el procedimiento oficial de planta para indexarlo en el motor RAG.',
        'Repite la consulta para recibir pasos respaldados 100% por tu documentación interna.'
      ],
      live_metrics_cards: [
        { label: 'Política IA', value: 'SOLO SOP N1', status: 'WARNING' },
        { label: 'Citas N1', value: '0 encontradas', status: 'WARNING' }
      ],
      citations: [],
      tools_executed: ['enforce_strict_sop_only_n1', 'search_hierarchical_rag'],
      cache_hit: false,
      is_knowledge_gap: true,
      model_used: `Policy Guard (${operationalTone})`,
      operational_tone: operationalTone,
      strict_sop_only_mode: true
    };
  }

  const apiKey = resolveGeminiApiKey(db);
  const activeModule = String(payload.modulo_contexto || 'dashboard');
  const liveTelemetry = isLiveTelemetryQuery(query, ctx);
  const quotaPreCheck = resolveRayitoQuotaSnapshot(tenant, { increment: false, db });
  const suggestedActions = detectRayitoNavigationActions(query, activeModule, ctx);
  const routingTier = selectComplexityRoutingTier(query, ctx);
  let result = null;
  let byomAttempted = false;

  const cacheVariant = `${operationalTone}|${buildTenantSopCacheFingerprint(tenant)}`;

  // Caché semántico por tenant (con fingerprint vivo de SOPs aprobados/vigencia) para consultas normativas/guía sin telemetría viva
  if (!liveTelemetry) {
    const cached = lookupRayitoSemanticCache(
      tenant?.tenant_id || 'DEFAULT',
      activeModule,
      query,
      strictSopOnly,
      cacheVariant
    );
    if (cached) {
      recordRayitoCacheHit(tenant);
      result = {
        ...cached,
        suggested_actions: suggestedActions,
      };
    }
  }

  if (!result && !quotaPreCheck.force_local_fallback && gov.byom_enabled && gov.byom_endpoint_url && gov.byom_model_id) {
    byomAttempted = true;
    const byomSys = [
      'Eres AgenteESD, el Copiloto Técnico Normativo y Operativo ANSI/ESD S20.20.',
      TONE_DIRECTIVES[operationalTone],
      strictSopOnly ? 'Responde EXCLUSIVAMENTE con base en las citas Tier 1 SOP Interno entregadas.' : ''
    ].filter(Boolean).join('\n');
    const byomUser = `Contexto (${ctx.scopeLabel} · Módulo ${activeModule}): Cumplimiento ${ctx.kpis.complianceRate}%, CAPA abiertos ${ctx.kpis.openTicketsCount}.\nCitas:\n${ctx.citations.map((c) => `- [${c.citation_ref}] ${c.excerpt_text}`).join('\n')}\n\nPregunta: ${query}`;
    const byomRes = await callByomCustomEndpoint(gov, byomSys, byomUser);
    if (byomRes.ok && byomRes.text) {
      result = {
        success: true,
        summary_markdown: byomRes.text,
        severity_badge: 'INFO',
        procedure_steps: [],
        live_metrics_cards: [
          { label: 'Cumplimiento EPA', value: `${ctx.kpis.complianceRate}% (${ctx.kpis.cumple}/${ctx.kpis.total})`, status: ctx.kpis.complianceRate >= 90 ? 'OK' : 'WARNING' },
          { label: 'Motor IA', value: 'BYOM Cliente', status: 'OK' }
        ],
        citations: ctx.citations,
        tools_executed: ['enforce_tenant_ai_governance', 'route_byom_model', 'search_hierarchical_rag'],
        cache_hit: false,
        is_knowledge_gap: false,
        model_used: `BYOM · ${byomRes.model_used}`,
        routing_tier: 'BYOM',
        operational_tone: operationalTone,
        strict_sop_only_mode: strictSopOnly
      };
    }
  }

  if (!result && !quotaPreCheck.force_local_fallback && apiKey) {
    const snapshotLines = [
      `[PLANTA_Y_ALCANCE]: ${tenant.razon_social} | ${ctx.scopeLabel} | Módulo UI: ${payload.modulo_contexto || 'WORKSPACE'}`,
      `[KPIS_EN_VIVO]: Total=${ctx.kpis.total}, Cumple=${ctx.kpis.cumple} (${ctx.kpis.complianceRate}%), PorVencer=${ctx.kpis.porVencer}, Vencidos=${ctx.kpis.vencidos}, Falla=${ctx.kpis.falla}, Baja=${ctx.kpis.baja}, CAPA_Abiertos=${ctx.kpis.openTicketsCount}`,
      '[ESTACIONES]:',
      ...ctx.scopedAssets.map((a) => `- ${a.id_activo} | ${a.descripcion} | Tipo=${a.tipo_activo} | Área=${a.nombre_area || a.id_area} | Estado=${a.estado} | KPI=${a.estado_kpi}`),
      '[AUDITORIAS_RECIENTES]:',
      ...ctx.scopedAudits.slice(0, 10).map((au) => `- ${au.id_auditoria} | ${au.id_activo} | Fecha=${String(au.fecha).slice(0, 10)} | Dictamen=${au.dictamen} | log10=${au.valor_log10} | Auditor=${au.auditor}`),
      '[TICKETS_CAPA]:',
      ...ctx.scopedTickets.slice(0, 10).map((t) => `- ${t.id_ticket} | ${t.id_activo} | ${t.estado} | Síntoma=${t.sintoma_notas} | RCA=${t.causa_raiz || 'N/D'} | Acción=${t.acciones_correctivas || 'N/D'}`),
      '[ALERTAS_DERIVA_LOG10]:',
      ...ctx.scopedRisks.map((r) => `- ${r.id_activo}: log10=${r.ultima_lectura_log10}, pendiente=+${r.pendiente_log10_dia}/día, TTF=${r.dias_estimados_ttf}d, riesgo=${r.nivel_riesgo}`),
      '[CITAS_RAG_RECUPERADAS]:',
      ...(ctx.citations.length > 0
        ? ctx.citations.map((c) => `- [Tier ${c.priority_tier} | ${c.citation_ref}] ${c.doc_title}: ${c.excerpt_text}`)
        : ['- Sin citas SOP coincidentes para esta consulta.'])
    ].join('\n');

    const systemInstruction = [
      'Eres el Copiloto Técnico ESD Senior especialista en ANSI/ESD S20.20, STM3.1, STM4.1, STM7.1 y TR53.',
      `Tono operativo configurado: ${TONE_DIRECTIVES[operationalTone]}`,
      strictSopOnly ? 'POLÍTICA ESTRICTA: Responde ÚNICAMENTE usando los fragmentos Nivel 1 (SOP Interno) entregados.' : '',
      'Reglas estrictas:',
      '1. Responde específicamente a la pregunta del usuario usando EXCLUSIVAMENTE los datos en vivo entregados (no inventes lecturas ni estaciones).',
      '2. Mantén coherencia con el historial de la conversación.',
      '3. Responde en español, claro, estructurado y accionable.',
      '4. Devuelve JSON estricto con esta forma exacta:',
      '{"summary_markdown": "string", "severity_badge": "INFO|BAJO|MEDIO|ALTO|CRITICO", "procedure_steps": ["string"], "is_knowledge_gap": false, "tags": "etiqueta1, etiqueta2", "sentimiento": "Positivo|Neutral|Frustrado"}'
    ].filter(Boolean).join('\n');

    const contents = [];
    if (Array.isArray(payload.history)) {
      for (const turn of payload.history.slice(-8)) {
        if (!turn?.text) continue;
        contents.push({
          role: turn.role === 'model' || turn.role === 'ai' ? 'model' : 'user',
          parts: [{ text: String(turn.text).slice(0, 1000) }]
        });
      }
    }
    contents.push({
      role: 'user',
      parts: [{ text: `${snapshotLines}\n\nPregunta actual del usuario: ${query}` }]
    });

    const geminiRes = await callGeminiCascade(apiKey, systemInstruction, contents);
    if (geminiRes.ok && geminiRes.text) {
      let parsed = null;
      try {
        const cleaned = geminiRes.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        parsed = JSON.parse(cleaned);
      } catch {
        parsed = { summary_markdown: geminiRes.text, severity_badge: 'INFO', procedure_steps: [], is_knowledge_gap: false };
      }

      const validSeverities = new Set(['INFO', 'BAJO', 'MEDIO', 'ALTO', 'CRITICO']);
      const sev = validSeverities.has(parsed.severity_badge) ? parsed.severity_badge : 'INFO';
      const b2bRec = matchB2BSolution(db, query, ctx.matchedAssets);
      const toolsExecuted = ['get_site_compliance_kpis', 'search_hierarchical_rag'];
      if (ctx.matchedAssets.length > 0) toolsExecuted.push('get_asset_technical_dossier');
      if (ctx.scopedRisks.length > 0) toolsExecuted.push('get_predictive_log10_alerts');
      if (b2bRec) toolsExecuted.push('match_prescriptive_b2b_solution');

      result = {
        success: true,
        summary_markdown: String(parsed.summary_markdown || geminiRes.text),
        severity_badge: sev,
        procedure_steps: Array.isArray(parsed.procedure_steps) ? parsed.procedure_steps.map(String).slice(0, 5) : [],
        live_metrics_cards: [
          { label: 'Cumplimiento EPA', value: `${ctx.kpis.complianceRate}% (${ctx.kpis.cumple}/${ctx.kpis.total})`, status: ctx.kpis.complianceRate >= 90 ? 'OK' : 'WARNING' },
          { label: 'CAPA Abiertos', value: String(ctx.kpis.openTicketsCount), status: ctx.kpis.openTicketsCount > 0 ? 'WARNING' : 'OK' }
        ],
        citations: ctx.citations,
        tools_executed: toolsExecuted,
        cache_hit: false,
        is_knowledge_gap: Boolean(parsed.is_knowledge_gap),
        b2b_recommendation: b2bRec,
        model_used: `Gemini (${geminiRes.model_used})`,
        routing_tier: routingTier,
        tags: String(parsed.tags || 'Consulta IA'),
        sentimiento: String(parsed.sentimiento || 'Neutral'),
        grounding_assets: ctx.matchedAssets.map((a) => a.id_activo)
      };
    }
  }

  if (!result) {
    result = buildSmartLocalResponse(db, tenant, ctx, query, payload);
    result.operational_tone = operationalTone;
    result.strict_sop_only_mode = strictSopOnly;
    result.routing_tier = 'LOCAL_ENGINE';
    if (byomAttempted) {
      result.byom_fallback = true;
    }
    if (quotaPreCheck.force_local_fallback) {
      result.summary_markdown =
        `⚡ **Cuota mensual de Consultas Inteligentes alcanzada (100%)** — AgenteESD continúa asistiéndote con el **motor normativo local ANSI/ESD S20.20** para no detener tu operación.\n\n${result.summary_markdown}`;
    }
    if (operationalTone === 'OPERATIVO_CONCISO' && Array.isArray(result.procedure_steps)) {
      result.procedure_steps = result.procedure_steps.slice(0, 3);
    } else if (operationalTone === 'DIDACTICO_PISO' && result.summary_markdown) {
      result.summary_markdown = `Guía práctica de piso — ${result.summary_markdown}`;
    }
  }

  const finalQuota = resolveRayitoQuotaSnapshot(tenant, {
    increment: !result.cache_hit && !quotaPreCheck.force_local_fallback,
    db,
  });
  result.quota_snapshot = {
    used_queries: finalQuota.used_queries,
    max_queries: finalQuota.max_queries,
    topup_remaining: finalQuota.topup_remaining,
    pct: finalQuota.pct,
    billing_mode: finalQuota.billing_mode,
    alert_level: finalQuota.alert_level,
  };
  result.suggested_actions = suggestedActions;
  if (finalQuota.alert_level === 'LIMIT_100' && !suggestedActions.some((a) => a.target_module === 'billing')) {
    result.suggested_actions = [
      ...suggestedActions,
      {
        id: 'nav-billing-topup',
        label: 'Solicitar paquete adicional (+500 / +2,500 Consultas)',
        target_module: 'billing',
        action_kind: 'NAVIGATE',
      },
    ];
  }

  if (!liveTelemetry && !result.cache_hit && result.success && !quotaPreCheck.force_local_fallback) {
    storeRayitoSemanticCache(
      tenant?.tenant_id || 'DEFAULT',
      activeModule,
      query,
      strictSopOnly,
      result,
      cacheVariant
    );
  }

  // Señal comercial estructurada Zero-Prompt-Leak para Radar de Oportunidades IA (Comercial y Ventas)
  result.commercial_signal_emitted = classifyAndEmitCommercialSignal(
    db,
    tenant,
    session,
    query,
    ctx,
    result.quota_snapshot
  );

  // Detección silenciosa de Knowledge Gap en Nivel 1 (sin SOP interno) -> señal Zero-PII para Radar B2B Consultoría
  const isProceduralQuery =
    /(procedimiento|sop|instructivo|como|falla|limpi|calibr|repar|stencil|lupa|piso|tapete|ioniz|pulser|muñequer|cautin|humedad|ohm|volt)/i.test(
      normalizeText(query)
    );
  const silentSopGap = !ctx.hasTier1Sop && isProceduralQuery;
  if (silentSopGap && db?.controlPlane) {
    db.controlPlane.knowledgeGapSignals = Array.isArray(db.controlPlane.knowledgeGapSignals)
      ? db.controlPlane.knowledgeGapSignals
      : [];
    const nowDate = new Date();
    const weekKey = toMondayWeekKey(nowDate);
    const scrubbedLabel = scrubStrictZeroPiiText(query);
    const blindHmac = crypto
      .createHmac('sha256', process.env.ESD_BLIND_HMAC_SECRET || 'local-zero-pii-secret')
      .update(`${weekKey}|${session?.tenant_id || 'UNKNOWN'}`)
      .digest('hex');
    const inferredType =
      ctx.matchedAssets[0]?.tipo_activo ||
      String(payload.tipo_activo || 'GENERAL').toUpperCase();
    db.controlPlane.knowledgeGapSignals.unshift({
      signal_id: `KG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      periodo_semana: weekKey,
      tipo_senal: 'KNOWLEDGE_GAP',
      motor_comercial: 'CONSULTING_SERVICES',
      tipo_activo: inferredType,
      etiqueta_canonica: scrubbedLabel,
      blind_tenant_hmac: blindHmac,
      has_tenant_sop: false,
      max_similarity: ctx.citations[0]?.similitud_coseno ?? 0,
      recorded_at_utc: nowDate.toISOString()
    });
    if (db.controlPlane.knowledgeGapSignals.length > 200) {
      db.controlPlane.knowledgeGapSignals = db.controlPlane.knowledgeGapSignals.slice(0, 200);
    }
  }

  // Persist AI conversation telemetry log
  tenant.iaLogs = Array.isArray(tenant.iaLogs) ? tenant.iaLogs : [];
  tenant.iaLogs.unshift({
    id: `LOG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    fecha: new Date().toISOString(),
    usuario: session?.email || 'usuario@local',
    modulo: `${payload.modulo_contexto || 'WORKSPACE'} · ${result.model_used}`,
    pregunta: query,
    respuesta: result.summary_markdown.slice(0, 800),
    tags: result.tags || 'General',
    sentimiento: result.sentimiento || 'Neutral',
    is_knowledge_gap: Boolean(result.is_knowledge_gap)
  });
  if (tenant.iaLogs.length > 200) tenant.iaLogs = tenant.iaLogs.slice(0, 200);

  return result;
}

export function runDynamicCapaRcaSuggestions(tenant, ticketInfo = {}) {
  const sintoma = String(ticketInfo.sintoma_notas || '').trim();
  const asset = (tenant.activos || []).find((a) => a.id_activo === ticketInfo.id_activo);
  const queryText = `${sintoma} ${asset?.tipo_activo || ''} ${asset?.descripcion || ''}`;

  const closedTickets = (tenant.tickets || []).filter((t) => t.estado === 'CERRADO' && t.causa_raiz);
  const matches = [];

  for (const tk of closedTickets) {
    const tkAsset = (tenant.activos || []).find((a) => a.id_activo === tk.id_activo);
    const body = `${tk.sintoma_notas || ''} ${tk.causa_raiz || ''} ${tk.acciones_correctivas || ''} ${tkAsset?.tipo_activo || ''}`;
    const sim = computeLexicalScore(queryText, body);
    if (sim >= 0.15) {
      matches.push({
        id_ticket: tk.id_ticket,
        id_activo: tk.id_activo,
        tipo_activo_snapshot: tkAsset?.tipo_activo || 'ESTACION_ESD',
        causa_raiz: tk.causa_raiz,
        acciones_correctivas: tk.acciones_correctivas || '',
        medicion_cierre_log10: tk.medicion_cierre_log10 ?? null,
        similitud_coseno: sim,
        score_hibrido: Number(Math.min(0.98, sim + (tkAsset?.tipo_activo === asset?.tipo_activo ? 0.12 : 0)).toFixed(2)),
        fecha_cierre: String(tk.fecha_cierre || '').slice(0, 10)
      });
    }
  }

  // Baseline ANSI/ESD S20.20 RCA patterns if closed history has < 2 matches
  const baselinePatterns = [
    {
      match: /ionizador|offset|volt|simco|balance|±35|\+58/i,
      item: {
        id_ticket: 'KB-STM31',
        id_activo: ticketInfo.id_activo || 'IONIZADOR',
        tipo_activo_snapshot: 'IONIZADOR',
        causa_raiz: 'Acumulación de polvo/óxido en agujas emisoras de tungsteno generando desbalance de offset (> ±35 V).',
        acciones_correctivas: 'Limpiar agujas emisoras con hisopo libre de pelusa, recalibrar voltaje residual a < ±15 V y validar tiempo de descarga (< 5 s).',
        medicion_cierre_log10: 1.08,
        similitud_coseno: 0.91,
        score_hibrido: 0.92,
        fecha_cierre: 'Norma STM3.1'
      }
    },
    {
      match: /tapete|flux|superfic|rtg|10\^|ohm|aislante|deriva|broche|cable/i,
      item: {
        id_ticket: 'KB-STM41',
        id_activo: ticketInfo.id_activo || 'TAPETE',
        tipo_activo_snapshot: 'TAPETE_DISIPATIVO',
        causa_raiz: 'Degradación de superficie disipativa por residuos de flux/IPA o falso contacto en broche de tierra.',
        acciones_correctivas: 'Limpiar superficie con agente disipativo certificado libre de IPA/silicona, verificar cable banana y confirmar RtG ~ 1.4×10^7 Ω.',
        medicion_cierre_log10: 7.15,
        similitud_coseno: 0.88,
        score_hibrido: 0.9,
        fecha_cierre: 'Norma STM4.1'
      }
    },
    {
      match: /munequera|correa|pulsera|personal|operador/i,
      item: {
        id_ticket: 'KB-TR53',
        id_activo: ticketInfo.id_activo || 'MUNIEQUERA',
        tipo_activo_snapshot: 'MUNIEQUERA_DUAL',
        causa_raiz: 'Fractura interna en cable enrollado o falta de contacto piel-banda con resistencia fuera de 8×10^5 – 3.5×10^7 Ω.',
        acciones_correctivas: 'Reemplazar conjunto correa + cable de tierra (resistor 1 MΩ) y validar continuidad en estación de prueba.',
        medicion_cierre_log10: 6.3,
        similitud_coseno: 0.86,
        score_hibrido: 0.88,
        fecha_cierre: 'Norma S20.20 T1'
      }
    }
  ];

  for (const bp of baselinePatterns) {
    if (bp.match.test(queryText) && !matches.some((m) => m.id_ticket === bp.item.id_ticket)) {
      matches.push(bp.item);
    }
  }

  matches.sort((a, b) => b.score_hibrido - a.score_hibrido);
  return matches.slice(0, Number(ticketInfo.limit || 3));
}
