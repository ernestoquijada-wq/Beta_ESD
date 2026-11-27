/**
 * ============================================================================
 * 🏛️ MODELOS DE DOMINIO Y CONTRATOS DTO — ESD CONTROL SAAS
 * ============================================================================
 */

export type PlaneScope = 'CONTROL' | 'TENANT';

export type ControlPlaneRole = 'SAAS_OWNER' | 'SAAS_CS_ANALYST' | 'SAAS_SUPPORT';

export type TenantPlaneRole = 'CLIENT_ADMIN' | 'ADMIN' | 'SUPERVISOR' | 'TECNICO_CAPA' | 'AUDITOR';

export type CorporateRole = ControlPlaneRole | TenantPlaneRole;

export type ModuleId =
  | 'dashboard'
  | 'kiosco'
  | 'estructura'
  | 'calidad'
  | 'capa'
  | 'datahub'
  | 'admin'
  | 'billing'
  | 'copiloto_ia'
  | 'control_plane';

export type IdentityProviderType =
  | 'MICROSOFT_ENTRA_OIDC'
  | 'MICROSOFT_ENTRA_SAML'
  | 'GOOGLE_WORKSPACE_OIDC'
  | 'OKTA_SAML'
  | 'AWS_COGNITO_SAML';

/**
 * Payload de Custom Claims inyectados en el JWT por el Identity Broker (Pre-Token Hook)
 */
export interface CorporateJwtClaims {
  iss: string;
  sub: string;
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

export interface ModuleFeatureFlag {
  enabled: boolean;
  locked_core?: boolean;
  label: string;
  description: string;
  sub_features?: Record<string, boolean>;
}

export interface TenantFeatureFlagsConfig {
  schema_version: 'saas-tenant-config-v3';
  modules: Record<ModuleId, ModuleFeatureFlag>;
}

export interface EtlColumnMapping {
  key: string;
  label: string;
  alias: string;
  enabled: boolean;
}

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

/**
 * ============================================================================
 * 📊 ANALÍTICA AVANZADA & MOTOR DE EXPORTACIÓN SEGMENTADO (ENTERPRISE V3)
 * ============================================================================
 */

export type ParetoSliceKey = 'ESTACION' | 'PLANTA' | 'TURNO' | 'CICLO';

export type HeatmapModeKey = 'ZONA_FECHA' | 'ZONA_TURNO';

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

/**
 * ============================================================================
 * 🧠 NÚCLEO HÍBRIDO IA (PGVECTOR RAG V2 + RCA + DERIVA LOG10 + PRESCRIPTIVO B2B)
 * ============================================================================
 */

export type RagSourceScope = 'TENANT_SOP' | 'GLOBAL_STANDARD' | 'VALIDATED_CAPA';

export interface RagCitationChunk {
  source_scope: RagSourceScope;
  priority_tier: 1 | 2 | 3;
  citation_ref: string;
  doc_title: string;
  excerpt_text: string;
  similitud_coseno: number;
  weighted_score: number;
}

export interface CopilotRagQueryRequest {
  pregunta: string;
  modulo_contexto: ModuleId | string;
  id_activo?: string;
  tipo_activo?: string;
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

export type TelemetrySignalType = 'CAPA_CLUSTER' | 'PREDICTIVE_DRIFT' | 'KNOWLEDGE_GAP';

export interface GlobalPainTelemetryCluster {
  id_registro: string;
  periodo_semana: string;
  region_macro: string;
  industria_vertical: string;
  tipo_senal: TelemetrySignalType;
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
  };
}

export interface B2BSolutionCatalogItem {
  id_solucion: string;
  categoria: PrescriptiveCategory;
  titulo_prescriptivo: string;
  resumen_tecnico?: string;
  mensaje_plantilla: string;
  sku_o_servicio_ref?: string;
  precio_referencia_usd?: number | null;
  accion_cta_json: {
    tipo: string;
    label: string;
    url?: string;
  };
  trigger_rules_json: {
    tipo_activo?: string;
    min_fallas_30d?: number;
    min_drift_log10?: number;
  };
  trigger_pattern_text: string;
  similitud_minima: number;
  prioridad_ranking: number;
  activo: boolean;
}

/**
 * ============================================================================
 * 🏛️ CONTROL PLANE, RADAR CS, SSO GOVERNANCE, BYOS & LEAD CAPTURE B2B
 * ============================================================================
 */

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
  legal_consent: ClickwrapLegalConsent;
}

export interface CommercialCheckoutRequest {
  tenant_id?: string;
  plan_codigo: string;
  currency_code: SupportedCurrency;
  billing_cycle: BillingCycle;
  billing_email: string;
  card_brand: string;
  card_last4: string;
}

export interface TenantBillingInvoice {
  id_invoice: string;
  tenant_id: string;
  plan_codigo: string;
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
  precedence_order: number;
  activo: boolean;
}

export type StorageCustodyProvider =
  | 'MANAGED_S3_KMS'
  | 'BYOS_GOOGLE_DRIVE'
  | 'BYOS_MS_SHAREPOINT';

export interface TenantStorageConfig {
  tenant_id: string;
  storage_provider: StorageCustodyProvider;
  kms_key_arn?: string | null;
  external_drive_root_id?: string | null;
  enforce_sha256_integrity: boolean;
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

export interface B2BQuoteRequestInput {
  id_solucion: string;
  origen_disparo: LeadOriginSource;
  id_activo_origen?: string;
  id_ticket_origen?: string;
  notas_usuario?: string;
  contexto_tecnico_json: {
    tipo_activo?: string;
    sintoma_detectado?: string;
    lectura_fuera_rango?: string;
    lectura_log10?: number | null;
    similitud_catalogo?: number;
    incidencias_30d_site?: number;
  };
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
  contexto_tecnico_json: Record<string, any>;
  notas_usuario?: string | null;
  estado_crm: CommercialLeadCrmStatus;
  created_at: string;
}

export type AgenticToolName =
  | 'get_site_compliance_kpis'
  | 'get_asset_technical_dossier'
  | 'get_predictive_log10_alerts'
  | 'search_hierarchical_rag'
  | 'match_prescriptive_b2b_solution'
  | 'prepare_b2b_quote_draft';

export interface CopilotStructuredResponse {
  success: boolean;
  summary_markdown: string;
  severity_badge: 'INFO' | 'BAJO' | 'MEDIO' | 'ALTO' | 'CRITICO';
  procedure_steps: string[];
  live_metrics_cards: Array<{
    label: string;
    value: string;
    status: 'OK' | 'WARNING' | 'FAIL' | 'CRITICAL';
  }>;
  citations: RagCitationChunk[];
  tools_executed: AgenticToolName[];
  cache_hit: boolean;
  is_knowledge_gap: boolean;
  b2b_recommendation?: {
    id_solucion: string;
    titulo_prescriptivo: string;
    categoria: PrescriptiveCategory;
    sku_o_servicio_ref?: string;
    match_score: number;
    cta_label: string;
  } | null;
  error?: string;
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

export interface WorkspacePlantCatalogItem {
  id_planta: string;
  nombre_planta: string;
  ubicacion?: string;
  activo?: string;
  config_mapa?: Record<string, any> | null;
}

export interface WorkspaceAreaCatalogItem {
  id_area: string;
  id_planta: string;
  nombre_area: string;
  color_etiqueta?: string;
}

export interface WorkspaceCatalogs {
  plantas: WorkspacePlantCatalogItem[];
  areas: WorkspaceAreaCatalogItem[];
  formularios?: Array<{
    id_formulario: string;
    nombre_formulario: string;
    descripcion?: string;
  }>;
}

export interface InitialWorkspacePayload {
  success: boolean;
  userSession: CorporateUserSession;
  brandingTheme: {
    primario?: string;
    color_primario?: string;
    ui?: Record<string, any> & {
      feature_flags?: TenantFeatureFlagsConfig;
      etl_profiles?: SavedEtlProfile[];
      theme_mode?: 'light' | 'dark';
      color_primario?: string;
      tokens?: { colors?: { primary?: string } };
    };
  };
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
