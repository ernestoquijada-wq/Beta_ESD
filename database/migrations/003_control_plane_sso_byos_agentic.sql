-- =============================================================================
-- MIGRACIÓN 003: CONTROL PLANE vs TENANT PLANE, SSO/SCIM/BREAK-GLASS,
-- BYOS/DB DEDICADA, SEMANTIC CACHE, RADAR CS Y CAPTURA DE LEADS B2B
-- Proyecto: ESD Control SaaS (Enterprise 3-Plane Architecture)
-- Prerrequisito: Migraciones 001 y 002
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS saas_control;

-- -----------------------------------------------------------------------------
-- 1. FUNCIONES DE CONTEXTO MULTINIVEL (JWT VERIFICADO -> POSTGRESQL)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION current_site_scope() RETURNS VARCHAR AS $$
    SELECT COALESCE(NULLIF(current_setting('app.current_site_scope', true), ''), 'GLOBAL');
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION current_plane_mode() RETURNS VARCHAR AS $$
    SELECT COALESCE(NULLIF(current_setting('app.current_plane', true), ''), 'TENANT');
$$ LANGUAGE sql STABLE;

-- -----------------------------------------------------------------------------
-- 2. JERARQUÍA CORPORATIVA: ORGANIZACIÓN -> TENANT -> SITE (CONTROL PLANE)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.organizaciones (
    org_id               VARCHAR(64) PRIMARY KEY,
    razon_social         VARCHAR(200) NOT NULL,
    industria_vertical   VARCHAR(64) NOT NULL DEFAULT 'MANUFACTURA_ELECTRONICA',
    region_macro         VARCHAR(32) NOT NULL DEFAULT 'LATAM_NORTE',
    account_manager      VARCHAR(180),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE cat_clientes
    ADD COLUMN IF NOT EXISTS org_id VARCHAR(64) REFERENCES saas_control.organizaciones(org_id),
    ADD COLUMN IF NOT EXISTS estado_suscripcion VARCHAR(24) NOT NULL DEFAULT 'ACTIVO',
    ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS max_sites_permitidos INTEGER NOT NULL DEFAULT 5,
    ADD COLUMN IF NOT EXISTS max_usuarios_permitidos INTEGER NOT NULL DEFAULT 100;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_clientes_estado_suscripcion') THEN
        ALTER TABLE cat_clientes
            ADD CONSTRAINT chk_clientes_estado_suscripcion
            CHECK (estado_suscripcion IN ('TRIAL', 'ACTIVO', 'SUSPENDIDO', 'CANCELADO'));
    END IF;
END $$;

-- Entitlements Contractuales (solo editables por SaaS Owner en Control Plane)
CREATE TABLE IF NOT EXISTS saas_control.tenant_entitlements (
    tenant_id             VARCHAR(64) PRIMARY KEY REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    plan_codigo           VARCHAR(40) NOT NULL DEFAULT 'ENTERPRISE_AI',
    modules_entitled      JSONB NOT NULL DEFAULT '{
        "dashboard": true, "kiosco": true, "estructura": true,
        "calidad": true, "capa": true, "datahub": true,
        "copiloto_ia": true, "predictive_log10": true, "cad_2d": true
    }'::jsonb,
    ai_monthly_quota      INTEGER NOT NULL DEFAULT 10000,
    updated_by_superadmin VARCHAR(180) NOT NULL DEFAULT 'control-plane@esd-saas.internal',
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE cat_plantas
    ADD COLUMN IF NOT EXISTS codigo_site VARCHAR(32),
    ADD COLUMN IF NOT EXISTS timezone_iana VARCHAR(64) NOT NULL DEFAULT 'America/Mexico_City',
    ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;

-- -----------------------------------------------------------------------------
-- 3. AISLAMIENTO RLS MULTINIVEL (TENANT_ID + SITE_ID) EN ENTIDADES OPERATIVAS
-- -----------------------------------------------------------------------------
ALTER TABLE db_activos
    ADD COLUMN IF NOT EXISTS id_planta VARCHAR(64) REFERENCES cat_plantas(id_planta);

ALTER TABLE db_auditorias
    ADD COLUMN IF NOT EXISTS id_planta VARCHAR(64) REFERENCES cat_plantas(id_planta);

ALTER TABLE db_tickets
    ADD COLUMN IF NOT EXISTS id_planta VARCHAR(64) REFERENCES cat_plantas(id_planta);

DROP POLICY IF EXISTS tenant_isolation_activos ON db_activos;
DROP POLICY IF EXISTS tenant_site_isolation_activos ON db_activos;
CREATE POLICY tenant_site_isolation_activos ON db_activos
    USING (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta IS NULL OR id_planta = current_site_scope())
    )
    WITH CHECK (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta IS NULL OR id_planta = current_site_scope())
    );

DROP POLICY IF EXISTS tenant_isolation_auditorias ON db_auditorias;
DROP POLICY IF EXISTS tenant_site_isolation_auditorias ON db_auditorias;
CREATE POLICY tenant_site_isolation_auditorias ON db_auditorias
    USING (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta IS NULL OR id_planta = current_site_scope())
    )
    WITH CHECK (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta IS NULL OR id_planta = current_site_scope())
    );

DROP POLICY IF EXISTS tenant_isolation_tickets ON db_tickets;
DROP POLICY IF EXISTS tenant_site_isolation_tickets ON db_tickets;
CREATE POLICY tenant_site_isolation_tickets ON db_tickets
    USING (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta IS NULL OR id_planta = current_site_scope())
    )
    WITH CHECK (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta IS NULL OR id_planta = current_site_scope())
    );

-- -----------------------------------------------------------------------------
-- 4. RAG V2 POR SITE + RRF PURO + SEMANTIC CACHE (AISLADO POR TENANT Y SITE)
-- -----------------------------------------------------------------------------
ALTER TABLE ai_knowledge_chunks
    ADD COLUMN IF NOT EXISTS id_planta VARCHAR(64) REFERENCES cat_plantas(id_planta) ON DELETE CASCADE;

DROP POLICY IF EXISTS rag_read_policy ON ai_knowledge_chunks;
DROP POLICY IF EXISTS rag_read_hierarchical_policy ON ai_knowledge_chunks;
CREATE POLICY rag_read_hierarchical_policy ON ai_knowledge_chunks
    FOR SELECT USING (
        (scope = 'GLOBAL_STANDARD' AND tenant_id IS NULL)
        OR (
            scope = 'TENANT_SOP'
            AND tenant_id = current_tenant_id()
            AND (id_planta IS NULL OR current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
        )
    );

CREATE TABLE IF NOT EXISTS ai_semantic_cache (
    id_cache            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id           VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta_scope     VARCHAR(64) NOT NULL DEFAULT 'GLOBAL',
    prompt_embedding    HALFVEC(768) NOT NULL,
    prompt_normalized   TEXT NOT NULL,
    structured_response JSONB NOT NULL,
    citations_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
    hit_count           INTEGER NOT NULL DEFAULT 1,
    expires_at          TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sem_cache_hnsw
    ON ai_semantic_cache USING hnsw (prompt_embedding halfvec_cosine_ops);

ALTER TABLE ai_semantic_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_semantic_cache FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_sem_cache ON ai_semantic_cache;
CREATE POLICY tenant_isolation_sem_cache ON ai_semantic_cache
    USING (tenant_id = current_tenant_id() AND id_planta_scope = current_site_scope())
    WITH CHECK (tenant_id = current_tenant_id() AND id_planta_scope = current_site_scope());

-- Búsqueda RRF (Reciprocal Rank Fusion) combinando ranking vectorial y léxico
CREATE OR REPLACE FUNCTION search_rag_rrf(
    p_query_text    TEXT,
    p_query_vec     HALFVEC(768),
    p_tipo_activo   VARCHAR DEFAULT NULL,
    p_limit         INTEGER DEFAULT 5,
    p_gap_threshold DOUBLE PRECISION DEFAULT 0.68
)
RETURNS TABLE (
    source_scope     VARCHAR,
    priority_tier    SMALLINT,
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
            k.priority_tier,
            (k.source_doc_id || ' §' || k.section_ref)::varchar AS cit_ref,
            k.doc_title::varchar AS title,
            k.chunk_text AS txt,
            (1.0 - (k.embedding <=> p_query_vec))::double precision AS cos_sim,
            k.embedding <=> p_query_vec AS vec_dist,
            CASE WHEN COALESCE(TRIM(p_query_text), '') <> ''
                 THEN ts_rank_cd(k.search_tsv, websearch_to_tsquery('spanish', p_query_text))
                 ELSE 0.0 END AS lex_raw,
            CASE WHEN k.priority_tier = 1 THEN 1.25 ELSE 1.00 END AS tier_w
        FROM ai_knowledge_chunks k
        WHERE k.activo = TRUE
          AND (
              (k.scope = 'GLOBAL_STANDARD' AND k.tenant_id IS NULL)
              OR (k.scope = 'TENANT_SOP' AND k.tenant_id = current_tenant_id()
                  AND (k.id_planta IS NULL OR current_site_scope() = 'GLOBAL' OR k.id_planta = current_site_scope()))
          )
          AND (p_tipo_activo IS NULL OR k.tipo_activo_aplicable IS NULL OR k.tipo_activo_aplicable = p_tipo_activo)
        UNION ALL
        SELECT
            t.id_ticket::text AS item_id,
            'VALIDATED_CAPA'::varchar AS src_scope,
            3::smallint AS priority_tier,
            ('Ticket ' || t.id_ticket)::varchar AS cit_ref,
            ('RCA Validado · ' || t.tipo_activo_snapshot)::varchar AS title,
            ('Síntoma: ' || COALESCE(t.sintoma_notas, '') || ' | Causa Raíz: ' || COALESCE(t.causa_raiz, '') || ' | Solución: ' || COALESCE(t.acciones_correctivas, '')) AS txt,
            (1.0 - (t.rca_embedding <=> p_query_vec))::double precision AS cos_sim,
            t.rca_embedding <=> p_query_vec AS vec_dist,
            CASE WHEN COALESCE(TRIM(p_query_text), '') <> ''
                 THEN ts_rank_cd(t.search_tsv, websearch_to_tsquery('spanish', p_query_text))
                 ELSE 0.0 END AS lex_raw,
            0.85::double precision AS tier_w
        FROM db_tickets t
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
            MAX(p.cos_sim) OVER () AS top_cos
        FROM pool p
    )
    SELECT
        r.src_scope,
        r.priority_tier,
        r.cit_ref,
        r.title,
        r.txt,
        ROUND(r.cos_sim::numeric, 4)::double precision AS similitud_coseno,
        ROUND((r.tier_w * ((1.0 / (60.0 + r.r_vec)) + (CASE WHEN r.lex_raw > 0 THEN 1.0 / (60.0 + r.r_lex) ELSE 0.0 END)))::numeric, 6)::double precision AS rrf_score,
        (COALESCE(r.top_cos, 0.0) < p_gap_threshold) AS is_knowledge_gap
    FROM ranked r
    ORDER BY rrf_score DESC
    LIMIT p_limit;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. FEDERACIÓN SSO / AD / SCIM / BREAK-GLASS / BYOS / DB DEDICADA
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.sso_connections (
    id_sso                  VARCHAR(64) PRIMARY KEY,
    org_id                  VARCHAR(64) NOT NULL REFERENCES saas_control.organizaciones(org_id) ON DELETE CASCADE,
    tenant_id               VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    dominio_verificado      VARCHAR(120) NOT NULL UNIQUE,
    idp_type                VARCHAR(32) NOT NULL CHECK (idp_type IN (
                                'MICROSOFT_ENTRA_OIDC', 'MICROSOFT_ENTRA_SAML',
                                'GOOGLE_WORKSPACE_OIDC', 'OKTA_SAML', 'GENERIC_OIDC'
                            )),
    issuer_url              TEXT NOT NULL,
    metadata_kms_secret_arn TEXT NOT NULL,
    scim_enabled            BOOLEAN NOT NULL DEFAULT FALSE,
    scim_token_hash         CHAR(64),
    enforce_sso_only        BOOLEAN NOT NULL DEFAULT TRUE,
    activo                  BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sso_group_mappings (
    id_mapping           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id            VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_sso               VARCHAR(64) NOT NULL REFERENCES saas_control.sso_connections(id_sso) ON DELETE CASCADE,
    external_group_id    VARCHAR(180) NOT NULL,
    external_group_label VARCHAR(180) NOT NULL,
    mapped_role          VARCHAR(32) NOT NULL CHECK (mapped_role IN (
                             'CLIENT_ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR'
                         )),
    mapped_site_id       VARCHAR(64) NOT NULL DEFAULT 'GLOBAL',
    precedence_order     SMALLINT NOT NULL DEFAULT 100,
    activo               BOOLEAN NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, id_sso, external_group_id)
);

ALTER TABLE sso_group_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE sso_group_mappings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_sso_mappings ON sso_group_mappings;
CREATE POLICY tenant_isolation_sso_mappings ON sso_group_mappings
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());

ALTER TABLE seguridad_usuarios
    ADD COLUMN IF NOT EXISTS tokens_revoked_before TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS scim_external_id VARCHAR(128);

CREATE TABLE IF NOT EXISTS saas_control.tenant_storage_configs (
    tenant_id                VARCHAR(64) PRIMARY KEY REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    storage_provider         VARCHAR(32) NOT NULL DEFAULT 'MANAGED_S3_KMS'
                             CHECK (storage_provider IN ('MANAGED_S3_KMS', 'BYOS_GOOGLE_DRIVE', 'BYOS_MS_SHAREPOINT')),
    kms_key_arn              TEXT,
    external_drive_root_id   VARCHAR(220),
    oauth_secret_arn         TEXT,
    enforce_sha256_integrity BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_control.tenant_routing_profiles (
    tenant_id           VARCHAR(64) PRIMARY KEY REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    isolation_tier      VARCHAR(28) NOT NULL DEFAULT 'SHARED_AURORA_RLS'
                        CHECK (isolation_tier IN ('SHARED_AURORA_RLS', 'DEDICATED_RDS_CLUSTER')),
    db_cluster_endpoint VARCHAR(240) NOT NULL DEFAULT 'PRIMARY_MULTITENANT_POOL',
    kms_db_key_arn      TEXT,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_control.break_glass_accounts (
    id_break_glass      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id           VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    recovery_email      VARCHAR(180) NOT NULL,
    totp_secret_kms_arn TEXT NOT NULL,
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    ultimo_uso_at       TIMESTAMPTZ,
    bloqueado_hasta     TIMESTAMPTZ,
    UNIQUE (tenant_id, recovery_email)
);

CREATE TABLE IF NOT EXISTS saas_control.audit_trail_control_plane (
    id_evento            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fecha_evento         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actor_saas_email     VARCHAR(180) NOT NULL,
    actor_plane_role     VARCHAR(32) NOT NULL,
    org_id_afectada      VARCHAR(64),
    tenant_id_afectado   VARCHAR(64),
    categoria            VARCHAR(40) NOT NULL CHECK (categoria IN (
                             'ENTITLEMENT_CHANGE', 'SSO_CONFIG', 'BREAK_GLASS_ACCESS',
                             'SUPPORT_IMPERSONATION', 'CRYPTO_DELETION', 'CATALOG_B2B_EDIT'
                         )),
    ticket_justificacion VARCHAR(64),
    detalle_json         JSONB NOT NULL,
    prev_event_hash      CHAR(64),
    event_hash           CHAR(64) NOT NULL
);

-- -----------------------------------------------------------------------------
-- 6. MOTOR COMERCIAL B2B: CATÁLOGO AMPLIADO, RADAR CS Y CAPTURA DE LEADS IN-APP
-- -----------------------------------------------------------------------------
ALTER TABLE saas_catalog.catalogo_soluciones_b2b
    ADD COLUMN IF NOT EXISTS resumen_tecnico TEXT,
    ADD COLUMN IF NOT EXISTS precio_referencia_usd NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS embedding_content_hash CHAR(64);

CREATE TABLE IF NOT EXISTS saas_control.radar_salud_tenants (
    id_radar               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    org_id                 VARCHAR(64) NOT NULL REFERENCES saas_control.organizaciones(org_id),
    tenant_id              VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta              VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    periodo_corte          DATE NOT NULL DEFAULT CURRENT_DATE,
    total_activos          INTEGER NOT NULL DEFAULT 0,
    tasa_rechazo_30d_pct   NUMERIC(5,2) NOT NULL DEFAULT 0,
    tickets_capa_abiertos  INTEGER NOT NULL DEFAULT 0,
    tickets_reincidentes   INTEGER NOT NULL DEFAULT 0,
    activos_deriva_critica INTEGER NOT NULL DEFAULT 0,
    copilot_gaps_30d       INTEGER NOT NULL DEFAULT 0,
    health_score           SMALLINT NOT NULL CHECK (health_score BETWEEN 0 AND 100),
    sintoma_dominante      VARCHAR(160),
    actualizado_en         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, id_planta, periodo_corte)
);

CREATE TABLE IF NOT EXISTS saas_control.solicitudes_comerciales_b2b (
    id_solicitud          VARCHAR(64) PRIMARY KEY,
    org_id                VARCHAR(64) NOT NULL REFERENCES saas_control.organizaciones(org_id),
    tenant_id             VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta             VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    id_solucion           VARCHAR(64) NOT NULL REFERENCES saas_catalog.catalogo_soluciones_b2b(id_solucion),
    origen_disparo        VARCHAR(24) NOT NULL CHECK (origen_disparo IN ('COPILOTO_IA', 'TICKET_CAPA', 'DASHBOARD_ALERT')),
    solicitante_email     VARCHAR(180) NOT NULL,
    id_activo_origen      VARCHAR(64),
    id_ticket_origen      VARCHAR(64),
    contexto_tecnico_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    notas_usuario         TEXT,
    estado_crm            VARCHAR(28) NOT NULL DEFAULT 'NUEVA'
                          CHECK (estado_crm IN ('NUEVA', 'ASIGNADA_INGENIERIA', 'COTIZACION_ENVIADA', 'CERRADA_GANADA', 'DESCARTADA')),
    asignado_a_saas_user  VARCHAR(180),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE saas_control.solicitudes_comerciales_b2b ENABLE ROW LEVEL SECURITY;
ALTER TABLE saas_control.solicitudes_comerciales_b2b FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lead_tenant_self_policy ON saas_control.solicitudes_comerciales_b2b;
CREATE POLICY lead_tenant_self_policy ON saas_control.solicitudes_comerciales_b2b
    FOR ALL
    USING (
        current_plane_mode() = 'CONTROL'
        OR (tenant_id = current_tenant_id() AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope()))
    )
    WITH CHECK (
        current_plane_mode() = 'CONTROL'
        OR (tenant_id = current_tenant_id() AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope()))
    );

-- Revocar acceso directo del rol de clientes sobre esquemas privilegiados
REVOKE ALL ON SCHEMA saas_control FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA saas_control FROM PUBLIC;
