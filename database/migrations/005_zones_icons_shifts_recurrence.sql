-- =============================================================================
-- MIGRACIÓN 005: ZONAS RESPONSIVAS, ICONOGRAFÍA DE ACTIVOS, TURNOS POR PLANTA,
-- RECURRENCIA CONFIGURABLE (POR TURNO / HORARIO) Y NOTIFICACIONES IDEMPOTENTES
-- Proyecto: ESD Control SaaS (Enterprise Multi-Tenant Platform)
-- Motor: PostgreSQL 15+ (Relacional + JSONB + RLS Multi-Tenant / Site Scope)
-- Prerrequisito: Migraciones 001, 002, 003 y 004
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. PARIDAD EN ÁREAS EPA PARA SINCRONIZACIÓN RESPONSIVA CON PLANO CAD 2D/3D
-- -----------------------------------------------------------------------------
ALTER TABLE cat_areas
    ADD COLUMN IF NOT EXISTS color_etiqueta VARCHAR(16) NOT NULL DEFAULT '#1e40af',
    ADD COLUMN IF NOT EXISTS orden_visual SMALLINT NOT NULL DEFAULT 0;

-- -----------------------------------------------------------------------------
-- 2. ICONOGRAFÍA TIPIFICADA POR CATEGORÍA DE ACTIVO ESD
-- -----------------------------------------------------------------------------
ALTER TABLE db_activos
    ADD COLUMN IF NOT EXISTS tipo_activo VARCHAR(40) NOT NULL DEFAULT 'OTRO',
    ADD COLUMN IF NOT EXISTS ultima_auditoria_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS proxima_auditoria_at TIMESTAMPTZ;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_activos_tipo_activo') THEN
        ALTER TABLE db_activos
            ADD CONSTRAINT chk_activos_tipo_activo
            CHECK (tipo_activo IN (
                'PULSERA', 'TAPETE', 'IONIZADOR', 'CARRITO', 'CAUTIN',
                'MESA_EPA', 'PISO_CONDUCTIVO', 'OTRO',
                'TAPETE_DISIPATIVO', 'MUNIEQUERA_DUAL'
            ));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_activos_tenant_tipo ON db_activos (tenant_id, tipo_activo);
CREATE INDEX IF NOT EXISTS idx_activos_proxima_aud ON db_activos (tenant_id, id_planta, proxima_auditoria_at);

-- -----------------------------------------------------------------------------
-- 3. CONFIGURACIÓN DE TURNOS OPERATIVOS POR PLANTA (CON CRUCE DE MEDIANOCHE)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cat_turnos (
    id_turno           VARCHAR(64) PRIMARY KEY,
    tenant_id          VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta          VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    codigo_turno       VARCHAR(16) NOT NULL,             -- Ej. 'T1', 'T2', 'T3', 'T4'
    nombre_turno       VARCHAR(80) NOT NULL,             -- Ej. 'Matutino', 'Vespertino', 'Nocturno'
    hora_inicio        TIME NOT NULL,                    -- Ej. '06:00'
    hora_fin           TIME NOT NULL,                    -- Ej. '14:00' (o '06:00' si cruza medianoche)
    cruza_medianoche   BOOLEAN NOT NULL DEFAULT FALSE,
    dias_operacion     SMALLINT[] NOT NULL DEFAULT ARRAY[1,2,3,4,5,6], -- 0=Dom .. 6=Sáb
    orden              SMALLINT NOT NULL DEFAULT 1,
    activo             BOOLEAN NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, id_planta, codigo_turno)
);

CREATE INDEX IF NOT EXISTS idx_turnos_planta_activo ON cat_turnos (tenant_id, id_planta, activo, orden);

ALTER TABLE db_auditorias
    ADD COLUMN IF NOT EXISTS id_turno VARCHAR(64) REFERENCES cat_turnos(id_turno),
    ADD COLUMN IF NOT EXISTS turno_snapshot VARCHAR(80);

-- -----------------------------------------------------------------------------
-- 4. RECURRENCIA CONFIGURABLE EN BANCO DE PREGUNTAS, PROTOCOLOS Y RELACIONES
-- Soporta: POR_TURNO (con inicio de turno + offset o hora fija), DIARIA, SEMANAL,
-- QUINCENAL, MENSUAL, TRIMESTRAL, SEMESTRAL, ANUAL y PERSONALIZADA.
-- -----------------------------------------------------------------------------
ALTER TABLE cat_preguntas
    ADD COLUMN IF NOT EXISTS frecuencia_tipo VARCHAR(24) NOT NULL DEFAULT 'SEMANAL',
    ADD COLUMN IF NOT EXISTS frecuencia_intervalo INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS modo_horario VARCHAR(24) NOT NULL DEFAULT 'FLEXIBLE',
    ADD COLUMN IF NOT EXISTS hora_programada TIME,
    ADD COLUMN IF NOT EXISTS offset_minutos_turno INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS ventana_tolerancia_minutos INTEGER NOT NULL DEFAULT 30,
    ADD COLUMN IF NOT EXISTS turnos_aplicables TEXT[] NOT NULL DEFAULT ARRAY['ALL'],
    ADD COLUMN IF NOT EXISTS aviso_previo_minutos INTEGER NOT NULL DEFAULT 60,
    ADD COLUMN IF NOT EXISTS notificacion_config JSONB NOT NULL DEFAULT '{"roles":["AUDITOR","SUPERVISOR"],"canales":["IN_APP"]}'::jsonb;

ALTER TABLE cat_formularios
    ADD COLUMN IF NOT EXISTS frecuencia_tipo VARCHAR(24) NOT NULL DEFAULT 'SEMANAL',
    ADD COLUMN IF NOT EXISTS frecuencia_intervalo INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS modo_horario VARCHAR(24) NOT NULL DEFAULT 'FLEXIBLE',
    ADD COLUMN IF NOT EXISTS hora_programada TIME,
    ADD COLUMN IF NOT EXISTS offset_minutos_turno INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS ventana_tolerancia_minutos INTEGER NOT NULL DEFAULT 30,
    ADD COLUMN IF NOT EXISTS turnos_aplicables TEXT[] NOT NULL DEFAULT ARRAY['ALL'],
    ADD COLUMN IF NOT EXISTS aviso_previo_minutos INTEGER NOT NULL DEFAULT 60,
    ADD COLUMN IF NOT EXISTS notificacion_config JSONB NOT NULL DEFAULT '{"roles":["AUDITOR","SUPERVISOR"],"canales":["IN_APP"]}'::jsonb;

CREATE TABLE IF NOT EXISTS rel_form_preguntas (
    id_relacion                VARCHAR(64) PRIMARY KEY,
    tenant_id                  VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_formulario              VARCHAR(64) NOT NULL REFERENCES cat_formularios(id_formulario) ON DELETE CASCADE,
    id_pregunta                VARCHAR(64) NOT NULL REFERENCES cat_preguntas(id_pregunta) ON DELETE CASCADE,
    orden                      SMALLINT NOT NULL DEFAULT 1,
    num_iteraciones            SMALLINT NOT NULL DEFAULT 1,
    limite_inferior            DOUBLE PRECISION,
    limite_superior            DOUBLE PRECISION,
    tolerancia                 DOUBLE PRECISION DEFAULT 0.8,
    alerta_ok                  VARCHAR(180),
    alerta_risk                VARCHAR(180),
    alerta_fail_up             VARCHAR(180),
    alerta_fail_down           VARCHAR(180),
    aplica_auditoria           BOOLEAN NOT NULL DEFAULT TRUE,
    aplica_verificacion        BOOLEAN NOT NULL DEFAULT FALSE,
    recurrencia_override_json  JSONB DEFAULT NULL,
    UNIQUE (tenant_id, id_formulario, id_pregunta)
);

-- -----------------------------------------------------------------------------
-- 5. CALENDARIZACIÓN AUTOMÁTICA Y NOTIFICACIONES RECURRENTES IDEMPOTENTES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS db_programacion_auditorias (
    id_programacion      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id            VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta            VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    id_activo            VARCHAR(64) NOT NULL REFERENCES db_activos(id_activo) ON DELETE CASCADE,
    id_formulario        VARCHAR(64) REFERENCES cat_formularios(id_formulario) ON DELETE SET NULL,
    id_pregunta          VARCHAR(64) REFERENCES cat_preguntas(id_pregunta) ON DELETE SET NULL,
    id_turno_objetivo    VARCHAR(64) REFERENCES cat_turnos(id_turno) ON DELETE SET NULL,
    regla_snapshot_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
    ultima_ejecucion_at  TIMESTAMPTZ,
    proxima_ejecucion_at TIMESTAMPTZ NOT NULL,
    estado_vencimiento   VARCHAR(24) NOT NULL DEFAULT 'PROGRAMADA'
                         CHECK (estado_vencimiento IN ('PROGRAMADA', 'POR_VENCER', 'VENCIDA', 'COMPLETADA')),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prog_aud_vencimiento
    ON db_programacion_auditorias (tenant_id, id_planta, estado_vencimiento, proxima_ejecucion_at);

CREATE TABLE IF NOT EXISTS db_notificaciones (
    id_notificacion      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id            VARCHAR(64) NOT NULL REFERENCES cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta            VARCHAR(64) NOT NULL REFERENCES cat_plantas(id_planta) ON DELETE CASCADE,
    id_activo            VARCHAR(64) REFERENCES db_activos(id_activo) ON DELETE CASCADE,
    id_referencia        VARCHAR(64),
    tipo_alerta          VARCHAR(32) NOT NULL
                         CHECK (tipo_alerta IN ('POR_VENCER', 'VENCIDO', 'TURNO_PENDIENTE', 'HORARIO_PROGRAMADO')),
    titulo               VARCHAR(180) NOT NULL,
    mensaje              TEXT NOT NULL,
    fecha_programada     TIMESTAMPTZ NOT NULL,
    turno_codigo         VARCHAR(16),
    canal                VARCHAR(16) NOT NULL DEFAULT 'IN_APP' CHECK (canal IN ('IN_APP', 'EMAIL', 'WEBHOOK')),
    destinatarios_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
    estado               VARCHAR(16) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'ENVIADA', 'LEIDA')),
    idempotency_key      VARCHAR(180) NOT NULL UNIQUE,
    enviada_at           TIMESTAMPTZ,
    leida_at             TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notificaciones_tenant_estado
    ON db_notificaciones (tenant_id, id_planta, estado, created_at DESC);

-- -----------------------------------------------------------------------------
-- 6. ROW-LEVEL SECURITY (RLS) MULTI-TENANT + SITE SCOPE EN NUEVAS TABLAS
-- -----------------------------------------------------------------------------
ALTER TABLE cat_turnos ENABLE ROW LEVEL SECURITY;
ALTER TABLE rel_form_preguntas ENABLE ROW LEVEL SECURITY;
ALTER TABLE db_programacion_auditorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE db_notificaciones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_site_isolation_turnos ON cat_turnos;
CREATE POLICY tenant_site_isolation_turnos ON cat_turnos
    USING (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    )
    WITH CHECK (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    );

DROP POLICY IF EXISTS tenant_isolation_rel_form_preguntas ON rel_form_preguntas;
CREATE POLICY tenant_isolation_rel_form_preguntas ON rel_form_preguntas
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());

DROP POLICY IF EXISTS tenant_site_isolation_programacion ON db_programacion_auditorias;
CREATE POLICY tenant_site_isolation_programacion ON db_programacion_auditorias
    USING (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    )
    WITH CHECK (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    );

DROP POLICY IF EXISTS tenant_site_isolation_notificaciones ON db_notificaciones;
CREATE POLICY tenant_site_isolation_notificaciones ON db_notificaciones
    USING (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    )
    WITH CHECK (
        tenant_id = current_tenant_id()
        AND (current_site_scope() = 'GLOBAL' OR id_planta = current_site_scope())
    );
