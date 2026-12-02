import type {
  RtlsAssetTagDto,
  RtlsGatewayDto,
  RtlsGatewayRole,
  RtlsIngestEventInput,
  RtlsTechnology,
  RtlsTelemetryEventDto,
  RtlsTelemetryEventType,
  RtlsTrackingStatus,
  RtlsVendorProfile,
} from '../contracts/sharedDomain';
import { computeSha256Hex } from './StorageBrokerService';

/**
 * ============================================================================
 * 📡 RTLS TELEMETRY & GEOFENCING ENGINE (BLE / RFID UHF / UWB)
 * ============================================================================
 * Isomórfico (Web Crypto API — sin `node:crypto` ni `Buffer`, cero `any`):
 * - Autenticación per-gateway mediante hash SHA-256 de `X-Gateway-Key`.
 * - Evaluación en tiempo real de coordenadas (`live_x`, `live_y`), batería y RSSI.
 * - Motor de Geocercas EPA:
 *   1. Salida no autorizada por Portal RFID UHF (`PORTAL_EXIT_ALERT`) o cambio
 *      de zona no permitido (`GEOFENCE_BREACH`) cuando `permite_salida_zona = false`.
 *   2. Alerta de batería baja (`< 15%`) (`LOW_BATTERY`).
 *   3. Detección de pérdida de señal (`SIGNAL_LOST`) tras umbral de silencio.
 */

export const RTLS_LOW_BATTERY_THRESHOLD_PCT = 15;
export const RTLS_DEFAULT_SIGNAL_LOST_MINUTES = 15;

export interface RtlsVendorMetadata {
  vendor: RtlsVendorProfile;
  label: string;
  shortLabel: string;
  description: string;
  defaultTech: RtlsTechnology;
  defaultRole: RtlsGatewayRole;
  consolePathHint: string;
  setupSteps: readonly string[];
}

export const RTLS_VENDOR_CATALOG: ReadonlyArray<RtlsVendorMetadata> = [
  {
    vendor: 'NATIVE_JSON',
    label: 'Nativo (JSON Estándar TuPlataforma)',
    shortLabel: 'Nativo JSON',
    description: 'Integración directa para gateways propios, Node-RED o middleware PLC/MQTT.',
    defaultTech: 'UWB',
    defaultRole: 'ANCLA_UWB',
    consolePathHint: 'Cliente HTTP / Node-RED → POST JSON',
    setupSteps: [
      'Configura el destino HTTP POST hacia la URL del Webhook indicada en el Paso 1.',
      'Agrega el encabezado HTTP X-Gateway-Key con la llave secreta del Paso 2.',
      'Envía el arreglo JSON estándar { gateway_id, events: [{ tag_mac_epc, live_x, live_y, battery_pct }] }.',
    ],
  },
  {
    vendor: 'ZEBRA_FX',
    label: 'Zebra FX9600 / FX7500 (RFID UHF)',
    shortLabel: 'Zebra FX',
    description: 'Traduce automáticamente tag_reads / idHex / peakRssi desde lectores fijos Zebra IoT Connector.',
    defaultTech: 'RFID_UHF',
    defaultRole: 'PORTAL_ACCESO_EPA',
    consolePathHint: 'Consola Web Zebra → Communication → IoT Connector → HTTP POST',
    setupSteps: [
      'Entra a la consola web de tu lector Zebra FX9600 / FX7500 (IP local del puerto Ethernet).',
      'Navega a Communication → IoT Connector → Endpoints → Add HTTP POST Endpoint.',
      'Pega la URL del Paso 1, añade el header personalizado X-Gateway-Key del Paso 2 y activa Tag Data Events (JSON).',
    ],
  },
  {
    vendor: 'IMPINJ_R700',
    label: 'Impinj Speedway / R700 (RFID UHF)',
    shortLabel: 'Impinj R700',
    description: 'Traduce automáticamente tagInventoryEvent / epcHex / peakRssiCdbm del Impinj IoT Device Interface.',
    defaultTech: 'RFID_UHF',
    defaultRole: 'PORTAL_ACCESO_EPA',
    consolePathHint: 'Consola Impinj R700 → IoT Device Interface → HTTP Stream Webhook',
    setupSteps: [
      'Abre la consola web de tu lector Impinj R700 / Speedway y habilita IoT Device Interface (REST/HTTP).',
      'En Data Streaming → HTTP Push Destination, pega la URL del Webhook del Paso 1.',
      'Configura el encabezado X-Gateway-Key con la llave del Paso 2 y activa eventos tagInventoryEvent.',
    ],
  },
  {
    vendor: 'CISCO_MERAKI_ARUBA',
    label: 'Cisco Meraki / Aruba (BLE Gateways)',
    shortLabel: 'Meraki / Aruba',
    description: 'Traduce observations / clientMac / rssi directamente desde Access Points corporativos Wi-Fi/BLE.',
    defaultTech: 'BLE',
    defaultRole: 'ZONA_READER',
    consolePathHint: 'Meraki Dashboard → Network-wide → General → Scanning API (POST URL)',
    setupSteps: [
      'En Cisco Meraki Dashboard (o Aruba Central IoT Transport), entra a Network-wide → General → Location and Scanning.',
      'Habilita Scanning API v3 (Bluetooth / BLE) y pega la URL del Paso 1 como POST URL.',
      'Configura el encabezado X-Gateway-Key con la llave secreta del Paso 2 (sin requerir middleware adicional).',
    ],
  },
  {
    vendor: 'MINEW_KONTAKT',
    label: 'Minew / Kontakt.io (Beacons BLE)',
    shortLabel: 'Minew / Kontakt',
    description: 'Traduce automáticamente arreglos BLE con mac, battery y rssi desde gateways Minew G1/MG3 o Kontakt.',
    defaultTech: 'BLE',
    defaultRole: 'ZONA_READER',
    consolePathHint: 'Minew Gateway Config (G1/MG3) → Cloud Server → HTTP POST',
    setupSteps: [
      'Conéctate al panel web del gateway Minew (G1 / MG3 / MG4) o Kontakt.io Portal Gateway.',
      'Selecciona Protocolo HTTP(S) POST y pega la URL del Paso 1 en Server Address.',
      'En Custom Headers añade X-Gateway-Key con la llave secreta del Paso 2 y guarda para iniciar el streaming BLE.',
    ],
  },
];

export function getVendorMetadata(vendor?: RtlsVendorProfile | string | null): RtlsVendorMetadata {
  const found = RTLS_VENDOR_CATALOG.find((v) => v.vendor === vendor);
  return found || RTLS_VENDOR_CATALOG[0];
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function stripTagPrefix(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/^(?:EPC|BLE|UWB):/, '');
}

export function buildSampleVendorPayload(
  vendor: RtlsVendorProfile,
  gatewayId: string,
  sampleTagMacEpc = 'EPC:3034257BF7194E4000001A85'
): Record<string, unknown> {
  const cleanHex = stripTagPrefix(sampleTagMacEpc);
  if (vendor === 'ZEBRA_FX') {
    return {
      gateway_id: gatewayId,
      type: 'SIMPLE',
      timestamp: new Date().toISOString(),
      tag_reads: [
        {
          idHex: cleanHex,
          peakRssi: -47,
          antenna: 1,
          direction: 'PASS',
        },
      ],
    };
  }
  if (vendor === 'IMPINJ_R700') {
    return {
      gateway_id: gatewayId,
      hostname: 'impinj-r700-epa-01',
      timestamp: new Date().toISOString(),
      tagInventoryEvent: {
        epcHex: cleanHex,
        antennaPort: 1,
        peakRssiCdbm: -5100,
      },
    };
  }
  if (vendor === 'CISCO_MERAKI_ARUBA') {
    const mac = cleanHex.includes(':') ? cleanHex : 'A4:C1:38:9F:11:03';
    return {
      gateway_id: gatewayId,
      version: '3.0',
      type: 'BluetoothDevicesSeen',
      data: {
        apMac: '00:18:0A:88:11:22',
        observations: [
          {
            clientMac: mac,
            rssi: -58,
            battery: 86,
            x: 36,
            y: 48,
          },
        ],
      },
    };
  }
  if (vendor === 'MINEW_KONTAKT') {
    const mac = cleanHex.includes(':') ? cleanHex : 'A4:C1:38:9F:11:03';
    return {
      gateway_id: gatewayId,
      gatewayMac: 'AC:23:3F:C0:01:02',
      devices: [
        {
          mac,
          rssi: -61,
          battery: 79,
          x: 41,
          y: 52,
        },
      ],
    };
  }
  return {
    gateway_id: gatewayId,
    protocol: 'UWB',
    events: [
      {
        tag_mac_epc: sampleTagMacEpc,
        live_x: 42,
        live_y: 46,
        rssi_dbm: -50,
        battery_pct: 92,
      },
    ],
  };
}

/**
 * Traduce automáticamente payloads JSON reales de Zebra FX9600/FX7500,
 * Impinj Speedway/R700, Cisco Meraki/Aruba, Minew/Kontakt.io o formato Nativo
 * hacia nuestro arreglo canónico `RtlsIngestEventInput[]`.
 */
export function normalizeVendorTelemetryPayload(
  rawPayload: unknown,
  vendorHint?: RtlsVendorProfile
): {
  vendor_detected: RtlsVendorProfile;
  gateway_id?: string;
  events: RtlsIngestEventInput[];
} {
  // Soporte directo si Minew/Kontakt envía un arreglo JSON raíz
  if (Array.isArray(rawPayload)) {
    const events: RtlsIngestEventInput[] = [];
    for (const item of rawPayload) {
      const rec = asRecord(item);
      if (!rec) continue;
      const mac = String(rec.mac || rec.clientMac || '').trim();
      if (!mac) continue;
      events.push({
        tag_mac_epc: mac.toUpperCase(),
        rssi_dbm: asNumber(rec.rssi),
        battery_pct: asNumber(rec.battery ?? rec.batteryLevel),
        live_x: asNumber(rec.x ?? rec.live_x),
        live_y: asNumber(rec.y ?? rec.live_y),
      });
    }
    return { vendor_detected: 'MINEW_KONTAKT', events };
  }

  const root = asRecord(rawPayload);
  if (!root) {
    return { vendor_detected: vendorHint || 'NATIVE_JSON', events: [] };
  }

  const gatewayId = typeof root.gateway_id === 'string' ? root.gateway_id : undefined;
  const nestedData = asRecord(root.data);

  // 1. Zebra FX9600 / FX7500: tag_reads[] con idHex
  const zebraReads = Array.isArray(root.tag_reads)
    ? root.tag_reads
    : Array.isArray(nestedData?.tag_reads)
      ? nestedData.tag_reads
      : null;
  if (zebraReads) {
    const events: RtlsIngestEventInput[] = [];
    for (const item of zebraReads) {
      const rec = asRecord(item);
      if (!rec) continue;
      const hex = String(rec.idHex || rec.epc || '').trim().toUpperCase();
      if (!hex) continue;
      const dirRaw = String(rec.direction || rec.portal_direction || '').toUpperCase();
      const portalDir =
        dirRaw === 'EXIT' || dirRaw === 'ENTER' || dirRaw === 'PASS'
          ? (dirRaw as 'EXIT' | 'ENTER' | 'PASS')
          : undefined;
      events.push({
        tag_mac_epc: hex.startsWith('EPC:') ? hex : `EPC:${hex}`,
        rssi_dbm: asNumber(rec.peakRssi ?? rec.rssi),
        live_x: asNumber(rec.x ?? rec.live_x),
        live_y: asNumber(rec.y ?? rec.live_y),
        portal_direction: portalDir,
        metadata: { vendor: 'ZEBRA_FX', antenna: rec.antenna ?? null },
      });
    }
    return { vendor_detected: 'ZEBRA_FX', gateway_id: gatewayId, events };
  }

  // 2. Impinj Speedway / R700: tagInventoryEvent (objeto o arreglo) con epcHex y peakRssiCdbm
  const impinjSingle = asRecord(root.tagInventoryEvent);
  const impinjList = Array.isArray(root.tagInventoryEvents)
    ? root.tagInventoryEvents
    : impinjSingle
      ? [impinjSingle]
      : null;
  if (impinjList) {
    const events: RtlsIngestEventInput[] = [];
    for (const item of impinjList) {
      const rec = asRecord(item);
      if (!rec) continue;
      const hex = String(rec.epcHex || rec.epc || '').trim().toUpperCase();
      if (!hex) continue;
      const cdbm = asNumber(rec.peakRssiCdbm);
      const rssi = cdbm !== undefined ? Math.round(cdbm / 100) : asNumber(rec.rssi);
      const dirRaw = String(rec.portalDirection || rec.direction || '').toUpperCase();
      const portalDir =
        dirRaw === 'EXIT' || dirRaw === 'ENTER' || dirRaw === 'PASS'
          ? (dirRaw as 'EXIT' | 'ENTER' | 'PASS')
          : undefined;
      events.push({
        tag_mac_epc: hex.startsWith('EPC:') ? hex : `EPC:${hex}`,
        rssi_dbm: rssi,
        portal_direction: portalDir,
        metadata: { vendor: 'IMPINJ_R700', antennaPort: rec.antennaPort ?? null },
      });
    }
    return { vendor_detected: 'IMPINJ_R700', gateway_id: gatewayId, events };
  }

  // 3. Cisco Meraki / Aruba: data.observations[] o observations[] con clientMac
  const merakiObs = Array.isArray(nestedData?.observations)
    ? nestedData.observations
    : Array.isArray(root.observations)
      ? root.observations
      : null;
  if (merakiObs) {
    const events: RtlsIngestEventInput[] = [];
    for (const item of merakiObs) {
      const rec = asRecord(item);
      if (!rec) continue;
      const mac = String(rec.clientMac || rec.mac || '').trim().toUpperCase();
      if (!mac) continue;
      const loc = asRecord(rec.location);
      events.push({
        tag_mac_epc: mac.startsWith('BLE:') ? mac : `BLE:${mac}`,
        rssi_dbm: asNumber(rec.rssi),
        battery_pct: asNumber(rec.battery ?? rec.batteryLevel),
        live_x: asNumber(rec.x ?? loc?.x),
        live_y: asNumber(rec.y ?? loc?.y),
        metadata: { vendor: 'CISCO_MERAKI_ARUBA', apMac: nestedData?.apMac ?? null },
      });
    }
    return { vendor_detected: 'CISCO_MERAKI_ARUBA', gateway_id: gatewayId, events };
  }

  // 4. Minew / Kontakt.io: devices[] / items[] o payload plano con mac + battery
  const minewList = Array.isArray(root.devices)
    ? root.devices
    : Array.isArray(root.items)
      ? root.items
      : typeof root.mac === 'string'
        ? [root]
        : null;
  if (minewList) {
    const events: RtlsIngestEventInput[] = [];
    for (const item of minewList) {
      const rec = asRecord(item);
      if (!rec) continue;
      const mac = String(rec.mac || '').trim().toUpperCase();
      if (!mac) continue;
      events.push({
        tag_mac_epc: mac.startsWith('BLE:') ? mac : `BLE:${mac}`,
        rssi_dbm: asNumber(rec.rssi),
        battery_pct: asNumber(rec.battery ?? rec.batteryLevel),
        live_x: asNumber(rec.x ?? rec.live_x),
        live_y: asNumber(rec.y ?? rec.live_y),
        metadata: { vendor: 'MINEW_KONTAKT', gatewayMac: root.gatewayMac ?? null },
      });
    }
    return { vendor_detected: 'MINEW_KONTAKT', gateway_id: gatewayId, events };
  }

  // 5. Formato Nativo estándar
  const nativeEvents = Array.isArray(root.events) ? root.events : [];
  const events: RtlsIngestEventInput[] = [];
  for (const item of nativeEvents) {
    const rec = asRecord(item);
    if (!rec) continue;
    const tagId = String(rec.tag_mac_epc || rec.tag_id || '').trim().toUpperCase();
    if (!tagId) continue;
    const dirRaw = String(rec.portal_direction || '').toUpperCase();
    const portalDir =
      dirRaw === 'EXIT' || dirRaw === 'ENTER' || dirRaw === 'PASS'
        ? (dirRaw as 'EXIT' | 'ENTER' | 'PASS')
        : undefined;
    events.push({
      tag_mac_epc: tagId,
      rssi_dbm: asNumber(rec.rssi_dbm ?? rec.rssi),
      battery_pct: asNumber(rec.battery_pct ?? rec.battery),
      live_x: asNumber(rec.live_x ?? rec.coord_x_pct),
      live_y: asNumber(rec.live_y ?? rec.coord_y_pct),
      precision_metros: asNumber(rec.precision_metros),
      portal_direction: portalDir,
      id_area_detectada: typeof rec.id_area_detectada === 'string' ? rec.id_area_detectada : undefined,
    });
  }

  return {
    vendor_detected: vendorHint || 'NATIVE_JSON',
    gateway_id: gatewayId,
    events,
  };
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const cleanA = String(a || '').trim().toLowerCase();
  const cleanB = String(b || '').trim().toLowerCase();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  let diff = 0;
  for (let i = 0; i < cleanA.length; i++) {
    diff |= cleanA.charCodeAt(i) ^ cleanB.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashGatewayApiKey(rawKey: string): Promise<string> {
  const clean = String(rawKey || '').trim();
  if (clean.length < 8) {
    throw new Error('La llave X-Gateway-Key debe tener al menos 8 caracteres.');
  }
  return computeSha256Hex(`RTLS_GW_KEY_V1|${clean}`);
}

export async function verifyGatewayApiKey(
  rawKey: string | null | undefined,
  expectedHash: string | null | undefined
): Promise<boolean> {
  const cleanKey = String(rawKey || '').trim();
  const cleanHash = String(expectedHash || '').trim();
  if (!cleanKey || !cleanHash) return false;
  try {
    const computed = await hashGatewayApiKey(cleanKey);
    return constantTimeEqualHex(computed, cleanHash);
  } catch {
    return false;
  }
}

export function clampCoordPct(val: number | null | undefined, fallback = 50): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Number(Math.max(2, Math.min(98, val)).toFixed(2));
}

export interface EvaluatedRtlsEventResult {
  updatedTag: RtlsAssetTagDto;
  eventRecord: RtlsTelemetryEventDto;
  geofenceBreach: boolean;
  lowBatteryAlert: boolean;
  webhookEventType: 'rtls.geofence_breach' | 'rtls.low_battery' | null;
}

/**
 * Procesa una lectura individual de telemetría RTLS (BLE / RFID UHF / UWB),
 * actualiza la posición/batería del tag y evalúa geocercas + alertas.
 */
export function evaluateRtlsTelemetryEvent(params: {
  tag: RtlsAssetTagDto;
  gateway: RtlsGatewayDto;
  event: RtlsIngestEventInput;
  eventId: string;
  nowIso?: string;
}): EvaluatedRtlsEventResult {
  const { tag, gateway, event, eventId } = params;
  const nowIso = params.nowIso || new Date().toISOString();

  if (tag.tenant_id !== gateway.tenant_id) {
    throw new Error('FORCE_RLS_VIOLATION: El gateway y el tag RTLS pertenecen a distintos tenants.');
  }

  const nextX =
    typeof event.live_x === 'number'
      ? clampCoordPct(event.live_x, gateway.x_pct)
      : gateway.x_pct;
  const nextY =
    typeof event.live_y === 'number'
      ? clampCoordPct(event.live_y, gateway.y_pct)
      : gateway.y_pct;
  const nextBattery =
    typeof event.battery_pct === 'number' && Number.isFinite(event.battery_pct)
      ? Math.max(0, Math.min(100, Math.round(event.battery_pct)))
      : tag.bateria_pct;
  const nextRssi =
    typeof event.rssi_dbm === 'number' && Number.isFinite(event.rssi_dbm)
      ? Math.round(event.rssi_dbm)
      : tag.ultimo_rssi_dbm;
  const detectedArea = event.id_area_detectada ?? gateway.id_area ?? tag.ultima_zona_id ?? null;

  const isPortalExit =
    event.portal_direction === 'EXIT' ||
    (gateway.rol_fisico === 'PORTAL_ACCESO_EPA' &&
      event.portal_direction !== 'ENTER' &&
      event.portal_direction !== 'PASS');

  const isOutsideAssignedZone = Boolean(
    tag.geofence_zone_id && detectedArea && detectedArea !== tag.geofence_zone_id
  );

  const geofenceBreach = !tag.permite_salida_zona && (isPortalExit || isOutsideAssignedZone);
  const lowBatteryAlert =
    typeof nextBattery === 'number' && nextBattery < RTLS_LOW_BATTERY_THRESHOLD_PCT;

  let eventType: RtlsTelemetryEventType = 'COORDINATE_FIX';
  let trackingStatus: RtlsTrackingStatus = 'EN_ZONA';
  let mensaje = `Posición actualizada (${nextX}%, ${nextY}%) vía ${gateway.nombre} (${gateway.tecnologia}).`;

  if (geofenceBreach) {
    eventType = isPortalExit ? 'PORTAL_EXIT_ALERT' : 'GEOFENCE_BREACH';
    trackingStatus = 'ALERTA_GEOCERCA';
    mensaje = isPortalExit
      ? `ALERTA GEOCERCA: Activo ${tag.id_activo} cruzó portal RFID/EPA ${gateway.nombre} sin autorización de salida.`
      : `ALERTA GEOCERCA: Activo ${tag.id_activo} detectado fuera de su zona EPA asignada (${detectedArea}).`;
  } else if (lowBatteryAlert) {
    eventType = 'LOW_BATTERY';
    trackingStatus = 'BATERIA_BAJA';
    mensaje = `Batería baja (${nextBattery}%) en tag ${tag.tag_mac_epc} (${tag.id_activo}). Reemplazar celda pronto.`;
  } else if (typeof event.live_x !== 'number' && typeof event.live_y !== 'number') {
    eventType = 'ZONE_PRESENCE';
  }

  const updatedTag: RtlsAssetTagDto = {
    ...tag,
    bateria_pct: nextBattery,
    ultimo_rssi_dbm: nextRssi,
    ultima_zona_id: detectedArea,
    live_x: nextX,
    live_y: nextY,
    tracking_status: trackingStatus,
    alerta_geofence: geofenceBreach,
    last_seen_at: nowIso,
  };

  const eventRecord: RtlsTelemetryEventDto = {
    id_event: eventId,
    tenant_id: tag.tenant_id,
    id_planta: gateway.id_planta || tag.id_planta,
    id_gateway: gateway.id_gateway,
    gateway_nombre: gateway.nombre,
    id_tag: tag.id_tag,
    tag_mac_epc: tag.tag_mac_epc,
    id_activo: tag.id_activo,
    descripcion_activo: tag.descripcion_activo,
    tecnologia: gateway.tecnologia,
    event_type: eventType,
    id_area_detectada: detectedArea,
    live_x: nextX,
    live_y: nextY,
    rssi_dbm: nextRssi,
    bateria_pct: nextBattery,
    precision_metros: event.precision_metros ?? (gateway.tecnologia === 'UWB' ? 0.3 : gateway.tecnologia === 'BLE' ? 1.8 : 0.8),
    portal_direction: event.portal_direction ?? null,
    mensaje,
    recorded_at_utc: nowIso,
  };

  const webhookEventType = geofenceBreach
    ? 'rtls.geofence_breach'
    : lowBatteryAlert
      ? 'rtls.low_battery'
      : null;

  return {
    updatedTag,
    eventRecord,
    geofenceBreach,
    lowBatteryAlert,
    webhookEventType,
  };
}

/**
 * Identifica tags activos cuya última lectura superó `maxSilenceMinutes` (Signal Lost).
 */
export function detectSignalLostTags(
  tags: readonly RtlsAssetTagDto[],
  nowMs: number,
  maxSilenceMinutes = RTLS_DEFAULT_SIGNAL_LOST_MINUTES
): RtlsAssetTagDto[] {
  const cutoffMs = nowMs - Math.max(1, maxSilenceMinutes) * 60 * 1000;
  return tags.filter((tag) => {
    if (!tag.activo) return false;
    if (!tag.last_seen_at) return true;
    const seenMs = Date.parse(tag.last_seen_at);
    return !Number.isFinite(seenMs) || seenMs < cutoffMs;
  });
}
