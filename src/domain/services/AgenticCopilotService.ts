import {
  IEmbeddingProvider,
  ISqlClientSession,
  ISqlTransactionExecutor,
  PostgresAiPipelineService,
  toPgVectorLiteral,
} from './PostgresAiPipelineService';
import { scrubTechnicalTextPii } from './ZeroPiiPrivacyFunnel';

/**
 * ============================================================================
 * 🤖 AGENTIC COPILOT ORCHESTRATOR + SANDBOXED LIVE DB TOOLS + B2B LEAD CAPTURE
 * ============================================================================
 * Reemplaza Text-to-SQL abierto con herramientas tipadas de solo lectura
 * protegidas por `FORCE RLS` (tenant_id + site_id) y Semantic Cache.
 */

export type AgenticToolName =
  | 'get_site_compliance_kpis'
  | 'get_asset_technical_dossier'
  | 'get_predictive_log10_alerts'
  | 'search_hierarchical_rag'
  | 'match_prescriptive_b2b_solution'
  | 'prepare_b2b_quote_draft';

export interface TenantExecutionContext {
  orgId: string;
  tenantId: string;
  siteScope: string; // 'GLOBAL' o id_planta específico del JWT
  userEmail: string;
}

export interface AgenticStructuredResponse {
  summary_markdown: string;
  severity_badge: 'INFO' | 'BAJO' | 'MEDIO' | 'ALTO' | 'CRITICO';
  procedure_steps: string[];
  live_metrics_cards: Array<{
    label: string;
    value: string;
    status: 'OK' | 'WARNING' | 'FAIL' | 'CRITICAL';
  }>;
  citations: Array<{
    source_scope: 'TENANT_SOP' | 'GLOBAL_STANDARD' | 'VALIDATED_CAPA';
    priority_tier: 1 | 2 | 3;
    citation_ref: string;
    doc_title: string;
    excerpt_text: string;
    similitud_coseno: number;
    weighted_score: number;
  }>;
  tools_executed: AgenticToolName[];
  cache_hit: boolean;
  is_knowledge_gap: boolean;
  b2b_recommendation?: {
    id_solucion: string;
    titulo_prescriptivo: string;
    categoria: string;
    sku_o_servicio_ref?: string;
    match_score: number;
    cta_label: string;
  } | null;
}

/**
 * Declaraciones oficiales para Gemini `tools[0].functionDeclarations`
 */
export const GEMINI_SANDBOXED_TOOL_DECLARATIONS = [
  {
    name: 'get_site_compliance_kpis',
    description:
      'Obtiene KPIs en tiempo real de cumplimiento ANSI/ESD S20.20, estaciones vencidas y tickets CAPA abiertos de la planta activa.',
    parameters: {
      type: 'OBJECT',
      properties: {
        id_area: { type: 'STRING', description: 'Opcional: ID de área EPA específica.' },
        rango_dias: { type: 'INTEGER', enum: [7, 30, 90] },
      },
      required: ['rango_dias'],
    },
  },
  {
    name: 'get_asset_technical_dossier',
    description:
      'Consulta la ficha técnica, últimas lecturas científicas M*10^n (log10) y tickets CAPA de una estación ESD.',
    parameters: {
      type: 'OBJECT',
      properties: {
        id_activo: { type: 'STRING', description: 'Código del activo, ej. ESD-0042.' },
        incluir_ultimas_lecturas: { type: 'INTEGER', description: 'Máximo 10 lecturas.' },
      },
      required: ['id_activo'],
    },
  },
  {
    name: 'get_predictive_log10_alerts',
    description:
      'Lista estaciones cuya tendencia log10(Ohms) indica deriva riesgosa antes de cruzar los límites normativos.',
    parameters: {
      type: 'OBJECT',
      properties: {
        nivel_riesgo_min: {
          type: 'STRING',
          enum: ['OBSERVACION', 'ALTO_PREVENTIVO', 'CRITICO_INMINENTE'],
        },
        limit: { type: 'INTEGER' },
      },
    },
  },
  {
    name: 'search_hierarchical_rag',
    description:
      'Busca procedimientos con Reciprocal Rank Fusion priorizando SOP del cliente > Norma Global > CAPA validado.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING' },
        tipo_activo: { type: 'STRING' },
        top_k: { type: 'INTEGER' },
      },
      required: ['query'],
    },
  },
  {
    name: 'match_prescriptive_b2b_solution',
    description:
      'Cruza un síntoma técnico recurrente contra el catálogo B2B certificado para recomendar protocolo o suministro.',
    parameters: {
      type: 'OBJECT',
      properties: {
        sintoma_tecnico: { type: 'STRING' },
        tipo_activo: { type: 'STRING' },
      },
      required: ['sintoma_tecnico', 'tipo_activo'],
    },
  },
  {
    name: 'prepare_b2b_quote_draft',
    description:
      'Prepara un borrador de solicitud de cotización/asesoría técnica para confirmación explícita en UI.',
    parameters: {
      type: 'OBJECT',
      properties: {
        id_solucion: { type: 'STRING' },
        id_activo: { type: 'STRING' },
        id_ticket: { type: 'STRING' },
        resumen_necesidad: { type: 'STRING' },
      },
      required: ['id_solucion', 'resumen_necesidad'],
    },
  },
] as const;

/**
 * Schema JSON estricto para Gemini Structured Outputs (`responseSchema`).
 */
export const COPILOT_STRUCTURED_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary_markdown: { type: 'STRING' },
    severity_badge: {
      type: 'STRING',
      enum: ['INFO', 'BAJO', 'MEDIO', 'ALTO', 'CRITICO'],
    },
    procedure_steps: { type: 'ARRAY', items: { type: 'STRING' } },
    live_metrics_cards: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING' },
          value: { type: 'STRING' },
          status: { type: 'STRING', enum: ['OK', 'WARNING', 'FAIL', 'CRITICAL'] },
        },
        required: ['label', 'value', 'status'],
      },
    },
    is_knowledge_gap: { type: 'BOOLEAN' },
  },
  required: ['summary_markdown', 'severity_badge', 'procedure_steps', 'is_knowledge_gap'],
} as const;

export class AgenticCopilotService {
  constructor(
    private readonly db: ISqlTransactionExecutor,
    private readonly embedder: IEmbeddingProvider,
    private readonly ragService: PostgresAiPipelineService
  ) {}

  private async applySiteScope(tx: ISqlClientSession, siteScope: string): Promise<void> {
    await tx.query(`SELECT set_config('app.current_site_scope', $1, true)`, [
      siteScope || 'GLOBAL',
    ]);
  }

  /**
   * Consulta Semantic Cache exclusivo del Tenant + Site (solo respuestas RAG puras, nunca datos live).
   */
  public async lookupSemanticCache(
    ctx: TenantExecutionContext,
    promptText: string
  ): Promise<AgenticStructuredResponse | null> {
    const clean = scrubTechnicalTextPii(promptText, 400);
    const vec = await this.embedder.embedText768(clean);
    const vecLiteral = toPgVectorLiteral(vec);

    return this.db.withTenantTransaction(ctx.tenantId, async (tx) => {
      await this.applySiteScope(tx, ctx.siteScope);
      const res = await tx.query<{
        id_cache: string;
        structured_response: AgenticStructuredResponse;
      }>(
        `SELECT id_cache, structured_response
         FROM ai_semantic_cache
         WHERE expires_at > NOW()
           AND (1.0 - (prompt_embedding <=> $1::halfvec)) >= 0.96
         ORDER BY prompt_embedding <=> $1::halfvec ASC
         LIMIT 1`,
        [vecLiteral]
      );

      const hit = res.rows[0];
      if (!hit) return null;

      await tx.query(
        `UPDATE ai_semantic_cache SET hit_count = hit_count + 1 WHERE id_cache = $1`,
        [hit.id_cache]
      );
      return { ...hit.structured_response, cache_hit: true };
    });
  }

  /**
   * Ejecuta cualquiera de las 6 herramientas tipadas bajo transacción READ ONLY y FORCE RLS.
   */
  public async executeSandboxedTool(
    ctx: TenantExecutionContext,
    toolName: AgenticToolName,
    args: Record<string, unknown>
  ): Promise<unknown> {
    switch (toolName) {
      case 'get_site_compliance_kpis':
        return this.handleSiteComplianceKpis(ctx, args);
      case 'get_asset_technical_dossier':
        return this.handleAssetTechnicalDossier(ctx, args);
      case 'get_predictive_log10_alerts':
        return this.handlePredictiveLog10Alerts(ctx, args);
      case 'search_hierarchical_rag':
        return this.handleHierarchicalRag(ctx, args);
      case 'match_prescriptive_b2b_solution':
        return this.handlePrescriptiveB2BMatch(args);
      case 'prepare_b2b_quote_draft':
        return this.handlePrepareB2BQuoteDraft(ctx, args);
    }
  }

  private async handleSiteComplianceKpis(
    ctx: TenantExecutionContext,
    args: Record<string, unknown>
  ) {
    return this.db.withTenantTransaction(ctx.tenantId, async (tx) => {
      await this.applySiteScope(tx, ctx.siteScope);
      const rangoDias = [7, 30, 90].includes(Number(args.rango_dias))
        ? Number(args.rango_dias)
        : 30;
      const res = await tx.query(
        `SELECT
            COUNT(*)::int AS total_activos,
            COUNT(*) FILTER (WHERE estado = 'ACTIVO')::int AS activos_operativos,
            (SELECT COUNT(*)::int FROM db_tickets t
             WHERE t.estado_capa = 'ABIERTO'
               AND t.fecha_apertura >= NOW() - ($1 || ' days')::interval) AS tickets_capa_abiertos,
            (SELECT COUNT(*)::int FROM db_auditorias a
             WHERE a.dictamen_final = 'FALLA'
               AND a.fecha_auditoria >= NOW() - ($1 || ' days')::interval) AS auditorias_falla_rango
         FROM db_activos
         WHERE ($2::varchar IS NULL OR id_area = $2)`,
        [rangoDias, args.id_area ? String(args.id_area) : null]
      );
      return res.rows[0] || {};
    }, { readOnly: true });
  }

  private async handleAssetTechnicalDossier(
    ctx: TenantExecutionContext,
    args: Record<string, unknown>
  ) {
    return this.db.withTenantTransaction(ctx.tenantId, async (tx) => {
      await this.applySiteScope(tx, ctx.siteScope);
      const assetId = String(args.id_activo || '').trim();
      const maxReadings = Math.min(Math.max(Number(args.incluir_ultimas_lecturas || 5), 1), 10);

      const assetRes = await tx.query(
        `SELECT id_activo, id_area, id_planta, tipo_activo_categoria, descripcion, estado
         FROM db_activos WHERE id_activo = $1`,
        [assetId]
      );
      if (assetRes.rows.length === 0) return { found: false, id_activo: assetId };

      const readingsRes = await tx.query(
        `SELECT a.fecha_auditoria, r.id_pregunta, r.valor_crudo, r.valor_log10, r.resultado_evaluacion
         FROM db_respuestas r
         JOIN db_auditorias a ON a.id_auditoria = r.id_auditoria AND a.tenant_id = r.tenant_id
         WHERE a.id_activo = $1
         ORDER BY a.fecha_auditoria DESC
         LIMIT $2`,
        [assetId, maxReadings]
      );

      return {
        found: true,
        asset: assetRes.rows[0],
        ultimas_lecturas: readingsRes.rows,
      };
    }, { readOnly: true });
  }

  private async handlePredictiveLog10Alerts(
    ctx: TenantExecutionContext,
    args: Record<string, unknown>
  ) {
    return this.db.withTenantTransaction(ctx.tenantId, async (tx) => {
      await this.applySiteScope(tx, ctx.siteScope);
      const limit = Math.min(Math.max(Number(args.limit || 10), 1), 15);
      const minTier = String(args.nivel_riesgo_min || 'OBSERVACION');
      const res = await tx.query(
        `SELECT p.id_activo, act.descripcion, p.id_pregunta, p.ultima_lectura_log10,
                p.pendiente_log10_dia, p.dias_estimados_ttf, p.probabilidad_falla_30d, p.nivel_riesgo
         FROM db_predicciones_activos p
         JOIN db_activos act ON act.id_activo = p.id_activo AND act.tenant_id = p.tenant_id
         WHERE p.nivel_riesgo <> 'ESTABLE'
           AND ($1 = 'OBSERVACION'
                OR ($1 = 'ALTO_PREVENTIVO' AND p.nivel_riesgo IN ('ALTO_PREVENTIVO', 'CRITICO_INMINENTE'))
                OR ($1 = 'CRITICO_INMINENTE' AND p.nivel_riesgo = 'CRITICO_INMINENTE'))
         ORDER BY p.dias_estimados_ttf ASC NULLS LAST
         LIMIT $2`,
        [minTier, limit]
      );
      return { alertas: res.rows };
    }, { readOnly: true });
  }

  private async handleHierarchicalRag(
    ctx: TenantExecutionContext,
    args: Record<string, unknown>
  ) {
    return this.ragService.queryHierarchicalRag(ctx.tenantId, {
      pregunta: String(args.query || ''),
      tipo_activo: args.tipo_activo ? String(args.tipo_activo) : undefined,
      limit: Math.min(Math.max(Number(args.top_k || 5), 1), 6),
    });
  }

  private async handlePrescriptiveB2BMatch(args: Record<string, unknown>) {
    const cleanSymptom = scrubTechnicalTextPii(String(args.sintoma_tecnico || ''), 350);
    const vec = await this.embedder.embedText768(cleanSymptom);
    const vecLiteral = toPgVectorLiteral(vec);
    const tipoActivo = String(args.tipo_activo || '').trim();

    return this.db.withPlatformGovernanceSession(async (tx) => {
      const res = await tx.query(
        `SELECT id_solucion, titulo_prescriptivo, categoria, sku_o_servicio_ref,
                accion_cta_json->>'label' AS cta_label,
                ROUND((1.0 - (trigger_embedding <=> $1::halfvec))::numeric, 4)::double precision AS match_score
         FROM saas_catalog.catalogo_soluciones_b2b
         WHERE activo = TRUE
           AND (trigger_rules_json->>'tipo_activo' IS NULL OR trigger_rules_json->>'tipo_activo' = $2)
           AND (1.0 - (trigger_embedding <=> $1::halfvec)) >= similitud_minima::double precision
         ORDER BY match_score DESC, prioridad_ranking ASC
         LIMIT 1`,
        [vecLiteral, tipoActivo]
      );
      const match = res.rows[0];
      return match ? { matched: true, solucion: match } : { matched: false, solucion: null };
    });
  }

  private handlePrepareB2BQuoteDraft(
    ctx: TenantExecutionContext,
    args: Record<string, unknown>
  ) {
    return {
      requires_user_click: true,
      draft_payload: {
        id_solucion: String(args.id_solucion || ''),
        id_planta: ctx.siteScope,
        id_activo_origen: args.id_activo ? String(args.id_activo) : undefined,
        id_ticket_origen: args.id_ticket ? String(args.id_ticket) : undefined,
        resumen_necesidad: scrubTechnicalTextPii(String(args.resumen_necesidad || ''), 300),
      },
    };
  }

  /**
   * CRUD Autogestionable B2B (Control Plane): al guardar/editar genera automáticamente
   * el `trigger_embedding HALFVEC(768)` para cruce semántico instantáneo.
   */
  public async upsertB2BSolutionWithEmbedding(input: {
    id_solucion: string;
    categoria: string;
    titulo_prescriptivo: string;
    resumen_tecnico?: string;
    mensaje_plantilla: string;
    sku_o_servicio_ref?: string;
    precio_referencia_usd?: number | null;
    accion_cta_json: Record<string, any>;
    trigger_rules_json: Record<string, any>;
    trigger_pattern_text: string;
    similitud_minima: number;
    prioridad_ranking: number;
    activo: boolean;
  }): Promise<{ id_solucion: string }> {
    const semanticText = [
      input.titulo_prescriptivo,
      input.categoria,
      input.trigger_pattern_text,
      input.trigger_rules_json?.tipo_activo || '',
    ]
      .filter(Boolean)
      .join(' | ');

    const vec = await this.embedder.embedText768(semanticText);
    const vecLiteral = toPgVectorLiteral(vec);

    await this.db.withPlatformGovernanceSession((tx) =>
      tx.query(
        `INSERT INTO saas_catalog.catalogo_soluciones_b2b (
            id_solucion, categoria, titulo_prescriptivo, resumen_tecnico,
            mensaje_plantilla, sku_o_servicio_ref, precio_referencia_usd,
            accion_cta_json, trigger_rules_json, trigger_pattern_text,
            trigger_embedding, embedding_content_hash, similitud_minima,
            prioridad_ranking, activo, updated_at
         ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10,
            $11::halfvec, encode(digest($10, 'sha256'), 'hex'), $12, $13, $14, NOW()
         )
         ON CONFLICT (id_solucion) DO UPDATE SET
            categoria = EXCLUDED.categoria,
            titulo_prescriptivo = EXCLUDED.titulo_prescriptivo,
            resumen_tecnico = EXCLUDED.resumen_tecnico,
            mensaje_plantilla = EXCLUDED.mensaje_plantilla,
            sku_o_servicio_ref = EXCLUDED.sku_o_servicio_ref,
            precio_referencia_usd = EXCLUDED.precio_referencia_usd,
            accion_cta_json = EXCLUDED.accion_cta_json,
            trigger_rules_json = EXCLUDED.trigger_rules_json,
            trigger_pattern_text = EXCLUDED.trigger_pattern_text,
            trigger_embedding = EXCLUDED.trigger_embedding,
            embedding_content_hash = EXCLUDED.embedding_content_hash,
            similitud_minima = EXCLUDED.similitud_minima,
            prioridad_ranking = EXCLUDED.prioridad_ranking,
            activo = EXCLUDED.activo,
            updated_at = NOW()`,
        [
          input.id_solucion,
          input.categoria,
          input.titulo_prescriptivo,
          input.resumen_tecnico || null,
          input.mensaje_plantilla,
          input.sku_o_servicio_ref || null,
          input.precio_referencia_usd ?? null,
          JSON.stringify(input.accion_cta_json || {}),
          JSON.stringify(input.trigger_rules_json || {}),
          input.trigger_pattern_text,
          vecLiteral,
          input.similitud_minima,
          input.prioridad_ranking,
          input.activo,
        ]
      )
    );

    return { id_solucion: input.id_solucion };
  }

  /**
   * Lead Capture In-App: registra solicitud enriquecida en `saas_control.solicitudes_comerciales_b2b`
   * respetando el aislamiento de tenant y site.
   */
  public async captureB2BCommercialLead(
    ctx: TenantExecutionContext,
    payload: {
      id_solucion: string;
      origen_disparo: 'COPILOTO_IA' | 'TICKET_CAPA' | 'DASHBOARD_ALERT';
      id_activo_origen?: string;
      id_ticket_origen?: string;
      notas_usuario?: string;
      contexto_tecnico_json: Record<string, any>;
      idempotency_key?: string;
    }
  ): Promise<{ id_solicitud: string }> {
    const year = new Date().getUTCFullYear();
    let suffix: string;
    if (payload.idempotency_key && payload.idempotency_key.trim().length > 0) {
      const digest = await globalThis.crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(`${ctx.tenantId}:${payload.id_solucion}:${payload.idempotency_key.trim()}`)
      );
      suffix = Array.from(new Uint8Array(digest).slice(0, 6))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
    } else {
      suffix = globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
    }
    const idSolicitud = `LEAD-${year}-${suffix}`;

    await this.db.withTenantTransaction(ctx.tenantId, async (tx) => {
      await this.applySiteScope(tx, ctx.siteScope);
      await tx.query(
        `INSERT INTO saas_control.solicitudes_comerciales_b2b (
            id_solicitud, org_id, tenant_id, id_planta, id_solucion,
            origen_disparo, solicitante_email, id_activo_origen,
            id_ticket_origen, contexto_tecnico_json, notas_usuario, estado_crm
         ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, 'NUEVA'
         )
         ON CONFLICT (id_solicitud) DO NOTHING`,
        [
          idSolicitud,
          ctx.orgId,
          ctx.tenantId,
          ctx.siteScope,
          payload.id_solucion,
          payload.origen_disparo,
          ctx.userEmail,
          payload.id_activo_origen || null,
          payload.id_ticket_origen || null,
          JSON.stringify(payload.contexto_tecnico_json || {}),
          payload.notas_usuario || null,
        ]
      );
    });

    return { id_solicitud: idSolicitud };
  }
}
