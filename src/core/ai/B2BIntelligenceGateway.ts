/**
 * @fileoverview Multi-LLM Strategy/Adapter Gateway exclusivo para el Control Plane B2B.
 * Permite al SaaS Owner cambiar dinámicamente entre Claude, OpenAI GPT, DeepSeek y Vertex Gemini,
 * ejecutar comparativas A/B de costo-latencia-calidad y aislar el presupuesto ejecutivo B2B
 * del Tenant Plane (Copiloto gratuito en planta).
 */

import {
  B2BBenchmarkMetrics,
  B2BExecutionOptions,
  B2BInferenceRequest,
  B2BInferenceResponse,
  B2BLlmVendor,
  B2BProviderConfig,
  IB2BIntelligenceProvider
} from './IB2BIntelligenceProvider';

const FORBIDDEN_PII_KEY_PATTERN = /^(tenant_id|id_cliente|id_planta|email|auditor_email|nombre_planta|telefono|phone)$/i;
const FORBIDDEN_PII_VALUE_PATTERNS: ReadonlyArray<RegExp> = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-])\d{3,4}[\s.-]\d{4}\b/,
  /\b(?:TNT|PLT|AREA|ACT|ESD|CAPA|TKT|AUD|SOP)-[A-Z0-9_-]{2,24}\b/i,
];

interface VendorErrorEnvelope {
  error?: { message?: string };
}

interface AnthropicContentBlock {
  text?: string;
}

interface AnthropicMessageResponse {
  content?: AnthropicContentBlock[];
  usage?: { input_tokens?: number; output_tokens?: number };
}

interface OpenAiChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

interface VertexGeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
}

export interface B2BBenchmarkComparisonResult<TOutput = Record<string, unknown>> {
  requestId: string;
  taskType: B2BInferenceRequest['taskType'];
  results: Array<B2BInferenceResponse<TOutput>>;
  fastestVendor: B2BLlmVendor | null;
  lowestCostVendor: B2BLlmVendor | null;
  highestConfidenceVendor: B2BLlmVendor | null;
  errors: Array<{ vendor: B2BLlmVendor; message: string }>;
}

function scanValueForPii(value: unknown): void {
  if (typeof value === 'string') {
    for (const pattern of FORBIDDEN_PII_VALUE_PATTERNS) {
      if (pattern.test(value)) {
        throw new Error(
          `[B2BGateway] Bloqueo Zero-PII: se detectó un dato confidencial prohibido en el contenido del payload.`
        );
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) scanValueForPii(item);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_PII_KEY_PATTERN.test(key)) {
        throw new Error(
          `[B2BGateway] Bloqueo Zero-PII: se detectó un identificador confidencial prohibido (${key}) en el payload del Control Plane.`
        );
      }
      scanValueForPii(val);
    }
  }
}

/**
 * Guardrail estricto Zero-PII antes de despachar cualquier payload hacia un LLM externo B2B.
 */
function assertZeroPiiContract(request: B2BInferenceRequest): void {
  if (!request.payload || request.payload.zeroPiiVerified !== true) {
    throw new Error(
      `[B2BGateway] Bloqueo de seguridad: el request ${request.requestId} no cuenta con zeroPiiVerified=true.`
    );
  }
  scanValueForPii(request.payload);
}

export abstract class BaseB2BHttpProvider implements IB2BIntelligenceProvider {
  public readonly vendor: B2BLlmVendor;
  public readonly config: Readonly<B2BProviderConfig>;

  protected constructor(config: B2BProviderConfig) {
    this.vendor = config.vendor;
    this.config = Object.freeze({ ...config });
  }

  public isConfigured(): boolean {
    return Boolean(this.config.enabled && this.config.apiKey && this.config.apiKey.trim().length > 0);
  }

  public estimateCostUsd(inputTokens: number, outputTokens: number): number {
    const inCost = (Math.max(0, inputTokens) / 1000) * this.config.costPer1kInputUsd;
    const outCost = (Math.max(0, outputTokens) / 1000) * this.config.costPer1kOutputUsd;
    return Number((inCost + outCost).toFixed(6));
  }

  public async executeTask<TOutput = Record<string, unknown>>(
    request: B2BInferenceRequest,
    options: B2BExecutionOptions = {}
  ): Promise<B2BInferenceResponse<TOutput>> {
    assertZeroPiiContract(request);
    const startMs = Date.now();
    const shouldDryRun = options.dryRun === true || !this.isConfigured();

    if (shouldDryRun) {
      return this.buildDryRunResponse<TOutput>(request, startMs);
    }

    const prompt = this.buildStructuredExecutivePrompt(request);
    const transportResult = await this.dispatchHttpInference(prompt, options);
    const latencyMs = Math.max(1, Date.now() - startMs);

    let parsedOutput: TOutput;
    try {
      parsedOutput = JSON.parse(transportResult.rawText) as TOutput;
    } catch {
      parsedOutput = ({ raw_analysis: transportResult.rawText } as unknown) as TOutput;
    }

    const metrics: B2BBenchmarkMetrics = {
      vendor: this.vendor,
      modelId: this.config.modelId,
      latencyMs,
      inputTokens: transportResult.inputTokens,
      outputTokens: transportResult.outputTokens,
      estimatedCostUsd: this.estimateCostUsd(transportResult.inputTokens, transportResult.outputTokens),
      confidenceScore: transportResult.confidenceScore,
      evaluatedAt: new Date().toISOString()
    };

    return {
      requestId: request.requestId,
      vendor: this.vendor,
      modelId: this.config.modelId,
      taskType: request.taskType,
      dryRun: false,
      structuredOutput: parsedOutput,
      executiveSummary: transportResult.rawText.slice(0, 600),
      metrics
    };
  }

  protected buildStructuredExecutivePrompt(request: B2BInferenceRequest): string {
    return JSON.stringify({
      role: 'SaaS B2B Principal Reliability & Commercial Strategist',
      taskType: request.taskType,
      objective: request.objective,
      schemaHint: request.responseSchemaHint ?? {
        diagnosis: 'string',
        churnRiskLevel: 'LOW|MEDIUM|HIGH|CRITICAL',
        recommendedSolutions: 'string[]',
        estimatedRoiImpact: 'string'
      },
      zeroPiiData: request.payload
    });
  }

  protected async postJson<TResponse = Record<string, unknown>>(
    url: string,
    headers: Record<string, string>,
    body: Record<string, unknown>,
    options: B2BExecutionOptions,
    vendorLabel: string
  ): Promise<TResponse> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (options.timeoutMs && options.timeoutMs > 0) {
      timer = setTimeout(() => controller.abort(new Error(`${vendorLabel} timeout (${options.timeoutMs}ms)`)), options.timeoutMs);
    }
    const signal = options.abortSignal
      ? AbortSignal.any([options.abortSignal, controller.signal])
      : controller.signal;

    try {
      const res = await fetch(url, {
        method: 'POST',
        signal,
        headers,
        body: JSON.stringify(body),
      });
      const rawBody = await res.text();
      if (!res.ok) {
        let errDetail = rawBody.slice(0, 200) || 'unknown error';
        try {
          const parsedErr = JSON.parse(rawBody) as VendorErrorEnvelope;
          if (parsedErr?.error?.message) errDetail = String(parsedErr.error.message);
        } catch {
          // Non-JSON error body (e.g. HTML 502) — keep sanitized text excerpt
        }
        throw new Error(`${vendorLabel} HTTP ${res.status}: ${errDetail}`);
      }
      return JSON.parse(rawBody) as TResponse;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  protected abstract dispatchHttpInference(
    prompt: string,
    options: B2BExecutionOptions
  ): Promise<{
    rawText: string;
    inputTokens: number;
    outputTokens: number;
    confidenceScore: number;
  }>;

  private buildDryRunResponse<TOutput>(
    request: B2BInferenceRequest,
    startMs: number
  ): B2BInferenceResponse<TOutput> {
    const promptChars = this.buildStructuredExecutivePrompt(request).length;
    const estInputTokens = Math.max(120, Math.ceil(promptChars / 4));
    const estOutputTokens = 260;
    const simulatedLatency = Math.max(4, Date.now() - startMs + 12);

    const synthetic = {
      mode: 'DRY_RUN_ZERO_COST',
      vendor: this.vendor,
      modelId: this.config.modelId,
      taskType: request.taskType,
      assetTypeCode: request.payload.assetTypeCode,
      normCode: request.payload.normCode,
      diagnosis: `Síntesis simulada para ${request.payload.assetTypeCode} (${request.payload.normCode}) basada en telemetría agregada sin PII.`,
      recommendedActions: [
        'Validar programa de mantenimiento preventivo para reducir reincidencia de deriva ESD.',
        'Evaluar paquete prescriptivo B2B alineado al clúster de falla.'
      ]
    };

    return {
      requestId: request.requestId,
      vendor: this.vendor,
      modelId: this.config.modelId,
      taskType: request.taskType,
      dryRun: true,
      structuredOutput: (synthetic as unknown) as TOutput,
      executiveSummary: `[Dry-Run ${this.vendor}/${this.config.modelId}] Diagnóstico preparado sin consumo de API de pago.`,
      metrics: {
        vendor: this.vendor,
        modelId: this.config.modelId,
        latencyMs: simulatedLatency,
        inputTokens: estInputTokens,
        outputTokens: estOutputTokens,
        estimatedCostUsd: this.estimateCostUsd(estInputTokens, estOutputTokens),
        confidenceScore: 0.85,
        evaluatedAt: new Date().toISOString()
      }
    };
  }
}

export class AnthropicClaudeB2BAdapter extends BaseB2BHttpProvider {
  public constructor(overrides: Partial<B2BProviderConfig> = {}) {
    super({
      vendor: 'ANTHROPIC_CLAUDE',
      modelId: overrides.modelId ?? 'claude-sonnet-4-20250514',
      endpointUrl: overrides.endpointUrl ?? 'https://api.anthropic.com/v1/messages',
      apiKeySecretRef: overrides.apiKeySecretRef ?? 'VAULT_B2B_ANTHROPIC_API_KEY',
      apiKey: overrides.apiKey,
      enabled: overrides.enabled ?? true,
      temperature: overrides.temperature ?? 0.2,
      maxTokens: overrides.maxTokens ?? 1800,
      costPer1kInputUsd: overrides.costPer1kInputUsd ?? 0.003,
      costPer1kOutputUsd: overrides.costPer1kOutputUsd ?? 0.015
    });
  }

  protected async dispatchHttpInference(prompt: string, options: B2BExecutionOptions) {
    const json = await this.postJson<AnthropicMessageResponse>(
      this.config.endpointUrl,
      {
        'content-type': 'application/json',
        'x-api-key': this.config.apiKey ?? '',
        'anthropic-version': '2023-06-01'
      },
      {
        model: this.config.modelId,
        max_tokens: this.config.maxTokens,
        temperature: this.config.temperature,
        messages: [{ role: 'user', content: prompt }]
      },
      options,
      'Anthropic'
    );
    const rawText = Array.isArray(json.content)
      ? json.content.map((c) => c?.text ?? '').join('')
      : '';
    return {
      rawText,
      inputTokens: Number(json?.usage?.input_tokens ?? 0),
      outputTokens: Number(json?.usage?.output_tokens ?? 0),
      confidenceScore: 0.93
    };
  }
}

export class OpenAiGptB2BAdapter extends BaseB2BHttpProvider {
  public constructor(overrides: Partial<B2BProviderConfig> = {}) {
    super({
      vendor: 'OPENAI_GPT',
      modelId: overrides.modelId ?? 'gpt-4.1',
      endpointUrl: overrides.endpointUrl ?? 'https://api.openai.com/v1/chat/completions',
      apiKeySecretRef: overrides.apiKeySecretRef ?? 'VAULT_B2B_OPENAI_API_KEY',
      apiKey: overrides.apiKey,
      enabled: overrides.enabled ?? true,
      temperature: overrides.temperature ?? 0.2,
      maxTokens: overrides.maxTokens ?? 1800,
      costPer1kInputUsd: overrides.costPer1kInputUsd ?? 0.002,
      costPer1kOutputUsd: overrides.costPer1kOutputUsd ?? 0.008
    });
  }

  protected async dispatchHttpInference(prompt: string, options: B2BExecutionOptions) {
    const json = await this.postJson<OpenAiChatResponse>(
      this.config.endpointUrl,
      {
        'content-type': 'application/json',
        authorization: `Bearer ${this.config.apiKey ?? ''}`
      },
      {
        model: this.config.modelId,
        temperature: this.config.temperature,
        max_tokens: this.config.maxTokens,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: prompt }]
      },
      options,
      'OpenAI'
    );
    const rawText = String(json?.choices?.[0]?.message?.content ?? '');
    return {
      rawText,
      inputTokens: Number(json?.usage?.prompt_tokens ?? 0),
      outputTokens: Number(json?.usage?.completion_tokens ?? 0),
      confidenceScore: 0.91
    };
  }
}

export class DeepSeekB2BAdapter extends BaseB2BHttpProvider {
  public constructor(overrides: Partial<B2BProviderConfig> = {}) {
    super({
      vendor: 'DEEPSEEK',
      modelId: overrides.modelId ?? 'deepseek-reasoner',
      endpointUrl: overrides.endpointUrl ?? 'https://api.deepseek.com/chat/completions',
      apiKeySecretRef: overrides.apiKeySecretRef ?? 'VAULT_B2B_DEEPSEEK_API_KEY',
      apiKey: overrides.apiKey,
      enabled: overrides.enabled ?? true,
      temperature: overrides.temperature ?? 0.2,
      maxTokens: overrides.maxTokens ?? 1800,
      costPer1kInputUsd: overrides.costPer1kInputUsd ?? 0.00055,
      costPer1kOutputUsd: overrides.costPer1kOutputUsd ?? 0.00219
    });
  }

  protected async dispatchHttpInference(prompt: string, options: B2BExecutionOptions) {
    const json = await this.postJson<OpenAiChatResponse>(
      this.config.endpointUrl,
      {
        'content-type': 'application/json',
        authorization: `Bearer ${this.config.apiKey ?? ''}`
      },
      {
        model: this.config.modelId,
        max_tokens: this.config.maxTokens,
        messages: [{ role: 'user', content: prompt }]
      },
      options,
      'DeepSeek'
    );
    const rawText = String(json?.choices?.[0]?.message?.content ?? '');
    return {
      rawText,
      inputTokens: Number(json?.usage?.prompt_tokens ?? 0),
      outputTokens: Number(json?.usage?.completion_tokens ?? 0),
      confidenceScore: 0.89
    };
  }
}

export class VertexGeminiB2BAdapter extends BaseB2BHttpProvider {
  public constructor(overrides: Partial<B2BProviderConfig> = {}) {
    super({
      vendor: 'GOOGLE_VERTEX_GEMINI',
      modelId: overrides.modelId ?? 'gemini-2.5-pro',
      endpointUrl:
        overrides.endpointUrl ??
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent',
      apiKeySecretRef: overrides.apiKeySecretRef ?? 'VAULT_B2B_VERTEX_GEMINI_KEY',
      apiKey: overrides.apiKey,
      enabled: overrides.enabled ?? true,
      temperature: overrides.temperature ?? 0.2,
      maxTokens: overrides.maxTokens ?? 1800,
      costPer1kInputUsd: overrides.costPer1kInputUsd ?? 0.00125,
      costPer1kOutputUsd: overrides.costPer1kOutputUsd ?? 0.01
    });
  }

  protected async dispatchHttpInference(prompt: string, options: B2BExecutionOptions) {
    const json = await this.postJson<VertexGeminiResponse>(
      this.config.endpointUrl,
      {
        'content-type': 'application/json',
        'x-goog-api-key': this.config.apiKey ?? ''
      },
      {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: this.config.temperature,
          maxOutputTokens: this.config.maxTokens,
          responseMimeType: 'application/json'
        }
      },
      options,
      'Vertex/Gemini'
    );
    const rawText = String(json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
    return {
      rawText,
      inputTokens: Number(json?.usageMetadata?.promptTokenCount ?? 0),
      outputTokens: Number(json?.usageMetadata?.candidatesTokenCount ?? 0),
      confidenceScore: 0.9
    };
  }
}

export class B2BIntelligenceGateway {
  private readonly providers = new Map<B2BLlmVendor, IB2BIntelligenceProvider>();
  private activeVendor: B2BLlmVendor;

  public constructor(
    initialProviders: IB2BIntelligenceProvider[],
    defaultVendor: B2BLlmVendor = 'ANTHROPIC_CLAUDE'
  ) {
    initialProviders.forEach((provider) => {
      this.providers.set(provider.vendor, provider);
    });
    if (!this.providers.has(defaultVendor) && initialProviders.length > 0) {
      this.activeVendor = initialProviders[0].vendor;
    } else {
      this.activeVendor = defaultVendor;
    }
  }

  public registerProvider(provider: IB2BIntelligenceProvider): void {
    this.providers.set(provider.vendor, provider);
  }

  public setActiveVendor(vendor: B2BLlmVendor): void {
    if (!this.providers.has(vendor)) {
      throw new Error(`[B2BGateway] Proveedor no registrado: ${vendor}`);
    }
    this.activeVendor = vendor;
  }

  public getActiveVendor(): B2BLlmVendor {
    return this.activeVendor;
  }

  public listProviderCapabilities(): Array<{
    vendor: B2BLlmVendor;
    modelId: string;
    configured: boolean;
    enabled: boolean;
    costPer1kInputUsd: number;
    costPer1kOutputUsd: number;
  }> {
    return Array.from(this.providers.values()).map((provider) => ({
      vendor: provider.vendor,
      modelId: provider.config.modelId,
      configured: provider.isConfigured(),
      enabled: provider.config.enabled,
      costPer1kInputUsd: provider.config.costPer1kInputUsd,
      costPer1kOutputUsd: provider.config.costPer1kOutputUsd
    }));
  }

  public async execute<TOutput = Record<string, unknown>>(
    request: B2BInferenceRequest,
    vendorOverride?: B2BLlmVendor,
    options?: B2BExecutionOptions
  ): Promise<B2BInferenceResponse<TOutput>> {
    const targetVendor = vendorOverride ?? this.activeVendor;
    const provider = this.providers.get(targetVendor);
    if (!provider) {
      throw new Error(`[B2BGateway] No existe adaptador registrado para ${targetVendor}`);
    }
    return provider.executeTask<TOutput>(request, options);
  }

  public async runBenchmarkComparison<TOutput = Record<string, unknown>>(
    request: B2BInferenceRequest,
    vendors?: B2BLlmVendor[],
    options?: B2BExecutionOptions
  ): Promise<B2BBenchmarkComparisonResult<TOutput>> {
    const targetVendors = vendors && vendors.length > 0 ? vendors : Array.from(this.providers.keys());
    const results: Array<B2BInferenceResponse<TOutput>> = [];
    const errors: Array<{ vendor: B2BLlmVendor; message: string }> = [];

    await Promise.all(
      targetVendors.map(async (vendor) => {
        const provider = this.providers.get(vendor);
        if (!provider) {
          errors.push({ vendor, message: 'Proveedor no registrado' });
          return;
        }
        try {
          const response = await provider.executeTask<TOutput>(request, options);
          results.push(response);
        } catch (err) {
          errors.push({ vendor, message: err instanceof Error ? err.message : String(err) });
        }
      })
    );

    const byLatency = [...results].sort((a, b) => a.metrics.latencyMs - b.metrics.latencyMs);
    const byCost = [...results].sort((a, b) => a.metrics.estimatedCostUsd - b.metrics.estimatedCostUsd);
    const byConfidence = [...results].sort((a, b) => b.metrics.confidenceScore - a.metrics.confidenceScore);

    return {
      requestId: request.requestId,
      taskType: request.taskType,
      results,
      fastestVendor: byLatency[0]?.vendor ?? null,
      lowestCostVendor: byCost[0]?.vendor ?? null,
      highestConfidenceVendor: byConfidence[0]?.vendor ?? null,
      errors
    };
  }
}

export function createDefaultB2BGateway(
  overrides: Partial<Record<B2BLlmVendor, Partial<B2BProviderConfig>>> = {},
  defaultVendor: B2BLlmVendor = 'ANTHROPIC_CLAUDE'
): B2BIntelligenceGateway {
  return new B2BIntelligenceGateway(
    [
      new AnthropicClaudeB2BAdapter(overrides.ANTHROPIC_CLAUDE),
      new OpenAiGptB2BAdapter(overrides.OPENAI_GPT),
      new DeepSeekB2BAdapter(overrides.DEEPSEEK),
      new VertexGeminiB2BAdapter(overrides.GOOGLE_VERTEX_GEMINI)
    ],
    defaultVendor
  );
}
