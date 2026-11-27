import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildWorkspaceSwrKey,
  extractBrandingUpdates,
  indexEtlProfilesByModule,
  isModuleEntitled,
  isModuleFeatureEnabled,
  isSubFeatureFlagEnabled,
  readCachedWorkspacePayload,
  resolveSubscriptionGovernance,
  writeCachedWorkspacePayload,
  type StorageLike,
} from '../frontend-react/src/core/context/workspaceContextHelpers';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe('Unit 5B — EnterpriseProviders Extracted Pure Helpers (CRAP < 10)', () => {
  it('enforces Zero-Leak cross-tenant isolation on SWR cache hydration', () => {
    const storage = makeMemoryStorage();
    writeCachedWorkspacePayload(
      {
        success: true,
        userSession: {
          success: true,
          email: 'alice@acme.com',
          tenant_id: 'TNT-ACME',
          id_cliente: 'TNT-ACME',
          id_planta: 'PLT-1',
          rol: 'AUDITOR',
        },
      } as any,
      storage
    );

    assert.equal(buildWorkspaceSwrKey('TNT-ACME', 'PLT-1'), 'ESD_INIT_PAYLOAD_TNT-ACME_PLT-1');

    // Unauthenticated or different tenant/user MUST NOT hydrate cached payload
    assert.equal(readCachedWorkspacePayload(null, storage), null);
    assert.equal(
      readCachedWorkspacePayload({ 'custom:tenant_id': 'TNT-OTHER', email: 'bob@other.com' } as any, storage),
      null
    );
    assert.equal(
      readCachedWorkspacePayload({ 'custom:tenant_id': 'TNT-ACME', email: 'different@acme.com' } as any, storage),
      null
    );

    // Exact match hydrates cleanly
    const hit = readCachedWorkspacePayload(
      { 'custom:tenant_id': 'TNT-ACME', email: 'alice@acme.com' } as any,
      storage
    );
    assert.ok(hit);
    assert.equal(hit.userSession.email, 'alice@acme.com');
  });

  it('resolves subscription read-only billing locks and billing management roles accurately', () => {
    const locked = resolveSubscriptionGovernance(
      { tenant_id: 'TNT-1', plan_codigo: 'PRO', estado_suscripcion: 'PAST_DUE', modules_entitled: {}, ai_monthly_quota: 100 },
      'AUDITOR'
    );
    assert.equal(locked.isReadOnlyBillingLock, true);
    assert.equal(locked.canManageBilling, false);

    const activeAdmin = resolveSubscriptionGovernance(
      { tenant_id: 'TNT-1', plan_codigo: 'PRO', estado_suscripcion: 'ACTIVO', modules_entitled: {}, ai_monthly_quota: 100 },
      'CLIENT_ADMIN'
    );
    assert.equal(activeAdmin.isReadOnlyBillingLock, false);
    assert.equal(activeAdmin.canManageBilling, true);
  });

  it('evaluates module entitlements, feature flags, sub-features, branding and ETL profile indexing', () => {
    const ent = {
      tenant_id: 'TNT-1',
      plan_codigo: 'PRO',
      estado_suscripcion: 'ACTIVO' as const,
      modules_entitled: { capa: true, datahub: false },
      ai_monthly_quota: 100,
    };
    assert.equal(isModuleEntitled('control_plane', 'TENANT', true, ent), false);
    assert.equal(isModuleEntitled('control_plane', 'CONTROL', true, ent), true);
    assert.equal(isModuleEntitled('datahub', 'TENANT', true, ent), false);
    assert.equal(isModuleEntitled('capa', 'TENANT', true, ent), true);

    const flags = {
      modules: {
        capa: { enabled: true, sub_features: { rca_ai: false } },
      },
    } as any;
    const capaEnabled = isModuleFeatureEnabled('capa', true, flags);
    assert.equal(capaEnabled, true);
    assert.equal(isSubFeatureFlagEnabled('capa', 'rca_ai', capaEnabled, flags), false);
    assert.equal(isSubFeatureFlagEnabled('capa', 'other_flag', capaEnabled, flags), true);

    const branding = extractBrandingUpdates({
      ui: { color_primario: '#1e40af', theme_mode: 'dark', etl_profiles: [] },
    } as any);
    assert.equal(branding.brandColor, '#1e40af');
    assert.equal(branding.themeMode, 'dark');

    const index = indexEtlProfilesByModule([
      { profile_id: 'P1', quick_action_targets: ['dashboard', 'capa'] } as any,
      { profile_id: 'P2', quick_action_targets: ['capa'] } as any,
    ]);
    assert.equal(index.get('dashboard')?.length, 1);
    assert.equal(index.get('capa')?.length, 2);
  });
});
