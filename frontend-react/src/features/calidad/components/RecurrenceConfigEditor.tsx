import React, { useMemo } from 'react';
import type {
  PlantShiftDto,
  RecurrenceFrequencyType,
  RecurrenceRuleConfig,
  RecurrenceScheduleMode,
} from '../../../core/types/domain';
import {
  computeNextScheduledAudit,
  describeRecurrenceRule,
} from '../../../../../src/domain/services/RecurrenceScheduler';

export interface RecurrenceConfigEditorProps {
  value: RecurrenceRuleConfig;
  onChange: (next: RecurrenceRuleConfig) => void;
  plantShifts?: PlantShiftDto[];
  title?: string;
}

export const DEFAULT_RECURRENCE_RULE: RecurrenceRuleConfig = {
  frecuencia_tipo: 'SEMANAL',
  frecuencia_intervalo: 1,
  modo_horario: 'FLEXIBLE',
  hora_programada: '07:00',
  offset_minutos_turno: 15,
  ventana_tolerancia_minutos: 30,
  turnos_aplicables: ['ALL'],
  aviso_previo_minutos: 60,
  notificar_roles: ['AUDITOR', 'SUPERVISOR'],
  notificar_canales: ['IN_APP'],
};

const FREQUENCY_OPTIONS: Array<{ value: RecurrenceFrequencyType; label: string }> = [
  { value: 'POR_TURNO', label: 'Por Turno (al inicio o en horario específico)' },
  { value: 'DIARIA', label: 'Diaria' },
  { value: 'SEMANAL', label: 'Semanal' },
  { value: 'QUINCENAL', label: 'Quincenal (15 días)' },
  { value: 'MENSUAL', label: 'Mensual (30 días)' },
  { value: 'TRIMESTRAL', label: 'Trimestral (90 días)' },
  { value: 'SEMESTRAL', label: 'Semestral (180 días)' },
  { value: 'ANUAL', label: 'Anual (365 días)' },
  { value: 'PERSONALIZADA', label: 'Personalizada (cada N días)' },
];

const LEAD_TIME_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 15, label: '15 minutos antes' },
  { value: 30, label: '30 minutos antes' },
  { value: 60, label: '1 hora antes' },
  { value: 120, label: '2 horas antes' },
  { value: 1440, label: '24 horas antes (1 día)' },
  { value: 2880, label: '48 horas antes (2 días)' },
  { value: 4320, label: '72 horas antes (3 días)' },
];

const NOTIFY_ROLES = ['AUDITOR', 'SUPERVISOR', 'TECNICO_CAPA', 'CLIENT_ADMIN'];

export const RecurrenceConfigEditor: React.FC<RecurrenceConfigEditorProps> = ({
  value,
  onChange,
  plantShifts = [],
  title = 'Recurrencia, Horario y Notificaciones Automáticas',
}) => {
  const uniqueShifts = useMemo(() => {
    const seen = new Set<string>();
    const list: PlantShiftDto[] = [];
    for (const sh of plantShifts) {
      if (sh.activo !== false && !seen.has(sh.codigo_turno)) {
        seen.add(sh.codigo_turno);
        list.push(sh);
      }
    }
    return list;
  }, [plantShifts]);

  const preview = useMemo(
    () => computeNextScheduledAudit(new Date(), value, plantShifts),
    [value, plantShifts]
  );

  const selectedTurnos = value.turnos_aplicables?.length ? value.turnos_aplicables : ['ALL'];
  const selectedRoles = value.notificar_roles?.length ? value.notificar_roles : ['AUDITOR', 'SUPERVISOR'];
  const selectedChannels: Array<'IN_APP' | 'EMAIL'> = value.notificar_canales?.length
    ? value.notificar_canales
    : ['IN_APP'];

  const toggleTurnoCode = (code: string) => {
    if (code === 'ALL') {
      onChange({ ...value, turnos_aplicables: ['ALL'] });
      return;
    }
    const withoutAll = selectedTurnos.filter((c) => c !== 'ALL');
    const next = withoutAll.includes(code)
      ? withoutAll.filter((c) => c !== code)
      : [...withoutAll, code];
    onChange({ ...value, turnos_aplicables: next.length > 0 ? next : ['ALL'] });
  };

  const toggleRole = (role: string) => {
    const next = selectedRoles.includes(role)
      ? selectedRoles.filter((r) => r !== role)
      : [...selectedRoles, role];
    onChange({ ...value, notificar_roles: next.length > 0 ? next : ['AUDITOR'] });
  };

  const toggleChannel = (ch: 'IN_APP' | 'EMAIL') => {
    const next = selectedChannels.includes(ch)
      ? selectedChannels.filter((c) => c !== ch)
      : [...selectedChannels, ch];
    onChange({ ...value, notificar_canales: next.length > 0 ? next : ['IN_APP'] });
  };

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-extrabold text-indigo-950 block">{title}</span>
          <span className="text-[11px] text-indigo-700/80">
            Define cuándo vence la auditoría y cuándo disparar recordatorios recurrentes.
          </span>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-white border border-indigo-200 text-[10px] font-bold text-indigo-800">
          {describeRecurrenceRule(value)}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">Frecuencia de Verificación</label>
          <select
            value={value.frecuencia_tipo}
            onChange={(e) => {
              const nextFreq = e.target.value as RecurrenceFrequencyType;
              const nextMode: RecurrenceScheduleMode =
                nextFreq === 'POR_TURNO'
                  ? 'INICIO_TURNO'
                  : value.modo_horario === 'INICIO_TURNO'
                    ? 'HORA_FIJA'
                    : value.modo_horario;
              onChange({
                ...value,
                frecuencia_tipo: nextFreq,
                modo_horario: nextMode,
                aviso_previo_minutos: nextFreq === 'POR_TURNO' ? 30 : value.aviso_previo_minutos,
              });
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
          >
            {FREQUENCY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">Modo de Programación Horaria</label>
          <select
            value={value.modo_horario}
            onChange={(e) =>
              onChange({ ...value, modo_horario: e.target.value as RecurrenceScheduleMode })
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
          >
            {value.frecuencia_tipo === 'POR_TURNO' && (
              <option value="INICIO_TURNO">Al iniciar el turno (+ offset en minutos)</option>
            )}
            <option value="HORA_FIJA">Horario específico fijo (HH:mm de la planta)</option>
            <option value="FLEXIBLE">Flexible (intervalo desde la última auditoría)</option>
          </select>
        </div>
      </div>

      {/* Parámetros condicionales para POR_TURNO */}
      {value.frecuencia_tipo === 'POR_TURNO' && (
        <div className="rounded-lg bg-white border border-indigo-200/80 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-700">Turnos aplicables de la planta</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => toggleTurnoCode('ALL')}
                className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                  selectedTurnos.includes('ALL')
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : 'bg-slate-50 border-slate-300 text-slate-600'
                }`}
              >
                Todos los turnos
              </button>
              {(uniqueShifts.length > 0
                ? uniqueShifts
                : [
                    { codigo_turno: 'T1', nombre_turno: 'Matutino', hora_inicio: '06:00', hora_fin: '14:00' },
                    { codigo_turno: 'T2', nombre_turno: 'Vespertino', hora_inicio: '14:00', hora_fin: '22:00' },
                    { codigo_turno: 'T3', nombre_turno: 'Nocturno', hora_inicio: '22:00', hora_fin: '06:00' },
                  ]
              ).map((sh) => {
                const active = !selectedTurnos.includes('ALL') && selectedTurnos.includes(sh.codigo_turno);
                return (
                  <button
                    key={sh.codigo_turno}
                    type="button"
                    title={`${sh.nombre_turno} (${sh.hora_inicio}–${sh.hora_fin})`}
                    onClick={() => toggleTurnoCode(sh.codigo_turno)}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                      active
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {sh.codigo_turno} ({sh.hora_inicio})
                  </button>
                );
              })}
            </div>
          </div>

          {value.modo_horario === 'INICIO_TURNO' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Minutos tras iniciar el turno (0 = arranque exacto)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={value.offset_minutos_turno ?? 15}
                  onChange={(e) =>
                    onChange({ ...value, offset_minutos_turno: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Ventana de tolerancia al arranque (min)
                </label>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={value.ventana_tolerancia_minutos ?? 30}
                  onChange={(e) =>
                    onChange({ ...value, ventana_tolerancia_minutos: Math.max(5, Number(e.target.value)) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Hora fija e intervalo personalizado */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {value.modo_horario === 'HORA_FIJA' && (
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Hora Específica (Planta)</label>
            <input
              type="time"
              value={value.hora_programada || '07:00'}
              onChange={(e) => onChange({ ...value, hora_programada: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
        )}

        {(value.frecuencia_tipo === 'PERSONALIZADA' || value.frecuencia_tipo === 'DIARIA' || value.frecuencia_tipo === 'SEMANAL') && (
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Cada N {value.frecuencia_tipo === 'SEMANAL' ? 'semana(s)' : 'día(s)'}
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={value.frecuencia_intervalo || 1}
              onChange={(e) =>
                onChange({ ...value, frecuencia_intervalo: Math.max(1, Number(e.target.value) || 1) })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
        )}

        <div className={value.modo_horario === 'HORA_FIJA' ? '' : 'sm:col-span-2'}>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">Notificación Preventiva</label>
          <select
            value={value.aviso_previo_minutos || 60}
            onChange={(e) => onChange({ ...value, aviso_previo_minutos: Number(e.target.value) })}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
          >
            {LEAD_TIME_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Destinatarios y Canales */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-indigo-200/70">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-700 mr-1">Notificar a:</span>
          {NOTIFY_ROLES.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => toggleRole(role)}
              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                selectedRoles.includes(role)
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-300 text-slate-600'
              }`}
            >
              {role}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          {(['IN_APP', 'EMAIL'] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => toggleChannel(ch)}
              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                selectedChannels.includes(ch)
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white border-slate-300 text-slate-600'
              }`}
            >
              {ch === 'IN_APP' ? 'Campana In-App' : 'Correo'}
            </button>
          ))}
        </div>
      </div>

      {/* Vista previa calculada */}
      <div className="rounded-lg bg-slate-900 text-slate-100 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-300">Próxima programación estimada (si se audita ahora):</span>
        <span className="font-mono font-bold text-cyan-300">
          {new Date(preview.nextScheduledAtIso).toLocaleString()} · {preview.summaryLabel}
        </span>
      </div>
    </div>
  );
};
