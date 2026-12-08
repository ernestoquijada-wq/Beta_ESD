import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  CLIENT_MODULE_CATEGORIES,
  CLIENT_STANDARD_MODULES,
  buildClientModuleCatalog,
  buildClientSidebarGroups,
  isClientModuleActive,
  resolveClientModuleLabel,
  serializeClientModuleFlags,
} from '../frontend-react/src/core/catalog/clientModuleCatalog';
import {
  createDefaultFeatureFlags,
  sanitizeTenantFeatureFlags,
} from '../cloud-simulator-api/seedData.mjs';
import type { DynamicWorkflowModuleDto } from '../src/domain/contracts/sharedDomain';

const ROOT = path.resolve(import.meta.dirname, '..');

const SAMPLE_DYNAMIC_MODULES: DynamicWorkflowModuleDto[] = [
  {
    workflow_module_id: 'DYN-MOD-CALEXT',
    slug: 'calibracion_externa',
    nombre_ejecutivo: 'Calibración Externa de Instrumentos',
    descripcion: 'Control de envío y verificación científica con laboratorio acreditado.',
    target_plane: 'TENANT',
    workspace_group: 'Módulos Corporativos',
    icon_name: 'ruler',
    fields_schema_json: [],
    workflow_states_json: [],
    automation_rules_json: [],
    expose_in_bi_canvas: true,
    enabled_plans_json: ['PRO_MULTI_SITE', 'ENTERPRISE_AI'],
    activo: true,
    version_num: 1,
    updated_at: '2026-12-06T00:00:00.000Z',
  },
  {
    workflow_module_id: 'DYN-MOD-MUESTRAS',
    slug: 'solicitud_muestras_esd',
    nombre_ejecutivo: 'Solicitud de Muestras ESD',
    descripcion: 'Flujo interno para solicitar y evaluar muestras de consumibles ESD.',
    target_plane: 'TENANT',
    workspace_group: 'Módulos Corporativos',
    icon_name: 'sparkles',
    fields_schema_json: [],
    workflow_states_json: [],
    automation_rules_json: [],
    expose_in_bi_canvas: true,
    enabled_plans_json: ['STARTER_EPA', 'PRO_MULTI_SITE', 'ENTERPRISE_AI'],
    activo: true,
    version_num: 1,
    updated_at: '2026-12-06T00:00:00.000Z',
  },
  {
    workflow_module_id: 'DYN-MOD-CTRL-ONLY',
    slug: 'flujo_interno_saas',
    nombre_ejecutivo: 'Flujo Interno Exclusivo Proveedor',
    descripcion: 'Solo debe verse en Centro Corporativo, jamás en cliente.',
    target_plane: 'CONTROL',
    workspace_group: 'Flujos Corporativos',
    icon_name: 'shield',
    fields_schema_json: [],
    workflow_states_json: [],
    automation_rules_json: [],
    expose_in_bi_canvas: false,
    enabled_plans_json: ['ENTERPRISE_AI'],
    activo: true,
    version_num: 1,
    updated_at: '2026-12-06T00:00:00.000Z',
  },
];

describe('Unit 32 — Fuente Única de Verdad de Módulos del Cliente y Sincronización en Vivo', () => {
  it('1. Mantiene paridad 1:1 exacta (nombre, descripción, icono y categorías) entre el menú lateral y Módulos de la Plataforma', () => {
    const defaultFlags = createDefaultFeatureFlags();
    const catalog = buildClientModuleCatalog(defaultFlags as any, SAMPLE_DYNAMIC_MODULES);
    const sidebarGroups = buildClientSidebarGroups(defaultFlags as any, SAMPLE_DYNAMIC_MODULES);

    assert.deepEqual(
      CLIENT_MODULE_CATEGORIES.map((c) => c.label),
      [
        'Operación',
        'Calidad y Documentación',
        'Administración y Soporte',
        'Módulos Adicionales / Corporativos Habilitados',
      ]
    );

    const flatSidebar = sidebarGroups.flatMap((g) => g.items);
    // copiloto_ia permanece en el catálogo maestro (FeatureFlags), pero vive como agente flotante Rayito (fuera del menú lateral)
    const expectedSidebarCatalog = catalog.filter((m) => m.id !== 'copiloto_ia');
    assert.equal(catalog.length, 13); // 11 estándar + 2 corporativos TENANT (excluye CONTROL)
    assert.equal(flatSidebar.length, expectedSidebarCatalog.length);
    assert.equal(flatSidebar.some((m) => m.id === 'copiloto_ia'), false);

    for (let i = 0; i < expectedSidebarCatalog.length; i++) {
      assert.equal(flatSidebar[i].id, expectedSidebarCatalog[i].id);
      assert.equal(flatSidebar[i].label, expectedSidebarCatalog[i].label);
      assert.equal(flatSidebar[i].description, expectedSidebarCatalog[i].description);
      assert.equal(flatSidebar[i].icon, expectedSidebarCatalog[i].icon);
      assert.equal(flatSidebar[i].category, expectedSidebarCatalog[i].category);
    }

    assert.deepEqual(
      CLIENT_STANDARD_MODULES.map((m) => m.label),
      [
        'Centro de Control',
        'Verificaciones y Auditorías',
        'Acciones Correctivas',
        'Inventario de Activos',
        'Protocolos y Criterios',
        'Procedimientos (SOP)',
        'Reportes e Inteligencia',
        'Asistente Normativo IA',
        'Configuración Organizacional',
        'Suscripción y Facturación',
        'Centro de Soporte',
      ]
    );

    const essentials = catalog.filter((m) => m.locked).map((m) => m.id);
    assert.deepEqual(essentials, ['dashboard', 'kiosco', 'admin', 'billing']);
  });

  it('2. Elimina cualquier fuga de Control Plane B2B / SAAS_OWNER en seed, sanitizador y catálogo del cliente', () => {
    const legacyPoisonedFlags = {
      schema_version: 'saas-tenant-config-v3',
      modules: {
        dashboard: { enabled: true, locked_core: true, label: 'Centro de Control ESD', description: 'KPIs operativos' },
        datahub: { enabled: true, locked_core: false, label: 'DataHub ETL', description: 'Exportación Power BI' },
        copiloto_ia: { enabled: true, locked_core: false, label: 'Copiloto Técnico IA', description: 'RAG v2 sobre SOPs internos' },
        billing: { enabled: true, locked_core: true, label: 'Suscripción y Facturación', description: 'Exclusivo CLIENT_ADMIN' },
        control_plane: { enabled: true, locked_core: true, label: 'Control Plane B2B', description: 'Exclusivo SAAS_OWNER' },
      },
    };

    const sanitized = sanitizeTenantFeatureFlags(legacyPoisonedFlags);
    assert.equal('control_plane' in sanitized.modules, false);
    assert.equal(sanitized.modules.datahub.label, 'Reportes e Inteligencia');
    assert.equal(sanitized.modules.copiloto_ia.label, 'Asistente Normativo IA');
    assert.equal(sanitized.modules.sops.label, 'Procedimientos (SOP)');
    assert.equal(sanitized.modules.soporte.label, 'Centro de Soporte');

    const catalog = buildClientModuleCatalog(legacyPoisonedFlags as any, SAMPLE_DYNAMIC_MODULES);
    assert.equal(catalog.some((m) => m.id === 'control_plane'), false);
    assert.equal(catalog.some((m) => m.id === 'dyn_DYN-MOD-CTRL-ONLY'), false);
    assert.equal(isClientModuleActive('control_plane', legacyPoisonedFlags as any), false);

    const serializedText = JSON.stringify(catalog);
    for (const forbidden of [
      'Control Plane B2B',
      'SAAS_OWNER',
      'CLIENT_ADMIN',
      'Tenant Plane',
      'DataHub ETL',
      'RAG v2',
    ]) {
      assert.equal(
        serializedText.includes(forbidden),
        false,
        `El catálogo cliente no debe exponer jerga técnica: ${forbidden}`
      );
    }
  });

  it('3. Sincronización en vivo: pausar módulos opcionales y corporativos los oculta del menú lateral y actualiza conteos exactos', () => {
    const initialFlags = createDefaultFeatureFlags();
    const editable = buildClientModuleCatalog(initialFlags as any, SAMPLE_DYNAMIC_MODULES);

    // Pausamos 2 opcionales estándar (sops, copiloto_ia) y 1 corporativo (Calibración Externa)
    const toggled = editable.map((m) =>
      m.id === 'sops' || m.id === 'copiloto_ia' || m.id === 'dyn_DYN-MOD-CALEXT'
        ? { ...m, enabled: false }
        : m
    );

    const savedFlags = serializeClientModuleFlags(toggled);
    assert.equal('control_plane' in savedFlags.modules, false);

    const reloadedCatalog = buildClientModuleCatalog(savedFlags, SAMPLE_DYNAMIC_MODULES);
    const activeCount = reloadedCatalog.filter((m) => m.enabled).length;
    const pausedCount = reloadedCatalog.filter((m) => !m.enabled).length;
    const essentialCount = reloadedCatalog.filter((m) => m.locked).length;

    assert.equal(activeCount, 10);
    assert.equal(pausedCount, 3);
    assert.equal(essentialCount, 4);

    const sidebarIds = buildClientSidebarGroups(savedFlags, SAMPLE_DYNAMIC_MODULES)
      .flatMap((g) => g.items)
      .map((i) => i.id);

    assert.equal(sidebarIds.includes('sops'), false);
    assert.equal(sidebarIds.includes('copiloto_ia'), false);
    assert.equal(sidebarIds.includes('dyn_DYN-MOD-CALEXT'), false);
    assert.equal(sidebarIds.includes('dyn_DYN-MOD-MUESTRAS'), true);
    assert.equal(sidebarIds.includes('soporte'), true);
    assert.equal(resolveClientModuleLabel('dyn_DYN-MOD-CALEXT', SAMPLE_DYNAMIC_MODULES), 'Calibración Externa de Instrumentos');
  });

  it('4. FeatureFlagsManager.tsx usa terminología clara en español sin Core, DataHub ETL, RAG v2, Tenant Plane, CLIENT_ADMIN ni SAAS_OWNER', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/admin/FeatureFlagsManager.tsx'),
      'utf8'
    );
    assert.ok(src.includes('Esencial'));
    assert.ok(src.includes('Esenciales'));
    assert.ok(src.includes('Pausados'));
    assert.ok(src.includes('Activos'));
    assert.ok(src.includes('CLIENT_MODULE_CATEGORIES'));

    for (const forbidden of [
      'Núcleo Core',
      '>Core<',
      'DataHub ETL',
      'RAG v2',
      'Tenant Plane',
      'CLIENT_ADMIN',
      'SAAS_OWNER',
      'Control Plane B2B',
    ]) {
      assert.equal(
        src.includes(forbidden),
        false,
        `FeatureFlagsManager.tsx no debe contener "${forbidden}"`
      );
    }
  });
});
