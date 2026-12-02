import crypto from 'node:crypto';
import { dispatchTenantWebhookEvent } from './webhookEngine.mjs';

export const RTLS_LOW_BATTERY_PCT = 15;
export const RTLS_SIGNAL_LOST_MINUTES = 15;

export function hashGatewayKeySync(rawKey) {
  return crypto
    .createHash('sha256')
    .update(`RTLS_GW_KEY_V1|${String(rawKey || '').trim()}`)
    .digest('hex');
}

export function maskGatewayKey(rawKey) {
  const s = String(rawKey || '').trim();
  if (s.length <= 8) return 'gw_••••';
  return `${s.slice(0, 6)}••••${s.slice(-4)}`;
}

function safeEqualHex(a, b) {
  const sA = String(a || '').trim().toLowerCase();
  const sB = String(b || '').trim().toLowerCase();
  if (!sA || sA.length !== sB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sA, 'utf8'), Buffer.from(sB, 'utf8'));
}

function clampPct(val, fallback = 50) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Number(Math.max(2, Math.min(98, n)).toFixed(2));
}

function stripTagPrefix(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/^(?:EPC|BLE|UWB):/, '');
}

function toFiniteNumber(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

/**
 * Traduce automáticamente payloads JSON reales de Zebra FX9600/FX7500,
 * Impinj Speedway/R700, Cisco Meraki/Aruba, Minew/Kontakt.io o formato Nativo
 * hacia nuestro arreglo interno `events[]`.
 */
export function normalizeVendorPayload(rawBody, vendorHint = 'NATIVE_JSON') {
  if (Array.isArray(rawBody)) {
    const events = rawBody
      .filter((r) => r && typeof r === 'object' && (r.mac || r.clientMac))
      .map((r) => ({
        tag_mac_epc: String(r.mac || r.clientMac).trim().toUpperCase(),
        rssi_dbm: toFiniteNumber(r.rssi),
        battery_pct: toFiniteNumber(r.battery ?? r.batteryLevel),
        live_x: toFiniteNumber(r.x ?? r.live_x),
        live_y: toFiniteNumber(r.y ?? r.live_y)
      }));
    return { vendor_detected: 'MINEW_KONTAKT', events };
  }

  if (!rawBody || typeof rawBody !== 'object') {
    return { vendor_detected: vendorHint || 'NATIVE_JSON', events: [] };
  }

  const nestedData = rawBody.data && typeof rawBody.data === 'object' ? rawBody.data : null;

  // 1. Zebra FX9600 / FX7500 (tag_reads / idHex)
  const zebraReads = Array.isArray(rawBody.tag_reads)
    ? rawBody.tag_reads
    : Array.isArray(nestedData?.tag_reads)
      ? nestedData.tag_reads
      : null;
  if (zebraReads) {
    const events = zebraReads
      .filter((r) => r && (r.idHex || r.epc))
      .map((r) => {
        const hex = String(r.idHex || r.epc).trim().toUpperCase();
        const dirRaw = String(r.direction || r.portal_direction || '').toUpperCase();
        return {
          tag_mac_epc: hex.startsWith('EPC:') ? hex : `EPC:${hex}`,
          rssi_dbm: toFiniteNumber(r.peakRssi ?? r.rssi),
          live_x: toFiniteNumber(r.x ?? r.live_x),
          live_y: toFiniteNumber(r.y ?? r.live_y),
          portal_direction: ['EXIT', 'ENTER', 'PASS'].includes(dirRaw) ? dirRaw : undefined
        };
      });
    return { vendor_detected: 'ZEBRA_FX', events };
  }

  // 2. Impinj Speedway / R700 (tagInventoryEvent / epcHex / peakRssiCdbm)
  const impinjList = Array.isArray(rawBody.tagInventoryEvents)
    ? rawBody.tagInventoryEvents
    : rawBody.tagInventoryEvent && typeof rawBody.tagInventoryEvent === 'object'
      ? [rawBody.tagInventoryEvent]
      : null;
  if (impinjList) {
    const events = impinjList
      .filter((r) => r && (r.epcHex || r.epc))
      .map((r) => {
        const hex = String(r.epcHex || r.epc).trim().toUpperCase();
        const cdbm = toFiniteNumber(r.peakRssiCdbm);
        const dirRaw = String(r.portalDirection || r.direction || '').toUpperCase();
        return {
          tag_mac_epc: hex.startsWith('EPC:') ? hex : `EPC:${hex}`,
          rssi_dbm: cdbm !== undefined ? Math.round(cdbm / 100) : toFiniteNumber(r.rssi),
          portal_direction: ['EXIT', 'ENTER', 'PASS'].includes(dirRaw) ? dirRaw : undefined
        };
      });
    return { vendor_detected: 'IMPINJ_R700', events };
  }

  // 3. Cisco Meraki / Aruba (observations / clientMac)
  const merakiObs = Array.isArray(nestedData?.observations)
    ? nestedData.observations
    : Array.isArray(rawBody.observations)
      ? rawBody.observations
      : null;
  if (merakiObs) {
    const events = merakiObs
      .filter((r) => r && (r.clientMac || r.mac))
      .map((r) => {
        const mac = String(r.clientMac || r.mac).trim().toUpperCase();
        const loc = r.location && typeof r.location === 'object' ? r.location : null;
        return {
          tag_mac_epc: mac.startsWith('BLE:') ? mac : `BLE:${mac}`,
          rssi_dbm: toFiniteNumber(r.rssi),
          battery_pct: toFiniteNumber(r.battery ?? r.batteryLevel),
          live_x: toFiniteNumber(r.x ?? loc?.x),
          live_y: toFiniteNumber(r.y ?? loc?.y)
        };
      });
    return { vendor_detected: 'CISCO_MERAKI_ARUBA', events };
  }

  // 4. Minew / Kontakt.io (devices / items / mac + battery)
  const minewList = Array.isArray(rawBody.devices)
    ? rawBody.devices
    : Array.isArray(rawBody.items)
      ? rawBody.items
      : typeof rawBody.mac === 'string'
        ? [rawBody]
        : null;
  if (minewList) {
    const events = minewList
      .filter((r) => r && r.mac)
      .map((r) => {
        const mac = String(r.mac).trim().toUpperCase();
        return {
          tag_mac_epc: mac.startsWith('BLE:') ? mac : `BLE:${mac}`,
          rssi_dbm: toFiniteNumber(r.rssi),
          battery_pct: toFiniteNumber(r.battery ?? r.batteryLevel),
          live_x: toFiniteNumber(r.x ?? r.live_x),
          live_y: toFiniteNumber(r.y ?? r.live_y)
        };
      });
    return { vendor_detected: 'MINEW_KONTAKT', events };
  }

  // 5. Formato Nativo estándar
  const nativeList = Array.isArray(rawBody.events) ? rawBody.events : [];
  return { vendor_detected: vendorHint || 'NATIVE_JSON', events: nativeList };
}

export function buildSampleVendorPayloadLocal(vendor, gatewayId, sampleTagMacEpc = 'EPC:3034257BF7194E4000001A85') {
  const cleanHex = stripTagPrefix(sampleTagMacEpc);
  if (vendor === 'ZEBRA_FX') {
    return {
      gateway_id: gatewayId,
      type: 'SIMPLE',
      timestamp: new Date().toISOString(),
      tag_reads: [{ idHex: cleanHex, peakRssi: -47, antenna: 1, direction: 'PASS' }]
    };
  }
  if (vendor === 'IMPINJ_R700') {
    return {
      gateway_id: gatewayId,
      hostname: 'impinj-r700-epa-01',
      timestamp: new Date().toISOString(),
      tagInventoryEvent: { epcHex: cleanHex, antennaPort: 1, peakRssiCdbm: -5100 }
    };
  }
  if (vendor === 'CISCO_MERAKI_ARUBA') {
    return {
      gateway_id: gatewayId,
      version: '3.0',
      type: 'BluetoothDevicesSeen',
      data: {
        apMac: '00:18:0A:88:11:22',
        observations: [{ clientMac: cleanHex, rssi: -58, battery: 86, x: 36, y: 48 }]
      }
    };
  }
  if (vendor === 'MINEW_KONTAKT') {
    return {
      gateway_id: gatewayId,
      gatewayMac: 'AC:23:3F:C0:01:02',
      devices: [{ mac: cleanHex, rssi: -61, battery: 79, x: 41, y: 52 }]
    };
  }
  return {
    gateway_id: gatewayId,
    protocol: 'UWB',
    events: [{ tag_mac_epc: sampleTagMacEpc, live_x: 42, live_y: 46, rssi_dbm: -50, battery_pct: 92 }]
  };
}

export function ensureTenantRtlsState(tenant) {
  if (!Array.isArray(tenant.rtlsGateways)) tenant.rtlsGateways = [];
  if (!Array.isArray(tenant.rtlsTags)) tenant.rtlsTags = [];
  if (!Array.isArray(tenant.rtlsEvents)) tenant.rtlsEvents = [];
}

/**
 * Autentica un Gateway IoT por `X-Gateway-Key` aislado estrictamente por `tenant_id`.
 */
export function authenticateRtlsGateway(db, gatewayId, rawGatewayKey, preferredTenantId) {
  const cleanGwId = String(gatewayId || '').trim();
  const cleanKey = String(rawGatewayKey || '').trim();
  if (!cleanGwId || !cleanKey) {
    return { ok: false, code: 'GATEWAY_AUTH_MISSING', error: 'Se requiere gateway_id y encabezado X-Gateway-Key.' };
  }

  const candidateTenants = preferredTenantId && db.tenants[preferredTenantId]
    ? [db.tenants[preferredTenantId]]
    : Object.values(db.tenants || {});

  const incomingHash = hashGatewayKeySync(cleanKey);

  for (const tenant of candidateTenants) {
    ensureTenantRtlsState(tenant);
    const gw = tenant.rtlsGateways.find((g) => g.id_gateway === cleanGwId && g.activo !== false);
    if (!gw) continue;
    if (safeEqualHex(incomingHash, gw.api_key_hash)) {
      return { ok: true, tenant, gateway: gw };
    }
    return { ok: false, code: 'GATEWAY_KEY_INVALID', error: 'X-Gateway-Key inválida para este gateway.' };
  }

  return { ok: false, code: 'GATEWAY_NOT_FOUND', error: `Gateway RTLS '${cleanGwId}' no registrado en el tenant.` };
}

/**
 * Procesa una ráfaga de telemetría RTLS (`POST /v1/telemetry/rtls`),
 * evalúa geocercas / batería baja, notifica al supervisor y dispara webhooks.
 */
export function ingestRtlsTelemetryBatch(db, tenant, gateway, batchPayload, nowIso = new Date().toISOString()) {
  ensureTenantRtlsState(tenant);
  const normalized = normalizeVendorPayload(batchPayload, gateway?.fabricante || 'NATIVE_JSON');
  const eventsInput = normalized.events;
  if (eventsInput.length === 0) {
    return { success: false, code: 'EMPTY_EVENTS', error: 'No se detectaron lecturas de tags válidas en el payload recibido.' };
  }

  gateway.estado_conexion = 'ONLINE';
  gateway.last_heartbeat_at = nowIso;

  const processed = [];
  let geofenceAlerts = 0;
  let lowBatteryAlerts = 0;

  for (const ev of eventsInput) {
    const mac = String(ev?.tag_mac_epc || ev?.tag_id || '').trim().toUpperCase();
    const macStripped = stripTagPrefix(mac);
    const tag = tenant.rtlsTags.find(
      (t) =>
        t.activo !== false &&
        (String(t.tag_mac_epc).toUpperCase() === mac ||
          stripTagPrefix(t.tag_mac_epc) === macStripped ||
          String(t.id_tag).toUpperCase() === mac)
    );
    if (!tag) continue;

    const asset = (tenant.activos || []).find((a) => a.id_activo === tag.id_activo);
    const nextX = typeof ev.live_x === 'number' ? clampPct(ev.live_x, gateway.x_pct) : gateway.x_pct;
    const nextY = typeof ev.live_y === 'number' ? clampPct(ev.live_y, gateway.y_pct) : gateway.y_pct;
    const nextBattery =
      typeof ev.battery_pct === 'number' && Number.isFinite(ev.battery_pct)
        ? Math.max(0, Math.min(100, Math.round(ev.battery_pct)))
        : tag.bateria_pct;
    const nextRssi =
      typeof ev.rssi_dbm === 'number' && Number.isFinite(ev.rssi_dbm)
        ? Math.round(ev.rssi_dbm)
        : tag.ultimo_rssi_dbm;
    const detectedArea = ev.id_area_detectada ?? gateway.id_area ?? tag.ultima_zona_id ?? null;

    const isPortalExit =
      ev.portal_direction === 'EXIT' ||
      (gateway.rol_fisico === 'PORTAL_ACCESO_EPA' &&
        ev.portal_direction !== 'ENTER' &&
        ev.portal_direction !== 'PASS');

    const isOutsideZone = Boolean(
      tag.geofence_zone_id && detectedArea && detectedArea !== tag.geofence_zone_id
    );

    const isBreach = !tag.permite_salida_zona && (isPortalExit || isOutsideZone);
    const isLowBattery = typeof nextBattery === 'number' && nextBattery < RTLS_LOW_BATTERY_PCT;

    let eventType = 'COORDINATE_FIX';
    let trackingStatus = 'EN_ZONA';
    let mensaje = `Posición en vivo (${nextX}%, ${nextY}%) vía ${gateway.nombre} (${gateway.tecnologia}).`;

    if (isBreach) {
      eventType = isPortalExit ? 'PORTAL_EXIT_ALERT' : 'GEOFENCE_BREACH';
      trackingStatus = 'ALERTA_GEOCERCA';
      geofenceAlerts += 1;
      mensaje = isPortalExit
        ? `ALERTA GEOCERCA: ${tag.id_activo} cruzó portal ${gateway.nombre} sin permiso de salida.`
        : `ALERTA GEOCERCA: ${tag.id_activo} detectado fuera de su zona EPA (${detectedArea}).`;
    } else if (isLowBattery) {
      eventType = 'LOW_BATTERY';
      trackingStatus = 'BATERIA_BAJA';
      lowBatteryAlerts += 1;
      mensaje = `Batería baja (${nextBattery}%) en tag ${tag.tag_mac_epc} (${tag.id_activo}).`;
    } else if (typeof ev.live_x !== 'number' && typeof ev.live_y !== 'number') {
      eventType = 'ZONE_PRESENCE';
    }

    // Actualiza estado en vivo del tag y coordenadas en el plano del activo
    tag.live_x = nextX;
    tag.live_y = nextY;
    tag.bateria_pct = nextBattery;
    tag.ultimo_rssi_dbm = nextRssi;
    tag.ultima_zona_id = detectedArea;
    tag.tracking_status = trackingStatus;
    tag.alerta_geofence = isBreach;
    tag.last_seen_at = nowIso;

    if (asset) {
      asset.coord_x = nextX;
      asset.coord_y = nextY;
      if (isBreach) {
        asset.estado = 'EN_TRANSITO';
      } else if (asset.estado === 'EN_TRANSITO') {
        asset.estado = 'ACTIVO';
      }
    }

    const eventRecord = {
      id_event: `EV-RTLS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      tenant_id: tenant.tenant_id,
      id_planta: gateway.id_planta || tag.id_planta,
      id_gateway: gateway.id_gateway,
      gateway_nombre: gateway.nombre,
      id_tag: tag.id_tag,
      tag_mac_epc: tag.tag_mac_epc,
      id_activo: tag.id_activo,
      descripcion_activo: asset?.descripcion || tag.id_activo,
      tecnologia: gateway.tecnologia,
      event_type: eventType,
      id_area_detectada: detectedArea,
      live_x: nextX,
      live_y: nextY,
      rssi_dbm: nextRssi,
      bateria_pct: nextBattery,
      precision_metros:
        ev.precision_metros ?? (gateway.tecnologia === 'UWB' ? 0.3 : gateway.tecnologia === 'BLE' ? 1.8 : 0.8),
      portal_direction: ev.portal_direction || null,
      mensaje,
      recorded_at_utc: nowIso
    };

    tenant.rtlsEvents.unshift(eventRecord);
    processed.push(eventRecord);

    if (isBreach) {
      tenant.notificaciones = Array.isArray(tenant.notificaciones) ? tenant.notificaciones : [];
      tenant.notificaciones.unshift({
        id_notificacion: `NOT-RTLS-${eventRecord.id_event}`,
        id_planta: eventRecord.id_planta,
        id_activo: tag.id_activo,
        tipo: 'RTLS_GEOCERCA',
        titulo: `Alerta RTLS Geocerca · ${tag.id_activo} (${gateway.tecnologia})`,
        mensaje,
        severidad: 'CRITICAL',
        leida: false,
        created_at: nowIso
      });
      dispatchTenantWebhookEvent(tenant, 'rtls.geofence_breach', {
        id_event: eventRecord.id_event,
        id_activo: tag.id_activo,
        tag_mac_epc: tag.tag_mac_epc,
        id_gateway: gateway.id_gateway,
        tecnologia: gateway.tecnologia,
        live_x: nextX,
        live_y: nextY,
        mensaje
      }).catch(() => {});
    } else if (isLowBattery) {
      dispatchTenantWebhookEvent(tenant, 'rtls.low_battery', {
        id_event: eventRecord.id_event,
        id_activo: tag.id_activo,
        tag_mac_epc: tag.tag_mac_epc,
        bateria_pct: nextBattery
      }).catch(() => {});
    }
  }

  if (tenant.rtlsEvents.length > 150) {
    tenant.rtlsEvents = tenant.rtlsEvents.slice(0, 150);
  }

  return {
    success: true,
    processed_events: processed.length,
    geofence_alerts_triggered: geofenceAlerts,
    low_battery_alerts_triggered: lowBatteryAlerts,
    events: processed
  };
}

export function buildRtlsLiveSnapshot(tenant, idPlantaFilter) {
  ensureTenantRtlsState(tenant);
  const areaMap = new Map((tenant.areas || []).map((a) => [a.id_area, a.nombre_area]));
  const assetMap = new Map((tenant.activos || []).map((a) => [a.id_activo, a]));
  const plantFilter =
    idPlantaFilter && idPlantaFilter !== 'ALL' && idPlantaFilter !== 'GLOBAL' ? idPlantaFilter : null;

  const gateways = tenant.rtlsGateways
    .filter((g) => !plantFilter || g.id_planta === plantFilter)
    .map(({ api_key_hash, ...rest }) => ({
      ...rest,
      nombre_area: rest.id_area ? areaMap.get(rest.id_area) || rest.id_area : 'Acceso General'
    }));

  const nowMs = Date.now();
  const silenceCutoff = nowMs - RTLS_SIGNAL_LOST_MINUTES * 60 * 1000;

  const tags = tenant.rtlsTags
    .filter((t) => !plantFilter || t.id_planta === plantFilter)
    .map((t) => {
      const asset = assetMap.get(t.id_activo);
      const seenMs = t.last_seen_at ? Date.parse(t.last_seen_at) : 0;
      const isSignalLost = t.tracking_status === 'SIN_SENAL' || (seenMs > 0 && seenMs < silenceCutoff);
      const effectiveStatus = t.alerta_geofence
        ? 'ALERTA_GEOCERCA'
        : isSignalLost
          ? 'SIN_SENAL'
          : typeof t.bateria_pct === 'number' && t.bateria_pct < RTLS_LOW_BATTERY_PCT
            ? 'BATERIA_BAJA'
            : 'EN_ZONA';
      return {
        ...t,
        tracking_status: effectiveStatus,
        descripcion_activo: asset?.descripcion || t.id_activo,
        tipo_activo: asset?.tipo_activo || 'ESTACION_ESD',
        geofence_zone_name: t.geofence_zone_id ? areaMap.get(t.geofence_zone_id) || t.geofence_zone_id : 'Sin restricción',
        ultima_zona_name: t.ultima_zona_id ? areaMap.get(t.ultima_zona_id) || t.ultima_zona_id : 'En tránsito'
      };
    });

  const recentEvents = tenant.rtlsEvents
    .filter((e) => !plantFilter || e.id_planta === plantFilter)
    .slice(0, 30);

  return {
    success: true,
    gateways,
    tags,
    recent_events: recentEvents,
    summary: {
      online_gateways: gateways.filter((g) => g.estado_conexion === 'ONLINE' && g.activo !== false).length,
      total_gateways: gateways.length,
      tracked_assets: tags.length,
      geofence_alerts: tags.filter((t) => t.tracking_status === 'ALERTA_GEOCERCA').length,
      low_battery_tags: tags.filter((t) => t.tracking_status === 'BATERIA_BAJA').length,
      signal_lost_tags: tags.filter((t) => t.tracking_status === 'SIN_SENAL').length
    }
  };
}

export function saveRtlsGatewayRecord(tenant, payload) {
  ensureTenantRtlsState(tenant);
  const nombre = String(payload?.nombre || '').trim();
  if (!nombre) return { success: false, error: 'El nombre del Gateway/Portal es obligatorio.' };
  const tech = ['BLE', 'RFID_UHF', 'UWB'].includes(payload?.tecnologia) ? payload.tecnologia : 'BLE';
  const role = ['ZONA_READER', 'PORTAL_ACCESO_EPA', 'ANCLA_UWB'].includes(payload?.rol_fisico)
    ? payload.rol_fisico
    : tech === 'RFID_UHF'
      ? 'PORTAL_ACCESO_EPA'
      : tech === 'UWB'
        ? 'ANCLA_UWB'
        : 'ZONA_READER';

  const idGateway =
    String(payload?.id_gateway || '').trim().toUpperCase() ||
    `GW-${tech.slice(0, 3)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const existingIdx = tenant.rtlsGateways.findIndex((g) => g.id_gateway === idGateway);
  const issuedRawKey =
    payload?.raw_api_key?.trim() ||
    (existingIdx < 0 ? `gw_${crypto.randomBytes(12).toString('hex')}` : null);

  const prev = existingIdx >= 0 ? tenant.rtlsGateways[existingIdx] : null;
  const allowedVendors = ['NATIVE_JSON', 'ZEBRA_FX', 'IMPINJ_R700', 'CISCO_MERAKI_ARUBA', 'MINEW_KONTAKT'];
  const vendor = allowedVendors.includes(payload?.fabricante)
    ? payload.fabricante
    : prev?.fabricante || (tech === 'RFID_UHF' ? 'ZEBRA_FX' : tech === 'BLE' ? 'CISCO_MERAKI_ARUBA' : 'NATIVE_JSON');
  const record = {
    id_gateway: idGateway,
    tenant_id: tenant.tenant_id,
    id_planta: String(payload?.id_planta || tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01'),
    id_area: payload?.id_area || null,
    nombre,
    fabricante: vendor,
    tecnologia: tech,
    rol_fisico: role,
    x_pct: clampPct(payload?.x_pct, 50),
    y_pct: clampPct(payload?.y_pct, 50),
    api_key_hash: issuedRawKey ? hashGatewayKeySync(issuedRawKey) : prev.api_key_hash,
    api_key_masked: issuedRawKey ? maskGatewayKey(issuedRawKey) : prev.api_key_masked,
    estado_conexion: payload?.estado_conexion || prev?.estado_conexion || 'ONLINE',
    last_heartbeat_at: new Date().toISOString(),
    activo: payload?.activo !== false
  };

  if (existingIdx >= 0) tenant.rtlsGateways[existingIdx] = record;
  else tenant.rtlsGateways.push(record);

  const { api_key_hash, ...safeGateway } = record;
  return { success: true, gateway: safeGateway, issued_api_key: issuedRawKey || undefined };
}

export function deleteRtlsGatewayRecord(tenant, idGateway) {
  ensureTenantRtlsState(tenant);
  const cleanId = String(idGateway || '').trim();
  tenant.rtlsGateways = tenant.rtlsGateways.filter((g) => g.id_gateway !== cleanId);
  return { success: true, id: cleanId };
}

export function saveRtlsAssetTagRecord(tenant, payload) {
  ensureTenantRtlsState(tenant);
  const idActivo = String(payload?.id_activo || '').trim().toUpperCase();
  const tagMac = String(payload?.tag_mac_epc || '').trim().toUpperCase();
  if (!idActivo || !tagMac) {
    return { success: false, error: 'Selecciona un activo ESD y especifica su MAC BLE / EPC RFID / EUI UWB.' };
  }
  const asset = (tenant.activos || []).find((a) => String(a.id_activo).toUpperCase() === idActivo);
  if (!asset) {
    return { success: false, error: `Activo '${idActivo}' no encontrado.` };
  }

  const tech = ['BLE', 'RFID_UHF', 'UWB'].includes(payload?.tecnologia) ? payload.tecnologia : 'RFID_UHF';
  const existingIdx = tenant.rtlsTags.findIndex(
    (t) => t.id_activo === asset.id_activo || (payload?.id_tag && t.id_tag === payload.id_tag)
  );
  const prev = existingIdx >= 0 ? tenant.rtlsTags[existingIdx] : null;
  const idTag = prev?.id_tag || `TAG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const record = {
    id_tag: idTag,
    tenant_id: tenant.tenant_id,
    id_planta: payload?.id_planta || asset.id_planta,
    id_activo: asset.id_activo,
    tag_mac_epc: tagMac,
    tecnologia: tech,
    bateria_pct:
      typeof payload?.bateria_pct === 'number'
        ? Math.max(0, Math.min(100, Math.round(payload.bateria_pct)))
        : prev?.bateria_pct ?? (tech === 'RFID_UHF' ? null : 92),
    ultimo_rssi_dbm: prev?.ultimo_rssi_dbm ?? -58,
    permite_salida_zona: Boolean(payload?.permite_salida_zona),
    geofence_zone_id: payload?.geofence_zone_id !== undefined ? payload.geofence_zone_id : asset.id_area,
    ultima_zona_id: prev?.ultima_zona_id || asset.id_area,
    live_x: typeof payload?.live_x === 'number' ? clampPct(payload.live_x) : prev?.live_x ?? asset.coord_x ?? 45,
    live_y: typeof payload?.live_y === 'number' ? clampPct(payload.live_y) : prev?.live_y ?? asset.coord_y ?? 45,
    tracking_status: prev?.tracking_status || 'EN_ZONA',
    alerta_geofence: Boolean(prev?.alerta_geofence),
    last_seen_at: new Date().toISOString(),
    activo: payload?.activo !== false
  };

  if (existingIdx >= 0) tenant.rtlsTags[existingIdx] = record;
  else tenant.rtlsTags.push(record);

  return { success: true, tag: record };
}

export function deleteRtlsAssetTagRecord(tenant, idTag) {
  ensureTenantRtlsState(tenant);
  const cleanId = String(idTag || '').trim();
  tenant.rtlsTags = tenant.rtlsTags.filter((t) => t.id_tag !== cleanId);
  return { success: true, id: cleanId };
}

export function simulateRtlsTelemetryScenario(db, tenant, payload) {
  ensureTenantRtlsState(tenant);
  const idActivo = String(payload?.id_activo || '').trim().toUpperCase();
  const tag = tenant.rtlsTags.find((t) => t.id_activo === idActivo);
  if (!tag) {
    return { success: false, error: `El activo '${idActivo}' no tiene un tag RTLS vinculado.` };
  }

  const scenario = String(payload?.scenario || 'MOVE_INSIDE_ZONE').toUpperCase();
  const pickGateway = (preferredRole) =>
    tenant.rtlsGateways.find((g) => g.id_gateway === payload?.id_gateway) ||
    tenant.rtlsGateways.find((g) => g.rol_fisico === preferredRole) ||
    tenant.rtlsGateways[0];

  if (scenario === 'SIGNAL_LOST') {
    const staleIso = new Date(Date.now() - 45 * 60 * 1000).toISOString();
    tag.last_seen_at = staleIso;
    tag.tracking_status = 'SIN_SENAL';
    const gw = pickGateway('ZONA_READER');
    const ev = {
      id_event: `EV-RTLS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      tenant_id: tenant.tenant_id,
      id_planta: tag.id_planta,
      id_gateway: gw?.id_gateway || 'GW-SIM',
      gateway_nombre: gw?.nombre || 'Simulador RTLS',
      id_tag: tag.id_tag,
      tag_mac_epc: tag.tag_mac_epc,
      id_activo: tag.id_activo,
      tecnologia: tag.tecnologia,
      event_type: 'SIGNAL_LOST',
      id_area_detectada: tag.ultima_zona_id,
      live_x: tag.live_x,
      live_y: tag.live_y,
      rssi_dbm: null,
      bateria_pct: tag.bateria_pct,
      precision_metros: null,
      portal_direction: null,
      mensaje: `Señal perdida (> 45 min sin heartbeat) para ${tag.id_activo} (${tag.tag_mac_epc}).`,
      recorded_at_utc: new Date().toISOString()
    };
    tenant.rtlsEvents.unshift(ev);
    dispatchTenantWebhookEvent(tenant, 'rtls.signal_lost', {
      id_activo: tag.id_activo,
      tag_mac_epc: tag.tag_mac_epc,
      last_seen_at: staleIso
    }).catch(() => {});
    return { success: true, event: ev, tag };
  }

  if (scenario === 'PORTAL_EXIT_BREACH') {
    const portalGw = pickGateway('PORTAL_ACCESO_EPA');
    if (!portalGw) return { success: false, error: 'Registra primero un Portal RFID/Gateway.' };
    // Garantizar política restrictiva para demostrar la alerta de geocerca
    tag.permite_salida_zona = false;
    const res = ingestRtlsTelemetryBatch(db, tenant, portalGw, {
      gateway_id: portalGw.id_gateway,
      events: [
        {
          tag_mac_epc: tag.tag_mac_epc,
          live_x: payload?.live_x ?? portalGw.x_pct,
          live_y: payload?.live_y ?? portalGw.y_pct,
          rssi_dbm: -46,
          battery_pct: tag.bateria_pct ?? 85,
          portal_direction: 'EXIT',
          id_area_detectada: 'ZONA_EXTERNA_NO_EPA'
        }
      ]
    });
    return { success: res.success, event: res.events?.[0], tag };
  }

  if (scenario === 'LOW_BATTERY') {
    const gw = pickGateway('ZONA_READER');
    if (!gw) return { success: false, error: 'Registra primero un Gateway.' };
    const res = ingestRtlsTelemetryBatch(db, tenant, gw, {
      gateway_id: gw.id_gateway,
      events: [
        {
          tag_mac_epc: tag.tag_mac_epc,
          live_x: tag.live_x ?? gw.x_pct,
          live_y: tag.live_y ?? gw.y_pct,
          rssi_dbm: -71,
          battery_pct: 9,
          id_area_detectada: tag.geofence_zone_id || gw.id_area
        }
      ]
    });
    return { success: res.success, event: res.events?.[0], tag };
  }

  // MOVE_INSIDE_ZONE o RETURN_TO_ZONE
  const gw = pickGateway('ZONA_READER');
  if (!gw) return { success: false, error: 'Registra primero un Gateway.' };
  const jitterX = clampPct(payload?.live_x ?? ((tag.live_x ?? 35) + (Math.random() * 14 - 7)), 35);
  const jitterY = clampPct(payload?.live_y ?? ((tag.live_y ?? 40) + (Math.random() * 14 - 7)), 40);
  const res = ingestRtlsTelemetryBatch(db, tenant, gw, {
    gateway_id: gw.id_gateway,
    events: [
      {
        tag_mac_epc: tag.tag_mac_epc,
        live_x: jitterX,
        live_y: jitterY,
        rssi_dbm: -54,
        battery_pct: scenario === 'RETURN_TO_ZONE' ? Math.max(85, tag.bateria_pct ?? 85) : tag.bateria_pct ?? 88,
        portal_direction: scenario === 'RETURN_TO_ZONE' ? 'ENTER' : undefined,
        id_area_detectada: tag.geofence_zone_id || gw.id_area
      }
    ]
  });
  return { success: res.success, event: res.events?.[0], tag };
}

export function acknowledgeRtlsTagAlert(tenant, idTag) {
  ensureTenantRtlsState(tenant);
  const tag = tenant.rtlsTags.find((t) => t.id_tag === idTag || t.id_activo === idTag);
  if (!tag) return { success: false, error: 'Tag RTLS no encontrado.' };
  tag.alerta_geofence = false;
  tag.tracking_status =
    typeof tag.bateria_pct === 'number' && tag.bateria_pct < RTLS_LOW_BATTERY_PCT
      ? 'BATERIA_BAJA'
      : 'EN_ZONA';
  tag.ultima_zona_id = tag.geofence_zone_id || tag.ultima_zona_id;
  tag.last_seen_at = new Date().toISOString();
  const asset = (tenant.activos || []).find((a) => a.id_activo === tag.id_activo);
  if (asset && asset.estado === 'EN_TRANSITO') {
    asset.estado = 'ACTIVO';
  }
  return { success: true, tag };
}

/**
 * Prueba en vivo del traductor de fabricante para un Gateway específico:
 * construye un payload JSON real de la marca elegida (Zebra, Impinj, Meraki, Minew o Nativo),
 * lo traduce con `normalizeVendorPayload` y lo ingesta en tiempo real.
 */
export function testRtlsGatewayVendorConnection(db, tenant, payload) {
  ensureTenantRtlsState(tenant);
  const idGateway = String(payload?.id_gateway || '').trim();
  const gateway = tenant.rtlsGateways.find((g) => g.id_gateway === idGateway);
  if (!gateway) {
    return { success: false, error: `Gateway '${idGateway}' no encontrado en el tenant.` };
  }

  const vendor = payload?.fabricante || gateway.fabricante || 'NATIVE_JSON';
  const matchingTag =
    tenant.rtlsTags.find((t) => t.activo !== false && t.tecnologia === gateway.tecnologia) ||
    tenant.rtlsTags.find((t) => t.activo !== false);

  const sampleTagMac =
    matchingTag?.tag_mac_epc ||
    (gateway.tecnologia === 'RFID_UHF'
      ? 'EPC:3034257BF7194E4000001A85'
      : 'BLE:A4:C1:38:9F:11:03');

  const rawVendorPayload = buildSampleVendorPayloadLocal(vendor, gateway.id_gateway, sampleTagMac);
  const translated = normalizeVendorPayload(rawVendorPayload, vendor);
  const ingestRes = ingestRtlsTelemetryBatch(db, tenant, gateway, rawVendorPayload);

  return {
    success: true,
    vendor_used: translated.vendor_detected,
    raw_vendor_payload: rawVendorPayload,
    translated_events: translated.events,
    processed_events: ingestRes.processed_events || 0,
    geofence_alerts_triggered: ingestRes.geofence_alerts_triggered || 0,
    message:
      ingestRes.processed_events > 0
        ? `Conexión verificada: payload ${translated.vendor_detected} traducido e ingestado (${ingestRes.processed_events} lectura en vivo para ${matchingTag?.id_activo || sampleTagMac}).`
        : `Traductor ${translated.vendor_detected} verificado (${translated.events.length} lectura traducida). Vincula un tag ${sampleTagMac} para reflejarlo en el plano.`
  };
}
