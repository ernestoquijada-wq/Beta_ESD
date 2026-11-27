import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { AuthService } from '../src/auth/AuthService';
import {
  buildZeroPiiTelemetryEnvelope,
  computeLog10DriftSummary,
  scrubTechnicalTextPii,
} from '../src/domain/services/ZeroPiiPrivacyFunnel';
import {
  PostgresAiPipelineService,
  type IEmbeddingProvider,
  type ISqlClientSession,
  type ISqlTransactionExecutor,
} from '../src/domain/services/PostgresAiPipelineService';
import {
  B2BIntelligenceGateway,
  OpenAiGptB2BAdapter,
  VertexGeminiB2BAdapter,
} from '../src/core/ai/B2BIntelligenceGateway';
import { AgenticCopilotService } from '../src/domain/services/AgenticCopilotService';

const ZERO_VEC_768 = Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0));

describe('Unit 1 — Core TypeScript Services (ub-mode TDD)', () => {
  describe('1. AuthService (Boundary Discipline & Single Source of Truth)', () => {
    it('returns jwtToken from getAccessToken() after setSessionFromBackend()', async () => {
      const auth = new AuthService();
      auth.setSessionFromBackend({
        email: 'auditor@acme.com',
        id_cliente: 'TNT-ACME',
        id_planta: 'PLT-MTY',
        rol: 'AUDITOR',
        plane: 'TENANT',
        jwtToken: 'jwt.header.sig',
      });

      assert.equal(await auth.getAccessToken(), 'jwt.header.sig');
    });

    it('fails closed when TENANT session omits id_planta instead of defaulting to GLOBAL', () => {
      const auth = new AuthService();
      assert.throws(() => {
        auth.setSessionFromBackend({
          email: 'auditor@acme.com',
          id_cliente: 'TNT-ACME',
          rol: 'AUDITOR',
          plane: 'TENANT',
        });
      }, /planta/i);
    });

    it('allows GLOBAL scope only for CONTROL plane when id_planta is omitted', () => {
      const auth = new AuthService();
      const principal = auth.setSessionFromBackend({
        email: 'owner@saas.com',
        id_cliente: 'TNT-CONTROL',
        rol: 'SAAS_OWNER',
        plane: 'CONTROL',
      });
      assert.equal(principal.id_planta, 'GLOBAL');
    });
  });

  describe('2. ZeroPiiPrivacyFunnel (Boundary Discipline & Math Guardrails)', () => {
    it('scrubs PII strings and strips forbidden PII keys inside metricas_json', () => {
      const envelope = buildZeroPiiTelemetryEnvelope({
        tipo_senal: 'CAPA_CLUSTER',
        etiqueta_cruda: 'Falla en tapete reportada por juan@acme.com tel +52 55-1234-5678 IP 192.168.10.22',
        metricas: {
          tenant_id: 'TNT-SECRET',
          email: 'leaked@acme.com',
          telefono: '+52 81-9876-5432',
          nota_tecnica: 'Revisar TNT-9988 con ana.lopez@corp.mx al +52 55-1234-5678',
          promedio_log10: 8.4,
        },
      });

      assert.equal('tenant_id' in envelope.metricas_json, false);
      assert.equal('email' in envelope.metricas_json, false);
      assert.equal('telefono' in envelope.metricas_json, false);
      assert.equal(envelope.metricas_json.promedio_log10, 8.4);

      const serialized = JSON.stringify(envelope);
      assert.doesNotMatch(serialized, /acme\.com|corp\.mx|TNT-9988|1234-5678|192\.168\.10\.22/);
    });

    it('never exceeds maxLength even when maxLength < 3', () => {
      assert.equal(scrubTechnicalTextPii('abcdef', 2).length <= 2, true);
      assert.equal(scrubTechnicalTextPii('abcdef', 0), '');
    });

    it('throws RangeError when min_log10 > max_log10', () => {
      assert.throws(() => {
        computeLog10DriftSummary(
          [{ fecha_auditoria: '2026-01-01T00:00:00Z', valor_log10: 7.0 }],
          { min_log10: 9.0, max_log10: 5.0 }
        );
      }, RangeError);
    });
  });

  describe('3. PostgresAiPipelineService (Keyed HMAC & Idempotency)', () => {
    it('uses a keyed HMAC secret so two different secrets yield different blind_tenant_hmac values', async () => {
      const capturedHmacs: string[] = [];
      const embedder: IEmbeddingProvider = {
        embedText768: async () => ZERO_VEC_768,
      };
      const makeDb = (): ISqlTransactionExecutor => ({
        async withTenantTransaction(_tenantId, fn) {
          const tx: ISqlClientSession = {
            async query() {
              return { rows: [], rowCount: 0 };
            },
          };
          return fn(tx);
        },
        async withPlatformGovernanceSession(fn) {
          const tx: ISqlClientSession = {
            async query(sql, params) {
              if (sql.includes('staging_weekly_dedup') && params?.[2]) {
                capturedHmacs.push(String(params[2]));
              }
              return { rows: [], rowCount: 1 };
            },
          };
          return fn(tx);
        },
      });

      const svcA = new PostgresAiPipelineService(makeDb(), embedder, {
        blindHmacSecret: 'secret-key-alpha',
      });
      const svcB = new PostgresAiPipelineService(makeDb(), embedder, {
        blindHmacSecret: 'secret-key-beta',
      });

      await svcA.queryHierarchicalRag('TNT-ACME', { pregunta: 'Cómo calibrar ionizador' });
      await svcB.queryHierarchicalRag('TNT-ACME', { pregunta: 'Cómo calibrar ionizador' });

      assert.equal(capturedHmacs.length, 2);
      assert.notEqual(capturedHmacs[0], capturedHmacs[1]);
    });

    it('does not run evaluate_prescriptive_recommendations if conditional UPDATE updates 0 rows (concurrent idempotency)', async () => {
      const executedSql: string[] = [];
      const embedder: IEmbeddingProvider = {
        embedText768: async () => ZERO_VEC_768,
      };
      const db: ISqlTransactionExecutor = {
        async withTenantTransaction(_tenantId, fn) {
          const tx: ISqlClientSession = {
            async query(sql) {
              executedSql.push(sql);
              if (sql.includes('SELECT embedding_content_hash')) {
                return { rows: [{ embedding_content_hash: null, embedding_status: 'PENDING' }], rowCount: 1 };
              }
              if (sql.includes('UPDATE db_tickets')) {
                // Simulate another concurrent worker already updated this ticket with the same hash
                return { rows: [], rowCount: 0 };
              }
              return { rows: [{ updated_count: 1 }], rowCount: 1 };
            },
          };
          return fn(tx);
        },
        async withPlatformGovernanceSession(fn) {
          return fn({ async query() { return { rows: [], rowCount: 0 }; } });
        },
      };

      const svc = new PostgresAiPipelineService(db, embedder, { blindHmacSecret: 'k' });
      const res = await svc.indexClosedCapaTicket('TNT-1', {
        id_ticket: 'TKT-1',
        tipo_activo_snapshot: 'TAPETE_ESD',
        sintoma_notas: 'Alta resistencia',
        causa_raiz: 'Cable roto',
        acciones_correctivas: 'Cambio de cable',
        validacion_post_ok: true,
      });

      assert.equal(res.status, 'SKIPPED_UNCHANGED');
      assert.equal(executedSql.some((s) => s.includes('evaluate_prescriptive_recommendations')), false);
    });
  });

  describe('4. B2BIntelligenceGateway (Zero-PII Values, API Key Header, HTTP Error Handling)', () => {
    it('blocks actual PII email values even under non-PII keys and allows benign prose', async () => {
      const gw = new B2BIntelligenceGateway([new OpenAiGptB2BAdapter({ apiKey: 'test-key' })], 'OPENAI_GPT');

      await assert.rejects(
        () =>
          gw.execute(
            {
              requestId: 'req-1',
              taskType: 'GLOBAL_PAIN_CLUSTER_SYNTHESIS',
              objective: 'Analizar',
              payload: {
                zeroPiiVerified: true,
                industrySegment: 'AUTOMOTRIZ',
                assetTypeCode: 'TAPETE',
                normCode: 'ANSI/ESD S20.20',
                aggregatedMetrics: { count: 12 },
                anonymizedSymptomSummary: 'Contactar a ingeniero@cliente.com para seguimiento',
              },
            },
            'OPENAI_GPT',
            { dryRun: true }
          ),
        /Zero-PII/i
      );
    });

    it('sends VertexGemini API key via x-goog-api-key header, never in URL query string', async () => {
      let capturedUrl = '';
      let capturedHeaders: Record<string, string> = {};
      const originalFetch = globalThis.fetch;
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        capturedUrl = String(input);
        capturedHeaders = (init?.headers as Record<string, string>) || {};
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"diagnosis":"ok"}' }] } }],
            usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }) as typeof fetch;

      try {
        const adapter = new VertexGeminiB2BAdapter({ apiKey: 'SUPER_SECRET_KEY' });
        await adapter.executeTask({
          requestId: 'req-2',
          taskType: 'CUSTOMER_SUCCESS_RADAR',
          objective: 'Test',
          payload: {
            zeroPiiVerified: true,
            industrySegment: 'ELECTRONICA',
            assetTypeCode: 'IONIZADOR',
            normCode: 'ANSI/ESD S20.20',
            aggregatedMetrics: { drift: 0.2 },
            anonymizedSymptomSummary: 'Deriva en offset de ionizador',
          },
        });

        assert.equal(capturedUrl.includes('key='), false, 'API key must not be in URL');
        assert.equal(capturedHeaders['x-goog-api-key'], 'SUPER_SECRET_KEY');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('returns clean HTTP error on non-JSON 502 Bad Gateway instead of JSON SyntaxError', async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = (async () => {
        return new Response('<html><body>502 Bad Gateway</body></html>', {
          status: 502,
          headers: { 'content-type': 'text/html' },
        });
      }) as typeof fetch;

      try {
        const adapter = new OpenAiGptB2BAdapter({ apiKey: 'sk-test' });
        await assert.rejects(
          () =>
            adapter.executeTask({
              requestId: 'req-502',
              taskType: 'CUSTOMER_SUCCESS_RADAR',
              objective: 'Test',
              payload: {
                zeroPiiVerified: true,
                industrySegment: 'ELECTRONICA',
                assetTypeCode: 'IONIZADOR',
                normCode: 'ANSI/ESD S20.20',
                aggregatedMetrics: { drift: 0.2 },
                anonymizedSymptomSummary: 'Deriva en offset',
              },
            }),
          /OpenAI HTTP 502/
        );
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('5. AgenticCopilotService (PostgreSQL READ ONLY Contract & Idempotent Leads)', () => {
    it('does not issue SET TRANSACTION READ ONLY inside withTenantTransaction callback (breaks Postgres after SET LOCAL)', async () => {
      const queries: string[] = [];
      let txOptionsReceived: unknown;
      const db: ISqlTransactionExecutor = {
        async withTenantTransaction(_tenantId, fn, options?: { readOnly?: boolean }) {
          txOptionsReceived = options;
          const tx: ISqlClientSession = {
            async query(sql) {
              queries.push(sql);
              return { rows: [{ total_activos: 5 }], rowCount: 1 };
            },
          };
          return fn(tx);
        },
        async withPlatformGovernanceSession(fn) {
          return fn({ async query() { return { rows: [], rowCount: 0 }; } });
        },
      };
      const embedder: IEmbeddingProvider = { embedText768: async () => ZERO_VEC_768 };
      const rag = new PostgresAiPipelineService(db, embedder, { blindHmacSecret: 'k' });
      const copilot = new AgenticCopilotService(db, embedder, rag);

      await copilot.executeSandboxedTool(
        { orgId: 'ORG-1', tenantId: 'TNT-1', siteScope: 'PLT-1', userEmail: 'a@b.com' },
        'get_site_compliance_kpis',
        { rango_dias: 30 }
      );

      assert.equal(
        queries.some((q) => /SET\s+TRANSACTION\s+READ\s+ONLY/i.test(q)),
        false,
        'Must not run SET TRANSACTION READ ONLY after transaction started'
      );
      assert.deepEqual(txOptionsReceived, { readOnly: true });
    });

    it('captureB2BCommercialLead is idempotent via idempotency_key + ON CONFLICT DO NOTHING', async () => {
      const executedSql: string[] = [];
      const capturedIds: string[] = [];
      const db: ISqlTransactionExecutor = {
        async withTenantTransaction(_tenantId, fn) {
          const tx: ISqlClientSession = {
            async query(sql, params) {
              executedSql.push(sql);
              if (sql.includes('INSERT INTO saas_control.solicitudes_comerciales_b2b') && params?.[0]) {
                capturedIds.push(String(params[0]));
              }
              return { rows: [], rowCount: 1 };
            },
          };
          return fn(tx);
        },
        async withPlatformGovernanceSession(fn) {
          return fn({ async query() { return { rows: [], rowCount: 0 }; } });
        },
      };
      const embedder: IEmbeddingProvider = { embedText768: async () => ZERO_VEC_768 };
      const rag = new PostgresAiPipelineService(db, embedder, { blindHmacSecret: 'k' });
      const copilot = new AgenticCopilotService(db, embedder, rag);

      const ctx = { orgId: 'ORG-1', tenantId: 'TNT-1', siteScope: 'PLT-1', userEmail: 'a@b.com' };
      const payload = {
        id_solucion: 'SOL-1',
        origen_disparo: 'COPILOTO_IA' as const,
        contexto_tecnico_json: { kpi: 1 },
        idempotency_key: 'retry-key-42',
      };

      const first = await copilot.captureB2BCommercialLead(ctx, payload);
      const second = await copilot.captureB2BCommercialLead(ctx, payload);

      assert.equal(first.id_solicitud, second.id_solicitud);
      assert.equal(
        executedSql.some((s) => /ON\s+CONFLICT\s*\(id_solicitud\)\s+DO\s+NOTHING/i.test(s)),
        true
      );
    });
  });
});
