-- ============================================================================
-- MIGRACIÓN 013 — OLA C4.5: UNIVERSAL REVISION LEDGER (SHA-256) Y ROLES DE
-- CONFIGURACIÓN GRANULAR POR MÓDULO (TENANT PLANE)
-- ============================================================================
-- 1. Crea el Ledger Inmutable `public.universal_revision_ledger` con cadena
--    criptográfica SHA-256 (`prev_hash` -> `sha256_hash`), snapshots JSONB y
--    protección WORM contra UPDATE/DELETE + FORCE ROW LEVEL SECURITY.
-- 2. Crea el catálogo de roles de configuración por módulo del Tenant Plane
--    (`ADMIN_SSO_TI`, `ADMIN_REPORTES`, `ADMIN_CALIDAD`, `ADMIN_PLANTA`,
--    `AUDITOR_EXTERNO`) para segregación estricta de deberes (SoD ISO 27001).
-- ============================================================================

BEGIN;

-- 1. Universal Revision Ledger (Inmutable, Multi-Tenant con FORCE RLS)
CREATE TABLE IF NOT EXISTS public.universal_revision_ledger (
  revision_id       TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL,
  entity_type       TEXT NOT NULL CHECK (
    entity_type IN (
      'ASSET',
      'CAPA_TICKET',
      'QUALITY_METRIC',
      'QUALITY_PROTOCOL',
      'COMMERCIAL_ORDER',
      'TENANT_ACCOUNT',
      'SUPPORT_TICKET',
      'SUPPORT_JIT_ACTION',
      'CATALOG_ITEM',
      'SUPPLIER',
      'CMS_VERSION',
      'WORKFLOW_RULE'
    )
  ),
  entity_id         TEXT NOT NULL,
  entity_label      TEXT NOT NULL,
  revision_number   INTEGER NOT NULL CHECK (revision_number >= 1),
  revision_code     TEXT NOT NULL,
  changed_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_email       TEXT NOT NULL,
  actor_role        TEXT NOT NULL,
  change_reason     TEXT NOT NULL,
  change_kind       TEXT NOT NULL DEFAULT 'UPDATE' CHECK (
    change_kind IN ('CREATE', 'UPDATE', 'STATUS_CHANGE', 'WORKFLOW', 'AUDIT_EVENT')
  ),
  snapshot_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash         TEXT NOT NULL DEFAULT 'GENESIS',
  sha256_hash       TEXT NOT NULL,
  diff_summary      TEXT NOT NULL DEFAULT '',
  CONSTRAINT uq_revision_entity_seq UNIQUE (tenant_id, entity_type, entity_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_rev_ledger_tenant_entity
  ON public.universal_revision_ledger (tenant_id, entity_type, entity_id, revision_number DESC);

CREATE INDEX IF NOT EXISTS idx_rev_ledger_changed_at
  ON public.universal_revision_ledger (tenant_id, changed_at DESC);

ALTER TABLE public.universal_revision_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.universal_revision_ledger FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_universal_revision_ledger_tenant ON public.universal_revision_ledger;
CREATE POLICY rls_universal_revision_ledger_tenant
  ON public.universal_revision_ledger
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- Protección WORM: ninguna revisión registrada puede editarse o eliminarse
CREATE OR REPLACE FUNCTION public.prevent_revision_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'UNIVERSAL_REVISION_LEDGER_IMMUTABLE: Las revisiones históricas son inmutables (WORM).';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_revision_ledger_no_update_delete ON public.universal_revision_ledger;
CREATE TRIGGER trg_revision_ledger_no_update_delete
  BEFORE UPDATE OR DELETE ON public.universal_revision_ledger
  FOR EACH ROW EXECUTE FUNCTION public.prevent_revision_ledger_mutation();

-- 2. Catálogo de Roles de Configuración por Módulo (Tenant Plane SoD)
CREATE TABLE IF NOT EXISTS public.tenant_module_config_roles_catalog (
  role_code           TEXT PRIMARY KEY,
  display_name        TEXT NOT NULL,
  description         TEXT NOT NULL,
  allowed_modules     TEXT[] NOT NULL,
  allowed_admin_tabs  TEXT[] NOT NULL,
  permissions         TEXT[] NOT NULL,
  is_read_only        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.tenant_module_config_roles_catalog
  (role_code, display_name, description, allowed_modules, allowed_admin_tabs, permissions, is_read_only)
VALUES
  (
    'ADMIN_SSO_TI',
    'Administrador TI & SSO',
    'Configura SSO Entra ID, Google Workspace OAuth, BYOS, Feature Flags, Usuarios RBAC y Audit Trail ISO.',
    ARRAY['dashboard', 'admin', 'copiloto_ia'],
    ARRAY['sso', 'flags', 'usuarios', 'audit'],
    ARRAY['config:sso', 'config:google_workspace', 'config:flags', 'config:usuarios', 'audit:view', 'revisions:view'],
    FALSE
  ),
  (
    'ADMIN_REPORTES',
    'Administrador de Reportes y BI',
    'Administra Plantillas de Reportes, Identidad/Branding, DataHub ETL y tableros BI 360° (sin tocar SSO).',
    ARRAY['dashboard', 'datahub', 'admin', 'copiloto_ia'],
    ARRAY['reportes', 'branding'],
    ARRAY['config:reportes', 'config:branding', 'reports:generate', 'datahub:manage', 'revisions:view', 'revisions:export'],
    FALSE
  ),
  (
    'ADMIN_CALIDAD',
    'Administrador de Calidad S20.20',
    'Gobierna Banco de Preguntas, Protocolos, Instrumentos NIST, SOPs y cierres CAPA.',
    ARRAY['dashboard', 'kiosco', 'calidad', 'sops', 'capa', 'admin', 'copiloto_ia'],
    ARRAY['equipos_instrumentos', 'audit'],
    ARRAY['config:calidad', 'config:instrumentos', 'quality:write', 'sops:write', 'capa:resolve', 'revisions:view', 'revisions:export'],
    FALSE
  ),
  (
    'ADMIN_PLANTA',
    'Administrador de Planta y Topología',
    'Administra Jerarquía Organizacional, Secuencias por Sede, Turnos, Inventario de Activos y Etiquetas N-Up.',
    ARRAY['dashboard', 'kiosco', 'estructura', 'capa', 'admin', 'copiloto_ia'],
    ARRAY['jerarquia', 'turnos', 'equipos_instrumentos'],
    ARRAY['config:jerarquia', 'config:turnos', 'config:etiquetas', 'assets:write', 'map:edit', 'revisions:view'],
    FALSE
  ),
  (
    'AUDITOR_EXTERNO',
    'Auditor Externo ISO / ANSI',
    'Acceso de solo lectura a indicadores, inventario, calidad, CAPA, Audit Trail ISO y UniversalRevisionLedger.',
    ARRAY['dashboard', 'estructura', 'calidad', 'sops', 'capa', 'datahub', 'admin'],
    ARRAY['audit'],
    ARRAY['assets:view', 'quality:view', 'capa:view', 'sops:view', 'audit:view', 'revisions:view', 'revisions:export'],
    TRUE
  )
ON CONFLICT (role_code) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  allowed_modules = EXCLUDED.allowed_modules,
  allowed_admin_tabs = EXCLUDED.allowed_admin_tabs,
  permissions = EXCLUDED.permissions,
  is_read_only = EXCLUDED.is_read_only;

COMMIT;
