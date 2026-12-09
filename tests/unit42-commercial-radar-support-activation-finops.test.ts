import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { runAgenticCopilot } from '../cloud-simulator-api/copilotEngine.mjs';
import {
  createAiQuotaActivationOrder,
  createQuoteFromAiSignal,
  getAiFinOpsMonitorWorkspace,
  getCommercialAiRadarWorkspace,
  getSupportAiActivationQueue,
  resolveAiQuotaActivationOrder,
  resolveRayitoQuotaSnapshot,
  saveAiPlanQuotaDefaults,
  setTenantCustomAiQuota,
} from '../cloud-simulator-api/rayitoAssistantEngine.mjs';
import {
  canRoleResolveActivationOrder,
  isCatalogExceptionQuotaAction,
} from '../src/domain/services/SaasOrchestrationService';

const ROOT = process.cwd();

describe('Unit 42 — Entrega 2 (Bloque C): Radar IA -> Ventas -> Soporte -> Admin Maestro -> FinOps', () => {
  it('recorre de punta a punta: Señal Rayito -> Cotización en Ventas -> Orden a Soporte (1 clic) -> Cuota Activa + Notificaciones', async () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    const monthKey = new Date().toISOString().slice(0, 7);

    // 1. Empresa Starter llega al 100% de cuota -> Rayito degrada a motor local y emite señal QUOTA_EXPANSION
    tenant.entitlements.plan_codigo = 'STARTER_EPA';
    tenant.entitlements.ai_topup_queries_balance = 0;
    tenant.aiMonthlyUsage = { [monthKey]: 300 };

    const plantSession = {
      user_id: 'USR-PLANT-1',
      nombre: 'Laura Calidad',
      rol: 'INGENIERO_CALIDAD',
      email: 'laura@electrotech-ems.com',
      tenant_id: tenant.tenant_id,
      id_planta: 'GLOBAL',
    };

    const copilotRes = await runAgenticCopilot(db, tenant, plantSession, {
      pregunta: '¿Qué límite STM3.1 aplica al ionizador de banco en línea 1?',
      modulo_contexto: 'kiosco',
    });
    assert.equal(copilotRes.success, true);
    assert.equal(copilotRes.quota_snapshot?.alert_level, 'LIMIT_100');
    assert.equal(copilotRes.commercial_signal_emitted?.category, 'QUOTA_EXPANSION');

    // 2. Comercial y Ventas visualiza la señal en el Radar de Oportunidades IA sin texto crudo
    const salesSession = {
      email: 'ventas@esdcontrol.io',
      nombre: 'Carlos Ventas',
      rol: 'SAAS_SALES_B2B',
    };
    const radar = getCommercialAiRadarWorkspace(db, salesSession);
    assert.equal(radar.success, true);
    const quotaSig = radar.signals.find(
      (s: { signal_id: string }) => s.signal_id === copilotRes.commercial_signal_emitted.signal_id
    );
    assert.ok(quotaSig, 'La señal QUOTA_EXPANSION debe aparecer en Comercial y Ventas');
    assert.equal(JSON.stringify(quotaSig).includes('línea 1'), false);

    // 3. Ventas genera cotización vinculada (+ Crear Cotización)
    const quoteRes = createQuoteFromAiSignal(db, salesSession, {
      signal_id: quotaSig.signal_id,
      cantidad: 1,
      moneda: 'USD',
    });
    assert.equal(quoteRes.success, true);
    assert.ok(quoteRes.order?.order_id);
    assert.equal(quoteRes.signal?.status, 'QUOTED');

    // 4. Ventas cierra y envía Orden de Activación estándar (+2,500 Consultas) a Mesa de Soporte
    const orderRes = createAiQuotaActivationOrder(db, salesSession, {
      tenant_id: tenant.tenant_id,
      source_signal_id: quotaSig.signal_id,
      source_quote_order_id: quoteRes.order.order_id,
      requested_action: 'TOPUP_2500',
      commercial_notes: 'Cliente aprobó paquete +2,500 consultas por cierre de auditoría.',
    });
    assert.equal(orderRes.success, true);
    assert.equal(orderRes.order.status, 'PENDING_SUPPORT');
    assert.equal(orderRes.order.is_catalog_exception, false);

    // 5. Mesa de Soporte recibe la orden y la aplica en 1 clic
    const supportSession = {
      email: 'soporte.l1@esdcontrol.io',
      nombre: 'Ana Soporte',
      rol: 'SAAS_SUPPORT_L1',
    };
    const queue = getSupportAiActivationQueue(db, supportSession);
    assert.equal(queue.success, true);
    assert.equal(queue.can_approve_master_exceptions, false);
    assert.equal(queue.orders.some((o: { order_id: string }) => o.order_id === orderRes.order.order_id), true);

    const applied = resolveAiQuotaActivationOrder(db, supportSession, {
      order_id: orderRes.order.order_id,
      decision: 'APPROVE_APPLY',
      resolution_notes: 'Paquete aplicado en 1 clic desde Mesa de Soporte.',
    });
    assert.equal(applied.success, true);
    assert.equal(applied.order.status, 'APPLIED');
    assert.equal(applied.quota_snapshot.max_queries, 2800); // 300 Starter + 2500 Top-Up
    assert.equal(applied.quota_snapshot.alert_level, 'OK');

    // 6. Notificación automática a Ventas y actualización inmediata del medidor cliente
    const radarAfter = getCommercialAiRadarWorkspace(db, salesSession);
    assert.equal(
      radarAfter.sales_notifications.some((n: { order_id?: string | null }) => n.order_id === orderRes.order.order_id),
      true
    );
    assert.equal(
      (tenant.systemNotifications || []).some((n: { mensaje: string }) => n.mensaje.includes(orderRes.order.order_id)),
      true
    );
  });

  it('escala automáticamente excepciones de cuota personalizada al Admin Maestro y bloquea fail-closed a Soporte', () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];

    assert.equal(isCatalogExceptionQuotaAction('CUSTOM_QUOTA_OVERRIDE'), true);
    assert.equal(isCatalogExceptionQuotaAction('TOPUP_500'), false);
    assert.equal(canRoleResolveActivationOrder('SAAS_SUPPORT_L1', false), true);
    assert.equal(canRoleResolveActivationOrder('SAAS_SUPPORT_L1', true), false);
    assert.equal(canRoleResolveActivationOrder('SAAS_OWNER', true), true);

    const salesSession = { email: 'ventas@esdcontrol.io', nombre: 'Ventas', rol: 'SAAS_SALES_B2B' };
    const supportSession = { email: 'soporte@esdcontrol.io', nombre: 'Soporte', rol: 'SAAS_SUPPORT_L2' };
    const ownerSession = { email: 'owner@esdcontrol.io', nombre: 'Owner Maestro', rol: 'SAAS_OWNER' };

    const excOrder = createAiQuotaActivationOrder(db, salesSession, {
      tenant_id: tenant.tenant_id,
      requested_action: 'CUSTOM_QUOTA_OVERRIDE',
      custom_quota_value: 4200,
      commercial_notes: 'Acuerdo anual especial corporativo con cuota dedicada de 4,200/mes.',
    });
    assert.equal(excOrder.success, true);
    assert.equal(excOrder.order.is_catalog_exception, true);
    assert.equal(excOrder.order.status, 'ESCALATED_MASTER');

    // Soporte NO puede aplicar una excepción fuera de catálogo (fail-closed)
    const denied = resolveAiQuotaActivationOrder(db, supportSession, {
      order_id: excOrder.order.order_id,
      decision: 'APPROVE_APPLY',
    });
    assert.equal(denied.success, false);
    assert.equal(denied.escalated_to_master, true);

    // Admin Maestro (SAAS_OWNER) sí puede autorizar y activar la cuota personalizada
    const approved = resolveAiQuotaActivationOrder(db, ownerSession, {
      order_id: excOrder.order.order_id,
      decision: 'APPROVE_APPLY',
      resolution_notes: 'Autorizado por Dirección / Admin Maestro.',
    });
    assert.equal(approved.success, true);
    assert.equal(approved.order.status, 'APPLIED');
    assert.equal(tenant.entitlements.ai_custom_query_quota, 4200);
  });

  it('permite al Admin Maestro gobernar cuotas globales por plan y cuotas personalizadas por empresa con bitácora y Monitor FinOps', () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    const ownerSession = { email: 'owner@esdcontrol.io', rol: 'SAAS_OWNER' };
    const directorSession = { email: 'director@esdcontrol.io', rol: 'SAAS_CORPORATE_DIRECTOR' };
    const monthKey = new Date().toISOString().slice(0, 7);

    tenant.entitlements.plan_codigo = 'STARTER_EPA';
    tenant.aiMonthlyUsage = { [monthKey]: 120 };
    tenant.aiMonthlyCacheHits = { [monthKey]: 80 };

    // Director Corporativo puede ver FinOps pero NO modificar cuotas
    const deniedGlobal = saveAiPlanQuotaDefaults(db, directorSession, {
      STARTER_EPA: 500,
      PRO_MULTI_SITE: 2000,
      ENTERPRISE_AI: 8000,
      reason: 'Intento no autorizado',
    });
    assert.equal(deniedGlobal.success, false);

    // Admin Maestro ajusta cuotas estándar globales con motivo auditable
    const savedGlobal = saveAiPlanQuotaDefaults(db, ownerSession, {
      STARTER_EPA: 400,
      PRO_MULTI_SITE: 1800,
      ENTERPRISE_AI: 7000,
      reason: 'Actualización de capacidad comercial Q4',
    });
    assert.equal(savedGlobal.success, true);
    assert.equal(savedGlobal.plan_defaults.STARTER_EPA, 400);

    const snapAfterGlobal = resolveRayitoQuotaSnapshot(tenant, { increment: false, db });
    assert.equal(snapAfterGlobal.max_queries, 400);

    // Admin Maestro define cuota personalizada para empresa individual
    const customRes = setTenantCustomAiQuota(db, ownerSession, {
      tenant_id: tenant.tenant_id,
      custom_quota: 950,
      topup_delta: 250,
      reason: 'Bonificación de auditoría de recertificación S20.20',
    });
    assert.equal(customRes.success, true);
    assert.equal(customRes.quota_snapshot.max_queries, 1200); // 950 custom + 250 topup

    // Monitor FinOps refleja ahorro real por caché semántico y márgenes
    const finops = getAiFinOpsMonitorWorkspace(db, ownerSession);
    assert.equal(finops.success, true);
    assert.equal(finops.can_manage_quotas, true);
    assert.equal(finops.summary.total_cache_hits_month >= 80, true);
    assert.equal(finops.summary.cache_savings_pct > 0, true);
    const tenantRow = finops.tenants.find((r: { tenant_id: string }) => r.tenant_id === tenant.tenant_id);
    assert.ok(tenantRow);
    assert.equal(tenantRow.custom_quota, 950);
    assert.equal(tenantRow.topup_balance, 250);
  });

  it('monta las 3 vistas en Comercial y Ventas, Mesa de Soporte Operativo, Dirección Corporativa y Panel Maestro', () => {
    const domainSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/executive/DomainAreaConfigView.tsx'),
      'utf8'
    );
    const helpdeskSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/support/ControlPlaneHelpdeskPanel.tsx'),
      'utf8'
    );
    const corpSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/executive/CorporateDirectionViews.tsx'),
      'utf8'
    );
    const masterSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/executive/MasterCatalogSuppliersView.tsx'),
      'utf8'
    );

    assert.ok(domainSrc.includes('CommercialAiRadarPanel'));
    assert.ok(domainSrc.includes('AiFinOpsQuotaMonitorPanel'));
    assert.ok(helpdeskSrc.includes('SupportAiActivationQueuePanel'));
    assert.ok(corpSrc.includes('AiFinOpsQuotaMonitorPanel'));
    assert.ok(masterSrc.includes('AiFinOpsQuotaMonitorPanel'));
  });
});
