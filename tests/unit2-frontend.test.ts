import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { IdentityBrokerService } from '../frontend-react/src/core/security/IdentityBrokerService';
import { computeParetoBars } from '../frontend-react/src/features/dashboard/hooks/biAnalyticsCore';
import { isSafeToRetryOperation } from '../frontend-react/src/core/adapters/adapterPolicy';

function makeFakeJwt(claims: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${header}.${payload}.fakesig`;
}

describe('Unit 2 — Frontend React Core & Analytics (ub-mode TDD)', () => {
  describe('1. IdentityBrokerService (Fail-Closed RBAC & Site Scope)', () => {
    it('denies all sites and modules when unauthenticated (fail-closed)', () => {
      const broker = new IdentityBrokerService();
      assert.deepEqual(broker.getAllowedSites(), []);
      assert.equal(broker.getPlantScope(), '');
      assert.equal(broker.canAccessSite('PLT-MTY'), false);
      assert.equal(broker.canAccessSite('GLOBAL'), false);
      assert.equal(broker.canAccessModule('dashboard'), false);
      assert.equal(broker.canAccessModule('kiosco'), false);
      assert.equal(broker.canAccessModule('control_plane', 'CONTROL'), false);
    });

    it('enforces explicit allowed_sites and modulos_permitidos when authenticated', () => {
      const broker = new IdentityBrokerService();
      const token = makeFakeJwt({
        sub: 'auditor@acme.com',
        email: 'auditor@acme.com',
        'custom:tenant_id': 'TNT-ACME',
        'custom:rol_asignado': 'AUDITOR',
        'custom:id_planta': 'PLT-1',
        'custom:allowed_sites': ['PLT-1'],
        'custom:modulos_permitidos': ['dashboard', 'kiosco'],
        'custom:plane': 'TENANT',
        exp: Math.floor(Date.now() / 1000) + 3600,
      });

      broker.hydrateFromSession({
        success: true,
        email: 'auditor@acme.com',
        rol: 'AUDITOR',
        id_cliente: 'TNT-ACME',
        tenant_id: 'TNT-ACME',
        id_planta: 'PLT-1',
        jwt_token: token,
      } as any);

      assert.equal(broker.canAccessSite('PLT-1'), true);
      assert.equal(broker.canAccessSite('PLT-2'), false);
      assert.equal(broker.canAccessModule('dashboard'), true);
      assert.equal(broker.canAccessModule('admin'), false);
      assert.equal(broker.canAccessModule('control_plane', 'CONTROL'), false);
    });

    it('includes PKCE & CSRF parameters (state, nonce, code_challenge_method) in authorizeEndpoint', () => {
      const broker = new IdentityBrokerService();
      const discovery = broker.discoverHomeRealm('user@acme.com', {
        codeChallenge: 'abc123challenge',
        state: 'csrf-state-1',
        nonce: 'nonce-1',
      });
      assert.match(discovery.authorizeEndpoint, /state=csrf-state-1/);
      assert.match(discovery.authorizeEndpoint, /nonce=nonce-1/);
      assert.match(discovery.authorizeEndpoint, /code_challenge=abc123challenge/);
      assert.match(discovery.authorizeEndpoint, /code_challenge_method=S256/);
    });
  });

  describe('2. BI Analytics Core (Pareto CICLO math bug)', () => {
    it('computes additive total cycle minutes and accurate cumulative % in CICLO mode', () => {
      const records = [
        // 10 fast audits * 2 min = 20 min total in "≤ 3 min" bucket
        ...Array.from({ length: 10 }, (_, i) => ({
          id_auditoria: `A-${i}`,
          id_activo: 'ESD-1',
          planta: 'PLT-1',
          area: 'SMT',
          turno: 'Matutino (T1)' as const,
          fecha: '2026-01-10',
          dictamen: 'CUMPLE' as const,
          minutos_ciclo: 2,
        })),
        // 1 bottleneck audit * 16 min = 16 min total in "≥ 15 min" bucket
        {
          id_auditoria: 'A-11',
          id_activo: 'ESD-2',
          planta: 'PLT-1',
          area: 'SMT',
          turno: 'Matutino (T1)' as const,
          fecha: '2026-01-10',
          dictamen: 'FALLA' as const,
          minutos_ciclo: 16,
        },
      ];

      const bars = computeParetoBars(records, 'CICLO');
      assert.equal(bars.length, 2);
      assert.equal(bars[0].key, '≤ 3 min (Óptimo)');
      assert.equal(bars[0].value, 20);
      assert.equal(bars[0].cumPct, Math.round((20 / 36) * 100));
      assert.equal(bars[1].key, '≥ 15 min (Cuello Botella)');
      assert.equal(bars[1].value, 16);
      assert.equal(bars[1].cumPct, 100);
    });
  });

  describe('3. Adapter Policy (Idempotency & Safe Retry)', () => {
    it('only allows automatic retry action for read-only operations, never mutations', () => {
      assert.equal(isSafeToRetryOperation('getDashboardData'), true);
      assert.equal(isSafeToRetryOperation('getInitialWorkspacePayload'), true);
      assert.equal(isSafeToRetryOperation('listAssets'), true);
      assert.equal(isSafeToRetryOperation('resolveTicket'), false);
      assert.equal(isSafeToRetryOperation('saveKioskAudit'), false);
      assert.equal(isSafeToRetryOperation('completeCommercialCheckout'), false);
      assert.equal(isSafeToRetryOperation('deleteEstructuraItem'), false);
    });
  });
});
