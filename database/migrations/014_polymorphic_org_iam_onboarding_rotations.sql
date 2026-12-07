-- ============================================================================
-- MIGRACIÓN 014 — OLA C6: TOPOLOGÍA POLIMÓRFICA (2..N NIVELES), IDENTIDAD IAM
-- POR NÚMERO DE EMPLEADO, PLANTILLAS RBAC MULTI-PLANTA, QR SMART ONBOARDING
-- GATE, GOBERNANZA DE BAJAS/DIFF, ROTACIÓN DE TURNOS Y PROGRAMACIÓN POR GRUPOS
-- ============================================================================
-- Todas las tablas operativas están protegidas con FORCE ROW LEVEL SECURITY
-- por `tenant_id` y trazabilidad inmutable en `universal_revision_ledger`.
-- ============================================================================

BEGIN;

-- 1. Ampliar CHECK constraint de entity_type en universal_revision_ledger
ALTER TABLE public.universal_revision_ledger
  DROP CONSTRAINT IF EXISTS universal_revision_ledger_entity_type_check;

ALTER TABLE public.universal_revision_ledger
  ADD CONSTRAINT universal_revision_ledger_entity_type_check CHECK (
    entity_type IN (
      'ASSET', 'CAPA_TICKET', 'QUALITY_METRIC', 'QUALITY_PROTOCOL',
      'COMMERCIAL_ORDER', 'TENANT_ACCOUNT', 'SUPPORT_TICKET',
      'SUPPORT_JIT_ACTION', 'CATALOG_ITEM', 'SUPPLIER', 'CMS_VERSION',
      'WORKFLOW_RULE', 'TOPOLOGY_SCHEMA', 'WORK_TEAM', 'RBAC_TEMPLATE',
      'IAM_USER_LIFECYCLE', 'ROSTER_ROTATION'
    )
  );

-- 2. Topología Física Polimórfica por Tenant (2..N niveles configurables)
CREATE TABLE IF NOT EXISTS public.tenant_topology_schema (
  tenant_id    TEXT PRIMARY KEY,
  schema_name  TEXT NOT NULL DEFAULT 'Topología Industrial Estándar',
  preset_code  TEXT NOT NULL DEFAULT 'INDUSTRIAL_5',
  levels_json  JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by   TEXT
);

ALTER TABLE public.tenant_topology_schema ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_topology_schema FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_tenant_topology_schema ON public.tenant_topology_schema;
CREATE POLICY rls_tenant_topology_schema ON public.tenant_topology_schema
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- 3. Equipos / Grupos Operativos Libres + Matriz de Escalamiento CAPA
CREATE TABLE IF NOT EXISTS public.tenant_work_teams (
  team_id                  TEXT PRIMARY KEY,
  tenant_id                TEXT NOT NULL,
  team_code                TEXT NOT NULL,
  nombre                   TEXT NOT NULL,
  especialidad_libre       TEXT NOT NULL DEFAULT 'Operación EPA',
  legacy_disciplina        TEXT,
  lider_employee_number    TEXT,
  lider_nombre             TEXT NOT NULL,
  lider_email              TEXT,
  assigned_shift_ids       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  assigned_plant_ids       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  assigned_node_ids        TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  member_employee_numbers  TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  sla_horas_objetivo       INTEGER NOT NULL DEFAULT 8,
  routing_rules_json       JSONB NOT NULL DEFAULT '[]'::jsonb,
  activo                   BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tenant_work_team_code UNIQUE (tenant_id, team_code)
);

ALTER TABLE public.tenant_work_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_work_teams FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_tenant_work_teams ON public.tenant_work_teams;
CREATE POLICY rls_tenant_work_teams ON public.tenant_work_teams
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- 4. Plantillas RBAC Multi-Planta
CREATE TABLE IF NOT EXISTS public.rbac_role_templates (
  template_id        TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL,
  code               TEXT NOT NULL,
  nombre             TEXT NOT NULL,
  descripcion        TEXT NOT NULL DEFAULT '',
  base_role          TEXT NOT NULL,
  permissions        TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  default_modules    TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  can_sign_official  BOOLEAN NOT NULL DEFAULT FALSE,
  is_read_only       BOOLEAN NOT NULL DEFAULT FALSE,
  is_no_access       BOOLEAN NOT NULL DEFAULT FALSE,
  is_system_default  BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rbac_template_code UNIQUE (tenant_id, code)
);

ALTER TABLE public.rbac_role_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rbac_role_templates FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_rbac_role_templates ON public.rbac_role_templates;
CREATE POLICY rls_rbac_role_templates ON public.rbac_role_templates
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- 5. Identidad Única por Número de Empleado (Sin Correo Obligatorio) + Anti-Suplantación ALCOA+
CREATE TABLE IF NOT EXISTS public.tenant_iam_users (
  tenant_id                        TEXT NOT NULL,
  employee_number                  TEXT NOT NULL,
  nombre                           TEXT NOT NULL,
  email                            TEXT,
  phone                            TEXT,
  badge_nfc_uid                    TEXT,
  badge_qr_code                    TEXT,
  payroll_site_id                  TEXT NOT NULL,
  payroll_cost_center              TEXT,
  work_team_id                     TEXT,
  base_shift_id                    TEXT,
  status                           TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (
    status IN ('ACTIVE', 'PENDING_APPROVAL', 'SUSPENDED', 'OFFBOARDED')
  ),
  offboarding_reason               TEXT,
  offboarded_at                    TIMESTAMPTZ,
  handover_target_employee_number  TEXT,
  pin_hash                         TEXT,
  pin_salt                         TEXT,
  failed_pin_attempts              INTEGER NOT NULL DEFAULT 0,
  pin_locked_until                 TIMESTAMPTZ,
  password_hash                    TEXT,
  totp_secret_encrypted            TEXT,
  totp_enabled                     BOOLEAN NOT NULL DEFAULT FALSE,
  passkey_enrolled                 BOOLEAN NOT NULL DEFAULT FALSE,
  onboarding_token_hash            TEXT,
  onboarding_token_expires_at      TIMESTAMPTZ,
  sso_provider                     TEXT,
  sso_groups                       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  last_sso_sync_at                 TIMESTAMPTZ,
  created_at                       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, employee_number)
);

CREATE INDEX IF NOT EXISTS idx_iam_users_badge ON public.tenant_iam_users (tenant_id, badge_nfc_uid);
CREATE INDEX IF NOT EXISTS idx_iam_users_email ON public.tenant_iam_users (tenant_id, lower(email));

ALTER TABLE public.tenant_iam_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_iam_users FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_tenant_iam_users ON public.tenant_iam_users;
CREATE POLICY rls_tenant_iam_users ON public.tenant_iam_users
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- 6. Asignaciones de Alcance Operativo Multi-Planta (prevalecen sobre SSO global)
CREATE TABLE IF NOT EXISTS public.user_scope_assignments (
  scope_id          TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL,
  employee_number   TEXT NOT NULL,
  plant_id          TEXT NOT NULL,
  org_node_id       TEXT,
  role_template_id  TEXT NOT NULL REFERENCES public.rbac_role_templates(template_id),
  effective_role    TEXT NOT NULL,
  source            TEXT NOT NULL DEFAULT 'MANUAL',
  override_sso      BOOLEAN NOT NULL DEFAULT TRUE,
  rotation_id       TEXT,
  granted_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  granted_by        TEXT,
  CONSTRAINT fk_scope_iam_user FOREIGN KEY (tenant_id, employee_number)
    REFERENCES public.tenant_iam_users(tenant_id, employee_number) ON DELETE CASCADE
);

ALTER TABLE public.user_scope_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_scope_assignments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_user_scope_assignments ON public.user_scope_assignments;
CREATE POLICY rls_user_scope_assignments ON public.user_scope_assignments
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- 7. Políticas de Ciclo de Vida (Bajas, Diff Selectivo) y QR Smart Onboarding Gate
CREATE TABLE IF NOT EXISTS public.tenant_lifecycle_policies (
  tenant_id                                  TEXT PRIMARY KEY,
  offboarding_mode                           TEXT NOT NULL DEFAULT 'CONFIRMATION_INBOX',
  preserve_operational_scopes_on_payroll_sync BOOLEAN NOT NULL DEFAULT TRUE,
  notify_admin_on_payroll_change             BOOLEAN NOT NULL DEFAULT TRUE,
  auto_handover_to_team_leader               BOOLEAN NOT NULL DEFAULT TRUE,
  approval_required_fields                   TEXT[] NOT NULL DEFAULT ARRAY['operational_scopes','rbac_template','work_team_id'],
  offboarding_reasons_json                   JSONB NOT NULL DEFAULT '[]'::jsonb,
  qr_gate_policy_json                        JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at                                 TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.tenant_lifecycle_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_lifecycle_policies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_tenant_lifecycle_policies ON public.tenant_lifecycle_policies;
CREATE POLICY rls_tenant_lifecycle_policies ON public.tenant_lifecycle_policies
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- 8. Bandeja de Aprobación Selectiva con Diff y Solicitudes QR
CREATE TABLE IF NOT EXISTS public.pending_user_change_requests (
  request_id         TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL,
  request_kind       TEXT NOT NULL,
  source             TEXT NOT NULL,
  employee_number    TEXT NOT NULL,
  employee_name      TEXT NOT NULL,
  offboarding_reason TEXT,
  changes_json       JSONB NOT NULL DEFAULT '[]'::jsonb,
  status             TEXT NOT NULL DEFAULT 'PENDING',
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at        TIMESTAMPTZ,
  resolved_by        TEXT
);

ALTER TABLE public.pending_user_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_user_change_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_pending_user_change_requests ON public.pending_user_change_requests;
CREATE POLICY rls_pending_user_change_requests ON public.pending_user_change_requests
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

-- 9. Rotación Dinámica de Turnos / Proyectos / Plantas + Programación por Grupos (Ease)
CREATE TABLE IF NOT EXISTS public.roster_rotations (
  rotation_id             TEXT PRIMARY KEY,
  tenant_id               TEXT NOT NULL,
  label                   TEXT NOT NULL,
  employee_numbers        TEXT[] NOT NULL,
  target_plant_id         TEXT NOT NULL,
  target_org_node_id      TEXT,
  target_work_team_id     TEXT NOT NULL,
  target_shift_id         TEXT NOT NULL,
  target_role_template_id TEXT,
  start_date              TIMESTAMPTZ NOT NULL,
  end_date                TIMESTAMPTZ NOT NULL,
  reason                  TEXT NOT NULL DEFAULT '',
  status                  TEXT NOT NULL DEFAULT 'ACTIVE',
  base_snapshots_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by              TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  restored_at             TIMESTAMPTZ
);

ALTER TABLE public.roster_rotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roster_rotations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_roster_rotations ON public.roster_rotations;
CREATE POLICY rls_roster_rotations ON public.roster_rotations
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

CREATE TABLE IF NOT EXISTS public.group_audit_schedules (
  schedule_id       TEXT PRIMARY KEY,
  tenant_id         TEXT NOT NULL,
  nombre            TEXT NOT NULL,
  checklist_id      TEXT NOT NULL,
  plant_id          TEXT NOT NULL,
  org_node_id       TEXT,
  work_team_id      TEXT NOT NULL,
  shift_id          TEXT NOT NULL,
  recurrence_rule   TEXT NOT NULL DEFAULT 'PER_SHIFT',
  days_of_week      INTEGER[] NOT NULL DEFAULT ARRAY[1,2,3,4,5],
  window_minutes    INTEGER NOT NULL DEFAULT 120,
  activo            BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.group_audit_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_audit_schedules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_group_audit_schedules ON public.group_audit_schedules;
CREATE POLICY rls_group_audit_schedules ON public.group_audit_schedules
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));

COMMIT;
