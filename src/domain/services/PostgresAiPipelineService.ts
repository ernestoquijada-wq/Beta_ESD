import type { RagSourceScope } from '../contracts/sharedDomain';
import {
  buildZeroPiiTelemetryEnvelope,
  scrubTechnicalTextPii,
} from './ZeroPiiPrivacyFunnel';

/**
 * ============================================================================
 * 🧠 POSTGRESQL PGVECTOR AI & PRESCRIPTIVE PIPELINE SERVICE
 * ============================================================================
 * Orquesta las operaciones híbridas (SQL + halfvec(768) + Zero-PII Analytics)
 * garantizando aislamiento estricto por `SET LOCAL app.current_tenant_id`.
 */

export interface SqlQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface ISqlClientSession {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<SqlQueryResult<T>>;
}

export interface TenantTransactionOptions {
  readOnly?: boolean;
}

export interface ISqlTransactionExecutor {
  /**
   * Abre transacción con `SET LOCAL app.current_tenant_id = $1` bajo rol `app_tenant_runtime`
   * (sin privilegios sobre `saas_analytics` ni `BYPASSRLS`).
   */
  withTenantTransaction<T>(
    tenantId: string,
    fn: (tx: ISqlClientSession) => Promise<T>,
    options?: TenantTransactionOptions
  ): Promise<T>;

  /**
   * Sesión privilegiada exclusiva para procesos batch/SuperAdmin sobre `saas_analytics` y `saas_catalog`.
   */
  withPlatformGovernanceSession<T>(
    fn: (tx: ISqlClientSession) => Promise<T>
  ): Promise<T>;
}

export interface IEmbeddingProvider {
  /** Genera un vector normalizado MRL de 768 dimensiones */
  embedText768(text: string): Promise<number[]>;
}

export interface CanonicalCapaInput {
  id_ticket: string;
  tipo_activo_snapshot: string;
  area_epa?: string;
  sintoma_notas: string;
  causa_raiz: string;
  acciones_correctivas: string;
  validacion_post_ok: boolean;
  medicion_cierre_log10?: number | null;
}

export interface RagQueryInput {
  pregunta: string;
  tipo_activo?: string;
  norma_referencia?: string;
  region_macro?: string;
  industria_vertical?: string;
  gap_threshold?: number;
  limit?: number;
}

export interface RagRetrievedCitation {
  source_scope: RagSourceScope;
  priority_tier: 1 | 2 | 3 | 4;
  citation_ref: string;
  doc_title: string;
  excerpt_text: string;
  similitud_coseno: number;
  weighted_score: number;
  is_knowledge_gap: boolean;
}

const EMBEDDING_DIMS = 768;

/**
 * Convierte un arreglo numérico en literal `halfvec(768)` validado para PostgreSQL pgvector.
 */
export function toPgVectorLiteral(vec: number[]): string {
  if (!Array.isArray(vec) || vec.length !== EMBEDDING_DIMS) {
    throw new Error(`Se esperaba un embedding de ${EMBEDDING_DIMS} dimensiones.`);
  }
  const safe = vec.map((n) => (Number.isFinite(n) ? Number(n.toFixed(6)) : 0));
  return `[${safe.join(',')}]`;
}

/**
 * Hash SHA-256 portable (Web Crypto API disponible en Node 18+, Edge Workers y Navegadores).
 */
async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) requerida para hashing criptográfico seguro.');
  }
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hmacSha256Hex(secret: string, value: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) requerida para HMAC-SHA256.');
  }
  const enc = new TextEncoder();
  const key = await subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await subtle.sign('HMAC', key, enc.encode(value));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface PostgresAiPipelineOptions {
  /** Secreto del servidor/KMS para HMAC ciego semanal (k-anonimato irreversible). */
  blindHmacSecret?: string;
}

export class PostgresAiPipelineService {
  private readonly blindHmacSecret: string;

  constructor(
    private readonly db: ISqlTransactionExecutor,
    private readonly embedder: IEmbeddingProvider,
    options: PostgresAiPipelineOptions = {}
  ) {
    const nodeEnv = (
      globalThis as { process?: { env?: Record<string, string | undefined> } }
    ).process?.env;
    this.blindHmacSecret = options.blindHmacSecret || nodeEnv?.ESD_BLIND_HMAC_SECRET || '';
  }

  /**
   * Construye el documento semántico canónico sin PII para indexar resoluciones CAPA.
   */
  public buildCanonicalCapaDocument(ticket: CanonicalCapaInput): string {
    return [
      `Tipo Activo: ${ticket.tipo_activo_snapshot || 'ESTACION_ESD'}`,
      ticket.area_epa ? `Área: ${scrubTechnicalTextPii(ticket.area_epa, 60)}` : '',
      `Síntoma: ${scrubTechnicalTextPii(ticket.sintoma_notas, 350)}`,
      `Causa Raíz: ${scrubTechnicalTextPii(ticket.causa_raiz, 350)}`,
      `Acción Correctiva: ${scrubTechnicalTextPii(ticket.acciones_correctivas, 350)}`,
    ]
      .filter(Boolean)
      .join(' | ');
  }

  /**
   * Worker Asíncrono Outbox: vectoriza un ticket cerrado con idempotencia por SHA-256,
   * guarda `rca_embedding` bajo FORCE RLS y evalúa recomendaciones prescriptivas B2B.
   */
  public async indexClosedCapaTicket(
    tenantId: string,
    ticket: CanonicalCapaInput
  ): Promise<{ status: 'SKIPPED_UNCHANGED' | 'INDEXED'; recommendationsUpdated: number }> {
    const canonicalDoc = this.buildCanonicalCapaDocument(ticket);
    const contentHash = await sha256Hex(canonicalDoc);

    const existing = await this.db.withTenantTransaction(tenantId, (tx) =>
      tx.query<{ embedding_content_hash: string | null; embedding_status: string }>(
        `SELECT embedding_content_hash, embedding_status
         FROM db_tickets
         WHERE id_ticket = $1`,
        [ticket.id_ticket]
      )
    );

    const currentRow = existing.rows[0];
    if (
      currentRow &&
      currentRow.embedding_status === 'READY' &&
      currentRow.embedding_content_hash === contentHash
    ) {
      return { status: 'SKIPPED_UNCHANGED', recommendationsUpdated: 0 };
    }

    const vector = await this.embedder.embedText768(canonicalDoc);
    const vectorLiteral = toPgVectorLiteral(vector);

    const result = await this.db.withTenantTransaction(tenantId, async (tx) => {
      const updateRes = await tx.query(
        `UPDATE db_tickets
         SET tipo_activo_snapshot = $2,
             validacion_post_ok = $3,
             medicion_cierre_log10 = COALESCE($4, medicion_cierre_log10),
             search_tsv = to_tsvector('spanish', $5),
             rca_embedding = $6::halfvec,
             embedding_content_hash = $7,
             embedding_status = 'READY'
         WHERE id_ticket = $1
           AND (embedding_status IS DISTINCT FROM 'READY' OR embedding_content_hash IS DISTINCT FROM $7)`,
        [
          ticket.id_ticket,
          ticket.tipo_activo_snapshot || 'ESTACION_ESD',
          Boolean(ticket.validacion_post_ok),
          ticket.medicion_cierre_log10 ?? null,
          canonicalDoc,
          vectorLiteral,
          contentHash,
        ]
      );

      if (updateRes.rowCount === 0) {
        return { status: 'SKIPPED_UNCHANGED' as const, recommendationsUpdated: 0 };
      }

      const recRes = await tx.query<{ updated_count: number }>(
        `SELECT evaluate_prescriptive_recommendations(30) AS updated_count`
      );
      return {
        status: 'INDEXED' as const,
        recommendationsUpdated: Number(recRes.rows[0]?.updated_count || 0),
      };
    });

    return result;
  }

  /**
   * Sugerencia semántica + léxica de Causa Raíz (RCA) aislada estrictamente por tenant_id.
   */
  public async suggestCapaRootCauses(
    tenantId: string,
    sintomaNotas: string,
    tipoActivo?: string,
    limit = 3
  ) {
    const cleanSymptom = scrubTechnicalTextPii(sintomaNotas, 400);
    const vec = await this.embedder.embedText768(cleanSymptom);
    const vecLiteral = toPgVectorLiteral(vec);

    return this.db.withTenantTransaction(tenantId, async (tx) => {
      const res = await tx.query(
        `SELECT * FROM search_similar_capa_rca($1, $2::halfvec, $3, 0.70, $4)`,
        [cleanSymptom, vecLiteral, tipoActivo || null, limit]
      );
      return res.rows;
    });
  }

  /**
   * RAG v2 Jerárquico:
   *  1. Busca en SOP del Cliente > Norma Global > CAPA Validado (vía RLS)
   *  2. Si la similitud máxima < 0.68, registra brecha de conocimiento Zero-PII
   *     en `saas_analytics.telemetria_global_anonimizada`.
   */
  public async queryHierarchicalRag(
    tenantId: string,
    input: RagQueryInput
  ): Promise<{
    citations: RagRetrievedCitation[];
    maxSimilarity: number;
    isKnowledgeGap: boolean;
    knowledgeGapLogged: boolean;
  }> {
    const cleanQuery = scrubTechnicalTextPii(input.pregunta, 400);
    const queryVec = await this.embedder.embedText768(cleanQuery);
    const vecLiteral = toPgVectorLiteral(queryVec);
    const gapThreshold = input.gap_threshold ?? 0.68;
    const limit = input.limit ?? 5;

    const citations = await this.db.withTenantTransaction(tenantId, async (tx) => {
      const res = await tx.query<RagRetrievedCitation>(
        `SELECT * FROM search_rag_hierarchical($1, $2::halfvec, $3, $4, $5)`,
        [cleanQuery, vecLiteral, input.tipo_activo || null, limit, gapThreshold]
      );
      return res.rows;
    });

    const maxSimilarity = citations.reduce(
      (max, c) => (c.similitud_coseno > max ? c.similitud_coseno : max),
      0
    );
    const isKnowledgeGap = citations.length === 0 || Boolean(citations[0]?.is_knowledge_gap);

    let knowledgeGapLogged = false;
    if (isKnowledgeGap) {
      await this.recordZeroPiiKnowledgeGap(tenantId, input, vecLiteral, maxSimilarity);
      knowledgeGapLogged = true;
    }

    return {
      citations,
      maxSimilarity,
      isKnowledgeGap,
      knowledgeGapLogged,
    };
  }

  /**
   * RAG Híbrido de 4 Niveles (`search_rag_rrf_v4`):
   *  - Nivel 1 (1.35x): SOPs privados del tenant (FORCE RLS)
   *  - Nivel 2 (1.10x): Estándar normativo ANSI/ESD S20.20
   *  - Nivel 3 (0.90x): Historial CAPA verificado de la planta
   *  - Nivel 4 (0.65x): Base curada de industria (CURATED_INDUSTRY_BP)
   * Registra silenciosamente brecha Zero-PII si Nivel 1 (SOPs) no tiene coincidencias.
   */
  public async queryFourTierHierarchicalRag(
    tenantId: string,
    input: RagQueryInput
  ): Promise<{
    citations: RagRetrievedCitation[];
    hasTier1Sop: boolean;
    maxSimilarity: number;
    isKnowledgeGap: boolean;
    knowledgeGapLogged: boolean;
  }> {
    const cleanQuery = scrubTechnicalTextPii(input.pregunta, 400);
    const queryVec = await this.embedder.embedText768(cleanQuery);
    const vecLiteral = toPgVectorLiteral(queryVec);
    const gapThreshold = input.gap_threshold ?? 0.68;
    const limit = input.limit ?? 6;

    const rows = await this.db.withTenantTransaction(tenantId, async (tx) => {
      const res = await tx.query<
        Omit<RagRetrievedCitation, 'priority_tier' | 'weighted_score'> & {
          authority_tier: 1 | 2 | 3 | 4;
          rrf_score: number;
        }
      >(
        `SELECT * FROM public.search_rag_rrf_v4($1, $2::halfvec, $3, $4, $5)`,
        [cleanQuery, vecLiteral, input.tipo_activo || null, limit, gapThreshold]
      );
      return res.rows;
    });

    const citations: RagRetrievedCitation[] = rows.map((r) => ({
      source_scope: r.source_scope,
      priority_tier: r.authority_tier,
      citation_ref: r.citation_ref,
      doc_title: r.doc_title,
      excerpt_text: r.excerpt_text,
      similitud_coseno: r.similitud_coseno,
      weighted_score: r.rrf_score,
      is_knowledge_gap: r.is_knowledge_gap,
    }));

    const hasTier1Sop = citations.some((c) => c.priority_tier === 1 && c.source_scope === 'TENANT_SOP');
    const maxSimilarity = citations.reduce(
      (max, c) => (c.similitud_coseno > max ? c.similitud_coseno : max),
      0
    );
    const isKnowledgeGap = !hasTier1Sop || Boolean(citations[0]?.is_knowledge_gap);

    let knowledgeGapLogged = false;
    if (isKnowledgeGap) {
      await this.recordZeroPiiKnowledgeGap(tenantId, input, vecLiteral, maxSimilarity);
      knowledgeGapLogged = true;
    }

    return {
      citations,
      hasTier1Sop,
      maxSimilarity,
      isKnowledgeGap,
      knowledgeGapLogged,
    };
  }

  /**
   * Registra una brecha de conocimiento del Copiloto pasando por el embudo Zero-PII
   * (sin `tenant_id`, sin PII, con HMAC ciego semanal para k-anonimato exacto).
   */
  private async recordZeroPiiKnowledgeGap(
    tenantId: string,
    input: RagQueryInput,
    vecLiteral: string,
    maxScore: number
  ): Promise<void> {
    const envelope = buildZeroPiiTelemetryEnvelope({
      region_macro: input.region_macro,
      industria_vertical: input.industria_vertical,
      tipo_senal: 'KNOWLEDGE_GAP',
      tipo_activo: input.tipo_activo || 'GENERAL',
      norma_referencia: input.norma_referencia || 'ANSI/ESD S20.20',
      etiqueta_cruda: input.pregunta,
      metricas: {
        max_rag_score: Number(maxScore.toFixed(4)),
      },
    });

    if (!this.blindHmacSecret) {
      throw new Error('ESD_BLIND_HMAC_SECRET (o blindHmacSecret) requerido para HMAC ciego k-anónimo.');
    }
    const clusterHash = await sha256Hex(
      `${envelope.tipo_senal}:${envelope.tipo_activo}:${envelope.etiqueta_canonica.toLowerCase()}`
    );
    const blindTenantHmac = await hmacSha256Hex(
      this.blindHmacSecret,
      `${envelope.periodo_semana}:${tenantId}:${clusterHash}`
    );

    await this.db.withPlatformGovernanceSession(async (tx) => {
      const dedupRes = await tx.query(
        `INSERT INTO saas_analytics.staging_weekly_dedup (periodo_semana, cluster_hash, blind_tenant_hmac)
         VALUES ($1::date, $2, $3)
         ON CONFLICT DO NOTHING`,
        [envelope.periodo_semana, clusterHash, blindTenantHmac]
      );
      const isNewDistinctTenantThisWeek = dedupRes.rowCount > 0 ? 1 : 0;

      await tx.query(
        `INSERT INTO saas_analytics.telemetria_global_anonimizada (
            periodo_semana, region_macro, industria_vertical, tipo_senal,
            tipo_activo, norma_referencia, cluster_hash, etiqueta_canonica,
            centroide_embedding, frecuencia_eventos, conteo_clientes_unicos, metricas_json
         ) VALUES (
            $1::date, $2, $3, 'KNOWLEDGE_GAP',
            $4, $5, $6, $7,
            $8::halfvec, 1, $10, $9::jsonb
         )
         ON CONFLICT (periodo_semana, region_macro, industria_vertical, tipo_senal, tipo_activo, cluster_hash)
         DO UPDATE SET
            frecuencia_eventos = saas_analytics.telemetria_global_anonimizada.frecuencia_eventos + 1,
            conteo_clientes_unicos = saas_analytics.telemetria_global_anonimizada.conteo_clientes_unicos + $10,
            updated_at = NOW()`,
        [
          envelope.periodo_semana,
          envelope.region_macro,
          envelope.industria_vertical,
          envelope.tipo_activo,
          envelope.norma_referencia,
          clusterHash,
          envelope.etiqueta_canonica,
          vecLiteral,
          JSON.stringify(envelope.metricas_json),
          isNewDistinctTenantThisWeek,
        ]
      );
    });
  }

  /**
   * Consulta exclusiva para el SaaS SuperAdmin: consume únicamente la vista
   * filtrada por k-anonimato (`conteo_clientes_unicos >= 3`).
   */
  public async getGlobalPainHeatmap(filters?: {
    tipo_senal?: string;
    tipo_activo?: string;
    industria_vertical?: string;
  }) {
    return this.db.withPlatformGovernanceSession(async (tx) => {
      const res = await tx.query(
        `SELECT
            id_registro, periodo_semana, region_macro, industria_vertical,
            tipo_senal, tipo_activo, norma_referencia, cluster_hash,
            etiqueta_canonica, frecuencia_eventos, conteo_clientes_unicos, metricas_json
         FROM saas_analytics.v_superadmin_mapa_dolor_global
         WHERE ($1::varchar IS NULL OR tipo_senal = $1)
           AND ($2::varchar IS NULL OR tipo_activo = $2)
           AND ($3::varchar IS NULL OR industria_vertical = $3)
         ORDER BY frecuencia_eventos DESC, periodo_semana DESC
         LIMIT 100`,
        [
          filters?.tipo_senal || null,
          filters?.tipo_activo || null,
          filters?.industria_vertical || null,
        ]
      );
      return res.rows;
    });
  }
}
