-- =============================================================================
-- 🏛️ AWS AURORA POSTGRESQL — MULTI-TENANT SCHEMA CON ROW-LEVEL SECURITY (RLS)
-- Proyecto: ESD Control SaaS (Enterprise Multi-Tenant Platform)
-- Motor: PostgreSQL 15+ (Relacional + JSONB + GIN Indexes + RLS Policies)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. FUNCIÓN DE CONTEXTO DE SEGURIDAD MULTI-TENANT (ZERO-TRUST RLS)
-- El Backend (API Gateway / Lambda / NestJS) ejecuta al abrir cada transacción:
--   SET LOCAL app.current_tenant_id = '<custom:tenant_id del JWT>';
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS VARCHAR AS $$
BEGIN
    RETURN NULLIF(current_setting('app.current_tenant_id', true), '');
END;
$$ LANGUAGE plpgsql STABLE;

-- -----------------------------------------------------------------------------
-- 2. TABLA MAESTRA DE TENANTS (CORPORACIONES CONTRATANTES)
-- Equivalente en Apps Script: Cat_Clientes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cat_clientes (
    tenant_id VARCHAR(64) PRIMARY KEY,              -- Ej. 'TNT-ELECTRO-01'
    nombre_empresa VARCHAR(180) NOT NULL,
    dominio_sso VARCHAR(120) NOT NULL,              -- Ej. 'electrotech-ems.com' (Home Realm Discovery)
    idp_provider VARCHAR(64) DEFAULT 'MICROSOFT_ENTRA_OIDC',
    color_primario VARCHAR(16) DEFAULT '#c8102e',
    plan_suscripcion VARCHAR(40) DEFAULT 'ENTERPRISE_MULTI_PLANT',
    config_json JSONB NOT NULL DEFAULT '{}'::jsonb, -- Almacena feature_flags, etl_profiles, bi_dashboard_template, tokens
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clientes_config_gin ON cat_clientes USING GIN (config_json);

-- -----------------------------------------------------------------------------
-- 3. DIRECTORIO CORPORATIVO RBAC & SSO
-- Equivalente en Apps Script: Seguridad_Usuarios
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS seguridad_usuarios (
    email VARCHAR(180) NOT NULL,
    tenant_id VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta VARCHAR(64) NOT NULL DEFAULT 'GLOBAL',
    rol_asignado VARCHAR(32) NOT NULL CHECK (rol_asignado IN ('ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR')),
    idp_subject_oid VARCHAR(128),                   -- Object ID (oid) de Microsoft Entra ID / Google Sub
    ultimo_acceso TIMESTAMPTZ,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (tenant_id, email)
);

-- -----------------------------------------------------------------------------
-- 4. TOPOLOGÍA INDUSTRIAL: PLANTAS, ÁREAS EPA Y ACTIVOS (ESTACIONES ESD)
-- Equivalentes: Cat_Plantas, Cat_Areas, DB_Activos
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cat_plantas (
    id_planta VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    nombre_planta VARCHAR(150) NOT NULL,
    ciudad_sede VARCHAR(120),
    floorplan_config JSONB DEFAULT '{}'::jsonb,     -- Coordenadas CAD 2D, polígonos SVG y zonas
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cat_areas (
    id_area VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    nombre_area VARCHAR(150) NOT NULL
);

CREATE TABLE IF NOT EXISTS cat_formularios (
    id_formulario VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    nombre_formulario VARCHAR(180) NOT NULL,
    frecuencia_dias INTEGER NOT NULL DEFAULT 7,
    norma_referencia VARCHAR(80) DEFAULT 'ANSI/ESD S20.20'
);

CREATE TABLE IF NOT EXISTS db_activos (
    id_activo VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_area VARCHAR(64) NOT NULL REFERENCES cat_areas(id_area),
    id_formulario VARCHAR(64) REFERENCES cat_formularios(id_formulario),
    descripcion VARCHAR(220) NOT NULL,
    estado VARCHAR(40) NOT NULL DEFAULT 'ACTIVO',
    pos_x NUMERIC(6,2),
    pos_y NUMERIC(6,2),
    metadata_json JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 5. MOTOR EAV DE CALIDAD Y LECTURAS EN NOTACIÓN CIENTÍFICA (M x 10^n)
-- Equivalentes: Cat_Preguntas, DB_Auditorias, DB_Respuestas
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cat_preguntas (
    id_pregunta VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    enunciado TEXT NOT NULL,
    tipo_respuesta VARCHAR(40) NOT NULL,            -- CIENTIFICA, NUMERICA, PASA_FALLA, MULTIPLE, MATRIZ
    unidad VARCHAR(32),
    reglas_validacion JSONB NOT NULL DEFAULT '{}'::jsonb -- Límites mantisa/exponente, opciones Pasa/Falla, candados
);

CREATE TABLE IF NOT EXISTS db_auditorias (
    id_auditoria VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_activo VARCHAR(64) NOT NULL REFERENCES db_activos(id_activo),
    id_formulario VARCHAR(64) NOT NULL REFERENCES cat_formularios(id_formulario),
    fecha_auditoria TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    modo_ejecucion VARCHAR(32) NOT NULL DEFAULT 'KIOSCO',
    auditor_email VARCHAR(180) NOT NULL,
    dictamen_final VARCHAR(32) NOT NULL,            -- CUMPLE | FALLA
    segundos_kiosco INTEGER DEFAULT 0,
    respuestas_pivot_jsonb JSONB DEFAULT '{}'::jsonb -- Snapshot indexado para consultas ultrarrápidas en DataHub
);

CREATE INDEX IF NOT EXISTS idx_auditorias_tenant_fecha ON db_auditorias (tenant_id, fecha_auditoria DESC);
CREATE INDEX IF NOT EXISTS idx_auditorias_pivot_gin ON db_auditorias USING GIN (respuestas_pivot_jsonb);

CREATE TABLE IF NOT EXISTS db_respuestas (
    id_respuesta UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_auditoria VARCHAR(64) NOT NULL REFERENCES db_auditorias(id_auditoria) ON DELETE CASCADE,
    id_pregunta VARCHAR(64) NOT NULL REFERENCES cat_preguntas(id_pregunta),
    valor_crudo TEXT NOT NULL,                      -- Ej. '1.5E6' o 'CUMPLE'
    mantisa NUMERIC(12,4),                          -- Ej. 1.5
    exponente INTEGER,                              -- Ej. 6
    valor_decimal_expandido DOUBLE PRECISION,       -- Ej. 1500000 (Para PowerBI / SPC)
    resultado_evaluacion VARCHAR(16) NOT NULL       -- OK | FAIL
);

-- -----------------------------------------------------------------------------
-- 6. ACCIONES CORRECTIVAS (CAPA) Y BITÁCORA INMUTABLE ISO (AUDIT TRAIL)
-- Equivalentes: DB_Tickets, DB_Audit_Trail
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS db_tickets (
    id_ticket VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_activo VARCHAR(64) NOT NULL REFERENCES db_activos(id_activo),
    id_auditoria VARCHAR(64) REFERENCES db_auditorias(id_auditoria),
    fecha_apertura TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    estado_capa VARCHAR(32) NOT NULL DEFAULT 'ABIERTO',
    sintoma_notas TEXT,
    causa_raiz TEXT,
    acciones_correctivas TEXT,
    evidencia_s3_url TEXT,
    resuelto_por VARCHAR(180),
    fecha_cierre TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS db_audit_trail (
    id_log VARCHAR(64) PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    fecha_evento TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actor_email VARCHAR(180) NOT NULL,
    modulo VARCHAR(64) NOT NULL,
    accion VARCHAR(80) NOT NULL,
    detalle_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- -----------------------------------------------------------------------------
-- 7. ACTIVACIÓN DE ROW-LEVEL SECURITY (AISLAMIENTO ESTRICTO MULTI-TENANT)
-- Garantiza que ningún query o perfil del DataHub pueda leer filas de otro Tenant
-- -----------------------------------------------------------------------------
ALTER TABLE seguridad_usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE cat_plantas ENABLE ROW LEVEL SECURITY;
ALTER TABLE cat_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE cat_formularios ENABLE ROW LEVEL SECURITY;
ALTER TABLE db_activos ENABLE ROW LEVEL SECURITY;
ALTER TABLE cat_preguntas ENABLE ROW LEVEL SECURITY;
ALTER TABLE db_auditorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE db_respuestas ENABLE ROW LEVEL SECURITY;
ALTER TABLE db_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE db_audit_trail ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_usuarios ON seguridad_usuarios USING (tenant_id = current_tenant_id());
CREATE POLICY tenant_isolation_plantas ON cat_plantas USING (tenant_id = current_tenant_id());
CREATE POLICY tenant_isolation_areas ON cat_areas USING (tenant_id = current_tenant_id());
CREATE POLICY tenant_isolation_formularios ON cat_formularios USING (tenant_id = current_tenant_id());
CREATE POLICY tenant_isolation_activos ON db_activos USING (tenant_id = current_tenant_id());
CREATE POLICY tenant_isolation_preguntas ON cat_preguntas USING (tenant_id = current_tenant_id());
CREATE POLICY tenant_isolation_auditorias ON db_auditorias USING (tenant_id = current_tenant_id());
CREATE POLICY tenant_isolation_respuestas ON db_respuestas USING (tenant_id = current_tenant_id());
CREATE POLICY tenant_isolation_tickets ON db_tickets USING (tenant_id = current_tenant_id());
CREATE POLICY tenant_isolation_audit_trail ON db_audit_trail USING (tenant_id = current_tenant_id());
