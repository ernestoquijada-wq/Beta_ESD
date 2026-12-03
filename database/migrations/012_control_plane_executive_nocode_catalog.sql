-- ============================================================================
-- MIGRACIÓN 012: CONTROL PLANE EJECUTIVO, CATÁLOGO MAESTRO, PROVEEDORES
--                Y ORQUESTADOR MODULAR NO-CODE (CON FORCE RLS EN TENANT DATA)
-- ============================================================================
-- Cubre:
-- 1. saas_control.saas_suppliers              (Proveedores RTLS, Consumibles, Calibración, Consultoría)
-- 2. saas_control.saas_commercial_catalog     (Catálogo maestro unificado con costo, precio y margen)
-- 3. saas_control.saas_customer_orders        (Pedidos y cotizaciones de clientes hasta el cierre)
-- 4. saas_control.platform_module_registry    (Interruptor maestro No-Code: Global -> Plan -> Cliente)
-- 5. saas_control.dynamic_workflow_modules    (Definiciones declarativas de módulos/flujos No-Code)
-- 6. public.dynamic_workflow_records          (Registros operativos de módulos No-Code con FORCE RLS)
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS saas_control;

-- ----------------------------------------------------------------------------
-- 1. PROVEEDORES (HARDWARE RTLS, CONSUMIBLES ESD, CALIBRACIÓN, CONSULTORÍA)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.saas_suppliers (
    supplier_id           TEXT PRIMARY KEY,
    nombre_comercial      TEXT NOT NULL,
    categoria_principal   TEXT NOT NULL CHECK (
        categoria_principal IN ('HARDWARE_RTLS', 'CONSUMIBLES_ESD', 'CALIBRACION', 'CONSULTORIA')
    ),
    pais_region           TEXT NOT NULL DEFAULT 'MX',
    contacto_nombre       TEXT,
    contacto_email        TEXT,
    contacto_telefono     TEXT,
    lead_time_dias        INTEGER NOT NULL DEFAULT 7 CHECK (lead_time_dias >= 0),
    sla_cumplimiento_pct  NUMERIC(5,2) NOT NULL DEFAULT 98.00,
    activo                BOOLEAN NOT NULL DEFAULT TRUE,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. CATÁLOGO COMERCIAL MAESTRO (PLANES SAAS, INSUMOS, HARDWARE, SERVICIOS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.saas_commercial_catalog (
    item_id               TEXT PRIMARY KEY,
    sku                   TEXT UNIQUE NOT NULL,
    tipo_item             TEXT NOT NULL CHECK (
        tipo_item IN ('SAAS_PLAN', 'CONSUMIBLE_ESD', 'HARDWARE_RTLS', 'SERVICIO_CALIBRACION', 'CONSULTORIA')
    ),
    nombre                TEXT NOT NULL,
    descripcion           TEXT NOT NULL DEFAULT '',
    supplier_id           TEXT REFERENCES saas_control.saas_suppliers(supplier_id) ON DELETE SET NULL,
    costo_unitario_usd    NUMERIC(12,2) NOT NULL DEFAULT 0,
    precio_lista_usd      NUMERIC(12,2) NOT NULL DEFAULT 0,
    precio_lista_mxn      NUMERIC(12,2) NOT NULL DEFAULT 0,
    margen_estimado_pct   NUMERIC(5,2) NOT NULL DEFAULT 0,
    stock_referencia      INTEGER NOT NULL DEFAULT 0,
    plan_codigo_ref       TEXT,
    activo                BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by            TEXT,
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saas_commercial_catalog_tipo
    ON saas_control.saas_commercial_catalog (tipo_item, activo);

-- ----------------------------------------------------------------------------
-- 3. PEDIDOS Y COTIZACIONES DE CLIENTES HASTA EL CIERRE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.saas_customer_orders (
    order_id                  TEXT PRIMARY KEY,
    tenant_id                 TEXT NOT NULL,
    razon_social              TEXT NOT NULL,
    pod_code                  TEXT NOT NULL DEFAULT 'MX-BAJIO',
    source_lead_id            TEXT,
    item_id                   TEXT NOT NULL REFERENCES saas_control.saas_commercial_catalog(item_id),
    supplier_id               TEXT REFERENCES saas_control.saas_suppliers(supplier_id),
    cantidad                  INTEGER NOT NULL DEFAULT 1 CHECK (cantidad >= 1),
    moneda                    TEXT NOT NULL DEFAULT 'USD' CHECK (moneda IN ('USD', 'MXN', 'EUR')),
    precio_unitario           NUMERIC(12,2) NOT NULL DEFAULT 0,
    subtotal                  NUMERIC(12,2) NOT NULL DEFAULT 0,
    margen_estimado           NUMERIC(12,2) NOT NULL DEFAULT 0,
    estado_pedido             TEXT NOT NULL DEFAULT 'COTIZACION' CHECK (
        estado_pedido IN (
            'COTIZACION',
            'APROBADO_CLIENTE',
            'ORDEN_PROVEEDOR',
            'EN_TRANSITO',
            'ENTREGADO',
            'CERRADO_GANADO',
            'CANCELADO'
        )
    ),
    responsable_ventas_email  TEXT,
    notas_comerciales         TEXT NOT NULL DEFAULT '',
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saas_customer_orders_tenant_estado
    ON saas_control.saas_customer_orders (tenant_id, estado_pedido, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. INTERRUPTOR MAESTRO DE MÓDULOS Y CAPACIDADES (NO-CODE)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.platform_module_registry (
    module_key              TEXT PRIMARY KEY,
    nombre_ejecutivo        TEXT NOT NULL,
    descripcion             TEXT NOT NULL DEFAULT '',
    plane_scope             TEXT NOT NULL CHECK (plane_scope IN ('CONTROL', 'TENANT', 'BOTH')),
    workspace_group         TEXT NOT NULL,
    enabled_global          BOOLEAN NOT NULL DEFAULT TRUE,
    plan_entitlements_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
    sub_capabilities_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
    tenant_overrides_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_by              TEXT,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. ENSAMBLADOR DE MÓDULOS Y FLUJOS DINÁMICOS NO-CODE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saas_control.dynamic_workflow_modules (
    workflow_module_id      TEXT PRIMARY KEY,
    slug                    TEXT UNIQUE NOT NULL,
    nombre_ejecutivo        TEXT NOT NULL,
    descripcion             TEXT NOT NULL DEFAULT '',
    target_plane            TEXT NOT NULL CHECK (target_plane IN ('TENANT', 'CONTROL')),
    workspace_group         TEXT NOT NULL DEFAULT 'Módulos Corporativos',
    icon_name               TEXT NOT NULL DEFAULT 'layers',
    fields_schema_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
    workflow_states_json    JSONB NOT NULL DEFAULT '[]'::jsonb,
    automation_rules_json   JSONB NOT NULL DEFAULT '[]'::jsonb,
    expose_in_bi_canvas     BOOLEAN NOT NULL DEFAULT TRUE,
    enabled_plans_json      JSONB NOT NULL DEFAULT '["PRO_MULTI_SITE","ENTERPRISE_AI"]'::jsonb,
    activo                  BOOLEAN NOT NULL DEFAULT TRUE,
    version_num             INTEGER NOT NULL DEFAULT 1,
    created_by              TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. REGISTROS OPERATIVOS DE MÓDULOS NO-CODE (TENANT PLANE — FORCE RLS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dynamic_workflow_records (
    record_id               TEXT PRIMARY KEY,
    tenant_id               TEXT NOT NULL,
    workflow_module_id      TEXT NOT NULL,
    id_planta               TEXT,
    org_node_id             TEXT,
    current_state           TEXT NOT NULL,
    data_json               JSONB NOT NULL DEFAULT '{}'::jsonb,
    history_json            JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by              TEXT NOT NULL,
    assigned_to             TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dynamic_workflow_records_tenant_mod
    ON public.dynamic_workflow_records (tenant_id, workflow_module_id, current_state);

ALTER TABLE public.dynamic_workflow_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dynamic_workflow_records FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_dynamic_workflow_records_tenant_isolation ON public.dynamic_workflow_records;
CREATE POLICY p_dynamic_workflow_records_tenant_isolation
    ON public.dynamic_workflow_records
    USING (tenant_id = current_setting('app.current_tenant_id', true))
    WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- ----------------------------------------------------------------------------
-- SEMILLA INICIAL DE PROVEEDORES Y REGISTRO BASE DE MÓDULOS
-- ----------------------------------------------------------------------------
INSERT INTO saas_control.saas_suppliers (
    supplier_id, nombre_comercial, categoria_principal, pais_region,
    contacto_nombre, contacto_email, contacto_telefono, lead_time_dias, sla_cumplimiento_pct
) VALUES
    ('SUP-RTLS-01', 'Zebra & Impinj Industrial Mexico Partner', 'HARDWARE_RTLS', 'MX-NORTE', 'Ing. Mauricio Salas', 'ventas.rtls@partner-rfid.example', '+52 81 8200 1100', 5, 98.50),
    ('SUP-ESD-02',  'StaticSafe Consumables & Mats LATAM',     'CONSUMIBLES_ESD', 'MX-BAJIO', 'Lic. Fernanda Ruiz', 'pedidos@staticsafe.example', '+52 33 3600 4420', 3, 99.10),
    ('SUP-CAL-03',  'Metrología Trazable NIST Bajío',          'CALIBRACION',     'MX-BAJIO', 'Ing. Ricardo Ponce', 'lab@metrologia-nist.example', '+52 442 210 8890', 4, 97.80),
    ('SUP-CON-04',  'EPA Excellence Consulting Group',         'CONSULTORIA',     'LATAM',    'M.C. Patricia León', 'proyectos@epa-excellence.example', '+52 55 5100 7700', 2, 99.40)
ON CONFLICT (supplier_id) DO NOTHING;

INSERT INTO saas_control.platform_module_registry (
    module_key, nombre_ejecutivo, descripcion, plane_scope, workspace_group,
    enabled_global, plan_entitlements_json
) VALUES
    ('cp_onboarding',   'Altas y Accesos',                    'Creación de empresas, trials y seguimiento de onboarding', 'CONTROL', 'Comercial y Clientes', TRUE, '{"ALL":true}'::jsonb),
    ('cp_opportunities','Oportunidades en Plantas',           'Detección automática de necesidades B2B en plantas',       'CONTROL', 'Comercial y Clientes', TRUE, '{"ALL":true}'::jsonb),
    ('cp_orders',       'Pedidos y Cotizaciones',             'Pipeline de cotizaciones y órdenes con proveedores',       'CONTROL', 'Comercial y Clientes', TRUE, '{"ALL":true}'::jsonb),
    ('cp_support',      'Mesa de Soporte',                    'Bandeja por región, asistente y accesos remotos 24h',      'CONTROL', 'Mesa de Soporte',      TRUE, '{"ALL":true}'::jsonb),
    ('cp_revenue',      'Ingresos y Suscripciones',           'MRR/ARR, clientes activos y crecimiento regional',         'CONTROL', 'Dirección Corporativa',TRUE, '{"ALL":true}'::jsonb),
    ('cp_demand',       'Productos, Demanda y Proveedores',   'Ranking de artículos, proveedores y márgenes',             'CONTROL', 'Dirección Corporativa',TRUE, '{"ALL":true}'::jsonb),
    ('cp_product_ux',   'Mejora Continua del Producto',       'Experiencia de usuario y Analítica Ejecutiva 360°',        'CONTROL', 'Dirección Corporativa',TRUE, '{"ALL":true}'::jsonb),
    ('cp_nocode',       'Orquestador de Módulos y Funciones', 'Interruptor maestro y ensamblador de flujos No-Code',      'CONTROL', 'Administración Maestra',TRUE,'{"ALL":true}'::jsonb),
    ('cp_catalog',      'Catálogo de Productos, Proveedores y Precios', 'Gestión unificada de insumos, hardware y planes','CONTROL', 'Administración Maestra',TRUE,'{"ALL":true}'::jsonb),
    ('cp_cms',          'Editor de Página Web y Venta',       'Constructor visual CMS de la vitrina pública y /pricing',  'CONTROL', 'Administración Maestra',TRUE,'{"ALL":true}'::jsonb),
    ('cp_rules_ai',     'Reglas, Flujos y Motores IA',        'SLAs, formularios dinámicos y registro de proveedores LLM','CONTROL', 'Administración Maestra',TRUE,'{"ALL":true}'::jsonb),
    ('cp_team',         'Equipo Interno y Permisos',          'Gestión de personal SaaS por departamento y región',       'CONTROL', 'Administración Maestra',TRUE,'{"ALL":true}'::jsonb),
    ('tnt_rtls',        'Rastreo en Vivo RTLS IoT',           'Portales RFID UHF, BLE, UWB y geocercas EPA',              'TENANT',  'Operación',            TRUE, '{"STARTER_EPA":false,"PRO_MULTI_SITE":true,"ENTERPRISE_AI":true}'::jsonb),
    ('tnt_bi_canvas',   'Analítica 360° y Token Power BI',    'Self-Service BI Canvas y conector de solo lectura',        'TENANT',  'Ingeniería y Datos',   TRUE, '{"STARTER_EPA":false,"PRO_MULTI_SITE":true,"ENTERPRISE_AI":true}'::jsonb),
    ('tnt_sops_rag',    'Procesos y SOPs Internos (IA)',      'Biblioteca documental aislada con pgvector FORCE RLS',     'TENANT',  'Ingeniería y Datos',   TRUE, '{"STARTER_EPA":true,"PRO_MULTI_SITE":true,"ENTERPRISE_AI":true}'::jsonb)
ON CONFLICT (module_key) DO NOTHING;
