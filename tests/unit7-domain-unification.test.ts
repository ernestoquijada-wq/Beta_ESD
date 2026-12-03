import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { AuthService } from '../src/auth/AuthService';
import { EnterpriseRepositories } from '../src/infrastructure/container';
import type { ITransportClient } from '../src/core/transport/ITransportClient';
import type {
  AgenticStructuredResponse,
  CertificateRequestPayload,
  CorporateRole,
  PredictiveRiskLevel,
  PredictiveRiskTier,
  UserPrincipal,
} from '../src/domain/contracts/sharedDomain';

const ROOT = process.cwd();

const STRICT_CONTRACT_FILES = [
  'src/domain/contracts/sharedDomain.ts',
  'src/domain/repositories/IRepositories.ts',
  'src/infrastructure/container.ts',
  'src/core/transport/ITransportClient.ts',
  'src/core/transport/HttpRestClient.ts',
  'src/domain/services/ZeroPiiPrivacyFunnel.ts',
  'src/domain/services/PostgresAiPipelineService.ts',
  'src/domain/services/AgenticCopilotService.ts',
  'src/domain/services/StorageBrokerService.ts',
  'src/domain/services/ComplianceInterlocksService.ts',
  'src/domain/services/CapaQualityGatekeeperService.ts',
  'src/domain/services/SopIngestionService.ts',
  'src/domain/services/TriajeQrService.ts',
  'src/domain/services/AssetLifecycleService.ts',
  'src/domain/services/RtlsTelemetryService.ts',
  'src/domain/services/SaasOrchestrationService.ts',
  'src/domain/services/OrgBiOrchestrationService.ts',
  'src/domain/services/SupportUxOrchestrationService.ts',
  'src/domain/services/CmsPricingOrchestrationService.ts',
  'src/domain/services/ControlPlaneExecutiveService.ts',
  'src/domain/services/NoCodeOrchestratorService.ts',
  'src/core/ai/B2BIntelligenceGateway.ts',
  'frontend-react/src/core/types/domain.ts',
  'frontend-react/src/core/contracts/IRepositories.ts',
  'frontend-react/src/core/adapters/AwsPostgresRestAdapter.ts',
  'frontend-react/src/core/adapters/RepositoryContainer.ts',
];

const EXPLICIT_ANY_REGEX = /:\s*any\b|<any\b|as any\b|\bany\[\]|,\s*any\s*>|=\s*any\b/;

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

describe('Unit 7 — Palanca 3: Domain Unification, Zero-any Discipline & Glossary', () => {
  describe('1. Zero-`any` Type System Discipline across contracts and adapters', () => {
    for (const relPath of STRICT_CONTRACT_FILES) {
      it(`contains zero explicit \`any\` usages in ${relPath}`, () => {
        const fullPath = path.join(ROOT, relPath);
        const content = stripComments(fs.readFileSync(fullPath, 'utf8'));
        const match = content.match(EXPLICIT_ANY_REGEX);
        assert.equal(
          match,
          null,
          `Found prohibited explicit \`any\` in ${relPath}: ${match ? match[0] : ''}`
        );
      });
    }
  });

  describe('2. Single Source of Truth (Laziness Protocol: src/ <-> frontend-react/src/)', () => {
    it('re-exports canonical sharedDomain types from frontend-react/src/core/types/domain.ts', () => {
      const domainFile = fs.readFileSync(
        path.join(ROOT, 'frontend-react/src/core/types/domain.ts'),
        'utf8'
      );
      assert.match(domainFile, /from '\.\.\/\.\.\/\.\.\/\.\.\/src\/domain\/contracts\/sharedDomain'/);
      assert.doesNotMatch(domainFile, /export interface CorporateUserSession\s*\{/);
      assert.doesNotMatch(domainFile, /export type AgenticToolName\s*=/);
    });

    it('imports canonical domain types in src/ repositories and services', () => {
      const consumers = [
        'src/domain/repositories/IRepositories.ts',
        'src/domain/services/ZeroPiiPrivacyFunnel.ts',
        'src/domain/services/PostgresAiPipelineService.ts',
        'src/domain/services/AgenticCopilotService.ts',
        'src/auth/AuthService.ts',
      ];
      for (const relPath of consumers) {
        const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
        assert.match(
          content,
          /contracts\/sharedDomain/,
          `${relPath} must import canonical contracts from sharedDomain`
        );
      }
    });

    it('unifies UserPrincipal with all 8 CorporateRoles including SAAS_CS_ANALYST and SAAS_SUPPORT', () => {
      const auth = new AuthService();
      const csRole: CorporateRole = 'SAAS_CS_ANALYST';
      const principal: UserPrincipal = auth.setSessionFromBackend({
        email: 'cs@esdcontrol.io',
        rol: csRole,
        plane: 'CONTROL',
        id_cliente: 'TNT-CONTROL',
        modulos_permitidos: ['control_plane', 'dashboard'],
      });
      assert.equal(principal.rol, 'SAAS_CS_ANALYST');
      assert.equal(principal.id_planta, 'GLOBAL');
      assert.equal(auth.canAccessModule('control_plane', undefined, 'CONTROL'), true);
      assert.equal(auth.canAccessModule('billing', undefined, 'CONTROL'), false);
    });

    it('keeps PredictiveRiskTier, AgenticStructuredResponse, and CertificateRequestPayload aligned', () => {
      const tier: PredictiveRiskTier = 'CRITICO_INMINENTE';
      const level: PredictiveRiskLevel = tier;
      assert.equal(level, 'CRITICO_INMINENTE');

      const certReq: CertificateRequestPayload = { id_activo: 'ESD-0042', format: 'PDF' };
      assert.equal(certReq.id_activo, 'ESD-0042');
      assert.equal('historial' in certReq, false);

      const sampleCopilot: AgenticStructuredResponse = {
        summary_markdown: 'Estación conforme.',
        severity_badge: 'INFO',
        procedure_steps: ['Verificar continuidad'],
        live_metrics_cards: [{ label: 'Cumplimiento', value: '98%', status: 'OK' }],
        citations: [],
        tools_executed: ['get_site_compliance_kpis'],
        cache_hit: false,
        is_knowledge_gap: false,
        b2b_recommendation: {
          id_solucion: 'SOL-01',
          titulo_prescriptivo: 'Kit limpieza EPA',
          categoria: 'PROTOCOLO_LIMPIEZA',
          match_score: 0.91,
          cta_label: 'Solicitar cotización',
        },
      };
      assert.equal(sampleCopilot.b2b_recommendation?.categoria, 'PROTOCOLO_LIMPIEZA');
    });

    it('preserves strict typed dispatch through EnterpriseRepositories without any', async () => {
      const calls: Array<{ op: string; args: readonly unknown[] }> = [];
      const mockTransport: ITransportClient = {
        async invoke<TResponse = unknown>(operation: string, args: readonly unknown[] = []) {
          calls.push({ op: operation, args });
          return { success: true } as TResponse;
        },
      };

      const repos = new EnterpriseRepositories(mockTransport);
      const res = await repos.capa.resolveTicket({
        id_ticket: 'TKT-100',
        causa_raiz: 'Cable de tierra desconectado',
        acciones_correctivas: 'Reconexión y prueba log10',
      });
      assert.equal(res.success, true);
      assert.equal(calls[0].op, 'resolveTicket');
    });
  });

  describe('3. Official Domain Glossary completeness (docs/GLOSSARY.md)', () => {
    it('defines all 11 mandatory business and technical domain terms', () => {
      const glossaryPath = path.join(ROOT, 'docs/GLOSSARY.md');
      assert.equal(fs.existsSync(glossaryPath), true, 'docs/GLOSSARY.md must exist');
      const glossary = fs.readFileSync(glossaryPath, 'utf8');

      const requiredTerms = [
        'Organización',
        'Tenant',
        'Site (Planta)',
        'EPA (Área Protegida ESD)',
        'TTF (Time-To-Failure / Deriva log10)',
        'CAPA',
        'RCA',
        'Control Plane',
        'Tenant Plane',
        'Zero-PII',
        'k-anonimato',
      ];

      for (const term of requiredTerms) {
        assert.equal(
          glossary.includes(term),
          true,
          `docs/GLOSSARY.md is missing mandatory term: ${term}`
        );
      }
    });
  });
});
