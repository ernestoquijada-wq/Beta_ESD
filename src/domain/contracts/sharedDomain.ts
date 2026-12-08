/**
 * ============================================================================
 * 🏛️ CANONICAL SHARED DOMAIN CONTRACTS (SINGLE SOURCE OF TRUTH)
 * ============================================================================
 * Fuente única de verdad compartida entre `src/` (servicios de dominio,
 * auth, repositorios backend/cloud) y `frontend-react/src/` (UI React,
 * adaptadores y contratos). Elimina duplicación estructural (Laziness Protocol)
 * y erradica tipos `any` en las fronteras del sistema (Type System Discipline).
 */

/* --------------------------------------------------------------------------
 * 1. IDENTIDAD, RBAC Y PLANOS DE TENANCY (CONTROL PLANE vs TENANT PLANE)
 * -------------------------------------------------------------------------- */

export type PlaneScope = 'CONTROL' | 'TENANT';

export type CanonicalControlPlaneRole =
  | 'SAAS_OWNER'
  | 'SAAS_CORPORATE_DIRECTOR'
  | 'SAAS_SALES_B2B'
  | 'SAAS_MARKETING_GROWTH'
  | 'SAAS_SUPPORT_L1'
  | 'SAAS_SUPPORT_L2'
  | 'SAAS_PRODUCT_ANALYST';

/** Incluye alias retrocompatibles (`SAAS_CS_ANALYST` -> `SAAS_PRODUCT_ANALYST`, `SAAS_SUPPORT` -> `SAAS_SUPPORT_L1`, `SAAS_OPS` -> `SAAS_SUPPORT_L2`, `SAAS_MARKETING` -> `SAAS_MARKETING_GROWTH`) */
export type ControlPlaneRole =
  | CanonicalControlPlaneRole
  | 'SAAS_CS_ANALYST'
  | 'SAAS_SUPPORT'
  | 'SAAS_OPS'
  | 'SAAS_MARKETING';

export type TenantModuleConfigRole =
  | 'ADMIN_SSO_TI'
  | 'ADMIN_REPORTES'
  | 'ADMIN_CALIDAD'
  | 'ADMIN_PLANTA'
  | 'AUDITOR_EXTERNO';

export type TenantPlaneRole =
  | 'CLIENT_ADMIN'
  | 'ADMIN'
  | 'SUPERVISOR'
  | 'TECNICO_CAPA'
  | 'AUDITOR'
  | TenantModuleConfigRole;

export type CorporateRole = ControlPlaneRole | TenantPlaneRole;

export type ModuleId =
  | 'dashboard'
  | 'kiosco'
  | 'estructura'
  | 'calidad'
  | 'sops'
  | 'capa'
  | 'datahub'
  | 'admin'
  | 'billing'
  | 'soporte'
  | 'copiloto_ia'
  | 'control_plane';

export type IdentityProviderType =
  | 'MICROSOFT_ENTRA_OIDC'
  | 'MICROSOFT_ENTRA_SAML'
  | 'GOOGLE_WORKSPACE_OIDC'
  | 'OKTA_SAML'
  | 'AWS_COGNITO_SAML';

export interface CorporateJwtClaims {
  iss: string;
  sub: string;
  email?: string;
  aud: string;
  idp: IdentityProviderType;
  auth_protocol: 'OIDC_PKCE' | 'SAML_2_0';
  federated_domain: string;
  'custom:plane'?: PlaneScope;
  'custom:org_id'?: string;
  'custom:tenant_id': string;
  'custom:rol_asignado': CorporateRole;
  'custom:id_planta': string;
  'custom:allowed_sites'?: string[];
  'custom:entitlements_ver'?: string;
  'custom:modulos_permitidos': ModuleId[];
  'custom:permisos': string[];
  iat: number;
  exp: number;
  jti: string;
}

export interface CorporateUserSession {
  success: boolean;
  email: string;
  employee_number?: string | null;
  auth_method?: EmployeeAuthMethod;
  rol: CorporateRole;
  plane?: PlaneScope;
  org_id?: string;
  tenant_id: string;
  id_cliente: string;
  id_planta: string;
  allowed_sites?: string[];
  modulos_permitidos: ModuleId[];
  permisos: string[];
  jwt_token: string;
  jwt_claims: CorporateJwtClaims;
  sso_federation: {
    provider_id: IdentityProviderType;
    protocol: string;
    domain: string;
    issuer: string;
  };
}

/**
 * Identidad canónica de sesión en `AuthService` (unificada con `CorporateRole` y `PlaneScope`).
 */
export interface UserPrincipal {
  email: string;
  rol: CorporateRole;
  plane?: PlaneScope;
  org_id?: string;
  id_cliente: string;
  id_planta: string;
  modulos_permitidos: ReadonlyArray<ModuleId | string>;
  jwtToken?: string;
  ssoProvider?: IdentityProviderType | string;
}

export interface JwtVerificationResult {
  valid: boolean;
  reason?: string;
  claims?: CorporateJwtClaims;
}

/* --------------------------------------------------------------------------
 * 2. FEATURE FLAGS, ETL DATAHUB & EXPORTACIÓN SEGMENTADA
 * -------------------------------------------------------------------------- */

export interface ModuleFeatureFlag {
  enabled: boolean;
  locked_core?: boolean;
  label: string;
  description: string;
  sub_features?: Record<string, boolean>;
}

export interface TenantFeatureFlagsConfig {
  schema_version: 'saas-tenant-config-v3';
  modules: Partial<Record<ModuleId, ModuleFeatureFlag>> &
    Record<string, ModuleFeatureFlag | undefined>;
}

export interface EtlColumnMapping {
  key: string;
  label: string;
  alias: string;
  enabled: boolean;
}

export type EtlCellValue = string | number | boolean | null;

export interface SavedEtlProfile {
  profile_id: string;
  profile_name: string;
  button_label: string;
  icon: string;
  quick_action_targets: ModuleId[];
  active_dataset: string;
  output_destination: 'GOOGLE_SHEET' | 'CSV_DOWNLOAD' | 'JSON_DOWNLOAD';
  csv_delimiter: ',' | ';' | '\t';
  scientific_format: 'SCIENTIFIC_E' | 'DECIMAL_NUMBER' | 'HUMAN_POW' | 'SPLIT_MANTISSA_EXP';
  null_placeholder: string;
  date_format: 'ISO_LOCAL' | 'DATE_ONLY' | 'LATAM';
  report_prefix: string;
  filters: {
    period: 'TODO' | 'HOY' | '7D' | '30D' | 'MES' | 'RANGO';
    id_planta: string;
    dictamen: 'TODOS' | 'SOLO_CUMPLE' | 'SOLO_FALLAS';
    date_from: string;
    date_to: string;
  };
  joins: {
    include_asset_metadata: boolean;
    include_capa_summary: boolean;
    include_evaluation_result: boolean;
  };
  base_columns: EtlColumnMapping[];
  selected_question_ids: string[];
  auto_include_all_questions: boolean;
}

export interface EtlPreviewResponse {
  success: boolean;
  headers: string[];
  rows: EtlCellValue[][];
  totalRows: number;
  totalCols: number;
  error?: string;
}

export interface EtlExecutionResult {
  success: boolean;
  destination: 'GOOGLE_SHEET' | 'CSV_DOWNLOAD' | 'JSON_DOWNLOAD';
  url?: string;
  csvContent?: string;
  jsonContent?: string;
  fileName: string;
  rowsExported: number;
  columnsExported: number;
  error?: string;
}

export type ParetoSliceKey = 'ESTACION' | 'PLANTA' | 'TURNO' | 'CICLO';
export type HeatmapModeKey = 'ZONA_FECHA' | 'ZONA_TURNO' | 'PLANTA_TURNO';
export type InspectionExecutionMode = 'AUDITORIA' | 'VERIFICACION';
export type ReportExportFormat = 'PDF' | 'XLSX';

export type ReportExportTimeScope =
  | 'LAST_30_DAYS'
  | 'LAST_90_DAYS'
  | 'LAST_10_AUDITS'
  | 'LAST_12_MONTHS'
  | 'ALL_HISTORY';

export interface ReportExportSections {
  general_info: boolean;
  technical_readings: boolean;
  capa_resolutions: boolean;
}

export interface ReportExportPolicy {
  default_format: ReportExportFormat;
  time_scope: ReportExportTimeScope;
  max_records_per_section: number;
  allow_user_override_in_drawer: boolean;
  include_compliance_kpi_header: boolean;
  sections: ReportExportSections;
}

export interface SegmentedStationExportRequest {
  id_activo: string;
  format: ReportExportFormat;
  override?: {
    time_scope: ReportExportTimeScope;
    sections: ReportExportSections;
  };
}

/* --------------------------------------------------------------------------
 * 3. NÚCLEO HÍBRIDO IA (RAG V2, RCA, DERIVA LOG10, AGENTIC COPILOT & B2B)
 * -------------------------------------------------------------------------- */

export type RagSourceScope =
  | 'TENANT_SOP'
  | 'GLOBAL_STANDARD'
  | 'VALIDATED_CAPA'
  | 'CURATED_INDUSTRY_BP';

export type RagAuthorityTier = 1 | 2 | 3 | 4;

export interface RagCitationChunk {
  source_scope: RagSourceScope;
  priority_tier: RagAuthorityTier;
  source_label?: string;
  citation_ref: string;
  doc_title: string;
  excerpt_text: string;
  similitud_coseno: number;
  weighted_score: number;
}

export type SopDocumentFormat = 'PDF' | 'DOCX' | 'MARKDOWN' | 'TEXT';

export interface SopDocumentDto {
  id_sop_doc: string;
  tenant_id: string;
  id_planta?: string | null;
  codigo_documento: string;
  titulo: string;
  version_doc: string;
  formato_archivo: SopDocumentFormat;
  tipo_activo_target?: string | null;
  storage_uri: string;
  content_sha256: string;
  estado_indexacion: 'PENDING' | 'INDEXING' | 'READY' | 'FAILED' | 'ARCHIVED';
  estado_documento?: 'BORRADOR' | 'EN_REVISION' | 'APROBADO' | 'OBSOLETO';
  total_chunks: number;
  vigente_desde: string;
  vigente_hasta?: string | null;
  aprobado_por?: string | null;
  aprobado_at?: string | null;
  subido_por: string;
  updated_at: string;
  chunks_preview?: Array<{
    section_ref: string;
    chunk_text: string;
  }>;
}

export interface SopDocumentUploadPayload {
  codigo_documento: string;
  titulo: string;
  version_doc: string;
  formato_archivo: SopDocumentFormat;
  tipo_activo_target?: string | null;
  id_planta?: string | null;
  estado_documento?: 'BORRADOR' | 'EN_REVISION' | 'APROBADO' | 'OBSOLETO';
  vigente_hasta?: string | null;
  raw_text: string;
  file_name?: string;
}

export interface SopChunkRecord {
  id_chunk: string;
  tenant_id: string;
  id_planta: string | null;
  source_doc_id: string;
  doc_title: string;
  section_ref: string;
  tipo_activo_aplicable: string | null;
  chunk_text: string;
  content_hash: string;
  embedding_768: number[];
}

export interface ZeroPiiKnowledgeGapSignal {
  signal_id: string;
  periodo_semana: string;
  tipo_senal: 'KNOWLEDGE_GAP';
  motor_comercial: 'CONSULTING_SERVICES';
  tipo_activo: string;
  etiqueta_canonica: string;
  blind_tenant_hmac: string;
  has_tenant_sop: false;
  max_similarity: number;
  recorded_at_utc: string;
}

export interface CopilotChatTurn {
  role: 'user' | 'model' | 'ai';
  text: string;
}

export interface CopilotRagQueryRequest {
  pregunta: string;
  modulo_contexto: ModuleId | string;
  id_activo?: string;
  tipo_activo?: string;
  history?: CopilotChatTurn[];
}

export interface CopilotRagQueryResponse {
  success: boolean;
  respuesta: string;
  citations: RagCitationChunk[];
  max_similarity: number;
  is_knowledge_gap: boolean;
  knowledge_gap_logged?: boolean;
  tags?: string;
  sentimiento?: string;
  error?: string;
}

export interface KnowledgeChunkInput {
  source_doc_id: string;
  doc_title: string;
  section_ref: string;
  norma_referencia?: string;
  tipo_activo_aplicable?: string;
  chunk_text: string;
}

export interface CapaRcaSuggestionRequest {
  id_ticket?: string;
  id_activo?: string;
  tipo_activo_snapshot?: string;
  sintoma_notas: string;
  limit?: number;
}

export interface CapaRcaSuggestion {
  id_ticket: string;
  id_activo: string;
  tipo_activo_snapshot: string;
  causa_raiz: string;
  acciones_correctivas: string;
  medicion_cierre_log10?: number | null;
  similitud_coseno: number;
  score_hibrido: number;
  fecha_cierre?: string;
}

export type PredictiveRiskLevel =
  | 'ESTABLE'
  | 'OBSERVACION'
  | 'ALTO_PREVENTIVO'
  | 'CRITICO_INMINENTE';

/** Alias canónico usado por `ZeroPiiPrivacyFunnel.ts` */
export type PredictiveRiskTier = PredictiveRiskLevel;

export interface PredictiveAssetRisk {
  id_activo: string;
  descripcion?: string;
  id_area?: string;
  id_pregunta: string;
  muestras_analizadas: number;
  ultima_lectura_log10: number;
  umbral_min_log10: number | null;
  umbral_max_log10: number | null;
  pendiente_log10_dia: number;
  dias_estimados_ttf: number | null;
  probabilidad_falla_30d: number;
  nivel_riesgo: PredictiveRiskLevel;
  calculado_en: string;
}

export type PrescriptiveCategory =
  | 'PROTOCOLO_LIMPIEZA'
  | 'CONSUMIBLE_CERTIFICADO'
  | 'SERVICIO_CALIBRACION'
  | 'CAPACITACION_SOP'
  | 'UPGRADE_EQUIPO';

export type PrescriptiveRecommendationStatus =
  | 'ACTIVA'
  | 'VISTA'
  | 'SOLICITADA'
  | 'DESCARTADA';

export interface PrescriptiveRecommendation {
  id_recomendacion: string;
  id_solucion: string;
  categoria: PrescriptiveCategory;
  titulo_prescriptivo: string;
  mensaje_renderizado: string;
  sku_o_servicio_ref?: string;
  cta_label: string;
  id_area?: string | null;
  estado_ux: PrescriptiveRecommendationStatus;
  contexto_disparo_json: {
    tipo_activo?: string;
    conteo_fallas_30d?: number;
    similitud_semantica?: number | null;
    tickets_origen?: string[];
  };
  created_at: string;
}

export type TelemetrySignalType =
  | 'CAPA_CLUSTER'
  | 'PREDICTIVE_DRIFT'
  | 'KNOWLEDGE_GAP'
  | 'ASSET_LOST_TRIAJE'
  | 'COMPONENT_WEAR_SPIKE';

export type CommercialEngineType = 'HARDWARE_PRODUCTS' | 'CONSULTING_SERVICES';

export interface GlobalPainTelemetryCluster {
  id_registro: string;
  periodo_semana: string;
  region_macro: string;
  industria_vertical: string;
  tipo_senal: TelemetrySignalType;
  motor_comercial?: CommercialEngineType;
  tipo_activo: string;
  norma_referencia: string;
  cluster_hash: string;
  etiqueta_canonica: string;
  frecuencia_eventos: number;
  conteo_clientes_unicos: number;
  metricas_json: {
    avg_log10_falla?: number;
    mttr_horas_avg?: number;
    max_rag_score?: number;
    solucion_b2b_sugerida?: string;
    componente_afectado?: string;
  };
}

export interface B2BSolutionActionCta {
  tipo: string;
  label: string;
  url?: string;
}

export interface B2BSolutionTriggerRules {
  tipo_activo?: string;
  min_fallas_30d?: number;
  min_drift_log10?: number;
}

export interface B2BSolutionCatalogItem {
  id_solucion: string;
  categoria: PrescriptiveCategory;
  titulo_prescriptivo: string;
  resumen_tecnico?: string;
  mensaje_plantilla: string;
  sku_o_servicio_ref?: string;
  precio_referencia_usd?: number | null;
  accion_cta_json: B2BSolutionActionCta;
  trigger_rules_json: B2BSolutionTriggerRules;
  trigger_pattern_text: string;
  similitud_minima: number;
  prioridad_ranking: number;
  activo: boolean;
}

export type AgenticToolName =
  | 'get_site_compliance_kpis'
  | 'get_asset_technical_dossier'
  | 'get_predictive_log10_alerts'
  | 'search_hierarchical_rag'
  | 'match_prescriptive_b2b_solution'
  | 'prepare_b2b_quote_draft';

export type AgenticSeverityBadge = 'INFO' | 'BAJO' | 'MEDIO' | 'ALTO' | 'CRITICO';

export interface AgenticLiveMetricCard {
  label: string;
  value: string;
  status: 'OK' | 'WARNING' | 'FAIL' | 'CRITICAL';
}

export interface AgenticB2BRecommendation {
  id_solucion: string;
  titulo_prescriptivo: string;
  categoria: PrescriptiveCategory;
  sku_o_servicio_ref?: string;
  match_score: number;
  cta_label: string;
}

export type CopilotNavigationActionKind = 'NAVIGATE' | 'OPEN_ASSET' | 'OPEN_TICKET' | 'START_AUDIT';

export interface CopilotNavigationActionDto {
  id: string;
  label: string;
  target_module: ModuleId;
  target_subtab?: string;
  target_entity_id?: string;
  action_kind: CopilotNavigationActionKind;
}

export type CopilotRoutingTier =
  | 'FAST_TIER'
  | 'REASONING_TIER'
  | 'SEMANTIC_CACHE'
  | 'LOCAL_ENGINE'
  | 'BYOM';

export type AiQuotaBillingMode =
  | 'MANAGED_INCLUDED'
  | 'TOPUP_PACK'
  | 'BYOM_UNLIMITED'
  | 'LOCAL_FALLBACK';

export interface CopilotQuotaSnapshotDto {
  used_queries: number;
  max_queries: number;
  topup_remaining: number;
  pct: number;
  billing_mode: AiQuotaBillingMode;
  alert_level: 'OK' | 'WARNING_80' | 'LIMIT_100';
}

export type CommercialAiSignalCategory =
  | 'CALIBRATION_NEED'
  | 'CONSUMABLE_SPIKE'
  | 'QUOTA_EXPANSION'
  | 'MODULE_UPSELL'
  | 'CONSULTING_AUDIT_GAP';

export interface CommercialAiSignalDto {
  signal_id: string;
  tenant_id: string;
  tenant_name: string;
  plan_codigo: string;
  pod_code?: string;
  category: CommercialAiSignalCategory;
  category_label: string;
  urgency: 'ALTA' | 'MEDIA' | 'BAJA';
  recommended_sku: string;
  structured_summary: string;
  occurrences: number;
  status: 'NEW' | 'QUOTED' | 'SENT_TO_SUPPORT' | 'ACTIVATED' | 'DISMISSED';
  linked_quote_order_id?: string | null;
  linked_activation_order_id?: string | null;
  created_at: string;
  updated_at: string;
}

export type AiQuotaOrderActionType =
  | 'TOPUP_500'
  | 'TOPUP_2500'
  | 'UPGRADE_PLAN'
  | 'CUSTOM_QUOTA_OVERRIDE';

export type AiQuotaActivationOrderStatus =
  | 'PENDING_SUPPORT'
  | 'ESCALATED_MASTER'
  | 'APPLIED'
  | 'REJECTED';

export interface AiQuotaActivationOrderDto {
  order_id: string;
  tenant_id: string;
  tenant_name: string;
  pod_code: string;
  source_signal_id?: string | null;
  source_quote_order_id?: string | null;
  requested_action: AiQuotaOrderActionType;
  action_label: string;
  topup_queries_delta?: number;
  target_plan_codigo?: string | null;
  custom_quota_value?: number | null;
  is_catalog_exception: boolean;
  commercial_notes: string;
  requested_by_email: string;
  requested_by_name: string;
  status: AiQuotaActivationOrderStatus;
  resolved_by_email?: string | null;
  resolution_notes?: string | null;
  created_at: string;
  updated_at: string;
  applied_at?: string | null;
}

export interface AiPlanQuotaDefaultsDto {
  STARTER_EPA: number;
  PRO_MULTI_SITE: number;
  ENTERPRISE_AI: number;
  updated_at?: string;
  updated_by?: string;
  last_reason?: string;
}

export interface AiActivationNotificationDto {
  id: string;
  audience: 'SALES' | 'TENANT' | 'SUPPORT' | 'MASTER';
  tenant_id: string;
  tenant_name?: string;
  order_id?: string | null;
  message: string;
  created_at: string;
}

export interface AiFinOpsTenantRowDto {
  tenant_id: string;
  tenant_name: string;
  pod_code: string;
  plan_codigo: string;
  base_quota: number;
  custom_quota: number | null;
  custom_quota_reason: string | null;
  topup_balance: number;
  total_quota: number;
  used_queries: number;
  pct: number;
  billing_mode: AiQuotaBillingMode;
  alert_level: 'OK' | 'WARNING_80' | 'LIMIT_100';
  byom_enabled: boolean;
  cache_hits_month: number;
  estimated_cost_usd: number;
  estimated_savings_usd: number;
  plan_mrr_usd: number;
  ai_margin_pct: number;
}

export interface CommercialAiRadarWorkspaceResponse {
  success: boolean;
  signals: CommercialAiSignalDto[];
  activation_orders: AiQuotaActivationOrderDto[];
  sales_notifications: AiActivationNotificationDto[];
  tenants_catalog: Array<{ tenant_id: string; tenant_name: string; plan_codigo: string; pod_code: string }>;
  summary: {
    total_signals: number;
    high_urgency: number;
    calibration_count: number;
    consumable_count: number;
    quota_count: number;
    module_count: number;
    consulting_count: number;
    orders_pending: number;
    orders_applied: number;
  };
  error?: string;
}

export interface SupportActivationQueueResponse {
  success: boolean;
  orders: AiQuotaActivationOrderDto[];
  can_approve_master_exceptions: boolean;
  summary: {
    pending_support: number;
    escalated_master: number;
    applied: number;
    rejected: number;
  };
  error?: string;
}

export interface AiFinOpsOverviewResponse {
  success: boolean;
  month_key: string;
  can_manage_quotas: boolean;
  can_view_cost_margins: boolean;
  plan_defaults: AiPlanQuotaDefaultsDto;
  summary: {
    total_queries_month: number;
    total_cache_hits_month: number;
    cache_savings_pct: number;
    byom_tenants_count: number;
    alert_80_count: number;
    limit_100_count: number;
    estimated_ai_cost_usd: number;
    estimated_cache_savings_usd: number;
    pending_master_escalations: number;
  };
  tenants: AiFinOpsTenantRowDto[];
  pending_escalations: AiQuotaActivationOrderDto[];
  recent_notifications: AiActivationNotificationDto[];
  error?: string;
}

export interface CreateAiQuotaActivationOrderPayload {
  tenant_id: string;
  source_signal_id?: string | null;
  source_quote_order_id?: string | null;
  requested_action: AiQuotaOrderActionType;
  target_plan_codigo?: string | null;
  custom_quota_value?: number | null;
  commercial_notes: string;
}

export interface ResolveAiQuotaActivationOrderPayload {
  order_id: string;
  decision: 'APPROVE_APPLY' | 'ESCALATE_TO_MASTER' | 'REJECT';
  resolution_notes?: string;
}

export interface SetTenantCustomAiQuotaPayload {
  tenant_id: string;
  custom_quota: number | null;
  reason: string;
  topup_delta?: number;
}

export interface AgenticStructuredResponse {
  summary_markdown: string;
  severity_badge: AgenticSeverityBadge;
  procedure_steps: string[];
  live_metrics_cards: AgenticLiveMetricCard[];
  citations: RagCitationChunk[];
  tools_executed: AgenticToolName[];
  cache_hit: boolean;
  is_knowledge_gap: boolean;
  b2b_recommendation?: AgenticB2BRecommendation | null;
  suggested_actions?: CopilotNavigationActionDto[];
  routing_tier?: CopilotRoutingTier;
  quota_snapshot?: CopilotQuotaSnapshotDto;
  commercial_signal_emitted?: {
    signal_id: string;
    category: CommercialAiSignalCategory;
    urgency: 'ALTA' | 'MEDIA' | 'BAJA';
  } | null;
}

export interface CopilotStructuredResponse extends AgenticStructuredResponse {
  success: boolean;
  model_used?: string;
  tags?: string;
  sentimiento?: string;
  grounding_assets?: string[];
  error?: string;
}

/* --------------------------------------------------------------------------
 * 4. CONTROL PLANE, BILLING, SSO, BYOS & LEAD CAPTURE B2B
 * -------------------------------------------------------------------------- */

export type SupportedCurrency = 'USD' | 'MXN' | 'EUR';
export type BillingCycle = 'MONTHLY' | 'ANNUAL';
export type SubscriptionStatus = 'TRIAL' | 'ACTIVO' | 'PAST_DUE' | 'SUSPENDIDO' | 'CANCELADO';

export interface TenantEntitlements {
  tenant_id: string;
  org_id?: string;
  plan_codigo: string;
  plan_nombre?: string;
  estado_suscripcion: SubscriptionStatus;
  currency_code?: SupportedCurrency;
  billing_cycle?: BillingCycle;
  amount_minor_units?: number;
  trial_ends_at?: string | null;
  current_period_end?: string | null;
  payment_brand?: string | null;
  payment_last4?: string | null;
  billing_email?: string;
  read_only_mode?: boolean;
  modules_entitled: Record<string, boolean>;
  ai_monthly_quota: number;
}

export interface CommercialPlanTier {
  plan_codigo: string;
  nombre_comercial: string;
  descripcion: string;
  trial_days: number;
  prices_monthly: Record<SupportedCurrency, number>;
  annual_discount_pct: number;
  max_sites: number;
  max_users: number;
  ai_monthly_quota: number;
  recommended?: boolean;
  modules_entitled: Record<string, boolean>;
}

export interface ClickwrapLegalConsent {
  terms_version: string;
  privacy_version: string;
  dpa_version: string;
  accepted_terms: boolean;
  accepted_privacy: boolean;
  accepted_dpa: boolean;
}

export interface ClickwrapLegalProof extends ClickwrapLegalConsent {
  id_acceptance: string;
  org_id: string;
  tenant_id: string;
  signer_email: string;
  signer_name: string;
  consent_digest_sha256: string;
  accepted_at: string;
}

export interface CommercialSignupRequest {
  company_name: string;
  admin_email: string;
  signer_name: string;
  plan_codigo: string;
  currency_code: SupportedCurrency;
  billing_cycle: BillingCycle;
  selected_addons?: string[];
  legal_consent: ClickwrapLegalConsent;
}

export interface CommercialCheckoutRequest {
  tenant_id?: string;
  plan_codigo: string;
  currency_code: SupportedCurrency;
  billing_cycle: BillingCycle;
  selected_addons?: string[];
  billing_email: string;
  card_brand: string;
  card_last4: string;
}

export interface TenantBillingInvoice {
  id_invoice: string;
  tenant_id: string;
  plan_codigo: string;
  addons_billed?: string[];
  currency_code: SupportedCurrency;
  subtotal_minor_units: number;
  tax_minor_units: number;
  total_minor_units: number;
  status: 'PAID' | 'OPEN' | 'PAST_DUE' | 'VOID';
  issued_at: string;
  paid_at?: string | null;
}

export interface TenantBillingOverview {
  success: boolean;
  subscription: TenantEntitlements;
  invoices: TenantBillingInvoice[];
  clickwrap?: ClickwrapLegalProof | null;
  plans: CommercialPlanTier[];
  error?: string;
}

export interface SsoGroupMapping {
  id_mapping?: string;
  id_sso: string;
  external_group_id: string;
  external_group_label: string;
  mapped_role: TenantPlaneRole;
  mapped_site_id: string;
  mapped_org_node_id?: string | null;
  role_template_id?: string | null;
  work_team_id?: string | null;
  precedence_order: number;
  activo: boolean;
}

export type StorageCustodyProvider =
  | 'MANAGED_S3_KMS'
  | 'BYOS_GOOGLE_DRIVE'
  | 'BYOS_MS_SHAREPOINT'
  | 'BYOS_AWS_S3'
  | 'BYOS_AZURE_BLOB';

export type RegulatoryProfile =
  | 'GENERAL_MANUFACTURING'
  | 'AUTOMOTIVE_IATF16949'
  | 'MEDICAL_ISO13485_P11'
  | 'AEROSPACE_AS9100';

export type ComplianceVaultRecordType =
  | 'ESD_AUDIT'
  | 'PERIODIC_VERIFICATION'
  | 'CAPA_CLOSURE'
  | 'CALIBRATION_CERT'
  | 'AMENDMENT';

export type StrongMfaMethod = 'TOTP' | 'WEBAUTHN' | 'ENTRA_MFA' | 'GOOGLE_2SV';

export interface TenantStorageConfig {
  tenant_id: string;
  storage_provider: StorageCustodyProvider;
  kms_key_arn?: string | null;
  external_drive_root_id?: string | null;
  external_role_arn?: string | null;
  storage_bucket_uri?: string | null;
  regulatory_profile?: RegulatoryProfile;
  worm_retention_days?: number;
  enforce_worm_object_lock?: boolean;
  require_step_up_mfa_on_capa?: boolean;
  enforce_sha256_integrity: boolean;
}

export interface PresignedWormUploadRequest {
  tenant_id: string;
  id_planta: string;
  source_entity_id: string;
  record_type: ComplianceVaultRecordType;
  file_name: string;
  content_type: string;
  content_length_bytes: number;
  content_sha256: string;
}

export interface PresignedWormUploadGrant {
  upload_url: string;
  http_method: 'PUT';
  storage_provider: StorageCustodyProvider;
  storage_uri: string;
  object_key: string;
  regulatory_profile: RegulatoryProfile;
  worm_retention_days: number;
  worm_retain_until_utc: string;
  expires_at_utc: string;
  required_headers: Record<string, string>;
  expected_sha256: string;
}

export interface Sha256IntegrityCheckResult {
  verified: boolean;
  expected_sha256: string;
  computed_sha256: string;
  error?: string;
}

export interface ComplianceVaultRecordInput {
  tenant_id: string;
  id_planta: string;
  record_type: ComplianceVaultRecordType;
  source_entity_id: string;
  asset_id?: string | null;
  instrument_id?: string | null;
  instrument_cal_valid_until?: string | null;
  actor_email: string;
  actor_role: CorporateRole;
  mfa_verified_at_utc?: string | null;
  mfa_method?: StrongMfaMethod | null;
  payload_json: Record<string, unknown>;
  evidence_storage_uri?: string | null;
  evidence_sha256?: string | null;
  supersedes_record_id?: string | null;
  amendment_reason?: string | null;
  legal_hold?: boolean;
  legal_hold_reason?: string | null;
}

export interface ComplianceVaultRecord {
  record_id: string;
  tenant_id: string;
  id_planta: string;
  record_type: ComplianceVaultRecordType;
  source_entity_id: string;
  asset_id: string | null;
  instrument_id: string | null;
  instrument_cal_valid_until: string | null;
  actor_email: string;
  actor_role: CorporateRole;
  mfa_verified_at_utc: string | null;
  mfa_method: StrongMfaMethod | null;
  recorded_at_utc: string;
  payload_json: Record<string, unknown>;
  evidence_storage_uri: string | null;
  evidence_sha256: string | null;
  prev_record_hash: string | null;
  record_hash: string;
  supersedes_record_id: string | null;
  amendment_reason: string | null;
  regulatory_profile: RegulatoryProfile;
  worm_retain_until: string;
  legal_hold: boolean;
  legal_hold_reason: string | null;
}

export interface CalibrationInterlockInput {
  instrument_id?: string | null;
  instrument_cal_valid_until?: string | null;
  require_instrument?: boolean;
}

export interface StepUpMfaEvidence {
  verified: boolean;
  verified_at_utc?: string | null;
  method?: StrongMfaMethod | string | null;
  challenge_id?: string | null;
  challenge_code?: string | null;
}

export interface TrustedServerTimestamp {
  recorded_at_utc: string;
  client_claimed_utc: string | null;
  clock_skew_seconds: number | null;
  clock_skew_warning: boolean;
}

export interface ComplianceInterlockError {
  code:
    | 'CALIBRATION_REQUIRED'
    | 'CALIBRATION_EXPIRED'
    | 'STEP_UP_MFA_REQUIRED'
    | 'STEP_UP_MFA_EXPIRED'
    | 'STEP_UP_MFA_WEAK_METHOD'
    | 'AMENDMENT_REASON_REQUIRED'
    | 'SHA256_INTEGRITY_MISMATCH'
    | 'WORM_CONFIG_INVALID';
  message: string;
  http_status: 400 | 403 | 409 | 422;
}

export interface TenantRoutingProfile {
  tenant_id: string;
  isolation_tier: 'SHARED_AURORA_RLS' | 'DEDICATED_RDS_CLUSTER';
  db_cluster_endpoint: string;
  kms_db_key_arn?: string | null;
}

export interface RadarSaludTenant {
  id_radar: string;
  org_id: string;
  razon_social?: string;
  tenant_id: string;
  id_planta: string;
  nombre_planta?: string;
  periodo_corte: string;
  total_activos: number;
  tasa_rechazo_30d_pct: number;
  tickets_capa_abiertos: number;
  tickets_reincidentes: number;
  activos_deriva_critica: number;
  copilot_gaps_30d: number;
  health_score: number;
  sintoma_dominante?: string;
}

export type LeadOriginSource = 'COPILOTO_IA' | 'TICKET_CAPA' | 'DASHBOARD_ALERT';

export type CommercialLeadCrmStatus =
  | 'NUEVA'
  | 'ASIGNADA_INGENIERIA'
  | 'COTIZACION_ENVIADA'
  | 'CERRADA_GANADA'
  | 'DESCARTADA';

export interface B2BQuoteTechnicalContext {
  tipo_activo?: string;
  sintoma_detectado?: string;
  lectura_fuera_rango?: string;
  lectura_log10?: number | null;
  similitud_catalogo?: number;
  incidencias_30d_site?: number;
  [extraKey: string]: unknown;
}

export interface B2BQuoteRequestInput {
  id_solucion: string;
  origen_disparo: LeadOriginSource;
  id_activo_origen?: string;
  id_ticket_origen?: string;
  notas_usuario?: string;
  contexto_tecnico_json: B2BQuoteTechnicalContext;
  idempotency_key?: string;
}

export interface B2BCommercialLead {
  id_solicitud: string;
  org_id: string;
  tenant_id: string;
  id_planta: string;
  id_solucion: string;
  titulo_solucion?: string;
  origen_disparo: LeadOriginSource;
  solicitante_email: string;
  id_activo_origen?: string | null;
  id_ticket_origen?: string | null;
  contexto_tecnico_json: B2BQuoteTechnicalContext;
  notas_usuario?: string | null;
  estado_crm: CommercialLeadCrmStatus;
  created_at: string;
}

/* --------------------------------------------------------------------------
 * 5. WORKSPACE & OPERATIONAL REPOSITORY DTOs (ZERO `any` IN BOUNDARIES)
 * -------------------------------------------------------------------------- */

export interface ApiOperationResult<TData = unknown> {
  success: boolean;
  message?: string;
  error?: string;
  id?: string;
  data?: TData;
}

export interface DashboardSyncDeltaResponse {
  success: boolean;
  changed: boolean;
  version: number;
  modulo: string;
}

export interface DashboardKpiSnapshot {
  total: number;
  cumple: number;
  porVencer: number;
  vencidos: number;
  falla: number;
  baja: number;
  sinAuditoria: number;
  complianceRate: number;
  openTicketsCount: number;
  nextConsecutiveAssetId: string;
}

export type EsdAssetCategory =
  | 'PULSERA'
  | 'TAPETE'
  | 'IONIZADOR'
  | 'CARRITO'
  | 'CAUTIN'
  | 'MESA_EPA'
  | 'PISO_CONDUCTIVO'
  | 'LUPA'
  | 'STENCIL'
  | 'OTRO';

export type WebhookEventType =
  | 'audit.completed'
  | 'audit.failed'
  | 'capa.created'
  | 'capa.closed'
  | 'predictive.alert'
  | 'asset.found_external'
  | 'rtls.geofence_breach'
  | 'rtls.low_battery'
  | 'rtls.signal_lost'
  | 'workflow.record_event';

export type WebhookAuthType = 'NONE' | 'BEARER' | 'API_KEY' | 'HMAC_SHA256';

export interface TenantWebhookDto {
  id_webhook: string;
  nombre: string;
  target_url: string;
  auth_type: WebhookAuthType;
  auth_header_name: string;
  auth_secret_masked?: string;
  has_secret?: boolean;
  subscribed_events: WebhookEventType[];
  activo: boolean;
  timeout_ms?: number;
  max_retries?: number;
  updated_at?: string;
}

export interface TenantWebhookSavePayload {
  id_webhook?: string;
  nombre: string;
  target_url: string;
  auth_type: WebhookAuthType;
  auth_header_name?: string;
  auth_secret?: string;
  subscribed_events: WebhookEventType[];
  activo: boolean;
  timeout_ms?: number;
  max_retries?: number;
}

export interface WebhookDeliveryLogDto {
  id_delivery: string;
  id_webhook: string;
  webhook_nombre?: string;
  event_type: WebhookEventType | 'webhook.test';
  http_status: number | null;
  attempt_number: number;
  latency_ms: number;
  delivery_status: 'SUCCESS' | 'FAILED' | 'RETRYING';
  signature_preview?: string;
  error_message?: string;
  is_test?: boolean;
  delivered_at: string;
}

export interface PlantShiftDto {
  id_turno: string;
  id_planta: string;
  id_area_o_nodo?: string | null;
  codigo_turno: string;
  nombre_turno: string;
  hora_inicio: string;
  hora_fin: string;
  cruza_medianoche?: boolean;
  dias_operacion: number[];
  responsable_nombre?: string | null;
  responsable_email?: string | null;
  responsable_telefono?: string | null;
  responsable_extension?: string | null;
  standard_pack_code?: StandardPackCode | string;
  orden?: number;
  activo: boolean;
}

export type RecurrenceFrequencyType =
  | 'POR_TURNO'
  | 'DIARIA'
  | 'SEMANAL'
  | 'QUINCENAL'
  | 'MENSUAL'
  | 'TRIMESTRAL'
  | 'SEMESTRAL'
  | 'ANUAL'
  | 'PERSONALIZADA';

export type RecurrenceScheduleMode = 'INICIO_TURNO' | 'HORA_FIJA' | 'FLEXIBLE';

export interface RecurrenceRuleConfig {
  frecuencia_tipo: RecurrenceFrequencyType;
  frecuencia_intervalo: number;
  modo_horario: RecurrenceScheduleMode;
  hora_programada?: string;
  offset_minutos_turno?: number;
  ventana_tolerancia_minutos?: number;
  turnos_aplicables?: string[];
  aviso_previo_minutos: number;
  notificar_roles?: string[];
  notificar_canales?: Array<'IN_APP' | 'EMAIL'>;
}

export interface EsdNotificationDto {
  id_notificacion: string;
  id_planta: string;
  id_activo: string;
  descripcion_activo?: string;
  id_referencia?: string;
  tipo_alerta: 'POR_VENCER' | 'VENCIDO' | 'TURNO_PENDIENTE' | 'HORARIO_PROGRAMADO';
  titulo: string;
  mensaje: string;
  fecha_programada: string;
  turno_codigo?: string;
  canal: 'IN_APP' | 'EMAIL';
  destinatarios?: string[];
  estado: 'PENDIENTE' | 'ENVIADA' | 'LEIDA';
  clave_idempotencia: string;
  fecha_creacion: string;
}

export type LabelSymbologyMode = 'QR' | 'CODE128' | 'HYBRID';
export type LabelPaperType = 'TERMICA_50x25' | 'TERMICA_100x50' | 'CARTA_GRID' | 'A4_GRID' | 'AVERY_3X7' | 'CUSTOM';

export interface LabelTemplateLayout {
  showLogo: boolean;
  showIcon: boolean;
  showBorder: boolean;
  accentColor: string;
  headerTemplate: string;
  titleTemplate: string;
  subtitleTemplate: string;
  footerTemplate: string;
  qrSizeMm: number;
  barcodeHeightMm: number;
  showBarcodeText: boolean;
}

export interface LabelTemplateDto {
  id_plantilla: string;
  nombre: string;
  descripcion?: string;
  tipo_papel: LabelPaperType;
  simbologia: LabelSymbologyMode;
  ancho_mm: number;
  alto_mm: number;
  columnas_hoja: number;
  filas_hoja: number;
  es_default?: boolean;
  es_sistema?: boolean;
  layout: LabelTemplateLayout;
  updated_at?: string;
}

export interface WorkspacePlantCatalogItem {
  id_planta: string;
  nombre_planta: string;
  ubicacion?: string;
  activo?: string;
  timezone_iana?: string;
  config_mapa?: FloorplanConfigPayload | null;
}

export interface WorkspaceAreaCatalogItem {
  id_area: string;
  id_planta: string;
  nombre_area: string;
  color_etiqueta?: string;
  orden_visual?: number;
}

export interface WorkspaceCatalogs {
  plantas: WorkspacePlantCatalogItem[];
  areas: WorkspaceAreaCatalogItem[];
  turnos?: PlantShiftDto[];
  formularios?: Array<{
    id_formulario: string;
    nombre_formulario: string;
    descripcion?: string;
    frecuencia_dias?: number;
    recurrencia?: RecurrenceRuleConfig;
  }>;
}

export interface BrandingUiConfig {
  feature_flags?: TenantFeatureFlagsConfig;
  etl_profiles?: SavedEtlProfile[];
  theme_mode?: 'light' | 'dark';
  color_primario?: string;
  tokens?: { colors?: { primary?: string } };
  [key: string]: unknown;
}

export interface BrandingThemeConfig {
  primario?: string;
  color_primario?: string;
  logo_url?: string;
  nombre_empresa?: string;
  ui?: BrandingUiConfig;
}

export interface InitialWorkspacePayload {
  success: boolean;
  userSession: CorporateUserSession;
  brandingTheme: BrandingThemeConfig;
  entitlements: TenantEntitlements | null;
  catalogos: WorkspaceCatalogs;
  kpiSnapshot: DashboardKpiSnapshot;
  openTicketsCount: number;
  syncVersion?: number;
  cacheHit?: boolean;
  cacheKey?: string;
  cachedAt?: string;
  error?: string;
}

export interface DashboardStationDto {
  id_activo: string;
  id_planta: string;
  id_area: string;
  org_node_id?: string | null;
  org_node_path?: string | null;
  custom_attributes?: Record<string, string | number | boolean>;
  standard_pack_code?: StandardPackCode | string;
  nombre_area?: string;
  descripcion: string;
  tipo_activo: string;
  id_formulario_default?: string;
  protocolo_nombre?: string;
  estado?: 'ACTIVO' | 'BAJA' | 'MANTENIMIENTO' | string;
  estado_kpi: string;
  frecuencia_dias?: number;
  ultima_lectura?: string | null;
  ultima_auditoria?: string | null;
  proxima_auditoria?: string | null;
  coord_x?: number | null;
  coord_y?: number | null;
}

export interface DashboardAuditRecordDto {
  id_auditoria: string;
  id_activo: string;
  fecha: string;
  dictamen: string;
  auditor: string;
  operator_employee_number?: string | null;
  valor_log10?: number | null;
  lectura_resumen?: string;
  modo_ejecucion?: string;
  id_turno?: string;
  turno?: string;
  minutos_ciclo?: number;
  motivo?: string;
  respuestas?: KioskAuditAnswerPayload[];
}

export interface DashboardSnapshotResponse {
  success: boolean;
  kpis?: DashboardKpiSnapshot;
  activos: DashboardStationDto[];
  auditorias?: DashboardAuditRecordDto[];
  catalogos?: WorkspaceCatalogs;
  openTicketsCount?: number;
  syncVersion?: number;
  error?: string;
}

export type TopologyTableName =
  | 'DB_Plantas'
  | 'DB_Areas'
  | 'DB_Activos'
  | 'DB_Formularios'
  | 'DB_Preguntas'
  | string;

export interface FloorplanConfigPayload {
  imageUrl?: string;
  layout_mode?: 'AUTO_GRID' | 'CUSTOM';
  width?: number;
  height?: number;
  zones?: Array<{
    id_area: string;
    nombre_area?: string;
    normativa?: string;
    icono_categoria?: EsdAssetCategory;
    x: number;
    y: number;
    w: number;
    h: number;
    color?: string;
  }>;
  [key: string]: unknown;
}

export type EstructuraEntityPayload = Record<string, string | number | boolean | null | undefined | Record<string, unknown>>;

export interface TopologyDataResponse {
  success: boolean;
  plantas: WorkspacePlantCatalogItem[];
  areas: WorkspaceAreaCatalogItem[];
  activos: DashboardStationDto[];
  formularios?: Array<{
    id_formulario: string;
    nombre_formulario: string;
    descripcion?: string;
    frecuencia_dias?: number;
  }>;
  error?: string;
}

export interface QualityQuestionOption {
  label: string;
  evaluacion: 'PASS' | 'FAIL' | 'NEUTRAL';
}

export interface QualityValidationRule {
  operador: string;
  valor_min?: { mantisa?: number; exponente?: number; simple?: number };
  valor_max?: { mantisa?: number; exponente?: number; simple?: number };
  valor_ref?: { mantisa?: number; exponente?: number; simple?: number };
  valor_texto?: string;
  modo_incumplimiento: 'SOFT_WARNING' | 'STRICT_BLOCK';
  mensaje_incumplimiento?: string;
}

export interface QualityEvidenceConfig {
  permitir_foto?: boolean;
  permitir_video?: boolean;
  permitir_archivo_local?: boolean;
  permitir_enlace_nube?: boolean;
  max_archivos?: number;
  max_video_segundos?: number;
}

export interface QualityQuestionConfig {
  unidad?: string;
  placeholder?: string;
  max_length?: number;
  opciones?: QualityQuestionOption[];
  escala?: { min: number; max: number; label_min?: string; label_max?: string };
  cuadricula?: { filas: string[]; columnas: string[] };
  tiempo?: { default_now?: boolean };
  evidencia?: QualityEvidenceConfig;
  recurrencia?: RecurrenceRuleConfig;
  validacion?: {
    activa: boolean;
    reglas: QualityValidationRule[];
  };
}

export interface QualityMetricPayload {
  id_pregunta?: string;
  texto_pregunta: string;
  tipo_dato: string;
  valor_min?: number | string | null;
  valor_max?: number | string | null;
  unidad_medida?: string;
  norma_referencia?: string;
  ayuda_visual?: string;
  obligatoria?: boolean | string;
  activo?: boolean | string;
  recurrencia?: RecurrenceRuleConfig;
  config?: QualityQuestionConfig;
}

export interface QualityProtocolRelation {
  id_pregunta: string;
  num_iteraciones: number;
  limite_inferior?: string;
  limite_superior?: string;
  tolerancia?: number;
  aplica_auditoria: boolean;
  aplica_verificacion: boolean;
  alerta_ok?: string;
  alerta_risk?: string;
  alerta_fail_up?: string;
  alerta_fail_down?: string;
  recurrencia_override?: RecurrenceRuleConfig;
}

export interface QualityProtocolPayload {
  id_formulario?: string;
  nombre_formulario: string;
  descripcion?: string;
  frecuencia_dias?: number;
  standard_pack_code?: StandardPackCode | string;
  recurrencia?: RecurrenceRuleConfig;
  preguntas_ids?: string[];
  relaciones?: QualityProtocolRelation[];
  activo?: boolean | string;
}

export interface QualityCatalogResponse {
  success: boolean;
  preguntas: QualityMetricPayload[];
  formularios: QualityProtocolPayload[];
  error?: string;
}

export type CapaRootCauseCategory =
  | 'DESGASTE_NATURAL'
  | 'CONEXION_TIERRA'
  | 'CONTAMINACION_LIMPIEZA'
  | 'DANO_FISICO'
  | 'DESCALIBRACION'
  | 'FALLA_COMPONENTE';

export type CapaCorrectiveActionType =
  | 'LIMPIEZA'
  | 'REEMPLAZO_PIEZA'
  | 'REAJUSTE'
  | 'RECALIBRACION'
  | 'BAJA_ACTIVO';

export interface CapaComponentOption {
  codigo: string;
  nombre: string;
  tipo_activo: string;
}

export interface CapaStructuredClosureInput {
  causa_raiz_categoria?: CapaRootCauseCategory | string;
  componente_afectado?: string;
  accion_correctiva_tipo?: CapaCorrectiveActionType | string;
  causa_raiz: string;
  acciones_correctivas: string;
  tipo_activo?: string;
  lectura_post_mantisa?: number | null;
  lectura_post_exponente?: number | null;
  lectura_post_voltios?: number | null;
  min_ohm?: number;
  max_ohm?: number;
  max_volts?: number;
}

export interface CapaQualityGateResult {
  passed: boolean;
  score: number;
  validacion_post_ok: boolean;
  medicion_cierre_formatted: string;
  medicion_cierre_log10: number | null;
  issues: string[];
}

export interface CapaTechnicalDraftRequest {
  id_ticket: string;
  id_activo: string;
  descripcion_activo?: string;
  tipo_activo?: string;
  sintoma_inicial?: string;
  causa_raiz_categoria: CapaRootCauseCategory;
  componente_afectado: string;
  accion_correctiva_tipo: CapaCorrectiveActionType;
  medicion_cierre?: string;
  sop_referencia?: string;
}

export interface CapaTechnicalDraftResponse {
  causa_raiz: string;
  acciones_correctivas: string;
  ai_assisted_draft: true;
}

export interface CapaDiscussionCommentDto {
  id: string;
  author: string;
  role: string;
  body: string;
  timestamp: string;
}

export interface CapaTicketDto {
  id_ticket: string;
  id_activo: string;
  id_planta: string;
  id_area?: string;
  org_node_id?: string | null;
  org_node_path?: string | null;
  id_auditoria?: string;
  turno?: string;
  disciplina_responsable?: MultidisciplinaryDiscipline;
  team_id?: string | null;
  asignado_a_nombre?: string | null;
  asignado_a_email?: string | null;
  sla_horas?: number | null;
  instrument_id?: string | null;
  instrument_nist_cert?: string | null;
  routing_history?: CapaRoutingHistoryEntryDto[];
  lectura_resumen?: string;
  origen?: string;
  estado: 'ABIERTO' | 'EN_PROCESO' | 'EN_VERIFICACION' | 'CERRADO';
  prioridad?: 'BAJA' | 'MEDIA' | 'ALTA' | 'CRITICA';
  fecha_creacion: string;
  fecha_cierre?: string | null;
  sintoma_notas?: string;
  causa_raiz?: string;
  acciones_correctivas?: string;
  causa_raiz_categoria?: CapaRootCauseCategory;
  componente_afectado?: string;
  accion_correctiva_tipo?: CapaCorrectiveActionType;
  medicion_cierre?: string;
  medicion_cierre_log10?: number | null;
  ai_quality_score?: number | null;
  ai_assisted_draft?: boolean;
  sop_referencia?: string;
  mfa_verified_at_utc?: string | null;
  mfa_method?: string | null;
  reparado_por?: string;
  evidencia_url?: string;
  evidencias?: string[];
  discussion_comments?: CapaDiscussionCommentDto[];
}

export interface CapaTicketsResponse {
  success: boolean;
  tickets: CapaTicketDto[];
  error?: string;
}

export interface ResolveCapaTicketPayload {
  id_ticket: string;
  causa_raiz: string;
  acciones_correctivas: string;
  causa_raiz_categoria?: CapaRootCauseCategory;
  componente_afectado?: string;
  accion_correctiva_tipo?: CapaCorrectiveActionType;
  lectura_post_mantisa?: number | null;
  lectura_post_exponente?: number | null;
  lectura_post_voltios?: number | null;
  ai_quality_score?: number;
  ai_assisted_draft?: boolean;
  sop_referencia?: string;
  instrument_id?: string | null;
  step_up_mfa?: StepUpMfaEvidence;
  evidencia_url?: string;
  evidencias?: string[];
  medicion_cierre?: string;
  medicion_cierre_log10?: number | null;
  estado?: 'EN_PROCESO' | 'EN_VERIFICACION' | 'CERRADO';
}

export interface AuditTrailEntryDto {
  id_evento: string;
  fecha: string;
  usuario: string;
  modulo: string;
  accion: string;
  detalle: string;
  prev_record_hash?: string;
  record_hash?: string;
}

export interface AiLogEntryDto {
  id: string;
  fecha: string;
  usuario: string;
  modulo: string;
  pregunta: string;
  respuesta: string;
  tags: string;
  sentimiento: string;
  is_knowledge_gap?: boolean;
}

export interface AiApiConfigResponse {
  success: boolean;
  hasKey: boolean;
  maskedKey: string;
  source?: string;
  error?: string;
}

export interface CopilotAnalyticsLogsResponse {
  success: boolean;
  logs: AiLogEntryDto[];
  stats?: {
    total: number;
    knowledgeGaps: number;
    positivos: number;
    neutrales: number;
    frustrados: number;
  };
  error?: string;
}

export interface AdminUserSavePayload {
  email: string;
  nombre?: string;
  rol: CorporateRole;
  id_planta: string;
  modulos_permitidos?: ModuleId[];
  activo?: boolean | string;
}

export interface AdminDirectoryResponse {
  success: boolean;
  usuarios: Array<{
    email: string;
    nombre?: string;
    rol: CorporateRole;
    id_planta: string;
    activo?: string | boolean;
    ultimo_acceso?: string;
  }>;
  plantas?: WorkspacePlantCatalogItem[];
  error?: string;
}

export interface BrandingThemeResponse {
  success: boolean;
  theme: BrandingThemeConfig;
  error?: string;
}

export interface SaveBrandingPayload {
  primario?: string;
  color_primario?: string;
  logo_url?: string;
  nombre_empresa?: string;
  ui?: BrandingUiConfig;
}

/**
 * Palanca 2 Boundary Contract: el certificado oficial ANSI/ESD S20.20 solo acepta
 * `id_activo` (nunca `historial` ni `estado_kpi` provistos por el cliente).
 */
export interface CertificateRequestPayload {
  id_activo: string;
  format?: ReportExportFormat;
  override?: SegmentedStationExportRequest['override'];
}

export interface CertificateExportResponse {
  success: boolean;
  url?: string;
  fileName?: string;
  format?: ReportExportFormat;
  sha256?: string;
  generated_at?: string;
  asset?: {
    id_activo: string;
    descripcion?: string;
    plantName?: string;
    estado_kpi?: string;
  };
  linked_sops?: Array<{ codigo: string; version: string; titulo: string }>;
  audits?: Array<{
    id_auditoria: string;
    fecha: string;
    dictamen: string;
    lectura_resumen?: string;
    instrument_id?: string | null;
    auditor?: string;
  }>;
  tickets?: Array<{
    id_ticket: string;
    fecha_creacion: string;
    estado: string;
    causa_raiz?: string;
    sop_referencia?: string;
    mfa_verified_at_utc?: string | null;
  }>;
  error?: string;
}

export interface AiVaultStatusResponse {
  success: boolean;
  configured: boolean;
  provider?: string;
  updatedAt?: string;
  error?: string;
}

export interface CopilotTelemetryResponse {
  success: boolean;
  totalQueries: number;
  cacheHitRatePct?: number;
  knowledgeGapsCount?: number;
  recentEvents?: Array<{
    timestamp: string;
    modulo: string;
    sentimiento?: string;
    tags?: string;
  }>;
  error?: string;
}

export interface KioskStationResponse {
  success: boolean;
  activo?: DashboardStationDto;
  formulario?: QualityProtocolPayload;
  preguntas?: QualityMetricPayload[];
  error?: string;
}

export interface KioskAuditAnswerPayload {
  id_pregunta: string;
  valor_medido: string | number | boolean;
  valor_log10?: number | null;
  cumple: boolean;
  notas?: string;
}

export interface KioskAuditSubmissionPayload {
  id_activo: string;
  id_formulario: string;
  modo_ejecucion?: InspectionExecutionMode;
  respuestas: KioskAuditAnswerPayload[];
  notas_generales?: string;
  evidencia_url?: string;
}

/* --------------------------------------------------------------------------
 * 6. SPRINT 3: TRIAJE QR (/report), HOJA DE VIDA RUL/MTBF & RADAR B2B DUAL
 * -------------------------------------------------------------------------- */

export type TriajeFindingReason =
  | 'EXTRAVIADO_FUERA_DE_ZONA'
  | 'DANO_FISICO'
  | 'FALLA_OPERATIVA';

export type TriajeFindingStatus =
  | 'HALLAZGO_EXTERNO'
  | 'EN_REVISION'
  | 'DEVUELTO_A_ESTACION'
  | 'CONVERTIDO_A_CAPA'
  | 'DESCARTADO';

export interface TriajePolicyConfig {
  tenant_id: string;
  require_sso_for_qr_report: boolean;
  rate_limit_max_per_10m: number;
  updated_at?: string;
  updated_by?: string;
}

export interface QrSignedReportLinkDto {
  id_activo: string;
  tenant_id: string;
  hmac_token: string;
  report_url: string;
  require_sso: boolean;
  expires_at_utc?: string;
}

export interface TriajeFindingDto {
  id_hallazgo: string;
  tenant_id: string;
  id_planta: string;
  id_activo: string;
  descripcion_activo?: string;
  tipo_activo?: string;
  area_propietaria?: string;
  motivo: TriajeFindingReason;
  estado_hallazgo: TriajeFindingStatus;
  ubicacion_encontrada: string;
  reportado_por_nombre: string;
  reportado_por_area?: string;
  notas?: string;
  evidencia_foto_url?: string | null;
  origen_acceso: 'QR_HMAC_PUBLIC' | 'SSO_CORPORATIVO';
  id_ticket_capa?: string | null;
  resuelto_por?: string | null;
  resuelto_at?: string | null;
  created_at: string;
}

export interface TriajeReportSubmissionPayload {
  id_activo: string;
  hmac_token?: string;
  motivo: TriajeFindingReason;
  ubicacion_encontrada: string;
  reportado_por_nombre: string;
  reportado_por_area?: string;
  notas?: string;
  evidencia_foto_url?: string | null;
}

export type AssetLifecycleRiskLevel =
  | 'OPTIMO'
  | 'VIGILANCIA'
  | 'PREVENTIVO_PROXIMO'
  | 'REEMPLAZO_INMINENTE';

export type PreventiveOrderStatus =
  | 'PROGRAMADA'
  | 'EN_PROGRESO'
  | 'COMPLETADA'
  | 'CANCELADA';

export interface PreventiveMaintenanceOrderDto {
  id_orden: string;
  tenant_id: string;
  id_planta: string;
  id_activo: string;
  componente_objetivo: string;
  motivo_predictivo: string;
  fecha_programada: string;
  estado: PreventiveOrderStatus;
  idempotency_key: string;
  created_at: string;
}

export interface AssetLifecycleComponentMtbf {
  componente: string;
  total_fallas: number;
  mtbf_dias: number | null;
  ultima_intervencion: string | null;
}

export interface AssetLifecycleTimelineEvent {
  id: string;
  fecha: string;
  tipo: 'AUDITORIA' | 'CAPA_ABIERTO' | 'CAPA_CERRADO' | 'HALLAZGO_TRIAJE' | 'PREVENTIVO';
  titulo: string;
  detalle: string;
  severity: 'OK' | 'WARN' | 'CRITICAL' | 'INFO';
  lectura_log10?: number | null;
  actor?: string;
}

export interface AssetLifecycleProfileDto {
  id_activo: string;
  descripcion: string;
  tipo_activo: string;
  id_planta: string;
  nombre_planta?: string;
  id_area: string;
  nombre_area?: string;
  estado_operativo: string;
  total_auditorias: number;
  tasa_cumplimiento_pct: number;
  total_fallas_capa: number;
  total_hallazgos_triaje: number;
  mtbf_dias: number | null;
  rul_dias_estimados: number | null;
  tasa_deriva_log10_dia: number;
  ultima_lectura_log10: number | null;
  umbral_norma_log10: number;
  componente_critico_top: string | null;
  riesgo_vida_util: AssetLifecycleRiskLevel;
  alerta_preventiva_sugerida: string | null;
  componentes_mtbf: AssetLifecycleComponentMtbf[];
  ordenes_preventivas: PreventiveMaintenanceOrderDto[];
  timeline: AssetLifecycleTimelineEvent[];
  calculado_en: string;
}

export interface DualRadarOpportunityDto {
  id_oportunidad: string;
  motor_comercial: CommercialEngineType;
  titulo_oportunidad: string;
  oferta_sugerida: string;
  senales_respaldo: TelemetrySignalType[];
  tipo_activo: string;
  componente_clave?: string | null;
  total_eventos: number;
  clientes_unicos: number;
  prioridad_comercial: 'ALTA' | 'MEDIA' | 'EXPLORATORIA';
  etiqueta_resumen: string;
}

export interface DualCommercialRadarResponse {
  success: boolean;
  hardware_opportunities: DualRadarOpportunityDto[];
  consulting_opportunities: DualRadarOpportunityDto[];
  summary: {
    total_hardware_events: number;
    total_consulting_events: number;
    knowledge_gaps_count: number;
    asset_lost_signals_count: number;
    k_anonymity_min_clients: number;
  };
  error?: string;
}

/* --------------------------------------------------------------------------
 * 7. SPRINT 4: MOTOR RTLS IoT EN VIVO (BLE / RFID UHF / UWB) + GEOCERCAS
 * -------------------------------------------------------------------------- */

export type RtlsTechnology = 'BLE' | 'RFID_UHF' | 'UWB';

export type RtlsVendorProfile =
  | 'NATIVE_JSON'
  | 'ZEBRA_FX'
  | 'IMPINJ_R700'
  | 'CISCO_MERAKI_ARUBA'
  | 'MINEW_KONTAKT';

export type RtlsGatewayRole = 'ZONA_READER' | 'PORTAL_ACCESO_EPA' | 'ANCLA_UWB';

export type RtlsGatewayConnectionState = 'ONLINE' | 'OFFLINE' | 'DEGRADED';

export type RtlsTrackingStatus =
  | 'EN_ZONA'
  | 'ALERTA_GEOCERCA'
  | 'BATERIA_BAJA'
  | 'SIN_SENAL';

export type RtlsTelemetryEventType =
  | 'ZONE_PRESENCE'
  | 'COORDINATE_FIX'
  | 'PORTAL_EXIT_ALERT'
  | 'GEOFENCE_BREACH'
  | 'LOW_BATTERY'
  | 'SIGNAL_LOST';

export interface RtlsGatewayDto {
  id_gateway: string;
  tenant_id: string;
  id_planta: string;
  id_area?: string | null;
  nombre_area?: string;
  nombre: string;
  fabricante?: RtlsVendorProfile;
  tecnologia: RtlsTechnology;
  rol_fisico: RtlsGatewayRole;
  x_pct: number;
  y_pct: number;
  api_key_masked?: string;
  api_key_hash?: string;
  estado_conexion: RtlsGatewayConnectionState;
  last_heartbeat_at?: string | null;
  activo: boolean;
}

export interface RtlsGatewaySavePayload {
  id_gateway?: string;
  id_planta: string;
  id_area?: string | null;
  nombre: string;
  fabricante?: RtlsVendorProfile;
  tecnologia: RtlsTechnology;
  rol_fisico: RtlsGatewayRole;
  x_pct: number;
  y_pct: number;
  raw_api_key?: string;
  estado_conexion?: RtlsGatewayConnectionState;
  activo?: boolean;
}

export interface RtlsVendorTestResultDto {
  success: boolean;
  vendor_used: RtlsVendorProfile;
  raw_vendor_payload: Record<string, unknown>;
  translated_events: RtlsIngestEventInput[];
  processed_events: number;
  geofence_alerts_triggered?: number;
  message?: string;
  error?: string;
}

export interface RtlsAssetTagDto {
  id_tag: string;
  tenant_id: string;
  id_planta: string;
  id_activo: string;
  descripcion_activo?: string;
  tipo_activo?: string;
  tag_mac_epc: string;
  tecnologia: RtlsTechnology;
  bateria_pct: number | null;
  ultimo_rssi_dbm: number | null;
  permite_salida_zona: boolean;
  geofence_zone_id?: string | null;
  geofence_zone_name?: string;
  ultima_zona_id?: string | null;
  ultima_zona_name?: string;
  live_x: number | null;
  live_y: number | null;
  tracking_status: RtlsTrackingStatus;
  alerta_geofence: boolean;
  last_seen_at?: string | null;
  activo: boolean;
}

export interface RtlsAssetTagSavePayload {
  id_tag?: string;
  id_planta?: string;
  id_activo: string;
  tag_mac_epc: string;
  tecnologia: RtlsTechnology;
  bateria_pct?: number | null;
  permite_salida_zona: boolean;
  geofence_zone_id?: string | null;
  live_x?: number | null;
  live_y?: number | null;
  activo?: boolean;
}

export interface RtlsTelemetryEventDto {
  id_event: string;
  tenant_id: string;
  id_planta: string;
  id_gateway: string;
  gateway_nombre?: string;
  id_tag: string;
  tag_mac_epc?: string;
  id_activo: string;
  descripcion_activo?: string;
  tecnologia: RtlsTechnology;
  event_type: RtlsTelemetryEventType;
  id_area_detectada?: string | null;
  live_x: number | null;
  live_y: number | null;
  rssi_dbm?: number | null;
  bateria_pct?: number | null;
  precision_metros?: number | null;
  portal_direction?: 'ENTER' | 'EXIT' | 'PASS' | null;
  mensaje?: string;
  recorded_at_utc: string;
}

export interface RtlsIngestEventInput {
  tag_mac_epc: string;
  rssi_dbm?: number;
  battery_pct?: number;
  live_x?: number;
  live_y?: number;
  precision_metros?: number;
  portal_direction?: 'ENTER' | 'EXIT' | 'PASS';
  id_area_detectada?: string;
  metadata?: Record<string, unknown>;
}

export interface RtlsIngestBatchPayload {
  gateway_id: string;
  protocol?: RtlsTechnology;
  events: RtlsIngestEventInput[];
}

export interface RtlsIngestResultDto {
  success: boolean;
  processed_events: number;
  geofence_alerts_triggered: number;
  low_battery_alerts_triggered: number;
  events: RtlsTelemetryEventDto[];
  error?: string;
  code?: string;
}

export interface RtlsLiveSnapshotDto {
  success: boolean;
  gateways: RtlsGatewayDto[];
  tags: RtlsAssetTagDto[];
  recent_events: RtlsTelemetryEventDto[];
  summary: {
    online_gateways: number;
    total_gateways: number;
    tracked_assets: number;
    geofence_alerts: number;
    low_battery_tags: number;
    signal_lost_tags: number;
  };
  error?: string;
}

export interface RtlsSimulationActionPayload {
  scenario: 'MOVE_INSIDE_ZONE' | 'PORTAL_EXIT_BREACH' | 'LOW_BATTERY' | 'SIGNAL_LOST' | 'RETURN_TO_ZONE';
  id_activo: string;
  id_gateway?: string;
  live_x?: number;
  live_y?: number;
}

/* --------------------------------------------------------------------------
 * 8. OLA 5 (SPRINT 1): RBAC DEPARTAMENTAL, PODS REGIONALES, IA MULTI-MODELO + BYOM
 * -------------------------------------------------------------------------- */

export type ControlPlaneCapability =
  | 'RADAR_B2B'
  | 'CORPORATE_FINANCE_DEMAND'
  | 'CMS_STUDIO'
  | 'PRICING_PLANS'
  | 'AI_PLATFORM_REGISTRY'
  | 'HELPDESK_REGIONAL'
  | 'JIT_DIAG_READ'
  | 'JIT_CONFIG_ASSIST'
  | 'UX_FRICTION_ANALYTICS'
  | 'STAFF_PODS_ADMIN';

export interface RegionalPodDto {
  pod_code: string;
  nombre: string;
  timezone_default: string;
  idiomas: string[];
  activo: boolean;
}

export interface SaasStaffMemberDto {
  staff_id: string;
  email: string;
  nombre_completo: string;
  saas_role: CanonicalControlPlaneRole;
  assigned_pods: string[];
  mfa_enforced: boolean;
  activo: boolean;
  updated_at?: string;
}

export interface TenantSupportJitGrantDto {
  grant_id: string;
  tenant_id: string;
  id_ticket_soporte?: string | null;
  granted_by_email: string;
  allowed_pod_code: string;
  assigned_staff_id?: string | null;
  access_scope: 'READ_ONLY_DIAG' | 'CONFIG_ASSIST';
  reason: string;
  expires_at_utc: string;
  revoked_at_utc?: string | null;
  created_at: string;
}

export type AiModelProviderType =
  | 'GOOGLE_GEMINI'
  | 'OPENAI'
  | 'ANTHROPIC'
  | 'AZURE_OPENAI'
  | 'AWS_BEDROCK'
  | 'OPENAI_COMPATIBLE';

export type AiModelTaskTier = 'LIGHT_GATEKEEPER' | 'DEEP_REASONING' | 'EMBEDDING';

export interface AiModelRegistryEntryDto {
  registry_id: string;
  provider_type: AiModelProviderType;
  model_id: string;
  display_name: string;
  task_tier: AiModelTaskTier;
  endpoint_base_url?: string | null;
  max_context_tokens: number;
  cost_tier_label: string;
  activo: boolean;
  updated_by?: string;
  updated_at?: string;
}

export interface AiPlatformPolicyDto {
  plan_codigo: string;
  light_model_registry_id: string | null;
  reasoning_model_registry_id: string | null;
  fallback_registry_ids: string[];
  monthly_token_quota: number;
  max_output_tokens: number;
  master_system_prompt: string;
  enable_product_guide: boolean;
  enable_industry_bp_n4: boolean;
  updated_by?: string;
  updated_at?: string;
}

export type TenantAiOperationalTone =
  | 'TECNICO_AUDITOR'
  | 'OPERATIVO_CONCISO'
  | 'DIDACTICO_PISO';

export interface TenantAiGovernancePolicyDto {
  tenant_id: string;
  copilot_enabled: boolean;
  allowed_roles: TenantPlaneRole[];
  operational_tone: TenantAiOperationalTone;
  strict_sop_only_mode: boolean;
  active_sop_ids: string[];
  byom_enabled: boolean;
  byom_provider_type?: AiModelProviderType | null;
  byom_endpoint_url?: string | null;
  byom_model_id?: string | null;
  byom_has_api_key?: boolean;
  byom_api_key_masked?: string | null;
  updated_by?: string;
  updated_at?: string;
}

export interface TenantAiGovernanceSavePayload {
  copilot_enabled: boolean;
  allowed_roles: TenantPlaneRole[];
  operational_tone: TenantAiOperationalTone;
  strict_sop_only_mode: boolean;
  active_sop_ids?: string[];
  byom_enabled: boolean;
  byom_provider_type?: AiModelProviderType | null;
  byom_endpoint_url?: string | null;
  byom_model_id?: string | null;
  byom_api_key_raw?: string;
}

/* --------------------------------------------------------------------------
 * 9. OLA 5 (SPRINT 2): JERARQUÍA 5 NIVELES, SECUENCIAS POR SEDE, BI 360° & LPA PACK
 * -------------------------------------------------------------------------- */

export type StandardPackCode =
  | 'ANSI_ESD_S2020'
  | 'LPA_LAYERED_AUDIT'
  | 'ISO_9001_IATF'
  | 'CUSTOM_INDUSTRIAL';

export interface OrgHierarchyLevelLabelsConfig {
  level_1: string;
  level_2: string;
  level_3: string;
  level_4: string;
  level_5: string;
}

export interface OrgHierarchyNodeDto {
  node_id: string;
  tenant_id: string;
  parent_node_id: string | null;
  id_planta_ref?: string | null;
  level_depth: number;
  level_type_label: string;
  nombre: string;
  codigo_unico: string;
  color_etiqueta: string;
  path_materialized: string;
  standard_pack_code: StandardPackCode;
  custom_attributes?: Record<string, string | number | boolean>;
  responsible_teams?: Partial<Record<MultidisciplinaryDiscipline, string>>;
  activo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface OrgHierarchyNodeSavePayload {
  node_id?: string;
  parent_node_id?: string | null;
  id_planta_ref?: string | null;
  level_depth: number;
  level_type_label?: string;
  nombre: string;
  codigo_unico: string;
  color_etiqueta?: string;
  standard_pack_code?: StandardPackCode;
  custom_attributes?: Record<string, string | number | boolean>;
  responsible_teams?: Partial<Record<MultidisciplinaryDiscipline, string>>;
  activo?: boolean;
}

export interface OrgHierarchyTreeNode extends OrgHierarchyNodeDto {
  children: OrgHierarchyTreeNode[];
}

export type AssetIdSequenceMode = 'SEQUENTIAL' | 'ALPHANUM_RANDOM';

export interface AssetSequenceScopeConfigDto {
  scope_key: string;
  scope_label: string;
  id_planta?: string | null;
  org_node_id?: string | null;
  id_mode: AssetIdSequenceMode;
  prefix: string;
  padding_digits: number;
  ultimo_consecutivo: number;
  random_length: number;
  standard_pack_code: StandardPackCode;
  updated_at?: string;
}

export interface AssetSequenceScopeSavePayload {
  scope_key: string;
  scope_label?: string;
  id_planta?: string | null;
  org_node_id?: string | null;
  id_mode: AssetIdSequenceMode;
  prefix: string;
  padding_digits?: number;
  random_length?: number;
  standard_pack_code?: StandardPackCode;
}

export type BiDatasetKey =
  | 'AUDITS'
  | 'CAPA'
  | 'RUL_MTBF'
  | 'RTLS'
  | 'UX_FRICTION'
  | 'COMMERCIAL_RADAR'
  | `DYN_${string}`;

export type BiMetricKey =
  | 'COUNT'
  | 'AVG_CYCLE_MIN'
  | 'COMPLIANCE_PCT'
  | 'MTBF_DAYS'
  | 'FAILURE_RATE_PCT';

export type BiDimensionKey =
  | 'ORG_NODE'
  | 'SHIFT'
  | 'ASSET_CATEGORY'
  | 'SEVERITY'
  | 'COMPONENT'
  | 'PLANT'
  | 'STANDARD_PACK';

export type BiWidgetType =
  | 'KPI_SUMMARY'
  | 'KPI_SPARKLINE'
  | 'HEATMAP_MATRIX'
  | 'BAR_SERIES'
  | 'BAR_VERTICAL'
  | 'BAR_HORIZONTAL'
  | 'LINE_TREND'
  | 'AREA_TREND'
  | 'DONUT_CHART'
  | 'SCIENTIFIC_LIMITS'
  | 'PIVOT_TABLE';

export type BiWidgetGroupByKey =
  | 'AREA'
  | 'PLANT'
  | 'SHIFT'
  | 'TEAM'
  | 'STATUS'
  | 'PROTOCOL'
  | 'DATE'
  | 'CAUSE';

export type BiKpiMetricKind =
  | 'COMPLIANCE_PCT'
  | 'OPEN_CAPAS'
  | 'TOTAL_AUDITS'
  | 'AVG_CYCLE_MIN'
  | 'ALERT_STATIONS'
  | 'RUL_RISK';

export interface BiWidgetLayoutDto {
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
}

export interface BiWidgetConfigDto {
  widget_id: string;
  title: string;
  subtitle?: string;
  widget_type: BiWidgetType;
  dataset: BiDatasetKey;
  metric: BiMetricKey;
  row_dimension: BiDimensionKey;
  col_dimension?: BiDimensionKey | null;
  standard_pack_filter?: StandardPackCode | 'ALL';
  group_by?: BiWidgetGroupByKey;
  kpi_metric_kind?: BiKpiMetricKind;
  goal_pct?: number;
  accent_color?: string;
  allow_live_chart_switch?: boolean;
  layout?: BiWidgetLayoutDto;
}

export interface BiCustomDashboardDto {
  dashboard_id: string;
  plane_scope: PlaneScope;
  tenant_id?: string | null;
  owner_email: string;
  allowed_roles?: string[];
  target_roles?: string[];
  published_to_control_center?: boolean;
  published_at?: string | null;
  published_by?: string | null;
  template_category?: 'EJECUTIVO' | 'NORMATIVO' | 'CAPA' | 'OPERACION' | 'PERSONALIZADO';
  nombre: string;
  descripcion?: string;
  is_shared_org: boolean;
  standard_pack_code: StandardPackCode | 'ALL';
  widgets: BiWidgetConfigDto[];
  updated_at: string;
}

export interface BiCustomDashboardSavePayload {
  dashboard_id?: string;
  plane_scope?: PlaneScope;
  nombre: string;
  descripcion?: string;
  is_shared_org?: boolean;
  published_to_control_center?: boolean;
  target_roles?: string[];
  template_category?: 'EJECUTIVO' | 'NORMATIVO' | 'CAPA' | 'OPERACION' | 'PERSONALIZADO';
  standard_pack_code?: StandardPackCode | 'ALL';
  widgets: BiWidgetConfigDto[];
}

export interface BiQueryExecutionRequest {
  plane_scope: PlaneScope;
  dataset: BiDatasetKey;
  metric: BiMetricKey;
  row_dimension: BiDimensionKey;
  col_dimension?: BiDimensionKey | null;
  standard_pack_filter?: StandardPackCode | 'ALL';
}

export interface BiHeatmapMatrixCell {
  row_key: string;
  col_key: string;
  value: number;
  count: number;
  intensity: number;
}

export interface BiQueryExecutionResult {
  success: boolean;
  dataset: BiDatasetKey;
  metric: BiMetricKey;
  metric_label: string;
  unit: string;
  total_records: number;
  summary_value: number;
  row_keys: string[];
  col_keys: string[];
  cells: BiHeatmapMatrixCell[];
  series: Array<{ label: string; value: number; count: number }>;
  error?: string;
}

export interface BiReadOnlyTokenDto {
  token_id: string;
  tenant_id: string;
  label: string;
  token_prefix: string;
  allowed_datasets: BiDatasetKey[];
  expires_at_utc?: string | null;
  revoked_at_utc?: string | null;
  created_by: string;
  created_at: string;
}

export interface BiReadOnlyTokenCreateResult {
  success: boolean;
  token?: BiReadOnlyTokenDto;
  raw_bearer_token?: string;
  endpoint_url_template?: string;
  error?: string;
}

/* --------------------------------------------------------------------------
 * 10. OLA 5 (SPRINT 3): HELPDESK REGIONAL, SLA, FORMULARIOS, JIT 24H, AGENT ASSIST & UX FRICTION
 * -------------------------------------------------------------------------- */

export type SupportTicketCategory =
  | 'CONFIGURACION'
  | 'SSO_SEGURIDAD'
  | 'RTLS_HARDWARE'
  | 'COPILOTO_IA'
  | 'FACTURACION'
  | 'INCIDENTE_TECNICO';

export type SupportTicketSeverity = 'BAJA' | 'MEDIA' | 'ALTA' | 'CRITICA';

export type SupportTicketStatus =
  | 'ABIERTO'
  | 'EN_PROGRESO'
  | 'ESCALADO_L2'
  | 'ESPERANDO_CLIENTE'
  | 'RESUELTO'
  | 'CERRADO';

export type SupportSlaStatus = 'ON_TRACK' | 'AT_RISK' | 'BREACHED' | 'MET';

export interface SupportSlaPolicyDto {
  policy_id: string;
  plan_codigo: string;
  severidad: SupportTicketSeverity;
  first_response_minutes: number;
  resolution_minutes: number;
  auto_escalate_l2_pct: number;
  activo: boolean;
  updated_at?: string;
}

export type SupportFormFieldType = 'TEXT' | 'TEXTAREA' | 'SELECT' | 'NUMBER' | 'BOOLEAN';

export interface SupportFormFieldSchemaDto {
  field_key: string;
  label: string;
  field_type: SupportFormFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
}

export interface SupportFormSchemaDto {
  categoria: SupportTicketCategory;
  titulo: string;
  descripcion?: string;
  fields: SupportFormFieldSchemaDto[];
  updated_by?: string;
  updated_at?: string;
}

export interface SupportTicketMessageDto {
  message_id: string;
  id_ticket_soporte: string;
  author_email: string;
  author_role: string;
  is_internal_note: boolean;
  body: string;
  created_at: string;
}

export interface SupportTicketDto {
  id_ticket_soporte: string;
  tenant_id: string;
  razon_social?: string;
  pod_code: string;
  plan_codigo: string;
  created_by_email: string;
  categoria: SupportTicketCategory;
  severidad: SupportTicketSeverity;
  asunto: string;
  descripcion: string;
  estado: SupportTicketStatus;
  assigned_tier: 'L1' | 'L2';
  assigned_staff_email?: string | null;
  form_answers_json: Record<string, string | number | boolean>;
  session_context_json: Record<string, string | number | boolean | null>;
  first_response_due_at: string;
  resolution_due_at: string;
  first_responded_at?: string | null;
  resolved_at?: string | null;
  sla_status: SupportSlaStatus;
  sla_elapsed_pct: number;
  auto_escalated_l2: boolean;
  created_at: string;
  updated_at: string;
  messages?: SupportTicketMessageDto[];
}

export interface SupportTicketCreatePayload {
  categoria: SupportTicketCategory;
  severidad: SupportTicketSeverity;
  asunto: string;
  descripcion: string;
  form_answers_json?: Record<string, string | number | boolean>;
  session_context_json?: Record<string, string | number | boolean | null>;
}

export interface SupportJitAuditLogEntryDto {
  audit_id: string;
  grant_id: string;
  tenant_id: string;
  staff_email: string;
  staff_role: string;
  action_code: string;
  target_resource: string;
  detail: string;
  created_at: string;
}

export interface SupportAgentAssistResponse {
  success: boolean;
  id_ticket_soporte: string;
  probable_diagnosis: string;
  confidence_pct: number;
  recommended_escalation: 'KEEP_L1' | 'ESCALATE_L2';
  escalation_reason: string;
  guided_steps: string[];
  product_docs_citations: Array<{
    doc_id: string;
    titulo: string;
    modulo: string;
    resumen: string;
  }>;
  draft_client_reply: string;
  error?: string;
}

export interface ProductDocsKnowledgeEntry {
  doc_id: string;
  modulo: string;
  titulo: string;
  keywords: string[];
  resumen: string;
  pasos: string[];
}

export type UxFrictionEventType =
  | 'COPILOT_PRODUCT_QUESTION'
  | 'CAPA_GATEKEEPER_BLOCK'
  | 'CALIBRATION_INTERLOCK_BLOCK'
  | 'FORM_VALIDATION_RETRY'
  | 'SLOW_WORKFLOW_COMPLETION';

export interface UxFrictionClusterDto {
  cluster_id: string;
  modulo: string;
  componente: string;
  event_type: UxFrictionEventType;
  etiqueta_anonimizada: string;
  total_eventos: number;
  distinct_tenants: number;
  avg_resolution_min: number;
  roadmap_recommendation: string;
  b2b_training_opportunity?: string | null;
  k_anonymity_passed: boolean;
}

export interface UxFrictionDashboardResponse {
  success: boolean;
  k_anonymity_min: number;
  total_raw_clusters: number;
  suppressed_below_k: number;
  clusters: UxFrictionClusterDto[];
  roadmap_priorities: Array<{
    modulo: string;
    prioridad: 'ALTA' | 'MEDIA' | 'BAJA';
    accion_producto: string;
    impacto_tenants: number;
  }>;
  b2b_training_opportunities: Array<{
    titulo: string;
    modulo: string;
    tenants_impactados: number;
    propuesta_servicio: string;
  }>;
  error?: string;
}

/* --------------------------------------------------------------------------
 * 11. OLA 5 (SPRINT 4): ENTERPRISE CMS VISUAL STUDIO & DYNAMIC PRICING CATALOG
 * -------------------------------------------------------------------------- */

export type CmsBlockType =
  | 'HERO'
  | 'VALUE_PROPS'
  | 'PRICING_TABLE'
  | 'ROI_CALCULATOR'
  | 'CASE_STUDIES'
  | 'SECURITY_COMPLIANCE'
  | 'TESTIMONIALS'
  | 'FAQ'
  | 'FINAL_CTA';

export type CmsVersionStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface CmsThemeTokensDto {
  primary_color: string;
  accent_color: string;
  surface_bg: string;
  text_color: string;
  font_family: string;
  border_radius: string;
}

export interface CmsBlockItemDto {
  id: string;
  title: string;
  subtitle?: string;
  metric?: string;
  badge?: string;
}

export interface CmsBlockDto {
  block_id: string;
  block_type: CmsBlockType;
  visible: boolean;
  badge?: string;
  title: string;
  subtitle: string;
  primary_cta_label?: string;
  primary_cta_href?: string;
  secondary_cta_label?: string;
  secondary_cta_href?: string;
  image_url?: string;
  accent_color?: string;
  items?: CmsBlockItemDto[];
}

export interface CmsLandingVersionDto {
  version_id: string;
  version_number: number;
  status: CmsVersionStatus;
  title: string;
  seo_title: string;
  seo_description: string;
  theme_tokens: CmsThemeTokensDto;
  blocks: CmsBlockDto[];
  published_by?: string | null;
  published_at?: string | null;
  updated_by: string;
  updated_at: string;
}

export interface CmsMediaAssetDto {
  asset_id: string;
  name: string;
  url: string;
  alt_text: string;
  mime_type: string;
  category: string;
  uploaded_by: string;
  created_at: string;
}

export interface SaasPricingAddonDto {
  addon_code: string;
  nombre: string;
  descripcion: string;
  price_usd_monthly: number;
  price_mxn_monthly: number;
  activo: boolean;
}

export interface SaasPricingPlanRecordDto {
  plan_codigo: string;
  nombre_comercial: string;
  descripcion: string;
  badge?: string;
  recommended?: boolean;
  price_usd_monthly: number;
  price_mxn_monthly: number;
  price_eur_monthly: number;
  annual_discount_pct: number;
  trial_days: number;
  max_sites: number;
  max_assets: number;
  max_users: number;
  max_rtls_gateways: number;
  ai_monthly_quota: number;
  highlights: string[];
  addons_included: string[];
  modules_entitled: Record<string, boolean>;
  activo: boolean;
  updated_at?: string;
}

export interface PublicCmsPublishedResponse {
  success: boolean;
  version: CmsLandingVersionDto;
  pricing_plans: SaasPricingPlanRecordDto[];
  addons: SaasPricingAddonDto[];
  source?: 'LIVE_API' | 'FALLBACK_SNAPSHOT';
  error?: string;
}

/* --------------------------------------------------------------------------
 * 12. CONTROL PLANE EJECUTIVO (4 ESPACIOS), PROVEEDORES, PEDIDOS & NO-CODE
 * -------------------------------------------------------------------------- */

export type ControlPlaneExecutiveWorkspaceId =
  | 'COMERCIAL_CLIENTES'
  | 'MESA_SOPORTE'
  | 'DIRECCION_CORPORATIVA'
  | 'ADMIN_MAESTRA';

export type ControlPlaneExecutiveViewId =
  | 'cp_onboarding'
  | 'cp_opportunities'
  | 'cp_orders'
  | 'cp_support_inbox'
  | 'cp_support_assist'
  | 'cp_support_remote'
  | 'cp_revenue'
  | 'cp_demand_suppliers'
  | 'cp_product_improvement'
  | 'cp_nocode_orchestrator'
  | 'cp_master_catalog'
  | 'cp_web_editor'
  | 'cp_rules_ai'
  | 'cp_internal_team';

export type SaasSupplierCategory =
  | 'HARDWARE_RTLS'
  | 'CONSUMIBLES_ESD'
  | 'CALIBRACION'
  | 'CONSULTORIA';

export interface SaasSupplierDto {
  supplier_id: string;
  nombre_comercial: string;
  categoria_principal: SaasSupplierCategory;
  pais_region: string;
  contacto_nombre?: string;
  contacto_email?: string;
  contacto_telefono?: string;
  lead_time_dias: number;
  sla_cumplimiento_pct: number;
  activo: boolean;
  updated_at?: string;
}

export type SaasCommercialItemType =
  | 'SAAS_PLAN'
  | 'CONSUMIBLE_ESD'
  | 'HARDWARE_RTLS'
  | 'SERVICIO_CALIBRACION'
  | 'CONSULTORIA';

export interface SaasCommercialCatalogItemDto {
  item_id: string;
  sku: string;
  tipo_item: SaasCommercialItemType;
  nombre: string;
  descripcion: string;
  supplier_id?: string | null;
  supplier_nombre?: string | null;
  /** Visible exclusivamente para SAAS_OWNER (Decisión 2 del PO) */
  costo_unitario_usd?: number | null;
  precio_lista_usd: number;
  precio_lista_mxn: number;
  /** Visible exclusivamente para SAAS_OWNER (Decisión 2 del PO) */
  margen_estimado_pct?: number | null;
  stock_referencia: number;
  plan_codigo_ref?: string | null;
  activo: boolean;
  updated_at?: string;
}

export type SaasOrderStatus =
  | 'COTIZACION'
  | 'APROBADO_CLIENTE'
  | 'ORDEN_PROVEEDOR'
  | 'EN_TRANSITO'
  | 'ENTREGADO'
  | 'CERRADO_GANADO'
  | 'CANCELADO';

export interface SaasCustomerOrderDto {
  order_id: string;
  tenant_id: string;
  razon_social: string;
  pod_code: string;
  source_lead_id?: string | null;
  item_id: string;
  item_nombre?: string;
  sku?: string;
  supplier_id?: string | null;
  supplier_nombre?: string | null;
  cantidad: number;
  moneda: SupportedCurrency;
  precio_unitario: number;
  subtotal: number;
  /** Visible exclusivamente para SAAS_OWNER (Decisión 2 del PO) */
  margen_estimado?: number | null;
  estado_pedido: SaasOrderStatus;
  responsable_ventas_email?: string | null;
  notas_comerciales: string;
  created_at: string;
  updated_at: string;
}

export interface SaasTenantOnboardingChecklistDto {
  sso_configurado: boolean;
  sops_cargados: boolean;
  primera_auditoria: boolean;
  turnos_definidos: boolean;
}

export interface SaasTenantOnboardingAccountDto {
  tenant_id: string;
  org_id: string;
  razon_social: string;
  pod_code: string;
  plan_codigo: string;
  plan_nombre: string;
  estado_suscripcion: SubscriptionStatus;
  currency_code: SupportedCurrency;
  billing_cycle: BillingCycle;
  mrr_usd_estimado: number;
  trial_ends_at?: string | null;
  admin_email: string;
  total_plantas: number;
  total_activos: number;
  onboarding_progress_pct: number;
  onboarding_checklist: SaasTenantOnboardingChecklistDto;
}

export interface ExecutiveRegionalGrowthRowDto {
  pod_code: string;
  pod_nombre: string;
  cuentas_activas: number;
  cuentas_trial: number;
  mrr_usd: number;
  pedidos_cerrados_usd: number;
}

export interface ExecutiveProductDemandRowDto {
  item_id: string;
  sku: string;
  nombre: string;
  tipo_item: SaasCommercialItemType;
  supplier_nombre: string;
  unidades_solicitadas: number;
  total_pedidos: number;
  ingresos_usd: number;
  /** Visible exclusivamente para SAAS_OWNER (Decisión 2 del PO) */
  margen_bruto_usd?: number | null;
  margen_pct?: number | null;
}

export interface ExecutiveDirectionOverviewResponse {
  success: boolean;
  can_view_margins: boolean;
  kpis: {
    mrr_usd: number;
    arr_usd: number;
    cuentas_activas: number;
    cuentas_trial: number;
    cuentas_riesgo_pago: number;
    pedidos_cerrados_usd: number;
    pipeline_cotizaciones_usd: number;
    margen_promedio_pct?: number | null;
  };
  regional_growth: ExecutiveRegionalGrowthRowDto[];
  product_demand_ranking: ExecutiveProductDemandRowDto[];
  suppliers_summary: Array<{
    supplier_id: string;
    nombre_comercial: string;
    categoria_principal: SaasSupplierCategory;
    lead_time_dias: number;
    sla_cumplimiento_pct: number;
    pedidos_asociados: number;
  }>;
  error?: string;
}

export interface PlatformModuleRegistryEntryDto {
  module_key: string;
  nombre_ejecutivo: string;
  descripcion: string;
  plane_scope: 'CONTROL' | 'TENANT' | 'BOTH';
  workspace_group: string;
  enabled_global: boolean;
  plan_entitlements_json: Record<string, boolean>;
  sub_capabilities_json: Record<string, boolean>;
  tenant_overrides_json: Record<string, boolean>;
  updated_by?: string;
  updated_at?: string;
}

export type DynamicWorkflowFieldType =
  | 'TEXT'
  | 'TEXTAREA'
  | 'NUMBER'
  | 'SELECT'
  | 'DATE'
  | 'PHOTO_EVIDENCE'
  | 'SCIENTIFIC_READING'
  | 'ASSET_REF'
  | 'ORG_NODE_REF'
  | 'BOOLEAN';

export interface DynamicWorkflowFieldDto {
  field_key: string;
  label: string;
  field_type: DynamicWorkflowFieldType;
  required: boolean;
  options?: string[];
  min_value?: number;
  max_value?: number;
}

export interface DynamicWorkflowStateDto {
  state_key: string;
  label: string;
  responsible_role: string;
  allowed_transitions?: string[];
  require_comment?: boolean;
  is_final?: boolean;
}

export type DynamicWorkflowAutomationAction =
  | 'CREATE_CAPA_TICKET'
  | 'CREATE_SUPPORT_TICKET'
  | 'SEND_SHIFT_ALERT'
  | 'NOTIFY_SALES_OPPORTUNITY'
  | 'DISPATCH_WEBHOOK';

export type DynamicWorkflowConditionOperator = 'EQ' | 'NEQ' | 'GT' | 'LT' | 'CONTAINS';

export interface DynamicWorkflowAutomationDto {
  rule_id: string;
  trigger: 'ON_CREATE' | 'ON_STATE_CHANGE' | 'ON_FIELD_THRESHOLD';
  condition_field?: string;
  condition_operator?: DynamicWorkflowConditionOperator;
  condition_value?: string;
  action: DynamicWorkflowAutomationAction;
  action_message: string;
}

export interface DynamicWorkflowModuleDto {
  workflow_module_id: string;
  slug: string;
  nombre_ejecutivo: string;
  descripcion: string;
  target_plane: 'TENANT' | 'CONTROL';
  workspace_group: string;
  icon_name: string;
  fields_schema_json: DynamicWorkflowFieldDto[];
  workflow_states_json: DynamicWorkflowStateDto[];
  automation_rules_json: DynamicWorkflowAutomationDto[];
  expose_in_bi_canvas: boolean;
  enabled_plans_json: string[];
  activo: boolean;
  version_num: number;
  updated_at?: string;
}

export interface DynamicWorkflowStateTransitionLogDto {
  from_state: string | null;
  to_state: string;
  actor_email: string;
  actor_role: string;
  comment?: string;
  timestamp: string;
}

export interface DynamicWorkflowAutomationLogDto {
  rule_id: string;
  trigger: 'ON_CREATE' | 'ON_STATE_CHANGE' | 'ON_FIELD_THRESHOLD';
  action: DynamicWorkflowAutomationAction;
  summary: string;
  timestamp: string;
}

export interface DynamicWorkflowRecordDto {
  record_id: string;
  workflow_module_id: string;
  module_slug: string;
  tenant_id: string;
  id_planta?: string | null;
  org_node_id?: string | null;
  id_activo_ref?: string | null;
  current_state: string;
  form_data_json: Record<string, string | number | boolean | null>;
  state_history_json: DynamicWorkflowStateTransitionLogDto[];
  automation_logs_json?: DynamicWorkflowAutomationLogDto[];
  created_by_email: string;
  created_at: string;
  updated_at: string;
}

export interface EffectiveModuleResolutionDto {
  module_key: string;
  enabled: boolean;
  source: 'TENANT_OVERRIDE' | 'PLAN_ENTITLEMENT' | 'GLOBAL_SWITCH';
  sub_capabilities: Record<string, boolean>;
}

export interface NoCodeRuntimeWorkspaceResponse {
  success: boolean;
  registry: PlatformModuleRegistryEntryDto[];
  effective_modules: Record<string, EffectiveModuleResolutionDto>;
  dynamic_modules: DynamicWorkflowModuleDto[];
  error?: string;
}

/* ── Ola C4: Campos Personalizados, Equipos Multidisciplinarios, Instrumentos Calibrados y Expediente Consolidado ── */

export type MultidisciplinaryDiscipline = 'CALIDAD' | 'MANTENIMIENTO' | 'INGENIERIA' | 'PRODUCCION';

export type CustomFieldScope = 'ASSET' | 'ORG_NODE' | 'BOTH';

export type CustomFieldType = 'TEXT' | 'NUMBER' | 'SELECT' | 'DATE' | 'BOOLEAN';

export interface CustomFieldDefinitionDto {
  field_id: string;
  field_key: string;
  label: string;
  entity_scope: CustomFieldScope;
  field_type: CustomFieldType;
  required: boolean;
  options: string[];
  placeholder?: string;
  activo: boolean;
}

export interface MultidisciplinaryTeamDto {
  team_id: string;
  tenant_id?: string;
  disciplina: MultidisciplinaryDiscipline;
  nombre: string;
  lider_nombre?: string | null;
  lider_email?: string | null;
  miembros_emails: string[];
  sla_horas_objetivo: number;
  id_planta?: string | null;
  org_node_ids?: string[];
  activo: boolean;
  updated_at?: string;
}

export interface CapaRoutingHistoryEntryDto {
  at: string;
  by: string;
  from_disciplina: string;
  to_disciplina: string;
  asignado_a: string;
  nota?: string;
}

export type CalibratedInstrumentType =
  | 'MEGOHMETRO'
  | 'CAMPO_ELECTROSTATICO'
  | 'CARGA_PLACA_IONIZADOR'
  | 'VERIFICADOR_MUNEQUERA_CALZADO'
  | 'TERMOHIGROMETRO';

export type CalibratedInstrumentStatus = 'VIGENTE' | 'POR_VENCER' | 'VENCIDO' | 'FUERA_DE_SERVICIO';

export interface CalibratedInstrumentDto {
  id_instrumento: string;
  tenant_id?: string;
  id_planta?: string | null;
  org_node_id?: string | null;
  tipo_instrumento: CalibratedInstrumentType;
  marca_modelo: string;
  numero_serie: string;
  certificado_nist: string;
  laboratorio_calibracion?: string;
  fecha_calibracion: string;
  fecha_vencimiento: string;
  estado: CalibratedInstrumentStatus;
  certificado_vault_url?: string | null;
  updated_at?: string;
}

export interface ConsolidatedAuditPackFilters {
  id_planta?: string;
  org_node_id?: string;
  date_from?: string;
  date_to?: string;
}

export interface ConsolidatedAuditPackDto {
  manifest_sha256: string;
  summary: {
    tenant_id: string;
    razon_social: string;
    scope_label: string;
    generated_at_utc: string;
    generated_by: string;
    total_assets: number;
    compliant_assets: number;
    compliance_rate_pct: number;
    total_audits: number;
    audits_pass: number;
    audits_fail: number;
    total_capas: number;
    capas_closed: number;
    capas_mfa_verified: number;
    active_sops_count: number;
    instruments_total: number;
    instruments_vigentes: number;
    instruments_vencidos: number;
  };
  audits: Array<{
    id_auditoria: string;
    fecha: string;
    id_activo: string;
    descripcion_activo: string;
    planta: string;
    cuadrante_path: string;
    turno: string;
    dictamen: string;
    lectura_resumen: string;
    instrument_id?: string | null;
    instrument_nist_cert?: string | null;
    auditor: string;
  }>;
  tickets: Array<{
    id_ticket: string;
    id_activo: string;
    descripcion_activo: string;
    planta: string;
    cuadrante_path: string;
    disciplina_responsable: string;
    asignado_a: string;
    estado: string;
    origen: string;
    fecha_creacion: string;
    fecha_cierre?: string | null;
    causa_raiz: string;
    acciones_correctivas: string;
    medicion_cierre?: string | null;
    ai_quality_score?: number | null;
    sop_referencia: string;
    mfa_verified_at_utc?: string | null;
    mfa_method?: string | null;
    reparado_por?: string | null;
  }>;
  sops: Array<{
    codigo_documento: string;
    version_doc: string;
    titulo: string;
    tipo_activo_target: string;
    standard_pack_code: string;
    vigente_hasta?: string | null;
    aprobado_por: string;
    content_sha256?: string | null;
  }>;
  instruments: CalibratedInstrumentDto[];
}

/* --------------------------------------------------------------------------
 * 16. OLA C5: CONSOLA REMOTA JIT SANITIZADA & TELEMETRÍA EJECUTIVA VIVA
 * -------------------------------------------------------------------------- */

export type SupportJitConfigAssistAction =
  | 'RECOMPUTE_PREDICTIVE_RUL'
  | 'VERIFY_TOPOLOGY_SYNC'
  | 'CLEAR_EXPIRED_READ_ONLY'
  | 'RESET_WEBHOOK_FAILURES';

export interface SupportJitDiagnosticSnapshotDto {
  captured_at_utc: string;
  tenant_id: string;
  razon_social: string;
  pod_code: string;
  plan_codigo: string;
  estado_suscripcion: string;
  read_only_mode: boolean;
  rtls_health: {
    gateways_total: number;
    gateways_online: number;
    gateways_offline: number;
    active_tags: number;
    open_geofence_alerts: number;
  };
  webhooks_health: {
    endpoints_total: number;
    active_endpoints: number;
    recent_failures: number;
    last_delivery_status: string;
  };
  sso_health: {
    mappings_count: number;
    providers: string[];
    require_sso_for_qr_report: boolean;
  };
  quotas_usage: {
    sites: { used: number; max: number | null };
    assets: { used: number; max: number | null };
    users: { used: number; max: number | null };
    rtls_gateways: { used: number; max: number | null };
    ai_month: { used: number; max: number | null };
  };
  operations_health: {
    assets_total: number;
    assets_blocked: number;
    open_capas: number;
    expired_instruments: number;
    approved_sops: number;
  };
  config_assist_diff?: {
    remediation_code: SupportJitConfigAssistAction;
    summary: string;
    before: Record<string, string | number | boolean | null>;
    after: Record<string, string | number | boolean | null>;
  } | null;
}

// ============================================================================
// 🏛️ OLA C4.5 — UNIVERSAL REVISION LEDGER (IMMUTABLE Rev A/B/C + GIT DIFF + STORYTELLING)
// ============================================================================
export type RevisionEntityType =
  | 'ASSET'
  | 'CAPA_TICKET'
  | 'QUALITY_METRIC'
  | 'QUALITY_PROTOCOL'
  | 'COMMERCIAL_ORDER'
  | 'TENANT_ACCOUNT'
  | 'SUPPORT_TICKET'
  | 'SUPPORT_JIT_ACTION'
  | 'CATALOG_ITEM'
  | 'SUPPLIER'
  | 'CMS_VERSION'
  | 'WORKFLOW_RULE'
  | 'TOPOLOGY_SCHEMA'
  | 'WORK_TEAM'
  | 'RBAC_TEMPLATE'
  | 'IAM_USER_LIFECYCLE'
  | 'ROSTER_ROTATION'
  | 'DOMAIN_AREA_CONFIG';

export type RevisionChangeKind =
  | 'CREATE'
  | 'UPDATE'
  | 'STATUS_CHANGE'
  | 'WORKFLOW'
  | 'AUDIT_EVENT';

export interface RevisionLineDiffChunk {
  op: 'equal' | 'add' | 'remove';
  text: string;
}

export interface RevisionFieldDiffDto {
  field: string;
  label: string;
  kind: 'ADDED' | 'REMOVED' | 'MODIFIED' | 'UNCHANGED';
  beforeValue: string | null;
  afterValue: string | null;
  lineDiff?: RevisionLineDiffChunk[];
}

export interface RevisionRecordDto {
  revision_id: string;
  tenant_id: string;
  entity_type: RevisionEntityType;
  entity_id: string;
  entity_label: string;
  revision_number: number;
  revision_code: string; // 'Rev A', 'Rev B', 'Rev C', ...
  changed_at: string;
  actor_email: string;
  actor_role: string;
  change_reason: string;
  change_kind: RevisionChangeKind;
  snapshot_json: Record<string, unknown>;
  prev_hash: string;
  sha256_hash: string;
  diff_summary: string;
}

export interface RevisionDiffResultDto {
  entity_type: RevisionEntityType;
  entity_id: string;
  from_revision: string;
  to_revision: string;
  total_changes: number;
  added_count: number;
  removed_count: number;
  modified_count: number;
  unchanged_count: number;
  fields: RevisionFieldDiffDto[];
  chain_verified: boolean;
}

export interface RevisionIntegratedEventDto {
  event_id: string;
  kind: 'AUDIT' | 'CALIBRATION' | 'CAPA';
  date: string;
  title: string;
  detail: string;
  status: string;
  actor?: string;
}

export interface RevisionStoryChapterDto {
  revision_code: string;
  changed_at: string;
  actor_email: string;
  actor_role: string;
  change_reason: string;
  summary: string;
  highlights: string[];
}

export interface RevisionStorytellingDto {
  entity_type: RevisionEntityType;
  entity_id: string;
  entity_label: string;
  current_revision: string;
  total_revisions: number;
  headline: string;
  executive_narrative: string;
  chronological_chapters: RevisionStoryChapterDto[];
  integrated_events: RevisionIntegratedEventDto[];
}

export interface EntityRevisionHistoryResponse {
  success: boolean;
  entity_type: RevisionEntityType;
  entity_id: string;
  entity_label: string;
  chain_verified: boolean;
  broken_at_revision?: string | null;
  revisions: RevisionRecordDto[];
  latest_diff?: RevisionDiffResultDto | null;
  storytelling?: RevisionStorytellingDto | null;
  error?: string;
}

// ============================================================================
// 🏛️ OLA C6 — TOPOLOGÍA POLIMÓRFICA, IAM POR EMPLEADO, PLANTILLAS RBAC MULTI-PLANTA,
//    IMPORTACIÓN MASIVA, QR SMART ONBOARDING GATE, GOBERNANZA DE BAJAS/DIFF,
//    ROTACIÓN DINÁMICA DE TURNOS Y BLINDAJE ANTI-SUPLANTACIÓN ALCOA+
// ============================================================================

export type EmployeeAuthMethod =
  | 'SSO_OIDC'
  | 'EMPLOYEE_PIN'
  | 'NFC_BADGE_PIN'
  | 'EMPLOYEE_PASSWORD_TOTP'
  | 'EMPLOYEE_PASSKEY';

export interface TopologyLevelSpecDto {
  depth: number;
  code: string;
  label: string;
  plural_label: string;
  anchor_assets: boolean;
  anchor_audits: boolean;
  show_in_nup_labels: boolean;
  show_in_kiosk: boolean;
  show_in_bi: boolean;
  color_hex: string;
}

export interface TenantTopologySchemaDto {
  tenant_id: string;
  schema_name: string;
  preset_code: 'COMPACT_3' | 'INDUSTRIAL_5' | 'CORPORATE_7' | 'CUSTOM';
  levels: TopologyLevelSpecDto[];
  updated_at: string;
  updated_by?: string;
}

export type TeamRoutingTriggerSource =
  | 'AUDIT_FAIL'
  | 'TRIAJE_QR'
  | 'CAPA_OVERDUE'
  | 'SOP_GAP'
  | 'RTLS_ALERT';

export type TeamRoutingSeverity = 'BAJA' | 'MEDIA' | 'ALTA' | 'CRITICA';

export interface TeamEscalationRoutingRuleDto {
  rule_id: string;
  trigger_source: TeamRoutingTriggerSource;
  severity_min: TeamRoutingSeverity;
  org_node_id?: string | null;
  primary_team_id: string;
  escalate_after_hours: number;
  escalation_target_team_id?: string | null;
  notify_leader_immediately: boolean;
}

export interface TenantWorkTeamDto {
  team_id: string;
  tenant_id: string;
  team_code: string;
  nombre: string;
  especialidad_libre: string;
  legacy_disciplina?: MultidisciplinaryDiscipline | null;
  lider_employee_number?: string | null;
  lider_nombre: string;
  lider_email?: string | null;
  assigned_shift_ids: string[];
  assigned_plant_ids: string[];
  assigned_node_ids: string[];
  cover_all_plant?: boolean;
  responsible_role_template_ids?: string[];
  member_employee_numbers: string[];
  sla_horas_objetivo: number;
  routing_rules: TeamEscalationRoutingRuleDto[];
  activo: boolean;
  updated_at: string;
}

export type RbacPermissionCode =
  | 'KIOSK_AUDIT'
  | 'TRIAJE_REPORT'
  | 'CAPA_VIEW'
  | 'CAPA_RESOLVE'
  | 'CAPA_CLOSE_MFA'
  | 'ASSETS_VIEW'
  | 'ASSETS_EDIT'
  | 'QUALITY_EDIT'
  | 'SOPS_VIEW'
  | 'SOPS_APPROVE'
  | 'BI_VIEW'
  | 'ADMIN_CONFIG'
  | 'READ_ONLY'
  | 'NO_ACCESS';

export interface RbacRoleTemplateDto {
  template_id: string;
  tenant_id: string;
  code: string;
  nombre: string;
  descripcion: string;
  base_role: TenantPlaneRole;
  permissions: RbacPermissionCode[];
  default_modules: ModuleId[];
  can_sign_official: boolean;
  is_read_only: boolean;
  is_no_access: boolean;
  is_system_default: boolean;
  updated_at: string;
}

export type UserScopeAssignmentSource = 'MANUAL' | 'BULK_IMPORT' | 'SSO_MAPPING' | 'ROTATION' | 'QR_APPROVAL';

export interface UserScopeAssignmentDto {
  scope_id: string;
  plant_id: string;
  org_node_id?: string | null;
  role_template_id: string;
  effective_role: TenantPlaneRole;
  source: UserScopeAssignmentSource;
  override_sso: boolean;
  rotation_id?: string | null;
  granted_at: string;
  granted_by?: string;
}

export type OffboardingReasonCode =
  | 'RENUNCIA_VOLUNTARIA'
  | 'DESPIDO_RESCISION'
  | 'FIN_PROYECTO'
  | 'INCAPACIDAD_TEMPORAL'
  | 'TRANSFERENCIA'
  | string;

export type TenantIamUserStatus = 'ACTIVE' | 'PENDING_APPROVAL' | 'SUSPENDED' | 'OFFBOARDED';

export interface TenantIamUserDto {
  employee_number: string;
  tenant_id: string;
  nombre: string;
  email?: string | null;
  phone?: string | null;
  badge_nfc_uid?: string | null;
  badge_qr_code?: string | null;
  payroll_site_id: string;
  payroll_cost_center?: string | null;
  operational_scopes: UserScopeAssignmentDto[];
  work_team_id?: string | null;
  base_shift_id?: string | null;
  status: TenantIamUserStatus;
  offboarding_reason?: OffboardingReasonCode | null;
  offboarded_at?: string | null;
  handover_target_employee_number?: string | null;
  has_pin_configured: boolean;
  failed_pin_attempts: number;
  pin_locked_until?: string | null;
  has_web_password: boolean;
  totp_enabled: boolean;
  passkey_enrolled: boolean;
  onboarding_token_active: boolean;
  sso_provider?: string | null;
  sso_groups?: string[];
  last_sso_sync_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantIamUserSavePayload {
  employee_number: string;
  nombre: string;
  email?: string | null;
  phone?: string | null;
  badge_nfc_uid?: string | null;
  badge_qr_code?: string | null;
  payroll_site_id: string;
  payroll_cost_center?: string | null;
  operational_scopes: Array<{
    scope_id?: string;
    plant_id: string;
    org_node_id?: string | null;
    role_template_id: string;
    override_sso?: boolean;
    source?: UserScopeAssignmentSource;
  }>;
  work_team_id?: string | null;
  base_shift_id?: string | null;
  status?: TenantIamUserStatus;
  initial_pin?: string;
}

export interface BulkUserImportRowInput {
  row_number?: number;
  employee_number: string;
  nombre: string;
  email?: string | null;
  payroll_site_id: string;
  operational_scopes_raw?: string;
  role_template_code?: string;
  work_team_code?: string;
  base_shift_code?: string;
  initial_pin?: string;
  badge_nfc_uid?: string;
  status?: string;
}

export interface BulkUserDiffFieldDto {
  field: string;
  label: string;
  before_value: string | null;
  after_value: string | null;
  requires_approval: boolean;
}

export interface BulkUserMissingActiveDto {
  employee_number: string;
  nombre: string;
  email?: string | null;
  payroll_site_id: string;
  work_team_id?: string | null;
  work_team_name?: string | null;
  base_shift_id?: string | null;
  base_shift_name?: string | null;
  status: string;
}

export interface BulkUserPreviewRowDto {
  row_number: number;
  employee_number: string;
  nombre: string;
  action: 'CREATE' | 'UPDATE_DIRECT' | 'UPDATE_PENDING_APPROVAL' | 'UNCHANGED' | 'ERROR';
  is_duplicate?: boolean;
  errors: string[];
  warnings: string[];
  diffs: BulkUserDiffFieldDto[];
  normalized?: BulkUserImportRowInput;
  raw_row?: BulkUserImportRowInput;
}

export interface BulkUserImportPreviewResult {
  success: boolean;
  summary: {
    total_rows: number;
    creates: number;
    direct_updates: number;
    pending_approval_updates: number;
    unchanged: number;
    errors: number;
    duplicates?: number;
    missing_active_count?: number;
  };
  rows: BulkUserPreviewRowDto[];
  missing_active_users?: BulkUserMissingActiveDto[];
  error?: string;
}

export interface BulkUserImportCommitResult {
  success: boolean;
  created_count: number;
  updated_count: number;
  queued_approval_count: number;
  offboarding_queued_count?: number;
  skipped_error_count: number;
  created_change_request_ids: string[];
  payroll_change_alerts: number;
  error?: string;
}

export type QrOnboardingGateMode =
  | 'PRELOADED_PADRON_SSO'
  | 'FLOOR_SELF_REGISTER_APPROVAL'
  | 'CLOSED_PLANT_AUTHORIZED_ONLY';

export interface QrOnboardingGatePolicyDto {
  tenant_id: string;
  mode: QrOnboardingGateMode;
  allow_pin_self_setup_first_access: boolean;
  allow_pending_triaje_only: boolean;
  default_pending_shift_id?: string | null;
  default_pending_team_id?: string | null;
  notify_quadrant_supervisor_on_block: boolean;
  kiosk_inactivity_lock_seconds: number;
  auto_lock_after_audit: boolean;
  max_pin_attempts: number;
  pin_lockout_minutes: number;
  updated_at: string;
}

export interface SelfRegistrationLinkDto {
  link_id: string;
  tenant_id: string;
  token: string;
  label: string;
  plant_id: string;
  org_node_id?: string | null;
  shift_id?: string | null;
  work_team_id?: string | null;
  default_role_template_id?: string | null;
  expires_at?: string | null;
  activo: boolean;
  usage_count: number;
  created_at: string;
}

export interface QrOnboardingRequestDto {
  request_id: string;
  tenant_id: string;
  employee_number: string;
  nombre: string;
  email?: string | null;
  plant_id: string;
  org_node_id?: string | null;
  asset_id?: string | null;
  shift_id?: string | null;
  work_team_id?: string | null;
  source: 'QR_ASSET_SCAN' | 'SELF_REGISTER_LINK';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  assigned_role_template_id?: string | null;
  can_triaje_while_pending: boolean;
  can_sign_official: boolean;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
  created_at: string;
}

export interface QrGateEvaluateResult {
  success: boolean;
  gate_mode: QrOnboardingGateMode;
  action:
    | 'PROMPT_FIRST_ACCESS_PIN_SETUP'
    | 'PROMPT_PIN_VERIFY'
    | 'ALLOW_SELF_REGISTRATION'
    | 'PENDING_APPROVAL_TRIAJE_ONLY'
    | 'BLOCKED_NOTIFY_SUPERVISOR';
  context: {
    tenant_id: string;
    plant_id: string;
    plant_name: string;
    org_node_id?: string | null;
    quadrant_path?: string | null;
    asset_id: string;
    asset_description: string;
  };
  employee_found: boolean;
  employee_status?: TenantIamUserStatus | null;
  can_sign_official: boolean;
  can_submit_triaje: boolean;
  supervisor_notified?: boolean;
  message: string;
  error?: string;
}

export type ApprovalGuardedFieldKey =
  | 'operational_scopes'
  | 'rbac_template'
  | 'work_team_id'
  | 'payroll_site_id'
  | 'base_shift_id'
  | 'status';

export interface TenantLifecyclePolicyDto {
  tenant_id: string;
  offboarding_mode: 'IMMEDIATE_AUTO' | 'CONFIRMATION_INBOX';
  preserve_operational_scopes_on_payroll_sync: boolean;
  notify_admin_on_payroll_change: boolean;
  auto_handover_to_team_leader: boolean;
  approval_required_fields: ApprovalGuardedFieldKey[];
  offboarding_reasons: Array<{
    code: OffboardingReasonCode;
    label: string;
    active: boolean;
  }>;
  updated_at: string;
}

export interface PendingUserChangeFieldDto {
  change_id: string;
  field: ApprovalGuardedFieldKey | string;
  label: string;
  before_value: string | null;
  after_value: string | null;
  proposed_payload?: unknown;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  decided_by?: string | null;
  decided_at?: string | null;
}

export interface PendingUserChangeRequestDto {
  request_id: string;
  tenant_id: string;
  request_kind: 'ATTRIBUTE_UPDATE_DIFF' | 'OFFBOARDING_CONFIRMATION';
  source: 'SSO_SYNC' | 'BULK_EXCEL' | 'HR_RECONCILIATION' | 'MANUAL';
  employee_number: string;
  employee_name: string;
  offboarding_reason?: OffboardingReasonCode | null;
  changes: PendingUserChangeFieldDto[];
  status: 'PENDING' | 'PARTIALLY_RESOLVED' | 'APPROVED' | 'REJECTED';
  created_at: string;
  resolved_at?: string | null;
  resolved_by?: string | null;
}

export interface OffboardingHandoverResult {
  success: boolean;
  mode_executed: 'IMMEDIATE_AUTO' | 'QUEUED_CONFIRMATION';
  employee_number: string;
  offboarding_reason: OffboardingReasonCode;
  pending_request_id?: string | null;
  historical_records_preserved: {
    audits_preserved: number;
    closed_capas_preserved: number;
  };
  handover?: {
    target_team_id?: string | null;
    target_leader_employee_number?: string | null;
    target_leader_name: string;
    reassigned_open_capas: string[];
    reassigned_pending_audits: string[];
    reassigned_sop_approvals: string[];
    revision_code?: string | null;
  };
  error?: string;
}

export type RosterRotationStatus = 'SCHEDULED' | 'ACTIVE' | 'EXPIRED_RESTORED' | 'CANCELLED';

export interface RosterRotationDto {
  rotation_id: string;
  tenant_id: string;
  label: string;
  employee_numbers: string[];
  target_plant_id: string;
  target_org_node_id?: string | null;
  target_work_team_id: string;
  target_shift_id: string;
  target_role_template_id?: string | null;
  start_date: string;
  end_date: string;
  reason: string;
  status: RosterRotationStatus;
  base_snapshots: Record<
    string,
    {
      work_team_id?: string | null;
      base_shift_id?: string | null;
    }
  >;
  created_by?: string;
  created_at: string;
  restored_at?: string | null;
}

export interface RosterRotationCreatePayload {
  label?: string;
  employee_numbers: string[];
  target_plant_id: string;
  target_org_node_id?: string | null;
  target_work_team_id: string;
  target_shift_id: string;
  target_role_template_id?: string | null;
  start_date: string;
  end_date: string;
  reason?: string;
}

export type GroupAuditRecurrenceRule =
  | 'PER_SHIFT'
  | 'DAILY'
  | 'WEEKLY'
  | 'BIWEEKLY'
  | 'MONTHLY'
  | 'QUARTERLY'
  | 'SEMIANNUAL'
  | 'ANNUAL'
  | 'CUSTOM';

export type AuditPlanType = 'AUDITORIA' | 'VERIFICACION';
export type AuditPlanAssignMode = 'PERFIL' | 'EQUIPO' | 'PERSONA';
export type AuditPlanCoverageMode = 'FULL' | 'RANDOM_NO_REPEAT';
export type AuditPlanDeadlineMode = 'END_OF_SHIFT' | 'DURATION_FROM_START' | 'FIXED_CUTOFF_TIME';
export type AuditPlanDurationUnit = 'HOURS' | 'BUSINESS_DAYS';
export type AuditPlanExpiryPolicy = 'ALLOW_LATE' | 'BLOCK_AND_ESCALATE';
export type AuditPlanNotifyChannel = 'BELL' | 'INTERNAL_CHAT';
export type AuditPlanWindowStatus = 'SCHEDULED' | 'ACTIVE' | 'DUE_SOON' | 'EXPIRED';

export interface GroupAuditScheduleDto {
  schedule_id: string;
  tenant_id: string;
  nombre: string;
  plan_type?: AuditPlanType;
  checklist_id: string;
  checklist_nombre?: string;
  plant_id: string;
  org_node_id?: string | null;
  org_node_path?: string | null;
  all_plant?: boolean;
  assigned_zone_ids?: string[];
  work_team_id: string;
  assign_mode?: AuditPlanAssignMode;
  assigned_role_template_ids?: string[];
  assigned_employee_numbers?: string[];
  assignee_summary?: string;
  shift_id: string;
  shift_ids?: string[];
  recurrence_rule: GroupAuditRecurrenceRule;
  custom_interval_days?: number;
  days_of_week: number[];
  exclude_holidays?: boolean;
  coverage_mode?: AuditPlanCoverageMode;
  random_stations_per_shift?: number;
  round_audited_asset_ids?: string[];
  current_draw_asset_ids?: string[];
  round_number?: number;
  planned_count?: number;
  executed_count?: number;
  on_time_count?: number;
  late_count?: number;
  expired_count?: number;
  deadline_mode?: AuditPlanDeadlineMode;
  deadline_duration_value?: number;
  deadline_duration_unit?: AuditPlanDurationUnit;
  deadline_cutoff_time?: string;
  warning_before_minutes?: number;
  notify_channels?: AuditPlanNotifyChannel[];
  expiry_policy?: AuditPlanExpiryPolicy;
  window_started_at?: string | null;
  current_window_status?: AuditPlanWindowStatus;
  current_window_due_at?: string | null;
  remaining_minutes?: number | null;
  remaining_label?: string | null;
  window_minutes: number;
  activo: boolean;
  updated_at: string;
}

export interface ResolvedEmployeeAuditTaskDto {
  schedule_id: string;
  schedule_name: string;
  plan_type?: AuditPlanType;
  checklist_id: string;
  plant_id: string;
  org_node_id?: string | null;
  work_team_id: string;
  shift_id: string;
  inherited_via: 'BASE_TEAM' | 'ACTIVE_ROTATION';
  rotation_id?: string | null;
  due_window_label: string;
  window_status?: AuditPlanWindowStatus;
  window_label?: string;
  remaining_minutes?: number | null;
  remaining_label?: string;
  expiry_policy?: AuditPlanExpiryPolicy;
  can_execute_now?: boolean;
  would_be_late?: boolean;
}

export interface KioskPinAuthPayload {
  employee_number?: string;
  badge_code?: string;
  pin: string;
  plant_id?: string;
  asset_id?: string;
}

export interface KioskPinAuthResult {
  success: boolean;
  code?: string;
  employee_number?: string;
  nombre?: string;
  auth_method?: 'EMPLOYEE_PIN' | 'NFC_BADGE_PIN';
  effective_role?: TenantPlaneRole;
  allowed_sites?: string[];
  kiosk_session_token?: string;
  inactivity_lock_seconds?: number;
  auto_lock_after_audit?: boolean;
  remaining_attempts?: number;
  locked_until?: string | null;
  inherited_audits?: ResolvedEmployeeAuditTaskDto[];
  error?: string;
}

export interface EmployeeWebActivationPayload {
  employee_number: string;
  onboarding_token: string;
  new_password: string;
  new_pin?: string;
  enable_totp?: boolean;
  enable_passkey?: boolean;
}

export interface EmployeeWebLoginPayload {
  employee_number: string;
  password: string;
  totp_code?: string;
  passkey_assertion?: string;
  plant_id?: string;
}

export interface EmployeeStepUpMfaResult {
  success: boolean;
  verified: boolean;
  method?: 'TOTP' | 'PASSKEY' | 'PIN';
  employee_number?: string;
  verified_at_utc?: string;
  mfa_proof_token?: string;
  error?: string;
}

export interface IamOrgWorkspaceOverviewResponse {
  success: boolean;
  topology_schema: TenantTopologySchemaDto;
  work_teams: TenantWorkTeamDto[];
  role_templates: RbacRoleTemplateDto[];
  iam_users: TenantIamUserDto[];
  qr_gate_policy: QrOnboardingGatePolicyDto;
  self_registration_links: SelfRegistrationLinkDto[];
  qr_onboarding_requests: QrOnboardingRequestDto[];
  lifecycle_policy: TenantLifecyclePolicyDto;
  pending_change_requests: PendingUserChangeRequestDto[];
  roster_rotations: RosterRotationDto[];
  group_audit_schedules: GroupAuditScheduleDto[];
  error?: string;
}

// ============================================================================
// 🏛️ OLA C7 — CONFIGURACIÓN AUTÓNOMA DEL ÁREA POR DOMINIO (CONTROL PLANE)
//    Comercial y Ventas · Operativo y Mesa de Soporte · Corporativo · Superadmin
// ============================================================================

export type ControlPlaneGovernanceDomain = 'COMMERCIAL' | 'SUPPORT' | 'CORPORATE' | 'MASTER';

export type DomainPermissionAction = 'VIEW' | 'CREATE_EDIT' | 'APPROVE' | 'EXPORT';

export interface DomainSubmoduleDescriptor {
  key: string;
  label: string;
  description: string;
}

export interface DomainAccessProfileDto {
  profile_id: string;
  domain: Exclude<ControlPlaneGovernanceDomain, 'MASTER'>;
  nombre: string;
  descripcion: string;
  base_role: ControlPlaneRole;
  submodule_permissions: Record<string, DomainPermissionAction[]>;
  is_system_default: boolean;
  updated_at: string;
}

export interface DomainStaffMemberDto {
  member_id: string;
  domain: Exclude<ControlPlaneGovernanceDomain, 'MASTER'>;
  nombre: string;
  email: string;
  employee_code?: string | null;
  profile_id: string;
  region_or_portfolio: string;
  group_id?: string | null;
  status: 'ACTIVE' | 'SUSPENDED';
  corporate_access_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DomainWorkGroupDto {
  group_id: string;
  domain: Exclude<ControlPlaneGovernanceDomain, 'MASTER'>;
  nombre: string;
  descripcion: string;
  leader_member_id?: string | null;
  leader_name: string;
  regions_or_segments: string[];
  auto_assignment_rule: string;
  on_call_shift?: string | null;
  escalation_target_group_id?: string | null;
  activo: boolean;
  updated_at: string;
}

export interface CommercialDomainRulesDto {
  default_trial_days: number;
  max_discount_pct_without_approval: number;
  onboarding_approval_flow: 'AUTO_ACTIVATION' | 'SALES_MANUAL_APPROVAL';
  quote_validity_days: number;
  notify_manager_above_usd: number;
  updated_at: string;
}

export interface SupportDomainRulesDto {
  response_minutes_by_priority: {
    CRITICA: number;
    ALTA: number;
    MEDIA: number;
    BAJA: number;
  };
  resolution_hours_by_priority: {
    CRITICA: number;
    ALTA: number;
    MEDIA: number;
    BAJA: number;
  };
  temp_remote_access_max_hours: number;
  guided_ticket_questions: string[];
  auto_escalate_threshold_pct: number;
  updated_at: string;
}

export interface CorporateDomainRulesDto {
  monthly_mrr_goal_usd: number;
  min_supplier_margin_pct: number;
  auto_executive_alerts_enabled: boolean;
  churn_risk_alert_threshold_pct: number;
  approval_committee_email: string;
  updated_at: string;
}

export interface DomainAreaConfigWorkspaceResponse {
  success: boolean;
  code?: string;
  domain: ControlPlaneGovernanceDomain;
  domain_label: string;
  can_edit: boolean;
  allowed_domains: ControlPlaneGovernanceDomain[];
  submodules: DomainSubmoduleDescriptor[];
  members: DomainStaffMemberDto[];
  profiles: DomainAccessProfileDto[];
  groups: DomainWorkGroupDto[];
  commercial_rules?: CommercialDomainRulesDto;
  support_rules?: SupportDomainRulesDto;
  corporate_rules?: CorporateDomainRulesDto;
  recent_revisions: RevisionRecordDto[];
  master_summary?: {
    total_members_by_domain: Record<Exclude<ControlPlaneGovernanceDomain, 'MASTER'>, number>;
    total_profiles_by_domain: Record<Exclude<ControlPlaneGovernanceDomain, 'MASTER'>, number>;
    total_groups_by_domain: Record<Exclude<ControlPlaneGovernanceDomain, 'MASTER'>, number>;
    global_modules_count: number;
    global_modules_enabled: number;
    catalog_items_count: number;
  };
  error?: string;
}

// ============================================================================
// 🔐 ACCESO DUAL / SILENCIOSO, ACTIVACIÓN SIN CORREO Y CHAT INTERNO CONTEXTUAL
// ============================================================================

export type UnassignedCorporateUserPolicyMode =
  | 'WELCOME_BASIC_ACCESS'
  | 'GUIDED_WAITING_ROOM';

export interface AuthAccessGovernancePolicyDto {
  tenant_id: string;
  unassigned_role_mode: UnassignedCorporateUserPolicyMode;
  silent_sso_enabled: boolean;
  silent_sso_shift_hours: number;
  allow_self_registration: boolean;
  require_pin_change_on_temp_pin: boolean;
  updated_at: string;
}

export type DualLoginMethod =
  | 'EMPLOYEE_PIN'
  | 'BADGE_QR'
  | 'CORPORATE_EMAIL'
  | 'SILENT_SSO';

export type DualLoginOutcome =
  | 'AUTHENTICATED'
  | 'REQUIRE_TEMP_PIN_CHANGE'
  | 'SELF_REGISTER_ALLOWED'
  | 'SELF_REGISTER_CLOSED'
  | 'UNASSIGNED_WELCOME_BASIC'
  | 'UNASSIGNED_WAITING_ROOM'
  | 'INVALID_CREDENTIALS';

export interface DualLoginRequestDto {
  tenant_id?: string;
  method: DualLoginMethod;
  employee_number?: string;
  pin?: string;
  badge_code?: string;
  email?: string;
  password?: string;
  provider?: 'MICROSOFT' | 'GOOGLE';
  device_is_shared_kiosk?: boolean;
}

export interface DualLoginResponseDto {
  success: boolean;
  outcome: DualLoginOutcome;
  message: string;
  session?: CorporateUserSession & {
    unassigned_basic_mode?: boolean;
    silent_sso?: boolean;
    shift_session_hours?: number;
  };
  employee_number?: string | null;
  nombre?: string | null;
  email?: string | null;
  can_report_quick_failure?: boolean;
  available_plants?: Array<{ id_planta: string; nombre_planta: string }>;
  available_areas?: Array<{ id_area: string; id_planta: string; nombre_area: string }>;
  available_shifts?: Array<{ id_turno: string; nombre_turno: string }>;
  pending_request_id?: string | null;
  error?: string;
}

export type InternalChatChannelType =
  | 'ADMIN_DIRECT'
  | 'WORK_TEAM'
  | 'CORRECTIVE_ACTION';

export interface InternalChatAttachmentDto {
  id: string;
  label: string;
  url?: string;
  kind: 'IMAGE' | 'DOCUMENT' | 'LINK';
}

export interface InternalChatMessageDto {
  message_id: string;
  thread_id: string;
  sender_name: string;
  sender_employee_number?: string | null;
  sender_email?: string | null;
  sender_role_label: string;
  body: string;
  mentions: string[];
  attachments: InternalChatAttachmentDto[];
  created_at: string;
  kind: 'TEXT' | 'SYSTEM_ACTION';
  action_summary?: string | null;
}

export interface InternalChatThreadDto {
  thread_id: string;
  tenant_id: string;
  channel_type: InternalChatChannelType;
  title: string;
  subtitle?: string | null;
  plant_id?: string | null;
  plant_name?: string | null;
  area_id?: string | null;
  area_name?: string | null;
  team_id?: string | null;
  ticket_id?: string | null;
  request_id?: string | null;
  subject_employee_number?: string | null;
  subject_user_name?: string | null;
  subject_user_email?: string | null;
  status: 'OPEN' | 'RESOLVED';
  unread_count: number;
  messages: InternalChatMessageDto[];
  updated_at: string;
}

export interface ChatWebhookConnectorDto {
  provider: 'GOOGLE_CHAT' | 'MICROSOFT_TEAMS';
  enabled: boolean;
  webhook_url: string;
  channel_name: string;
  notify_access_requests: boolean;
  notify_unassigned_messages: boolean;
  notify_critical_failures: boolean;
  last_delivery_at?: string | null;
  last_delivery_status?: 'OK' | 'ERROR' | 'NEVER';
}

export interface ChatConnectorsConfigDto {
  tenant_id: string;
  connectors: ChatWebhookConnectorDto[];
  updated_at: string;
}

// ============================================================================
// 📦 ALTA Y ACTUALIZACIÓN MASIVA DE ACTIVOS (EXCEL / CSV · 2 A 10 NIVELES)
// ============================================================================

export type BulkAssetImportAction = 'CREATE' | 'UPDATE' | 'UNCHANGED' | 'ERROR';

export interface BulkAssetImportRowInput {
  row_number?: number;
  id_activo?: string;
  descripcion?: string;
  tipo_activo?: string;
  level_values?: Record<string, string>;
  org_node_path?: string;
  id_planta?: string;
  id_area?: string;
  protocolo?: string;
  id_formulario_default?: string;
  frecuencia_dias?: number | string;
  estado?: string;
  standard_pack_code?: string;
  coord_x?: number | string;
  coord_y?: number | string;
  custom_attributes?: Record<string, string | number | boolean>;
  raw_cells?: Record<string, string>;
}

export interface BulkAssetDiffFieldDto {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface BulkAssetMatchedPlanDto {
  schedule_id: string;
  nombre: string;
  plan_type: 'AUDITORIA' | 'VERIFICACION';
  checklist_id: string;
  checklist_name?: string;
  match_reason: string;
}

export interface BulkAssetPreviewRowDto {
  row_number: number;
  action: BulkAssetImportAction;
  input_id_activo: string;
  resolved_id_activo: string;
  auto_generated_id: boolean;
  descripcion: string;
  tipo_activo: string;
  estado: 'ACTIVO' | 'MANTENIMIENTO' | 'BAJA';
  frecuencia_dias: number;
  id_planta: string;
  planta_nombre: string;
  id_area: string;
  area_nombre: string;
  org_node_id: string | null;
  org_node_path: string;
  missing_location_nodes?: Array<{ depth: number; label: string; value: string; parent_label: string }>;
  id_formulario_default: string;
  protocolo_nombre: string;
  checklist_auto_assigned: boolean;
  matched_plans: BulkAssetMatchedPlanDto[];
  diffs: BulkAssetDiffFieldDto[];
  warnings: string[];
  errors: string[];
  raw_row: BulkAssetImportRowInput;
}

export interface BulkAssetImportOptionsDto {
  auto_create_missing_locations?: boolean;
  auto_assign_plan_checklist?: boolean;
}

export interface BulkAssetImportPreviewResult {
  success: boolean;
  can_auto_create_locations: boolean;
  quota: {
    current_active: number;
    max_assets: number | null;
    projected_active: number;
    exceeded: boolean;
  };
  summary: {
    total_rows: number;
    create_count: number;
    update_count: number;
    unchanged_count: number;
    error_count: number;
    plans_linked_count: number;
    missing_locations_to_create: number;
  };
  rows: BulkAssetPreviewRowDto[];
  error?: string;
}

export interface BulkAssetImportCommitResult {
  success: boolean;
  batch_id: string;
  created_count: number;
  updated_count: number;
  unchanged_count: number;
  skipped_error_count: number;
  created_nodes_count: number;
  plans_linked_count: number;
  created_assets: DashboardStationDto[];
  updated_assets: DashboardStationDto[];
  committed_assets: DashboardStationDto[];
  error_rows: BulkAssetPreviewRowDto[];
  error?: string;
}
