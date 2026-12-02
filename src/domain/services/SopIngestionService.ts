import type {
  RagAuthorityTier,
  RagCitationChunk,
  RagSourceScope,
  SopChunkRecord,
  SopDocumentDto,
  SopDocumentFormat,
  SopDocumentUploadPayload,
  ZeroPiiKnowledgeGapSignal,
} from '../contracts/sharedDomain';
import type { IEmbeddingProvider, ISqlTransactionExecutor } from './PostgresAiPipelineService';
import { toPgVectorLiteral } from './PostgresAiPipelineService';
import { computeSha256Hex } from './StorageBrokerService';
import { scrubTechnicalTextPii, toMondayIsoWeek } from './ZeroPiiPrivacyFunnel';

/**
 * ============================================================================
 * 📚 SOP INGESTION & 4-TIER HYBRID RAG ENGINE (FORCE RLS + ZERO-PII GAPS)
 * ============================================================================
 * 1. Fragmentación semántica (chunking) de SOPs internos (PDF/DOCX/MD/TXT)
 *    con trazabilidad de sección (§) e indexación vectorial `HALFVEC(768)`
 *    bajo aislamiento estricto `FORCE RLS` por `tenant_id`.
 * 2. Jerarquía estricta de 4 Niveles de autoridad RAG:
 *      - Nivel 1 (1.35x): TENANT_SOP           (SOPs privados del cliente)
 *      - Nivel 2 (1.10x): GLOBAL_STANDARD      (ANSI/ESD S20.20 / IEC 61340-5-1)
 *      - Nivel 3 (0.90x): VALIDATED_CAPA       (Historial CAPA verificado de la planta)
 *      - Nivel 4 (0.65x): CURATED_INDUSTRY_BP  (Mejores prácticas curadas de industria)
 * 3. Detección silenciosa de `Knowledge Gaps` Zero-PII cuando Nivel 1 no cubre
 *    la consulta técnica del operario (insumo para Radar B2B Consultoría).
 */

export const RAG_TIER_AUTHORITY_WEIGHTS: Record<RagAuthorityTier, number> = {
  1: 1.35,
  2: 1.10,
  3: 0.90,
  4: 0.65,
};

export const RAG_TIER_LABELS: Record<RagAuthorityTier, string> = {
  1: 'Nivel 1 · SOP Interno',
  2: 'Nivel 2 · Norma ANSI/ESD S20.20',
  3: 'Nivel 3 · Historial CAPA Planta',
  4: 'Nivel 4 · Mejores Prácticas Curadas',
};

export interface CuratedIndustryBestPractice {
  citation_ref: string;
  doc_title: string;
  tipo_activo: string;
  excerpt_text: string;
}

/**
 * Base curada global aprobada (Nivel 4 — sin búsquedas abiertas en internet).
 * Siempre se etiqueta explícitamente como referencia general de industria.
 */
export const CURATED_INDUSTRY_BEST_PRACTICES: ReadonlyArray<CuratedIndustryBestPractice> = [
  {
    citation_ref: 'BP-ESD-RH-01',
    doc_title: 'Control de Humedad Relativa en Líneas SMT y Ensamble EPA',
    tipo_activo: 'GENERAL',
    excerpt_text:
      'Referencia general de industria: mantener la humedad relativa entre 35% y 55% RH reduce la generación triboeléctrica; evitar bajar de 30% RH sin compensación activa con ionizadores balanceados.',
  },
  {
    citation_ref: 'BP-ESD-MAT-02',
    doc_title: 'Mantenimiento Preventivo de Tapetes Disipativos sin Silicona',
    tipo_activo: 'TAPETE',
    excerpt_text:
      'Referencia general de industria: limpiar tapetes ESD únicamente con limpiadores libres de silicona e IPA de alta evaporación; los residuos de flux o solventes agresivos elevan RtG por encima de 1×10^9 Ω.',
  },
  {
    citation_ref: 'BP-ESD-ION-03',
    doc_title: 'Frecuencia de Limpieza de Emisores de Tungsteno en Ionizadores',
    tipo_activo: 'IONIZADOR',
    excerpt_text:
      'Referencia general de industria: en líneas SMT con reflujo o recubrimiento conformal, limpiar agujas emisoras cada 2–4 semanas con hisopo libre de pelusa y verificar balance ±15 V para prevenir deriva rápida.',
  },
  {
    citation_ref: 'BP-ESD-SMT-04',
    doc_title: 'Manejo y Aterrizamiento de Stencils y Marcos SMT',
    tipo_activo: 'STENCIL',
    excerpt_text:
      'Referencia general de industria: almacenar marcos stencil en racks conductivos aterrizados (< 1×10^9 Ω) y verificar continuidad antes del montaje en impresora de pasta para evitar descargas CDM sobre PCBs.',
  },
  {
    citation_ref: 'BP-ESD-OPT-05',
    doc_title: 'Control Electroestático en Lupas y Microscopios de Inspección',
    tipo_activo: 'LUPA',
    excerpt_text:
      'Referencia general de industria: asegurar carcasa disipativa o recubrimiento antiestático en lentes y verificar conexión a tierra del brazo articulado; los lentes acrílicos estándar acumulan > 1,000 V.',
  },
];

export interface RawSopChunk {
  section_ref: string;
  chunk_text: string;
}

/**
 * Divide un documento técnico (Markdown, texto extraído de PDF/DOCX) en chunks
 * semánticos de 350–650 caracteres preservando encabezados de sección (§).
 */
export function chunkSopDocumentText(
  rawText: string,
  options?: { maxChunkChars?: number; overlapChars?: number }
): RawSopChunk[] {
  const maxChars = Math.max(200, Math.min(1200, options?.maxChunkChars ?? 560));
  const overlap = Math.max(0, Math.min(Math.floor(maxChars / 3), options?.overlapChars ?? 80));

  const cleaned = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .trim();

  if (!cleaned) return [];

  const lines = cleaned.split('\n');
  const sections: Array<{ heading: string; body: string }> = [];
  let currentHeading = '§1 General';
  let currentBuf: string[] = [];

  const headingRegex = /^(?:#{1,4}\s+(.+)|(?:§\s*)?(\d+(?:\.\d+)*\.?\s+[A-ZÁÉÍÓÚÑ0-9].{2,90}))$/;

  for (const line of lines) {
    const trimmed = line.trim();
    const match = headingRegex.exec(trimmed);
    if (match) {
      if (currentBuf.join('\n').trim().length > 0) {
        sections.push({ heading: currentHeading, body: currentBuf.join('\n').trim() });
      }
      const title = (match[1] || match[2] || '').trim();
      currentHeading = title.startsWith('§') ? title : `§${title}`;
      currentBuf = [];
    } else if (trimmed.length > 0) {
      currentBuf.push(trimmed);
    }
  }
  if (currentBuf.join('\n').trim().length > 0) {
    sections.push({ heading: currentHeading, body: currentBuf.join('\n').trim() });
  }

  const out: RawSopChunk[] = [];
  for (const sec of sections) {
    if (sec.body.length <= maxChars) {
      out.push({ section_ref: sec.heading.slice(0, 120), chunk_text: sec.body });
      continue;
    }
    let cursor = 0;
    let part = 1;
    while (cursor < sec.body.length) {
      let end = Math.min(sec.body.length, cursor + maxChars);
      if (end < sec.body.length) {
        const lastBoundary = Math.max(
          sec.body.lastIndexOf('. ', end),
          sec.body.lastIndexOf('\n', end),
          sec.body.lastIndexOf(' ', end)
        );
        if (lastBoundary > cursor + Math.floor(maxChars * 0.5)) {
          end = lastBoundary + 1;
        }
      }
      const slice = sec.body.slice(cursor, end).trim();
      if (slice.length > 0) {
        out.push({
          section_ref: `${sec.heading.slice(0, 100)} (p.${part})`,
          chunk_text: slice,
        });
        part++;
      }
      if (end >= sec.body.length) break;
      cursor = Math.max(end - overlap, cursor + 1);
    }
  }

  return out;
}

/**
 * Proyección vectorial determinística de 768 dimensiones normalizada L2
 * (permite indexación pgvector `halfvec(768)` incluso en modo local sin LLM).
 */
export function computeDeterministic768Embedding(text: string): number[] {
  const dims = 768;
  const vec = new Float64Array(dims);
  const tokens = String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  for (const token of tokens) {
    let h1 = 2166136261;
    let h2 = 5381;
    for (let i = 0; i < token.length; i++) {
      const ch = token.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 16777619);
      h2 = (Math.imul(h2, 33) ^ ch) >>> 0;
    }
    const idx1 = (h1 >>> 0) % dims;
    const idx2 = (h2 >>> 0) % dims;
    vec[idx1] += 1.0;
    vec[idx2] += 0.5;
  }

  let normSq = 0;
  for (let i = 0; i < dims; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq) || 1;
  const normalized: number[] = new Array(dims);
  for (let i = 0; i < dims; i++) {
    normalized[i] = Number((vec[i] / norm).toFixed(6));
  }
  return normalized;
}

/**
 * Guardia Fail-Closed de aislamiento multi-tenant para documentos SOP.
 */
export function assertTenantSopIsolation(
  requestingTenantId: string,
  resourceTenantId: string | null | undefined
): void {
  const reqTenant = String(requestingTenantId || '').trim();
  const resTenant = String(resourceTenantId || '').trim();
  if (!reqTenant || !resTenant || reqTenant !== resTenant) {
    throw new Error(
      'FORCE_RLS_VIOLATION: Acceso denegado — los SOPs internos están estrictamente aislados por tenant_id.'
    );
  }
}

/**
 * Ordenamiento jerárquico estricto de 4 Niveles para el Copiloto IA
 * y detección automática de brecha en Nivel 1 (sin SOP interno coincidente).
 */
export function rankFourTierRagCitations(
  candidates: readonly RagCitationChunk[],
  limit = 6
): {
  citations: RagCitationChunk[];
  hasTier1Sop: boolean;
  isSopKnowledgeGap: boolean;
  dominantTier: RagAuthorityTier | null;
} {
  const normalized = candidates.map((c) => {
    const tier = c.priority_tier;
    const weight = RAG_TIER_AUTHORITY_WEIGHTS[tier];
    const weighted = Number((c.similitud_coseno * weight).toFixed(4));
    return {
      ...c,
      source_label: c.source_label || RAG_TIER_LABELS[tier],
      weighted_score: Math.max(c.weighted_score || 0, weighted),
    };
  });

  // Orden estricto: primero por nivel de autoridad (1 -> 2 -> 3 -> 4), luego por score ponderado
  normalized.sort((a, b) => a.priority_tier - b.priority_tier || b.weighted_score - a.weighted_score);

  const selected = normalized.slice(0, Math.max(1, limit));
  const hasTier1Sop = selected.some((c) => c.priority_tier === 1 && c.source_scope === 'TENANT_SOP');

  return {
    citations: selected,
    hasTier1Sop,
    isSopKnowledgeGap: !hasTier1Sop,
    dominantTier: selected[0]?.priority_tier ?? null,
  };
}

/**
 * Construye una señal agregada Zero-PII de Knowledge Gap (Nivel 1 sin SOP)
 * para alimentar el Radar B2B de Consultoría en el Control Plane.
 */
export async function buildZeroPiiKnowledgeGapSignal(params: {
  tenantId: string;
  hmacSecret: string;
  queryText: string;
  tipoActivo?: string;
  maxSimilarity: number;
  now?: Date;
}): Promise<ZeroPiiKnowledgeGapSignal> {
  const now = params.now ?? new Date();
  const periodoSemana = toMondayIsoWeek(now);
  const cleanLabel = scrubTechnicalTextPii(params.queryText, 120) || 'Consulta técnica ESD sin SOP';
  const blindTenantHmac = await computeSha256Hex(
    `${params.hmacSecret}|${periodoSemana}|${params.tenantId}`
  );
  const signalId = await computeSha256Hex(
    `${blindTenantHmac}|${params.tipoActivo || 'GENERAL'}|${cleanLabel}`
  );

  return {
    signal_id: `KG-${signalId.slice(0, 12).toUpperCase()}`,
    periodo_semana: periodoSemana,
    tipo_senal: 'KNOWLEDGE_GAP',
    motor_comercial: 'CONSULTING_SERVICES',
    tipo_activo: String(params.tipoActivo || 'GENERAL').toUpperCase(),
    etiqueta_canonica: cleanLabel,
    blind_tenant_hmac: blindTenantHmac,
    has_tenant_sop: false,
    max_similarity: Number(Math.max(0, Math.min(1, params.maxSimilarity)).toFixed(4)),
    recorded_at_utc: now.toISOString(),
  };
}

export class SopIngestionService {
  constructor(
    private readonly db?: ISqlTransactionExecutor,
    private readonly embedder?: IEmbeddingProvider
  ) {}

  /**
   * Valida, fragmenta, calcula embeddings 768d e indexa (en PostgreSQL bajo
   * `withTenantTransaction` + `FORCE RLS` si hay `db` inyectado) un SOP interno.
   */
  public async ingestTenantSop(
    tenantId: string,
    payload: SopDocumentUploadPayload,
    actorEmail: string
  ): Promise<{ document: SopDocumentDto; chunks: SopChunkRecord[] }> {
    const cleanTenant = String(tenantId || '').trim();
    if (!cleanTenant) {
      throw new Error('FORCE_RLS_VIOLATION: tenantId obligatorio para ingestar SOP interno.');
    }
    const code = String(payload.codigo_documento || '').trim().toUpperCase();
    const title = String(payload.titulo || '').trim();
    const rawText = String(payload.raw_text || '').trim();
    if (!code || !title) {
      throw new Error('Código de documento y título son obligatorios.');
    }
    if (rawText.length < 30) {
      throw new Error('El contenido del SOP debe tener al menos 30 caracteres para indexación semántica.');
    }

    const format: SopDocumentFormat =
      payload.formato_archivo === 'PDF' ||
      payload.formato_archivo === 'DOCX' ||
      payload.formato_archivo === 'MARKDOWN'
        ? payload.formato_archivo
        : 'TEXT';

    const docHash = await computeSha256Hex(`${cleanTenant}|${code}|${payload.version_doc || '1.0'}|${rawText}`);
    const idSopDoc = `SOP-${code.replace(/[^A-Z0-9-]/g, '')}-${docHash.slice(0, 6).toUpperCase()}`;
    const rawChunks = chunkSopDocumentText(rawText);

    const chunks: SopChunkRecord[] = [];
    for (let i = 0; i < rawChunks.length; i++) {
      const ch = rawChunks[i];
      const chunkText = scrubTechnicalTextPii(ch.chunk_text, 1200);
      const embedding = this.embedder
        ? await this.embedder.embedText768(`${title} ${ch.section_ref} ${chunkText}`)
        : computeDeterministic768Embedding(`${title} ${ch.section_ref} ${chunkText}`);
      const contentHash = await computeSha256Hex(`${idSopDoc}|${ch.section_ref}|${chunkText}`);
      chunks.push({
        id_chunk: `${idSopDoc}-CHK-${String(i + 1).padStart(3, '0')}`,
        tenant_id: cleanTenant,
        id_planta: payload.id_planta || null,
        source_doc_id: code,
        doc_title: title,
        section_ref: ch.section_ref,
        tipo_activo_aplicable: payload.tipo_activo_target || null,
        chunk_text: chunkText,
        content_hash: contentHash,
        embedding_768: embedding,
      });
    }

    const nowIso = new Date().toISOString();
    const document: SopDocumentDto = {
      id_sop_doc: idSopDoc,
      tenant_id: cleanTenant,
      id_planta: payload.id_planta || null,
      codigo_documento: code,
      titulo: title,
      version_doc: String(payload.version_doc || '1.0').trim(),
      formato_archivo: format,
      tipo_activo_target: payload.tipo_activo_target || null,
      storage_uri: `s3://esd-sops/${cleanTenant}/${idSopDoc}.${format.toLowerCase()}`,
      content_sha256: docHash,
      estado_indexacion: 'READY',
      total_chunks: chunks.length,
      vigente_desde: nowIso.slice(0, 10),
      subido_por: actorEmail,
      updated_at: nowIso,
      chunks_preview: chunks.slice(0, 5).map((c) => ({
        section_ref: c.section_ref,
        chunk_text: c.chunk_text,
      })),
    };

    if (this.db) {
      await this.db.withTenantTransaction(cleanTenant, async (tx) => {
        await tx.query(
          `INSERT INTO public.tenant_sop_documents (
              id_sop_doc, tenant_id, id_planta, codigo_documento, titulo,
              version_doc, formato_archivo, storage_uri, content_sha256,
              tipo_activo_target, estado_indexacion, total_chunks, subido_por
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'READY',$11,$12)
           ON CONFLICT (tenant_id, codigo_documento, version_doc)
           DO UPDATE SET titulo = EXCLUDED.titulo,
                         content_sha256 = EXCLUDED.content_sha256,
                         total_chunks = EXCLUDED.total_chunks,
                         estado_indexacion = 'READY',
                         updated_at = NOW()`,
          [
            document.id_sop_doc,
            cleanTenant,
            document.id_planta,
            document.codigo_documento,
            document.titulo,
            document.version_doc,
            document.formato_archivo === 'TEXT' ? 'MARKDOWN' : document.formato_archivo,
            document.storage_uri,
            document.content_sha256,
            document.tipo_activo_target,
            document.total_chunks,
            document.subido_por,
          ]
        );

        await tx.query(
          `DELETE FROM public.ai_knowledge_chunks
           WHERE scope = 'TENANT_SOP' AND tenant_id = $1 AND source_doc_id = $2`,
          [cleanTenant, document.codigo_documento]
        );

        for (const ch of chunks) {
          const vecLit = toPgVectorLiteral(ch.embedding_768);
          await tx.query(
            `INSERT INTO public.ai_knowledge_chunks (
                scope, tenant_id, id_planta, source_doc_id, doc_title, section_ref,
                tipo_activo_aplicable, chunk_text, search_tsv, embedding, content_hash, activo
             ) VALUES (
                'TENANT_SOP', $1, $2, $3, $4, $5,
                $6, $7, to_tsvector('spanish', $7), $8::halfvec, $9, TRUE
             )`,
            [
              cleanTenant,
              ch.id_planta,
              ch.source_doc_id,
              ch.doc_title,
              ch.section_ref,
              ch.tipo_activo_aplicable,
              ch.chunk_text,
              vecLit,
              ch.content_hash,
            ]
          );
        }
      });
    }

    return { document, chunks };
  }
}

export function scopeLabelForSource(scope: RagSourceScope): string {
  if (scope === 'TENANT_SOP') return RAG_TIER_LABELS[1];
  if (scope === 'GLOBAL_STANDARD') return RAG_TIER_LABELS[2];
  if (scope === 'VALIDATED_CAPA') return RAG_TIER_LABELS[3];
  return RAG_TIER_LABELS[4];
}
