-- =============================================================================
-- MIGRACIÓN 006: CONSECUTIVO ATÓMICO DE ACTIVOS (ESD-XXXX) Y MOTOR DE
-- PLANTILLAS DE ETIQUETAS MULTI-SIMBOLOGÍA (QR / CODE 128 / HÍBRIDO)
-- Proyecto: ESD Control SaaS (Enterprise Multi-Tenant Platform)
-- Motor: PostgreSQL 15+ (Relacional + JSONB + RLS Multi-Tenant)
-- Prerrequisito: Migraciones 001 a 005
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. SECUENCIA ATÓMICA POR TENANT PARA FOLIOS CONSECUTIVOS DE ACTIVOS
-- Evita colisiones cuando dos supervisores registran estaciones en paralelo.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cat_secuencias_activos (
    tenant_id          VARCHAR(64) PRIMARY KEY REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    prefijo            VARCHAR(16) NOT NULL DEFAULT 'ESD',
    digitos_padding    SMALLINT NOT NULL DEFAULT 4,
    ultimo_consecutivo INTEGER NOT NULL DEFAULT 0,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION next_asset_consecutive_id(p_tenant_id VARCHAR) RETURNS VARCHAR AS $$
DECLARE
    v_prefijo VARCHAR(16);
    v_pad     SMALLINT;
    v_next    INTEGER;
BEGIN
    INSERT INTO cat_secuencias_activos (tenant_id, prefijo, digitos_padding, ultimo_consecutivo)
    VALUES (p_tenant_id, 'ESD', 4, 1)
    ON CONFLICT (tenant_id) DO UPDATE
        SET ultimo_consecutivo = cat_secuencias_activos.ultimo_consecutivo + 1,
            updated_at = NOW()
    RETURNING prefijo, digitos_padding, ultimo_consecutivo
    INTO v_prefijo, v_pad, v_next;

    RETURN v_prefijo || '-' || LPAD(v_next::TEXT, v_pad, '0');
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 2. CATÁLOGO DE PLANTILLAS DE ETIQUETAS (QR, CODE 128, HÍBRIDO) POR TENANT
-- Soporta impresoras térmicas (50x25mm, 100x50mm), Hoja Carta (2x5) y Custom.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cat_plantillas_etiquetas (
    id_plantilla      VARCHAR(64) PRIMARY KEY,
    tenant_id         VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    nombre            VARCHAR(140) NOT NULL,
    descripcion       VARCHAR(240),
    tipo_papel        VARCHAR(32) NOT NULL DEFAULT 'TERMICA_50x25'
                      CHECK (tipo_papel IN ('TERMICA_50x25', 'TERMICA_100x50', 'CARTA_GRID', 'CUSTOM')),
    simbologia        VARCHAR(24) NOT NULL DEFAULT 'HYBRID'
                      CHECK (simbologia IN ('QR', 'CODE128', 'HYBRID')),
    ancho_mm          NUMERIC(6,2) NOT NULL DEFAULT 50,
    alto_mm           NUMERIC(6,2) NOT NULL DEFAULT 25,
    columnas_hoja     SMALLINT NOT NULL DEFAULT 1,
    filas_hoja        SMALLINT NOT NULL DEFAULT 1,
    es_default        BOOLEAN NOT NULL DEFAULT FALSE,
    es_sistema        BOOLEAN NOT NULL DEFAULT FALSE,
    layout_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by        VARCHAR(180),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_plantillas_etiquetas_tenant
    ON cat_plantillas_etiquetas (tenant_id, es_default DESC, updated_at DESC);

-- -----------------------------------------------------------------------------
-- 3. ROW-LEVEL SECURITY (RLS) MULTI-TENANT
-- -----------------------------------------------------------------------------
ALTER TABLE cat_secuencias_activos ENABLE ROW LEVEL SECURITY;
ALTER TABLE cat_plantillas_etiquetas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_secuencias ON cat_secuencias_activos;
CREATE POLICY tenant_isolation_secuencias ON cat_secuencias_activos
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());

DROP POLICY IF EXISTS tenant_isolation_plantillas_etiquetas ON cat_plantillas_etiquetas;
CREATE POLICY tenant_isolation_plantillas_etiquetas ON cat_plantillas_etiquetas
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());
