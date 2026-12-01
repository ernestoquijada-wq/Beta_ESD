import type {
  EsdNotificationDto,
  PlantShiftDto,
  RecurrenceRuleConfig,
} from '../contracts/sharedDomain';

export interface LocalWallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number; // 0 = Sun .. 6 = Sat
}

export interface NextScheduleComputation {
  nextScheduledAtIso: string;
  shiftCode?: string;
  shiftName?: string;
  summaryLabel: string;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function parseTimeToMinutes(hhmm: string | undefined, fallbackMinutes = 0): number {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMinutes;
  const hh = Math.min(23, Math.max(0, Number(m[1])));
  const mm = Math.min(59, Math.max(0, Number(m[2])));
  return hh * 60 + mm;
}

export function formatMinutesToHHmm(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function getWallClockInTimezone(date: Date, timeZone = 'America/Mexico_City'): LocalWallClock {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = dtf.formatToParts(date);
    const getVal = (type: string) => parts.find((p) => p.type === type)?.value || '';
    const hourRaw = Number(getVal('hour'));
    return {
      year: Number(getVal('year')),
      month: Number(getVal('month')),
      day: Number(getVal('day')),
      hour: hourRaw === 24 ? 0 : hourRaw,
      minute: Number(getVal('minute')),
      weekday: WEEKDAY_MAP[getVal('weekday')] ?? date.getUTCDay(),
    };
  } catch {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      weekday: date.getUTCDay(),
    };
  }
}

export function isShiftOvernight(shift: Pick<PlantShiftDto, 'hora_inicio' | 'hora_fin' | 'cruza_medianoche'>): boolean {
  if (typeof shift.cruza_medianoche === 'boolean') return shift.cruza_medianoche;
  return parseTimeToMinutes(shift.hora_fin, 0) <= parseTimeToMinutes(shift.hora_inicio, 0);
}

/**
 * Resuelve el turno operativo activo para un instante dado considerando
 * la zona horaria IANA de la planta y turnos que cruzan la medianoche (ej. 22:00 -> 06:00).
 */
export function resolveActiveShift(
  atDate: Date,
  shifts: PlantShiftDto[],
  timeZone = 'America/Mexico_City'
): PlantShiftDto | null {
  const activeShifts = shifts
    .filter((s) => s.activo !== false)
    .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
  if (activeShifts.length === 0) return null;

  const clock = getWallClockInTimezone(atDate, timeZone);
  const currentMin = clock.hour * 60 + clock.minute;
  const prevWeekday = (clock.weekday + 6) % 7;

  for (const sh of activeShifts) {
    const startMin = parseTimeToMinutes(sh.hora_inicio, 0);
    const endMin = parseTimeToMinutes(sh.hora_fin, 0);
    const overnight = isShiftOvernight(sh);
    const days = Array.isArray(sh.dias_operacion) && sh.dias_operacion.length > 0
      ? sh.dias_operacion
      : [0, 1, 2, 3, 4, 5, 6];

    if (!overnight) {
      if (days.includes(clock.weekday) && currentMin >= startMin && currentMin < endMin) {
        return sh;
      }
    } else {
      // Tramo antes de medianoche (mismo día) o tramo después de medianoche (inició el día anterior)
      if (currentMin >= startMin && days.includes(clock.weekday)) {
        return sh;
      }
      if (currentMin < endMin && days.includes(prevWeekday)) {
        return sh;
      }
    }
  }

  return activeShifts[0];
}

export function formatShiftDisplayLabel(shift: Pick<PlantShiftDto, 'codigo_turno' | 'nombre_turno'>): string {
  const name = shift.nombre_turno.trim();
  const code = shift.codigo_turno.trim();
  if (name.includes(code)) return name;
  return `${name} (${code})`;
}

/**
 * Convierte un wall-clock objetivo (año/mes/día/hora/minuto) en una zona horaria IANA a Date UTC.
 */
function wallClockToUtcDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const probe = new Date(naiveUtcMs);
  const observed = getWallClockInTimezone(probe, timeZone);
  const observedMs = Date.UTC(
    observed.year,
    observed.month - 1,
    observed.day,
    observed.hour,
    observed.minute,
    0,
    0
  );
  const offsetMs = observedMs - naiveUtcMs;
  return new Date(naiveUtcMs - offsetMs);
}

/**
 * Calcula la próxima fecha/hora programada de auditoría tras una ejecución (o referencia base),
 * soportando:
 *  - POR_TURNO con inicio de turno + offset de minutos (ej. al iniciar turno + 15 min) o hora fija
 *  - DIARIA / SEMANAL / QUINCENAL / MENSUAL / TRIMESTRAL / SEMESTRAL / ANUAL / PERSONALIZADA
 *    con hora fija programada (HH:mm en timezone de la planta) o intervalo flexible.
 */
export function computeNextScheduledAudit(
  referenceDate: Date,
  rule: RecurrenceRuleConfig,
  plantShifts: PlantShiftDto[] = [],
  timeZone = 'America/Mexico_City'
): NextScheduleComputation {
  const interval = Math.max(1, Math.floor(Number(rule.frecuencia_intervalo) || 1));
  const mode = rule.modo_horario || 'FLEXIBLE';

  if (rule.frecuencia_tipo === 'POR_TURNO') {
    const applicableCodes = Array.isArray(rule.turnos_aplicables) && rule.turnos_aplicables.length > 0
      ? rule.turnos_aplicables.map((c) => c.trim().toUpperCase())
      : ['ALL'];
    const useAll = applicableCodes.includes('ALL');
    const candidateShifts = plantShifts
      .filter((s) => s.activo !== false && (useAll || applicableCodes.includes(s.codigo_turno.trim().toUpperCase())))
      .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));

    const effectiveShifts: PlantShiftDto[] = candidateShifts.length > 0
      ? candidateShifts
      : [
          {
            id_turno: 'DEF-T1',
            id_planta: 'GLOBAL',
            codigo_turno: 'T1',
            nombre_turno: 'Matutino',
            hora_inicio: '06:00',
            hora_fin: '14:00',
            dias_operacion: [0, 1, 2, 3, 4, 5, 6],
            orden: 1,
            activo: true,
          },
          {
            id_turno: 'DEF-T2',
            id_planta: 'GLOBAL',
            codigo_turno: 'T2',
            nombre_turno: 'Vespertino',
            hora_inicio: '14:00',
            hora_fin: '22:00',
            dias_operacion: [0, 1, 2, 3, 4, 5, 6],
            orden: 2,
            activo: true,
          },
          {
            id_turno: 'DEF-T3',
            id_planta: 'GLOBAL',
            codigo_turno: 'T3',
            nombre_turno: 'Nocturno',
            hora_inicio: '22:00',
            hora_fin: '06:00',
            cruza_medianoche: true,
            dias_operacion: [0, 1, 2, 3, 4, 5, 6],
            orden: 3,
            activo: true,
          },
        ];

    const offsetMin = mode === 'INICIO_TURNO'
      ? Math.max(0, Math.min(240, Number(rule.offset_minutos_turno) || 0))
      : 0;
    const fixedTimeMin = mode === 'HORA_FIJA' && rule.hora_programada
      ? parseTimeToMinutes(rule.hora_programada, 0)
      : null;

    // Generamos ocurrencias futuras en los próximos 14 días y tomamos la N-ésima (interval)
    const occurrences: Array<{ date: Date; shift: PlantShiftDto }> = [];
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
        const targetDate = wallClockToUtcDate(
          y,
          m,
          d + extraDays,
          Math.floor(modMin / 60),
          modMin % 60,
          timeZone
        );
        // Debe ser estrictamente posterior a la referencia (+1 minuto mínimo)
        if (targetDate.getTime() > refMs + 60_000) {
          occurrences.push({ date: targetDate, shift: sh });
        }
      }
    }

    occurrences.sort((a, b) => a.date.getTime() - b.date.getTime());
    const chosen = occurrences[Math.min(interval - 1, occurrences.length - 1)];
    if (chosen) {
      const hhmm = formatMinutesToHHmm(
        fixedTimeMin !== null ? fixedTimeMin : parseTimeToMinutes(chosen.shift.hora_inicio, 0) + offsetMin
      );
      return {
        nextScheduledAtIso: chosen.date.toISOString(),
        shiftCode: chosen.shift.codigo_turno,
        shiftName: chosen.shift.nombre_turno,
        summaryLabel: `Turno ${chosen.shift.codigo_turno} (${hhmm})`,
      };
    }
  }

  // Frecuencias basadas en calendario (días / meses)
  const daysMap: Record<Exclude<RecurrenceRuleConfig['frecuencia_tipo'], 'POR_TURNO'>, number> = {
    DIARIA: 1 * interval,
    SEMANAL: 7 * interval,
    QUINCENAL: 15 * interval,
    MENSUAL: 30 * interval,
    TRIMESTRAL: 90 * interval,
    SEMESTRAL: 180 * interval,
    ANUAL: 365 * interval,
    PERSONALIZADA: interval,
  };
  const deltaDays = daysMap[rule.frecuencia_tipo === 'POR_TURNO' ? 'DIARIA' : rule.frecuencia_tipo] || 7;
  const target = new Date(referenceDate.getTime() + deltaDays * 86_400_000);

  if (mode === 'HORA_FIJA' && rule.hora_programada) {
    const tClock = getWallClockInTimezone(target, timeZone);
    const minOfDay = parseTimeToMinutes(rule.hora_programada, 8 * 60);
    const aligned = wallClockToUtcDate(
      tClock.year,
      tClock.month,
      tClock.day,
      Math.floor(minOfDay / 60),
      minOfDay % 60,
      timeZone
    );
    return {
      nextScheduledAtIso: aligned.toISOString(),
      summaryLabel: `${rule.frecuencia_tipo} · ${rule.hora_programada}`,
    };
  }

  return {
    nextScheduledAtIso: target.toISOString(),
    summaryLabel: `Cada ${deltaDays} día(s)`,
  };
}

export function describeRecurrenceRule(rule?: RecurrenceRuleConfig | null): string {
  if (!rule) return 'Semanal (estándar)';
  const interval = Math.max(1, Number(rule.frecuencia_intervalo) || 1);
  if (rule.frecuencia_tipo === 'POR_TURNO') {
    const turnosStr =
      !rule.turnos_aplicables || rule.turnos_aplicables.includes('ALL')
        ? 'todos los turnos'
        : rule.turnos_aplicables.join(', ');
    if (rule.modo_horario === 'HORA_FIJA' && rule.hora_programada) {
      return `Por turno (${turnosStr}) · horario fijo ${rule.hora_programada}`;
    }
    const offset = Number(rule.offset_minutos_turno) || 0;
    const offsetText = offset > 0 ? `+${offset} min del inicio` : 'al inicio de turno';
    return `Por turno (${turnosStr}) · ${offsetText}`;
  }
  const labels: Record<string, string> = {
    DIARIA: interval === 1 ? 'Diaria' : `Cada ${interval} días`,
    SEMANAL: interval === 1 ? 'Semanal' : `Cada ${interval} semanas`,
    QUINCENAL: 'Quincenal',
    MENSUAL: interval === 1 ? 'Mensual' : `Cada ${interval} meses`,
    TRIMESTRAL: 'Trimestral',
    SEMESTRAL: 'Semestral',
    ANUAL: 'Anual',
    PERSONALIZADA: `Cada ${interval} día(s)`,
  };
  const base = labels[rule.frecuencia_tipo] || rule.frecuencia_tipo;
  if (rule.modo_horario === 'HORA_FIJA' && rule.hora_programada) {
    return `${base} · ${rule.hora_programada}`;
  }
  return base;
}

export interface SchedulableAssetInput {
  id_activo: string;
  id_planta: string;
  descripcion: string;
  id_formulario_default?: string;
  proxima_auditoria?: string | null;
  recurrencia?: RecurrenceRuleConfig | null;
}

/**
 * Evalúa activos contra la hora actual y produce notificaciones idempotentes
 * (POR_VENCER, VENCIDO, TURNO_PENDIENTE) sin duplicar alertas ya emitidas.
 */
export function evaluateAssetScheduleAlerts(
  assets: SchedulableAssetInput[],
  existingKeys: Set<string>,
  now: Date = new Date()
): EsdNotificationDto[] {
  const generated: EsdNotificationDto[] = [];
  const nowMs = now.getTime();

  for (const asset of assets) {
    if (!asset.proxima_auditoria) continue;
    const dueMs = new Date(asset.proxima_auditoria).getTime();
    if (Number.isNaN(dueMs)) continue;

    const rule = asset.recurrencia;
    const leadMin = Math.max(15, Number(rule?.aviso_previo_minutos) || 60);
    const leadMs = leadMin * 60_000;
    const dueBucket = asset.proxima_auditoria.slice(0, 16);

    let tipoAlerta: EsdNotificationDto['tipo_alerta'] | null = null;
    let titulo = '';
    let mensaje = '';

    if (dueMs < nowMs) {
      tipoAlerta = rule?.frecuencia_tipo === 'POR_TURNO' ? 'TURNO_PENDIENTE' : 'VENCIDO';
      titulo =
        tipoAlerta === 'TURNO_PENDIENTE'
          ? `Auditoría de inicio de turno vencida · ${asset.id_activo}`
          : `Auditoría ESD vencida · ${asset.id_activo}`;
      mensaje = `${asset.descripcion} superó su horario programado (${dueBucket.replace('T', ' ')}). Ejecuta verificación en Kiosco.`;
    } else if (dueMs - nowMs <= leadMs) {
      tipoAlerta = rule?.frecuencia_tipo === 'POR_TURNO' ? 'HORARIO_PROGRAMADO' : 'POR_VENCER';
      const minsLeft = Math.max(1, Math.round((dueMs - nowMs) / 60_000));
      titulo =
        tipoAlerta === 'HORARIO_PROGRAMADO'
          ? `Próxima auditoría de turno · ${asset.id_activo}`
          : `Auditoría ESD próxima a vencer · ${asset.id_activo}`;
      mensaje = `${asset.descripcion} está programada en ${minsLeft < 120 ? `${minsLeft} min` : `${Math.round(minsLeft / 60)} h`} (${describeRecurrenceRule(rule)}).`;
    }

    if (!tipoAlerta) continue;

    const idempotencyKey = `${asset.id_activo}|${tipoAlerta}|${dueBucket}`;
    if (existingKeys.has(idempotencyKey)) continue;
    existingKeys.add(idempotencyKey);

    generated.push({
      id_notificacion: `NTF-${asset.id_activo}-${tipoAlerta.slice(0, 3)}-${Math.abs(dueMs % 100000)}`,
      id_planta: asset.id_planta,
      id_activo: asset.id_activo,
      descripcion_activo: asset.descripcion,
      id_referencia: asset.id_formulario_default,
      tipo_alerta: tipoAlerta,
      titulo,
      mensaje,
      fecha_programada: asset.proxima_auditoria,
      canal: 'IN_APP',
      destinatarios: rule?.notificar_roles || ['AUDITOR', 'SUPERVISOR'],
      estado: 'PENDIENTE',
      clave_idempotencia: idempotencyKey,
      fecha_creacion: now.toISOString(),
    });
  }

  return generated;
}
