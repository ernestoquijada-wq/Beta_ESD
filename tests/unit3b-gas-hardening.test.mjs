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
    getDataRange: () => ({
      getValues: () => rows.map((r) => [...r]),
    }),
    appendRow: (row) => {
      rows.push([...row]);
    },
    deleteRow: (rowIndex) => {
      rows.splice(rowIndex - 1, 1);
    },
    getRange: (row, col, numRows = 1, numCols = 1) => ({
      setValue: (val) => {
        while (rows.length < row) rows.push([]);
        while (rows[row - 1].length < col) rows[row - 1].push('');
        rows[row - 1][col - 1] = val;
        return {
          setFontWeight: () => ({ setBackground: () => ({ setFontColor: () => {} }) }),
        };
      },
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
      setValues: (matrix) => {
        for (let r = 0; r < matrix.length; r++) {
          while (rows.length < row + r) rows.push([]);
          for (let c = 0; c < numCols; c++) {
            rows[row + r - 1][col + c - 1] = matrix[r][c];
          }
        }
        return {
          setFontWeight: () => ({ setBackground: () => ({ setFontColor: () => {} }) }),
        };
      },
      clearContent: () => {
        for (let r = 0; r < numRows; r++) {
          if (!rows[row + r - 1]) continue;
          for (let c = 0; c < numCols; c++) rows[row + r - 1][col + c - 1] = '';
        }
      },
    }),
    _rows: rows,
  };
}

function createGasEnv(options = {}) {
  const sheetsMap = new Map();
  for (const [name, rows] of Object.entries(options.sheets || {})) {
    sheetsMap.set(name, makeMockSheet(name, rows));
  }
  const propsStore = new Map(Object.entries(options.props || {}));
  const cacheStore = new Map();
  let lockCount = 0;

  const ss = {
    getId: () => 'SHEET-ID-1',
    getSheetByName: (name) => sheetsMap.get(name) || null,
    getSheets: () => Array.from(sheetsMap.values()),
  };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Set,
    Map,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    encodeURIComponent,
    decodeURIComponent,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: () => ss,
    },
    Session: {
      getActiveUser: () => ({ getEmail: () => options.activeEmail ?? '' }),
      getEffectiveUser: () => ({ getEmail: () => options.effectiveEmail ?? 'owner@saas.com' }),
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
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          lockCount++;
          return true;
        },
        waitLock: () => {},
        releaseLock: () => {},
      }),
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      base64EncodeWebSafe: (input) => {
        const buf = Buffer.isBuffer(input)
          ? input
          : Array.isArray(input)
          ? Buffer.from(input.map((b) => b & 0xff))
          : Buffer.from(String(input), 'utf8');
        return buf.toString('base64url');
      },
      base64DecodeWebSafe: (str) => Buffer.from(String(str), 'base64url'),
      computeHmacSha256Signature: (msg, secret) =>
        Array.from(crypto.createHmac('sha256', String(secret)).update(String(msg)).digest()),
      computeDigest: (_alg, msg) =>
        Array.from(crypto.createHash('sha256').update(String(msg)).digest()),
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      formatDate: (d) => new Date(d).toISOString().slice(0, 10),
    },
    _sheets: sheetsMap,
    _getLockCount: () => lockCount,
  };

  vm.createContext(sandbox);
  for (const file of [
    '1_Config.js',
    '1_Mod_Estructura.js',
    '2_Mod_Calidad.js',
    '3_Mod_Operacion.js',
    '4_Mod_CAPA.js',
    '5_Mod_Admin.js',
    '6_Mod_Dashboard.js',
    '8_Mod_IA.js',
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  }
  return sandbox;
}

const MULTI_TENANT_SHEETS = {
  Seguridad_Usuarios: [
    ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
    ['auditor.a@acme.com', 'TNT-ACME', 'PLT-A1', 'AUDITOR', ''],
    ['admin.a@acme.com', 'TNT-ACME', 'PLT-A1', 'CLIENT_ADMIN', ''],
    ['tech.a@acme.com', 'TNT-ACME', 'PLT-A1', 'TECNICO_CAPA', ''],
    ['owner@saas.com', 'TNT-CONTROL', 'GLOBAL', 'SAAS_OWNER', ''],
  ],
  Cat_Clientes: [
    ['id_cliente', 'nombre', 'logo', 'color', 'extra', 'activo', 'ui_json'],
    ['TNT-ALPHA', 'Alpha', '', '#111111', '', 'TRUE', JSON.stringify({ report_export_policy: { max_records_per_section: 11 } })],
    ['TNT-ACME', 'ACME', '', '#222222', '', 'TRUE', JSON.stringify({ report_export_policy: { max_records_per_section: 77 } })],
  ],
  Cat_Plantas: [
    ['id_planta', 'id_cliente', 'nombre_planta', 'ubicacion', 'activo'],
    ['PLT-A1', 'TNT-ACME', 'Planta ACME 1', 'MTY', 'TRUE'],
    ['PLT-A2', 'TNT-ACME', 'Planta ACME 2', 'GDL', 'TRUE'],
    ['PLT-B1', 'TNT-OTHER', 'Planta Rival', 'CDMX', 'TRUE'],
  ],
  Cat_Areas: [
    ['id_area', 'id_planta', 'nombre_area', 'color_etiqueta'],
    ['AREA-A1', 'PLT-A1', 'SMT A1', '#005565'],
    ['AREA-A2', 'PLT-A2', 'SMT A2', '#005565'],
    ['AREA-B1', 'PLT-B1', 'SMT Rival', '#ff0000'],
  ],
  Cat_Formularios: [
    ['id_formulario', 'nombre_formulario', 'descripcion'],
    ['FRM-1', 'Checklist ESD', 'S20.20'],
  ],
  Cat_Preguntas: [
    ['id_pregunta', 'enunciado', 'tipo_respuesta', 'requerido', 'ayuda_visual', 'config_json'],
    ['PRG-1', 'Resistencia superficie', 'CIENTIFICA', 'TRUE', '', '{}'],
  ],
  Rel_Form_Preguntas: [
    ['id_rel', 'id_form', 'id_preg', 'orden', 'iter', 'min', 'max', 'tol', 'ok', 'risk', 'up', 'down', 'aud', 'ver'],
    ['REL-1', 'FRM-1', 'PRG-1', 1, 1, 5, 9, 0.8, '', '', '', '', 'TRUE', 'FALSE'],
  ],
  DB_Activos: [
    ['id_activo', 'id_area', 'id_formulario', 'descripcion', 'estado', 'fecha_registro'],
    ['ACT-A1', 'AREA-A1', 'FRM-1', 'Mesa ACME 1', 'ACTIVO', '2026-01-01'],
    ['ACT-A2', 'AREA-A2', 'FRM-1', 'Mesa ACME 2', 'ACTIVO', '2026-01-01'],
    ['ACT-B1', 'AREA-B1', 'FRM-1', 'Mesa Rival', 'ACTIVO', '2026-01-01'],
  ],
  DB_Auditorias: [
    ['id_aud', 'id_activo', 'ini', 'fin', 'auditor', 'dictamen', 'seg', 'modo'],
  ],
  DB_Respuestas: [
    ['id_res', 'id_aud', 'id_preg', 'iter', 'val1', 'val2', 'eval'],
  ],
  DB_Tickets: [
    ['id_ticket', 'id_activo', 'id_aud', 'fecha', 'estado', 'json'],
    ['TKT-A1', 'ACT-A1', 'AUD-1', '2026-01-10', 'ABIERTO', JSON.stringify({ notas: 'Falla A1' })],
    ['TKT-A2', 'ACT-A2', 'AUD-2', '2026-01-10', 'ABIERTO', JSON.stringify({ notas: 'Falla A2' })],
    ['TKT-B1', 'ACT-B1', 'AUD-3', '2026-01-10', 'ABIERTO', JSON.stringify({ notas: 'Falla Rival' })],
    ['TKT-B1-CLOSED', 'ACT-B1', 'AUD-4', '2026-01-10', 'CERRADO', JSON.stringify({ notas: 'Cable roto rival', causa_raiz: 'Cable roto', accion_correctiva: 'Cambio cable' })],
  ],
  DB_Evidencias: [['id', 'id_ticket', 'tipo', 'url', 'fecha']],
  DB_Audit_Trail: [['id', 'fecha', 'usuario', 'mod', 'acc', 'det']],
};

describe('Unit 3B — GAS Backend Hardening (RLS, Boundaries, Locks, DRY)', () => {
  it('1. getCAPAData requires auth and filters tickets to caller plant/tenant RLS scope', () => {
    const anonEnv = createGasEnv({ activeEmail: '', sheets: MULTI_TENANT_SHEETS });
    assert.equal(anonEnv.getCAPAData().success, false);

    const techEnv = createGasEnv({ activeEmail: 'tech.a@acme.com', sheets: MULTI_TENANT_SHEETS });
    const res = techEnv.getCAPAData();
    assert.equal(res.success, true);
    assert.deepEqual(Array.from(res.tickets, (t) => t.id_ticket), ['TKT-A1']);
  });

  it('2. getAssetForKiosk requires auth and blocks cross-plant / cross-tenant asset access', () => {
    const anonEnv = createGasEnv({ activeEmail: '', sheets: MULTI_TENANT_SHEETS });
    assert.equal(anonEnv.getAssetForKiosk('ACT-A1').success, false);

    const audEnv = createGasEnv({ activeEmail: 'auditor.a@acme.com', sheets: MULTI_TENANT_SHEETS });
    assert.equal(audEnv.getAssetForKiosk('ACT-A1').success, true);
    const crossPlant = audEnv.getAssetForKiosk('ACT-A2');
    assert.equal(crossPlant.success, false);
    assert.match(crossPlant.error, /permiso|planta|acceso/i);

    const crossTenant = audEnv.getAssetForKiosk('ACT-B1');
    assert.equal(crossTenant.success, false);
  });

  it('3. saveKioskAudit rejects invalid session, prevents dictamen forgery, and handles missing respuestas on FAIL', () => {
    const anonEnv = createGasEnv({ activeEmail: '', sheets: MULTI_TENANT_SHEETS });
    assert.equal(anonEnv.saveKioskAudit({ id_activo: 'ACT-A1', dictamen_final: 'CUMPLE', respuestas: [] }).success, false);

    const audEnv = createGasEnv({ activeEmail: 'auditor.a@acme.com', sheets: MULTI_TENANT_SHEETS });
    // Forged dictamen: client sends CUMPLE while a response is FAIL -> server must enforce NO CUMPLE & open CAPA ticket
    const forged = audEnv.saveKioskAudit({
      id_activo: 'ACT-A1',
      dictamen_final: 'CUMPLE',
      respuestas: [{ id_pregunta: 'PRG-1', num_iteracion: 1, valor_principal: 2, valor_secundario: 11, resultado_evaluacion: 'FAIL' }],
    });
    assert.equal(forged.success, true);
    const audRows = audEnv._sheets.get('DB_Auditorias')._rows;
    assert.equal(audRows[audRows.length - 1][5], 'NO CUMPLE');
    assert.equal(audEnv._sheets.get('DB_Tickets')._rows.length, MULTI_TENANT_SHEETS.DB_Tickets.length + 1);

    // Missing respuestas on failing audit must not throw TypeError
    const noResp = audEnv.saveKioskAudit({
      id_activo: 'ACT-A1',
      dictamen_final: 'FALLA',
    });
    assert.equal(noResp.success, true);
  });

  it('4. getEstructuraData enforces tenant/plant RLS and blocks read-only mutations on suspended subscription', () => {
    const env = createGasEnv({
      activeEmail: 'admin.a@acme.com',
      sheets: MULTI_TENANT_SHEETS,
      props: {
        'SAAS_SUBSCRIPTION_TNT-ACME': JSON.stringify({ estado_suscripcion: 'SUSPENDIDO', read_only_mode: true }),
      },
    });

    const data = env.getEstructuraData();
    assert.equal(data.success, true);
    assert.deepEqual(Array.from(data.plantas, (p) => p.id_planta), ['PLT-A1']);
    assert.deepEqual(Array.from(data.areas, (a) => a.id_area), ['AREA-A1']);
    assert.deepEqual(Array.from(data.activos, (a) => a.id_activo), ['ACT-A1']);

    // Suspended subscription must block deleteEstructuraItem, saveStationCoordinates, saveFormulario, deletePregunta
    assert.match(env.deleteEstructuraItem('DB_Activos', 'ACT-A1').error, /SOLO LECTURA/i);
    assert.match(env.saveStationCoordinates('ACT-A1', 10, 20).error, /SOLO LECTURA/i);
    assert.match(env.saveFormulario({ nombre_formulario: 'X', relaciones: [] }).error, /SOLO LECTURA/i);
    assert.match(env.deletePregunta('PRG-1').error, /SOLO LECTURA/i);
  });

  it('5. getDashboardData openTicketsCount respects plant/tenant RLS (counts only scoped assets)', () => {
    const env = createGasEnv({ activeEmail: 'auditor.a@acme.com', sheets: MULTI_TENANT_SHEETS });
    const dash = env.getDashboardData('PLT-A1', true);
    assert.equal(dash.success, true);
    // Only ACT-A1 is in PLT-A1 (1 open ticket), NOT 3 across all plants/tenants!
    assert.equal(dash.openTicketsCount, 1);
  });

  it('6. getActiveReportExportPolicy_ resolves active tenant row instead of hardcoded row 2', () => {
    const env = createGasEnv({ activeEmail: 'admin.a@acme.com', sheets: MULTI_TENANT_SHEETS });
    const pol = env.getActiveReportExportPolicy_(env.SpreadsheetApp.getActiveSpreadsheet());
    assert.equal(pol.max_records_per_section, 77);
  });

  it('7. AI endpoints (queryCopilotRagV2, suggestCapaRootCause, getPredictiveDriftAlerts) require valid session and isolate CAPA by RLS', () => {
    const anonEnv = createGasEnv({ activeEmail: '', sheets: MULTI_TENANT_SHEETS });
    assert.equal(anonEnv.queryCopilotRagV2({ pregunta: 'cable roto' }).success, false);
    assert.equal(anonEnv.suggestCapaRootCause({ sintoma_notas: 'cable roto' }).success, false);
    assert.equal(anonEnv.getPredictiveDriftAlerts().success, false);

    // ACME user must NOT receive Rival's closed CAPA ticket TKT-B1-CLOSED in RCA suggestions
    const acmeEnv = createGasEnv({ activeEmail: 'tech.a@acme.com', sheets: MULTI_TENANT_SHEETS });
    const rca = acmeEnv.suggestCapaRootCause({ sintoma_notas: 'cable roto' });
    assert.equal(rca.success, true);
    assert.equal(rca.suggestions.length, 0);
  });

  it('8. updateTenantEntitlements and updateTenantSubscriptionState acquire concurrency locks', () => {
    const env = createGasEnv({ activeEmail: 'owner@saas.com', effectiveEmail: 'owner@saas.com', sheets: MULTI_TENANT_SHEETS });
    const before = env._getLockCount();
    const res1 = env.updateTenantEntitlements({ tenant_id: 'TNT-ACME', ai_monthly_quota: 500 });
    const res2 = env.updateTenantSubscriptionState({ tenant_id: 'TNT-ACME', estado_suscripcion: 'ACTIVO' });
    assert.equal(res1.success, true);
    assert.equal(res2.success, true);
    assert.ok(env._getLockCount() >= before + 2, 'Both mutators must acquire script lock');
  });
});
