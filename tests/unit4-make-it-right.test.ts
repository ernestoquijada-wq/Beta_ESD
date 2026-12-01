import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyDriftRisk,
  computeLinearRegression,
  computeLog10DriftSummary,
  estimateTimeToFailureDays,
} from '../src/domain/services/ZeroPiiPrivacyFunnel';
import { getViteEnv } from '../frontend-react/src/core/config/viteEnv';
import { AgenticCopilotService } from '../src/domain/services/AgenticCopilotService';
import {
  PostgresAiPipelineService,
  type IEmbeddingProvider,
  type ISqlClientSession,
  type ISqlTransactionExecutor,
} from '../src/domain/services/PostgresAiPipelineService';

const ZERO_VEC_768 = Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0));

describe('Unit 4 — Make it Right (CRAP < 10, DRY, Type System Discipline)', () => {
  describe('1. ZeroPiiPrivacyFunnel Decomposed Pure Math Helpers (CRAP < 10)', () => {
    it('computeLinearRegression computes exact slope and stddev on linear drift series', () => {
      const reg = computeLinearRegression([
        { x: 0, y: 6.0 },
        { x: 10, y: 7.0 },
        { x: 20, y: 8.0 },
      ]);
      assert.equal(Number(reg.slopeDay.toFixed(4)), 0.1);
      assert.equal(Number(reg.stddev.toFixed(4)), 1.0);
    });

    it('estimateTimeToFailureDays projects upward and downward threshold crossings accurately', () => {
      assert.equal(estimateTimeToFailureDays(8.0, 0.1, 5.0, 9.0), 10);
      assert.equal(estimateTimeToFailureDays(6.0, -0.1, 5.0, 9.0), 10);
      assert.equal(estimateTimeToFailureDays(7.0, 0.0005, 5.0, 9.0), null);
    });

    it('classifyDriftRisk maps out-of-bounds and TTF tiers deterministically', () => {
      assert.deepEqual(classifyDriftRisk(true, 100), { prob30d: 0.99, risk: 'CRITICO_INMINENTE' });
      assert.deepEqual(classifyDriftRisk(false, 5), { prob30d: 0.9, risk: 'CRITICO_INMINENTE' });
      assert.deepEqual(classifyDriftRisk(false, 9), { prob30d: 0.82, risk: 'CRITICO_INMINENTE' });
      assert.deepEqual(classifyDriftRisk(false, 14), { prob30d: 0.72, risk: 'ALTO_PREVENTIVO' });
      assert.deepEqual(classifyDriftRisk(false, 20), { prob30d: 0.58, risk: 'ALTO_PREVENTIVO' });
      assert.deepEqual(classifyDriftRisk(false, 28), { prob30d: 0.48, risk: 'OBSERVACION' });
      assert.deepEqual(classifyDriftRisk(false, 40), { prob30d: 0.25, risk: 'OBSERVACION' });
      assert.deepEqual(classifyDriftRisk(false, 60), { prob30d: 0.15, risk: 'ESTABLE' });
      assert.deepEqual(classifyDriftRisk(false, null), { prob30d: 0.05, risk: 'ESTABLE' });
    });

    it('computeLog10DriftSummary preserves exact end-to-end behavior after CRAP decomposition', () => {
      const summary = computeLog10DriftSummary(
        [
          { fecha_auditoria: '2026-01-01T00:00:00Z', valor_log10: 6.0 },
          { fecha_auditoria: '2026-01-11T00:00:00Z', valor_log10: 7.0 },
          { fecha_auditoria: '2026-01-21T00:00:00Z', valor_log10: 8.0 },
        ],
        { min_log10: 5.0, max_log10: 9.0 }
      );
      assert.ok(summary);
      assert.equal(summary.muestras_analizadas, 3);
      assert.equal(summary.pendiente_log10_dia, 0.1);
      assert.equal(summary.dias_estimados_ttf, 10);
      assert.equal(summary.nivel_riesgo, 'CRITICO_INMINENTE');
      assert.equal(summary.probabilidad_falla_30d, 0.82);
    });
  });

  describe('2. AgenticCopilotService Decomposed Tool Handlers', () => {
    it('dispatches all sandboxed read-only and draft tools cleanly after decomposition', async () => {
      const db: ISqlTransactionExecutor = {
        async withTenantTransaction(_tenantId, fn) {
          const tx: ISqlClientSession = {
            async query(sql) {
              if (sql.includes('FROM db_activos WHERE id_activo')) {
                return { rows: [{ id_activo: 'ESD-01', estado: 'ACTIVO' }], rowCount: 1 };
              }
              return { rows: [], rowCount: 0 };
            },
          };
          return fn(tx);
        },
        async withPlatformGovernanceSession(fn) {
          return fn({ async query() { return { rows: [], rowCount: 0 }; } });
        },
      };
      const embedder: IEmbeddingProvider = { embedText768: async () => ZERO_VEC_768 };
      const rag = new PostgresAiPipelineService(db, embedder, { blindHmacSecret: 'test-key' });
      const copilot = new AgenticCopilotService(db, embedder, rag);
      const ctx = { orgId: 'ORG-1', tenantId: 'TNT-1', siteScope: 'PLT-1', userEmail: 'a@b.com' };

      const dossier = (await copilot.executeSandboxedTool(ctx, 'get_asset_technical_dossier', {
        id_activo: 'ESD-01',
        incluir_ultimas_lecturas: 5,
      })) as { found: boolean; asset: { id_activo: string } };
      assert.equal(dossier.found, true);
      assert.equal(dossier.asset.id_activo, 'ESD-01');

      const draft = (await copilot.executeSandboxedTool(ctx, 'prepare_b2b_quote_draft', {
        id_solucion: 'SOL-9',
        resumen_necesidad: 'Contactar a tech@acme.com para tapetes',
      })) as { requires_user_click: boolean; draft_payload: { resumen_necesidad: string } };
      assert.equal(draft.requires_user_click, true);
      assert.doesNotMatch(draft.draft_payload.resumen_necesidad, /tech@acme\.com/);
    });
  });

  describe('3. Typed Vite Env Helper (DRY / No import.meta as any)', () => {
    it('returns fallback cleanly in Node runtime without throwing', () => {
      assert.equal(getViteEnv('VITE_API_PROVIDER', 'AWS_POSTGRES_REST'), 'AWS_POSTGRES_REST');
    });
  });
});
