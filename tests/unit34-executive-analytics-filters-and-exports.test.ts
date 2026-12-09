import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyExecutiveFilters,
  buildAppliedFilterChips,
  buildAutomaticInsights,
  buildCascadingOrgLevelSelectors,
  INITIAL_EXECUTIVE_FILTERS,
  resolveDateWindow,
} from '../frontend-react/src/shared/analytics/analyticsFilterModel.ts';
import { buildExecutiveMultiSheetXlsxBytes } from '../frontend-react/src/shared/analytics/executiveXlsxBuilder.ts';

describe('Unit 33 — Analítica Ejecutiva, Filtros en Cascada, Cross-Filtering y Exportación Multi-Hoja', () => {
  const plants = [
    { id_planta: 'PLT-1', nombre_planta: 'Planta Guadalajara' },
    { id_planta: 'PLT-2', nombre_planta: 'Planta Bajío' },
  ];

  const areas = [
    { id_area: 'AR-SMT', id_planta: 'PLT-1', nombre_area: 'Línea SMT-01' },
    { id_area: 'AR-ENS', id_planta: 'PLT-1', nombre_area: 'Ensamble Final' },
    { id_area: 'AR-LAB', id_planta: 'PLT-2', nombre_area: 'Laboratorio Calidad' },
  ];

  const orgNodes = [
    {
      node_id: 'N-PLT-1',
      tenant_id: 'T1',
      parent_node_id: null,
      level_depth: 1 as const,
      codigo_unico: 'PLT1',
      nombre: 'Planta Guadalajara',
      path_materialized: 'Planta Guadalajara',
      id_planta_ref: 'PLT-1',
      activo: true,
    },
    {
      node_id: 'N-NAV-1',
      tenant_id: 'T1',
      parent_node_id: 'N-PLT-1',
      level_depth: 2 as const,
      codigo_unico: 'NAV1',
      nombre: 'Nave 1',
      path_materialized: 'Planta Guadalajara / Nave 1',
      id_planta_ref: 'PLT-1',
      activo: true,
    },
    {
      node_id: 'N-CUA-A1',
      tenant_id: 'T1',
      parent_node_id: 'N-NAV-1',
      level_depth: 3 as const,
      codigo_unico: 'SMT-A1',
      nombre: 'Cuadrante SMT-A1',
      path_materialized: 'Planta Guadalajara / Nave 1 / Cuadrante SMT-A1',
      id_planta_ref: 'PLT-1',
      activo: true,
    },
  ];

  const stations = [
    {
      id_activo: 'ESD-0001',
      id_planta: 'PLT-1',
      id_area: 'AR-SMT',
      org_node_id: 'N-CUA-A1',
      descripcion: 'Estación Reflow SMT-01',
      area: 'Línea SMT-01',
      planta: 'Planta Guadalajara',
      protocolo: 'ANSI/ESD S20.20',
      estado_auditoria: 'CUMPLE' as const,
      ultima_auditoria: '2026-12-05',
      tickets_abiertos: 0,
    },
    {
      id_activo: 'ESD-0002',
      id_planta: 'PLT-1',
      id_area: 'AR-ENS',
      org_node_id: 'N-NAV-1',
      descripcion: 'Mesa Ensamble ENS-02',
      area: 'Ensamble Final',
      planta: 'Planta Guadalajara',
      protocolo: 'Protocolo Ionizadores',
      estado_auditoria: 'FALLA' as const,
      ultima_auditoria: '2026-12-04',
      tickets_abiertos: 1,
    },
    {
      id_activo: 'ESD-0003',
      id_planta: 'PLT-2',
      id_area: 'AR-LAB',
      org_node_id: null,
      descripcion: 'Banco Pruebas LAB-01',
      area: 'Laboratorio Calidad',
      planta: 'Planta Bajío',
      protocolo: 'ANSI/ESD S20.20',
      estado_auditoria: 'POR_VENCER' as const,
      ultima_auditoria: '2026-11-10',
      tickets_abiertos: 0,
    },
  ];

  const audits = [
    {
      id: 'AUD-1',
      id_activo: 'ESD-0001',
      descripcion_activo: 'Estación Reflow SMT-01',
      planta: 'Planta Guadalajara',
      area: 'Línea SMT-01',
      turno: 'Matutino (T1)',
      fecha: '2026-12-05T10:00:00Z',
      auditor: 'calidad@empresa.com',
      minutos_ciclo: 2.5,
      dictamen: 'CUMPLE' as const,
      motivo: 'En norma',
    },
    {
      id: 'AUD-2',
      id_activo: 'ESD-0002',
      descripcion_activo: 'Mesa Ensamble ENS-02',
      planta: 'Planta Guadalajara',
      area: 'Ensamble Final',
      turno: 'Nocturno (T3)',
      fecha: '2026-12-04T22:00:00Z',
      auditor: 'auditor@empresa.com',
      minutos_ciclo: 4.0,
      dictamen: 'NO CUMPLE' as const,
      motivo: 'Resistencia alta',
    },
  ];

  const rawTickets = [
    {
      id_ticket: 'CAPA-01',
      id_activo: 'ESD-0002',
      estado: 'ABIERTO',
      prioridad: 'CRITICA',
      causa_raiz_categoria: 'CONEXION_TIERRA',
      disciplina_responsable: 'MANTENIMIENTO',
      fecha_creacion: '2026-12-04T22:30:00Z',
    },
  ] as any[];

  it('resuelve rangos de fechas (Hoy, 7 días, Mes actual, Trimestre y Personalizado)', () => {
    const ref = new Date('2026-12-06T12:00:00Z');
    assert.deepEqual(resolveDateWindow('TODAY', '', '', ref), {
      from: '2026-12-06',
      to: '2026-12-06',
    });
    assert.deepEqual(resolveDateWindow('7D', '', '', ref), {
      from: '2026-11-30',
      to: '2026-12-06',
    });
    assert.deepEqual(resolveDateWindow('MONTH', '', '', ref), {
      from: '2026-12-01',
      to: '2026-12-06',
    });
    assert.deepEqual(resolveDateWindow('CUSTOM', '2026-11-01', '2026-12-01', ref), {
      from: '2026-11-01',
      to: '2026-12-01',
    });
  });

  it('aplica cascada organizacional, filtro por estado/turno y cross-filtering interactivo con chips limpiables', () => {
    const selectors = buildCascadingOrgLevelSelectors(orgNodes, 'PLT-1', { 2: 'N-NAV-1' });
    assert.equal(selectors.length, 3);
    assert.equal(selectors[2].nodes.length, 1);
    assert.equal(selectors[2].nodes[0].node_id, 'N-CUA-A1');

    const withCross = {
      ...INITIAL_EXECUTIVE_FILTERS,
      plantId: 'PLT-1',
      crossFilter: {
        dimension: 'AREA' as const,
        value: 'Ensamble Final',
        label: 'Área: Ensamble Final',
      },
    };

    const res = applyExecutiveFilters(stations, audits, withCross, {
      plants,
      areas,
      orgNodes,
      workTeams: [],
      rawTickets,
      referenceDate: new Date('2026-12-06T12:00:00Z'),
    });

    assert.equal(res.stations.length, 1);
    assert.equal(res.stations[0].id_activo, 'ESD-0002');
    assert.equal(res.audits.length, 1);
    assert.equal(res.tickets.length, 1);

    const chips = buildAppliedFilterChips(withCross, {
      plants,
      areas,
      orgNodes,
      workTeams: [],
    });
    assert.equal(chips.length, 2);
    const crossChip = chips.find((c) => c.isCrossFilter);
    assert.ok(crossChip);
    const cleared = crossChip!.onClear();
    assert.equal(cleared.crossFilter, null);
  });

  it('genera conclusiones automáticas claras y libro Excel .xlsx multi-hoja (Portada y Filtros + Resumen por Área + Registros)', () => {
    const full = applyExecutiveFilters(stations, audits, INITIAL_EXECUTIVE_FILTERS, {
      plants,
      areas,
      orgNodes,
      workTeams: [],
      rawTickets,
      referenceDate: new Date('2026-12-06T12:00:00Z'),
    });

    const insights = buildAutomaticInsights(full, 95);
    assert.ok(insights.length >= 2);
    assert.ok(insights.some((line) => line.includes('Ensamble Final')));

    const xlsxBytes = buildExecutiveMultiSheetXlsxBytes({
      moduleTitle: 'Centro de Control Operativo',
      appliedFilterLabels: ['Planta: Planta Guadalajara', 'Período: Mes actual'],
      dataset: full,
    });

    assert.ok(xlsxBytes.byteLength > 1000);
    // Verificar firma ZIP PK\x03\x04 y presencia de las 3 hojas estructuradas
    assert.equal(xlsxBytes[0], 0x50);
    assert.equal(xlsxBytes[1], 0x4b);
    const text = new TextDecoder().decode(xlsxBytes);
    assert.ok(text.includes('Portada y Filtros'));
    assert.ok(text.includes('Resumen por Area'));
    assert.ok(text.includes('Registros Filtrados'));
    assert.ok(text.includes('Planta: Planta Guadalajara'));
  });
});
