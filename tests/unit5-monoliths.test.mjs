import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');

function makeMockSheet(name, initialRows) {
  const rows = initialRows.map((r) => [...r]);
  return {
    getName: () => name,
    getLastRow: () => rows.length,
    getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
    getDataRange: () => ({ getValues: () => rows.map((r) => [...r]) }),
    appendRow: (row) => rows.push([...row]),
    getRange: (row, col) => ({
      getValue: () => (rows[row - 1] ? rows[row - 1][col - 1] : ''),
      setValue: (val) => {
        while (rows.length < row) rows.push([]);
        while (rows[row - 1].length < col) rows[row - 1].push('');
        rows[row - 1][col - 1] = val;
      },
    }),
  };
}

function createGasEnv() {
  const sheets = {
    Seguridad_Usuarios: [
      ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
      ['admin@acme.com', 'TNT-ACME', 'PLT-1', 'CLIENT_ADMIN', ''],
    ],
    Cat_Clientes: [
      ['id_cliente', 'nombre', 'logo', 'color', 'extra', 'activo', 'ui_json'],
      ['TNT-ACME', 'ACME', '', '#005565', '', 'TRUE', '{"nombre_app":"ACME ESD"}'],
    ],
    Cat_Plantas: [
      ['id_planta', 'id_cliente', 'nombre_planta', 'ubicacion', 'activo'],
      ['PLT-1', 'TNT-ACME', 'Planta Norte', 'MTY', 'TRUE'],
      ['PLT-2', 'TNT-ACME', 'Planta Sur', 'GDL', 'TRUE'],
    ],
    Cat_Areas: [
      ['id_area', 'id_planta', 'nombre_area', 'color'],
      ['AREA-1', 'PLT-1', 'SMT Line 1', '#005565'],
      ['AREA-2', 'PLT-2', 'SMT Line 2', '#005565'],
    ],
    Cat_Formularios: [
      ['id_formulario', 'nombre_formulario', 'descripcion'],
      ['FRM-1', 'Protocolo Tapete', 'ANSI/ESD S20.20'],
    ],
    Cat_Preguntas: [
      ['id_pregunta', 'enunciado', 'tipo', 'req', 'ayuda', 'config_json'],
      ['PRG-1', 'Resistencia Rtg', 'CIENTIFICA', 'TRUE', '', JSON.stringify({ unit: 'Ohms' })],
    ],
    DB_Activos: [
      ['id_activo', 'id_area', 'id_formulario', 'descripcion', 'estado', 'fecha_registro', 'coord_x', 'coord_y'],
      ['ACT-1', 'AREA-1', 'FRM-1', 'Mesa SMT 01', 'ACTIVO', '2026-01-01T00:00:00Z', 30, 40],
      ['ACT-2', 'AREA-2', 'FRM-1', 'Mesa SMT 02', 'ACTIVO', '2026-01-01T00:00:00Z', 60, 70],
    ],
    DB_Auditorias: [
      ['id_aud', 'id_activo', 'ini', 'fin', 'auditor', 'dictamen', 'seg', 'modo'],
      ['AUD-1', 'ACT-1', '2026-02-01T10:00:00Z', '2026-02-01T10:02:00Z', 'aud@acme.com', 'NO CUMPLE', 120, 'AUDITORIA'],
      ['AUD-2', 'ACT-2', '2026-02-02T10:00:00Z', '2026-02-02T10:01:00Z', 'aud@acme.com', 'CUMPLE', 60, 'AUDITORIA'],
    ],
    DB_Respuestas: [
      ['id_res', 'id_aud', 'id_preg', 'iter', 'val1', 'val2', 'eval'],
      ['RES-1', 'AUD-1', 'PRG-1', 2, '2.5', '10', 'FAIL'],
      ['RES-2', 'AUD-1', 'PRG-1', 1, '1.2', '7', 'PASS'],
      ['RES-3', 'AUD-2', 'PRG-1', 1, '3.0', '6', 'PASS'],
    ],
    DB_Tickets: [
      ['id_ticket', 'id_activo', 'id_aud', 'fecha', 'estado', 'json'],
      [
        'TKT-1',
        'ACT-1',
        'AUD-1',
        '2026-02-01T10:05:00Z',
        'CERRADO',
        JSON.stringify({
          notas: 'Resistencia alta',
          causa_raiz: 'Cable roto',
          accion_correctiva: 'Cambio de cable',
          medicion_cierre: '1.5 x 10^6',
          fecha_cierre: '2026-02-01T12:05:00Z',
          reparado_por: 'tech@acme.com',
        }),
      ],
      ['TKT-2', 'ACT-1', '', '2026-02-03T10:00:00Z', 'ABIERTO', JSON.stringify({ notas: 'Desgaste' })],
      ['TKT-3', 'ACT-2', '', '2026-02-03T10:00:00Z', 'ABIERTO', JSON.stringify({ notas: 'Otra planta' })],
    ],
    DB_Audit_Trail: [
      ['id', 'fecha', 'usuario', 'mod', 'acc', 'det'],
      ['TRL-1', '2026-02-01T08:00:00Z', 'admin@acme.com', 'ADMIN', 'LOGIN', '{}'],
      ['TRL-2', '2026-02-02T09:00:00Z', 'admin@acme.com', 'CAPA', 'CLOSE', '{}'],
    ],
  };

  const sheetsMap = new Map(Object.entries(sheets).map(([k, v]) => [k, makeMockSheet(k, v)]));
  const propsStore = new Map();
  const cacheStore = new Map();
  const ss = {
    getId: () => 'SS-1',
    getSheetByName: (n) => sheetsMap.get(n) || null,
    getSheets: () => Array.from(sheetsMap.values()),
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss },
    Session: {
      getActiveUser: () => ({ getEmail: () => 'admin@acme.com' }),
      getEffectiveUser: () => ({ getEmail: () => 'owner@saas.com' }),
      getScriptTimeZone: () => 'UTC',
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (propsStore.has(k) ? propsStore.get(k) : null),
        setProperty: (k, v) => propsStore.set(k, String(v)),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cacheStore.has(k) ? cacheStore.get(k) : null),
        put: (k, v) => cacheStore.set(k, String(v)),
        remove: (k) => cacheStore.delete(k),
        removeAll: (keys) => keys.forEach((k) => cacheStore.delete(k)),
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      base64EncodeWebSafe: (i) =>
        (Buffer.isBuffer(i) ? i : Array.isArray(i) ? Buffer.from(i.map((b) => b & 0xff)) : Buffer.from(String(i))).toString('base64url'),
      base64DecodeWebSafe: (s) => Buffer.from(String(s), 'base64url'),
      computeHmacSha256Signature: (m, sec) => Array.from(crypto.createHmac('sha256', String(sec)).update(String(m)).digest()),
      formatDate: (d) => new Date(d).toISOString().slice(0, 10),
    },
  };
  vm.createContext(sandbox);
  for (const file of ['1_Config.js', '5_Mod_Admin.js', '6_Mod_Dashboard.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  }
  return sandbox;
}

describe('Unit 5 — Monolith Characterization Pinning (exportFlatReport & getDashboardData)', () => {
  it('pins exportFlatReport Dataset 1 (MASTER_EAV_PIVOT) formatting, filters and CAPA join', () => {
    const env = createGasEnv();
    const res = env.exportFlatReport({
      mode: 'PREVIEW',
      active_dataset: 'MASTER_EAV_PIVOT',
      scientific_format: 'HUMAN_POW',
      filters: { id_planta: 'PLT-1', dictamen: 'SOLO_FALLAS' },
      joins: { include_asset_metadata: true, include_capa_summary: true, include_evaluation_result: true },
    });

    assert.equal(res.success, true);
    assert.equal(res.totalRows, 1);
    assert.ok(res.headers.includes('Resistencia Rtg'));
    assert.ok(res.headers.includes('Resistencia Rtg (Punto 2)'));
    assert.ok(res.headers.includes('Resistencia Rtg [Dictamen]'));
    const rtgIdx = res.headers.indexOf('Resistencia Rtg');
    const capaIdx = res.headers.indexOf('Diagnóstico / Acción CAPA');
    assert.equal(res.rows[0][rtgIdx], '1.2 × 10^7 Ohms');
    assert.equal(res.rows[0][capaIdx], 'Cambio de cable');
  });

  it('pins exportFlatReport Dataset 1 SPLIT_MANTISSA_EXP format', () => {
    const env = createGasEnv();
    const res = env.exportFlatReport({
      mode: 'PREVIEW',
      active_dataset: 'MASTER_EAV_PIVOT',
      scientific_format: 'SPLIT_MANTISSA_EXP',
    });
    assert.equal(res.success, true);
    assert.equal(res.totalRows, 2);
    assert.ok(res.headers.includes('Resistencia Rtg [Mantisa]'));
    assert.ok(res.headers.includes('Resistencia Rtg [Exponente]'));
  });

  it('pins exportFlatReport Datasets 2, 3, 4 and 5 (Assets, CAPA, Audit Trail, Dynamic)', () => {
    const env = createGasEnv();

    const assets = env.exportFlatReport({ mode: 'PREVIEW', active_dataset: 'ASSETS_INVENTORY', filters: { id_planta: 'PLT-1' } });
    assert.equal(assets.success, true);
    assert.equal(assets.totalRows, 1);
    const openIdx = assets.headers.indexOf('Tickets CAPA Abiertos');
    const totalIdx = assets.headers.indexOf('Total Tickets Históricos');
    assert.equal(assets.rows[0][openIdx], 1);
    assert.equal(assets.rows[0][totalIdx], 2);

    const capa = env.exportFlatReport({ mode: 'PREVIEW', active_dataset: 'CAPA_TICKETS', filters: { id_planta: 'PLT-1' } });
    assert.equal(capa.success, true);
    assert.equal(capa.totalRows, 2);

    const trail = env.exportFlatReport({ mode: 'PREVIEW', active_dataset: 'AUDIT_TRAIL_ISO' });
    assert.equal(trail.success, true);
    assert.equal(trail.totalRows, 2);
    assert.equal(trail.rows[0][0], 'TRL-2'); // reverse chronological

    const dynamic = env.exportFlatReport({ mode: 'PREVIEW', active_dataset: 'Cat_Formularios' });
    assert.equal(dynamic.success, true);
    assert.equal(dynamic.totalRows, 1);
    assert.equal(dynamic.rows[0][0], 'FRM-1');
  });

  it('pins getDashboardData assembly, sorted iterations, CAPA closure injection, RLS and script cache', () => {
    const env = createGasEnv();

    const fresh = env.getDashboardData(true);
    assert.equal(fresh.success, true);
    assert.equal(fresh.cacheHit, false);
    assert.equal(fresh.activos.length, 1);
    assert.equal(fresh.activos[0].id_activo, 'ACT-1');
    assert.equal(fresh.activos[0].tickets_abiertos, 1);
    assert.equal(fresh.openTicketsCount, 1);
    assert.equal(fresh.activos[0].coord_x, 30);
    assert.equal(fresh.activos[0].coord_y, 40);

    // Closed CAPA ticket with medicion_cierre is injected as latest history entry (12:05 > 10:02)
    assert.equal(fresh.activos[0].historial.length, 2);
    assert.equal(fresh.activos[0].historial[0].modo_ejecucion, 'RESOLUCION CAPA');
    assert.equal(fresh.activos[0].historial[0].detalles[0].lecturas[0].valor, '1.5 x 10^6');

    // Original audit readings must be sorted by iteration (1 before 2) with scientific format
    const origAud = fresh.activos[0].historial[1];
    assert.equal(origAud.id_auditoria, 'AUD-1');
    assert.deepEqual(
      Array.from(origAud.detalles[0].lecturas, (l) => Number(l.iteracion)),
      [1, 2]
    );
    assert.equal(origAud.detalles[0].lecturas[0].valor, '1.2 x 10^7');
    assert.equal(origAud.ticket_capa.id_ticket, 'TKT-1');

    // Second call without forceRefresh hits ScriptCache
    const cached = env.getDashboardData(false);
    assert.equal(cached.success, true);
    assert.equal(cached.cacheHit, true);
    assert.equal(cached.openTicketsCount, 1);
  });
});
