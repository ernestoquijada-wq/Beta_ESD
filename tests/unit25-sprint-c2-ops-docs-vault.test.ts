import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { evaluateCapaClosureQuality } from '../src/domain/services/CapaQualityGatekeeperService';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import {
  persistEvidenceToLocalVault,
  resolveLocalVaultFile,
} from '../cloud-simulator-api/vaultStorageEngine.mjs';
import {
  computeAssetLifecycleProfile,
  recomputeTenantPredictiveRisks,
  resolveTriajeFindingAction,
  submitTriajeFindingRecord,
} from '../cloud-simulator-api/sprint3Engine.mjs';
import { executeBiCanvasQueryForContext } from '../cloud-simulator-api/ola5Sprint2Engine.mjs';
import { evaluateTenantScheduledNotifications } from '../cloud-simulator-api/scheduleHelpers.mjs';

describe('Unit 25 — Sprint C2: Bóveda WORM /v1/vault, CAPA Ionizador/MFA, BI 360° Real, RUL/MTBF y Contactos de Turno', () => {
  it('1. Bóveda local WORM persiste bytes reales con SHA-256 y los sirve vía resolveLocalVaultFile', () => {
    const db = createInitialDatabase();
    const tenant = Object.values(db.tenants)[0] as typeof db.tenants[string];
    const session = { tenant_id: tenant.tenant_id, email: 'qa@azteca.com' };
    const sampleB64 = Buffer.from('evidencia-esd-s2020-real-png-bytes').toString('base64');

    const stored = persistEvidenceToLocalVault(db, tenant, session, {
      fileName: 'mesa-smt-04.png',
      mimeType: 'image/png',
      data_url: `data:image/png;base64,${sampleB64}`,
    });

    assert.ok(stored.vault_id.startsWith('VLT-'), 'Debe generar vault_id VLT-*');
    assert.ok(stored.storage_url.startsWith('/v1/vault/'), 'Debe emitir ruta /v1/vault/<id>');
    assert.equal(stored.sha256.length, 64, 'SHA-256 debe tener 64 hex chars');

    const resolved = resolveLocalVaultFile(db, stored.vault_id);
    assert.ok(resolved, 'Debe resolver el archivo persistido');
    assert.equal(resolved.meta.mime_type, 'image/png');
    assert.equal(resolved.meta.sha256, stored.sha256);
    assert.equal(resolved.buffer.toString('utf8'), 'evidencia-esd-s2020-real-png-bytes');

    // Limpiar archivo de prueba del disco
    const diskPath = path.join(process.cwd(), 'cloud-simulator-api', '.data', 'vault_storage', stored.disk_file);
    if (fs.existsSync(diskPath)) {
      fs.unlinkSync(diskPath);
    }
  });

  it('2. AI Gatekeeper soporta Ionizadores (±35 V STM3.1) sin exigir Ohmios y rechaza voltaje fuera de rango', () => {
    const passIonizer = evaluateCapaClosureQuality({
      tipo_activo: 'IONIZADOR',
      causa_raiz_categoria: 'DESCALIBRACION',
      componente_afectado: 'EMISOR_IONIZADOR',
      accion_correctiva_tipo: 'RECALIBRACION',
      causa_raiz: 'Acumulación de polvo y oxidación en agujas emisoras de tungsteno del ionizador SMT.',
      acciones_correctivas: 'Se limpiaron emisores con IPA grado electrónico y se calibró balance offset con CPM certificado ANSI/ESD STM3.1.',
      lectura_post_voltios: -12,
    });
    assert.equal(passIonizer.passed, true, `Esperaba passed=true, issues: ${passIonizer.issues.join('; ')}`);
    assert.ok(passIonizer.score >= 80);

    const failIonizer = evaluateCapaClosureQuality({
      tipo_activo: 'IONIZADOR',
      causa_raiz_categoria: 'DESCALIBRACION',
      componente_afectado: 'EMISOR_IONIZADOR',
      accion_correctiva_tipo: 'RECALIBRACION',
      causa_raiz: 'Emisor de ionizador con deriva severa en balance de voltaje.',
      acciones_correctivas: 'Limpieza de emisores de barra superior y verificación con monitor de placa cargada STM3.1.',
      lectura_post_voltios: 48,
    });
    assert.equal(failIonizer.passed, false);
    assert.ok(failIonizer.issues.some((msg) => /STM3\.1|voltaje/i.test(msg)));
  });

  it('3. Triaje convierte hallazgos con id_area real y recomputeTenantPredictiveRisks recalcula RUL/MTBF en vivo', () => {
    const db = createInitialDatabase();
    const tenant = Object.values(db.tenants)[0] as typeof db.tenants[string];
    const targetAsset = tenant.activos[0];

    const findingRes = submitTriajeFindingRecord(
      db,
      tenant,
      {
        id_activo: targetAsset.id_activo,
        ubicacion_encontrada: 'Pasillo Logística B',
        motivo: 'FUERA_DE_ZONA',
        reportado_por_nombre: 'Operador Piso',
        notas: 'Tapete desprendido encontrado fuera de celda SMT',
        evidencia_foto_url: '/v1/vault/VLT-DEMO-1',
      },
      { hasValidSsoSession: true, actorEmail: 'operador@azteca.com' }
    );
    assert.equal(findingRes.success, true, `Esperaba success=true, obtuvo: ${findingRes.error}`);

    const converted = resolveTriajeFindingAction(
      tenant,
      { email: 'sup@azteca.com', rol: 'SUPERVISOR' },
      { id_hallazgo: findingRes.finding.id_hallazgo, action: 'CONVERT_TO_CAPA' }
    );
    assert.equal(converted.success, true);
    assert.ok(converted.id_ticket_capa?.startsWith('TKT-TRJ-'));
    const createdTicket = tenant.tickets.find((t: { id_ticket: string }) => t.id_ticket === converted.id_ticket_capa);
    assert.equal(createdTicket.id_area, targetAsset.id_area);

    const lifecycle = computeAssetLifecycleProfile(tenant, targetAsset.id_activo);
    assert.equal(lifecycle.success, true);
    assert.ok(lifecycle.profile, 'Debe devolver perfil de ciclo de vida del activo');
    assert.ok(lifecycle.profile.total_fallas_capa >= 1, 'Debe reflejar el CAPA convertido desde Triaje');

    const recomputed = recomputeTenantPredictiveRisks(tenant);
    assert.ok(Array.isArray(recomputed));
    assert.equal(tenant.predictiveRisks, recomputed);
  });

  it('4. BI Canvas 360° calcula tiempos reales en CAPA/RUL_MTBF y agrega uxFrictionEvents en vivo', () => {
    const db = createInitialDatabase();
    const tenant = Object.values(db.tenants)[0] as typeof db.tenants[string];
    const now = Date.now();
    tenant.tickets.push({
      id_ticket: 'TKT-BI-REAL-1',
      id_activo: tenant.activos[0].id_activo,
      id_planta: tenant.activos[0].id_planta,
      estado: 'CERRADO',
      origen: 'AUDITORIA',
      turno: 'Vespertino',
      componente_afectado: 'CABLE_TIERRA',
      fecha_creacion: new Date(now - 90 * 60000).toISOString(),
      fecha_cierre: new Date(now).toISOString(),
    });

    const capaRes = executeBiCanvasQueryForContext(db, tenant, { rol: 'CLIENT_ADMIN', tenant_id: tenant.tenant_id }, {
      dataset: 'CAPA',
      row_dimension: 'SHIFT',
      metric: 'AVG_CYCLE_MIN',
      plane_scope: 'TENANT',
    });
    assert.equal(capaRes.success, true);
    const vespRow = capaRes.series.find((r: { label: string }) => r.label === 'Vespertino');
    assert.ok(vespRow, 'Debe incluir turno Vespertino real');
    assert.equal(Math.round(vespRow.value), 90, 'Debe calcular 90 min reales y no el hardcoded 45');

    db.controlPlane.uxFrictionEvents = [
      { module_name: 'capa', event_type: 'VALIDATION_ERROR', duration_ms: 4200, tenant_id: tenant.tenant_id },
      { module_name: 'capa', event_type: 'VALIDATION_ERROR', duration_ms: 3800, tenant_id: tenant.tenant_id },
    ];
    const uxRes = executeBiCanvasQueryForContext(db, tenant, { rol: 'SAAS_OWNER', tenant_id: tenant.tenant_id }, {
      dataset: 'UX_FRICTION',
      row_dimension: 'COMPONENT',
      metric: 'COUNT',
      plane_scope: 'CONTROL',
    });
    assert.equal(uxRes.success, true);
    const valErr = uxRes.series.find((r: { label: string }) => r.label === 'VALIDATION_ERROR');
    assert.ok(valErr && valErr.value === 2, 'UX_FRICTION debe agregar eventos reales capturados');
  });

  it('5. evaluateTenantScheduledNotifications adjunta responsable de turno enriquecido y canal multicanal', () => {
    const db = createInitialDatabase();
    const tenant = Object.values(db.tenants)[0] as typeof db.tenants[string];
    const asset = tenant.activos[0];
    asset.proxima_auditoria = new Date(Date.now() - 3600_000).toISOString();
    tenant.notificaciones = [];
    tenant.turnosPlanta = [
      {
        id_turno: 'TRN-AREA-1',
        id_planta: asset.id_planta,
        id_area_o_nodo: asset.id_area,
        codigo_turno: 'T1',
        nombre_turno: 'Matutino SMT',
        hora_inicio: '00:00',
        hora_fin: '23:59',
        dias_operacion: [0, 1, 2, 3, 4, 5, 6],
        responsable_nombre: 'Ing. Laura Méndez',
        responsable_email: 'laura.mendez@azteca.com',
        responsable_telefono: '+52 33 1234 5678',
        responsable_extension: '4021',
        activo: true,
        orden: 1,
      },
    ];

    const created = evaluateTenantScheduledNotifications(tenant, new Date());
    const ntf = created.find((n: { id_activo: string }) => n.id_activo === asset.id_activo);
    assert.ok(ntf, 'Debe generar notificación vencida para el activo');
    assert.equal(ntf.canal, 'IN_APP_WHATSAPP_EMAIL');
    assert.equal(ntf.responsable_turno?.responsable_nombre, 'Ing. Laura Méndez');
    assert.equal(ntf.responsable_turno?.responsable_email, 'laura.mendez@azteca.com');
    assert.match(ntf.mensaje, /Ing\. Laura Méndez/);
  });
});
