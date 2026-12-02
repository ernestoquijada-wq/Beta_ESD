import type {
  RtlsAssetTagDto,
  RtlsGatewayDto,
  RtlsIngestEventInput,
  RtlsTelemetryEventDto,
  RtlsTelemetryEventType,
  RtlsTrackingStatus,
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
