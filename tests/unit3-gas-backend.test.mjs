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
      setValues: (matrix) => {
        if (matrix.length !== numRows) {
          throw new Error(`Dimension mismatch: expected ${numRows} rows, got ${matrix.length}`);
        }
        for (let r = 0; r < matrix.length; r++) {
          if (matrix[r].length !== numCols) {
            throw new Error(`Dimension mismatch: expected ${numCols} cols, got ${matrix[r].length}`);
          }
          while (rows.length < row + r) rows.push([]);
          for (let c = 0; c < numCols; c++) {
            rows[row + r - 1][col + c - 1] = matrix[r][c];
          }
        }
      },
      clearContent: () => {
        for (let r = 0; r < numRows; r++) {
          if (!rows[row + r - 1]) continue;
          for (let c = 0; c < numCols; c++) {
            rows[row + r - 1][col + c - 1] = '';
          }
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
  const createdFiles = [];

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
      getScriptProperties: () => {
        if (options.throwOnProperties) throw new Error('PropertiesService unavailable');
        return {
          getProperty: (k) => (propsStore.has(k) ? propsStore.get(k) : null),
          setProperty: (k, v) => propsStore.set(k, String(v)),
        };
      },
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
        tryLock: () => true,
        waitLock: () => {},
        releaseLock: () => {},
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _text: txt,
        setMimeType() {
          return this;
        },
        getContent() {
          return this._text;
        },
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
      base64Decode: (str) => Buffer.from(String(str), 'base64'),
      newBlob: (bytes, contentType) => ({
        _bytes: bytes,
        _contentType: contentType,
        _name: '',
        setName(n) {
          this._name = n;
        },
        getName() {
          return this._name;
        },
        getDataAsString: () => Buffer.from(bytes).toString('utf8'),
      }),
      computeHmacSha256Signature: (msg, secret) => {
        const digest = crypto.createHmac('sha256', String(secret)).update(String(msg)).digest();
        return Array.from(digest);
      },
      computeDigest: (_alg, msg) => {
        const digest = crypto.createHash('sha256').update(String(msg)).digest();
        return Array.from(digest);
      },
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      formatDate: (d) => new Date(d).toISOString().slice(0, 10),
    },
    DriveApp: {
      Access: { DOMAIN_WITH_LINK: 'DOMAIN_WITH_LINK' },
      Permission: { VIEW: 'VIEW' },
      getFileById: () => ({ getParents: () => ({ hasNext: () => false }) }),
      getRootFolder: () => ({
        getFoldersByName: () => ({ hasNext: () => false }),
        createFolder: () => ({
          createFile: (blob) => {
            const rec = { name: blob.getName(), url: `https://drive.test/${blob.getName()}` };
            createdFiles.push(rec);
            return {
              setSharing: () => {},
              getUrl: () => rec.url,
            };
          },
        }),
      }),
    },
    _sheets: sheetsMap,
    _createdFiles: createdFiles,
  };

  vm.createContext(sandbox);
  const filesToLoad = options.files || [
    '1_Config.js',
    '1_Mod_Estructura.js',
    '2_Mod_Calidad.js',
    '4_Mod_CAPA.js',
    '5_Mod_Admin.js',
    '6_Mod_Dashboard.js',
    '8_Mod_IA.js',
  ];
  for (const file of filesToLoad) {
    const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    vm.runInContext(code, sandbox, { filename: file });
  }
  return sandbox;
}

describe('Unit 3 — GAS Backend Security, Multi-Tenant RLS & Data Integrity (ub-mode TDD)', () => {
  it('1. doPost rejects unauthenticated calls to protected RPC operations', () => {
    const env = createGasEnv({
      activeEmail: 'admin@acme.com',
      effectiveEmail: 'owner@saas.com',
      sheets: {
        Seguridad_Usuarios: [
          ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
          ['admin@acme.com', 'TNT-ACME', 'PLT-1', 'CLIENT_ADMIN', ''],
        ],
      },
    });

    const out = env.doPost({
      postData: { contents: JSON.stringify({ operation: 'getAdminData', arguments: [] }) },
    });
    const res = JSON.parse(out.getContent());
    assert.equal(res.success, false);
    assert.equal(res.code, 'UNAUTHORIZED_JWT');
  });

  it('2. doPost maps getTicketsData to getCAPAData when authenticated with valid JWT', () => {
    const env = createGasEnv({
      activeEmail: 'admin@acme.com',
      effectiveEmail: 'owner@saas.com',
      sheets: {
        Seguridad_Usuarios: [
          ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
          ['admin@acme.com', 'TNT-ACME', 'PLT-1', 'CLIENT_ADMIN', ''],
        ],
        DB_Tickets: [['id_ticket', 'id_activo', 'id_aud', 'fecha', 'estado', 'json']],
        DB_Activos: [['id_activo', 'id_area', 'id_form', 'desc', 'estado']],
      },
    });
    const session = env.getUserSession(false);
    const out = env.doPost({
      postData: {
        contents: JSON.stringify({
          operation: 'getTicketsData',
          arguments: [],
          jwtToken: session.jwt_token,
        }),
      },
    });
    const res = JSON.parse(out.getContent());
    assert.equal(res.success, true);
    assert.ok(Array.isArray(res.tickets));
  });

  it('3. getUserSession does NOT escalate anonymous user (empty activeEmail) to SAAS_OWNER', () => {
    const env = createGasEnv({
      activeEmail: '',
      effectiveEmail: 'owner@saas.com',
      sheets: {
        Seguridad_Usuarios: [
          ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
          ['owner@saas.com', 'TNT-CONTROL', 'GLOBAL', 'SAAS_OWNER', ''],
        ],
      },
    });
    const session = env.getUserSession(false);
    assert.notEqual(session.rol, 'SAAS_OWNER');
    assert.equal(session.success, false);
  });

  it('4. getJwtSigningSecret_ fails closed instead of returning hardcoded fallback key', () => {
    const env = createGasEnv({ throwOnProperties: true });
    assert.throws(() => env.getJwtSigningSecret_());
  });

  it('5. saveUser blocks CLIENT_ADMIN from escalating to SAAS_OWNER or writing to another tenant', () => {
    const env = createGasEnv({
      activeEmail: 'clientadmin@acme.com',
      effectiveEmail: 'owner@saas.com',
      sheets: {
        Seguridad_Usuarios: [
          ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
          ['clientadmin@acme.com', 'TNT-ACME', 'PLT-1', 'CLIENT_ADMIN', ''],
        ],
        DB_Audit_Trail: [['id', 'fecha', 'usuario', 'mod', 'acc', 'det']],
      },
    });

    const escRole = env.saveUser({
      email: 'hacker@acme.com',
      id_cliente: 'TNT-ACME',
      id_planta: 'PLT-1',
      rol_asignado: 'SAAS_OWNER',
    });
    assert.equal(escRole.success, false);
    assert.match(escRole.error, /SAAS_OWNER/i);

    const crossTenant = env.saveUser({
      email: 'peer@other.com',
      id_cliente: 'TNT-OTHER',
      id_planta: 'PLT-9',
      rol_asignado: 'AUDITOR',
    });
    assert.equal(crossTenant.success, false);
    assert.match(crossTenant.error, /TNT-OTHER/i);
  });

  it('6. exportFlatReport blocks Dataset 5 export of sensitive system sheets & reads accion_correctiva', () => {
    const env = createGasEnv({
      activeEmail: 'sup@acme.com',
      effectiveEmail: 'owner@saas.com',
      sheets: {
        Seguridad_Usuarios: [
          ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
          ['sup@acme.com', 'TNT-ACME', 'PLT-1', 'SUPERVISOR', ''],
        ],
        Cat_Plantas: [['id_planta', 'id_cliente', 'nombre', 'ubic', 'activo']],
        Cat_Areas: [['id_area', 'id_planta', 'nombre', 'color']],
        DB_Activos: [['id_activo', 'id_area', 'id_form', 'desc', 'estado']],
        DB_Tickets: [
          ['id_ticket', 'id_activo', 'id_aud', 'fecha', 'estado', 'json'],
          [
            'TKT-1',
            'ACT-1',
            'AUD-1',
            '2026-01-10',
            'CERRADO',
            JSON.stringify({ causa_raiz: 'Cable roto', accion_correctiva: 'Se cambió cable de tierra' }),
          ],
        ],
        DB_Audit_Trail: [['id', 'fecha', 'usuario', 'mod', 'acc', 'det']],
      },
    });

    const leakAttempt = env.exportFlatReport({
      mode: 'PREVIEW',
      active_dataset: 'Seguridad_Usuarios',
    });
    assert.equal(leakAttempt.success, false);
    assert.match(leakAttempt.error, /Control Plane|restringida/i);

    const capaExport = env.exportFlatReport({
      mode: 'PREVIEW',
      active_dataset: 'CAPA_TICKETS',
    });
    assert.equal(capaExport.success, true);
    const accionesIdx = capaExport.headers.findIndex((h) => /acci/i.test(h));
    assert.ok(accionesIdx >= 0);
    assert.equal(capaExport.rows[0][accionesIdx], 'Se cambió cable de tierra');
  });

  it('7. readBasicCatalogsFromSheet_ enforces tenant filtering for TNT-* tenants and filters Cat_Areas by allowedPlantIds', () => {
    const env = createGasEnv({
      sheets: {
        Cat_Plantas: [
          ['id_planta', 'id_cliente', 'nombre', 'ubic', 'activo'],
          ['PLT-ACME', 'TNT-ACME', 'Planta ACME', 'MTY', 'TRUE'],
          ['PLT-OTHER', 'TNT-OTHER', 'Planta Rival', 'GDL', 'TRUE'],
        ],
        Cat_Areas: [
          ['id_area', 'id_planta', 'nombre', 'color'],
          ['AREA-A', 'PLT-ACME', 'SMT ACME', '#005565'],
          ['AREA-B', 'PLT-OTHER', 'SMT Rival', '#ff0000'],
        ],
        Cat_Formularios: [['id_form', 'nombre', 'freq']],
      },
    });

    const catalogs = env.readBasicCatalogsFromSheet_(
      env.SpreadsheetApp.getActiveSpreadsheet(),
      '',
      'TNT-ACME'
    );
    assert.deepEqual(
      Array.from(catalogs.plantasList, (p) => p.id_planta),
      ['PLT-ACME']
    );
    assert.deepEqual(
      Array.from(catalogs.areasList, (a) => a.id_area),
      ['AREA-A']
    );
  });

  it('8. resolveTicket is idempotent, validates ticket before Drive upload, and preserves PNG extension', () => {
    const env = createGasEnv({
      activeEmail: 'tech@acme.com',
      effectiveEmail: 'owner@saas.com',
      sheets: {
        Seguridad_Usuarios: [
          ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
          ['tech@acme.com', 'TNT-ACME', 'PLT-1', 'TECNICO_CAPA', ''],
        ],
        DB_Tickets: [
          ['id_ticket', 'id_activo', 'id_aud', 'fecha', 'estado', 'json'],
          ['TKT-OPEN', 'ACT-1', 'AUD-1', '2026-01-10', 'ABIERTO', '{}'],
          ['TKT-CLOSED', 'ACT-1', 'AUD-1', '2026-01-10', 'CERRADO', '{}'],
        ],
        DB_Evidencias: [['id', 'id_ticket', 'tipo', 'url', 'fecha']],
        DB_Activos: [
          ['id_activo', 'id_area', 'id_form', 'desc', 'estado'],
          ['ACT-1', 'AREA-1', 'FRM-1', 'Mesa 1', 'FALLA'],
        ],
        DB_Auditorias: [['id', 'id_activo', 'ini', 'fin', 'aud', 'dict', 'seg', 'modo']],
        DB_Audit_Trail: [['id', 'fecha', 'usuario', 'mod', 'acc', 'det']],
      },
    });

    const pngData = 'data:image/png;base64,' + Buffer.from('fake-png').toString('base64');

    // Non-existent ticket must fail without uploading files or appending audit
    const missing = env.resolveTicket({
      id_ticket: 'TKT-NO-EXISTE',
      id_activo: 'ACT-1',
      accion_correctiva: 'Fix',
      medicion_cierre: '1e6',
      fotos: [{ data: pngData }],
    });
    assert.equal(missing.success, false);
    assert.equal(env._createdFiles.length, 0);
    assert.equal(env._sheets.get('DB_Auditorias').getLastRow(), 1);

    // Already closed ticket must not upload files or append duplicate audit
    const alreadyClosed = env.resolveTicket({
      id_ticket: 'TKT-CLOSED',
      id_activo: 'ACT-1',
      accion_correctiva: 'Fix',
      medicion_cierre: '1e6',
      fotos: [{ data: pngData }],
    });
    assert.equal(alreadyClosed.success, true);
    assert.equal(alreadyClosed.alreadyClosed, true);
    assert.equal(env._createdFiles.length, 0);
    assert.equal(env._sheets.get('DB_Auditorias').getLastRow(), 1);

    // Valid open ticket uploads with .png extension
    const ok = env.resolveTicket({
      id_ticket: 'TKT-OPEN',
      id_activo: 'ACT-1',
      accion_correctiva: 'Reemplazo',
      medicion_cierre: '1e6',
      fotos: [{ data: pngData }],
    });
    assert.equal(ok.success, true);
    assert.equal(env._createdFiles.length, 1);
    assert.match(env._createdFiles[0].name, /\.png$/);
  });

  it('9. saveFloorplanConfig fails instead of silently overwriting row 2 when idPlanta is not found', () => {
    const env = createGasEnv({
      activeEmail: 'admin@acme.com',
      effectiveEmail: 'owner@saas.com',
      sheets: {
        Seguridad_Usuarios: [
          ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
          ['admin@acme.com', 'TNT-ACME', 'PLT-1', 'CLIENT_ADMIN', ''],
        ],
        Cat_Plantas: [
          ['id_planta', 'id_cliente', 'nombre', 'ubic', 'activo', 'config_mapa_json'],
          ['PLT-1', 'TNT-ACME', 'Planta 1', 'MTY', 'TRUE', '{"original":true}'],
        ],
        DB_Audit_Trail: [['id', 'fecha', 'usuario', 'mod', 'acc', 'det']],
      },
    });

    const res = env.saveFloorplanConfig('PLT-NON-EXISTENT', { zones: [{ id: 'Z1' }] });
    assert.equal(res.success, false);
    assert.match(res.error, /PLT-NON-EXISTENT/i);
    assert.equal(env._sheets.get('Cat_Plantas')._rows[1][5], '{"original":true}');
  });

  it('10. deletePregunta pads short rows in Rel_Form_Preguntas to 14 columns so sheet is never wiped', () => {
    const env = createGasEnv({
      activeEmail: 'admin@acme.com',
      effectiveEmail: 'owner@saas.com',
      sheets: {
        Seguridad_Usuarios: [
          ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
          ['admin@acme.com', 'TNT-ACME', 'PLT-1', 'CLIENT_ADMIN', ''],
        ],
        Cat_Preguntas: [
          ['id_pregunta', 'texto'],
          ['PRG-1', 'Delete me'],
          ['PRG-2', 'Keep me'],
        ],
        Rel_Form_Preguntas: [
          ['id_rel', 'id_form', 'id_preg', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10', 'c11', 'c12', 'c13', 'c14'],
          ['R1', 'F1', 'PRG-1', 'x'], // short row (<14 cols)
          ['R2', 'F1', 'PRG-2', 'y'], // short row (<14 cols) that must survive
        ],
        DB_Audit_Trail: [['id', 'fecha', 'usuario', 'mod', 'acc', 'det']],
      },
    });

    const res = env.deletePregunta('PRG-1');
    assert.equal(res.success, true);
    assert.equal(env._sheets.get('Rel_Form_Preguntas')._rows[1][0], 'R2');
  });

  it('11. completeCommercialCheckout rejects cross-tenant activation by non-owner', () => {
    const env = createGasEnv({
      activeEmail: 'auditor@acme.com',
      effectiveEmail: 'owner@saas.com',
      sheets: {
        Seguridad_Usuarios: [
          ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
          ['auditor@acme.com', 'TNT-ACME', 'PLT-1', 'AUDITOR', ''],
        ],
        DB_Audit_Trail: [['id', 'fecha', 'usuario', 'mod', 'acc', 'det']],
      },
    });

    const res = env.completeCommercialCheckout({
      tenant_id: 'TNT-VICTIM',
      plan_codigo: 'ENTERPRISE_GLOBAL',
    });
    assert.equal(res.success, false);
    assert.match(res.error, /Acceso|permisos/i);
  });

  it('12. getBrandingTheme and saveBrandingTheme isolate by tenant row in Cat_Clientes', () => {
    const env = createGasEnv({
      activeEmail: 'admin@beta.com',
      effectiveEmail: 'owner@saas.com',
      sheets: {
        Seguridad_Usuarios: [
          ['email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'],
          ['admin@beta.com', 'TNT-BETA', 'PLT-B', 'CLIENT_ADMIN', ''],
        ],
        Cat_Clientes: [
          ['id_cliente', 'nombre', 'logo', 'color_primario', 'extra', 'activo', 'ui_json'],
          ['TNT-ALPHA', 'Alpha', '', '#111111', '', 'TRUE', '{"nombre_app":"AlphaApp"}'],
          ['TNT-BETA', 'Beta', '', '#222222', '', 'TRUE', '{"nombre_app":"BetaApp"}'],
        ],
        DB_Audit_Trail: [['id', 'fecha', 'usuario', 'mod', 'acc', 'det']],
      },
    });

    const themeBefore = env.getBrandingTheme();
    assert.equal(themeBefore.color_primario, '#222222');

    const saveRes = env.saveBrandingTheme({ color: '#334455', ui: { nombre_app: 'BetaV2' } });
    assert.equal(saveRes.success, true);
    // Alpha row (row index 1) MUST remain untouched
    assert.equal(env._sheets.get('Cat_Clientes')._rows[1][3], '#111111');
    // Beta row (row index 2) MUST be updated
    assert.equal(env._sheets.get('Cat_Clientes')._rows[2][3], '#334455');
  });
});
