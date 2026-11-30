import type {
  AdminDirectoryResponse,
  AdminUserSavePayload,
  AiVaultStatusResponse,
  ApiOperationResult,
  B2BSolutionCatalogItem,
  BrandingThemeResponse,
  CapaRcaSuggestion,
  CapaRcaSuggestionRequest,
  CapaTicketsResponse,
  CopilotRagQueryRequest,
  CopilotRagQueryResponse,
  CopilotTelemetryResponse,
  DashboardSnapshotResponse,
  DashboardSyncDeltaResponse,
  EstructuraEntityPayload,
  EtlExecutionResult,
  GlobalPainTelemetryCluster,
  KioskAuditSubmissionPayload,
  KioskStationResponse,
  PredictiveAssetRisk,
  PrescriptiveRecommendation,
  PrescriptiveRecommendationStatus,
  QualityCatalogResponse,
  QualityMetricPayload,
  QualityProtocolPayload,
  ResolveCapaTicketPayload,
  SaveBrandingPayload,
  TelemetrySignalType,
  TopologyDataResponse,
  TopologyTableName,
  UserPrincipal,
} from '../contracts/sharedDomain';

export type { UserPrincipal };

/**
 * ============================================================================
 * CONTRATOS DE REPOSITORIO Y MODELOS DE DOMINIO (API-First, Zero `any`)
 * ============================================================================
 */

export interface IDashboardRepository {
  getOverview(): Promise<DashboardSnapshotResponse>;
  getSyncDelta(clientVersion: string): Promise<DashboardSyncDeltaResponse>;
}

export interface IAssetRepository {
  getAllTopology(): Promise<TopologyDataResponse>;
  saveEntity(
    table: TopologyTableName,
    item: EstructuraEntityPayload,
    idField: string
  ): Promise<ApiOperationResult>;
  deleteEntity(table: TopologyTableName, idValue: string): Promise<ApiOperationResult>;
}

export interface IQualityRepository {
  getCatalog(): Promise<QualityCatalogResponse>;
  saveMetric(metric: QualityMetricPayload): Promise<ApiOperationResult>;
  deleteMetric(metricId: string): Promise<ApiOperationResult>;
  saveProtocol(protocol: QualityProtocolPayload): Promise<ApiOperationResult>;
}

export interface ICapaRepository {
  getTickets(): Promise<CapaTicketsResponse>;
  resolveTicket(payload: ResolveCapaTicketPayload): Promise<ApiOperationResult>;
}

export interface IAdminRepository {
  getDirectory(): Promise<AdminDirectoryResponse>;
  saveUserAccess(user: AdminUserSavePayload): Promise<ApiOperationResult>;
  getBranding(): Promise<BrandingThemeResponse>;
  saveBranding(themePayload: SaveBrandingPayload): Promise<ApiOperationResult>;
  exportFlatReport(): Promise<EtlExecutionResult>;
  getAiVaultStatus(): Promise<AiVaultStatusResponse>;
  saveAiApiKey(rawKey: string): Promise<ApiOperationResult>;
  getCopilotTelemetry(): Promise<CopilotTelemetryResponse>;
}

export interface IKioskRepository {
  lookupStation(stationCode: string): Promise<KioskStationResponse>;
  submitEvaluation(auditPayload: KioskAuditSubmissionPayload): Promise<ApiOperationResult>;
}

export interface IAiIntelligenceRepository {
  queryCopilotRag(payload: CopilotRagQueryRequest): Promise<CopilotRagQueryResponse>;
  suggestCapaRootCause(payload: CapaRcaSuggestionRequest): Promise<{
    success: boolean;
    suggestions: CapaRcaSuggestion[];
  }>;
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
  ): Promise<ApiOperationResult>;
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
  upsertSolutionCatalogItem(
    solution: B2BSolutionCatalogItem
  ): Promise<{ success: boolean; id_solucion: string }>;
}
