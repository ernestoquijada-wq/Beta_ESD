import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  computeQrTriajeHmac,
  evaluateTriajeAccessPolicy,
  evaluateTriajeRateLimit,
  validateTriajeSubmission,
  verifyQrTriajeHmac,
} from '../src/domain/services/TriajeQrService';
import {
  buildAssetLifecycleProfile,
  buildDualCommercialRadar,
  computeComponentMtbfBreakdown,
  computeLinearLog10DriftSlope,
  estimateRulDaysToThreshold,
} from '../src/domain/services/AssetLifecycleService';
import type { GlobalPainTelemetryCluster, ZeroPiiKnowledgeGapSignal } from '../src/domain/contracts/sharedDomain';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import {
  buildDualCommercialRadarView,
  computeAssetLifecycleProfile,
  computeQrTriajeHmacSync,
  resetTriajeRateLimiterForTests,
  resolvePublicTriajeContext,
  resolveTriajeFindingAction,
  schedulePreventiveOrderRecord,
  submitTriajeFindingRecord,
} from '../cloud-simulator-api/sprint3Engine.mjs';

describe('Unit 16 — Sprint 3: Triaje QR (/report), Hoja de Vida RUL/MTBF y Radar Comercial B2B Dual', () => {
  describe('1. Triaje QR HMAC, Política Híbrida SSO y Rate-Limiting Anti-Spam', () => {
    it('firma y verifica tokens HMAC-SHA256 por tenant_id + id_activo y rechaza manipulaciones', async () => {
      const secret = 'test-qr-hmac-secret-v1';
      const token = await computeQrTriajeHmac('TNT-ELECTRO-01', 'ESD-0005', secret);
      assert.equal(token.length, 20);
      assert.equal(await verifyQrTriajeHmac('TNT-ELECTRO-01', 'ESD-0005', token, secret), true);
      // Cross-tenant o activo manipulado debe fallar
      assert.equal(await verifyQrTriajeHmac('TNT-RIVAL-99', 'ESD-0005', token, secret), false);
      assert.equal(await verifyQrTriajeHmac('TNT-ELECTRO-01', 'ESD-0001', token, secret), false);
      assert.equal(await verifyQrTriajeHmac('TNT-ELECTRO-01', 'ESD-0005', '00000000000000000000', secret), false);
    });

    it('aplica política híbrida: HMAC sin login por defecto y bloqueo estricto cuando require_sso_for_qr_report=true', () => {
      // Modo por defecto: QR firmado HMAC permitido sin login
      const defaultHmac = evaluateTriajeAccessPolicy({
        policy: { require_sso_for_qr_report: false },
        hasValidSsoSession: false,
        hmacValid: true,
      });
      assert.equal(defaultHmac.allowed, true);
      assert.equal(defaultHmac.origin, 'QR_HMAC_PUBLIC');

      // Sin HMAC y sin SSO: bloqueado
      const defaultUnsigned = evaluateTriajeAccessPolicy({
        policy: { require_sso_for_qr_report: false },
        hasValidSsoSession: false,
        hmacValid: false,
      });
      assert.equal(defaultUnsigned.allowed, false);
      assert.equal(defaultUnsigned.errorCode, 'INVALID_OR_MISSING_QR_HMAC');

      // Modo InfoSec estricto: HMAC sin SSO bloqueado
      const strictNoSso = evaluateTriajeAccessPolicy({
        policy: { require_sso_for_qr_report: true },
        hasValidSsoSession: false,
        hmacValid: true,
      });
      assert.equal(strictNoSso.allowed, false);
      assert.equal(strictNoSso.errorCode, 'SSO_REQUIRED_BY_TENANT_POLICY');

      // Modo InfoSec estricto con sesión SSO: permitido
      const strictWithSso = evaluateTriajeAccessPolicy({
        policy: { require_sso_for_qr_report: true },
        hasValidSsoSession: true,
        hmacValid: false,
      });
      assert.equal(strictWithSso.allowed, true);
      assert.equal(strictWithSso.origin, 'SSO_CORPORATIVO');
    });

    it('protege /report con rate-limiting deslizante anti-spam y valida campos obligatorios', () => {
      const now = 1_700_000_000_000;
      const r1 = evaluateTriajeRateLimit([], now, { windowMs: 600_000, maxRequests: 2 });
      assert.equal(r1.allowed, true);
      assert.equal(r1.remaining, 1);

      const r2 = evaluateTriajeRateLimit(r1.prunedTimestamps, now + 5_000, { windowMs: 600_000, maxRequests: 2 });
      assert.equal(r2.allowed, true);
      assert.equal(r2.remaining, 0);

      const r3 = evaluateTriajeRateLimit(r2.prunedTimestamps, now + 10_000, { windowMs: 600_000, maxRequests: 2 });
      assert.equal(r3.allowed, false);
      assert.ok(r3.retryAfterSeconds > 0);

      // Tras expirar ventana de 10 minutos vuelve a permitir
      const r4 = evaluateTriajeRateLimit(r2.prunedTimestamps, now + 610_000, { windowMs: 600_000, maxRequests: 2 });
      assert.equal(r4.allowed, true);

      const invalid = validateTriajeSubmission({
        id_activo: 'ESD-0005',
        motivo: 'EXTRAVIADO_FUERA_DE_ZONA',
        ubicacion_encontrada: 'x',
        reportado_por_nombre: '',
      });
      assert.equal(invalid.valid, false);
      assert.ok(invalid.errors.length >= 2);
    });

    it('flujo completo en API local: reporte HMAC -> EN_TRANSITO -> notificación supervisor -> conversión a CAPA en 1 clic', () => {
      resetTriajeRateLimiterForTests();
      const db = createInitialDatabase();
      const tenant = db.tenants['TNT-ELECTRO-01'];
      const hmac = computeQrTriajeHmacSync('TNT-ELECTRO-01', 'ESD-0001');

      // Contexto público solo expone datos mínimos del activo
      const ctx = resolvePublicTriajeContext(db, 'ESD-0001', hmac, false, 'TNT-ELECTRO-01');
      assert.equal(ctx.success, true);
      assert.equal(ctx.can_submit, true);
      assert.equal(ctx.hmac_valid, true);
      assert.equal('auditorias' in ctx, false);

      // Envío público sin login con firma HMAC válida
      const submit = submitTriajeFindingRecord(
        db,
        tenant,
        {
          id_activo: 'ESD-0001',
          hmac_token: hmac,
          motivo: 'EXTRAVIADO_FUERA_DE_ZONA',
          ubicacion_encontrada: 'Almacén Temporal Nave B',
          reportado_por_nombre: 'Ana Ruiz (#218)',
          reportado_por_area: 'Recibo Materiales',
          notas: 'Estación sin tapete colocado',
        },
        { hasValidSsoSession: false, clientIp: '10.0.0.45' }
      );
      assert.equal(submit.success, true);
      assert.equal(submit.finding.estado_hallazgo, 'HALLAZGO_EXTERNO');
      assert.equal(submit.finding.origen_acceso, 'QR_HMAC_PUBLIC');
      const asset = tenant.activos.find((a: { id_activo: string }) => a.id_activo === 'ESD-0001');
      assert.equal(asset.estado, 'EN_TRANSITO');
      assert.ok(
        tenant.notificaciones.some((n: { id_notificacion: string }) => n.id_notificacion.includes(submit.finding.id_hallazgo)),
        'Debe generar notificación al supervisor del área propietaria'
      );
      assert.ok(db.controlPlane.triajeLostSignals.length >= 1, 'Debe registrar señal Zero-PII de extravío');
      assert.ok(!JSON.stringify(db.controlPlane.triajeLostSignals[0]).includes('TNT-ELECTRO-01'));

      // Conversión a Ticket CAPA en 1 clic (idempotente)
      const session = { email: 'supervisor@electrotech-ems.com', rol: 'SUPERVISOR' };
      const conv1 = resolveTriajeFindingAction(tenant, session, {
        id_hallazgo: submit.finding.id_hallazgo,
        action: 'CONVERT_TO_CAPA',
      });
      assert.equal(conv1.success, true);
      assert.ok(conv1.id_ticket_capa);
      assert.equal(conv1.finding.estado_hallazgo, 'CONVERTIDO_A_CAPA');
      assert.equal(asset.estado, 'MANTENIMIENTO');

      const conv2 = resolveTriajeFindingAction(tenant, session, {
        id_hallazgo: submit.finding.id_hallazgo,
        action: 'CONVERT_TO_CAPA',
      });
      assert.equal(conv2.id_ticket_capa, conv1.id_ticket_capa, 'Conversión a CAPA debe ser idempotente');
    });
  });

  describe('2. Hoja de Vida del Activo — Motor Predictivo RUL & MTBF', () => {
    it('calcula pendiente de deriva log10/día y RUL exacto frente al umbral ANSI/ESD S20.20 (9.0)', () => {
      const dayMs = 24 * 60 * 60 * 1000;
      const t0 = Date.parse('2026-11-01T12:00:00Z');
      // Deriva lineal exacta de +0.05 log10 por día: día 0 -> 8.0, día 10 -> 8.5
      const slope = computeLinearLog10DriftSlope([
        { timestampMs: t0, valueLog10: 8.0 },
        { timestampMs: t0 + 5 * dayMs, valueLog10: 8.25 },
        { timestampMs: t0 + 10 * dayMs, valueLog10: 8.5 },
      ]);
      assert.equal(slope, 0.05);

      // Desde 8.5 hasta límite 9.0 a +0.05/día => exactamente 10.0 días de RUL
      const rul = estimateRulDaysToThreshold({
        latestLog10: 8.5,
        slopeLog10PerDay: slope,
        thresholdLog10: 9.0,
        mtbfDays: null,
        daysSinceLastFailure: null,
      });
      assert.equal(rul, 10);
    });

    it('calcula MTBF global y por componente intervenido y construye Hoja de Vida con alerta preventiva y línea de tiempo', () => {
      const tickets = [
        {
          id_ticket: 'TKT-01',
          estado: 'CERRADO',
          fecha_creacion: '2026-09-01T10:00:00Z',
          fecha_cierre: '2026-09-02T10:00:00Z',
          componente_afectado: 'EMISOR_IONIZADOR',
          causa_raiz: 'Desgaste en agujas emisoras',
          accion_correctiva_tipo: 'LIMPIEZA',
          medicion_cierre_log10: 7.4,
        },
        {
          id_ticket: 'TKT-02',
          estado: 'CERRADO',
          fecha_creacion: '2026-10-01T10:00:00Z',
          fecha_cierre: '2026-10-02T10:00:00Z',
          componente_afectado: 'EMISOR_IONIZADOR',
          causa_raiz: 'Oxidación recurrente en emisores',
          accion_correctiva_tipo: 'REEMPLAZO_PIEZA',
          medicion_cierre_log10: 7.5,
        },
        {
          id_ticket: 'TKT-03',
          estado: 'CERRADO',
          fecha_creacion: '2026-10-31T10:00:00Z',
          fecha_cierre: '2026-11-01T10:00:00Z',
          componente_afectado: 'EMISOR_IONIZADOR',
          causa_raiz: 'Acumulación de residuos SMT en agujas',
          accion_correctiva_tipo: 'LIMPIEZA',
          medicion_cierre_log10: 7.8,
        },
      ];

      const mtbf = computeComponentMtbfBreakdown(tickets);
      assert.equal(mtbf.overallMtbfDays, 30);
      assert.equal(mtbf.topCriticalComponent, 'EMISOR_IONIZADOR');
      assert.equal(mtbf.components[0].mtbf_dias, 30);

      const profile = buildAssetLifecycleProfile({
        asset: {
          id_activo: 'ESD-0003',
          descripcion: 'Ionizador SIMCO-03',
          tipo_activo: 'IONIZADOR',
          id_planta: 'PLT-AZT-01',
          id_area: 'AREA-SMT-01',
          estado: 'ACTIVO',
        },
        audits: [
          { id_auditoria: 'AUD-1', fecha: '2026-11-05T10:00:00Z', dictamen: 'CUMPLE', valor_log10: 8.2 },
          { id_auditoria: 'AUD-2', fecha: '2026-11-15T10:00:00Z', dictamen: 'CUMPLE', valor_log10: 8.6 },
        ],
        tickets,
        now: new Date('2026-11-22T10:00:00Z'),
      });

      assert.equal(profile.mtbf_dias, 30);
      // Quedan ~8 días por MTBF (30 - 22) y ~10 días por deriva log10 ((9.0-8.6)/0.04) => conservador ~8d
      assert.ok(profile.rul_dias_estimados !== null && profile.rul_dias_estimados <= 10);
      assert.ok(
        profile.riesgo_vida_util === 'PREVENTIVO_PROXIMO' ||
          profile.riesgo_vida_util === 'REEMPLAZO_INMINENTE'
      );
      assert.ok(profile.alerta_preventiva_sugerida && profile.alerta_preventiva_sugerida.includes('RUL'));
      assert.equal(profile.timeline.length, 5);
    });

    it('computeAssetLifecycleProfile + schedulePreventiveOrderRecord en API local son idempotentes', () => {
      const db = createInitialDatabase();
      const tenant = db.tenants['TNT-ELECTRO-01'];

      const res = computeAssetLifecycleProfile(tenant, 'ESD-0003');
      assert.equal(res.success, true);
      assert.equal(res.profile.id_activo, 'ESD-0003');
      assert.ok(res.profile.ordenes_preventivas.length >= 1);

      const ord1 = schedulePreventiveOrderRecord(tenant, {
        id_activo: 'ESD-0003',
        componente_objetivo: 'CABLE_TIERRA',
        fecha_programada: '2026-12-10T08:00:00Z',
      });
      const ord2 = schedulePreventiveOrderRecord(tenant, {
        id_activo: 'ESD-0003',
        componente_objetivo: 'CABLE_TIERRA',
        fecha_programada: '2026-12-10T08:00:00Z',
      });
      assert.equal(ord1.success, true);
      assert.equal(ord1.order.id_orden, ord2.order.id_orden, 'Orden preventiva debe respetar idempotency_key');
    });
  });

  describe('3. Radar Comercial B2B Dual (Control Plane SAAS_OWNER · Zero-PII · k >= 3)', () => {
    it('clasifica oportunidades en Motor 1 (Hardware/RTLS) y Motor 2 (Consultoría SOP) respetando k >= 3', () => {
      const clusters: GlobalPainTelemetryCluster[] = [
        {
          id_registro: 'CLU-HW-1',
          periodo_semana: '2026-W48',
          region_macro: 'LATAM',
          industria_vertical: 'EMS',
          tipo_senal: 'ASSET_LOST_TRIAJE',
          motor_comercial: 'HARDWARE_PRODUCTS',
          tipo_activo: 'CARRITO',
          norma_referencia: 'ANSI/ESD S20.20',
          cluster_hash: 'h1',
          etiqueta_canonica: 'Extravío frecuente de carritos SMT',
          frecuencia_eventos: 19,
          conteo_clientes_unicos: 4,
          metricas_json: {},
        },
        {
          id_registro: 'CLU-BELOW-K',
          periodo_semana: '2026-W48',
          region_macro: 'LATAM',
          industria_vertical: 'EMS',
          tipo_senal: 'CAPA_CLUSTER',
          motor_comercial: 'HARDWARE_PRODUCTS',
          tipo_activo: 'CAUTIN',
          norma_referencia: 'ANSI/ESD S20.20',
          cluster_hash: 'h2',
          etiqueta_canonica: 'Falla aislada con menos de 3 clientes (DEBE FILTRARSE)',
          frecuencia_eventos: 50,
          conteo_clientes_unicos: 2,
          metricas_json: {},
        },
        {
          id_registro: 'CLU-CS-1',
          periodo_semana: '2026-W48',
          region_macro: 'GLOBAL',
          industria_vertical: 'MEDICAL',
          tipo_senal: 'KNOWLEDGE_GAP',
          motor_comercial: 'CONSULTING_SERVICES',
          tipo_activo: 'STENCIL',
          norma_referencia: 'ANSI/ESD S20.20',
          cluster_hash: 'h3',
          etiqueta_canonica: 'Consultas sin SOP N1 sobre stencils SMT',
          frecuencia_eventos: 14,
          conteo_clientes_unicos: 3,
          metricas_json: {},
        },
      ];

      // 3 clientes distintos (blind HMACs distintos) para Knowledge Gaps en vivo -> pasa k >= 3
      const liveGaps: ZeroPiiKnowledgeGapSignal[] = ['hmac-a', 'hmac-b', 'hmac-c'].map((hmac, i) => ({
        signal_id: `KG-${i}`,
        periodo_semana: '2026-11-30',
        tipo_senal: 'KNOWLEDGE_GAP',
        motor_comercial: 'CONSULTING_SERVICES',
        tipo_activo: 'LUPA',
        etiqueta_canonica: 'Procedimiento de verificación ESD para lupas ópticas',
        blind_tenant_hmac: hmac,
        has_tenant_sop: false,
        max_similarity: 0.31,
        recorded_at_utc: '2026-12-02T12:00:00Z',
      }));

      const radar = buildDualCommercialRadar({
        clusters,
        knowledgeGapSignals: liveGaps,
        minKAnonymity: 3,
      });

      assert.equal(radar.success, true);
      // CLU-BELOW-K (k=2) debe haber sido excluido por privacidad k>=3
      assert.equal(radar.hardware_opportunities.length, 1);
      assert.equal(radar.hardware_opportunities[0].tipo_activo, 'CARRITO');
      assert.match(radar.hardware_opportunities[0].oferta_sugerida, /RTLS/i);

      // CLU-CS-1 + grupo en vivo LUPA (3 HMACs distintos)
      assert.equal(radar.consulting_opportunities.length, 2);
      assert.ok(radar.consulting_opportunities.some((o) => o.tipo_activo === 'LUPA'));
      assert.equal(radar.summary.k_anonymity_min_clients, 3);

      // Verifica también la vista del API local semilla
      const db = createInitialDatabase();
      const apiRadar = buildDualCommercialRadarView(db, 3);
      assert.equal(apiRadar.success, true);
      assert.ok(apiRadar.hardware_opportunities.length >= 2);
      assert.ok(apiRadar.consulting_opportunities.length >= 2);
      assert.ok(!JSON.stringify(apiRadar).includes('TNT-ELECTRO-01'), 'Zero-PII en Radar Dual');
    });
  });
});
