import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  CANONICAL_SAAS_ROLES,
  TENANT_ASSIGNABLE_ROLES,
  assertTenantCannotManageSaasRole,
  canSaasRolePerform,
  canSupportStaffAccessPod,
  filterDirectoryForTenantPlane,
  isControlPlaneRole,
  normalizeControlPlaneRole,
  resolveEffectiveAiModelForTenant,
  validateAiModelRegistryEntry,
  validateTenantByomConfig,
} from '../src/domain/services/SaasOrchestrationService';

import {
  assertTenantUserMutationAllowed,
  deleteAiModelRegistryEntryRecord,
  ensureOla5ControlPlaneState,
  filterTenantDirectory,
  getReportExportPolicyRecord,
  saveAiModelRegistryEntryRecord,
  saveAiPlatformPolicyRecord,
  saveRegionalPodRecord,
  saveReportExportPolicyRecord,
  saveSaasStaffMemberRecord,
  saveTenantAiGovernanceRecord,
} from '../cloud-simulator-api/ola5Sprint1Engine.mjs';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';

const ROOT = process.cwd();

describe('Unit 18 — Ola 5 Sprint 1: Aislamiento Tenant/SaaS, RBAC Departamental, Limpieza Módulos e IA en 2 Capas', () => {
  describe('1. Migración SQL 011 (8 Pilares + 3 Ajustes Obligatorios + FORCE RLS)', () => {
    const sqlPath = path.join(ROOT, 'database/migrations/011_ola5_enterprise_orchestration_cms.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    it('declara tablas críticas del Control Plane, Registro Dinámico IA, Helpdesk/SLA, BI Canvas y CMS', () => {
      const expectedTables = [
        'saas_control.regional_pods',
        'saas_control.saas_staff_members',
        'saas_control.tenant_support_jit_grants',
        'saas_control.support_jit_audit_log',
        'saas_control.ai_model_registry',
        'saas_control.ai_platform_policies',
        'public.tenant_ai_governance_policies',
        'public.org_hierarchy_nodes',
        'public.cat_secuencias_activos_scope',
        'saas_control.support_sla_policies',
        'saas_control.support_form_schemas',
        'saas_control.support_tickets',
        'saas_analytics.ux_friction_telemetry',
        'public.bi_custom_dashboards',
        'public.tenant_bi_readonly_tokens',
        'saas_control.internal_bi_dashboards',
        'saas_control.cms_landing_versions',
        'saas_control.saas_pricing_plans_catalog',
      ];
      for (const tbl of expectedTables) {
        assert.ok(sql.includes(tbl), `Falta tabla obligatoria en Migración 011: ${tbl}`);
      }
    });

    it('aplica ENABLE + FORCE ROW LEVEL SECURITY en todas las tablas del Tenant Plane', () => {
      const tenantTables = [
        'public.tenant_ai_governance_policies',
        'public.org_hierarchy_nodes',
        'public.cat_secuencias_activos_scope',
        'public.bi_custom_dashboards',
        'public.tenant_bi_readonly_tokens',
      ];
      for (const tbl of tenantTables) {
        assert.ok(sql.includes(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY`), `Falta ENABLE RLS en ${tbl}`);
        assert.ok(sql.includes(`ALTER TABLE ${tbl} FORCE ROW LEVEL SECURITY`), `Falta FORCE RLS en ${tbl}`);
      }
    });

    it('siembra los 4 Pods Regionales iniciales aprobados (MX-NORTE, MX-BAJIO, LATAM, NA-EU)', () => {
      for (const pod of ['MX-NORTE', 'MX-BAJIO', 'LATAM', 'NA-EU']) {
        assert.ok(sql.includes(`'${pod}'`), `Falta seed del Pod Regional ${pod}`);
      }
    });
  });

  describe('2. RBAC Departamental SaaS (7 Roles + Alias Retrocompatibles + Pods)', () => {
    it('soporta los 7 roles canónicos y normaliza alias heredados sin romper compatibilidad', () => {
      assert.equal(CANONICAL_SAAS_ROLES.length, 7);
      assert.ok(CANONICAL_SAAS_ROLES.includes('SAAS_CORPORATE_DIRECTOR'));
      assert.equal(normalizeControlPlaneRole('SAAS_SUPPORT'), 'SAAS_SUPPORT_L1');
      assert.equal(normalizeControlPlaneRole('SAAS_OPS'), 'SAAS_SUPPORT_L2');
      assert.equal(normalizeControlPlaneRole('SAAS_CS_ANALYST'), 'SAAS_PRODUCT_ANALYST');
      assert.equal(isControlPlaneRole('SAAS_SALES_B2B'), true);
      assert.equal(isControlPlaneRole('SAAS_MARKETING_GROWTH'), true);
      assert.equal(isControlPlaneRole('CLIENT_ADMIN'), false);
    });

    it('aplica la matriz de capacidades departamentales de forma estricta', () => {
      // SAAS_SALES_B2B: solo Radar B2B
      assert.equal(canSaasRolePerform('SAAS_SALES_B2B', 'RADAR_B2B'), true);
      assert.equal(canSaasRolePerform('SAAS_SALES_B2B', 'AI_PLATFORM_REGISTRY'), false);
      assert.equal(canSaasRolePerform('SAAS_SALES_B2B', 'CMS_STUDIO'), false);

      // SAAS_MARKETING_GROWTH: solo CMS & Pricing
      assert.equal(canSaasRolePerform('SAAS_MARKETING_GROWTH', 'CMS_STUDIO'), true);
      assert.equal(canSaasRolePerform('SAAS_MARKETING_GROWTH', 'PRICING_PLANS'), true);
      assert.equal(canSaasRolePerform('SAAS_MARKETING_GROWTH', 'RADAR_B2B'), false);

      // SAAS_SUPPORT_L1 vs L2
      assert.equal(canSaasRolePerform('SAAS_SUPPORT_L1', 'HELPDESK_REGIONAL'), true);
      assert.equal(canSaasRolePerform('SAAS_SUPPORT_L1', 'JIT_DIAG_READ'), true);
      assert.equal(canSaasRolePerform('SAAS_SUPPORT_L1', 'JIT_CONFIG_ASSIST'), false);
      assert.equal(canSaasRolePerform('SAAS_SUPPORT_L2', 'JIT_CONFIG_ASSIST'), true);

      // SAAS_PRODUCT_ANALYST (y alias SAAS_CS_ANALYST)
      assert.equal(canSaasRolePerform('SAAS_PRODUCT_ANALYST', 'UX_FRICTION_ANALYTICS'), true);
      assert.equal(canSaasRolePerform('SAAS_CS_ANALYST', 'UX_FRICTION_ANALYTICS'), true);
      assert.equal(canSaasRolePerform('SAAS_PRODUCT_ANALYST', 'RADAR_B2B'), false);
    });

    it('restringe soporte regional estrictamente a sus Pods asignados', () => {
      const l1Bajio = { saas_role: 'SAAS_SUPPORT_L1' as const, assigned_pods: ['MX-BAJIO'], activo: true };
      const owner = { saas_role: 'SAAS_OWNER' as const, assigned_pods: [], activo: true };

      assert.equal(canSupportStaffAccessPod(l1Bajio, 'MX-BAJIO'), true);
      assert.equal(canSupportStaffAccessPod(l1Bajio, 'MX-NORTE'), false);
      assert.equal(canSupportStaffAccessPod(owner, 'NA-EU'), true);
    });
  });

  describe('3. Aislamiento Total Tenant Plane vs. Control Plane (Fail-Closed)', () => {
    it('CLIENT_ADMIN jamás visualiza cuentas SaaS en su directorio y tiene prohibido asignar/modificar roles SaaS', () => {
      const db = createInitialDatabase();
      const filtered = filterTenantDirectory(db.personas, 'TNT-ELECTRO-01');
      assert.ok(filtered.length >= 4);
      for (const user of filtered) {
        assert.equal(isControlPlaneRole(user.rol), false, `Fuga detectada: ${user.email} (${user.rol}) visible para Tenant`);
      }

      const domainFiltered = filterDirectoryForTenantPlane(db.personas);
      assert.equal(domainFiltered.some((u) => u.rol === 'SAAS_OWNER' || u.rol === 'SAAS_SALES_B2B'), false);

      assert.throws(
        () => assertTenantCannotManageSaasRole('CLIENT_ADMIN', 'SAAS_OWNER'),
        /TENANT_ISOLATION_VIOLATION/
      );
      assert.throws(
        () => assertTenantUserMutationAllowed({ rol: 'CLIENT_ADMIN' }, 'SAAS_SALES_B2B'),
        /TENANT_ISOLATION_VIOLATION/
      );
      assert.throws(
        () =>
          assertTenantUserMutationAllowed(
            { rol: 'CLIENT_ADMIN' },
            'AUDITOR',
            { rol: 'SAAS_OWNER', email: 'ernesto.quijada@electrotech-ems.com' }
          ),
        /TENANT_ISOLATION_VIOLATION/
      );
      assert.deepEqual(Array.from(TENANT_ASSIGNABLE_ROLES), [
        'CLIENT_ADMIN',
        'SUPERVISOR',
        'TECNICO_CAPA',
        'AUDITOR',
      ]);
    });
  });

  describe('4. IA en 2 Capas — Registro Dinámico Multi-Modelo + BYOM (Ajuste 1)', () => {
    it('permite registrar y asignar cualquier modelo vigente en caliente sin nombres hardcodeados en el servicio', () => {
      const serviceCode = fs.readFileSync(
        path.join(ROOT, 'src/domain/services/SaasOrchestrationService.ts'),
        'utf8'
      );
      assert.equal(/gemini-2\.\d|gpt-4o|claude-3\.5/i.test(serviceCode), false);

      const db = createInitialDatabase();
      ensureOla5ControlPlaneState(db);

      const added = saveAiModelRegistryEntryRecord(db, {
        provider_type: 'ANTHROPIC',
        model_id: 'custom-leaderboard-model-vnext',
        display_name: 'Next-Gen Reasoning Model',
        task_tier: 'DEEP_REASONING',
        max_context_tokens: 200000,
        cost_tier_label: 'PRO_REASONING',
      });
      assert.equal(added.success, true);

      const polUpdate = saveAiPlatformPolicyRecord(
        db,
        { email: 'ernesto.quijada@electrotech-ems.com' },
        {
          plan_codigo: 'ENTERPRISE_AI',
          light_model_registry_id: 'REG-LIGHT-PRIMARY',
          reasoning_model_registry_id: added.entry.registry_id,
          fallback_registry_ids: ['REG-REASONING-FALLBACK'],
          monthly_token_quota: 15000000,
          max_output_tokens: 4096,
          enable_product_guide: true,
          enable_industry_bp_n4: true,
          master_system_prompt: 'Guardrail maestro S20.20',
        }
      );
      assert.equal(polUpdate.success, true);

      // No permite borrar un modelo en uso por un plan
      const blockedDelete = deleteAiModelRegistryEntryRecord(db, added.entry.registry_id);
      assert.equal(blockedDelete.success, false);

      const resolvedPlatform = resolveEffectiveAiModelForTenant({
        taskTier: 'DEEP_REASONING',
        platformPolicy: polUpdate.policy,
        registry: db.controlPlane.aiModelRegistry,
        tenantPolicy: null,
      });
      assert.equal(resolvedPlatform?.source, 'PLATFORM_REGISTRY');
      assert.equal(resolvedPlatform?.model_id, 'custom-leaderboard-model-vnext');
    });

    it('valida BYOM con protección anti-SSRF, cifra la credencial y prioriza el endpoint propio del cliente', () => {
      const ssrfCheck = validateTenantByomConfig({
        byom_enabled: true,
        byom_provider_type: 'AZURE_OPENAI',
        byom_model_id: 'esd-gpt-prod',
        byom_endpoint_url: 'http://169.254.169.254/latest/meta-data',
      });
      assert.equal(ssrfCheck.valid, false);

      const regSsrf = validateAiModelRegistryEntry({
        provider_type: 'OPENAI_COMPATIBLE',
        model_id: 'local-llm',
        display_name: 'Private Test',
        task_tier: 'LIGHT_GATEKEEPER',
        endpoint_base_url: 'https://127.0.0.1:8080/v1',
      });
      assert.equal(regSsrf.valid, false);

      const db = createInitialDatabase();
      ensureOla5ControlPlaneState(db);
      const tenant = db.tenants['TNT-ELECTRO-01'];

      const saved = saveTenantAiGovernanceRecord(
        tenant,
        { email: 'carlos.mendoza@electrotech-ems.com' },
        {
          copilot_enabled: true,
          allowed_roles: ['CLIENT_ADMIN', 'SUPERVISOR'],
          operational_tone: 'TECNICO_AUDITOR',
          strict_sop_only_mode: true,
          byom_enabled: true,
          byom_provider_type: 'AZURE_OPENAI',
          byom_endpoint_url: 'https://electrotech-esd.openai.azure.com/openai/deployments/prod',
          byom_model_id: 'electrotech-esd-reasoning-prod',
          byom_api_key_raw: 'sk-super-secret-byom-token-9988',
        }
      );
      assert.equal(saved.success, true);
      assert.equal(saved.policy.byom_has_api_key, true);
      assert.ok(saved.policy.byom_api_key_masked?.includes('••••'));
      assert.equal('byom_api_key_encrypted' in saved.policy, false);

      const resolvedByom = resolveEffectiveAiModelForTenant({
        taskTier: 'DEEP_REASONING',
        platformPolicy: db.controlPlane.aiPlatformPolicies[2],
        registry: db.controlPlane.aiModelRegistry,
        tenantPolicy: saved.policy,
      });
      assert.equal(resolvedByom?.source, 'TENANT_BYOM');
      assert.equal(resolvedByom?.provider_type, 'AZURE_OPENAI');
      assert.equal(resolvedByom?.model_id, 'electrotech-esd-reasoning-prod');
    });

    it('permite a SAAS_OWNER crear Pods Regionales y asignar Staff Departamental', () => {
      const db = createInitialDatabase();
      ensureOla5ControlPlaneState(db);
      const podRes = saveRegionalPodRecord(db, {
        pod_code: 'MX-SUR',
        nombre: 'México Sureste',
        idiomas: ['es-MX'],
        timezone_default: 'America/Merida',
      });
      assert.equal(podRes.success, true);

      const staffRes = saveSaasStaffMemberRecord(db, {
        email: 'julian.l2@esdcloud.io',
        nombre_completo: 'Julián Torres',
        saas_role: 'SAAS_SUPPORT_L2',
        assigned_pods: ['MX-SUR', 'MX-BAJIO'],
      });
      assert.equal(staffRes.success, true);
      assert.deepEqual(staffRes.staff.assigned_pods, ['MX-SUR', 'MX-BAJIO']);
    });
  });

  describe('5. Limpieza Arquitectónica de Módulos (Configuración Organizacional vs. Reportes e Inteligencia)', () => {
    it('elimina controles de reportes de FeatureFlagsManager, mantiene DataHub Lean y ubica DataHubReportPolicyPanel en Configuración Organizacional', () => {
      const flagsSrc = fs.readFileSync(
        path.join(ROOT, 'frontend-react/src/features/admin/FeatureFlagsManager.tsx'),
        'utf8'
      );
      const dataHubSrc = fs.readFileSync(
        path.join(ROOT, 'frontend-react/src/features/datahub/DataHubEtlView.tsx'),
        'utf8'
      );
      const appSrc = fs.readFileSync(
        path.join(ROOT, 'frontend-react/src/App.tsx'),
        'utf8'
      );
      assert.equal(flagsSrc.includes("adminSubView === 'reportes'"), false);
      assert.equal(flagsSrc.includes('Motor de Reportes'), false);
      assert.equal(dataHubSrc.includes('DataHubReportPolicyPanel'), false);
      assert.ok(appSrc.includes('DataHubReportPolicyPanel'));

      const db = createInitialDatabase();
      ensureOla5ControlPlaneState(db);
      const tenant = db.tenants['TNT-ELECTRO-01'];
      const saveRes = saveReportExportPolicyRecord(tenant, {
        default_format: 'XLSX',
        time_scope: 'LAST_30_DAYS',
        max_records_per_section: 50,
        sections: { general_info: true, technical_readings: true, capa_resolutions: false },
      });
      assert.equal(saveRes.success, true);
      const getRes = getReportExportPolicyRecord(tenant);
      assert.equal(getRes.policy.default_format, 'XLSX');
      assert.equal(getRes.policy.sections.capa_resolutions, false);
    });
  });
});
