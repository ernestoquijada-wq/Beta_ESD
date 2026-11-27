-- =============================================================================
-- MIGRACIÓN 004: FLUJO COMERCIAL SAAS, TRIAL, MULTI-MONEDA Y CLICKWRAP LEGAL
-- Proyecto: ESD Control SaaS (Separación Superficie Comercial vs Tenant Plane)
-- Motor: PostgreSQL 15+ (Control Plane `saas_control` + Guardias RLS)
-- Prerrequisito: Migraciones 001, 002 y 003
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS saas_control;

-- -----------------------------------------------------------------------------
-- 1. ACTUALIZACIÓN DE ESTADOS DE SUSCRIPCIÓN Y MONEDA EN CAT_CLIENTES
-- Soporta: TRIAL, ACTIVO, PAST_DUE (solo lectura), SUSPENDIDO (solo lectura), CANCELADO
-- -----------------------------------------------------------------------------
ALTER TABLE cat_clientes
    ADD COLUMN IF NOT EXISTS currency_code VARCHAR(3) NOT NULL DEFAULT 'USD',
    ADD COLUMN IF NOT EXISTS billing_cycle VARCHAR(16) NOT NULL DEFAULT 'MONTHLY',
    ADD COLUMN IF NOT EXISTS stripe_customer_id VARCHAR(96),
    ADD COLUMN IF NOT EXISTS stripe_subscription_id VARCHAR(96);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_clientes_estado_suscripcion') THEN
        ALTER TABLE cat_clientes DROP CONSTRAINT chk_clientes_estado_suscripcion;
    END IF;
    ALTER TABLE cat_clientes
        ADD CONSTRAINT chk_clientes_estado_suscripcion
        CHECK (estado_suscripcion IN ('TRIAL', 'ACTIVO', 'PAST_DUE', 'SUSPENDIDO', 'CANCELADO'));

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_clientes_currency_code') THEN
        ALTER TABLE cat_clientes
            ADD CONSTRAINT chk_clientes_currency_code
            CHECK (currency_code IN ('USD', 'MXN', 'EUR'));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_clientes_billing_cycle') THEN
        ALTER TABLE cat_clientes
            ADD CONSTRAINT chk_clientes_billing_cycle
            CHECK (billing_cycle IN ('MONTHLY', 'ANNUAL'));
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. CATÁLOGO COMERCIAL MULTI-MONEDA DE PLANES (/pricing, /signup, /checkout)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.subscription_plans (
    plan_codigo           VARCHAR(40) PRIMARY KEY,
    nombre_comercial      VARCHAR(120) NOT NULL,
    descripcion           TEXT NOT NULL,
    trial_days            INTEGER NOT NULL DEFAULT 14,
    price_monthly_usd     INTEGER NOT NULL, -- en centavos (minor units)
    price_monthly_mxn     INTEGER NOT NULL,
    price_monthly_eur     INTEGER NOT NULL,
    annual_discount_pct   SMALLINT NOT NULL DEFAULT 20,
    max_sites             INTEGER NOT NULL DEFAULT 1,
    max_users             INTEGER NOT NULL DEFAULT 25,
    ai_monthly_quota      INTEGER NOT NULL DEFAULT 1500,
    modules_entitled      JSONB NOT NULL,
    activo                BOOLEAN NOT NULL DEFAULT TRUE,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO saas_control.subscription_plans (
    plan_codigo, nombre_comercial, descripcion, trial_days,
    price_monthly_usd, price_monthly_mxn, price_monthly_eur,
    annual_discount_pct, max_sites, max_users, ai_monthly_quota, modules_entitled
) VALUES
(
    'STARTER_EPA',
    'Starter EPA',
    'Control operativo ANSI/ESD S20.20 para 1 planta con Kiosco, CAPA e Inventario.',
    14, 14900, 295000, 13900, 20, 1, 25, 1000,
    '{"dashboard":true,"kiosco":true,"estructura":true,"calidad":true,"capa":true,"datahub":false,"copiloto_ia":true,"predictive_log10":false,"cad_2d":false}'::jsonb
),
(
    'PRO_MULTI_SITE',
    'Pro Multi-Site',
    'Gobernanza multi-planta, DataHub ETL, Mapa CAD 2D y alertas predictivas log10.',
    14, 39900, 789000, 36900, 20, 5, 150, 5000,
    '{"dashboard":true,"kiosco":true,"estructura":true,"calidad":true,"capa":true,"datahub":true,"copiloto_ia":true,"predictive_log10":true,"cad_2d":true}'::jsonb
),
(
    'ENTERPRISE_AI',
    'Enterprise AI',
    'SSO SAML/OIDC, BYOS, Copiloto Agéntico RAG v2 y plantas ilimitadas bajo SLA.',
    14, 89900, 1775000, 82900, 20, 50, 1000, 25000,
    '{"dashboard":true,"kiosco":true,"estructura":true,"calidad":true,"capa":true,"datahub":true,"copiloto_ia":true,"predictive_log10":true,"cad_2d":true}'::jsonb
)
ON CONFLICT (plan_codigo) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. CICLO DE VIDA DE SUSCRIPCIONES POR TENANT (TRIAL -> ACTIVO -> PAST_DUE/SUSPENDIDO)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.tenant_subscriptions (
    id_subscription       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id             VARCHAR(64) NOT NULL UNIQUE REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    org_id                VARCHAR(64) REFERENCES saas_control.organizaciones(org_id),
    plan_codigo           VARCHAR(40) NOT NULL REFERENCES saas_control.subscription_plans(plan_codigo),
    estado_suscripcion    VARCHAR(24) NOT NULL DEFAULT 'TRIAL'
                          CHECK (estado_suscripcion IN ('TRIAL', 'ACTIVO', 'PAST_DUE', 'SUSPENDIDO', 'CANCELADO')),
    currency_code         VARCHAR(3) NOT NULL DEFAULT 'USD' CHECK (currency_code IN ('USD', 'MXN', 'EUR')),
    billing_cycle         VARCHAR(16) NOT NULL DEFAULT 'MONTHLY' CHECK (billing_cycle IN ('MONTHLY', 'ANNUAL')),
    amount_minor_units    INTEGER NOT NULL DEFAULT 0,
    trial_starts_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    trial_ends_at         TIMESTAMPTZ,
    current_period_start  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    current_period_end    TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
    grace_period_ends_at  TIMESTAMPTZ,
    payment_brand         VARCHAR(32),
    payment_last4         VARCHAR(4),
    billing_email         VARCHAR(180),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. REGISTRO INMUTABLE DE ACEPTACIÓN LEGAL CLICKWRAP
-- Evidencia probatoria (Terms, Privacy, DPA) al aprobar signup/checkout
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.clickwrap_legal_acceptances (
    id_acceptance         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    org_id                VARCHAR(64) NOT NULL,
    tenant_id             VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    signer_email          VARCHAR(180) NOT NULL,
    signer_name           VARCHAR(180) NOT NULL,
    terms_version         VARCHAR(32) NOT NULL,
    privacy_version       VARCHAR(32) NOT NULL,
    dpa_version           VARCHAR(32) NOT NULL,
    accepted_terms        BOOLEAN NOT NULL CHECK (accepted_terms = TRUE),
    accepted_privacy      BOOLEAN NOT NULL CHECK (accepted_privacy = TRUE),
    accepted_dpa          BOOLEAN NOT NULL CHECK (accepted_dpa = TRUE),
    ip_address_hash       VARCHAR(128) NOT NULL,
    user_agent            TEXT,
    consent_digest_sha256 VARCHAR(128) NOT NULL,
    accepted_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clickwrap_tenant_date
    ON saas_control.clickwrap_legal_acceptances (tenant_id, accepted_at DESC);

-- -----------------------------------------------------------------------------
-- 5. HISTORIAL DE FACTURACIÓN Y COBRANZA MULTI-MONEDA (Solo CLIENT_ADMIN)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.billing_invoices (
    id_invoice            VARCHAR(64) PRIMARY KEY,
    tenant_id             VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    subscription_id       UUID REFERENCES saas_control.tenant_subscriptions(id_subscription),
    plan_codigo           VARCHAR(40) NOT NULL,
    currency_code         VARCHAR(3) NOT NULL CHECK (currency_code IN ('USD', 'MXN', 'EUR')),
    subtotal_minor_units  INTEGER NOT NULL,
    tax_minor_units       INTEGER NOT NULL DEFAULT 0,
    total_minor_units     INTEGER NOT NULL,
    status                VARCHAR(24) NOT NULL CHECK (status IN ('PAID', 'OPEN', 'PAST_DUE', 'VOID')),
    hosted_invoice_url    TEXT,
    issued_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at               TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_invoices_tenant_issued
    ON saas_control.billing_invoices (tenant_id, issued_at DESC);

-- -----------------------------------------------------------------------------
-- 6. FUNCIÓN GUARD PARA MODO SOLO LECTURA EN BACKEND POSTGRESQL (PAST_DUE / SUSPENDIDO)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION saas_control.is_tenant_writable(p_tenant_id VARCHAR) RETURNS BOOLEAN AS $$
DECLARE
    v_status VARCHAR(24);
BEGIN
    SELECT estado_suscripcion INTO v_status
    FROM saas_control.tenant_subscriptions
    WHERE tenant_id = p_tenant_id
    LIMIT 1;

    IF v_status IS NULL THEN
        SELECT estado_suscripcion INTO v_status
        FROM cat_clientes
        WHERE tenant_id = p_tenant_id
        LIMIT 1;
    END IF;

    RETURN COALESCE(v_status, 'ACTIVO') IN ('TRIAL', 'ACTIVO');
END;
$$ LANGUAGE plpgsql STABLE;
