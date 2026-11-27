import {
  B2BCommercialLead,
  B2BQuoteRequestInput,
  B2BSolutionCatalogItem,
  CapaRcaSuggestion,
  CapaRcaSuggestionRequest,
  CommercialCheckoutRequest,
  CommercialLeadCrmStatus,
  CommercialPlanTier,
  CommercialSignupRequest,
  CopilotRagQueryRequest,
  CopilotRagQueryResponse,
  CopilotStructuredResponse,
  CorporateUserSession,
  EtlExecutionResult,
  GlobalPainTelemetryCluster,
  IdentityProviderType,
  InitialWorkspacePayload,
  KnowledgeChunkInput,
  PredictiveAssetRisk,
  PrescriptiveRecommendation,
  PrescriptiveRecommendationStatus,
  RadarSaludTenant,
  SavedEtlProfile,
  SsoGroupMapping,
  SubscriptionStatus,
  SupportedCurrency,
  TelemetrySignalType,
  TenantBillingOverview,
  TenantEntitlements,
  TenantStorageConfig
} from '../types/domain';

/**
 * ============================================================================
 * 📜 CONTRATOS DEL PATRÓN REPOSITORIO (CLEAN ARCHITECTURE INTERFACES)
 * ============================================================================
 * Ningún componente visual de React ni Custom Hook conoce si la base de datos
 * subyacente es Google Apps Script (Fase Provisional) o AWS Aurora PostgreSQL.
 */

export interface ITransportAdapter {
  readonly providerName: 'GAS_BRIDGE' | 'AWS_POSTGRES_REST';
  invoke<T = any>(
    operation: string,
    args?: any[],
    options?: { silent?: boolean; skipInterceptor?: boolean }
  ): Promise<T>;
}

export interface IAuthRepository {
  getSession(updateLastAccess?: boolean, preferredIdp?: IdentityProviderType): Promise<CorporateUserSession>;
  refreshSsoToken(preferredIdp?: IdentityProviderType): Promise<CorporateUserSession>;
  verifyJwt(rawToken: string): Promise<{ valid: boolean; reason?: string; claims?: any }>;
}

export interface IDashboardRepository {
  getInitialWorkspacePayload(options?: {
    forceRefresh?: boolean;
    id_planta?: string;
    silent?: boolean;
  }): Promise<InitialWorkspacePayload>;
  getSnapshot(forceRefresh?: boolean): Promise<any>;
  getSyncDelta(clientVersion: string | number): Promise<{
    success: boolean;
    changed: boolean;
    version: number;
    modulo: string;
  }>;
}

export interface IAssetRepository {
  getTopology(): Promise<any>;
  saveEntity(table: string, item: Record<string, any>, idField: string): Promise<any>;
  deleteEntity(table: string, idValue: string): Promise<any>;
  saveCoordinates(idActivo: string, coordX: number, coordY: number, detectedAreaId?: string): Promise<any>;
  saveFloorplanConfig(idPlanta: string, configObj: Record<string, any>): Promise<any>;
}

export interface IQualityRepository {
  getCatalog(): Promise<any>;
  saveMetric(metric: Record<string, any>): Promise<any>;
  deleteMetric(idPregunta: string): Promise<any>;
  saveProtocol(protocol: Record<string, any>): Promise<any>;
}

export interface ICapaRepository {
  getTickets(): Promise<any>;
  resolveTicket(payload: Record<string, any>): Promise<any>;
}

export interface IDataHubRepository {
  getPreview(etlConfig: Partial<SavedEtlProfile>): Promise<{
    success: boolean;
    headers: string[];
    rows: any[][];
    totalRows: number;
    totalCols: number;
  }>;
  exportReport(etlConfig: Partial<SavedEtlProfile>): Promise<EtlExecutionResult>;
}

export interface IAdminRepository {
  getDirectory(): Promise<any>;
  saveUser(userPayload: Record<string, any>): Promise<any>;
  getBranding(): Promise<any>;
  saveBranding(payload: Record<string, any>): Promise<any>;
  generateCertificate(assetPayload: Record<string, any>): Promise<any>;
  getTenantEntitlements(): Promise<{ success: boolean; entitlements: TenantEntitlements }>;
  getSsoGroupMappings(): Promise<{ success: boolean; mappings: SsoGroupMapping[] }>;
  saveSsoGroupMapping(mapping: SsoGroupMapping): Promise<{ success: boolean; id_mapping?: string }>;
  getTenantStorageConfig(): Promise<{ success: boolean; storage: TenantStorageConfig }>;
}

export interface IKioskRepository {
  getStation(code: string): Promise<any>;
  submitAudit(payload: Record<string, any>): Promise<any>;
}

export interface IStorageBlobRepository {
  uploadEvidenceBlob(payload: {
    id_ticket: string;
    fileName: string;
    mimeType: string;
    base64Data: string;
  }): Promise<{ success: boolean; url: string; sha256?: string; provider?: string }>;
  uploadSopDocument(payload: {
    docTitle: string;
    fileName: string;
    mimeType: string;
    base64Data: string;
  }): Promise<{ success: boolean; url: string; sha256?: string }>;
  getSignedPreviewUrl(resourceUri: string): Promise<{ success: boolean; signedUrl: string }>;
}

export interface ILeadCaptureRepository {
  submitB2BQuoteRequest(
    payload: B2BQuoteRequestInput
  ): Promise<{ success: boolean; id_solicitud?: string; error?: string }>;
  getTenantQuoteRequests(): Promise<{ success: boolean; leads: B2BCommercialLead[] }>;
}

export interface IAiIntelligenceRepository {
  queryCopilotRag(payload: CopilotRagQueryRequest): Promise<CopilotRagQueryResponse>;
  queryAgenticCopilot(payload: CopilotRagQueryRequest): Promise<CopilotStructuredResponse>;
  suggestCapaRootCause(payload: CapaRcaSuggestionRequest): Promise<{
    success: boolean;
    suggestions: CapaRcaSuggestion[];
  }>;
  upsertTenantSopChunk(chunk: KnowledgeChunkInput): Promise<{ success: boolean; id_chunk?: string }>;
  getPredictiveDriftAlerts(filters?: { id_area?: string }): Promise<{
    success: boolean;
    predictions: PredictiveAssetRisk[];
  }>;
  getPrescriptiveRecommendations(idArea?: string): Promise<{
    success: boolean;
    recommendations: PrescriptiveRecommendation[];
  }>;
  updateRecommendationStatus(
    idRecomendacion: string,
    estado: PrescriptiveRecommendationStatus
  ): Promise<{ success: boolean }>;
}

export interface ISuperAdminAnalyticsRepository {
  getGlobalPainHeatmap(filters?: {
    tipo_senal?: TelemetrySignalType;
    tipo_activo?: string;
    industria_vertical?: string;
  }): Promise<{
    success: boolean;
    clusters: GlobalPainTelemetryCluster[];
  }>;
  getCustomerSuccessRadar(filters?: {
    org_id?: string;
    max_health_score?: number;
  }): Promise<{
    success: boolean;
    radar: RadarSaludTenant[];
  }>;
  getCommercialLeads(filters?: { estado_crm?: CommercialLeadCrmStatus }): Promise<{
    success: boolean;
    leads: B2BCommercialLead[];
  }>;
  updateCommercialLeadStatus(
    idSolicitud: string,
    estadoCrm: CommercialLeadCrmStatus
  ): Promise<{ success: boolean }>;
  getSolutionsCatalog(): Promise<{
    success: boolean;
    solutions: B2BSolutionCatalogItem[];
  }>;
  upsertSolutionCatalogItem(
    solution: B2BSolutionCatalogItem
  ): Promise<{ success: boolean; id_solucion: string }>;
  updateTenantEntitlements(
    entitlements: TenantEntitlements
  ): Promise<{ success: boolean }>;
  saveTenantStorageConfig(
    config: TenantStorageConfig
  ): Promise<{ success: boolean }>;
}

export interface IBillingRepository {
  getPlansCatalog(): Promise<{
    success: boolean;
    currencies: SupportedCurrency[];
    legal_versions: { terms_version: string; privacy_version: string; dpa_version: string };
    plans: CommercialPlanTier[];
  }>;
  signupTrialTenant(payload: CommercialSignupRequest): Promise<{
    success: boolean;
    tenant_id?: string;
    org_id?: string;
    redirect_route?: string;
    entitlements?: TenantEntitlements;
    error?: string;
  }>;
  completeCheckout(payload: CommercialCheckoutRequest): Promise<{
    success: boolean;
    redirect_route?: string;
    entitlements?: TenantEntitlements;
    error?: string;
  }>;
  getTenantBillingOverview(): Promise<TenantBillingOverview>;
  updateSubscriptionState(payload: {
    tenant_id?: string;
    estado_suscripcion: SubscriptionStatus;
  }): Promise<{ success: boolean; entitlements?: TenantEntitlements; error?: string }>;
}

export interface IEnterpriseRepositories {
  auth: IAuthRepository;
  dashboard: IDashboardRepository;
  assets: IAssetRepository;
  quality: IQualityRepository;
  capa: ICapaRepository;
  datahub: IDataHubRepository;
  admin: IAdminRepository;
  billing: IBillingRepository;
  kiosk: IKioskRepository;
  storage: IStorageBlobRepository;
  leads: ILeadCaptureRepository;
  ai: IAiIntelligenceRepository;
  superAdmin: ISuperAdminAnalyticsRepository;
}
