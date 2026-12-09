import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CURATED_INDUSTRY_BEST_PRACTICES,
  RAG_TIER_AUTHORITY_WEIGHTS,
  SopIngestionService,
  assertTenantSopIsolation,
  buildZeroPiiKnowledgeGapSignal,
  chunkSopDocumentText,
  computeDeterministic768Embedding,
  rankFourTierRagCitations,
} from '../src/domain/services/SopIngestionService';
import { PostgresAiPipelineService } from '../src/domain/services/PostgresAiPipelineService';
import type { ISqlTransactionExecutor, IEmbeddingProvider } from '../src/domain/services/PostgresAiPipelineService';
import type { RagCitationChunk } from '../src/domain/contracts/sharedDomain';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { runAgenticCopilot } from '../cloud-simulator-api/copilotEngine.mjs';

describe('Unit 15 — Sprint 2: Biblioteca SOP (FORCE RLS), RAG Híbrido 4 Niveles y Knowledge Gaps Zero-PII', () => {
  describe('1. Fragmentación semántica (chunking) y embeddings 768d determinísticos', () => {
    it('preserva encabezados § y Markdown al fragmentar un SOP multi-sección', () => {
      const sampleSop = [
        '## 1.0 Limpieza de Emisores en Ionizadores',
        'Desenergizar el ionizador de barra antes de limpiar las agujas de tungsteno con hisopo libre de pelusa e IPA grado electrónico.',
        '§2.0 Verificación de Balance Post-Limpieza',
        'Medir el offset voltage con monitor de placa cargada (CPM) a 30 cm de distancia. El límite interno es ±10 V (más estricto que ANSI/ESD STM3.1 ±35 V).',
        '§3.0 Criterio de Escalación CAPA',
        'Si tras dos limpiezas el decay time excede 3.0 s, abrir ticket CAPA y retirar equipo de línea SMT.',
      ].join('\n');

      const chunks = chunkSopDocumentText(sampleSop, { maxChunkChars: 400, overlapChars: 40 });
      assert.equal(chunks.length, 3);
      assert.match(chunks[0].section_ref, /1\.0 Limpieza/);
      assert.match(chunks[1].section_ref, /§2\.0 Verificación/);
      assert.match(chunks[2].section_ref, /§3\.0 Criterio/);
    });

    it('divide secciones largas respetando límite de caracteres y traslape', () => {
      const longBody = 'Verificar continuidad a tierra de la estación EPA con electrodo de 5 lb conforme al plan de control. '.repeat(14);
      const chunks = chunkSopDocumentText(`§4.1 Procedimiento Extendido\n${longBody}`, {
        maxChunkChars: 300,
        overlapChars: 60,
      });
      assert.ok(chunks.length >= 4, `Esperaba >= 4 chunks, obtuvo ${chunks.length}`);
      assert.ok(chunks.every((c) => c.chunk_text.length <= 320));
      assert.match(chunks[0].section_ref, /\(p\.1\)/);
      assert.match(chunks[1].section_ref, /\(p\.2\)/);
    });

    it('genera vectores de exactamente 768 dimensiones con norma L2 unitaria y determinismo', () => {
      const v1 = computeDeterministic768Embedding('Ionizador de aire balance ±15V STM3.1');
      const v2 = computeDeterministic768Embedding('Ionizador de aire balance ±15V STM3.1');
      assert.equal(v1.length, 768);
      assert.deepEqual(v1, v2);
      const norm = Math.sqrt(v1.reduce((acc, x) => acc + x * x, 0));
      assert.ok(Math.abs(norm - 1) < 0.005, `Norma L2 esperada ~1.0, obtenida ${norm}`);
    });
  });

  describe('2. Aislamiento estricto FORCE RLS por tenant_id en SopIngestionService', () => {
    it('bloquea acceso cross-tenant mediante assertTenantSopIsolation (Fail-Closed)', () => {
      assert.doesNotThrow(() => assertTenantSopIsolation('TNT-ACME-01', 'TNT-ACME-01'));
      assert.throws(
        () => assertTenantSopIsolation('TNT-ACME-01', 'TNT-RIVAL-02'),
        /FORCE_RLS_VIOLATION/
      );
      assert.throws(() => assertTenantSopIsolation('', 'TNT-ACME-01'), /FORCE_RLS_VIOLATION/);
      assert.throws(() => assertTenantSopIsolation('TNT-ACME-01', null), /FORCE_RLS_VIOLATION/);
    });

    it('ingesta SOP con withTenantTransaction escribiendo tenant_id y scope=TENANT_SOP en pgvector', async () => {
      const executedSql: Array<{ tenantId: string; sql: string; params?: readonly unknown[] }> = [];
      const mockDb: ISqlTransactionExecutor = {
        async withTenantTransaction<T>(tenantId: string, fn: (tx: { query: <R>(sql: string, params?: readonly unknown[]) => Promise<{ rows: R[]; rowCount: number }> }) => Promise<T>): Promise<T> {
          return fn({
            async query<R>(sql: string, params?: readonly unknown[]) {
              executedSql.push({ tenantId, sql, params });
              return { rows: [] as R[], rowCount: 1 };
            },
          });
        },
        async withPlatformGovernanceSession<T>(fn: (tx: { query: <R>(sql: string, params?: readonly unknown[]) => Promise<{ rows: R[]; rowCount: number }> }) => Promise<T>): Promise<T> {
          return fn({
            async query<R>() {
              return { rows: [] as R[], rowCount: 1 };
            },
          });
        },
      };
      const mockEmbedder: IEmbeddingProvider = {
        async embedText768(text: string) {
          return computeDeterministic768Embedding(text);
        },
      };

      const service = new SopIngestionService(mockDb, mockEmbedder);
      const result = await service.ingestTenantSop(
        'TNT-ELECTRO-01',
        {
          codigo_documento: 'WI-ESD-04',
          titulo: 'Verificación de Ionizadores en Línea SMT',
          version_doc: '2.1',
          formato_archivo: 'MARKDOWN',
          tipo_activo_target: 'IONIZADOR',
          id_planta: 'PLT-AZT-01',
          raw_text:
            '## 1.0 Alcance\nAplica a todos los ionizadores de barra en Planta Guadalajara.\n\n## 2.0 Tolerancia Interna\nEl voltaje de balance no debe superar ±10 V bajo verificación semanal.',
        },
        'admin@electrotech-ems.com'
      );

      assert.equal(result.document.tenant_id, 'TNT-ELECTRO-01');
      assert.equal(result.document.codigo_documento, 'WI-ESD-04');
      assert.equal(result.document.total_chunks, 2);
      assert.equal(result.chunks.length, 2);
      assert.ok(result.chunks.every((c) => c.tenant_id === 'TNT-ELECTRO-01'));
      assert.ok(result.chunks.every((c) => c.embedding_768.length === 768));

      // Verifica que todas las escrituras se ejecutaron dentro de la transacción RLS del tenant correcto
      assert.ok(executedSql.length >= 3);
      assert.ok(executedSql.every((e) => e.tenantId === 'TNT-ELECTRO-01'));
      assert.ok(executedSql.some((e) => e.sql.includes('INSERT INTO public.tenant_sop_documents')));
      assert.ok(executedSql.some((e) => e.sql.includes("'TENANT_SOP'")));
    });
  });

  describe('3. Motor RAG Híbrido de 4 Niveles (Jerarquía estricta N1 > N2 > N3 > N4)', () => {
    it('ordena citas por autoridad N1 → N2 → N3 → N4 aunque N4 tenga mayor similitud cruda', () => {
      assert.ok(
        RAG_TIER_AUTHORITY_WEIGHTS[1] > RAG_TIER_AUTHORITY_WEIGHTS[2] &&
          RAG_TIER_AUTHORITY_WEIGHTS[2] > RAG_TIER_AUTHORITY_WEIGHTS[3] &&
          RAG_TIER_AUTHORITY_WEIGHTS[3] > RAG_TIER_AUTHORITY_WEIGHTS[4]
      );

      const mixed: RagCitationChunk[] = [
        {
          source_scope: 'CURATED_INDUSTRY_BP',
          priority_tier: 4,
          citation_ref: 'BP-ESD-ION-03',
          doc_title: 'Limpieza Emisores',
          excerpt_text: 'Referencia industria',
          similitud_coseno: 0.96,
          weighted_score: 0.62,
        },
        {
          source_scope: 'VALIDATED_CAPA',
          priority_tier: 3,
          citation_ref: 'Ticket TKT-900',
          doc_title: 'CAPA Ionizador',
          excerpt_text: 'Reemplazo de agujas',
          similitud_coseno: 0.85,
          weighted_score: 0.76,
        },
        {
          source_scope: 'GLOBAL_STANDARD',
          priority_tier: 2,
          citation_ref: 'ANSI/ESD STM3.1',
          doc_title: 'Ionización de Aire',
          excerpt_text: 'Balance ±35 V',
          similitud_coseno: 0.88,
          weighted_score: 0.97,
        },
        {
          source_scope: 'TENANT_SOP',
          priority_tier: 1,
          citation_ref: 'WI-ESD-04 §2.0',
          doc_title: 'SOP Interno Ionizadores',
          excerpt_text: 'Balance interno ±10 V',
          similitud_coseno: 0.72,
          weighted_score: 0.97,
        },
      ];

      const ranked = rankFourTierRagCitations(mixed, 4);
      assert.deepEqual(
        ranked.citations.map((c) => c.priority_tier),
        [1, 2, 3, 4]
      );
      assert.equal(ranked.hasTier1Sop, true);
      assert.equal(ranked.isSopKnowledgeGap, false);
      assert.equal(ranked.dominantTier, 1);
    });

    it('marca isSopKnowledgeGap=true cuando no existe cita de Nivel 1 (TENANT_SOP)', () => {
      const noTier1: RagCitationChunk[] = [
        {
          source_scope: 'GLOBAL_STANDARD',
          priority_tier: 2,
          citation_ref: 'ANSI/ESD S20.20 Tabla 3',
          doc_title: 'Superficies ESD',
          excerpt_text: 'RtG < 1e9 Ω',
          similitud_coseno: 0.82,
          weighted_score: 0.9,
        },
        {
          source_scope: 'CURATED_INDUSTRY_BP',
          priority_tier: 4,
          citation_ref: 'BP-ESD-SMT-04',
          doc_title: 'Stencils SMT',
          excerpt_text: 'Rack aterrizado',
          similitud_coseno: 0.74,
          weighted_score: 0.48,
        },
      ];

      const ranked = rankFourTierRagCitations(noTier1, 4);
      assert.equal(ranked.hasTier1Sop, false);
      assert.equal(ranked.isSopKnowledgeGap, true);
      assert.equal(ranked.dominantTier, 2);
      assert.ok(CURATED_INDUSTRY_BEST_PRACTICES.length >= 5);
    });

    it('PostgresAiPipelineService.queryFourTierHierarchicalRag invoca search_rag_rrf_v4 y detecta gaps silenciosamente', async () => {
      let calledV4 = false;
      let loggedGap = false;
      const mockDb: ISqlTransactionExecutor = {
        async withTenantTransaction<T>(_tenantId: string, fn: (tx: { query: <R>(sql: string, params?: readonly unknown[]) => Promise<{ rows: R[]; rowCount: number }> }) => Promise<T>): Promise<T> {
          return fn({
            async query<R>(sql: string) {
              if (sql.includes('search_rag_rrf_v4')) {
                calledV4 = true;
                return {
                  rows: [
                    {
                      source_scope: 'CURATED_INDUSTRY_BP',
                      authority_tier: 4,
                      citation_ref: 'BP-ESD-SMT-04',
                      doc_title: 'Manejo de Stencils SMT',
                      excerpt_text: 'Almacenar en rack aterrizado.',
                      similitud_coseno: 0.78,
                      rrf_score: 0.51,
                      is_knowledge_gap: false,
                    },
                  ] as unknown as R[],
                  rowCount: 1,
                };
              }
              return { rows: [] as R[], rowCount: 0 };
            },
          });
        },
        async withPlatformGovernanceSession<T>(fn: (tx: { query: <R>(sql: string, params?: readonly unknown[]) => Promise<{ rows: R[]; rowCount: number }> }) => Promise<T>): Promise<T> {
          return fn({
            async query<R>(sql: string, params?: readonly unknown[]) {
              if (sql.includes('saas_analytics.telemetria_global_anonimizada')) {
                loggedGap = true;
                assert.ok(!JSON.stringify(params || []).includes('TNT-ELECTRO-01'), 'Zero-PII sin tenant_id');
              }
              return { rows: [] as R[], rowCount: 1 };
            },
          });
        },
      };

      const pipeline = new PostgresAiPipelineService(
        mockDb,
        {
          async embedText768(t: string) {
            return computeDeterministic768Embedding(t);
          },
        },
        { blindHmacSecret: 'unit15-blind-secret' }
      );

      const res = await pipeline.queryFourTierHierarchicalRag('TNT-ELECTRO-01', {
        pregunta: '¿Cómo debemos aterrizar un stencil SMT fuera de línea?',
        tipo_activo: 'STENCIL',
        region_macro: 'MX-OCCIDENTE',
        industria_vertical: 'ELECTRONICA_SMT',
      });

      assert.equal(calledV4, true);
      assert.equal(res.hasTier1Sop, false);
      assert.equal(res.isKnowledgeGap, true);
      assert.equal(res.knowledgeGapLogged, true);
      assert.equal(loggedGap, true);
      assert.equal(res.citations[0].priority_tier, 4);
    });
  });

  describe('4. Señales Zero-PII de Knowledge Gaps y motor en vivo del Copiloto', () => {
    it('construye señal Zero-PII sin tenant_id, emails ni datos personales para motor CONSULTING_SERVICES', async () => {
      const signal = await buildZeroPiiKnowledgeGapSignal({
        tenantId: 'TNT-ELECTRO-01',
        hmacSecret: 'test-secret-sprint2',
        queryText: 'Juan Perez (juan.perez@electrotech-ems.com) pregunta por procedimiento de stencil SMT',
        tipoActivo: 'STENCIL',
        maxSimilarity: 0.42,
        now: new Date('2026-12-02T12:00:00Z'),
      });

      assert.equal(signal.tipo_senal, 'KNOWLEDGE_GAP');
      assert.equal(signal.motor_comercial, 'CONSULTING_SERVICES');
      assert.equal(signal.has_tenant_sop, false);
      assert.match(signal.blind_tenant_hmac, /^[0-9a-f]{64}$/);
      const serialized = JSON.stringify(signal);
      assert.ok(!serialized.includes('TNT-ELECTRO-01'), 'No debe filtrar tenant_id en señal Zero-PII');
      assert.ok(!serialized.includes('juan.perez@electrotech-ems.com'), 'No debe filtrar correos en señal Zero-PII');
    });

    it('Copiloto en vivo prioriza Nivel 1 SOP y registra Knowledge Gap Zero-PII silencioso cuando falta SOP N1', async () => {
      const db = createInitialDatabase();
      const tenant = db.tenants['TNT-ELECTRO-01'];
      const session = {
        tenant_id: 'TNT-ELECTRO-01',
        email: 'tecnico@electrotech-ems.com',
        rol: 'AUDITOR',
        id_planta: 'GLOBAL',
      };

      // 1) Consulta cubierta por SOP interno de ionizador → N1 primero
      const coveredRes = await runAgenticCopilot(db, tenant, session, {
        pregunta: '¿Cuál es el procedimiento de limpieza de emisores y balance de voltaje de ionizador?',
        modulo_contexto: 'kiosco',
      });
      assert.equal(coveredRes.success, true);
      assert.ok(coveredRes.citations.length > 0);
      assert.equal(coveredRes.citations[0].priority_tier, 1);
      assert.equal(coveredRes.citations[0].source_scope, 'TENANT_SOP');

      // 2) Consulta procedimental sin SOP interno (stencils SMT) → cita Nivel 4 y registra Knowledge Gap Zero-PII
      const beforeGaps = (db.controlPlane.knowledgeGapSignals || []).length;
      const gapRes = await runAgenticCopilot(db, tenant, session, {
        pregunta: '¿Cuál es el procedimiento SOP para almacenar y aterrizar marcos stencil SMT y lupas?',
        modulo_contexto: 'sops',
        tipo_activo: 'STENCIL',
      });
      assert.equal(gapRes.success, true);
      assert.ok(
        gapRes.citations.some((c: RagCitationChunk) => c.priority_tier === 4 && c.source_scope === 'CURATED_INDUSTRY_BP'),
        'Debe incluir cita de Nivel 4 (CURATED_INDUSTRY_BP) para stencils/lupas'
      );
      const afterSignals = db.controlPlane.knowledgeGapSignals || [];
      assert.ok(afterSignals.length > beforeGaps, 'Debe registrar señal silenciosa de Knowledge Gap');
      const latestSignal = afterSignals[0];
      assert.equal(latestSignal.motor_comercial, 'CONSULTING_SERVICES');
      assert.equal(latestSignal.tipo_senal, 'KNOWLEDGE_GAP');
      assert.ok(!JSON.stringify(latestSignal).includes('TNT-ELECTRO-01'), 'Zero-PII en Control Plane');
      assert.ok(!JSON.stringify(latestSignal).includes('tecnico@electrotech-ems.com'), 'Zero-PII email en Control Plane');
    });
  });
});
