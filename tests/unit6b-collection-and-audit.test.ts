import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  filterCollectionByQuery,
  resolveKpiCardInteraction,
} from '../frontend-react/src/shared/ui/collectionFilter';
import { runUbAudit } from '../scripts/audit-ub.mjs';

describe('Unit 6B — DRY Collection Helpers & ub-mode Quality Audit Lever', () => {
  it('filterCollectionByQuery filters case-insensitively across searchable fields', () => {
    const items = [
      { id: 'ESD-01', name: 'Mesa SMT', area: 'Zona Norte' },
      { id: 'ESD-02', name: 'Ionizador', area: 'Cuarto Limpio' },
    ];
    const all = filterCollectionByQuery(items, '  ', (x) => [x.id, x.name, x.area]);
    assert.equal(all.length, 2);

    const matched = filterCollectionByQuery(items, 'limpio', (x) => [x.id, x.name, x.area]);
    assert.deepEqual(matched.map((m) => m.id), ['ESD-02']);
  });

  it('resolveKpiCardInteraction highlights active card and dims only non-active cards when filter is set', () => {
    assert.deepEqual(resolveKpiCardInteraction('FALLA', null), { active: false, dimmed: false });
    assert.deepEqual(resolveKpiCardInteraction('FALLA', 'FALLA'), { active: true, dimmed: false });
    assert.deepEqual(resolveKpiCardInteraction('CUMPLE', 'FALLA'), { active: false, dimmed: true });
  });

  it('runUbAudit scans the codebase cleanly and confirms decomposed targets are no longer 200+ LOC monoliths', () => {
    const report = runUbAudit();
    assert.ok(report.scannedFiles >= 40);
    assert.ok(report.analyzedFunctions >= 50);

    const decomposedNames = new Set([
      'exportFlatReport',
      'exportSegmentedStationReport',
      'getAdminData',
      'getDashboardData',
      'buildTenantOperationalSnapshot_',
      'computeLog10DriftSummary',
      'executeSandboxedTool',
    ]);
    for (const h of report.topComplexity) {
      if (decomposedNames.has(h.name)) {
        assert.ok(h.loc < 150, `${h.file}:${h.name} should be < 150 LOC after decomposition (got ${h.loc})`);
      }
    }
  });
});
