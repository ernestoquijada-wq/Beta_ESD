const WEEKDAY_MAP = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function parseTimeToMinutes(hhmm, fallback = 0) {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const hh = Math.min(23, Math.max(0, Number(m[1])));
  const mm = Math.min(59, Math.max(0, Number(m[2])));
  return hh * 60 + mm;
}

export function formatMinutesToHHmm(totalMinutes) {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
}

export function getWallClockInTimezone(date, timeZone = 'America/Mexico_City') {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const parts = dtf.formatToParts(date);
    const getVal = (t) => parts.find((p) => p.type === t)?.value || '';
    const hourRaw = Number(getVal('hour'));
    return {
      year: Number(getVal('year')),
      month: Number(getVal('month')),
      day: Number(getVal('day')),
      hour: hourRaw === 24 ? 0 : hourRaw,
      minute: Number(getVal('minute')),
      weekday: WEEKDAY_MAP[getVal('weekday')] ?? date.getUTCDay()
    };
  } catch {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      weekday: date.getUTCDay()
    };
  }
}

function wallClockToUtcDate(year, month, day, hour, minute, timeZone) {
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const obs = getWallClockInTimezone(new Date(naiveUtcMs), timeZone);
  const obsMs = Date.UTC(obs.year, obs.month - 1, obs.day, obs.hour, obs.minute, 0, 0);
  return new Date(naiveUtcMs - (obsMs - naiveUtcMs));
}

export function isShiftOvernight(shift) {
  if (typeof shift.cruza_medianoche === 'boolean') return shift.cruza_medianoche;
  return parseTimeToMinutes(shift.hora_fin, 0) <= parseTimeToMinutes(shift.hora_inicio, 0);
}

export function resolveActiveShift(atDate, shifts, timeZone = 'America/Mexico_City') {
  const active = (shifts || [])
    .filter((s) => s.activo !== false)
    .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
  if (active.length === 0) return null;

  const clock = getWallClockInTimezone(atDate, timeZone);
  const curMin = clock.hour * 60 + clock.minute;
  const prevWd = (clock.weekday + 6) % 7;

  for (const sh of active) {
    const startMin = parseTimeToMinutes(sh.hora_inicio, 0);
    const endMin = parseTimeToMinutes(sh.hora_fin, 0);
    const overnight = isShiftOvernight(sh);
    const days = Array.isArray(sh.dias_operacion) && sh.dias_operacion.length > 0
      ? sh.dias_operacion
      : [0, 1, 2, 3, 4, 5, 6];

    if (!overnight) {
      if (days.includes(clock.weekday) && curMin >= startMin && curMin < endMin) return sh;
    } else {
      if (curMin >= startMin && days.includes(clock.weekday)) return sh;
      if (curMin < endMin && days.includes(prevWd)) return sh;
    }
  }
  return active[0];
}

export function computeNextScheduledAudit(referenceDate, rule, plantShifts = [], timeZone = 'America/Mexico_City') {
  const effectiveRule = rule || {
    frecuencia_tipo: 'SEMANAL',
    frecuencia_intervalo: 1,
    modo_horario: 'FLEXIBLE',
    aviso_previo_minutos: 1440
  };
  const interval = Math.max(1, Math.floor(Number(effectiveRule.frecuencia_intervalo) || 1));
  const mode = effectiveRule.modo_horario || 'FLEXIBLE';

  if (effectiveRule.frecuencia_tipo === 'POR_TURNO') {
    const applicable = Array.isArray(effectiveRule.turnos_aplicables) && effectiveRule.turnos_aplicables.length > 0
      ? effectiveRule.turnos_aplicables.map((c) => String(c).trim().toUpperCase())
      : ['ALL'];
    const useAll = applicable.includes('ALL');
    const candidates = (plantShifts || [])
      .filter((s) => s.activo !== false && (useAll || applicable.includes(String(s.codigo_turno).trim().toUpperCase())))
      .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));

    const effectiveShifts = candidates.length > 0 ? candidates : [
      { id_turno: 'DEF-T1', codigo_turno: 'T1', nombre_turno: 'Matutino', hora_inicio: '06:00', hora_fin: '14:00', dias_operacion: [0, 1, 2, 3, 4, 5, 6], orden: 1, activo: true },
      { id_turno: 'DEF-T2', codigo_turno: 'T2', nombre_turno: 'Vespertino', hora_inicio: '14:00', hora_fin: '22:00', dias_operacion: [0, 1, 2, 3, 4, 5, 6], orden: 2, activo: true },
      { id_turno: 'DEF-T3', codigo_turno: 'T3', nombre_turno: 'Nocturno', hora_inicio: '22:00', hora_fin: '06:00', cruza_medianoche: true, dias_operacion: [0, 1, 2, 3, 4, 5, 6], orden: 3, activo: true }
    ];

    const offsetMin = mode === 'INICIO_TURNO'
      ? Math.max(0, Math.min(240, Number(effectiveRule.offset_minutos_turno) || 0))
      : 0;
    const fixedTimeMin = mode === 'HORA_FIJA' && effectiveRule.hora_programada
      ? parseTimeToMinutes(effectiveRule.hora_programada, 0)
      : null;

    const occurrences = [];
    const baseClock = getWallClockInTimezone(referenceDate, timeZone);
    const refMs = referenceDate.getTime();

    for (let dayOffset = 0; dayOffset <= 14; dayOffset++) {
      const dayBase = new Date(Date.UTC(baseClock.year, baseClock.month - 1, baseClock.day + dayOffset, 12, 0, 0));
      const y = dayBase.getUTCFullYear();
      const m = dayBase.getUTCMonth() + 1;
      const d = dayBase.getUTCDate();
      const wd = dayBase.getUTCDay();

      for (const sh of effectiveShifts) {
        const days = Array.isArray(sh.dias_operacion) && sh.dias_operacion.length > 0
          ? sh.dias_operacion
          : [0, 1, 2, 3, 4, 5, 6];
        if (!days.includes(wd)) continue;

        const targetMinutes = fixedTimeMin !== null
          ? fixedTimeMin
          : parseTimeToMinutes(sh.hora_inicio, 0) + offsetMin;
        const extraDays = Math.floor(targetMinutes / 1440);
        const modMin = targetMinutes % 1440;
        const targetDate = wallClockToUtcDate(y, m, d + extraDays, Math.floor(modMin / 60), modMin % 60, timeZone);
        if (targetDate.getTime() > refMs + 60_000) {
          occurrences.push({ date: targetDate, shift: sh });
        }
      }
    }

    occurrences.sort((a, b) => a.date.getTime() - b.date.getTime());
    const chosen = occurrences[Math.min(interval - 1, occurrences.length - 1)];
    if (chosen) {
      return {
        nextScheduledAtIso: chosen.date.toISOString(),
        shiftCode: chosen.shift.codigo_turno,
        shiftName: chosen.shift.nombre_turno
      };
    }
  }

  const daysMap = {
    DIARIA: 1 * interval,
    SEMANAL: 7 * interval,
    QUINCENAL: 15 * interval,
    MENSUAL: 30 * interval,
    TRIMESTRAL: 90 * interval,
    SEMESTRAL: 180 * interval,
    ANUAL: 365 * interval,
    PERSONALIZADA: interval
  };
  const deltaDays = daysMap[effectiveRule.frecuencia_tipo] || 7;
  const target = new Date(referenceDate.getTime() + deltaDays * 86_400_000);

  if (mode === 'HORA_FIJA' && effectiveRule.hora_programada) {
    const tClock = getWallClockInTimezone(target, timeZone);
    const minOfDay = parseTimeToMinutes(effectiveRule.hora_programada, 8 * 60);
    const aligned = wallClockToUtcDate(tClock.year, tClock.month, tClock.day, Math.floor(minOfDay / 60), minOfDay % 60, timeZone);
    return { nextScheduledAtIso: aligned.toISOString() };
  }

  return { nextScheduledAtIso: target.toISOString() };
}

export function evaluateTenantScheduledNotifications(tenant, now = new Date()) {
  if (!Array.isArray(tenant.notificaciones)) tenant.notificaciones = [];
  const existingKeys = new Set(tenant.notificaciones.map((n) => n.clave_idempotencia));
  const formsMap = new Map((tenant.formularios || []).map((f) => [f.id_formulario, f]));
  const preguntasMap = new Map((tenant.preguntas || []).map((p) => [p.id_pregunta, p]));
  const nowMs = now.getTime();
  const created = [];

  for (const asset of tenant.activos || []) {
    if (!asset.proxima_auditoria || asset.estado === 'BAJA') continue;
    const dueMs = new Date(asset.proxima_auditoria).getTime();
    if (Number.isNaN(dueMs)) continue;

    const form = formsMap.get(asset.id_formulario_default);
    const firstQ = Array.isArray(form?.preguntas_ids) && form.preguntas_ids.length > 0
      ? preguntasMap.get(form.preguntas_ids[0])
      : null;
    const rule = form?.recurrencia || firstQ?.recurrencia || firstQ?.config?.recurrencia || null;
    const leadMin = Math.max(15, Number(rule?.aviso_previo_minutos) || 1440);
    const leadMs = leadMin * 60_000;
    const dueBucket = String(asset.proxima_auditoria).slice(0, 16);

    let tipoAlerta = null;
    let titulo = '';
    let mensaje = '';

    if (dueMs < nowMs) {
      tipoAlerta = rule?.frecuencia_tipo === 'POR_TURNO' ? 'TURNO_PENDIENTE' : 'VENCIDO';
      titulo = tipoAlerta === 'TURNO_PENDIENTE'
        ? `Auditoría de inicio de turno vencida · ${asset.id_activo}`
        : `Auditoría ESD vencida · ${asset.id_activo}`;
      mensaje = `${asset.descripcion} superó su programación (${dueBucket.replace('T', ' ')}). Requiere verificación en Kiosco.`;
    } else if (dueMs - nowMs <= leadMs) {
      tipoAlerta = rule?.frecuencia_tipo === 'POR_TURNO' ? 'HORARIO_PROGRAMADO' : 'POR_VENCER';
      const minsLeft = Math.max(1, Math.round((dueMs - nowMs) / 60_000));
      titulo = tipoAlerta === 'HORARIO_PROGRAMADO'
        ? `Próxima verificación de turno · ${asset.id_activo}`
        : `Auditoría próxima a vencer · ${asset.id_activo}`;
      mensaje = `${asset.descripcion} vence en ${minsLeft < 120 ? `${minsLeft} min` : `${Math.round(minsLeft / 60)} h`}.`;
    }

    if (!tipoAlerta) continue;
    const key = `${asset.id_activo}|${tipoAlerta}|${dueBucket}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);

    const configuredShifts = [
      ...(Array.isArray(tenant.turnosPlanta) ? tenant.turnosPlanta : []),
      ...(Array.isArray(tenant.turnos) ? tenant.turnos : []),
    ];
    const plantShifts = configuredShifts.filter(
      (sh) => sh.activo !== false && (!sh.id_planta || sh.id_planta === asset.id_planta)
    );
    const areaScopedShifts = plantShifts.filter(
      (sh) => sh.id_area_o_nodo && (sh.id_area_o_nodo === asset.id_area || sh.id_area_o_nodo === asset.org_node_id)
    );
    const plantObj = (tenant.plantas || []).find((p) => p.id_planta === asset.id_planta);
    const activeShift = resolveActiveShift(
      now,
      areaScopedShifts.length > 0 ? areaScopedShifts : plantShifts,
      plantObj?.timezone_iana || 'America/Mexico_City'
    );
    const hasShiftContact = Boolean(
      activeShift && (activeShift.responsable_nombre || activeShift.responsable_email || activeShift.responsable_telefono)
    );
    const shiftContact = hasShiftContact
      ? {
          id_turno: activeShift.id_turno,
          codigo_turno: activeShift.codigo_turno,
          nombre_turno: activeShift.nombre_turno,
          responsable_nombre: activeShift.responsable_nombre || null,
          responsable_email: activeShift.responsable_email || null,
          responsable_telefono: activeShift.responsable_telefono || null,
          responsable_extension: activeShift.responsable_extension || null,
          id_area_o_nodo: activeShift.id_area_o_nodo || null,
        }
      : null;

    const contactSuffix = shiftContact?.responsable_nombre
      ? ` · Resp. Turno ${shiftContact.codigo_turno}: ${shiftContact.responsable_nombre}${shiftContact.responsable_telefono ? ` (${shiftContact.responsable_telefono})` : ''}${shiftContact.responsable_extension ? ` Ext. ${shiftContact.responsable_extension}` : ''}`
      : '';

    const ntf = {
      id_notificacion: `NTF-${asset.id_activo}-${tipoAlerta.slice(0, 3)}-${Math.abs(dueMs % 100000)}`,
      id_planta: asset.id_planta,
      id_activo: asset.id_activo,
      descripcion_activo: asset.descripcion,
      id_referencia: asset.id_formulario_default || '',
      tipo_alerta: tipoAlerta,
      titulo,
      mensaje: `${mensaje}${contactSuffix}`,
      fecha_programada: asset.proxima_auditoria,
      canal: shiftContact?.responsable_telefono
        ? 'IN_APP_WHATSAPP_EMAIL'
        : shiftContact?.responsable_email
          ? 'IN_APP_EMAIL'
          : 'IN_APP',
      destinatarios: rule?.notificar_roles || ['AUDITOR', 'SUPERVISOR'],
      responsable_turno: shiftContact,
      estado: 'PENDIENTE',
      clave_idempotencia: key,
      fecha_creacion: now.toISOString()
    };
    tenant.notificaciones.unshift(ntf);
    created.push(ntf);
  }

  return created;
}

export function createDefaultLabelTemplates() {
  const nowIso = new Date().toISOString();
  return [
    {
      id_plantilla: 'TPL-THERMAL-50X25',
      nombre: 'Térmica Compacta (50 × 25 mm)',
      descripcion: 'Etiqueta estándar Zebra / Brother 2" × 1" para pulseras, cautines y tapetes.',
      tipo_papel: 'TERMICA_50x25',
      simbologia: 'QR',
      ancho_mm: 50,
      alto_mm: 25,
      columnas_hoja: 1,
      filas_hoja: 1,
      es_default: true,
      es_sistema: true,
      layout: {
        showLogo: false,
        showIcon: true,
        showBorder: true,
        accentColor: '#1e40af',
        headerTemplate: '{{nombre_empresa}}',
        titleTemplate: '{{id_activo}}',
        subtitleTemplate: '{{descripcion}}',
        footerTemplate: '{{area_epa}} · {{tipo_activo}}',
        qrSizeMm: 18,
        barcodeHeightMm: 9,
        showBarcodeText: true
      },
      updated_at: nowIso
    },
    {
      id_plantilla: 'TPL-THERMAL-100X50',
      nombre: 'Térmica Industrial Híbrida (100 × 50 mm)',
      descripcion: 'Formato 4" × 2" con QR (Kiosco) + Código de Barras Code 128 para lector láser 1D.',
      tipo_papel: 'TERMICA_100x50',
      simbologia: 'HYBRID',
      ancho_mm: 100,
      alto_mm: 50,
      columnas_hoja: 1,
      filas_hoja: 1,
      es_default: false,
      es_sistema: true,
      layout: {
        showLogo: true,
        showIcon: true,
        showBorder: true,
        accentColor: '#0f172a',
        headerTemplate: '{{nombre_empresa}} · {{planta}}',
        titleTemplate: '{{id_activo}} · {{descripcion}}',
        subtitleTemplate: 'Área EPA: {{area_epa}} · {{protocolo}}',
        footerTemplate: 'Próxima verificación: {{proxima_auditoria}}',
        qrSizeMm: 22,
        barcodeHeightMm: 11,
        showBarcodeText: true
      },
      updated_at: nowIso
    },
    {
      id_plantilla: 'TPL-LETTER-2X5',
      nombre: 'Hoja Carta en Cuadrícula (2 × 5 = 10/hoja)',
      descripcion: 'Impresión en lote en impresora láser u oficina con guías de corte.',
      tipo_papel: 'CARTA_GRID',
      simbologia: 'HYBRID',
      ancho_mm: 95,
      alto_mm: 48,
      columnas_hoja: 2,
      filas_hoja: 5,
      es_default: false,
      es_sistema: true,
      layout: {
        showLogo: true,
        showIcon: true,
        showBorder: true,
        accentColor: '#1e40af',
        headerTemplate: '{{nombre_empresa}} · {{planta}}',
        titleTemplate: '{{id_activo}}',
        subtitleTemplate: '{{descripcion}} · {{area_epa}}',
        footerTemplate: '{{protocolo}} · Vigencia: {{proxima_auditoria}}',
        qrSizeMm: 20,
        barcodeHeightMm: 10,
        showBarcodeText: true
      },
      updated_at: nowIso
    }
  ];
}

export function computeNextAtomicAssetId(activos = [], currentSeq = 0, prefix = 'ESD') {
  let maxNum = Number(currentSeq) || 0;
  for (const a of activos || []) {
    const m = String(a?.id_activo || '').trim().match(/^ESD-(\d{1,6})$/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const nextNum = maxNum + 1;
  return {
    nextNum,
    nextId: `${prefix}-${String(nextNum).padStart(4, '0')}`
  };
}

export function createDefaultShiftsForPlants(plantas = []) {
  const result = [];
  for (const pl of plantas) {
    const pid = pl.id_planta;
    result.push(
      {
        id_turno: `TRN-${pid}-T1`,
        id_planta: pid,
        codigo_turno: 'T1',
        nombre_turno: 'Matutino',
        hora_inicio: '06:00',
        hora_fin: '14:00',
        cruza_medianoche: false,
        dias_operacion: [1, 2, 3, 4, 5, 6],
        orden: 1,
        activo: true
      },
      {
        id_turno: `TRN-${pid}-T2`,
        id_planta: pid,
        codigo_turno: 'T2',
        nombre_turno: 'Vespertino',
        hora_inicio: '14:00',
        hora_fin: '22:00',
        cruza_medianoche: false,
        dias_operacion: [1, 2, 3, 4, 5, 6],
        orden: 2,
        activo: true
      },
      {
        id_turno: `TRN-${pid}-T3`,
        id_planta: pid,
        codigo_turno: 'T3',
        nombre_turno: 'Nocturno',
        hora_inicio: '22:00',
        hora_fin: '06:00',
        cruza_medianoche: true,
        dias_operacion: [1, 2, 3, 4, 5],
        orden: 3,
        activo: true
      }
    );
  }
  return result;
}
