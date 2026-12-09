import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResponsiveZoneGrid,
  clampZoneBounds,
  resolveResponsiveZonesForPlant,
} from '../frontend-react/src/features/dashboard/floorplanLayoutUtils.ts';
import { normalizeEsdAssetCategory } from '../frontend-react/src/shared/ui/esdAssetCategories.ts';
import {
  computeNextScheduledAudit,
  evaluateAssetScheduleAlerts,
  getWallClockInTimezone,
  resolveActiveShift,
} from '../src/domain/services/RecurrenceScheduler.ts';
import { computeHeatmapMatrix } from '../frontend-react/src/features/dashboard/hooks/biAnalyticsCore.ts';
import type { PlantShiftDto, RecurrenceRuleConfig } from '../src/domain/contracts/sharedDomain.ts';

const SAMPLE_SHIFTS: PlantShiftDto[] = [
  {
    id_turno: 'TRN-T1',
    id_planta: 'PLT-AZT-01',
    codigo_turno: 'T1',
    nombre_turno: 'Matutino',
    hora_inicio: '06:00',
    hora_fin: '14:00',
    cruza_medianoche: false,
    dias_operacion: [0, 1, 2, 3, 4, 5, 6],
    orden: 1,
    activo: true,
  },
  {
    id_turno: 'TRN-T2',
    id_planta: 'PLT-AZT-01',
    codigo_turno: 'T2',
    nombre_turno: 'Vespertino',
    hora_inicio: '14:00',
    hora_fin: '22:00',
    cruza_medianoche: false,
    dias_operacion: [0, 1, 2, 3, 4, 5, 6],
    orden: 2,
    activo: true,
  },
  {
    id_turno: 'TRN-T3',
    id_planta: 'PLT-AZT-01',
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

describe('Unit 10 — Zonas Responsivas, Iconografía, Turnos por Planta y Recurrencia', () => {
  describe('1. Zonas Responsivas y Sincronización en Plano CAD 2D/3D', () => {
    it('mantiene todas las zonas dentro de [2..98]% x [4..96]% para 1 a 10 zonas sin desborde', () => {
      for (const n of [1, 2, 3, 4, 5, 7, 10]) {
        const items = Array.from({ length: n }, (_, i) => ({
          id_area: `AREA-${i + 1}`,
          nombre_area: `ZONA ${i + 1}`,
        }));
        const zones = buildResponsiveZoneGrid(items);
        assert.equal(zones.length, n);
        for (const z of zones) {
          assert.ok(z.x >= 2, `n=${n} x=${z.x} < 2`);
          assert.ok(z.y >= 4, `n=${n} y=${z.y} < 4`);
          assert.ok(z.x + z.w <= 98.2, `n=${n} x+w=${z.x + z.w} desborda`);
          assert.ok(z.y + z.h <= 96.2, `n=${n} y+h=${z.y + z.h} desborda`);
        }
      }
    });

    it('sincroniza nuevas áreas de Cat_Areas y corrige layouts guardados con desborde', () => {
      const overflowingPlant = {
        id_planta: 'PLT-AZT-01',
        nombre_planta: 'Planta Guadalajara',
        config_mapa: {
          zones: [
            { id_area: 'AREA-1', nombre_area: 'SMT', x: 4, y: 8, w: 44, h: 82, color: '#06b6d4' },
            { id_area: 'AREA-2', nombre_area: 'ENS', x: 50.5, y: 8, w: 44, h: 82, color: '#10b981' },
            { id_area: 'AREA-3', nombre_area: 'EXTRA', x: 96, y: 8, w: 30, h: 82, color: '#8b5cf6' },
          ],
        },
      };
      const plantAreas = [
        { id_area: 'AREA-1', id_planta: 'PLT-AZT-01', nombre_area: 'SMT' },
        { id_area: 'AREA-2', id_planta: 'PLT-AZT-01', nombre_area: 'ENS' },
        { id_area: 'AREA-3', id_planta: 'PLT-AZT-01', nombre_area: 'EXTRA' },
        { id_area: 'AREA-4', id_planta: 'PLT-AZT-01', nombre_area: 'CALIDAD LAB' },
      ];

      const resolved = resolveResponsiveZonesForPlant(overflowingPlant, plantAreas);
      assert.equal(resolved.length, 4);
      assert.ok(resolved.some((z) => z.id_area === 'AREA-4'), 'Debe sincronizar nueva área AREA-4');
      for (const z of resolved) {
        assert.ok(z.x + z.w <= 98.2, `Zona ${z.id_area} no debe desbordar: ${z.x + z.w}`);
        assert.ok(z.y + z.h <= 96.2, `Zona ${z.id_area} no debe desbordar verticalmente: ${z.y + z.h}`);
      }
    });

    it('clampZoneBounds limita coordenadas y dimensiones manuales extremas', () => {
      const clamped = clampZoneBounds({
        id_area: 'Z-X',
        nombre_area: 'Test',
        x: 150,
        y: -20,
        w: 200,
        h: 5,
        color: '#000',
      });
      assert.ok(clamped.x + clamped.w <= 98.1);
      assert.ok(clamped.y >= 4);
      assert.ok(clamped.h >= 16);
    });
  });

  describe('2. Iconografía por Categoría de Activo ESD', () => {
    it('normaliza categorías explícitas, alias legados e inferencia por descripción', () => {
      assert.equal(normalizeEsdAssetCategory('PULSERA'), 'PULSERA');
      assert.equal(normalizeEsdAssetCategory('MUNIEQUERA_DUAL'), 'PULSERA');
      assert.equal(normalizeEsdAssetCategory('TAPETE_DISIPATIVO'), 'TAPETE');
      assert.equal(normalizeEsdAssetCategory('IONIZADOR'), 'IONIZADOR');
      assert.equal(normalizeEsdAssetCategory('CARRITO'), 'CARRITO');
      assert.equal(normalizeEsdAssetCategory('CAUTIN'), 'CAUTIN');
      assert.equal(normalizeEsdAssetCategory('', 'Estación Soldadura Reflow SMT-01'), 'CAUTIN');
      assert.equal(normalizeEsdAssetCategory('', 'Carrito Conductivo B2'), 'CARRITO');
      assert.equal(normalizeEsdAssetCategory('', 'Ionizador de Banco SIMCO'), 'IONIZADOR');
    });
  });

  describe('3. Turnos Operativos por Planta y Heatmap Dinámico', () => {
    it('resuelve turnos diurnos y turno nocturno que cruza medianoche en timezone IANA', () => {
      // America/Mexico_City es UTC-6 permanente
      const at0900Local = new Date('2026-06-15T15:00:00.000Z'); // 09:00 CDMX -> T1
      const at1600Local = new Date('2026-06-15T22:00:00.000Z'); // 16:00 CDMX -> T2
      const at2330Local = new Date('2026-06-16T05:30:00.000Z'); // 23:30 CDMX -> T3 (antes medianoche)
      const at0215Local = new Date('2026-06-16T08:15:00.000Z'); // 02:15 CDMX -> T3 (después medianoche)

      assert.equal(resolveActiveShift(at0900Local, SAMPLE_SHIFTS, 'America/Mexico_City')?.codigo_turno, 'T1');
      assert.equal(resolveActiveShift(at1600Local, SAMPLE_SHIFTS, 'America/Mexico_City')?.codigo_turno, 'T2');
      assert.equal(resolveActiveShift(at2330Local, SAMPLE_SHIFTS, 'America/Mexico_City')?.codigo_turno, 'T3');
      assert.equal(resolveActiveShift(at0215Local, SAMPLE_SHIFTS, 'America/Mexico_City')?.codigo_turno, 'T3');
    });

    it('alimenta columnas del Heatmap BI con todos los turnos configurados de la planta', () => {
      const matrix = computeHeatmapMatrix(
        [
          {
            id: 'AUD-1',
            id_activo: 'ESD-0001',
            descripcion_activo: 'Mesa 1',
            planta: 'Planta Guadalajara',
            area: 'SMT',
            turno: 'Matutino (T1)',
            fecha: '2026-06-15T15:00:00Z',
            auditor: 'qa@test.com',
            minutos_ciclo: 2,
            dictamen: 'CUMPLE',
            motivo: 'OK',
          },
        ],
        'ZONA_TURNO',
        ['Matutino (T1)', 'Vespertino (T2)', 'Nocturno (T3)', 'Especial (T4)']
      );
      assert.deepEqual(matrix.cols, ['Matutino (T1)', 'Vespertino (T2)', 'Nocturno (T3)', 'Especial (T4)']);
    });
  });

  describe('4. Recurrencia por Turno/Horario Específico y Notificaciones Idempotentes', () => {
    it('calcula próxima auditoría POR_TURNO al iniciar el siguiente turno + offset de minutos', () => {
      // 07:00 hora CDMX (durante T1) -> siguiente turno es T2 (14:00) + 15 min = 14:15 CDMX
      const refDate = new Date('2026-06-15T13:00:00.000Z');
      const rule: RecurrenceRuleConfig = {
        frecuencia_tipo: 'POR_TURNO',
        frecuencia_intervalo: 1,
        modo_horario: 'INICIO_TURNO',
        offset_minutos_turno: 15,
        ventana_tolerancia_minutos: 30,
        turnos_aplicables: ['ALL'],
        aviso_previo_minutos: 30,
      };
      const result = computeNextScheduledAudit(refDate, rule, SAMPLE_SHIFTS, 'America/Mexico_City');
      assert.equal(result.shiftCode, 'T2');
      const clock = getWallClockInTimezone(new Date(result.nextScheduledAtIso), 'America/Mexico_City');
      assert.equal(clock.hour, 14);
      assert.equal(clock.minute, 15);
    });

    it('respeta turnos_aplicables específicos (solo T1) saltando T2 y T3 hasta el día siguiente', () => {
      const refDate = new Date('2026-06-15T13:00:00.000Z'); // 07:00 CDMX lunes
      const rule: RecurrenceRuleConfig = {
        frecuencia_tipo: 'POR_TURNO',
        frecuencia_intervalo: 1,
        modo_horario: 'INICIO_TURNO',
        offset_minutos_turno: 10,
        turnos_aplicables: ['T1'],
        aviso_previo_minutos: 30,
      };
      const result = computeNextScheduledAudit(refDate, rule, SAMPLE_SHIFTS, 'America/Mexico_City');
      assert.equal(result.shiftCode, 'T1');
      const clock = getWallClockInTimezone(new Date(result.nextScheduledAtIso), 'America/Mexico_City');
      assert.equal(clock.day, 16);
      assert.equal(clock.hour, 6);
      assert.equal(clock.minute, 10);
    });

    it('genera notificaciones de vencimiento/próximo horario sin duplicados (idempotencia)', () => {
      const now = new Date('2026-06-15T14:00:00.000Z');
      const keys = new Set<string>();
      const assets = [
        {
          id_activo: 'ESD-0002',
          id_planta: 'PLT-AZT-01',
          descripcion: 'Tapete SMT-04',
          proxima_auditoria: new Date(now.getTime() + 20 * 60_000).toISOString(),
          recurrencia: {
            frecuencia_tipo: 'POR_TURNO' as const,
            frecuencia_intervalo: 1,
            modo_horario: 'INICIO_TURNO' as const,
            aviso_previo_minutos: 30,
          },
        },
        {
          id_activo: 'ESD-0005',
          id_planta: 'PLT-AZT-01',
          descripcion: 'Pulsera ENS-07',
          proxima_auditoria: new Date(now.getTime() - 60 * 60_000).toISOString(),
          recurrencia: {
            frecuencia_tipo: 'SEMANAL' as const,
            frecuencia_intervalo: 1,
            modo_horario: 'HORA_FIJA' as const,
            hora_programada: '07:00',
            aviso_previo_minutos: 60,
          },
        },
      ];

      const firstRun = evaluateAssetScheduleAlerts(assets, keys, now);
      assert.equal(firstRun.length, 2);
      assert.equal(firstRun[0].tipo_alerta, 'HORARIO_PROGRAMADO');
      assert.equal(firstRun[1].tipo_alerta, 'VENCIDO');

      const secondRun = evaluateAssetScheduleAlerts(assets, keys, now);
      assert.equal(secondRun.length, 0, 'No debe duplicar alertas ya emitidas');
    });
  });
});
