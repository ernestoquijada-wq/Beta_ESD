import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import {
  classifyAndEmitCommercialSignal,
  detectRayitoNavigationActions,
  resolveRayitoQuotaSnapshot,
  scrubStrictZeroPiiText,
} from '../cloud-simulator-api/rayitoAssistantEngine.mjs';
import { runAgenticCopilot } from '../cloud-simulator-api/copilotEngine.mjs';
import {
  buildClientModuleCatalog,
  buildClientSidebarGroups,
} from '../frontend-react/src/core/catalog/clientModuleCatalog';

const ROOT = process.cwd();

describe('Unit 41 — Entrega 1: Reportes e Inteligencia Lean (4 pestañas) y Agente Flotante Rayito ⚡', () => {
  it('reestructura Reportes e Inteligencia a 4 pestañas Lean y reubica Política, Webhooks y RTLS fuera de DataHubEtlView', () => {
    const dataHubSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/datahub/DataHubEtlView.tsx'),
      'utf8'
    );
    const biPanelSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/datahub/components/DataHubBiReportBuilderPanel.tsx'),
      'utf8'
    );
    const appSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/App.tsx'),
      'utf8'
    );

    // 4 pestañas Lean en Reportes e Inteligencia
    assert.ok(dataHubSrc.includes("'board_studio'"));
    assert.ok(dataHubSrc.includes("'tabular_queries'"));
    assert.ok(dataHubSrc.includes("'audit_pack'"));
    assert.ok(dataHubSrc.includes("'scheduled_reports'"));

    // Pestañas reubicadas / eliminadas de DataHub
    assert.equal(dataHubSrc.includes('DataHubReportPolicyPanel'), false);
    assert.equal(dataHubSrc.includes('DataHubWebhooksPanel'), false);
    assert.equal(dataHubSrc.includes('RtlsHardwareConfigPanel'), false);

    // Columna muerta legacy eliminada de Entregas Programadas
    assert.equal(biPanelSrc.includes('WIDGET_CONTROLS'), false);

    // Reubicación real en Configuración Organizacional + reemplazo por RayitoFloatingWidget
    assert.ok(appSrc.includes('DataHubReportPolicyPanel'));
    assert.ok(appSrc.includes('DataHubWebhooksPanel'));
    assert.ok(appSrc.includes('RayitoFloatingWidget'));
    assert.equal(appSrc.includes('<AgenticCopilotDrawer'), false);
  });

  it('mueve Asistente Normativo IA fuera del menú lateral sin retirarlo del catálogo maestro de FeatureFlags', () => {
    const catalog = buildClientModuleCatalog([]);
    const sidebar = buildClientSidebarGroups([]).flatMap((g) => g.items);

    assert.equal(catalog.some((m) => m.id === 'copiloto_ia'), true);
    assert.equal(sidebar.some((m) => m.id === 'copiloto_ia'), false);
  });

  it('calcula cuotas de Consultas Inteligentes (300 / 1,500 / 6,000), cuota personalizada, Top-Up, BYOM ilimitado y fallback local al 100%', () => {
    const nowDate = new Date('2026-12-08T12:00:00Z');
    const monthKey = '2026-12';

    // Starter = 300
    const starterTenant = {
      tenant_id: 'TNT-STARTER',
      entitlements: { plan_codigo: 'STARTER_EPA' },
      aiMonthlyUsage: { [monthKey]: 250 },
    };
    const snapStarter = resolveRayitoQuotaSnapshot(starterTenant, { increment: false, nowDate });
    assert.equal(snapStarter.max_queries, 300);
    assert.equal(snapStarter.alert_level, 'WARNING_80');
    assert.equal(snapStarter.force_local_fallback, false);

    // Pro con Top-Up de +500
    const proTenant = {
      tenant_id: 'TNT-PRO',
      entitlements: { plan_codigo: 'PRO_MULTI_SITE', ai_topup_queries_balance: 500 },
      aiMonthlyUsage: { [monthKey]: 1500 },
    };
    const snapProTopup = resolveRayitoQuotaSnapshot(proTenant, { increment: true, nowDate });
    assert.equal(snapProTopup.max_queries, 2000);
    assert.equal(snapProTopup.used_queries, 1501);
    assert.equal(snapProTopup.billing_mode, 'TOPUP_PACK');
    assert.equal(snapProTopup.topup_remaining, 499);

    // Cuota personalizada del Administrador Maestro (override a 450 sin cambiar plan)
    const customTenant = {
      tenant_id: 'TNT-CUSTOM',
      entitlements: { plan_codigo: 'STARTER_EPA', ai_custom_query_quota: 450 },
      aiMonthlyUsage: { [monthKey]: 450 },
    };
    const snapCustomLimit = resolveRayitoQuotaSnapshot(customTenant, { increment: true, nowDate });
    assert.equal(snapCustomLimit.max_queries, 450);
    assert.equal(snapCustomLimit.pct, 100);
    assert.equal(snapCustomLimit.billing_mode, 'LOCAL_FALLBACK');
    assert.equal(snapCustomLimit.alert_level, 'LIMIT_100');
    assert.equal(snapCustomLimit.force_local_fallback, true);

    // Enterprise con BYOM activo -> consumo ilimitado sin fallback
    const byomTenant = {
      tenant_id: 'TNT-BYOM',
      entitlements: { plan_codigo: 'ENTERPRISE_AI' },
      aiGovernancePolicy: { byom_enabled: true },
      aiMonthlyUsage: { [monthKey]: 9500 },
    };
    const snapByom = resolveRayitoQuotaSnapshot(byomTenant, { increment: true, nowDate });
    assert.equal(snapByom.billing_mode, 'BYOM_UNLIMITED');
    assert.equal(snapByom.force_local_fallback, false);
    assert.equal(snapByom.alert_level, 'OK');
  });

  it('genera redirecciones contextuales entre módulos y omite el módulo en el que el usuario ya se encuentra', () => {
    const actionsFromDashboard = detectRayitoNavigationActions(
      'Quiero importar activos por Excel e imprimir etiquetas QR',
      'dashboard',
      { matchedAssets: [{ id_activo: 'ESD-0001' }] }
    );
    assert.equal(
      actionsFromDashboard.some((a) => a.target_module === 'estructura' && a.action_kind === 'NAVIGATE'),
      true
    );
    assert.equal(
      actionsFromDashboard.some((a) => a.action_kind === 'OPEN_ASSET' && a.target_entity_id === 'ESD-0001'),
      true
    );

    const actionsAlreadyInEstructura = detectRayitoNavigationActions(
      'Quiero importar activos por Excel e imprimir etiquetas QR',
      'estructura',
      { matchedAssets: [] }
    );
    assert.equal(
      actionsAlreadyInEstructura.some((a) => a.target_module === 'estructura' && a.action_kind === 'NAVIGATE'),
      false
    );
  });

  it('emite señales comerciales Zero-Prompt-Leak sin filtrar texto del usuario, correos ni folios', () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    const session = { user_id: 'USR-1', nombre: 'Juan', rol: 'INGENIERO_CALIDAD', email: 'juan@electrotech-ems.com' };

    const secretQuery =
      'Hola Rayito, soy juan.perez@electrotech-ems.com, nuestra linea secreta ESD-9988 necesita calibracion NIST urgente para 4 megaohmetros; llamame al +52 33 1234 5678';
    const scrubbed = scrubStrictZeroPiiText(secretQuery);
    assert.equal(scrubbed.includes('juan.perez@electrotech-ems.com'), false);
    assert.equal(scrubbed.includes('ESD-9988'), false);
    assert.equal(scrubbed.includes('1234 5678'), false);

    const emitted = classifyAndEmitCommercialSignal(
      db,
      tenant,
      session,
      secretQuery,
      { activeModule: 'kiosco', hasTier1Sop: true },
      { used_queries: 50, max_queries: 1500, topup_remaining: 0, pct: 3, billing_mode: 'MANAGED_INCLUDED', alert_level: 'OK' }
    );

    assert.ok(emitted);
    assert.equal(emitted.category, 'CALIBRATION_NEED');
    const persistedSignal = db.controlPlane.aiCommercialSignals.find(
      (s: { signal_id: string }) => s.signal_id === emitted.signal_id
    );
    assert.ok(persistedSignal);
    assert.equal(persistedSignal.tenant_id, 'TNT-ELECTRO-01');
    const serialized = JSON.stringify(persistedSignal);
    assert.equal(serialized.includes('juan.perez@electrotech-ems.com'), false);
    assert.equal(serialized.includes('ESD-9988'), false);
    assert.equal(serialized.includes('1234 5678'), false);
    assert.equal(serialized.includes('linea secreta'), false);
  });

  it('ejecuta runAgenticCopilot con caché semántico, acciones de navegación y degradación elegante al 100% de cuota', async () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    const session = {
      user_id: 'USR-QA',
      nombre: 'QA',
      rol: 'INGENIERO_CALIDAD',
      email: 'qa@electrotech-ems.com',
      tenant_id: tenant.tenant_id,
      id_planta: 'GLOBAL',
    };

    // 1. Primera consulta normativa S20.20 (sin llave Gemini -> motor determinista)
    const first = await runAgenticCopilot(db, tenant, session, {
      pregunta: '¿Cuál es el límite de resistencia de un tapete disipativo según ANSI/ESD S20.20 y dónde subo mis SOP?',
      modulo_contexto: 'dashboard',
    });
    assert.equal(first.success, true);
    assert.ok(first.quota_snapshot);
    assert.equal(
      (first.suggested_actions || []).some((a: { target_module: string }) => a.target_module === 'sops'),
      true
    );

    // 2. Segunda consulta idéntica -> acierto de caché semántico (0 costo de cuota)
    const usedAfterFirst = first.quota_snapshot.used_queries;
    const second = await runAgenticCopilot(db, tenant, session, {
      pregunta: '¿Cuál es el límite de resistencia de un tapete disipativo según ANSI/ESD S20.20 y dónde subo mis SOP?',
      modulo_contexto: 'dashboard',
    });
    assert.equal(second.success, true);
    assert.equal(second.routing_tier, 'SEMANTIC_CACHE');
    assert.equal(second.quota_snapshot?.used_queries, usedAfterFirst);

    // 3. Cuota al 100% -> nunca bloquea al usuario, degrada al motor local normativo S20.20 y emite señal QUOTA_EXPANSION
    const monthKey = new Date().toISOString().slice(0, 7);
    tenant.entitlements.plan_codigo = 'STARTER_EPA';
    tenant.entitlements.ai_topup_queries_balance = 0;
    tenant.aiMonthlyUsage = { [monthKey]: 300 };

    const atLimit = await runAgenticCopilot(db, tenant, session, {
      pregunta: '¿Cuál es el balance máximo permitido en un ionizador de banco STM3.1?',
      modulo_contexto: 'kiosco',
    });
    assert.equal(atLimit.success, true);
    assert.equal(atLimit.quota_snapshot?.billing_mode, 'LOCAL_FALLBACK');
    assert.equal(atLimit.quota_snapshot?.alert_level, 'LIMIT_100');
    assert.equal(atLimit.commercial_signal_emitted?.category, 'QUOTA_EXPANSION');
    assert.equal(
      (atLimit.suggested_actions || []).some(
        (a: { id: string; target_module: string }) => a.id === 'nav-billing-topup' && a.target_module === 'billing'
      ),
      true
    );
  });
});
