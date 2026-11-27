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
    setName: (n) => { name = n; },
    getLastRow: () => rows.length,
    getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
    getDataRange: () => ({ getValues: () => rows.map((r) => [...r]) }),
    appendRow: (row) => rows.push([...row]),
    setFrozenRows: () => {},
    autoResizeColumns: () => {},
    getRange: (row, col, numRows = 1, numCols = 1) => ({
      getValue: () => (rows[row - 1] ? rows[row - 1][col - 1] : ''),
      getValues: () => {
        const out = [];
        for (let r = 0; r < numRows; r++) {
          const src = rows[row + r - 1] || [];
          const slice = [];
          for (let c = 0; c < numCols; c++) slice.push(src[col + c - 1] ?? '');
          out.push(slice);
        }
        return out;
      },
      setValue: (val) => {
        while (rows.length < row) rows.push([]);
        while (rows[row - 1].length < col) rows[row - 1].push('');
        rows[row - 1][col - 1] = val;
      },
      setValues: (matrix) => {
        for (let r = 0; r < matrix.length; r++) {
          while (rows.length < row + r) rows.push([]);
          for (let c = 0; c < numCols; c++) rows[row + r - 1][col + c - 1] = matrix[r][c];
        }
        return { setFontWeight: () => ({ setBackground: () => ({ setFontColor: () => {} }) }) };
      },
      merge: () => ({
        setBackground: () => ({ setFontColor: () => ({ setFontWeight: () => {} }) }),
      }),
      setBackground: () => ({ setFontColor: () => ({ setFontWeight: () => {} }) }),
      setFontWeight: () => ({ setBackground: () => ({ setFontColor: () => {} }) }),
    }),
    _rows: rows,
  };
}

function createGasEnv(options = {}) {
  const nowIso = new Date().toISOString();
  const sheets = {
    Seguridad_Usuarios: [
      ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
      ['admin.a@acme.com', 'TNT-ACME', 'PLT-A1', 'CLIENT_ADMIN', nowIso],
      ['tech.a@acme.com', 'TNT-ACME', 'PLT-A1', 'TECNICO_CAPA', nowIso],
    ],
    Cat_Clientes: [
      ['id_cliente', 'nombre', 'logo', 'color', 'extra', 'activo', 'ui_json'],
      ['TNT-ACME', 'ACME', '', '#005565', '', 'TRUE', '{"nombre_app":"ACME ESD"}'],
    ],
    Cat_Plantas: [
      ['id_planta', 'id_cliente', 'nombre_planta', 'ubicacion', 'activo'],
      ['PLT-A1', 'TNT-ACME', 'Planta ACME Norte', 'MTY', 'TRUE'],
      ['PLT-A2', 'TNT-ACME', 'Planta ACME Sur', 'GDL', 'TRUE'],
      ['PLT-B1', 'TNT-OTHER', 'Planta Rival', 'CDMX', 'TRUE'],
    ],
    Cat_Areas: [
      ['id_area', 'id_planta', 'nombre_area', 'color'],
      ['AREA-A1', 'PLT-A1', 'SMT Line 1', '#005565'],
      ['AREA-A2', 'PLT-A2', 'SMT Line 2', '#005565'],
      ['AREA-B1', 'PLT-B1', 'SMT Rival', '#ff0000'],
    ],
    Cat_Formularios: [
      ['id_formulario', 'nombre_formulario', 'descripcion'],
      ['FRM-S20', 'Protocolo Tapete S20.20', 'ANSI/ESD S20.20'],
    ],
    Cat_Preguntas: [
      ['id_pregunta', 'enunciado', 'tipo', 'req', 'ayuda', 'config_json'],
      ['PRG-1', 'Resistencia Rtg', 'CIENTIFICA', 'TRUE', '', JSON.stringify({ unit: 'Ohms' })],
    ],
    DB_Activos: [
      ['id_activo', 'id_area', 'id_formulario', 'descripcion', 'estado', 'fecha_registro'],
      ['ESD-0001', 'AREA-A1', 'FRM-S20', 'Mesa Real SMT-01', 'FALLA', '2026-01-01T00:00:00Z'],
      ['ESD-0002', 'AREA-A2', 'FRM-S20', 'Mesa Sur SMT-02', 'ACTIVO', '2026-01-01T00:00:00Z'],
      ['ESD-9999', 'AREA-B1', 'FRM-S20', 'Mesa Rival', 'ACTIVO', '2026-01-01T00:00:00Z'],
    ],
    DB_Auditorias: [
      ['id_aud', 'id_activo', 'ini', 'fin', 'auditor', 'dictamen', 'seg', 'modo'],
      ['AUD-REAL-1', 'ESD-0001', nowIso, nowIso, 'auditor.real@acme.com', 'NO CUMPLE', 95, 'AUDITORIA'],
    ],
    DB_Respuestas: [
      ['id_res', 'id_aud', 'id_preg', 'iter', 'val1', 'val2', 'eval'],
      ['RES-REAL-1', 'AUD-REAL-1', 'PRG-1', 1, '9.9', '11', 'FAIL'],
    ],
    DB_Tickets: [
      ['id_ticket', 'id_activo', 'id_aud', 'fecha', 'estado', 'json'],
      ['TKT-REAL-1', 'ESD-0001', 'AUD-REAL-1', nowIso, 'ABIERTO', JSON.stringify({ notas: 'Tapete fuera de rango' })],
      ['TKT-RIVAL-1', 'ESD-9999', '', nowIso, 'ABIERTO', JSON.stringify({ notas: 'Secreto rival' })],
    ],
    DB_Audit_Trail: [
      ['id', 'fecha', 'usuario', 'mod', 'acc', 'det'],
      ['TRL-1', nowIso, 'admin.a@acme.com', 'DATAHUB', 'EXPORTAR_REPORTE_ETL', JSON.stringify({ filas: 42, dataset: 'MASTER_EAV_PIVOT', destino: 'CSV_DOWNLOAD' })],
      ['TRL-2', nowIso, 'tech.a@acme.com', 'CAPA', 'RESOLVER_TICKET', JSON.stringify({ id_ticket: 'TKT-9', id_activo: 'ESD-0001', evidencias: 2 })],
    ],
  };

  const sheetsMap = new Map(Object.entries(sheets).map(([k, v]) => [k, makeMockSheet(k, v)]));
  const propsStore = new Map();
  const cacheStore = new Map();
  const createdBooks = [];
  let lastRenderedHtml = '';

  const ss = {
    getId: () => 'SS-1',
    getSheetByName: (n) => sheetsMap.get(n) || null,
    getSheets: () => Array.from(sheetsMap.values()),
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: () => ss,
      flush: () => {},
      create: (title) => {
        const bookSheets = [makeMockSheet('Hoja 1', [])];
        const book = {
          _title: title,
          _sheets: bookSheets,
          getId: () => 'BOOK-1',
          getUrl: () => 'https://sheets.test/BOOK-1',
          getSheets: () => bookSheets,
          insertSheet: (sName) => {
            const s = makeMockSheet(sName, []);
            bookSheets.push(s);
            return s;
          },
          deleteSheet: (target) => {
            const idx = bookSheets.indexOf(target);
            if (idx >= 0) bookSheets.splice(idx, 1);
          },
        };
        createdBooks.push(book);
        return book;
      },
    },
    HtmlService: {
      createHtmlOutput: (html) => {
        lastRenderedHtml = html;
        return {
          getAs: () => ({
            setName: () => {},
            getBytes: () => Buffer.from(html, 'utf8'),
          }),
        };
      },
    },
    Session: {
      getActiveUser: () => ({ getEmail: () => options.activeEmail ?? 'admin.a@acme.com' }),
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
      base64Encode: (buf) => Buffer.from(buf).toString('base64'),
      base64EncodeWebSafe: (i) =>
        (Buffer.isBuffer(i) ? i : Array.isArray(i) ? Buffer.from(i.map((b) => b & 0xff)) : Buffer.from(String(i))).toString('base64url'),
      base64DecodeWebSafe: (s) => Buffer.from(String(s), 'base64url'),
      computeHmacSha256Signature: (m, sec) => Array.from(crypto.createHmac('sha256', String(sec)).update(String(m)).digest()),
      formatDate: (d) => new Date(d).toISOString().slice(0, 10),
    },
    _getLastHtml: () => lastRenderedHtml,
    _createdBooks: createdBooks,
  };

  vm.createContext(sandbox);
  for (const file of ['1_Config.js', '5_Mod_Admin.js', '6_Mod_Dashboard.js', '8_Mod_IA.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  }
  return sandbox;
}

describe('Unit 6 — Palanca 2: ANSI Certificate Security & Monolith Decomposition', () => {
  it('1. exportSegmentedStationReport ignores forged client estado_kpi/historial and reads authoritative DB truth', () => {
    const env = createGasEnv({ activeEmail: 'tech.a@acme.com' });

    const res = env.exportSegmentedStationReport({
      format: 'PDF',
      asset: {
        id_activo: 'ESD-0001',
        descripcion: 'FORGED PERFECT STATION',
        planta: 'FORGED PLANT',
        estado_kpi: 'CUMPLE',
        fecha_vencimiento: '2099-12-31',
        historial: [
          {
            id_auditoria: 'FAKE-AUD-999',
            fecha: new Date().toISOString(),
            auditor: 'attacker@evil.com',
            dictamen: 'CUMPLE',
            modo_ejecucion: 'AUDITORIA',
            detalles: [{ pregunta: 'Fake', lecturas: [{ valor: '1.0 x 10^6', resultado: 'PASS' }] }],
          },
        ],
      },
    });

    assert.equal(res.success, true);
    const html = env._getLastHtml();

    // Must contain authoritative DB truth
    assert.match(html, /Mesa Real SMT-01/);
    assert.match(html, /Planta ACME Norte/);
    assert.match(html, /FALLA/);
    assert.match(html, /AUD-REAL-1/);
    assert.match(html, /NO CUMPLE/);
    assert.match(html, /9\.9 x 10\^11/);

    // Must NEVER contain forged client fields
    assert.doesNotMatch(html, /FORGED PERFECT STATION/);
    assert.doesNotMatch(html, /FORGED PLANT/);
    assert.doesNotMatch(html, /2099-12-31/);
    assert.doesNotMatch(html, /FAKE-AUD-999/);
    assert.doesNotMatch(html, /attacker@evil\.com/);
  });

  it('2. exportSegmentedStationReport enforces tenant/plant RLS and rejects cross-plant or missing assets', () => {
    const env = createGasEnv({ activeEmail: 'tech.a@acme.com' });

    const crossPlant = env.exportSegmentedStationReport({ id_activo: 'ESD-0002', format: 'PDF' });
    assert.equal(crossPlant.success, false);
    assert.match(crossPlant.error, /acceso|planta|permiso|denegado/i);

    const crossTenant = env.exportSegmentedStationReport({ id_activo: 'ESD-9999', format: 'PDF' });
    assert.equal(crossTenant.success, false);
    assert.match(crossTenant.error, /acceso|planta|permiso|denegado/i);

    const missing = env.exportSegmentedStationReport({ id_activo: 'ESD-NO-EXISTE', format: 'PDF' });
    assert.equal(missing.success, false);
    assert.match(missing.error, /no existe|encontr/i);
  });

  it('3. exportSegmentedStationReport supports id_activo-only SHEETS export using authoritative DB data', () => {
    const env = createGasEnv({ activeEmail: 'tech.a@acme.com' });
    const res = env.exportSegmentedStationReport({ id_activo: 'ESD-0001', format: 'SHEETS' });
    assert.equal(res.success, true);
    assert.equal(env._createdBooks.length, 1);

    const genSheet = env._createdBooks[0]._sheets.find((s) => s.getName() === '1_Info_General');
    const readSheet = env._createdBooks[0]._sheets.find((s) => s.getName() === '2_Lecturas_Tecnicas');
    assert.ok(genSheet);
    assert.ok(readSheet);
    assert.ok(JSON.stringify(genSheet._rows).includes('Mesa Real SMT-01'));
    assert.ok(JSON.stringify(genSheet._rows).includes('FALLA'));
    assert.ok(JSON.stringify(readSheet._rows).includes('AUD-REAL-1'));
  });

  it('4. getAdminData returns users, roles, plants, enriched auditLogs and filtered etlCatalog', () => {
    const env = createGasEnv({ activeEmail: 'admin.a@acme.com' });
    const res = env.getAdminData();
    assert.equal(res.success, true);
    assert.equal(res.usuarios.length, 2);
    assert.ok(res.roles.length >= 4);
    assert.equal(res.auditLogs.length, 2);
    assert.match(res.auditLogs[0].resumen_cambio, /Ticket CAPA TKT-9/);
    assert.match(res.auditLogs[1].resumen_cambio, /42 registros/);
    assert.equal(res.etlCatalog.dynamicQuestions.length, 1);
    assert.equal(
      res.etlCatalog.entities.some((e) => e.entity_id === 'Seguridad_Usuarios'),
      false
    );
  });

  it('5. buildTenantOperationalSnapshot_ isolates by plant, computes KPIs and resolves explicit/numeric asset matches', () => {
    const env = createGasEnv({ activeEmail: 'admin.a@acme.com' });
    const ss = env.SpreadsheetApp.getActiveSpreadsheet();
    const session = env.getUserSession(false);

    const snap = env.buildTenantOperationalSnapshot_(ss, session, 'Qué pasó con el equipo 1?', {});
    assert.equal(snap.kpis.total, 1);
    assert.equal(snap.kpis.falla, 1);
    assert.equal(snap.matchedAssets.length, 1);
    assert.equal(snap.matchedAssets[0].id_activo, 'ESD-0001');
    assert.equal(snap.openTicketsSummary.length, 1);
    assert.match(snap.promptContextBlock, /ESD-0001/);
    assert.match(snap.promptContextBlock, /AUD-REAL-1/);
    assert.doesNotMatch(snap.promptContextBlock, /ESD-9999|Secreto rival/);
  });
});
