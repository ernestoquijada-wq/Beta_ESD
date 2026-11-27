/**
 * @fileoverview Contrato agnóstico de proveedor LLM para el Motor de Inteligencia B2B (Control Plane).
 * Desacopla completamente el análisis ejecutivo SaaS (Customer Success Radar, Mapas de Calor
 * Zero-PII y Motor Prescriptivo Comercial) de la cuota Free Tier del Copiloto Operativo del Cliente.
 */

export type B2BLlmVendor =
  | 'ANTHROPIC_CLAUDE'
  | 'OPENAI_GPT'
  | 'DEEPSEEK'
  | 'GOOGLE_VERTEX_GEMINI';

export type B2BInferenceTaskType =
  | 'CUSTOMER_SUCCESS_RADAR'
  | 'GLOBAL_PAIN_CLUSTER_SYNTHESIS'
  | 'PRESCRIPTIVE_COMMERCIAL_MATCH'
  | 'KNOWLEDGE_GAP_TAXONOMY';

export interface B2BZeroPiiPayload {
  /** Confirmación explícita de que el payload pasó por ZeroPiiPrivacyFunnel sin tenant_id ni PII. */
  zeroPiiVerified: true;
  industrySegment: string;
  assetTypeCode: string;
  normCode: string;
  aggregatedMetrics: Record<string, number | string>;
  anonymizedSymptomSummary: string;
}

export interface B2BInferenceRequest<TPayload extends B2BZeroPiiPayload = B2BZeroPiiPayload> {
  requestId: string;
  taskType: B2BInferenceTaskType;
  objective: string;
  payload: TPayload;
  responseSchemaHint?: Record<string, string>;
}

export interface B2BBenchmarkMetrics {
  vendor: B2BLlmVendor;
  modelId: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  confidenceScore: number;
  evaluatedAt: string;
}

export interface B2BInferenceResponse<TOutput = Record<string, unknown>> {
  requestId: string;
  vendor: B2BLlmVendor;
  modelId: string;
  taskType: B2BInferenceTaskType;
  dryRun: boolean;
  structuredOutput: TOutput;
  executiveSummary: string;
  metrics: B2BBenchmarkMetrics;
}

export interface B2BExecutionOptions {
  /**
   * Cuando es true (por defecto si no hay credencial inyectada), simula la estructura de salida
   * y el cálculo de tokens/costo sin disparar llamadas HTTP de pago.
   */
  dryRun?: boolean;
  timeoutMs?: number;
  abortSignal?: AbortSignal;
}

export interface B2BProviderConfig {
  vendor: B2BLlmVendor;
  modelId: string;
  endpointUrl: string;
  /** Referencia lógica al secreto en Bóveda / KMS / Env; nunca hardcodear secretos reales. */
  apiKeySecretRef?: string;
  apiKey?: string;
  enabled: boolean;
  temperature: number;
  maxTokens: number;
  costPer1kInputUsd: number;
  costPer1kOutputUsd: number;
}

export interface IB2BIntelligenceProvider {
  readonly vendor: B2BLlmVendor;
  readonly config: Readonly<B2BProviderConfig>;

  isConfigured(): boolean;
  estimateCostUsd(inputTokens: number, outputTokens: number): number;
  executeTask<TOutput = Record<string, unknown>>(
    request: B2BInferenceRequest,
    options?: B2BExecutionOptions
  ): Promise<B2BInferenceResponse<TOutput>>;
}
