-- =============================================================================
-- MIGRACIÓN 009: TRIAJE QR INTER-ÁREAS, BIBLIOTECA SOP AISLADA, RAG 4 NIVELES,
-- CIERRE CAPA ESTRUCTURADO + AI GATEKEEPER, HOJA DE VIDA RUL/MTBF Y RADAR B2B
-- Proyecto: ESD Control SaaS (Enterprise Cloud-Native Platform — Ola 4)
-- Motor: PostgreSQL 16+ (pgvector halfvec(768) + FORCE RLS Multi-Tenant / Site)
-- Prerrequisito: Migraciones 001 a 008
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. TRIAJE INTER-ÁREAS Y POLÍTICA HÍBRIDA DE REPORTE QR (/report)
-- -----------------------------------------------------------------------------
ALTER TABLE cat_clientes
    ADD COLUMN IF NOT EXISTS require_sso_for_qr_triaje BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE db_activos
    ADD COLUMN IF NOT EXISTS estado_ubicacion VARCHAR(28) NOT NULL DEFAULT 'EN_ESTACION';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_activos_estado_ubicacion') THEN
        ALTER TABLE db_activos
            ADD CONSTRAINT chk_activos_estado_ubicacion
            CHECK (estado_ubicacion IN ('EN_ESTACION', 'EN_TRANSITO', 'HALLAZGO_EXTERNO', 'EN_MANTENIMIENTO'));
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.db_hallazgos_triaje (
    id_hallazgo            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id              VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta              VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    id_activo              VARCHAR(64) NOT NULL REFERENCES db_activos(id_activo) ON DELETE CASCADE,
    id_area_propietaria    VARCHAR(64) REFERENCES cat_areas(id_area),
    id_area_hallazgo       VARCHAR(64) REFERENCES cat_areas(id_area),
    ubicacion_texto        VARCHAR(200) NOT NULL,
    tipo_reporte           VARCHAR(28) NOT NULL DEFAULT 'HALLAZGO_EXTERNO'
                           CHECK (tipo_reporte IN ('HALLAZGO_EXTERNO', 'EN_TRANSITO', 'DANO_VISUAL', 'OTRO')),
    estado_triaje          VARCHAR(28) NOT NULL DEFAULT 'PENDIENTE'
                           CHECK (estado_triaje IN ('PENDIENTE', 'EN_REVISION', 'DEVUELTO', 'CONVERTIDO_CAPA', 'DESCARTADO')),
    reportado_por_nombre   VARCHAR(140) NOT NULL,
    reportado_por_area     VARCHAR(120),
    reportado_por_contacto VARCHAR(140),
    notas_hallazgo         TEXT,
    evidencia_url          TEXT,
    evidencia_sha256       CHAR(64),
    id_ticket_capa         VARCHAR(64) REFERENCES db_tickets(id_ticket),
    notificado_a_email     VARCHAR(180),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at            TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_hallazgos_triaje_tenant_estado
    ON public.db_hallazgos_triaje (tenant_id, id_planta, estado_triaje, created_at DESC);

ALTER TABLE public.db_hallazgos_triaje ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.db_hallazgos_triaje FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_site_isolation_hallazgos ON public.db_hallazgos_triaje;
CREATE POLICY tenant_site_isolation_hallazgos ON public.db_hallazgos_triaje
    USING (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    )
    WITH CHECK (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    );

-- -----------------------------------------------------------------------------
-- 2. BIBLIOTECA DE SOPs INTERNOS POR EMPRESA (FORCE RLS) + RAG 4 NIVELES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenant_sop_documents (
    id_sop_doc         VARCHAR(64) PRIMARY KEY,
    tenant_id          VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta          VARCHAR(64) REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    codigo_documento   VARCHAR(64) NOT NULL,
    titulo             VARCHAR(220) NOT NULL,
    version_doc        VARCHAR(24) NOT NULL DEFAULT '1.0',
    formato_archivo    VARCHAR(16) NOT NULL CHECK (formato_archivo IN ('PDF', 'DOCX', 'MARKDOWN')),
    storage_uri        TEXT NOT NULL,
    content_sha256     CHAR(64) NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
    tipo_activo_target VARCHAR(40),
    estado_indexacion  VARCHAR(24) NOT NULL DEFAULT 'PENDING'
                       CHECK (estado_indexacion IN ('PENDING', 'INDEXING', 'READY', 'FAILED', 'ARCHIVED')),
    total_chunks       INTEGER NOT NULL DEFAULT 0,
    vigente_desde      DATE NOT NULL DEFAULT CURRENT_DATE,
    subido_por         VARCHAR(180) NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, codigo_documento, version_doc)
);

CREATE INDEX IF NOT EXISTS idx_tenant_sop_docs_tenant_status
    ON public.tenant_sop_documents (tenant_id, estado_indexacion, updated_at DESC);

ALTER TABLE public.tenant_sop_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_sop_documents FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_site_isolation_sops ON public.tenant_sop_documents;
CREATE POLICY tenant_site_isolation_sops ON public.tenant_sop_documents
    USING (
        tenant_id = current_tenant_id()
        AND (id_planta IS NULL OR current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    )
    WITH CHECK (
        tenant_id = current_tenant_id()
        AND (id_planta IS NULL OR current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    );

-- Ampliación de ai_knowledge_chunks para soportar Nivel 4: CURATED_INDUSTRY_BP
DO $$
DECLARE
    v_conname TEXT;
BEGIN
    FOR v_conname IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = 'ai_knowledge_chunks'
          AND c.contype = 'c'
          AND (pg_get_constraintdef(c.oid) ILIKE '%scope%' OR c.conname = 'chk_knowledge_scope_tenant')
    LOOP
        EXECUTE format('ALTER TABLE public.ai_knowledge_chunks DROP CONSTRAINT %I', v_conname);
    END LOOP;

    ALTER TABLE public.ai_knowledge_chunks
        ADD CONSTRAINT chk_knowledge_scope_v4
        CHECK (scope IN ('TENANT_SOP', 'GLOBAL_STANDARD', 'CURATED_INDUSTRY_BP'));

    ALTER TABLE public.ai_knowledge_chunks
        ADD CONSTRAINT chk_knowledge_scope_tenant
        CHECK (
            (scope IN ('GLOBAL_STANDARD', 'CURATED_INDUSTRY_BP') AND tenant_id IS NULL)
            OR (scope = 'TENANT_SOP' AND tenant_id IS NOT NULL)
        );
END $$;

DROP POLICY IF EXISTS rag_read_hierarchical_policy ON public.ai_knowledge_chunks;
CREATE POLICY rag_read_hierarchical_policy ON public.ai_knowledge_chunks
    FOR SELECT USING (
        (scope IN ('GLOBAL_STANDARD', 'CURATED_INDUSTRY_BP') AND tenant_id IS NULL)
        OR (
            scope = 'TENANT_SOP'
            AND tenant_id = current_tenant_id()
            AND (id_planta IS NULL OR current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
        )
    );

-- Función RRF Híbrida de 4 Niveles estrictos:
--   Nivel 1 (1.35x): TENANT_SOP (SOPs internos privados del tenant)
--   Nivel 2 (1.10x): GLOBAL_STANDARD (Norma ANSI/ESD S20.20 / IEC 61340-5-1)
--   Nivel 3 (0.90x): VALIDATED_CAPA (Historial CAPA cerrado y verificado de la planta)
--   Nivel 4 (0.65x): CURATED_INDUSTRY_BP (Mejores prácticas curadas de industria)
CREATE OR REPLACE FUNCTION public.search_rag_rrf_v4(
    p_query_text    TEXT,
    p_query_vec     HALFVEC(768),
    p_tipo_activo   VARCHAR DEFAULT NULL,
    p_limit         INTEGER DEFAULT 6,
    p_gap_threshold DOUBLE PRECISION DEFAULT 0.68
)
RETURNS TABLE (
    source_scope     VARCHAR,
    authority_tier   SMALLINT,
    citation_ref     VARCHAR,
    doc_title        VARCHAR,
    excerpt_text     TEXT,
    similitud_coseno DOUBLE PRECISION,
    rrf_score        DOUBLE PRECISION,
    is_knowledge_gap BOOLEAN
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
    PERFORM set_config('hnsw.iterative_scan', 'relaxed_order', true);

    RETURN QUERY
    WITH pool AS (
        SELECT
            k.id_chunk::text AS item_id,
            k.scope::varchar AS src_scope,
            CASE k.scope
                WHEN 'TENANT_SOP'          THEN 1::smallint
                WHEN 'GLOBAL_STANDARD'     THEN 2::smallint
                ELSE 4::smallint
            END AS auth_tier,
            (k.source_doc_id || ' §' || k.section_ref)::varchar AS cit_ref,
            k.doc_title::varchar AS title,
            k.chunk_text AS txt,
            (1.0 - (k.embedding <=> p_query_vec))::double precision AS cos_sim,
            k.embedding <=> p_query_vec AS vec_dist,
            CASE WHEN COALESCE(TRIM(p_query_text), '') <> ''
                 THEN ts_rank_cd(k.search_tsv, websearch_to_tsquery('spanish', p_query_text))
                 ELSE 0.0 END AS lex_raw,
            CASE k.scope
                WHEN 'TENANT_SOP'          THEN 1.35::double precision
                WHEN 'GLOBAL_STANDARD'     THEN 1.10::double precision
                ELSE 0.65::double precision
            END AS tier_w
        FROM public.ai_knowledge_chunks k
        WHERE k.activo = TRUE
          AND (
              (k.scope IN ('GLOBAL_STANDARD', 'CURATED_INDUSTRY_BP') AND k.tenant_id IS NULL)
              OR (k.scope = 'TENANT_SOP' AND k.tenant_id = current_tenant_id()
                  AND (k.id_planta IS NULL OR current_site_scope() = 'GLOBAL' OR k.id_planta = current_site_scope()))
          )
          AND (p_tipo_activo IS NULL OR k.tipo_activo_aplicable IS NULL OR k.tipo_activo_aplicable = p_tipo_activo)
        UNION ALL
        SELECT
            t.id_ticket::text AS item_id,
            'VALIDATED_CAPA'::varchar AS src_scope,
            3::smallint AS auth_tier,
            ('Ticket ' || t.id_ticket)::varchar AS cit_ref,
            ('RCA Validado · ' || t.tipo_activo_snapshot)::varchar AS title,
            ('Síntoma: ' || COALESCE(t.sintoma_notas, '') || ' | Causa Raíz: ' || COALESCE(t.causa_raiz, '') || ' | Solución: ' || COALESCE(t.acciones_correctivas, '')) AS txt,
            (1.0 - (t.rca_embedding <=> p_query_vec))::double precision AS cos_sim,
            t.rca_embedding <=> p_query_vec AS vec_dist,
            CASE WHEN COALESCE(TRIM(p_query_text), '') <> ''
                 THEN ts_rank_cd(t.search_tsv, websearch_to_tsquery('spanish', p_query_text))
                 ELSE 0.0 END AS lex_raw,
            0.90::double precision AS tier_w
        FROM public.db_tickets t
        WHERE t.tenant_id = current_tenant_id()
          AND (current_site_scope() = 'GLOBAL' OR t.id_planta IS NULL OR t.id_planta = current_site_scope())
          AND t.estado_capa = 'CERRADO'
          AND t.validacion_post_ok = TRUE
          AND t.rca_embedding IS NOT NULL
          AND (p_tipo_activo IS NULL OR t.tipo_activo_snapshot = p_tipo_activo)
    ),
    ranked AS (
        SELECT
            p.*,
            ROW_NUMBER() OVER (ORDER BY p.vec_dist ASC) AS r_vec,
            ROW_NUMBER() OVER (ORDER BY p.lex_raw DESC) AS r_lex,
            MAX(CASE WHEN p.auth_tier <= 3 THEN p.cos_sim ELSE 0.0 END) OVER () AS top_primary_cos
        FROM pool p
    )
    SELECT
        r.src_scope,
        r.auth_tier,
        r.cit_ref,
        r.title,
        r.txt,
        ROUND(r.cos_sim::numeric, 4)::double precision AS similitud_coseno,
        ROUND((r.tier_w * ((1.0 / (60.0 + r.r_vec)) + (CASE WHEN r.lex_raw > 0 THEN 1.0 / (60.0 + r.r_lex) ELSE 0.0 END)))::numeric, 6)::double precision AS rrf_score,
        (COALESCE(r.top_primary_cos, 0.0) < p_gap_threshold) AS is_knowledge_gap
    FROM ranked r
    ORDER BY r.auth_tier ASC, rrf_score DESC
    LIMIT p_limit;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. CIERRE ESTRUCTURADO DE TICKETS CAPA (4 CAMPOS) + AI QUALITY GATEKEEPER
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cat_componentes_esd (
    id_componente  VARCHAR(64) PRIMARY KEY,
    tipo_activo    VARCHAR(40) NOT NULL,
    codigo         VARCHAR(48) NOT NULL,
    nombre_visible VARCHAR(120) NOT NULL,
    activo         BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (tipo_activo, codigo)
);

INSERT INTO public.cat_componentes_esd (id_componente, tipo_activo, codigo, nombre_visible) VALUES
('CMP-PUL-01', 'PULSERA', 'BANDA_CONDUCTIVA', 'Banda textil conductiva'),
('CMP-PUL-02', 'PULSERA', 'CABLE_ESPIRAL', 'Cable espiral con resistor 1 MΩ'),
('CMP-PUL-03', 'PULSERA', 'BROCHE_SNAP', 'Broche snap / conector banana'),
('CMP-TAP-01', 'TAPETE', 'SUPERFICIE_DISIPATIVA', 'Capa superior disipativa del tapete'),
('CMP-TAP-02', 'TAPETE', 'CABLE_TIERRA_TAPETE', 'Cable de puesta a tierra (RtG)'),
('CMP-TAP-03', 'TAPETE', 'PUNTO_TIERRA_COMUN', 'Punto común de tierra (CPG)'),
('CMP-ION-01', 'IONIZADOR', 'EMISOR_TUNGSTENO', 'Agujas / emisores de tungsteno'),
('CMP-ION-02', 'IONIZADOR', 'FILTRO_VENTILADOR', 'Filtro de aire / ventilador'),
('CMP-ION-03', 'IONIZADOR', 'FUENTE_ALTO_VOLTAJE', 'Fuente de alto voltaje / tarjeta balance'),
('CMP-CAR-01', 'CARRITO', 'RUEDAS_CONDUCTIVAS', 'Ruedas / rodajas conductivas'),
('CMP-CAR-02', 'CARRITO', 'CADENA_ARRASTRE', 'Cadena de arrastre a piso'),
('CMP-CAU-01', 'CAUTIN', 'PUNTA_SOLDADORA', 'Punta soldadora / cartucho calefactor'),
('CMP-CAU-02', 'CAUTIN', 'CONTINUIDAD_TIERRA_AC', 'Línea de tierra física AC / resistencia punta-tierra'),
('CMP-MES-01', 'MESA_EPA', 'ESTRUCTURA_TIERRA', 'Chasis metálico y bus de tierra'),
('CMP-MES-02', 'MESA_EPA', 'MONITOR_CONTINUO', 'Monitor continuo dual de estación'),
('CMP-PIS-01', 'PISO_CONDUCTIVO', 'LOSA_RESINA_ESD', 'Superficie conductiva / cera disipativa'),
('CMP-PIS-02', 'PISO_CONDUCTIVO', 'CINTA_COBRE_TIERRA', 'Cinta de cobre de drenaje a tierra'),
('CMP-LUP-01', 'LUPA', 'LENTE_ANTISTATICO', 'Lente / carcasa disipativa'),
('CMP-LUP-02', 'LUPA', 'BRAZO_TIERRA', 'Brazo articulado y referencia a tierra'),
('CMP-STE-01', 'STENCIL', 'MARCO_ALUMINIO', 'Marco metálico / malla de tensión'),
('CMP-STE-02', 'STENCIL', 'RACK_ALMACEN_ESD', 'Ranura conductiva de rack de stencils')
ON CONFLICT (tipo_activo, codigo) DO NOTHING;

ALTER TABLE public.db_tickets
    ADD COLUMN IF NOT EXISTS causa_raiz_categoria   VARCHAR(32),
    ADD COLUMN IF NOT EXISTS componente_afectado    VARCHAR(64),
    ADD COLUMN IF NOT EXISTS accion_correctiva_tipo VARCHAR(32),
    ADD COLUMN IF NOT EXISTS lectura_post_mantisa   DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS lectura_post_exponente SMALLINT,
    ADD COLUMN IF NOT EXISTS lectura_post_texto     VARCHAR(64),
    ADD COLUMN IF NOT EXISTS ai_quality_score       SMALLINT,
    ADD COLUMN IF NOT EXISTS ai_assisted_draft      BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_tickets_causa_raiz_cat') THEN
        ALTER TABLE public.db_tickets
            ADD CONSTRAINT chk_tickets_causa_raiz_cat
            CHECK (causa_raiz_categoria IS NULL OR causa_raiz_categoria IN (
                'DESGASTE_NATURAL', 'CONEXION_TIERRA', 'CONTAMINACION_LIMPIEZA',
                'DANO_FISICO', 'DESCALIBRACION', 'FALLA_COMPONENTE'
            ));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_tickets_accion_tipo') THEN
        ALTER TABLE public.db_tickets
            ADD CONSTRAINT chk_tickets_accion_tipo
            CHECK (accion_correctiva_tipo IS NULL OR accion_correctiva_tipo IN (
                'LIMPIEZA', 'REEMPLAZO_PIEZA', 'REAJUSTE', 'RECALIBRACION', 'BAJA_ACTIVO'
            ));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_tickets_ai_quality_score') THEN
        ALTER TABLE public.db_tickets
            ADD CONSTRAINT chk_tickets_ai_quality_score
            CHECK (ai_quality_score IS NULL OR (ai_quality_score BETWEEN 0 AND 100));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tickets_componente_causa
    ON public.db_tickets (tenant_id, id_activo, componente_afectado, causa_raiz_categoria)
    WHERE estado_capa = 'CERRADO';

-- -----------------------------------------------------------------------------
-- 4. HOJA DE VIDA DEL ACTIVO (RUL / MTBF) Y ÓRDENES PREVENTIVAS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.db_asset_lifecycle_metrics (
    tenant_id              VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta              VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    id_activo              VARCHAR(64) NOT NULL REFERENCES db_activos(id_activo) ON DELETE CASCADE,
    total_auditorias       INTEGER NOT NULL DEFAULT 0,
    total_fallas_capa      INTEGER NOT NULL DEFAULT 0,
    mtbf_dias              NUMERIC(10,2),
    rul_dias_estimados     NUMERIC(10,2),
    componente_critico_top VARCHAR(64),
    tasa_deriva_log10_dia  DOUBLE PRECISION NOT NULL DEFAULT 0,
    riesgo_vida_util       VARCHAR(24) NOT NULL DEFAULT 'OPTIMO'
                           CHECK (riesgo_vida_util IN ('OPTIMO', 'VIGILANCIA', 'PREVENTIVO_PROXIMO', 'REEMPLAZO_INMINENTE')),
    calculado_en           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id_activo)
);

CREATE TABLE IF NOT EXISTS public.db_ordenes_preventivas (
    id_orden            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id           VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta           VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    id_activo           VARCHAR(64) NOT NULL REFERENCES db_activos(id_activo) ON DELETE CASCADE,
    componente_objetivo VARCHAR(64),
    motivo_predictivo   TEXT NOT NULL,
    fecha_programada    TIMESTAMPTZ NOT NULL,
    estado              VARCHAR(24) NOT NULL DEFAULT 'PROGRAMADA'
                        CHECK (estado IN ('PROGRAMADA', 'EN_PROGRESO', 'COMPLETADA', 'CANCELADA')),
    idempotency_key     VARCHAR(120) NOT NULL UNIQUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.db_asset_lifecycle_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.db_asset_lifecycle_metrics FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_site_isolation_lifecycle ON public.db_asset_lifecycle_metrics;
CREATE POLICY tenant_site_isolation_lifecycle ON public.db_asset_lifecycle_metrics
    USING (tenant_id = current_tenant_id() AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope()))
    WITH CHECK (tenant_id = current_tenant_id() AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope()));

ALTER TABLE public.db_ordenes_preventivas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.db_ordenes_preventivas FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_site_isolation_preventivas ON public.db_ordenes_preventivas;
CREATE POLICY tenant_site_isolation_preventivas ON public.db_ordenes_preventivas
    USING (tenant_id = current_tenant_id() AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope()))
    WITH CHECK (tenant_id = current_tenant_id() AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope()));

-- -----------------------------------------------------------------------------
-- 5. RADAR COMERCIAL B2B DUAL (HARDWARE vs. CONSULTORÍA) — ZERO-PII CONTROL PLANE
-- -----------------------------------------------------------------------------
ALTER TABLE saas_analytics.telemetria_global_anonimizada
    ADD COLUMN IF NOT EXISTS motor_comercial VARCHAR(28) NOT NULL DEFAULT 'HARDWARE_PRODUCTS';

DO $$
DECLARE
    v_conname TEXT;
BEGIN
    FOR v_conname IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'saas_analytics'
          AND t.relname = 'telemetria_global_anonimizada'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%tipo_senal%'
    LOOP
        EXECUTE format('ALTER TABLE saas_analytics.telemetria_global_anonimizada DROP CONSTRAINT %I', v_conname);
    END LOOP;

    ALTER TABLE saas_analytics.telemetria_global_anonimizada
        ADD CONSTRAINT chk_telemetria_tipo_senal_v4
        CHECK (tipo_senal IN (
            'CAPA_CLUSTER', 'PREDICTIVE_DRIFT', 'KNOWLEDGE_GAP',
            'ASSET_LOST_TRIAJE', 'COMPONENT_WEAR_SPIKE'
        ));

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_telemetria_motor_comercial') THEN
        ALTER TABLE saas_analytics.telemetria_global_anonimizada
            ADD CONSTRAINT chk_telemetria_motor_comercial
            CHECK (motor_comercial IN ('HARDWARE_PRODUCTS', 'CONSULTING_SERVICES'));
    END IF;
END $$;
