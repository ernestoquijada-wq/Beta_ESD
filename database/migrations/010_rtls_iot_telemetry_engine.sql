-- ============================================================================
-- 📡 MIGRACIÓN 010 — MOTOR RTLS IoT EN VIVO (BLE / RFID UHF / UWB) + FORCE RLS
-- ============================================================================
-- Infraestructura agnóstica de localización en tiempo real para activos ESD:
--   1. public.rtls_gateways          (lectores BLE, portales RFID UHF, anclas UWB)
--   2. public.rtls_asset_tags        (tags MAC/EPC/EUI vinculados a db_activos + geocerca)
--   3. public.rtls_telemetry_events  (stream de posiciones live_x/live_y, RSSI y cruces)
-- Todas las tablas aplican ENABLE + FORCE ROW LEVEL SECURITY por tenant_id e id_planta.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.rtls_gateways (
    id_gateway          VARCHAR(64) PRIMARY KEY,
    tenant_id           VARCHAR(64) NOT NULL REFERENCES public.cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta           VARCHAR(64) NOT NULL REFERENCES public.cat_plantas(id_planta) ON DELETE CASCADE,
    id_area             VARCHAR(64) REFERENCES public.cat_areas(id_area) ON DELETE SET NULL,
    nombre              VARCHAR(140) NOT NULL,
    tecnologia          VARCHAR(20) NOT NULL
                        CHECK (tecnologia IN ('BLE', 'RFID_UHF', 'UWB')),
    rol_fisico          VARCHAR(24) NOT NULL DEFAULT 'ZONA_READER'
                        CHECK (rol_fisico IN ('ZONA_READER', 'PORTAL_ACCESO_EPA', 'ANCLA_UWB')),
    x_pct               NUMERIC(5,2) NOT NULL DEFAULT 50.00
                        CHECK (x_pct BETWEEN 0 AND 100),
    y_pct               NUMERIC(5,2) NOT NULL DEFAULT 50.00
                        CHECK (y_pct BETWEEN 0 AND 100),
    api_key_hash        CHAR(64) NOT NULL,
    estado_conexion     VARCHAR(20) NOT NULL DEFAULT 'ONLINE'
                        CHECK (estado_conexion IN ('ONLINE', 'OFFLINE', 'DEGRADED')),
    last_heartbeat_at   TIMESTAMPTZ,
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.rtls_asset_tags (
    id_tag              VARCHAR(96) PRIMARY KEY,
    tenant_id           VARCHAR(64) NOT NULL REFERENCES public.cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta           VARCHAR(64) NOT NULL REFERENCES public.cat_plantas(id_planta) ON DELETE CASCADE,
    id_activo           VARCHAR(64) NOT NULL REFERENCES public.db_activos(id_activo) ON DELETE CASCADE,
    tag_mac_epc         VARCHAR(96) NOT NULL,
    tecnologia          VARCHAR(20) NOT NULL
                        CHECK (tecnologia IN ('BLE', 'RFID_UHF', 'UWB')),
    bateria_pct         SMALLINT CHECK (bateria_pct BETWEEN 0 AND 100),
    ultimo_rssi_dbm     SMALLINT,
    permite_salida_zona BOOLEAN NOT NULL DEFAULT FALSE,
    geofence_zone_id    VARCHAR(64) REFERENCES public.cat_areas(id_area) ON DELETE SET NULL,
    ultima_zona_id      VARCHAR(64) REFERENCES public.cat_areas(id_area) ON DELETE SET NULL,
    live_x              NUMERIC(5,2) CHECK (live_x BETWEEN 0 AND 100),
    live_y              NUMERIC(5,2) CHECK (live_y BETWEEN 0 AND 100),
    tracking_status     VARCHAR(24) NOT NULL DEFAULT 'EN_ZONA'
                        CHECK (tracking_status IN ('EN_ZONA', 'ALERTA_GEOCERCA', 'BATERIA_BAJA', 'SIN_SENAL')),
    alerta_geofence     BOOLEAN NOT NULL DEFAULT FALSE,
    last_seen_at        TIMESTAMPTZ,
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_rtls_tag_asset_per_tenant UNIQUE (tenant_id, id_activo),
    CONSTRAINT uq_rtls_tag_mac_per_tenant   UNIQUE (tenant_id, tag_mac_epc)
);

CREATE TABLE IF NOT EXISTS public.rtls_telemetry_events (
    id_event            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id           VARCHAR(64) NOT NULL REFERENCES public.cat_clientes(tenant_id) ON DELETE CASCADE,
    id_planta           VARCHAR(64) NOT NULL REFERENCES public.cat_plantas(id_planta) ON DELETE CASCADE,
    id_gateway          VARCHAR(64) NOT NULL REFERENCES public.rtls_gateways(id_gateway) ON DELETE CASCADE,
    id_tag              VARCHAR(96) NOT NULL REFERENCES public.rtls_asset_tags(id_tag) ON DELETE CASCADE,
    id_activo           VARCHAR(64) NOT NULL REFERENCES public.db_activos(id_activo) ON DELETE CASCADE,
    tecnologia          VARCHAR(20) NOT NULL
                        CHECK (tecnologia IN ('BLE', 'RFID_UHF', 'UWB')),
    event_type          VARCHAR(28) NOT NULL
                        CHECK (event_type IN (
                            'ZONE_PRESENCE',
                            'COORDINATE_FIX',
                            'PORTAL_EXIT_ALERT',
                            'GEOFENCE_BREACH',
                            'LOW_BATTERY',
                            'SIGNAL_LOST'
                        )),
    id_area_detectada   VARCHAR(64) REFERENCES public.cat_areas(id_area) ON DELETE SET NULL,
    live_x              NUMERIC(5,2) CHECK (live_x BETWEEN 0 AND 100),
    live_y              NUMERIC(5,2) CHECK (live_y BETWEEN 0 AND 100),
    rssi_dbm            SMALLINT,
    bateria_pct         SMALLINT CHECK (bateria_pct BETWEEN 0 AND 100),
    precision_metros    NUMERIC(5,2),
    portal_direction    VARCHAR(16) CHECK (portal_direction IS NULL OR portal_direction IN ('ENTER', 'EXIT', 'PASS')),
    raw_metadata_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
    recorded_at_utc     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices de alto rendimiento para telemetría en vivo y alertas de geocerca
CREATE INDEX IF NOT EXISTS idx_rtls_gateways_tenant_planta
    ON public.rtls_gateways (tenant_id, id_planta, activo);

CREATE INDEX IF NOT EXISTS idx_rtls_tags_tenant_status
    ON public.rtls_asset_tags (tenant_id, id_planta, tracking_status, alerta_geofence);

CREATE INDEX IF NOT EXISTS idx_rtls_events_asset_time
    ON public.rtls_telemetry_events (tenant_id, id_activo, recorded_at_utc DESC);

CREATE INDEX IF NOT EXISTS idx_rtls_events_geofence
    ON public.rtls_telemetry_events (tenant_id, id_planta, event_type, recorded_at_utc DESC)
    WHERE event_type IN ('PORTAL_EXIT_ALERT', 'GEOFENCE_BREACH', 'LOW_BATTERY', 'SIGNAL_LOST');

-- ============================================================================
-- 🔒 AISLAMIENTO ESTRICTO MULTI-TENANT + MULTI-PLANTA (FORCE ROW LEVEL SECURITY)
-- ============================================================================
ALTER TABLE public.rtls_gateways         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtls_gateways         FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rtls_asset_tags       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtls_asset_tags       FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rtls_telemetry_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtls_telemetry_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_rtls_gateways_isolation ON public.rtls_gateways;
CREATE POLICY rls_rtls_gateways_isolation ON public.rtls_gateways
    USING (
        tenant_id = current_setting('app.current_tenant_id', true)
        AND (
            COALESCE(NULLIF(current_setting('app.current_planta_id', true), ''), 'GLOBAL') = 'GLOBAL'
            OR id_planta = current_setting('app.current_planta_id', true)
        )
    )
    WITH CHECK (
        tenant_id = current_setting('app.current_tenant_id', true)
    );

DROP POLICY IF EXISTS rls_rtls_tags_isolation ON public.rtls_asset_tags;
CREATE POLICY rls_rtls_tags_isolation ON public.rtls_asset_tags
    USING (
        tenant_id = current_setting('app.current_tenant_id', true)
        AND (
            COALESCE(NULLIF(current_setting('app.current_planta_id', true), ''), 'GLOBAL') = 'GLOBAL'
            OR id_planta = current_setting('app.current_planta_id', true)
        )
    )
    WITH CHECK (
        tenant_id = current_setting('app.current_tenant_id', true)
    );

DROP POLICY IF EXISTS rls_rtls_events_isolation ON public.rtls_telemetry_events;
CREATE POLICY rls_rtls_events_isolation ON public.rtls_telemetry_events
    USING (
        tenant_id = current_setting('app.current_tenant_id', true)
        AND (
            COALESCE(NULLIF(current_setting('app.current_planta_id', true), ''), 'GLOBAL') = 'GLOBAL'
            OR id_planta = current_setting('app.current_planta_id', true)
        )
    )
    WITH CHECK (
        tenant_id = current_setting('app.current_tenant_id', true)
    );

COMMIT;
