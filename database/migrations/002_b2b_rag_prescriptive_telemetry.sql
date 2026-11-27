-- =============================================================================
-- MIGRACIÓN 002: RAG V2 JERÁRQUICO, MOTOR PRESCRIPTIVO B2B Y TELEMETRÍA ZERO-PII
-- Proyecto: ESD Control SaaS (Enterprise Multi-Tenant Platform)
-- Prerrequisito: database/migrations/001_pgvector_hybrid_ai_predictive.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. MEMORIA RAG MULTI-FUENTE: AI_KNOWLEDGE_CHUNKS (SOPs CLIENTE + NORMAS GLOBALES)
-- Jerarquía de recuperación en Copiloto:
--   Tier 1: TENANT_SOP       (Peso 1.25x - Procedimientos privados del cliente)
--   Tier 2: GLOBAL_STANDARD  (Peso 1.00x - Normas ANSI/ESD S20.20, manuales globales)
--   Tier 3: DB_TICKETS RCA   (Peso 0.85x - Historial verificado del propio cliente)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_knowledge_chunks (
    id_chunk               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    scope                  VARCHAR(24) NOT NULL
                           CHECK (scope IN ('TENANT_SOP', 'GLOBAL_STANDARD')),
    priority_tier          SMALLINT GENERATED ALWAYS AS (
                               CASE WHEN scope = 'TENANT_SOP' THEN 1 ELSE 2 END
                           ) STORED,
    tenant_id              VARCHAR(64) REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,

    source_doc_id          VARCHAR(64) NOT NULL,
    doc_title              VARCHAR(220) NOT NULL,
    section_ref            VARCHAR(140) NOT NULL,
    norma_referencia       VARCHAR(80),
    tipo_activo_aplicable  VARCHAR(64),

    chunk_text             TEXT NOT NULL,
    chunk_metadata_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
    search_tsv             TSVECTOR NOT NULL,
    embedding              HALFVEC(768) NOT NULL,
    content_hash           CHAR(64) NOT NULL,
    activo                 BOOLEAN NOT NULL DEFAULT TRUE,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_knowledge_scope_tenant CHECK (
        (scope = 'GLOBAL_STANDARD' AND tenant_id IS NULL) OR
        (scope = 'TENANT_SOP'      AND tenant_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_rag_scope_tenant
    ON ai_knowledge_chunks (scope, tenant_id, priority_tier)
    WHERE activo = TRUE;

CREATE INDEX IF NOT EXISTS idx_rag_tsv_gin
    ON ai_knowledge_chunks USING GIN (search_tsv);

CREATE INDEX IF NOT EXISTS idx_rag_embedding_hnsw
    ON ai_knowledge_chunks USING hnsw (embedding halfvec_cosine_ops)
    WITH (m = 16, ef_construction = 64)
    WHERE activo = TRUE;

ALTER TABLE ai_knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_knowledge_chunks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rag_read_policy ON ai_knowledge_chunks;
CREATE POLICY rag_read_policy ON ai_knowledge_chunks
    FOR SELECT USING (
        (scope = 'GLOBAL_STANDARD' AND tenant_id IS NULL)
        OR (scope = 'TENANT_SOP' AND tenant_id = current_tenant_id())
    );

DROP POLICY IF EXISTS rag_write_tenant_sop_only ON ai_knowledge_chunks;
CREATE POLICY rag_write_tenant_sop_only ON ai_knowledge_chunks
    FOR ALL
    USING (scope = 'TENANT_SOP' AND tenant_id = current_tenant_id())
    WITH CHECK (scope = 'TENANT_SOP' AND tenant_id = current_tenant_id());

-- -----------------------------------------------------------------------------
-- 2. CATÁLOGO PRESCRIPTIVO B2B DEL SAAS OWNER Y PROYECCIÓN AISLADA POR CLIENTE
-- -----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS saas_catalog;

CREATE TABLE IF NOT EXISTS saas_catalog.catalogo_soluciones_b2b (
    id_solucion            VARCHAR(64) PRIMARY KEY,
    categoria              VARCHAR(40) NOT NULL
                           CHECK (categoria IN (
                               'PROTOCOLO_LIMPIEZA', 'CONSUMIBLE_CERTIFICADO',
                               'SERVICIO_CALIBRACION', 'CAPACITACION_SOP', 'UPGRADE_EQUIPO'
                           )),
    titulo_prescriptivo    VARCHAR(180) NOT NULL,
    mensaje_plantilla      TEXT NOT NULL,
    sku_o_servicio_ref     VARCHAR(80),
    accion_cta_json        JSONB NOT NULL DEFAULT '{}'::jsonb,
    trigger_rules_json     JSONB NOT NULL,
    trigger_pattern_text   TEXT NOT NULL,
    trigger_embedding      HALFVEC(768) NOT NULL,
    similitud_minima       NUMERIC(4,3) NOT NULL DEFAULT 0.780,
    prioridad_ranking      SMALLINT NOT NULL DEFAULT 50,
    activo                 BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_catalogo_sol_hnsw
    ON saas_catalog.catalogo_soluciones_b2b USING hnsw (trigger_embedding halfvec_cosine_ops)
    WHERE activo = TRUE;

CREATE TABLE IF NOT EXISTS db_recomendaciones_cliente (
    id_recomendacion       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id              VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_solucion            VARCHAR(64) NOT NULL REFERENCES saas_catalog.catalogo_soluciones_b2b(id_solucion) ON DELETE CASCADE,
    id_planta              VARCHAR(64),
    id_area                VARCHAR(64),
    contexto_disparo_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
    estado_ux              VARCHAR(24) NOT NULL DEFAULT 'ACTIVA'
                           CHECK (estado_ux IN ('ACTIVA', 'VISTA', 'SOLICITADA', 'DESCARTADA')),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at             TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
    UNIQUE (tenant_id, id_solucion, id_area)
);

CREATE INDEX IF NOT EXISTS idx_recs_tenant_activas
    ON db_recomendaciones_cliente (tenant_id, estado_ux, expires_at DESC);

ALTER TABLE db_recomendaciones_cliente ENABLE ROW LEVEL SECURITY;
ALTER TABLE db_recomendaciones_cliente FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_recs ON db_recomendaciones_cliente;
CREATE POLICY tenant_isolation_recs ON db_recomendaciones_cliente
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());

-- -----------------------------------------------------------------------------
-- 3. ESQUEMA DE ANALÍTICA GLOBAL ZERO-PII PARA EL SAAS SUPERADMIN
-- Estrictamente sin tenant_id, sin id_planta, sin id_activo, sin PII.
-- -----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS saas_analytics;

CREATE TABLE IF NOT EXISTS saas_analytics.telemetria_global_anonimizada (
    id_registro            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    periodo_semana         DATE NOT NULL,
    region_macro           VARCHAR(32) NOT NULL DEFAULT 'GLOBAL',
    industria_vertical     VARCHAR(64) NOT NULL DEFAULT 'MANUFACTURA_ELECTRONICA',
    tipo_senal             VARCHAR(24) NOT NULL
                           CHECK (tipo_senal IN ('CAPA_CLUSTER', 'PREDICTIVE_DRIFT', 'KNOWLEDGE_GAP')),
    tipo_activo            VARCHAR(64) NOT NULL DEFAULT 'GENERAL',
    norma_referencia       VARCHAR(80) NOT NULL DEFAULT 'ANSI/ESD S20.20',

    cluster_hash           CHAR(64) NOT NULL,
    etiqueta_canonica      VARCHAR(200) NOT NULL,
    centroide_embedding    HALFVEC(768) NOT NULL,

    frecuencia_eventos     INTEGER NOT NULL DEFAULT 1,
    conteo_clientes_unicos INTEGER NOT NULL DEFAULT 1,
    metricas_json          JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (periodo_semana, region_macro, industria_vertical, tipo_senal, tipo_activo, cluster_hash)
);

CREATE INDEX IF NOT EXISTS idx_global_tel_heatmap
    ON saas_analytics.telemetria_global_anonimizada (periodo_semana DESC, tipo_senal, tipo_activo);

CREATE INDEX IF NOT EXISTS idx_global_tel_embedding
    ON saas_analytics.telemetria_global_anonimizada USING hnsw (centroide_embedding halfvec_cosine_ops);

-- Regla de k-Anonimato: solo exponer al Mapa de Calor Global patrones presentes en >= 3 empresas
CREATE OR REPLACE VIEW saas_analytics.v_superadmin_mapa_dolor_global AS
SELECT
    t.id_registro,
    t.periodo_semana,
    t.region_macro,
    t.industria_vertical,
    t.tipo_senal,
    t.tipo_activo,
    t.norma_referencia,
    t.cluster_hash,
    t.etiqueta_canonica,
    t.frecuencia_eventos,
    t.conteo_clientes_unicos,
    t.metricas_json,
    t.updated_at
FROM saas_analytics.telemetria_global_anonimizada t
WHERE t.conteo_clientes_unicos >= 3;

-- Staging efímero para conteo exacto de clientes únicos sin almacenar tenant_id:
-- Guarda únicamente el HMAC ciego semanal (truncado automáticamente al cambiar la semana).
CREATE TABLE IF NOT EXISTS saas_analytics.staging_weekly_dedup (
    periodo_semana    DATE NOT NULL,
    cluster_hash      CHAR(64) NOT NULL,
    blind_tenant_hmac CHAR(64) NOT NULL,
    PRIMARY KEY (periodo_semana, cluster_hash, blind_tenant_hmac)
);

-- Separación estricta de privilegios por esquema (Zero Leakage entre clientes y SuperAdmin)
REVOKE ALL ON SCHEMA saas_analytics FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA saas_analytics FROM PUBLIC;

-- -----------------------------------------------------------------------------
-- 4. FUNCIÓN RAG V2 JERÁRQUICO: TIER 1 (SOP CLIENTE) > TIER 2 (NORMA) > TIER 3 (CAPA)
-- Devuelve las citas ordenadas y la bandera booleana is_knowledge_gap (< 0.68)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION search_rag_hierarchical(
    p_query_text       TEXT,
    p_query_vec        HALFVEC(768),
    p_tipo_activo      VARCHAR DEFAULT NULL,
    p_limit            INTEGER DEFAULT 5,
    p_gap_threshold    DOUBLE PRECISION DEFAULT 0.68
)
RETURNS TABLE (
    source_scope       VARCHAR,
    priority_tier      SMALLINT,
    citation_ref       VARCHAR,
    doc_title          VARCHAR,
    excerpt_text       TEXT,
    similitud_coseno   DOUBLE PRECISION,
    weighted_score     DOUBLE PRECISION,
    is_knowledge_gap   BOOLEAN
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_top_cos DOUBLE PRECISION := 0.0;
BEGIN
    PERFORM set_config('hnsw.iterative_scan', 'relaxed_order', true);

    RETURN QUERY
    WITH rag_chunks AS (
        SELECT
            k.scope::varchar AS src_scope,
            k.priority_tier,
            (k.source_doc_id || ' §' || k.section_ref)::varchar AS cit_ref,
            k.doc_title::varchar AS title,
            k.chunk_text AS txt,
            (1.0 - (k.embedding <=> p_query_vec))::double precision AS cos_sim,
            CASE WHEN k.priority_tier = 1 THEN 1.25 ELSE 1.00 END AS tier_weight,
            CASE
                WHEN COALESCE(TRIM(p_query_text), '') <> ''
                     AND k.search_tsv @@ websearch_to_tsquery('spanish', p_query_text)
                THEN 0.08
                ELSE 0.0
            END AS lex_boost
        FROM ai_knowledge_chunks k
        WHERE k.activo = TRUE
          AND (
              (k.scope = 'GLOBAL_STANDARD' AND k.tenant_id IS NULL)
              OR (k.scope = 'TENANT_SOP' AND k.tenant_id = current_tenant_id())
          )
          AND (p_tipo_activo IS NULL OR k.tipo_activo_aplicable IS NULL OR k.tipo_activo_aplicable = p_tipo_activo)
        ORDER BY k.embedding <=> p_query_vec ASC
        LIMIT 24
    ),
    validated_tickets AS (
        SELECT
            'VALIDATED_CAPA'::varchar AS src_scope,
            3::smallint AS priority_tier,
            ('Ticket ' || t.id_ticket)::varchar AS cit_ref,
            ('RCA Validado · ' || t.tipo_activo_snapshot)::varchar AS title,
            ('Síntoma: ' || COALESCE(t.sintoma_notas, '') || ' | Causa Raíz: ' || COALESCE(t.causa_raiz, '') || ' | Solución: ' || COALESCE(t.acciones_correctivas, '')) AS txt,
            (1.0 - (t.rca_embedding <=> p_query_vec))::double precision AS cos_sim,
            0.85::double precision AS tier_weight,
            CASE
                WHEN COALESCE(TRIM(p_query_text), '') <> ''
                     AND t.search_tsv @@ websearch_to_tsquery('spanish', p_query_text)
                THEN 0.05
                ELSE 0.0
            END AS lex_boost
        FROM db_tickets t
        WHERE t.tenant_id = current_tenant_id()
          AND t.estado_capa = 'CERRADO'
          AND t.validacion_post_ok = TRUE
          AND t.rca_embedding IS NOT NULL
          AND (p_tipo_activo IS NULL OR t.tipo_activo_snapshot = p_tipo_activo)
        ORDER BY t.rca_embedding <=> p_query_vec ASC
        LIMIT 12
    ),
    combined AS (
        SELECT * FROM rag_chunks
        UNION ALL
        SELECT * FROM validated_tickets
    ),
    ranked AS (
        SELECT
            c.src_scope,
            c.priority_tier,
            c.cit_ref,
            c.title,
            c.txt,
            ROUND(c.cos_sim::numeric, 4)::double precision AS sim_cos,
            ROUND(((c.cos_sim + c.lex_boost) * c.tier_weight)::numeric, 4)::double precision AS w_score,
            MAX(c.cos_sim) OVER () AS global_max_cos
        FROM combined c
    )
    SELECT
        r.src_scope,
        r.priority_tier,
        r.cit_ref,
        r.title,
        r.txt,
        r.sim_cos,
        r.w_score,
        (COALESCE(r.global_max_cos, 0.0) < p_gap_threshold) AS is_knowledge_gap
    FROM ranked r
    ORDER BY r.w_score DESC
    LIMIT p_limit;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. FUNCIÓN DE EVALUACIÓN PRESCRIPTIVA POR CLIENTE (CRUCE PATRÓN + CATÁLOGO B2B)
-- Se ejecuta dentro del contexto RLS del tenant para materializar db_recomendaciones_cliente.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION evaluate_prescriptive_recommendations(
    p_window_days INTEGER DEFAULT 30
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_tenant VARCHAR := current_tenant_id();
    v_upserted INTEGER := 0;
BEGIN
    IF v_tenant IS NULL THEN
        RAISE EXCEPTION 'app.current_tenant_id es obligatorio para evaluar recomendaciones prescriptivas';
    END IF;

    WITH tenant_area_patterns AS (
        SELECT
            t.tenant_id,
            ar.id_planta,
            act.id_area,
            t.tipo_activo_snapshot,
            COUNT(*)::integer AS total_fallas,
            ARRAY_AGG(t.id_ticket ORDER BY t.fecha_apertura DESC) AS tickets_recientes,
            -- Toma el embedding más reciente como representante del patrón activo del área
            (ARRAY_AGG(t.rca_embedding ORDER BY t.fecha_apertura DESC) FILTER (WHERE t.rca_embedding IS NOT NULL))[1] AS sample_vec
        FROM db_tickets t
        JOIN db_activos act ON act.id_activo = t.id_activo AND act.tenant_id = t.tenant_id
        JOIN cat_areas ar   ON ar.id_area = act.id_area AND ar.tenant_id = act.tenant_id
        WHERE t.tenant_id = v_tenant
          AND t.fecha_apertura >= NOW() - (p_window_days || ' days')::interval
        GROUP BY t.tenant_id, ar.id_planta, act.id_area, t.tipo_activo_snapshot
    ),
    matched_solutions AS (
        SELECT DISTINCT ON (p.tenant_id, s.id_solucion, p.id_area)
            p.tenant_id,
            s.id_solucion,
            p.id_planta,
            p.id_area,
            jsonb_build_object(
                'tipo_activo', p.tipo_activo_snapshot,
                'conteo_fallas_30d', p.total_fallas,
                'similitud_semantica', CASE
                    WHEN p.sample_vec IS NOT NULL THEN ROUND((1.0 - (p.sample_vec <=> s.trigger_embedding))::numeric, 3)
                    ELSE NULL
                END,
                'tickets_origen', p.tickets_recientes[1:5]
            ) AS contexto_json
        FROM tenant_area_patterns p
        JOIN saas_catalog.catalogo_soluciones_b2b s ON s.activo = TRUE
        WHERE (
            COALESCE(s.trigger_rules_json->>'tipo_activo', p.tipo_activo_snapshot) = p.tipo_activo_snapshot
        )
          AND p.total_fallas >= COALESCE((s.trigger_rules_json->>'min_fallas_30d')::integer, 3)
          AND (
              p.sample_vec IS NULL
              OR (1.0 - (p.sample_vec <=> s.trigger_embedding)) >= s.similitud_minima::double precision
          )
        ORDER BY p.tenant_id, s.id_solucion, p.id_area, s.prioridad_ranking ASC
    )
    INSERT INTO db_recomendaciones_cliente (
        tenant_id, id_solucion, id_planta, id_area, contexto_disparo_json, estado_ux, expires_at
    )
    SELECT
        m.tenant_id,
        m.id_solucion,
        m.id_planta,
        m.id_area,
        m.contexto_json,
        'ACTIVA',
        NOW() + INTERVAL '30 days'
    FROM matched_solutions m
    ON CONFLICT (tenant_id, id_solucion, id_area) DO UPDATE SET
        contexto_disparo_json = EXCLUDED.contexto_disparo_json,
        expires_at = EXCLUDED.expires_at
    WHERE db_recomendaciones_cliente.estado_ux <> 'DESCARTADA';

    GET DIAGNOSTICS v_upserted = ROW_COUNT;
    RETURN v_upserted;
END;
$$;
