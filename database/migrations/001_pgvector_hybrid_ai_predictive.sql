-- =============================================================================
-- MIGRACIÓN 001: NÚCLEO HÍBRIDO POSTGRESQL 16+ + PGVECTOR (HALFVEC) + ANALÍTICA LOG10
-- Proyecto: ESD Control SaaS (Enterprise Multi-Tenant Platform)
-- Prerrequisito: database/aws_aurora_multitenant_schema.sql
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "vector";

-- -----------------------------------------------------------------------------
-- 1. ENRIQUECIMIENTO DE METADATOS NO IDENTIFICABLES PARA SEGMENTACIÓN B2B
-- -----------------------------------------------------------------------------
ALTER TABLE cat_clientes
    ADD COLUMN IF NOT EXISTS industria_vertical VARCHAR(64) NOT NULL DEFAULT 'MANUFACTURA_ELECTRONICA',
    ADD COLUMN IF NOT EXISTS region_macro VARCHAR(32) NOT NULL DEFAULT 'LATAM_NORTE';

ALTER TABLE db_activos
    ADD COLUMN IF NOT EXISTS tipo_activo_categoria VARCHAR(64) NOT NULL DEFAULT 'ESTACION_ESD';

CREATE INDEX IF NOT EXISTS idx_activos_tenant_categoria
    ON db_activos (tenant_id, tipo_activo_categoria);

-- -----------------------------------------------------------------------------
-- 2. NORMALIZACIÓN FÍSICA DETERMINÍSTICA EN BASE 10 (LOG10 OHMIOS) PARA SERIES DE TIEMPO
-- En física ESD (10^4 a 10^11 Ohms), la pendiente sobre log10(R) evita distorsiones
-- exponenciales en modelos REGR_SLOPE / EWMA / Weibull.
-- -----------------------------------------------------------------------------
ALTER TABLE db_respuestas
    ADD COLUMN IF NOT EXISTS valor_log10 DOUBLE PRECISION GENERATED ALWAYS AS (
        CASE
            WHEN mantisa IS NOT NULL AND mantisa > 0 THEN
                LOG(10, mantisa::double precision) + COALESCE(exponente, 0)
            WHEN valor_decimal_expandido IS NOT NULL AND valor_decimal_expandido > 0 THEN
                LOG(10, valor_decimal_expandido)
            ELSE NULL
        END
    ) STORED;

CREATE INDEX IF NOT EXISTS idx_respuestas_tenant_auditoria_pregunta
    ON db_respuestas (tenant_id, id_auditoria, id_pregunta)
    WHERE valor_log10 IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 3. EVOLUCIÓN HÍBRIDA DE DB_TICKETS (TRANSACCIONAL + TSVECTOR + HALFVEC 768d)
-- -----------------------------------------------------------------------------
ALTER TABLE db_tickets
    ADD COLUMN IF NOT EXISTS tipo_activo_snapshot VARCHAR(64) NOT NULL DEFAULT 'ESTACION_ESD',
    ADD COLUMN IF NOT EXISTS medicion_cierre_log10 DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS validacion_post_ok BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS contexto_tecnico_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS search_tsv TSVECTOR,
    ADD COLUMN IF NOT EXISTS rca_embedding HALFVEC(768),
    ADD COLUMN IF NOT EXISTS embedding_model VARCHAR(64) DEFAULT 'gemini-embedding-001-768',
    ADD COLUMN IF NOT EXISTS embedding_content_hash CHAR(64),
    ADD COLUMN IF NOT EXISTS embedding_status VARCHAR(20) NOT NULL DEFAULT 'PENDING';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_tickets_embedding_status'
    ) THEN
        ALTER TABLE db_tickets
            ADD CONSTRAINT chk_tickets_embedding_status
            CHECK (embedding_status IN ('PENDING', 'READY', 'FAILED', 'SKIPPED'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tickets_tenant_estado_tipo
    ON db_tickets (tenant_id, estado_capa, validacion_post_ok, tipo_activo_snapshot);

CREATE INDEX IF NOT EXISTS idx_tickets_outbox_pending
    ON db_tickets (embedding_status, fecha_cierre DESC)
    WHERE embedding_status IN ('PENDING', 'FAILED');

CREATE INDEX IF NOT EXISTS idx_tickets_tsv_gin
    ON db_tickets USING GIN (search_tsv);

-- Índice vectorial parcial HNSW (solo resoluciones cerradas y verificadas alimentan sugerencias RCA)
CREATE INDEX IF NOT EXISTS idx_tickets_rca_hnsw
    ON db_tickets USING hnsw (rca_embedding halfvec_cosine_ops)
    WITH (m = 16, ef_construction = 64)
    WHERE estado_capa = 'CERRADO' AND validacion_post_ok = TRUE AND rca_embedding IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 4. TABLA DE PREDICCIÓN DE DERIVA Y RECALIBRACIÓN PREVENTIVA (MOTOR ESTADÍSTICO)
-- Almacena salidas determinísticas separadas por completo de los embeddings.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS db_predicciones_activos (
    id_prediccion         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id             VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_activo             VARCHAR(64) NOT NULL REFERENCES db_activos(id_activo) ON DELETE CASCADE,
    id_pregunta           VARCHAR(64) NOT NULL REFERENCES cat_preguntas(id_pregunta) ON DELETE CASCADE,
    muestras_analizadas   INTEGER NOT NULL DEFAULT 0,
    ultima_lectura_log10  DOUBLE PRECISION NOT NULL,
    umbral_min_log10      DOUBLE PRECISION,
    umbral_max_log10      DOUBLE PRECISION,
    pendiente_log10_dia   DOUBLE PRECISION NOT NULL DEFAULT 0,
    desviacion_log10      DOUBLE PRECISION NOT NULL DEFAULT 0,
    dias_estimados_ttf    NUMERIC(8,2),                        -- Time-To-Failure proyectado antes de cruzar umbral
    probabilidad_falla_30d NUMERIC(5,4) NOT NULL DEFAULT 0,    -- 0.0000 a 1.0000
    nivel_riesgo          VARCHAR(24) NOT NULL DEFAULT 'ESTABLE'
                          CHECK (nivel_riesgo IN ('ESTABLE', 'OBSERVACION', 'ALTO_PREVENTIVO', 'CRITICO_INMINENTE')),
    calculado_en          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, id_activo, id_pregunta)
);

CREATE INDEX IF NOT EXISTS idx_predicciones_tenant_riesgo
    ON db_predicciones_activos (tenant_id, nivel_riesgo, dias_estimados_ttf ASC NULLS LAST);

-- -----------------------------------------------------------------------------
-- 5. REFUERZO DE ZERO-TRUST ROW-LEVEL SECURITY (FORCE RLS)
-- Garantiza que incluso propietarios de tablas sin BYPASSRLS respeten el tenant_id.
-- -----------------------------------------------------------------------------
ALTER TABLE seguridad_usuarios FORCE ROW LEVEL SECURITY;
ALTER TABLE cat_plantas FORCE ROW LEVEL SECURITY;
ALTER TABLE cat_areas FORCE ROW LEVEL SECURITY;
ALTER TABLE cat_formularios FORCE ROW LEVEL SECURITY;
ALTER TABLE db_activos FORCE ROW LEVEL SECURITY;
ALTER TABLE cat_preguntas FORCE ROW LEVEL SECURITY;
ALTER TABLE db_auditorias FORCE ROW LEVEL SECURITY;
ALTER TABLE db_respuestas FORCE ROW LEVEL SECURITY;
ALTER TABLE db_tickets FORCE ROW LEVEL SECURITY;
ALTER TABLE db_audit_trail FORCE ROW LEVEL SECURITY;

ALTER TABLE db_predicciones_activos ENABLE ROW LEVEL SECURITY;
ALTER TABLE db_predicciones_activos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_predicciones ON db_predicciones_activos;
CREATE POLICY tenant_isolation_predicciones ON db_predicciones_activos
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());

-- -----------------------------------------------------------------------------
-- 6. FUNCIÓN HÍBRIDA: BÚSQUEDA DE CAUSA RAÍZ (CAPA/RCA) CON PRE-FILTERING RLS
-- Utiliza pgvector 0.8+ iterative_scan para evitar over-filtering en HNSW multi-tenant.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION search_similar_capa_rca(
    p_query_text    TEXT,
    p_query_vec     HALFVEC(768),
    p_tipo_activo   VARCHAR DEFAULT NULL,
    p_min_similitud DOUBLE PRECISION DEFAULT 0.70,
    p_limit         INTEGER DEFAULT 3
)
RETURNS TABLE (
    id_ticket             VARCHAR,
    id_activo             VARCHAR,
    tipo_activo_snapshot  VARCHAR,
    causa_raiz            TEXT,
    acciones_correctivas  TEXT,
    medicion_cierre_log10 DOUBLE PRECISION,
    similitud_coseno      DOUBLE PRECISION,
    score_hibrido         DOUBLE PRECISION,
    fecha_cierre          TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
    PERFORM set_config('hnsw.iterative_scan', 'relaxed_order', true);

    RETURN QUERY
    WITH vec_candidates AS (
        SELECT
            t.id_ticket,
            t.id_activo,
            t.tipo_activo_snapshot,
            t.causa_raiz,
            t.acciones_correctivas,
            t.medicion_cierre_log10,
            t.fecha_cierre,
            (1.0 - (t.rca_embedding <=> p_query_vec))::double precision AS cos_sim,
            ROW_NUMBER() OVER (ORDER BY t.rca_embedding <=> p_query_vec ASC) AS vec_rank
        FROM db_tickets t
        WHERE t.tenant_id = current_tenant_id()
          AND t.estado_capa = 'CERRADO'
          AND t.validacion_post_ok = TRUE
          AND t.rca_embedding IS NOT NULL
          AND (p_tipo_activo IS NULL OR t.tipo_activo_snapshot = p_tipo_activo)
        ORDER BY t.rca_embedding <=> p_query_vec ASC
        LIMIT GREATEST(p_limit * 5, 20)
    ),
    lex_candidates AS (
        SELECT
            t.id_ticket,
            ROW_NUMBER() OVER (
                ORDER BY ts_rank_cd(t.search_tsv, websearch_to_tsquery('spanish', p_query_text)) DESC
            ) AS lex_rank
        FROM db_tickets t
        WHERE t.tenant_id = current_tenant_id()
          AND t.estado_capa = 'CERRADO'
          AND t.validacion_post_ok = TRUE
          AND COALESCE(TRIM(p_query_text), '') <> ''
          AND t.search_tsv @@ websearch_to_tsquery('spanish', p_query_text)
        LIMIT 20
    )
    SELECT
        v.id_ticket,
        v.id_activo,
        v.tipo_activo_snapshot,
        v.causa_raiz,
        v.acciones_correctivas,
        v.medicion_cierre_log10,
        ROUND(v.cos_sim::numeric, 4)::double precision AS similitud_coseno,
        ROUND((
            (0.75 * v.cos_sim)
            + (0.25 * (1.0 / (60.0 + v.vec_rank) + COALESCE(1.0 / (60.0 + l.lex_rank), 0.0)) * 30.0)
        )::numeric, 4)::double precision AS score_hibrido,
        v.fecha_cierre
    FROM vec_candidates v
    LEFT JOIN lex_candidates l ON l.id_ticket = v.id_ticket
    WHERE v.cos_sim >= p_min_similitud
    ORDER BY score_hibrido DESC
    LIMIT p_limit;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. FUNCIÓN DETERMINÍSTICA DE DERIVA LOG10 (REGR_SLOPE + TIME-TO-FAILURE)
-- Calcula pendiente diaria por estación/métrica exclusivamente dentro del tenant activo.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION compute_asset_log10_drift(
    p_window_days       INTEGER DEFAULT 90,
    p_min_samples       INTEGER DEFAULT 4,
    p_default_max_log10 DOUBLE PRECISION DEFAULT 9.0,
    p_default_min_log10 DOUBLE PRECISION DEFAULT 5.0
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_tenant VARCHAR := current_tenant_id();
    v_upserted INTEGER := 0;
BEGIN
    IF v_tenant IS NULL THEN
        RAISE EXCEPTION 'app.current_tenant_id es obligatorio para ejecutar compute_asset_log10_drift';
    END IF;

    WITH series AS (
        SELECT
            r.tenant_id,
            a.id_activo,
            r.id_pregunta,
            a.fecha_auditoria,
            r.valor_log10,
            EXTRACT(EPOCH FROM (a.fecha_auditoria - MIN(a.fecha_auditoria) OVER (PARTITION BY a.id_activo, r.id_pregunta))) / 86400.0 AS dias_t,
            FIRST_VALUE(r.valor_log10) OVER (PARTITION BY a.id_activo, r.id_pregunta ORDER BY a.fecha_auditoria DESC) AS latest_log10,
            COALESCE(
                NULLIF((p.reglas_validacion->>'max_log10')::double precision, 0),
                p_default_max_log10
            ) AS max_lim,
            COALESCE(
                NULLIF((p.reglas_validacion->>'min_log10')::double precision, 0),
                p_default_min_log10
            ) AS min_lim
        FROM db_respuestas r
        JOIN db_auditorias a ON a.id_auditoria = r.id_auditoria AND a.tenant_id = r.tenant_id
        JOIN cat_preguntas p ON p.id_pregunta = r.id_pregunta AND p.tenant_id = r.tenant_id
        WHERE r.tenant_id = v_tenant
          AND r.valor_log10 IS NOT NULL
          AND a.fecha_auditoria >= NOW() - (p_window_days || ' days')::interval
    ),
    stats AS (
        SELECT
            tenant_id,
            id_activo,
            id_pregunta,
            COUNT(*)::integer AS n_samples,
            MAX(latest_log10) AS ultima_lectura_log10,
            MAX(max_lim) AS umbral_max_log10,
            MAX(min_lim) AS umbral_min_log10,
            COALESCE(REGR_SLOPE(valor_log10, dias_t), 0.0) AS slope_day,
            COALESCE(STDDEV_SAMP(valor_log10), 0.0) AS std_val
        FROM series
        GROUP BY tenant_id, id_activo, id_pregunta
        HAVING COUNT(*) >= p_min_samples
    ),
    scored AS (
        SELECT
            tenant_id,
            id_activo,
            id_pregunta,
            n_samples,
            ultima_lectura_log10,
            umbral_min_log10,
            umbral_max_log10,
            slope_day,
            std_val,
            CASE
                WHEN slope_day > 0.002 AND ultima_lectura_log10 < umbral_max_log10 THEN
                    ROUND(((umbral_max_log10 - ultima_lectura_log10) / slope_day)::numeric, 2)
                WHEN slope_day < -0.002 AND ultima_lectura_log10 > umbral_min_log10 THEN
                    ROUND(((ultima_lectura_log10 - umbral_min_log10) / ABS(slope_day))::numeric, 2)
                ELSE NULL
            END AS ttf_days
        FROM stats
    )
    INSERT INTO db_predicciones_activos (
        tenant_id, id_activo, id_pregunta, muestras_analizadas, ultima_lectura_log10,
        umbral_min_log10, umbral_max_log10, pendiente_log10_dia, desviacion_log10,
        dias_estimados_ttf, probabilidad_falla_30d, nivel_riesgo, calculado_en
    )
    SELECT
        s.tenant_id,
        s.id_activo,
        s.id_pregunta,
        s.n_samples,
        s.ultima_lectura_log10,
        s.umbral_min_log10,
        s.umbral_max_log10,
        s.slope_day,
        s.std_val,
        s.ttf_days,
        CASE
            WHEN s.ultima_lectura_log10 >= s.umbral_max_log10 OR s.ultima_lectura_log10 <= s.umbral_min_log10 THEN 0.9900
            WHEN s.ttf_days IS NULL THEN 0.0500
            WHEN s.ttf_days <= 7 THEN 0.9000
            WHEN s.ttf_days <= 15 THEN 0.7200
            WHEN s.ttf_days <= 30 THEN 0.4800
            ELSE 0.1500
        END AS prob_30d,
        CASE
            WHEN s.ultima_lectura_log10 >= s.umbral_max_log10 OR s.ultima_lectura_log10 <= s.umbral_min_log10 THEN 'CRITICO_INMINENTE'
            WHEN s.ttf_days IS NOT NULL AND s.ttf_days <= 10 THEN 'CRITICO_INMINENTE'
            WHEN s.ttf_days IS NOT NULL AND s.ttf_days <= 21 THEN 'ALTO_PREVENTIVO'
            WHEN s.ttf_days IS NOT NULL AND s.ttf_days <= 45 THEN 'OBSERVACION'
            ELSE 'ESTABLE'
        END AS riesgo,
        NOW()
    FROM scored s
    ON CONFLICT (tenant_id, id_activo, id_pregunta) DO UPDATE SET
        muestras_analizadas = EXCLUDED.muestras_analizadas,
        ultima_lectura_log10 = EXCLUDED.ultima_lectura_log10,
        umbral_min_log10 = EXCLUDED.umbral_min_log10,
        umbral_max_log10 = EXCLUDED.umbral_max_log10,
        pendiente_log10_dia = EXCLUDED.pendiente_log10_dia,
        desviacion_log10 = EXCLUDED.desviacion_log10,
        dias_estimados_ttf = EXCLUDED.dias_estimados_ttf,
        probabilidad_falla_30d = EXCLUDED.probabilidad_falla_30d,
        nivel_riesgo = EXCLUDED.nivel_riesgo,
        calculado_en = NOW();

    GET DIAGNOSTICS v_upserted = ROW_COUNT;
    RETURN v_upserted;
END;
$$;
