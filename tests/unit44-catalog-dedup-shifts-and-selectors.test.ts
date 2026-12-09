import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  resolveUniquePlantShifts,
  resolveUniqueScopedAreas,
  resolveUniqueScopedOrgNodes,
  resolveUniqueShiftFilterOptions,
  resolveUniqueWorkTeams,
} from '../frontend-react/src/shared/utils/catalogDedupHelpers';
import type {
  OrgHierarchyNodeDto,
  PlantShiftDto,
  TenantWorkTeamDto,
  WorkspaceAreaCatalogItem,
} from '../src/domain/contracts/sharedDomain';

const MULTI_PLANT_SHIFTS: PlantShiftDto[] = [
  {
    id_turno: 'TRN-PLT-AZT-01-T1',
    id_planta: 'PLT-AZT-01',
    codigo_turno: 'T1',
    nombre_turno: 'Matutino',
    hora_inicio: '06:00',
    hora_fin: '14:00',
    cruza_medianoche: false,
    dias_operacion: [1, 2, 3, 4, 5, 6],
    orden: 1,
    activo: true,
  },
  {
    id_turno: 'TRN-PLT-AZT-01-T2',
    id_planta: 'PLT-AZT-01',
    codigo_turno: 'T2',
    nombre_turno: 'Vespertino',
    hora_inicio: '14:00',
    hora_fin: '22:00',
    cruza_medianoche: false,
    dias_operacion: [1, 2, 3, 4, 5, 6],
    orden: 2,
    activo: true,
  },
  {
    id_turno: 'TRN-PLT-AZT-01-T3',
    id_planta: 'PLT-AZT-01',
    codigo_turno: 'T3',
    nombre_turno: 'Nocturno',
    hora_inicio: '22:00',
    hora_fin: '06:00',
    cruza_medianoche: true,
    dias_operacion: [1, 2, 3, 4, 5, 6],
    orden: 3,
    activo: true,
  },
  {
    id_turno: 'TRN-PLT-MYA-02-T1',
    id_planta: 'PLT-MYA-02',
    codigo_turno: 'T1',
    nombre_turno: 'Matutino',
    hora_inicio: '07:00',
    hora_fin: '15:00',
    cruza_medianoche: false,
    dias_operacion: [1, 2, 3, 4, 5],
    orden: 1,
    activo: true,
  },
  {
    id_turno: 'TRN-PLT-MYA-02-T2',
    id_planta: 'PLT-MYA-02',
    codigo_turno: 'T2',
    nombre_turno: 'Vespertino',
    hora_inicio: '15:00',
    hora_fin: '23:00',
    cruza_medianoche: false,
    dias_operacion: [1, 2, 3, 4, 5],
    orden: 2,
    activo: true,
  },
];

describe('Unit 44 — Deduplicación de Turnos, Áreas, Nodos y Equipos Multi-Planta', () => {
  it('1. Filtra turnos por planta seleccionada y elimina duplicados T1/T2 entre plantas', () => {
    const aztShifts = resolveUniquePlantShifts(MULTI_PLANT_SHIFTS, 'PLT-AZT-01');
    assert.deepEqual(
      aztShifts.map((s) => `${s.codigo_turno} · ${s.nombre_turno}`),
      ['T1 · Matutino', 'T2 · Vespertino', 'T3 · Nocturno']
    );
    assert.ok(aztShifts.every((s) => s.id_planta === 'PLT-AZT-01'));

    const myaShifts = resolveUniquePlantShifts(MULTI_PLANT_SHIFTS, 'PLT-MYA-02');
    assert.deepEqual(
      myaShifts.map((s) => `${s.codigo_turno} · ${s.nombre_turno}`),
      ['T1 · Matutino', 'T2 · Vespertino']
    );
    assert.ok(myaShifts.every((s) => s.id_planta === 'PLT-MYA-02'));

    // En vista global (ALL) tampoco muestra T1 ni T2 duplicados
    const globalShifts = resolveUniquePlantShifts(MULTI_PLANT_SHIFTS, 'ALL');
    assert.deepEqual(
      globalShifts.map((s) => s.codigo_turno),
      ['T1', 'T2', 'T3']
    );
  });

  it('2. Filtros analíticos de turno jamás duplican "Matutino (T1)" junto a "Matutino"', () => {
    const opts = resolveUniqueShiftFilterOptions(MULTI_PLANT_SHIFTS, 'ALL');
    assert.equal(opts.length, 3);
    assert.deepEqual(
      opts.map((o) => o.label),
      ['Matutino (T1)', 'Vespertino (T2)', 'Nocturno (T3)']
    );

    const fallback = resolveUniqueShiftFilterOptions([], 'ALL');
    assert.deepEqual(
      fallback.map((o) => o.label),
      ['Matutino', 'Vespertino', 'Nocturno']
    );
  });

  it('3. Deduplica áreas, nodos jerárquicos y equipos de trabajo por planta e ID/nombre', () => {
    const areas: WorkspaceAreaCatalogItem[] = [
      { id_area: 'A1', id_planta: 'PLT-AZT-01', nombre_area: 'Línea SMT' },
      { id_area: 'A1-DUP', id_planta: 'PLT-AZT-01', nombre_area: 'línea smt' },
      { id_area: 'A2', id_planta: 'PLT-MYA-02', nombre_area: 'Línea SMT' },
    ];
    assert.equal(resolveUniqueScopedAreas(areas, 'PLT-AZT-01').length, 1);
    assert.equal(resolveUniqueScopedAreas(areas, 'ALL').length, 2);

    const nodes: OrgHierarchyNodeDto[] = [
      {
        node_id: 'N1',
        tenant_id: 'T1',
        parent_node_id: null,
        level_depth: 2,
        level_type: 'NAVE',
        nombre: 'Nave A',
        path_materialized: 'Planta Guadalajara / Nave A',
        id_planta_ref: 'PLT-AZT-01',
        activo: true,
      },
      {
        node_id: 'N1-DUP',
        tenant_id: 'T1',
        parent_node_id: null,
        level_depth: 2,
        level_type: 'NAVE',
        nombre: 'Nave A',
        path_materialized: 'Planta Guadalajara / Nave A',
        id_planta_ref: 'PLT-AZT-01',
        activo: true,
      },
      {
        node_id: 'N2',
        tenant_id: 'T1',
        parent_node_id: null,
        level_depth: 2,
        level_type: 'NAVE',
        nombre: 'Nave Maya',
        path_materialized: 'Planta Monterrey / Nave Maya',
        id_planta_ref: 'PLT-MYA-02',
        activo: true,
      },
    ];
    assert.deepEqual(
      resolveUniqueScopedOrgNodes(nodes, 'PLT-AZT-01').map((n) => n.node_id),
      ['N1']
    );

    const teams: TenantWorkTeamDto[] = [
      {
        team_id: 'TM-1',
        tenant_id: 'T1',
        team_code: 'CAL',
        nombre: 'Calidad ESD',
        especialidad_libre: 'Metrología',
        lider_nombre: 'Ana',
        assigned_shift_ids: [],
        assigned_plant_ids: ['PLT-AZT-01'],
        assigned_node_ids: [],
        member_employee_numbers: [],
        sla_horas_objetivo: 4,
        routing_rules: [],
        activo: true,
        updated_at: '2026-12-07T00:00:00Z',
      },
      {
        team_id: 'TM-1-DUP',
        tenant_id: 'T1',
        team_code: 'CAL2',
        nombre: 'Calidad ESD',
        especialidad_libre: 'Metrología',
        lider_nombre: 'Ana',
        assigned_shift_ids: [],
        assigned_plant_ids: ['PLT-AZT-01'],
        assigned_node_ids: [],
        member_employee_numbers: [],
        sla_horas_objetivo: 4,
        routing_rules: [],
        activo: true,
        updated_at: '2026-12-07T00:00:00Z',
      },
    ];
    assert.equal(resolveUniqueWorkTeams(teams, 'PLT-AZT-01').length, 1);
  });
});
