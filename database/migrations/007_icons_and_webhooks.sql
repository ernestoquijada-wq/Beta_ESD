-- =============================================================================
-- MIGRACIÓN 007: AMPLIACIÓN DE ICONOGRAFÍA (LUPA / STENCIL) Y MOTOR DE
-- WEBHOOKS SALIENTES MULTI-TENANT (PUSH EVENTS + HMAC-SHA256 + RLS)
-- Proyecto: ESD Control SaaS (Enterprise Multi-Tenant Platform)
-- Motor: PostgreSQL 15+ (Relacional + JSONB + RLS Multi-Tenant)
-- Prerrequisito: Migraciones 001 a 006
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. AMPLIACIÓN DE CATEGORÍAS DE ACTIVOS ESD (+ LUPA, + STENCIL)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_activos_tipo_activo') THEN
        ALTER TABLE db_activos DROP CONSTRAINT chk_activos_tipo_activo;
    END IF;
    ALTER TABLE db_activos
        ADD CONSTRAINT chk_activos_tipo_activo
        CHECK (tipo_activo IN (
            'PULSERA', 'TAPETE', 'IONIZADOR', 'CARRITO', 'CAUTIN',
            'MESA_EPA', 'PISO_CONDUCTIVO', 'LUPA', 'STENCIL', 'OTRO',
            'TAPETE_DISIPATIVO', 'MUNIEQUERA_DUAL'
        ));
END $$;

-- -----------------------------------------------------------------------------
-- 2. CONEXIONES WEBHOOK SALIENTES POR TENANT (CLIENT_ADMIN / ADMIN)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenant_webhooks (
    id_webhook            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id             VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    nombre                VARCHAR(140) NOT NULL,
    target_url            TEXT NOT NULL CHECK (target_url ~* '^https://'),
    auth_type             VARCHAR(24) NOT NULL DEFAULT 'HMAC_SHA256'
                          CHECK (auth_type IN ('NONE', 'BEARER', 'API_KEY', 'HMAC_SHA256')),
    auth_header_name      VARCHAR(64) NOT NULL DEFAULT 'X-ESD-Signature-256',
    auth_secret_encrypted TEXT,
    auth_secret_masked    VARCHAR(32),
    subscribed_events     TEXT[] NOT NULL DEFAULT ARRAY['audit.completed', 'audit.failed', 'capa.created'],
    activo                BOOLEAN NOT NULL DEFAULT TRUE,
    timeout_ms            INTEGER NOT NULL DEFAULT 5000 CHECK (timeout_ms BETWEEN 1000 AND 15000),
    max_retries           SMALLINT NOT NULL DEFAULT 3 CHECK (max_retries BETWEEN 0 AND 5),
    created_by            VARCHAR(180),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_webhooks_active
    ON tenant_webhooks (tenant_id, activo, updated_at DESC);

-- -----------------------------------------------------------------------------
-- 3. BITÁCORA INMUTABLE DE ENTREGAS WEBHOOK (HTTP STATUS, LATENCIA, REINTENTOS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenant_webhook_deliveries (
    id_delivery     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id       VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_webhook      UUID NOT NULL REFERENCES tenant_webhooks(id_webhook) ON DELETE CASCADE,
    event_type      VARCHAR(48) NOT NULL
                    CHECK (event_type IN ('audit.completed', 'audit.failed', 'capa.created', 'capa.closed', 'predictive.alert', 'webhook.test')),
    payload_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
    http_status     SMALLINT,
    attempt_number  SMALLINT NOT NULL DEFAULT 1,
    latency_ms      INTEGER NOT NULL DEFAULT 0,
    delivery_status VARCHAR(24) NOT NULL DEFAULT 'SUCCESS'
                    CHECK (delivery_status IN ('SUCCESS', 'FAILED', 'RETRYING')),
    error_message   TEXT,
    is_test         BOOLEAN NOT NULL DEFAULT FALSE,
    delivered_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_tenant_date
    ON tenant_webhook_deliveries (tenant_id, delivered_at DESC);

-- -----------------------------------------------------------------------------
-- 4. ROW-LEVEL SECURITY (RLS) ESTRICTO POR TENANT_ID
-- -----------------------------------------------------------------------------
ALTER TABLE tenant_webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_webhook_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_webhooks ON tenant_webhooks;
CREATE POLICY tenant_isolation_webhooks ON tenant_webhooks
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());

DROP POLICY IF EXISTS tenant_isolation_webhook_deliveries ON tenant_webhook_deliveries;
CREATE POLICY tenant_isolation_webhook_deliveries ON tenant_webhook_deliveries
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());
