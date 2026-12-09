import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  RTLS_LOW_BATTERY_THRESHOLD_PCT,
  RTLS_VENDOR_CATALOG,
  detectSignalLostTags,
  evaluateRtlsTelemetryEvent,
  hashGatewayApiKey,
  normalizeVendorTelemetryPayload,
  verifyGatewayApiKey,
} from '../src/domain/services/RtlsTelemetryService';
import type { RtlsAssetTagDto, RtlsGatewayDto } from '../src/domain/contracts/sharedDomain';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import {
  acknowledgeRtlsTagAlert,
  authenticateRtlsGateway,
  buildRtlsLiveSnapshot,
  ingestRtlsTelemetryBatch,
  normalizeVendorPayload,
  saveRtlsAssetTagRecord,
  saveRtlsGatewayRecord,
  simulateRtlsTelemetryScenario,
  testRtlsGatewayVendorConnection,
} from '../cloud-simulator-api/rtlsEngine.mjs';

const ROOT = process.cwd();

describe('Unit 17 — Sprint 4: Motor RTLS IoT (BLE / RFID UHF / UWB), Geocercas y Simulador', () => {
  describe('1. Migración SQL 010_rtls_iot_telemetry_engine.sql con FORCE RLS', () => {
    it('define rtls_gateways, rtls_asset_tags y rtls_telemetry_events con FORCE ROW LEVEL SECURITY', () => {
      const sqlPath = path.join(ROOT, 'database/migrations/010_rtls_iot_telemetry_engine.sql');
      assert.equal(fs.existsSync(sqlPath), true, 'Debe existir migración 010_rtls_iot_telemetry_engine.sql');
      const sql = fs.readFileSync(sqlPath, 'utf8');

      for (const tbl of ['rtls_gateways', 'rtls_asset_tags', 'rtls_telemetry_events']) {
        assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}`), `Falta tabla ${tbl}`);
        assert.match(sql, new RegExp(`ALTER TABLE public\\.${tbl}\\s+ENABLE ROW LEVEL SECURITY`), `Falta ENABLE RLS en ${tbl}`);
        assert.match(sql, new RegExp(`ALTER TABLE public\\.${tbl}\\s+FORCE ROW LEVEL SECURITY`), `Falta FORCE RLS en ${tbl}`);
      }
      assert.match(sql, /current_setting\('app\.current_tenant_id',\s*true\)/);
    });
  });

  describe('2. RtlsTelemetryService: X-Gateway-Key, Geocercas, Batería Baja y Señal Perdida', () => {
    it('hashea y verifica X-Gateway-Key con SHA-256 (Web Crypto) rechazando llaves inválidas', async () => {
      const hash = await hashGatewayApiKey('gw_prod_secret_key_9911');
      assert.match(hash, /^[0-9a-f]{64}$/);
      assert.equal(await verifyGatewayApiKey('gw_prod_secret_key_9911', hash), true);
      assert.equal(await verifyGatewayApiKey('gw_wrong_secret_key_0000', hash), false);
      assert.equal(await verifyGatewayApiKey('', hash), false);
    });

    it('detecta salida no autorizada por Portal RFID UHF, salida de zona EPA y batería baja (<15%)', () => {
      const portalGateway: RtlsGatewayDto = {
        id_gateway: 'GW-EPA-RFID-PORTAL-01',
        tenant_id: 'TNT-ELECTRO-01',
        id_planta: 'PLT-AZT-01',
        id_area: 'AREA-SMT-01',
        nombre: 'Portal RFID Norte',
        tecnologia: 'RFID_UHF',
        rol_fisico: 'PORTAL_ACCESO_EPA',
        x_pct: 88,
        y_pct: 18,
        estado_conexion: 'ONLINE',
        activo: true,
      };
      const bleGateway: RtlsGatewayDto = {
        id_gateway: 'GW-SMT-BLE-01',
        tenant_id: 'TNT-ELECTRO-01',
        id_planta: 'PLT-AZT-01',
        id_area: 'AREA-SMT-01',
        nombre: 'Lector BLE SMT',
        tecnologia: 'BLE',
        rol_fisico: 'ZONA_READER',
        x_pct: 30,
        y_pct: 40,
        estado_conexion: 'ONLINE',
        activo: true,
      };
      const restrictedTag: RtlsAssetTagDto = {
        id_tag: 'TAG-005',
        tenant_id: 'TNT-ELECTRO-01',
        id_planta: 'PLT-AZT-01',
        id_activo: 'ESD-0005',
        tag_mac_epc: 'EPC:3034257BF7194E4000001A85',
        tecnologia: 'RFID_UHF',
        bateria_pct: 85,
        ultimo_rssi_dbm: -55,
        permite_salida_zona: false,
        geofence_zone_id: 'AREA-SMT-01',
        ultima_zona_id: 'AREA-SMT-01',
        live_x: 34,
        live_y: 44,
        tracking_status: 'EN_ZONA',
        alerta_geofence: false,
        activo: true,
      };

      // 1) Cruce de Portal RFID sin permiso -> PORTAL_EXIT_ALERT + webhook rtls.geofence_breach
      const exitRes = evaluateRtlsTelemetryEvent({
        tag: restrictedTag,
        gateway: portalGateway,
        event: {
          tag_mac_epc: restrictedTag.tag_mac_epc,
          live_x: 88,
          live_y: 18,
          rssi_dbm: -45,
          portal_direction: 'EXIT',
        },
        eventId: 'EV-01',
      });
      assert.equal(exitRes.geofenceBreach, true);
      assert.equal(exitRes.eventRecord.event_type, 'PORTAL_EXIT_ALERT');
      assert.equal(exitRes.updatedTag.tracking_status, 'ALERTA_GEOCERCA');
      assert.equal(exitRes.webhookEventType, 'rtls.geofence_breach');

      // 2) Activo con permiso de salida cruza portal sin alerta
      const allowedRes = evaluateRtlsTelemetryEvent({
        tag: { ...restrictedTag, permite_salida_zona: true },
        gateway: portalGateway,
        event: {
          tag_mac_epc: restrictedTag.tag_mac_epc,
          live_x: 88,
          live_y: 18,
          portal_direction: 'EXIT',
        },
        eventId: 'EV-02',
      });
      assert.equal(allowedRes.geofenceBreach, false);
      assert.equal(allowedRes.updatedTag.tracking_status, 'EN_ZONA');

      // 3) Batería baja (< 15%) -> LOW_BATTERY + webhook rtls.low_battery
      assert.equal(RTLS_LOW_BATTERY_THRESHOLD_PCT, 15);
      const lowBatRes = evaluateRtlsTelemetryEvent({
        tag: restrictedTag,
        gateway: bleGateway,
        event: {
          tag_mac_epc: restrictedTag.tag_mac_epc,
          live_x: 32,
          live_y: 42,
          battery_pct: 11,
          id_area_detectada: 'AREA-SMT-01',
        },
        eventId: 'EV-03',
      });
      assert.equal(lowBatRes.geofenceBreach, false);
      assert.equal(lowBatRes.lowBatteryAlert, true);
      assert.equal(lowBatRes.eventRecord.event_type, 'LOW_BATTERY');
      assert.equal(lowBatRes.updatedTag.tracking_status, 'BATERIA_BAJA');
      assert.equal(lowBatRes.webhookEventType, 'rtls.low_battery');

      // 4) Bloqueo cross-tenant FORCE RLS
      assert.throws(
        () =>
          evaluateRtlsTelemetryEvent({
            tag: { ...restrictedTag, tenant_id: 'TNT-OTRO-99' },
            gateway: bleGateway,
            event: { tag_mac_epc: restrictedTag.tag_mac_epc },
            eventId: 'EV-X',
          }),
        /FORCE_RLS_VIOLATION/
      );
    });

    it('detectSignalLostTags identifica tags silenciosos > 15 minutos sin falsos positivos', () => {
      const nowMs = Date.parse('2026-12-02T15:00:00Z');
      const freshTag: RtlsAssetTagDto = {
        id_tag: 'T-FRESH',
        tenant_id: 'TNT-ELECTRO-01',
        id_planta: 'PLT-AZT-01',
        id_activo: 'ESD-0001',
        tag_mac_epc: 'BLE:01',
        tecnologia: 'BLE',
        bateria_pct: 90,
        ultimo_rssi_dbm: -55,
        permite_salida_zona: false,
        live_x: 20,
        live_y: 30,
        tracking_status: 'EN_ZONA',
        alerta_geofence: false,
        last_seen_at: '2026-12-02T14:55:00Z',
        activo: true,
      };
      const staleTag: RtlsAssetTagDto = {
        ...freshTag,
        id_tag: 'T-STALE',
        id_activo: 'ESD-0002',
        last_seen_at: '2026-12-02T14:20:00Z',
      };

      const lost = detectSignalLostTags([freshTag, staleTag], nowMs, 15);
      assert.equal(lost.length, 1);
      assert.equal(lost[0].id_tag, 'T-STALE');
    });
  });

  describe('3. Motor IoT local (/v1/telemetry/rtls), Gestión Hardware y Simulador', () => {
    it('autentica por X-Gateway-Key, procesa ráfagas de telemetría y dispara alertas + notificaciones', () => {
      const db = createInitialDatabase();
      const tenant = db.tenants['TNT-ELECTRO-01'];

      // Llave inválida rechazada
      const badAuth = authenticateRtlsGateway(db, 'GW-EPA-RFID-PORTAL-01', 'wrong-key-1234', 'TNT-ELECTRO-01');
      assert.equal(badAuth.ok, false);
      assert.equal(badAuth.code, 'GATEWAY_KEY_INVALID');

      // Llave válida autenticada y aislada por tenant
      const goodAuth = authenticateRtlsGateway(db, 'GW-EPA-RFID-PORTAL-01', 'gw_demo_rfid_portal_01', 'TNT-ELECTRO-01');
      assert.equal(goodAuth.ok, true);
      assert.equal(goodAuth.tenant.tenant_id, 'TNT-ELECTRO-01');

      // Ingesta de ráfaga con cruce de portal RFID no autorizado para ESD-0005
      const ingest = ingestRtlsTelemetryBatch(db, goodAuth.tenant, goodAuth.gateway, {
        gateway_id: 'GW-EPA-RFID-PORTAL-01',
        protocol: 'RFID_UHF',
        events: [
          {
            tag_mac_epc: 'EPC:3034257BF7194E4000001A85',
            live_x: 88,
            live_y: 18,
            rssi_dbm: -44,
            portal_direction: 'EXIT',
          },
        ],
      });
      assert.equal(ingest.success, true);
      assert.equal(ingest.processed_events, 1);
      assert.equal(ingest.geofence_alerts_triggered, 1);
      const asset5 = tenant.activos.find((a: { id_activo: string }) => a.id_activo === 'ESD-0005');
      assert.equal(asset5.estado, 'EN_TRANSITO');
      assert.ok(
        tenant.notificaciones.some((n: { tipo: string; id_activo: string }) => n.tipo === 'RTLS_GEOCERCA' && n.id_activo === 'ESD-0005'),
        'Debe notificar al supervisor ante violación de geocerca'
      );

      // Atender alerta restaura EN_ZONA y ACTIVO
      const ack = acknowledgeRtlsTagAlert(tenant, 'TAG-RFID-005');
      assert.equal(ack.success, true);
      assert.equal(ack.tag.alerta_geofence, false);
      assert.equal(asset5.estado, 'ACTIVO');
    });

    it('permite alta de Gateway (sin exponer hash), vinculación de Tag y simulación sin hardware', () => {
      const db = createInitialDatabase();
      const tenant = db.tenants['TNT-ELECTRO-01'];

      const gwRes = saveRtlsGatewayRecord(tenant, {
        nombre: 'Portal RFID Embarques Sur',
        tecnologia: 'RFID_UHF',
        rol_fisico: 'PORTAL_ACCESO_EPA',
        id_planta: 'PLT-AZT-01',
        id_area: 'AREA-ENS-02',
        x_pct: 90,
        y_pct: 78,
      });
      assert.equal(gwRes.success, true);
      assert.ok(gwRes.issued_api_key && gwRes.issued_api_key.startsWith('gw_'));
      assert.equal('api_key_hash' in gwRes.gateway, false, 'Nunca exponer api_key_hash en respuesta');

      const tagRes = saveRtlsAssetTagRecord(tenant, {
        id_activo: 'ESD-0002',
        tag_mac_epc: 'BLE:AA:BB:CC:DD:EE:02',
        tecnologia: 'BLE',
        permite_salida_zona: false,
        geofence_zone_id: 'AREA-SMT-01',
      });
      assert.equal(tagRes.success, true);

      const simBat = simulateRtlsTelemetryScenario(db, tenant, {
        scenario: 'LOW_BATTERY',
        id_activo: 'ESD-0002',
      });
      assert.equal(simBat.success, true);
      assert.equal(simBat.event.event_type, 'LOW_BATTERY');

      const simLost = simulateRtlsTelemetryScenario(db, tenant, {
        scenario: 'SIGNAL_LOST',
        id_activo: 'ESD-0002',
      });
      assert.equal(simLost.success, true);
      assert.equal(simLost.event.event_type, 'SIGNAL_LOST');

      const snap = buildRtlsLiveSnapshot(tenant, 'PLT-AZT-01');
      assert.equal(snap.success, true);
      assert.ok(snap.summary.total_gateways >= 4);
      assert.ok(snap.summary.signal_lost_tags >= 1);
      assert.ok(snap.gateways.every((g: Record<string, unknown>) => !('api_key_hash' in g)));
    });
  });

  describe('4. Traductores Plug & Play de Fabricantes (Zebra, Impinj, Cisco Meraki, Minew)', () => {
    it('traduce payloads reales de Zebra, Impinj, Cisco Meraki y Minew en RtlsTelemetryService', () => {
      assert.equal(RTLS_VENDOR_CATALOG.length, 5);

      // 1) Zebra FX9600 / FX7500 (tag_reads / idHex)
      const zebra = normalizeVendorTelemetryPayload({
        gateway_id: 'GW-ZEBRA-1',
        tag_reads: [{ idHex: '3034257BF7194E4000001A85', peakRssi: -46, antenna: 2, direction: 'EXIT' }],
      });
      assert.equal(zebra.vendor_detected, 'ZEBRA_FX');
      assert.equal(zebra.events.length, 1);
      assert.equal(zebra.events[0].tag_mac_epc, 'EPC:3034257BF7194E4000001A85');
      assert.equal(zebra.events[0].rssi_dbm, -46);
      assert.equal(zebra.events[0].portal_direction, 'EXIT');

      // 2) Impinj Speedway / R700 (tagInventoryEvent / epcHex / peakRssiCdbm -> dBm)
      const impinj = normalizeVendorTelemetryPayload({
        gateway_id: 'GW-IMPINJ-1',
        tagInventoryEvent: { epcHex: '3034257BF7194E4000001A85', peakRssiCdbm: -5200, antennaPort: 1 },
      });
      assert.equal(impinj.vendor_detected, 'IMPINJ_R700');
      assert.equal(impinj.events.length, 1);
      assert.equal(impinj.events[0].tag_mac_epc, 'EPC:3034257BF7194E4000001A85');
      assert.equal(impinj.events[0].rssi_dbm, -52);

      // 3) Cisco Meraki / Aruba (observations / clientMac)
      const meraki = normalizeVendorTelemetryPayload({
        gateway_id: 'GW-MERAKI-1',
        data: {
          apMac: '00:18:0A:11:22:33',
          observations: [{ clientMac: 'A4:C1:38:9F:11:03', rssi: -60, battery: 81, x: 35, y: 42 }],
        },
      });
      assert.equal(meraki.vendor_detected, 'CISCO_MERAKI_ARUBA');
      assert.equal(meraki.events.length, 1);
      assert.equal(meraki.events[0].tag_mac_epc, 'BLE:A4:C1:38:9F:11:03');
      assert.equal(meraki.events[0].battery_pct, 81);
      assert.equal(meraki.events[0].live_x, 35);

      // 4) Minew / Kontakt.io (mac / battery — objeto devices y arreglo raíz)
      const minewObj = normalizeVendorTelemetryPayload({
        gateway_id: 'GW-MINEW-1',
        devices: [{ mac: 'A4:C1:38:9F:11:03', rssi: -64, battery: 12 }],
      });
      assert.equal(minewObj.vendor_detected, 'MINEW_KONTAKT');
      assert.equal(minewObj.events[0].tag_mac_epc, 'BLE:A4:C1:38:9F:11:03');
      assert.equal(minewObj.events[0].battery_pct, 12);

      const minewArr = normalizeVendorTelemetryPayload([{ mac: 'A4:C1:38:9F:11:03', rssi: -59, battery: 77 }]);
      assert.equal(minewArr.vendor_detected, 'MINEW_KONTAKT');
      assert.equal(minewArr.events[0].battery_pct, 77);
    });

    it('ingesta payloads reales de Zebra, Impinj, Meraki y Minew directo en rtlsEngine y valida testRtlsGatewayVendorConnection', () => {
      const db = createInitialDatabase();
      const tenant = db.tenants['TNT-ELECTRO-01'];
      const rfidGw = tenant.rtlsGateways.find((g: { id_gateway: string }) => g.id_gateway === 'GW-EPA-RFID-PORTAL-01');
      const bleGw = tenant.rtlsGateways.find((g: { id_gateway: string }) => g.id_gateway === 'GW-SMT-BLE-01');

      // Zebra payload crudo con idHex sin prefijo -> hace match automático con EPC:3034... y dispara alerta EXIT
      const zebraIngest = ingestRtlsTelemetryBatch(db, tenant, rfidGw, {
        tag_reads: [{ idHex: '3034257BF7194E4000001A85', peakRssi: -43, direction: 'EXIT' }],
      });
      assert.equal(zebraIngest.success, true);
      assert.equal(zebraIngest.processed_events, 1);
      assert.equal(zebraIngest.geofence_alerts_triggered, 1);

      // Impinj payload crudo -> match automático + conversión centi-dBm
      const impinjNorm = normalizeVendorPayload({
        tagInventoryEvent: { epcHex: '3034257BF7194E4000001A85', peakRssiCdbm: -4900, portalDirection: 'ENTER' },
      });
      assert.equal(impinjNorm.vendor_detected, 'IMPINJ_R700');
      assert.equal(impinjNorm.events[0].rssi_dbm, -49);
      const impinjIngest = ingestRtlsTelemetryBatch(db, tenant, rfidGw, {
        tagInventoryEvent: { epcHex: '3034257BF7194E4000001A85', peakRssiCdbm: -4900, portalDirection: 'ENTER' },
      });
      assert.equal(impinjIngest.processed_events, 1);

      // Cisco Meraki payload crudo -> actualiza coordenadas y batería de ESD-0003
      const merakiIngest = ingestRtlsTelemetryBatch(db, tenant, bleGw, {
        data: {
          observations: [{ clientMac: 'A4:C1:38:9F:11:03', rssi: -57, battery: 74, x: 44, y: 55 }],
        },
      });
      assert.equal(merakiIngest.processed_events, 1);
      const bleTag = tenant.rtlsTags.find((t: { id_activo: string }) => t.id_activo === 'ESD-0003');
      assert.equal(bleTag.bateria_pct, 74);
      assert.equal(bleTag.live_x, 44);

      // Minew payload crudo con batería < 15% -> dispara alerta LOW_BATTERY
      const minewIngest = ingestRtlsTelemetryBatch(db, tenant, bleGw, {
        devices: [{ mac: 'A4:C1:38:9F:11:03', rssi: -66, battery: 11 }],
      });
      assert.equal(minewIngest.processed_events, 1);
      assert.equal(minewIngest.low_battery_alerts_triggered, 1);

      // Botón "Probar Conexión con Payload Real de esta Marca"
      for (const [gwId, vendor] of [
        ['GW-EPA-RFID-PORTAL-01', 'ZEBRA_FX'],
        ['GW-EPA-RFID-PORTAL-01', 'IMPINJ_R700'],
        ['GW-SMT-BLE-01', 'CISCO_MERAKI_ARUBA'],
        ['GW-SMT-BLE-01', 'MINEW_KONTAKT'],
      ]) {
        const testRes = testRtlsGatewayVendorConnection(db, tenant, { id_gateway: gwId, fabricante: vendor });
        assert.equal(testRes.success, true, `Fallo prueba de marca ${vendor}`);
        assert.equal(testRes.vendor_used, vendor);
        assert.equal(testRes.processed_events, 1);
      }
    });
  });
});
