import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { AuthService } from '../src/auth/AuthService';
import {
  meetsKAnonymityThreshold,
  normalizeScientificToLog10,
  scrubTechnicalTextPii,
  toMondayIsoWeek,
} from '../src/domain/services/ZeroPiiPrivacyFunnel';
import { IdentityBrokerService } from '../frontend-react/src/core/security/IdentityBrokerService';
import {
  computeHeatmapMatrix,
  computeParetoBars,
  getCycleBucket,
  getHeatToneClass,
} from '../frontend-react/src/features/dashboard/hooks/biAnalyticsCore';
import {
  readCachedWorkspacePayload,
  SWR_LAST_KEY_PTR,
  writeCachedWorkspacePayload,
  type StorageLike,
} from '../frontend-react/src/core/context/workspaceContextHelpers';
import type { CorporateJwtClaims, InitialWorkspacePayload } from '../src/domain/contracts/sharedDomain';
import type { AnalyticalAuditRecord } from '../frontend-react/src/features/dashboard/types';

function makeJwtWithClaims(claims: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${header}.${payload}.sig`;
}

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function makeGasConfigSandbox(options: {
  sessionEmail: string;
  userRows: unknown[][];
  plantRows: unknown[][];
  areaRows: unknown[][];
  assetRows: unknown[][];
}) {
  const makeSheet = (rows: unknown[][]) => ({
    getLastRow: () => rows.length,
    getDataRange: () => ({ getValues: () => rows }),
  });

  const sheets: Record<string, ReturnType<typeof makeSheet>> = {
    Cat_Usuarios: makeSheet(options.userRows),
    Cat_Plantas: makeSheet(options.plantRows),
    Cat_Areas: makeSheet(options.areaRows),
    DB_Activos: makeSheet(options.assetRows),
  };

  const ss = {
    getSheetByName: (name: string) => sheets[name] || null,
  };

  const sandbox: Record<string, unknown> = {
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Error,
    RegExp,
    Session: {
      getActiveUser: () => ({ getEmail: () => options.sessionEmail }),
      getEffectiveUser: () => ({ getEmail: () => options.sessionEmail }),
      getScriptTimeZone: () => 'UTC',
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => (k === 'JWT_SIGNING_SECRET' ? 'test-secret-32-chars-minimum-xyz' : null),
        setProperty: () => {},
      }),
    },
    CacheService: {
      getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }),
    },
    Utilities: {
      base64EncodeWebSafe: (v: string | number[]) =>
        Buffer.from(typeof v === 'string' ? v : Uint8Array.from(v)).toString('base64url'),
      computeHmacSha256Signature: () => [1, 2, 3, 4],
      getUuid: () => 'uuid-1234-5678',
      formatDate: () => '2026-11-30',
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: () => ss,
    },
    logAuditTrail_: () => {},
  };

  const ctx = vm.createContext(sandbox);
  const configSrc = fs.readFileSync(path.join(process.cwd(), '1_Config.js'), 'utf8');
  vm.runInContext(configSrc, ctx, { filename: '1_Config.js' });
  return { ctx, ss };
}

describe('Unit 8 — Palanca 1: Mutation Killers (Security, Boundaries & Math)', () => {
  describe('1. ZeroPiiPrivacyFunnel boundary killers (ZPF-01, ZPF-08)', () => {
    it('accepts exact k-anonymity boundary (distinctTenants === k === 3) and rejects k - 1', () => {
      assert.equal(meetsKAnonymityThreshold(3), true);
      assert.equal(meetsKAnonymityThreshold(2), false);
      assert.equal(meetsKAnonymityThreshold(Number.NaN), false);
    });

    it('truncates cleanly at exact maxLength === 3 without appending ellipsis overflow', () => {
      const exactThree = scrubTechnicalTextPii('abcdef', 3);
      assert.equal(exactThree, 'abc');
      assert.equal(exactThree.length, 3);
      assert.equal(scrubTechnicalTextPii('abcdef', 5), 'ab...');
    });

    it('normalizes scientific mantissa/exponent and expanded decimal to log10 and truncates Sunday to prior Monday', () => {
      assert.equal(normalizeScientificToLog10(1, 9, null), 9);
      assert.equal(normalizeScientificToLog10(null, null, 1e6), 6);
      assert.equal(normalizeScientificToLog10(-5, 6, null), null);
      assert.equal(toMondayIsoWeek('2026-11-29T12:00:00Z'), '2026-11-23');
    });
  });

  describe('2. AuthService fail-closed killers (AUTH-03, AUTH-04, AUTH-05)', () => {
    it('blocks TENANT principal from CONTROL plane routes even if module list contains control_plane', () => {
      const auth = new AuthService();
      auth.setSessionFromBackend({
        email: 'admin@acme.com',
        id_cliente: 'TNT-ACME',
        id_planta: 'PLT-01',
        rol: 'CLIENT_ADMIN',
        plane: 'TENANT',
        modulos_permitidos: ['dashboard', 'control_plane'],
      });
      assert.equal(auth.canAccessModule('control_plane', undefined, 'CONTROL'), false);
      assert.equal(auth.canAccessModule('dashboard', undefined, 'TENANT'), true);
    });

    it('fails closed (returns false) when no principal is authenticated', () => {
      const auth = new AuthService();
      assert.equal(auth.canAccessModule('dashboard'), false);
      assert.equal(auth.canAccessModule('control_plane', undefined, 'CONTROL'), false);
    });

    it('rejects partial identity payloads missing id_cliente or rol even when id_planta is provided', () => {
      const auth = new AuthService();
      assert.throws(() => {
        auth.setSessionFromBackend({ email: 'only-email@acme.com', id_planta: 'PLT-01' });
      }, /identidad\/tenant/i);
      assert.throws(() => {
        auth.setSessionFromBackend({ email: 'a@acme.com', id_cliente: 'TNT-1', id_planta: 'PLT-01' });
      }, /identidad\/tenant/i);
    });
  });

  describe('3. IdentityBrokerService killers (IDB-02, IDB-03, IDB-05, IDB-06)', () => {
    it('denies GLOBAL site access for plant-scoped users and blocks control_plane for TENANT plane', () => {
      const broker = new IdentityBrokerService();
      const tenantClaims: CorporateJwtClaims = {
        iss: 'https://idp.test',
        sub: 'user-1',
        email: 'plant@acme.com',
        aud: 'esd-spa',
        idp: 'MICROSOFT_ENTRA_OIDC',
        auth_protocol: 'OIDC_PKCE',
        federated_domain: 'acme.com',
        'custom:plane': 'TENANT',
        'custom:tenant_id': 'TNT-ACME',
        'custom:rol_asignado': 'CLIENT_ADMIN',
        'custom:id_planta': 'PLT-MTY',
        'custom:allowed_sites': ['PLT-MTY'],
        'custom:modulos_permitidos': ['dashboard', 'control_plane'],
        'custom:permisos': ['read'],
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        jti: 'jti-1',
      };
      broker.hydrateFromSession({
        success: true,
        email: 'plant@acme.com',
        rol: 'CLIENT_ADMIN',
        plane: 'TENANT',
        tenant_id: 'TNT-ACME',
        id_cliente: 'TNT-ACME',
        id_planta: 'PLT-MTY',
        allowed_sites: ['PLT-MTY'],
        modulos_permitidos: ['dashboard', 'control_plane'],
        permisos: ['read'],
        jwt_token: makeJwtWithClaims(tenantClaims as unknown as Record<string, unknown>),
        jwt_claims: tenantClaims,
        sso_federation: {
          provider_id: 'MICROSOFT_ENTRA_OIDC',
          protocol: 'OIDC_PKCE',
          domain: 'acme.com',
          issuer: 'https://idp.test',
        },
      });

      assert.equal(broker.canAccessSite('GLOBAL'), false);
      assert.equal(broker.canAccessSite(undefined), false);
      assert.equal(broker.canAccessSite('PLT-MTY'), true);
      assert.equal(broker.canAccessModule('control_plane', 'TENANT'), false);
      assert.equal(broker.canAccessModule('dashboard', 'CONTROL'), false);
      broker.clearSession();
    });

    it('refuses to restore an expired JWT from sessionStorage on construction', () => {
      const storage = makeMemoryStorage();
      const expiredToken = makeJwtWithClaims({
        sub: 'expired@acme.com',
        'custom:tenant_id': 'TNT-ACME',
        'custom:rol_asignado': 'ADMIN',
        'custom:id_planta': 'PLT-01',
        exp: Math.floor(Date.now() / 1000) - 600,
      });
      storage.setItem(
        'ESD_CORPORATE_JWT_SESSION',
        JSON.stringify({ jwtToken: expiredToken })
      );

      const originalSessionStorage = (globalThis as Record<string, unknown>).sessionStorage;
      (globalThis as Record<string, unknown>).sessionStorage = storage;
      try {
        const broker = new IdentityBrokerService();
        assert.equal(broker.getAccessToken(), null);
        assert.equal(broker.getClaims(), null);
      } finally {
        if (originalSessionStorage === undefined) {
          delete (globalThis as Record<string, unknown>).sessionStorage;
        } else {
          (globalThis as Record<string, unknown>).sessionStorage = originalSessionStorage;
        }
      }
    });

    it('fails closed in AWS_POSTGRES_REST cloud mode when JWT lacks custom:tenant_id', () => {
      const prevProvider = process.env.VITE_API_PROVIDER;
      process.env.VITE_API_PROVIDER = 'AWS_POSTGRES_REST';
      try {
        const broker = new IdentityBrokerService();
        broker.clearSession();
        assert.throws(() => broker.getTenantId(), /Fail-Closed|tenant_id/i);
      } finally {
        if (prevProvider === undefined) {
          delete process.env.VITE_API_PROVIDER;
        } else {
          process.env.VITE_API_PROVIDER = prevProvider;
        }
      }
    });
  });

  describe('4. biAnalyticsCore boundary & math killers (BI-01..BI-05)', () => {
    const sampleRecords: AnalyticalAuditRecord[] = [
      {
        id_auditoria: 'AUD-1',
        id_activo: 'ESD-01',
        planta: 'PLT-MTY',
        area: 'SMT-1',
        turno: 'T1',
        fecha: '2026-11-28T08:00:00Z',
        dictamen: 'FALLA',
        minutos_ciclo: 3,
      },
      {
        id_auditoria: 'AUD-2',
        id_activo: 'ESD-01',
        planta: 'PLT-MTY',
        area: 'SMT-1',
        turno: 'T1',
        fecha: '2026-11-28T10:00:00Z',
        dictamen: 'CUMPLE',
        minutos_ciclo: -5,
      },
      {
        id_auditoria: 'AUD-3',
        id_activo: 'ESD-02',
        planta: 'PLT-GDL',
        area: 'PACK-1',
        turno: 'T2',
        fecha: '2026-11-29T09:00:00Z',
        dictamen: 'CUMPLE',
        minutos_ciclo: 10,
      },
    ];

    it('classifies exact 3-minute cycle as optimal (<= 3) and clamps negative cycle minutes to 0', () => {
      assert.equal(getCycleBucket(3), '≤ 3 min (Óptimo)');
      assert.equal(getCycleBucket(7), '3–7 min (Estándar)');
      assert.equal(getCycleBucket(15), '7–15 min (Demora)');
      assert.equal(getCycleBucket(16), '≥ 15 min (Cuello Botella)');

      const cycleBars = computeParetoBars(sampleRecords, 'CICLO');
      const optimalBar = cycleBars.find((b) => b.key === '≤ 3 min (Óptimo)');
      assert.ok(optimalBar);
      // AUD-1 (3 min) + AUD-2 (clamped from -5 to 0) === 3, never -2
      assert.equal(optimalBar.value, 3);
    });

    it('counts only non-CUMPLE records as failures in ESTACION Pareto slice', () => {
      const stationBars = computeParetoBars(sampleRecords, 'ESTACION');
      assert.equal(stationBars.length, 1);
      assert.equal(stationBars[0].key, 'ESD-01');
      assert.equal(stationBars[0].value, 1);
    });

    it('classifies heatmap tones strictly at fails===0, pct===50, and fails===3 boundaries', () => {
      assert.match(getHeatToneClass(0, 0), /emerald/);
      assert.match(getHeatToneClass(50, 1), /bg-rose-600/);
      assert.match(getHeatToneClass(10, 3), /bg-rose-600/);
      assert.match(getHeatToneClass(25, 1), /bg-rose-100/);
      assert.match(getHeatToneClass(10, 1), /amber/);

      const matrix = computeHeatmapMatrix(sampleRecords, 'ZONA_FECHA');
      const smtIdx = matrix.rows.indexOf('SMT-1');
      const dayIdx = matrix.cols.indexOf('2026-11-28');
      const smtCell = matrix.cells[smtIdx][dayIdx];
      assert.equal(smtCell.total, 2);
      assert.equal(smtCell.fails, 1);
      assert.equal(smtCell.pct, 50);
      assert.match(smtCell.toneClass, /bg-rose-600/);
    });
  });

  describe('5. workspaceContextHelpers cross-tenant isolation killer (WCH-01)', () => {
    it('rejects cached payload from another tenant even when email matches', () => {
      const storage = makeMemoryStorage();
      const cachedPayload = {
        success: true,
        userSession: {
          email: 'shared.auditor@corp.com',
          tenant_id: 'TNT-ALPHA',
          id_cliente: 'TNT-ALPHA',
          id_planta: 'PLT-01',
        },
      } as unknown as InitialWorkspacePayload;

      writeCachedWorkspacePayload(cachedPayload, storage);
      assert.ok(storage.getItem(SWR_LAST_KEY_PTR));

      const betaClaims = {
        email: 'shared.auditor@corp.com',
        'custom:tenant_id': 'TNT-BETA',
      } as unknown as CorporateJwtClaims;

      assert.equal(readCachedWorkspacePayload(betaClaims, storage), null);
    });
  });

  describe('6. GAS RLS & Control Plane killers (RLS-01, RLS-02)', () => {
    it('requireControlPlane_ rejects a TENANT-plane CLIENT_ADMIN session', () => {
      const { ctx } = makeGasConfigSandbox({
        sessionEmail: 'client.admin@acme.com',
        userRows: [
          ['email', 'nombre', 'rol', 'id_cliente', 'id_planta', 'activo'],
          ['client.admin@acme.com', 'Client Admin', 'CLIENT_ADMIN', 'TNT-ACME', 'PLT-ACME-1', 'SI'],
        ],
        plantRows: [
          ['id_planta', 'id_cliente', 'nombre'],
          ['PLT-ACME-1', 'TNT-ACME', 'Planta ACME'],
        ],
        areaRows: [['id_area', 'id_planta', 'nombre']],
        assetRows: [['id_activo', 'id_area', 'id_form', 'desc', 'estado']],
      });

      assert.throws(() => {
        vm.runInContext('requireControlPlane_()', ctx);
      }, /Control Plane|Acceso Denegado/i);
    });

    it('getScopedRlsContext_ isolates Cat_Plantas by tenant_id even when plant scope is GLOBAL', () => {
      const { ctx, ss } = makeGasConfigSandbox({
        sessionEmail: 'multiplant.admin@acme.com',
        userRows: [['email', 'nombre', 'rol', 'id_cliente', 'id_planta', 'activo']],
        plantRows: [
          ['id_planta', 'id_cliente', 'nombre'],
          ['PLT-ACME-1', 'TNT-ACME', 'ACME Planta 1'],
          ['PLT-OTHER-9', 'TNT-RIVAL', 'Rival Planta 9'],
        ],
        areaRows: [
          ['id_area', 'id_planta', 'nombre'],
          ['AREA-ACME', 'PLT-ACME-1', 'SMT ACME'],
          ['AREA-RIVAL', 'PLT-OTHER-9', 'SMT Rival'],
        ],
        assetRows: [
          ['id_activo', 'id_area', 'id_form', 'desc', 'estado'],
          ['ESD-ACME-1', 'AREA-ACME', 'FRM-1', 'Mesa ACME', 'ACTIVO'],
          ['ESD-RIVAL-9', 'AREA-RIVAL', 'FRM-1', 'Mesa Rival', 'ACTIVO'],
        ],
      });

      (ctx as Record<string, unknown>).__testSs = ss;
      const scoped = vm.runInContext(
        `(() => {
          const rls = getScopedRlsContext_(__testSs, {
            plane: 'TENANT',
            rol: 'CLIENT_ADMIN',
            tenant_id: 'TNT-ACME',
            id_cliente: 'TNT-ACME',
            id_planta: 'GLOBAL'
          });
          return {
            plants: Array.from(rls.allowedPlantIds),
            assets: Array.from(rls.allowedAssetIds)
          };
        })()`,
        ctx
      ) as { plants: string[]; assets: string[] };

      assert.deepEqual(scoped.plants, ['PLT-ACME-1']);
      assert.deepEqual(scoped.assets, ['ESD-ACME-1']);
    });
  });
});
