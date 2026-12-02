-- =============================================================================
-- MIGRACIÓN 008: BLINDAJE NORMATIVO WORM / ALCOA+, BYOS (AWS S3 & AZURE BLOB),
-- PERFILES REGULATORIOS, CALIBRACIÓN DE INSTRUMENTOS E INMUTABILIDAD DE BÓVEDA
-- Normas: ANSI/ESD S20.20, IEC 61340-5-1, FDA 21 CFR Part 11, ISO 13485,
--         AS9100D (Aeroespacial) e IATF 16949 (Automotriz)
-- Proyecto: ESD Control SaaS (Enterprise Cloud-Native Platform)
-- Motor: PostgreSQL 16+ (FORCE RLS + Triggers WORM)
-- Prerrequisito: Migraciones 001 a 007
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS saas_control;

-- -----------------------------------------------------------------------------
-- 1. FUNCIÓN DETERMINÍSTICA DE RETENCIÓN WORM POR PERFIL REGULATORIO
--    - GENERAL_MANUFACTURING : 3 años  (1,095 días)
--    - AUTOMOTIVE_IATF16949  : 7 años  (2,555 días)
--    - MEDICAL_ISO13485_P11  : 10 años (3,650 días)
--    - AEROSPACE_AS9100      : 15 años (5,475 días)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION saas_control.default_worm_retention_days(p_profile VARCHAR)
RETURNS INTEGER AS $$
BEGIN
    RETURN CASE UPPER(COALESCE(p_profile, 'GENERAL_MANUFACTURING'))
        WHEN 'AUTOMOTIVE_IATF16949' THEN 2555
        WHEN 'MEDICAL_ISO13485_P11' THEN 3650
        WHEN 'AEROSPACE_AS9100'     THEN 5475
        ELSE 1095
    END;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- -----------------------------------------------------------------------------
-- 2. EXTENSIÓN DE `saas_control.tenant_storage_configs`
--    Soporte BYOS AWS S3 y Azure Blob + Perfil Regulatorio + Política WORM/MFA
-- -----------------------------------------------------------------------------
ALTER TABLE saas_control.tenant_storage_configs
    ADD COLUMN IF NOT EXISTS external_role_arn           TEXT,
    ADD COLUMN IF NOT EXISTS storage_bucket_uri          TEXT,
    ADD COLUMN IF NOT EXISTS regulatory_profile          VARCHAR(32) NOT NULL DEFAULT 'GENERAL_MANUFACTURING',
    ADD COLUMN IF NOT EXISTS worm_retention_days         INTEGER NOT NULL DEFAULT 1095,
    ADD COLUMN IF NOT EXISTS enforce_worm_object_lock    BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS require_step_up_mfa_on_capa BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
DECLARE
    v_conname TEXT;
BEGIN
    -- Eliminar cualquier constraint CHECK previo sobre storage_provider (inline de 003 o nombrado)
    FOR v_conname IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'saas_control'
          AND t.relname = 'tenant_storage_configs'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%storage_provider%'
    LOOP
        EXECUTE format('ALTER TABLE saas_control.tenant_storage_configs DROP CONSTRAINT %I', v_conname);
    END LOOP;

    ALTER TABLE saas_control.tenant_storage_configs
        ADD CONSTRAINT chk_tenant_storage_provider
        CHECK (storage_provider IN (
            'MANAGED_S3_KMS',
            'BYOS_GOOGLE_DRIVE',
            'BYOS_MS_SHAREPOINT',
            'BYOS_AWS_S3',
            'BYOS_AZURE_BLOB'
        ));

    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_tenant_regulatory_profile') THEN
        ALTER TABLE saas_control.tenant_storage_configs DROP CONSTRAINT chk_tenant_regulatory_profile;
    END IF;
    ALTER TABLE saas_control.tenant_storage_configs
        ADD CONSTRAINT chk_tenant_regulatory_profile
        CHECK (regulatory_profile IN (
            'GENERAL_MANUFACTURING',
            'AUTOMOTIVE_IATF16949',
            'MEDICAL_ISO13485_P11',
            'AEROSPACE_AS9100'
        ));

    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_tenant_worm_retention_days') THEN
        ALTER TABLE saas_control.tenant_storage_configs DROP CONSTRAINT chk_tenant_worm_retention_days;
    END IF;
    ALTER TABLE saas_control.tenant_storage_configs
        ADD CONSTRAINT chk_tenant_worm_retention_days
        CHECK (worm_retention_days >= saas_control.default_worm_retention_days(regulatory_profile)
               AND worm_retention_days <= 7300);

    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_tenant_byos_uri_required') THEN
        ALTER TABLE saas_control.tenant_storage_configs DROP CONSTRAINT chk_tenant_byos_uri_required;
    END IF;
    ALTER TABLE saas_control.tenant_storage_configs
        ADD CONSTRAINT chk_tenant_byos_uri_required
        CHECK (
            storage_provider NOT IN ('BYOS_AWS_S3', 'BYOS_AZURE_BLOB')
            OR (storage_bucket_uri IS NOT NULL AND LENGTH(TRIM(storage_bucket_uri)) > 0)
        );
END $$;

-- -----------------------------------------------------------------------------
-- 3. TRAZABILIDAD DE CALIBRACIÓN EN AUDITORÍAS OPERATIVAS (ANSI/ESD S20.20 §6.1.3)
-- -----------------------------------------------------------------------------
ALTER TABLE db_auditorias
    ADD COLUMN IF NOT EXISTS instrument_id              VARCHAR(64),
    ADD COLUMN IF NOT EXISTS instrument_cal_valid_until TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS recorded_at_utc            TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.cat_instrumentos_medicion (
    instrument_id      VARCHAR(64) NOT NULL,
    tenant_id          VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta          VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    marca_modelo       VARCHAR(140) NOT NULL,
    numero_serie       VARCHAR(96) NOT NULL,
    certificado_cal_id VARCHAR(96) NOT NULL,
    cal_valid_until    TIMESTAMPTZ NOT NULL,
    activo             BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, instrument_id)
);

ALTER TABLE public.cat_instrumentos_medicion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cat_instrumentos_medicion FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_site_isolation_instrumentos ON public.cat_instrumentos_medicion;
CREATE POLICY tenant_site_isolation_instrumentos ON public.cat_instrumentos_medicion
    USING (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    )
    WITH CHECK (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    );

-- -----------------------------------------------------------------------------
-- 4. BÓVEDA INMUTABLE ALCOA+ (`public.esd_compliance_records_vault`)
--    Attributable, Legible, Contemporaneous (UTC servidor), Original, Accurate,
--    Complete, Consistent, Enduring (WORM), Available.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.esd_compliance_records_vault (
    record_id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id                  VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE RESTRICT,
    id_planta                  VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE RESTRICT,
    record_type                VARCHAR(32) NOT NULL
                               CHECK (record_type IN (
                                   'ESD_AUDIT',
                                   'PERIODIC_VERIFICATION',
                                   'CAPA_CLOSURE',
                                   'CALIBRATION_CERT',
                                   'AMENDMENT'
                               )),
    source_entity_id           VARCHAR(64) NOT NULL,
    asset_id                   VARCHAR(64) REFERENCES db_activos(id_activo) ON DELETE RESTRICT,
    instrument_id              VARCHAR(64),
    instrument_cal_valid_until TIMESTAMPTZ,
    actor_email                VARCHAR(180) NOT NULL,
    actor_role                 VARCHAR(32) NOT NULL,
    mfa_verified_at_utc        TIMESTAMPTZ,
    mfa_method                 VARCHAR(32),
    recorded_at_utc            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    payload_json               JSONB NOT NULL,
    evidence_storage_uri       TEXT,
    evidence_sha256            CHAR(64),
    prev_record_hash           CHAR(64),
    record_hash                CHAR(64) NOT NULL UNIQUE,
    supersedes_record_id       UUID REFERENCES public.esd_compliance_records_vault(record_id) ON DELETE RESTRICT,
    amendment_reason           TEXT,
    regulatory_profile         VARCHAR(32) NOT NULL DEFAULT 'GENERAL_MANUFACTURING'
                               CHECK (regulatory_profile IN (
                                   'GENERAL_MANUFACTURING',
                                   'AUTOMOTIVE_IATF16949',
                                   'MEDICAL_ISO13485_P11',
                                   'AEROSPACE_AS9100'
                               )),
    worm_retain_until          TIMESTAMPTZ NOT NULL,
    legal_hold                 BOOLEAN NOT NULL DEFAULT FALSE,
    legal_hold_reason          TEXT,
    legal_hold_set_by          VARCHAR(180),
    legal_hold_set_at          TIMESTAMPTZ,
    CONSTRAINT chk_vault_record_hash_hex
        CHECK (record_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT chk_vault_prev_hash_hex
        CHECK (prev_record_hash IS NULL OR prev_record_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT chk_vault_evidence_sha256_hex
        CHECK (evidence_sha256 IS NULL OR evidence_sha256 ~ '^[0-9a-f]{64}$'),
    CONSTRAINT chk_vault_amendment_reason_required
        CHECK (
            supersedes_record_id IS NULL
            OR (amendment_reason IS NOT NULL AND LENGTH(TRIM(amendment_reason)) >= 10)
        ),
    CONSTRAINT chk_vault_legal_hold_reason
        CHECK (
            legal_hold = FALSE
            OR (legal_hold_reason IS NOT NULL AND LENGTH(TRIM(legal_hold_reason)) >= 5)
        ),
    CONSTRAINT chk_vault_retain_future
        CHECK (worm_retain_until > recorded_at_utc)
);

CREATE INDEX IF NOT EXISTS idx_vault_tenant_planta_recorded
    ON public.esd_compliance_records_vault (tenant_id, id_planta, recorded_at_utc DESC);

CREATE INDEX IF NOT EXISTS idx_vault_source_entity
    ON public.esd_compliance_records_vault (tenant_id, record_type, source_entity_id);

CREATE INDEX IF NOT EXISTS idx_vault_supersedes
    ON public.esd_compliance_records_vault (supersedes_record_id)
    WHERE supersedes_record_id IS NOT NULL;

-- Row-Level Security estricto (FORCE RLS por tenant_id + id_planta)
ALTER TABLE public.esd_compliance_records_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.esd_compliance_records_vault FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_site_isolation_compliance_vault ON public.esd_compliance_records_vault;
CREATE POLICY tenant_site_isolation_compliance_vault ON public.esd_compliance_records_vault
    USING (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    )
    WITH CHECK (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    );

-- -----------------------------------------------------------------------------
-- 5. TRIGGERS DE SELLADO UTC EN SERVIDOR E INMUTABILIDAD WORM (BEFORE INSERT /
--    BEFORE UPDATE OR DELETE)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.stamp_esd_vault_server_utc()
RETURNS TRIGGER AS $$
BEGIN
    -- Ignora cualquier reloj del cliente/kiosco: estampa UTC autoritativo del servidor
    NEW.recorded_at_utc := NOW();

    -- Interlock de calibración vencida a nivel de motor SQL para auditorías/verificaciones
    IF NEW.record_type IN ('ESD_AUDIT', 'PERIODIC_VERIFICATION')
       AND NEW.instrument_cal_valid_until IS NOT NULL
       AND NEW.instrument_cal_valid_until <= NEW.recorded_at_utc THEN
        RAISE EXCEPTION 'CALIBRATION_EXPIRED: El instrumento % tiene certificado de calibración vencido (%).',
            COALESCE(NEW.instrument_id, 'SIN_ID'), NEW.instrument_cal_valid_until
            USING ERRCODE = '22023';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_stamp_esd_vault_server_utc ON public.esd_compliance_records_vault;
CREATE TRIGGER trg_stamp_esd_vault_server_utc
    BEFORE INSERT ON public.esd_compliance_records_vault
    FOR EACH ROW
    EXECUTE FUNCTION public.stamp_esd_vault_server_utc();

CREATE OR REPLACE FUNCTION public.enforce_esd_vault_worm_immutability()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'WORM_VIOLATION: Prohibido eliminar registros cerrados de la bóveda ALCOA+ (record_id=%). Genere una enmienda con supersedes_record_id.',
            OLD.record_id
            USING ERRCODE = '42501';
    END IF;

    -- En UPDATE, ningún campo probatorio o criptográfico puede alterarse jamás
    IF NEW.record_id                  IS DISTINCT FROM OLD.record_id
       OR NEW.tenant_id               IS DISTINCT FROM OLD.tenant_id
       OR NEW.id_planta               IS DISTINCT FROM OLD.id_planta
       OR NEW.record_type             IS DISTINCT FROM OLD.record_type
       OR NEW.source_entity_id        IS DISTINCT FROM OLD.source_entity_id
       OR NEW.asset_id                IS DISTINCT FROM OLD.asset_id
       OR NEW.instrument_id           IS DISTINCT FROM OLD.instrument_id
       OR NEW.instrument_cal_valid_until IS DISTINCT FROM OLD.instrument_cal_valid_until
       OR NEW.actor_email             IS DISTINCT FROM OLD.actor_email
       OR NEW.actor_role              IS DISTINCT FROM OLD.actor_role
       OR NEW.mfa_verified_at_utc     IS DISTINCT FROM OLD.mfa_verified_at_utc
       OR NEW.mfa_method              IS DISTINCT FROM OLD.mfa_method
       OR NEW.recorded_at_utc         IS DISTINCT FROM OLD.recorded_at_utc
       OR NEW.payload_json            IS DISTINCT FROM OLD.payload_json
       OR NEW.evidence_storage_uri    IS DISTINCT FROM OLD.evidence_storage_uri
       OR NEW.evidence_sha256         IS DISTINCT FROM OLD.evidence_sha256
       OR NEW.prev_record_hash        IS DISTINCT FROM OLD.prev_record_hash
       OR NEW.record_hash             IS DISTINCT FROM OLD.record_hash
       OR NEW.supersedes_record_id    IS DISTINCT FROM OLD.supersedes_record_id
       OR NEW.amendment_reason        IS DISTINCT FROM OLD.amendment_reason
       OR NEW.regulatory_profile      IS DISTINCT FROM OLD.regulatory_profile
    THEN
        RAISE EXCEPTION 'WORM_VIOLATION: Prohibido modificar campos cerrados de la bóveda ALCOA+ (record_id=%). Solo se permite activar/extender legal_hold o worm_retain_until.',
            OLD.record_id
            USING ERRCODE = '42501';
    END IF;

    -- Solo se permite EXTENDER worm_retain_until, nunca acortarlo
    IF NEW.worm_retain_until < OLD.worm_retain_until THEN
        RAISE EXCEPTION 'WORM_VIOLATION: No se puede reducir worm_retain_until (% -> %) en record_id=%.',
            OLD.worm_retain_until, NEW.worm_retain_until, OLD.record_id
            USING ERRCODE = '42501';
    END IF;

    -- Una vez activado legal_hold, no puede desactivarse desde Tenant Plane
    IF OLD.legal_hold = TRUE AND NEW.legal_hold = FALSE THEN
        RAISE EXCEPTION 'WORM_VIOLATION: No se puede revocar legal_hold en bóveda inmutable (record_id=%).',
            OLD.record_id
            USING ERRCODE = '42501';
    END IF;

    IF OLD.legal_hold = FALSE AND NEW.legal_hold = TRUE THEN
        NEW.legal_hold_set_at := NOW();
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_esd_vault_worm_immutability ON public.esd_compliance_records_vault;
CREATE TRIGGER trg_enforce_esd_vault_worm_immutability
    BEFORE UPDATE OR DELETE ON public.esd_compliance_records_vault
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_esd_vault_worm_immutability();

-- Revocar privilegios de borrado y truncado sobre la bóveda ALCOA+
REVOKE DELETE, TRUNCATE ON public.esd_compliance_records_vault FROM PUBLIC;
REVOKE ALL ON FUNCTION saas_control.default_worm_retention_days(VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION saas_control.default_worm_retention_days(VARCHAR) TO PUBLIC;
