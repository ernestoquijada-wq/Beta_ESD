#!/usr/bin/env node
/**
 * ============================================================================
 * 🧬 ub-mode Palanca 1: Critical Mutation Testing Engine (`npm run test:mutate`)
 * ============================================================================
 * Ejecuta mutaciones semánticas dirigidas sobre la lógica crítica de negocio y
 * seguridad en un sandbox temporal aislado (nunca ensucia el workspace real):
 *   - ZeroPiiPrivacyFunnel (log10 / TTF / k-anonimato / Zero-PII)
 *   - AuthService (Fail-Closed tenant/control plane)
 *   - IdentityBrokerService (RBAC / Site Scope / JWT exp / Cloud fail-closed)
 *   - biAnalyticsCore (Pareto CICLO / buckets / Heatmap thresholds)
 *   - workspaceContextHelpers (Cross-tenant SWR cache / billing lock / entitlements)
 *   - GAS RLS & ANSI Certificate guards (1_Config.js / 5_Mod_Admin.js)
 *
 * Uso:
 *   node scripts/mutate-critical.mjs [--min-score=85] [--json]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');

const ALL_UNIT_TESTS_MAP = {
  zeroPii: [
    'tests/unit1-core-services.test.ts',
    'tests/unit4-make-it-right.test.ts',
    'tests/unit8-mutation-killers.test.ts',
  ],
  auth: [
    'tests/unit1-core-services.test.ts',
    'tests/unit7-domain-unification.test.ts',
    'tests/unit8-mutation-killers.test.ts',
  ],
  identityBroker: [
    'tests/unit2-frontend.test.ts',
    'tests/unit8-mutation-killers.test.ts',
  ],
  biAnalytics: [
    'tests/unit2-frontend.test.ts',
    'tests/unit8-mutation-killers.test.ts',
  ],
  workspaceHelpers: [
    'tests/unit5b-workspace-helpers.test.ts',
    'tests/unit8-mutation-killers.test.ts',
  ],
  gasRls: [
    'tests/unit3-gas-backend.test.mjs',
    'tests/unit3b-gas-hardening.test.mjs',
    'tests/unit6-palanca2-certificates-and-crapper.test.mjs',
    'tests/unit8-mutation-killers.test.ts',
  ],
};

export const CRITICAL_MUTANTS = [
  // A. ZeroPiiPrivacyFunnel (log10 / TTF / k-anonimato / Zero-PII)
  {
    id: 'ZPF-01',
    module: 'ZeroPiiPrivacyFunnel',
    file: 'src/domain/services/ZeroPiiPrivacyFunnel.ts',
    suite: 'zeroPii',
    description: 'k-anonymity boundary (>= k -> > k)',
    target: 'return Number.isFinite(distinctTenantsCount) && distinctTenantsCount >= k;',
    replacement: 'return Number.isFinite(distinctTenantsCount) && distinctTenantsCount > k;',
  },
  {
    id: 'ZPF-02',
    module: 'ZeroPiiPrivacyFunnel',
    file: 'src/domain/services/ZeroPiiPrivacyFunnel.ts',
    suite: 'zeroPii',
    description: 'Zero-PII forbidden key stripping disabled',
    target: 'if (FORBIDDEN_METRIC_KEY_PATTERN.test(k)) continue;',
    replacement: 'if (false && FORBIDDEN_METRIC_KEY_PATTERN.test(k)) continue;',
  },
  {
    id: 'ZPF-03',
    module: 'ZeroPiiPrivacyFunnel',
    file: 'src/domain/services/ZeroPiiPrivacyFunnel.ts',
    suite: 'zeroPii',
    description: 'Inverted log10 threshold RangeError guard',
    target: 'if (minLim !== null && maxLim !== null && minLim > maxLim) {',
    replacement: 'if (minLim !== null && maxLim !== null && minLim < maxLim) {',
  },
  {
    id: 'ZPF-04',
    module: 'ZeroPiiPrivacyFunnel',
    file: 'src/domain/services/ZeroPiiPrivacyFunnel.ts',
    suite: 'zeroPii',
    description: 'Upward TTF projection bound flipped (latest < maxLim -> latest > maxLim)',
    target: 'if (slopeDay > 0.002 && maxLim !== null && latest < maxLim) {',
    replacement: 'if (slopeDay > 0.002 && maxLim !== null && latest > maxLim) {',
  },
  {
    id: 'ZPF-05',
    module: 'ZeroPiiPrivacyFunnel',
    file: 'src/domain/services/ZeroPiiPrivacyFunnel.ts',
    suite: 'zeroPii',
    description: 'Downward TTF projection bound flipped (latest > minLim -> latest < minLim)',
    target: 'if (slopeDay < -0.002 && minLim !== null && latest > minLim) {',
    replacement: 'if (slopeDay < -0.002 && minLim !== null && latest < minLim) {',
  },
  {
    id: 'ZPF-06',
    module: 'ZeroPiiPrivacyFunnel',
    file: 'src/domain/services/ZeroPiiPrivacyFunnel.ts',
    suite: 'zeroPii',
    description: 'Out-of-bounds risk downgraded from CRITICO_INMINENTE',
    target: "if (outOfBounds) return { prob30d: 0.99, risk: 'CRITICO_INMINENTE' };",
    replacement: "if (outOfBounds) return { prob30d: 0.50, risk: 'OBSERVACION' };",
  },
  {
    id: 'ZPF-07',
    module: 'ZeroPiiPrivacyFunnel',
    file: 'src/domain/services/ZeroPiiPrivacyFunnel.ts',
    suite: 'zeroPii',
    description: 'Exact TTF tier boundary (<= maxDays -> < maxDays)',
    target: 'const tier = TTF_RISK_TIERS.find((t) => ttfDays <= t.maxDays);',
    replacement: 'const tier = TTF_RISK_TIERS.find((t) => ttfDays < t.maxDays);',
  },
  {
    id: 'ZPF-08',
    module: 'ZeroPiiPrivacyFunnel',
    file: 'src/domain/services/ZeroPiiPrivacyFunnel.ts',
    suite: 'zeroPii',
    description: 'PII scrub truncation boundary (maxLength <= 3 -> maxLength < 3)',
    target: 'if (maxLength <= 3) return clean.slice(0, maxLength);',
    replacement: 'if (maxLength < 3) return clean.slice(0, maxLength);',
  },

  // B. AuthService (Fail-Closed Tenancy & Control Plane)
  {
    id: 'AUTH-01',
    module: 'AuthService',
    file: 'src/auth/AuthService.ts',
    suite: 'auth',
    description: 'Fail-closed missing plantScope guard removed',
    target: 'if (!plantScope) {',
    replacement: 'if (false && !plantScope) {',
  },
  {
    id: 'AUTH-02',
    module: 'AuthService',
    file: 'src/auth/AuthService.ts',
    suite: 'auth',
    description: 'TENANT plane defaults to GLOBAL when id_planta omitted',
    target: "const plantScope = sessionPayload.id_planta || (plane === 'CONTROL' ? 'GLOBAL' : '');",
    replacement: "const plantScope = sessionPayload.id_planta || 'GLOBAL';",
  },
  {
    id: 'AUTH-03',
    module: 'AuthService',
    file: 'src/auth/AuthService.ts',
    suite: 'auth',
    description: 'Control Plane route guard bypassed',
    target: "if (requiredPlane === 'CONTROL' && plane !== 'CONTROL') return false;",
    replacement: "if (false && requiredPlane === 'CONTROL' && plane !== 'CONTROL') return false;",
  },
  {
    id: 'AUTH-04',
    module: 'AuthService',
    file: 'src/auth/AuthService.ts',
    suite: 'auth',
    description: 'Unauthenticated principal fails open (returns true)',
    target: 'if (!principal || !Array.isArray(principal.modulos_permitidos)) return false;',
    replacement: 'if (!principal || !Array.isArray(principal.modulos_permitidos)) return true;',
  },
  {
    id: 'AUTH-05',
    module: 'AuthService',
    file: 'src/auth/AuthService.ts',
    suite: 'auth',
    description: 'Incomplete identity claims check weakened (|| -> &&)',
    target: 'if (!sessionPayload.email || !sessionPayload.id_cliente || !sessionPayload.rol) {',
    replacement: 'if (!sessionPayload.email && !sessionPayload.id_cliente && !sessionPayload.rol) {',
  },

  // C. IdentityBrokerService (RBAC, Site Scope, JWT Expiry & Cloud Fail-Closed)
  {
    id: 'IDB-01',
    module: 'IdentityBrokerService',
    file: 'frontend-react/src/core/security/IdentityBrokerService.ts',
    suite: 'identityBroker',
    description: 'canAccessSite fails open when unauthenticated',
    target: '  public canAccessSite(siteId?: string): boolean {\n    if (!this.jwtClaims) return false;',
    replacement: '  public canAccessSite(siteId?: string): boolean {\n    if (!this.jwtClaims) return true;',
  },
  {
    id: 'IDB-02',
    module: 'IdentityBrokerService',
    file: 'frontend-react/src/core/security/IdentityBrokerService.ts',
    suite: 'identityBroker',
    description: 'GLOBAL site allowed without wildcard (*)',
    target: "if (!siteId || siteId === 'GLOBAL') return allowed.includes('*');",
    replacement: "if (!siteId || siteId === 'GLOBAL') return true;",
  },
  {
    id: 'IDB-03',
    module: 'IdentityBrokerService',
    file: 'frontend-react/src/core/security/IdentityBrokerService.ts',
    suite: 'identityBroker',
    description: 'control_plane RBAC guard bypassed',
    target: "if (requiredPlane === 'CONTROL' || moduleId === 'control_plane') {",
    replacement: "if (false && (requiredPlane === 'CONTROL' || moduleId === 'control_plane')) {",
  },
  {
    id: 'IDB-04',
    module: 'IdentityBrokerService',
    file: 'frontend-react/src/core/security/IdentityBrokerService.ts',
    suite: 'identityBroker',
    description: 'Site allowlist check inverted',
    target: "return allowed.includes('*') || allowed.includes(siteId);",
    replacement: "return allowed.includes('*') || !allowed.includes(siteId);",
  },
  {
    id: 'IDB-05',
    module: 'IdentityBrokerService',
    file: 'frontend-react/src/core/security/IdentityBrokerService.ts',
    suite: 'identityBroker',
    description: 'Expired JWT accepted during session restoration (exp > nowSec -> exp < nowSec)',
    target: 'if (claims && (!claims.exp || claims.exp > nowSec)) {',
    replacement: 'if (claims && (!claims.exp || claims.exp < nowSec)) {',
  },
  {
    id: 'IDB-06',
    module: 'IdentityBrokerService',
    file: 'frontend-react/src/core/security/IdentityBrokerService.ts',
    suite: 'identityBroker',
    description: 'Fail-closed cloud tenant_id check bypassed',
    target: "if (isCloud) {\n      throw new Error('Acceso denegado (Fail-Closed): JWT OIDC sin claim custom:tenant_id.');",
    replacement: "if (false && isCloud) {\n      throw new Error('Acceso denegado (Fail-Closed): JWT OIDC sin claim custom:tenant_id.');",
  },

  // D. biAnalyticsCore (Pareto CICLO, Buckets & Heatmap Math)
  {
    id: 'BI-01',
    module: 'biAnalyticsCore',
    file: 'frontend-react/src/features/dashboard/hooks/biAnalyticsCore.ts',
    suite: 'biAnalytics',
    description: 'Cycle optimal bucket boundary (min <= 3 -> min < 3)',
    target: "if (min <= 3) return '≤ 3 min (Óptimo)';",
    replacement: "if (min < 3) return '≤ 3 min (Óptimo)';",
  },
  {
    id: 'BI-02',
    module: 'biAnalyticsCore',
    file: 'frontend-react/src/features/dashboard/hooks/biAnalyticsCore.ts',
    suite: 'biAnalytics',
    description: 'Pareto failure counter inverted (!== CUMPLE -> === CUMPLE)',
    target: "    cur.total += 1;\n    if (r.dictamen !== 'CUMPLE') cur.fails += 1;\n    cur.totalMinutes",
    replacement: "    cur.total += 1;\n    if (r.dictamen === 'CUMPLE') cur.fails += 1;\n    cur.totalMinutes",
  },
  {
    id: 'BI-03',
    module: 'biAnalyticsCore',
    file: 'frontend-react/src/features/dashboard/hooks/biAnalyticsCore.ts',
    suite: 'biAnalytics',
    description: 'Critical heatmap threshold boundary (>= 50 || >= 3 -> > 50 || > 3)',
    target: 'if (pct >= 50 || fails >= 3) {',
    replacement: 'if (pct > 50 || fails > 3) {',
  },
  {
    id: 'BI-04',
    module: 'biAnalyticsCore',
    file: 'frontend-react/src/features/dashboard/hooks/biAnalyticsCore.ts',
    suite: 'biAnalytics',
    description: 'Zero-failure emerald heatmap classification inverted',
    target: 'if (fails === 0) {',
    replacement: 'if (fails > 0) {',
  },
  {
    id: 'BI-05',
    module: 'biAnalyticsCore',
    file: 'frontend-react/src/features/dashboard/hooks/biAnalyticsCore.ts',
    suite: 'biAnalytics',
    description: 'Negative cycle minutes clamp removed',
    target: 'cur.totalMinutes += Math.max(0, Number(r.minutos_ciclo) || 0);',
    replacement: 'cur.totalMinutes += Number(r.minutos_ciclo) || 0;',
  },

  // E. workspaceContextHelpers (Cross-Tenant SWR Cache & Billing Governance)
  {
    id: 'WCH-01',
    module: 'workspaceContextHelpers',
    file: 'frontend-react/src/core/context/workspaceContextHelpers.ts',
    suite: 'workspaceHelpers',
    description: 'Cross-tenant SWR cache check bypassed',
    target: 'if (!expectedTenant || cachedTenant !== expectedTenant) return null;',
    replacement: 'if (!expectedTenant) return null;',
  },
  {
    id: 'WCH-02',
    module: 'workspaceContextHelpers',
    file: 'frontend-react/src/core/context/workspaceContextHelpers.ts',
    suite: 'workspaceHelpers',
    description: 'Cross-user email SWR cache check bypassed',
    target: 'if (expectedClaims.email && parsed.userSession.email !== expectedClaims.email) return null;',
    replacement: 'if (false && expectedClaims.email && parsed.userSession.email !== expectedClaims.email) return null;',
  },
  {
    id: 'WCH-03',
    module: 'workspaceContextHelpers',
    file: 'frontend-react/src/core/context/workspaceContextHelpers.ts',
    suite: 'workspaceHelpers',
    description: 'PAST_DUE billing lock disabled',
    target: "subscriptionStatus === 'PAST_DUE' ||",
    replacement: 'false ||',
  },
  {
    id: 'WCH-04',
    module: 'workspaceContextHelpers',
    file: 'frontend-react/src/core/context/workspaceContextHelpers.ts',
    suite: 'workspaceHelpers',
    description: 'control_plane entitlement check fails open',
    target: "if (moduleId === 'control_plane') return planeScope === 'CONTROL';",
    replacement: "if (moduleId === 'control_plane') return true;",
  },

  // F. GAS RLS & ANSI Certificate Security Guards
  {
    id: 'RLS-01',
    module: 'GAS_RLS_Config',
    file: '1_Config.js',
    suite: 'gasRls',
    description: 'requireControlPlane_ allows non-CONTROL/non-SAAS_OWNER sessions',
    target: "if (session.success === false || (session.plane !== 'CONTROL' && session.rol !== 'SAAS_OWNER')) {",
    replacement: 'if (session.success === false) {',
  },
  {
    id: 'RLS-02',
    module: 'GAS_RLS_Config',
    file: '1_Config.js',
    suite: 'gasRls',
    description: 'getScopedRlsContext_ skips tenant isolation on Cat_Plantas',
    target: "if (tenantId && rowCliente && rowCliente !== 'CLI-001' && rowCliente !== tenantId) continue;",
    replacement: "if (false && tenantId && rowCliente && rowCliente !== 'CLI-001' && rowCliente !== tenantId) continue;",
  },
  {
    id: 'RLS-03',
    module: 'GAS_RLS_Config',
    file: '1_Config.js',
    suite: 'gasRls',
    description: 'getScopedRlsContext_ skips plantScope isolation on Cat_Plantas',
    target: 'if (plantScope && idPlanta !== plantScope) continue;',
    replacement: 'if (false && plantScope && idPlanta !== plantScope) continue;',
  },
  {
    id: 'CERT-01',
    module: 'GAS_Admin_Certificate',
    file: '5_Mod_Admin.js',
    suite: 'gasRls',
    description: 'ANSI certificate RLS scope check bypassed',
    target: 'if (rls.enforceScope && !rls.allowedAssetIds.has(canonicalId)) {',
    replacement: 'if (false && rls.enforceScope && !rls.allowedAssetIds.has(canonicalId)) {',
  },
];

function copyDirFiltered(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirFiltered(srcPath, dstPath);
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function createShadowWorkspace() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'esd-mutator-'));

  // Copy root GAS .js files & package.json
  for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (entry.isFile() && (entry.name.endsWith('.js') || entry.name === 'package.json')) {
      fs.copyFileSync(path.join(ROOT, entry.name), path.join(tmpDir, entry.name));
    }
  }

  // Copy source, test, docs, and script directories
  copyDirFiltered(path.join(ROOT, 'src'), path.join(tmpDir, 'src'));
  copyDirFiltered(path.join(ROOT, 'frontend-react', 'src'), path.join(tmpDir, 'frontend-react', 'src'));
  copyDirFiltered(path.join(ROOT, 'tests'), path.join(tmpDir, 'tests'));
  if (fs.existsSync(path.join(ROOT, 'docs'))) {
    copyDirFiltered(path.join(ROOT, 'docs'), path.join(tmpDir, 'docs'));
  }

  // Link node_modules containing TypeScript so ts-resolve-hook works without copying
  const tsNodeModulesCandidates = [
    ['landing-site', 'node_modules'],
    ['frontend-react', 'node_modules'],
  ];
  for (const parts of tsNodeModulesCandidates) {
    const srcNm = path.join(ROOT, ...parts);
    if (fs.existsSync(srcNm)) {
      const dstParent = path.join(tmpDir, parts[0]);
      fs.mkdirSync(dstParent, { recursive: true });
      const dstNm = path.join(dstParent, parts[1]);
      fs.symlinkSync(srcNm, dstNm, process.platform === 'win32' ? 'junction' : 'dir');
    }
  }

  return tmpDir;
}

function resolveExistingTestFiles(tmpDir, suiteKey) {
  const candidates = ALL_UNIT_TESTS_MAP[suiteKey] || [];
  return candidates.filter((rel) => fs.existsSync(path.join(tmpDir, rel)));
}

function runSuiteInShadow(tmpDir, testFiles) {
  const hasTs = testFiles.some((f) => f.endsWith('.ts') || f.endsWith('.tsx'));
  const args = hasTs
    ? ['--import', './tests/ts-resolve-hook.mjs', '--test', ...testFiles]
    : ['--test', ...testFiles];

  try {
    execFileSync(process.execPath, args, {
      cwd: tmpDir,
      stdio: 'pipe',
      timeout: 20000,
    });
    return { passed: true, timedOut: false };
  } catch (err) {
    return {
      passed: false,
      timedOut: Boolean(err && err.code === 'ETIMEDOUT'),
    };
  }
}

export function runCriticalMutationAudit(options = {}) {
  const minScore = Number.isFinite(options.minScore) ? options.minScore : 85;
  const tmpDir = createShadowWorkspace();
  const startedAt = Date.now();

  try {
    // Verify clean baseline passes for each unique suite
    const uniqueSuites = [...new Set(CRITICAL_MUTANTS.map((m) => m.suite))];
    for (const suiteKey of uniqueSuites) {
      const files = resolveExistingTestFiles(tmpDir, suiteKey);
      const base = runSuiteInShadow(tmpDir, files);
      if (!base.passed) {
        throw new Error(`Baseline suite "${suiteKey}" failed before mutation! Aborting mutator.`);
      }
    }

    const results = [];
    for (const mutant of CRITICAL_MUTANTS) {
      const filePath = path.join(tmpDir, mutant.file);
      const original = fs.readFileSync(filePath, 'utf8');
      if (!original.includes(mutant.target)) {
        results.push({
          id: mutant.id,
          module: mutant.module,
          file: mutant.file,
          description: mutant.description,
          status: 'INVALID_TARGET',
        });
        continue;
      }

      const mutated = original.replace(mutant.target, mutant.replacement);
      const testFiles = resolveExistingTestFiles(tmpDir, mutant.suite);

      try {
        fs.writeFileSync(filePath, mutated, 'utf8');
        const run = runSuiteInShadow(tmpDir, testFiles);
        results.push({
          id: mutant.id,
          module: mutant.module,
          file: mutant.file,
          description: mutant.description,
          status: run.passed ? 'SURVIVED' : 'KILLED',
        });
      } finally {
        fs.writeFileSync(filePath, original, 'utf8');
      }
    }

    const killed = results.filter((r) => r.status === 'KILLED').length;
    const survived = results.filter((r) => r.status === 'SURVIVED');
    const invalid = results.filter((r) => r.status === 'INVALID_TARGET');
    const totalValid = results.length - invalid.length;
    const mutationScore = totalValid > 0 ? Number(((killed / totalValid) * 100).toFixed(1)) : 0;

    return {
      totalMutants: results.length,
      killed,
      survivedCount: survived.length,
      invalidCount: invalid.length,
      mutationScore,
      minScore,
      passedGate: invalid.length === 0 && mutationScore >= minScore,
      durationMs: Date.now() - startedAt,
      survived,
      invalid,
      results,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const isCli =
  process.argv[1] &&
  (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` ||
    process.argv[1].endsWith('mutate-critical.mjs'));

if (isCli) {
  const minScoreArg = process.argv.find((a) => a.startsWith('--min-score='));
  const minScore = minScoreArg ? Number(minScoreArg.split('=')[1]) : 85;
  const asJson = process.argv.includes('--json');

  const report = runCriticalMutationAudit({ minScore });

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('\n=== ub-mode Palanca 1: Critical Mutation Testing Report ===');
    console.log(
      `Total mutants: ${report.totalMutants} | Killed: ${report.killed} | Survived: ${report.survivedCount} | Invalid: ${report.invalidCount}`
    );
    console.log(
      `Mutation Score: ${report.mutationScore}% (Gate >= ${report.minScore}%) | Duration: ${(report.durationMs / 1000).toFixed(2)}s`
    );

    if (report.survived.length > 0) {
      console.log('\nSurviving mutants (blind spots detected):');
      for (const s of report.survived) {
        console.log(`  - [SURVIVED] ${s.id} (${s.module}): ${s.description}`);
      }
    }
    if (report.invalid.length > 0) {
      console.log('\nInvalid mutant targets (code drifted):');
      for (const inv of report.invalid) {
        console.log(`  - [INVALID] ${inv.id} (${inv.file}): ${inv.description}`);
      }
    }
  }

  if (!report.passedGate) {
    process.exitCode = 1;
  }
}
