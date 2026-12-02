-- ============================================================================
-- 🏛️ MIGRACIÓN 011 — OLA 5: ORQUESTACIÓN ENTERPRISE, RBAC DEPARTAMENTAL,
--    IA MULTI-MODELO + BYOM, JERARQUÍA DINÁMICA, HELPDESK SLA, BI CANVAS Y CMS
-- ============================================================================
-- Cubre los 8 pilares de la Ola 5 + los 3 ajustes estratégicos aprobados:
--   1. Control Plane RBAC Departamental + Pods Regionales + JIT 24h Auditado
--   2. Registro Dinámico Multi-Modelo (`ai_model_registry`) + BYOM Cliente
--   3. Jerarquía Organizacional Dinámica (`org_hierarchy_nodes`) + Secuencias por Sede
--   4. Turnos Enriquecidos con Directorio de Contacto (WhatsApp / Correo / Ext.)
--   5. Mesa de Ayuda SaaS + SLAs Configurables + Formularios Dinámicos (`JSONB`)
--   6. Copiloto Dual (`PRODUCT_DOCS`) + Telemetría Fricción UX (`Zero-PII`)
--   7. Enchufe estructural `standard_pack_code = 'ANSI_ESD_S2020'` (LPA-Ready)
--   8. Enterprise CMS Visual (`DRAFT/PUBLISHED/ROLLBACK`) + Precios Dinámicos
--   9. Self-Service BI Canvas (`bi_custom_dashboards`, `internal_bi_dashboards`)
--      + BI Read-Only Connector Tokens (`tenant_bi_readonly_tokens`)
-- Todas las tablas del Tenant Plane llevan ENABLE + FORCE ROW LEVEL SECURITY.
-- ============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS saas_control;
CREATE SCHEMA IF NOT EXISTS saas_analytics;

-- ----------------------------------------------------------------------------
-- 1. PODS REGIONALES, STAFF SAAS DEPARTAMENTAL Y ACCESO JIT TEMPORAL (24H)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.regional_pods (
    pod_code            VARCHAR(32) PRIMARY KEY,
    nombre              VARCHAR(120) NOT NULL,
    timezone_default    VARCHAR(64) NOT NULL DEFAULT 'America/Mexico_City',
    idiomas             TEXT[] NOT NULL DEFAULT ARRAY['es'],
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO saas_control.regional_pods (pod_code, nombre, timezone_default, idiomas)
VALUES
    ('MX-NORTE', 'México Norte (Monterrey / Tijuana / Juárez)', 'America/Monterrey', ARRAY['es','en']),
    ('MX-BAJIO', 'México Occidente & Bajío (GDL / QRO / SLP)', 'America/Mexico_City', ARRAY['es','en']),
    ('LATAM',    'Latinoamérica Sur & Centroamérica', 'America/Bogota', ARRAY['es','pt']),
    ('NA-EU',    'Norteamérica & Europa Enterprise', 'America/Chicago', ARRAY['en','de','fr'])
ON CONFLICT (pod_code) DO NOTHING;

ALTER TABLE public.cat_clientes
    ADD COLUMN IF NOT EXISTS regional_pod_code VARCHAR(32) REFERENCES saas_control.regional_pods(pod_code) DEFAULT 'MX-BAJIO',
    ADD COLUMN IF NOT EXISTS hierarchy_level_labels JSONB NOT NULL DEFAULT '["Planta","Área EPA","Línea","Estación"]'::jsonb;

CREATE TABLE IF NOT EXISTS saas_control.saas_staff_members (
    staff_id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email               VARCHAR(180) NOT NULL UNIQUE,
    nombre_completo     VARCHAR(160) NOT NULL,
    saas_role           VARCHAR(32) NOT NULL CHECK (saas_role IN (
                            'SAAS_OWNER',
                            'SAAS_SALES_B2B',
                            'SAAS_MARKETING_GROWTH',
                            'SAAS_SUPPORT_L1',
                            'SAAS_SUPPORT_L2',
                            'SAAS_PRODUCT_ANALYST'
                        )),
    assigned_pods       TEXT[] NOT NULL DEFAULT ARRAY['MX-NORTE','MX-BAJIO'],
    mfa_enforced        BOOLEAN NOT NULL DEFAULT TRUE,
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_control.tenant_support_jit_grants (
    grant_id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id           VARCHAR(64) NOT NULL REFERENCES public.cat_clientes(tenant_id) ON DELETE CASCADE,
    id_ticket_soporte   UUID,
    granted_by_email    VARCHAR(180) NOT NULL,
    allowed_pod_code    VARCHAR(32) NOT NULL REFERENCES saas_control.regional_pods(pod_code),
    assigned_staff_id   UUID REFERENCES saas_control.saas_staff_members(staff_id),
    access_scope        VARCHAR(24) NOT NULL DEFAULT 'CONFIG_ASSIST'
                        CHECK (access_scope IN ('READ_ONLY_DIAG', 'CONFIG_ASSIST')),
    token_hash_sha256   CHAR(64) NOT NULL UNIQUE,
    reason              TEXT NOT NULL,
    expires_at_utc      TIMESTAMPTZ NOT NULL,
    revoked_at_utc      TIMESTAMPTZ,
    revoked_by_email    VARCHAR(180),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_jit_max_24h CHECK (expires_at_utc <= created_at + INTERVAL '24 hours')
);

CREATE TABLE IF NOT EXISTS saas_control.support_jit_audit_log (
    audit_id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    grant_id            UUID NOT NULL REFERENCES saas_control.tenant_support_jit_grants(grant_id),
    tenant_id           VARCHAR(64) NOT NULL,
    staff_email         VARCHAR(180) NOT NULL,
    action_type         VARCHAR(64) NOT NULL,
    target_resource     VARCHAR(160),
    diff_summary_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
    recorded_at_utc     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. ORQUESTACIÓN IA EN 2 CAPAS: REGISTRO DINÁMICO MULTI-MODELO + BYOM
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.ai_model_registry (
    registry_id             VARCHAR(64) PRIMARY KEY,
    provider_type           VARCHAR(32) NOT NULL CHECK (provider_type IN (
                                'GOOGLE_GEMINI',
                                'OPENAI',
                                'ANTHROPIC',
                                'AZURE_OPENAI',
                                'AWS_BEDROCK',
                                'OPENAI_COMPATIBLE'
                            )),
    model_id                VARCHAR(140) NOT NULL,
    display_name            VARCHAR(140) NOT NULL,
    task_tier               VARCHAR(24) NOT NULL CHECK (task_tier IN (
                                'LIGHT_GATEKEEPER',
                                'DEEP_REASONING',
                                'EMBEDDING'
                            )),
    endpoint_base_url       TEXT,
    max_context_tokens      INTEGER NOT NULL DEFAULT 128000,
    cost_tier_label         VARCHAR(24) NOT NULL DEFAULT 'STANDARD',
    activo                  BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by              VARCHAR(180) NOT NULL,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_control.ai_platform_policies (
    plan_codigo                 VARCHAR(40) PRIMARY KEY,
    light_model_registry_id     VARCHAR(64) REFERENCES saas_control.ai_model_registry(registry_id) ON DELETE SET NULL,
    reasoning_model_registry_id VARCHAR(64) REFERENCES saas_control.ai_model_registry(registry_id) ON DELETE SET NULL,
    fallback_registry_ids       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    monthly_token_quota         INTEGER NOT NULL DEFAULT 500000,
    max_output_tokens           INTEGER NOT NULL DEFAULT 1024,
    master_system_prompt        TEXT NOT NULL,
    enable_product_guide        BOOLEAN NOT NULL DEFAULT TRUE,
    enable_industry_bp_n4       BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by                  VARCHAR(180) NOT NULL,
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tenant_ai_governance_policies (
    tenant_id               VARCHAR(64) PRIMARY KEY REFERENCES public.cat_clientes(tenant_id) ON DELETE CASCADE,
    copilot_enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    allowed_roles           TEXT[] NOT NULL DEFAULT ARRAY['CLIENT_ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR'],
    operational_tone        VARCHAR(24) NOT NULL DEFAULT 'TECNICO_AUDITOR'
                            CHECK (operational_tone IN ('TECNICO_AUDITOR', 'OPERATIVO_CONCISO', 'DIDACTICO_PISO')),
    strict_sop_only_mode    BOOLEAN NOT NULL DEFAULT FALSE,
    active_sop_ids          TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    byom_enabled            BOOLEAN NOT NULL DEFAULT FALSE,
    byom_provider_type      VARCHAR(32) CHECK (byom_provider_type IS NULL OR byom_provider_type IN (
                                'GOOGLE_GEMINI', 'OPENAI', 'ANTHROPIC',
                                'AZURE_OPENAI', 'AWS_BEDROCK', 'OPENAI_COMPATIBLE'
                            )),
    byom_endpoint_url       TEXT,
    byom_model_id           VARCHAR(140),
    byom_api_key_encrypted  TEXT,
    updated_by              VARCHAR(180),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.tenant_ai_governance_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_ai_governance_policies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_tenant_ai_gov_isolation ON public.tenant_ai_governance_policies;
CREATE POLICY rls_tenant_ai_gov_isolation ON public.tenant_ai_governance_policies
    USING (tenant_id = current_setting('app.current_tenant_id', true))
    WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- ----------------------------------------------------------------------------
-- 3. JERARQUÍA ORGANIZACIONAL DINÁMICA + SECUENCIAS POR SEDE + STANDARD_PACK
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.org_hierarchy_nodes (
    id_node             VARCHAR(64) PRIMARY KEY,
    tenant_id           VARCHAR(64) NOT NULL REFERENCES public.cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta_root      VARCHAR(64) NOT NULL REFERENCES public.cat_plantas(id_planta) ON DELETE CASCADE,
    parent_node_id      VARCHAR(64) REFERENCES public.org_hierarchy_nodes(id_node) ON DELETE CASCADE,
    depth_level         SMALLINT NOT NULL CHECK (depth_level BETWEEN 1 AND 6),
    level_type_label    VARCHAR(48) NOT NULL,
    node_code           VARCHAR(32) NOT NULL,
    nombre              VARCHAR(140) NOT NULL,
    color_etiqueta      VARCHAR(16) DEFAULT '#1e40af',
    standard_pack_code  VARCHAR(40) NOT NULL DEFAULT 'ANSI_ESD_S2020',
    metadata_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_org_node_code_per_site UNIQUE (tenant_id, id_planta_root, node_code)
);

ALTER TABLE public.org_hierarchy_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_hierarchy_nodes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_org_nodes_isolation ON public.org_hierarchy_nodes;
CREATE POLICY rls_org_nodes_isolation ON public.org_hierarchy_nodes
    USING (
        tenant_id = current_setting('app.current_tenant_id', true)
        AND (
            COALESCE(NULLIF(current_setting('app.current_planta_id', true), ''), 'GLOBAL') = 'GLOBAL'
            OR id_planta_root = current_setting('app.current_planta_id', true)
        )
    )
    WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

CREATE TABLE IF NOT EXISTS public.cat_secuencias_activos_scope (
    id_secuencia        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id           VARCHAR(64) NOT NULL REFERENCES public.cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta           VARCHAR(64) NOT NULL REFERENCES public.cat_plantas(id_planta) ON DELETE CASCADE,
    id_node_scope       VARCHAR(64) REFERENCES public.org_hierarchy_nodes(id_node) ON DELETE CASCADE,
    numbering_mode      VARCHAR(24) NOT NULL DEFAULT 'SEQUENTIAL'
                        CHECK (numbering_mode IN ('SEQUENTIAL', 'ALPHANUM_RANDOM')),
    prefijo             VARCHAR(24) NOT NULL DEFAULT 'ESD-',
    padding_length      SMALLINT NOT NULL DEFAULT 4 CHECK (padding_length BETWEEN 3 AND 8),
    ultimo_consecutivo  INTEGER NOT NULL DEFAULT 0,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_seq_scope_per_site UNIQUE (tenant_id, id_planta, id_node_scope)
);

ALTER TABLE public.cat_secuencias_activos_scope ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cat_secuencias_activos_scope FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_seq_scope_isolation ON public.cat_secuencias_activos_scope;
CREATE POLICY rls_seq_scope_isolation ON public.cat_secuencias_activos_scope
    USING (tenant_id = current_setting('app.current_tenant_id', true))
    WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- Enchufe estructural LPA / Multi-Estándar (Pilar 7)
ALTER TABLE public.db_activos
    ADD COLUMN IF NOT EXISTS id_hierarchy_node  VARCHAR(64) REFERENCES public.org_hierarchy_nodes(id_node) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS standard_pack_code VARCHAR(40) NOT NULL DEFAULT 'ANSI_ESD_S2020';

ALTER TABLE public.cat_formularios
    ADD COLUMN IF NOT EXISTS standard_pack_code VARCHAR(40) NOT NULL DEFAULT 'ANSI_ESD_S2020';

ALTER TABLE public.ai_knowledge_chunks
    ADD COLUMN IF NOT EXISTS standard_pack_code VARCHAR(40) NOT NULL DEFAULT 'ANSI_ESD_S2020';

ALTER TABLE public.db_asset_lifecycle_metrics
    ADD COLUMN IF NOT EXISTS standard_pack_code VARCHAR(40) NOT NULL DEFAULT 'ANSI_ESD_S2020';

-- ----------------------------------------------------------------------------
-- 4. TURNOS ENRIQUECIDOS CON DIRECTORIO DE CONTACTO Y ALCANCE OPERATIVO
-- ----------------------------------------------------------------------------
ALTER TABLE public.cat_turnos_planta
    ADD COLUMN IF NOT EXISTS id_node_scope        VARCHAR(64) REFERENCES public.org_hierarchy_nodes(id_node) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS id_area              VARCHAR(64) REFERENCES public.cat_areas(id_area) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS proyecto_codigo      VARCHAR(64),
    ADD COLUMN IF NOT EXISTS responsable_nombre   VARCHAR(140),
    ADD COLUMN IF NOT EXISTS responsable_email    VARCHAR(180),
    ADD COLUMN IF NOT EXISTS responsable_whatsapp VARCHAR(32),
    ADD COLUMN IF NOT EXISTS responsable_ext      VARCHAR(16);

-- ----------------------------------------------------------------------------
-- 5. MESA DE AYUDA SAAS + SLAs CONFIGURABLES + FORMULARIOS DINÁMICOS (JSONB)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.support_sla_policies (
    sla_id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    plan_codigo                 VARCHAR(40) NOT NULL,
    prioridad                   VARCHAR(16) NOT NULL CHECK (prioridad IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA')),
    first_response_minutes      INTEGER NOT NULL CHECK (first_response_minutes > 0),
    resolution_minutes          INTEGER NOT NULL CHECK (resolution_minutes >= first_response_minutes),
    auto_escalate_l1_to_l2_min  INTEGER NOT NULL CHECK (auto_escalate_l1_to_l2_min > 0),
    activo                      BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by                  VARCHAR(180) NOT NULL,
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_sla_plan_priority UNIQUE (plan_codigo, prioridad)
);

CREATE TABLE IF NOT EXISTS saas_control.support_form_schemas (
    schema_id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    categoria           VARCHAR(32) NOT NULL UNIQUE CHECK (categoria IN (
                            'CONFIGURACION', 'SSO_SEGURIDAD', 'RTLS_HARDWARE',
                            'COPILOTO_IA', 'FACTURACION', 'INCIDENTE_TECNICO'
                        )),
    titulo_formulario   VARCHAR(140) NOT NULL,
    fields_json         JSONB NOT NULL DEFAULT '[]'::jsonb, -- Preguntas dinámicas configurables
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by          VARCHAR(180) NOT NULL,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_control.support_tickets (
    id_ticket               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    folio                   VARCHAR(24) NOT NULL UNIQUE,
    tenant_id               VARCHAR(64) NOT NULL REFERENCES public.cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta               VARCHAR(64),
    regional_pod_code       VARCHAR(32) NOT NULL REFERENCES saas_control.regional_pods(pod_code),
    requester_email         VARCHAR(180) NOT NULL,
    categoria               VARCHAR(32) NOT NULL CHECK (categoria IN (
                                'CONFIGURACION', 'SSO_SEGURIDAD', 'RTLS_HARDWARE',
                                'COPILOTO_IA', 'FACTURACION', 'INCIDENTE_TECNICO'
                            )),
    prioridad               VARCHAR(16) NOT NULL DEFAULT 'MEDIA' CHECK (prioridad IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA')),
    estado                  VARCHAR(24) NOT NULL DEFAULT 'ABIERTO'
                            CHECK (estado IN ('ABIERTO', 'ASIGNADO_L1', 'ESCALADO_L2', 'ESPERANDO_CLIENTE', 'RESUELTO', 'CERRADO')),
    asunto                  VARCHAR(180) NOT NULL,
    descripcion             TEXT NOT NULL,
    form_answers_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
    contexto_tecnico        JSONB NOT NULL DEFAULT '{}'::jsonb,
    assigned_staff_id       UUID REFERENCES saas_control.saas_staff_members(staff_id),
    jit_grant_id            UUID REFERENCES saas_control.tenant_support_jit_grants(grant_id),
    first_response_due_utc  TIMESTAMPTZ,
    first_responded_at_utc  TIMESTAMPTZ,
    sla_resolution_due_utc  TIMESTAMPTZ,
    escalated_l2_at_utc     TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_control.support_ticket_messages (
    id_message          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_ticket           UUID NOT NULL REFERENCES saas_control.support_tickets(id_ticket) ON DELETE CASCADE,
    sender_plane        VARCHAR(12) NOT NULL CHECK (sender_plane IN ('TENANT', 'SAAS_SUPPORT')),
    sender_email        VARCHAR(180) NOT NULL,
    is_internal_note    BOOLEAN NOT NULL DEFAULT FALSE,
    body_text           TEXT NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. COPILOTO DUAL (PRODUCT_DOCS) + TELEMETRÍA FRICCIÓN UX (ZERO-PII)
-- ----------------------------------------------------------------------------
ALTER TABLE public.ai_knowledge_chunks
    DROP CONSTRAINT IF EXISTS ai_knowledge_chunks_scope_check;
ALTER TABLE public.ai_knowledge_chunks
    ADD CONSTRAINT ai_knowledge_chunks_scope_check
    CHECK (scope IN ('TENANT_SOP', 'GLOBAL_STANDARD', 'VALIDATED_CAPA', 'CURATED_INDUSTRY_BP', 'PRODUCT_DOCS'));

CREATE TABLE IF NOT EXISTS saas_analytics.ux_friction_telemetry (
    id_metric               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    periodo_semana          DATE NOT NULL,
    modulo_id               VARCHAR(40) NOT NULL,
    friction_type           VARCHAR(32) NOT NULL CHECK (friction_type IN (
                                'PRODUCT_HOWTO_QUERY',
                                'VALIDATION_BLOCK',
                                'FLOW_ABANDONMENT',
                                'HIGH_LATENCY_UX'
                            )),
    canonical_topic         VARCHAR(160) NOT NULL,
    cluster_hash            CHAR(64) NOT NULL,
    event_count             INTEGER NOT NULL DEFAULT 1,
    distinct_tenants        INTEGER NOT NULL DEFAULT 1,
    avg_time_to_resolve_sec NUMERIC(8,2),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ux_friction_week UNIQUE (periodo_semana, modulo_id, friction_type, cluster_hash)
);

-- ----------------------------------------------------------------------------
-- 7. SELF-SERVICE BI CANVAS (TENANT + INTERNO) Y BI READ-ONLY CONNECTOR TOKEN
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bi_custom_dashboards (
    id_dashboard        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id           VARCHAR(64) NOT NULL REFERENCES public.cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta           VARCHAR(64),
    nombre              VARCHAR(140) NOT NULL,
    descripcion         TEXT,
    owner_email         VARCHAR(180) NOT NULL,
    shared_with_roles   TEXT[] NOT NULL DEFAULT ARRAY['CLIENT_ADMIN','SUPERVISOR'],
    widgets_json        JSONB NOT NULL DEFAULT '[]'::jsonb, -- Gráficas, KPIs, Mapas de Calor matriciales
    filters_json        JSONB NOT NULL DEFAULT '{}'::jsonb,
    standard_pack_code  VARCHAR(40) NOT NULL DEFAULT 'ANSI_ESD_S2020',
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.bi_custom_dashboards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bi_custom_dashboards FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_bi_custom_dashboards_isolation ON public.bi_custom_dashboards;
CREATE POLICY rls_bi_custom_dashboards_isolation ON public.bi_custom_dashboards
    USING (tenant_id = current_setting('app.current_tenant_id', true))
    WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

CREATE TABLE IF NOT EXISTS public.tenant_bi_readonly_tokens (
    token_id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id           VARCHAR(64) NOT NULL REFERENCES public.cat_clientes(tenant_id) ON DELETE CASCADE,
    nombre_conector     VARCHAR(120) NOT NULL,              -- Ej. 'Power BI Planta GDL' / 'Looker Studio QA'
    token_hash_sha256   CHAR(64) NOT NULL UNIQUE,
    token_prefix        VARCHAR(16) NOT NULL,
    allowed_datasets    TEXT[] NOT NULL DEFAULT ARRAY['MASTER_EAV_PIVOT','ASSETS_INVENTORY','CAPA_TICKETS'],
    created_by          VARCHAR(180) NOT NULL,
    expires_at_utc      TIMESTAMPTZ,
    revoked_at_utc      TIMESTAMPTZ,
    last_used_at_utc    TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.tenant_bi_readonly_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_bi_readonly_tokens FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_bi_tokens_isolation ON public.tenant_bi_readonly_tokens;
CREATE POLICY rls_bi_tokens_isolation ON public.tenant_bi_readonly_tokens
    USING (tenant_id = current_setting('app.current_tenant_id', true))
    WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

CREATE TABLE IF NOT EXISTS saas_control.internal_bi_dashboards (
    id_dashboard        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nombre              VARCHAR(140) NOT NULL,
    departamento_scope  VARCHAR(32) NOT NULL CHECK (departamento_scope IN ('EXECUTIVE', 'SALES_B2B', 'HELPDESK_SLA', 'PRODUCT_UX')),
    allowed_saas_roles  TEXT[] NOT NULL DEFAULT ARRAY['SAAS_OWNER'],
    widgets_json        JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by          VARCHAR(180) NOT NULL,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8. ENTERPRISE CMS VISUAL & MOTOR DINÁMICO DE PRECIOS (`DRAFT/PUBLISHED`)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.saas_pricing_plans_catalog (
    plan_codigo             VARCHAR(40) PRIMARY KEY,
    nombre_comercial        VARCHAR(120) NOT NULL,
    tagline                 VARCHAR(220),
    badge_destacado         VARCHAR(40),
    precio_mensual_usd      INTEGER NOT NULL,
    precio_mensual_mxn      INTEGER NOT NULL,
    descuento_anual_pct     SMALLINT NOT NULL DEFAULT 20 CHECK (descuento_anual_pct BETWEEN 0 AND 60),
    trial_days              SMALLINT NOT NULL DEFAULT 14,
    max_sites               INTEGER NOT NULL DEFAULT 1,
    max_assets              INTEGER NOT NULL DEFAULT 150,
    max_users               INTEGER NOT NULL DEFAULT 15,
    max_rtls_gateways       INTEGER NOT NULL DEFAULT 0,
    ai_monthly_tokens       INTEGER NOT NULL DEFAULT 250000,
    modules_entitled_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
    features_bullets_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
    addons_compatible_json  JSONB NOT NULL DEFAULT '[]'::jsonb,
    orden_visual            SMALLINT NOT NULL DEFAULT 10,
    visible_en_landing      BOOLEAN NOT NULL DEFAULT TRUE,
    estado                  VARCHAR(16) NOT NULL DEFAULT 'PUBLISHED' CHECK (estado IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    updated_by              VARCHAR(180) NOT NULL,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saas_control.cms_landing_versions (
    version_id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    version_number          INTEGER NOT NULL,
    slug                    VARCHAR(40) NOT NULL DEFAULT 'home',
    status                  VARCHAR(16) NOT NULL DEFAULT 'DRAFT'
                            CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    label_campana           VARCHAR(140) NOT NULL,
    theme_tokens_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
    blocks_json             JSONB NOT NULL DEFAULT '[]'::jsonb,
    seo_meta_json           JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by              VARCHAR(180) NOT NULL,
    published_by            VARCHAR(180),
    published_at_utc        TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_cms_slug_ver UNIQUE (slug, version_number)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cms_single_published_per_slug
    ON saas_control.cms_landing_versions (slug)
    WHERE status = 'PUBLISHED';

CREATE TABLE IF NOT EXISTS saas_control.cms_media_assets (
    media_id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    file_name               VARCHAR(180) NOT NULL,
    mime_type               VARCHAR(80) NOT NULL,
    public_url              TEXT NOT NULL,
    alt_text                VARCHAR(220),
    uploaded_by             VARCHAR(180) NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
