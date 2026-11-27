/**
 * ============================================================================
 * CONTRATOS DE REPOSITORIO Y MODELOS DE DOMINIO (API-First)
 * ============================================================================
 */
export interface UserPrincipal {
  email: string;
  rol: 'SAAS_OWNER' | 'CLIENT_ADMIN' | 'ADMIN' | 'SUPERVISOR' | 'TECNICO_CAPA' | 'AUDITOR';
  plane?: 'CONTROL' | 'TENANT';
  org_id?: string;
  id_cliente: string;
  id_planta: string;
  modulos_permitidos: string[];
  jwtToken?: string;
  ssoProvider?: string;
}

export interface IDashboardRepository {
  getOverview(): Promise<any>;
  getSyncDelta(clientVersion: string): Promise<{ changed: boolean; version: string }>;
}

export interface IAssetRepository {
  getAllTopology(): Promise<any>;
  saveEntity(table: string, item: any, idField: string): Promise<any>;
  deleteEntity(table: string, idValue: string): Promise<any>;
}

export interface IQualityRepository {
  getCatalog(): Promise<any>;
  saveMetric(metric: any): Promise<any>;
  deleteMetric(metricId: string): Promise<any>;
  saveProtocol(protocol: any): Promise<any>;
}

export interface ICapaRepository {
  getTickets(): Promise<any>;
  resolveTicket(payload: any): Promise<any>;
}

export interface IAdminRepository {
  getDirectory(): Promise<any>;
  saveUserAccess(user: any): Promise<any>;
  getBranding(): Promise<any>;
  saveBranding(themePayload: any): Promise<any>;
  exportFlatReport(): Promise<any>;
  getAiVaultStatus(): Promise<any>;
  saveAiApiKey(rawKey: string): Promise<any>;
  getCopilotTelemetry(): Promise<any>;
}

export interface IKioskRepository {
  lookupStation(stationCode: string): Promise<any>;
  submitEvaluation(auditPayload: any): Promise<any>;
}

export interface IAiIntelligenceRepository {
  queryCopilotRag(payload: {
    pregunta: string;
    modulo_contexto: string;
    id_activo?: string;
    tipo_activo?: string;
  }): Promise<any>;
  suggestCapaRootCause(payload: {
    id_ticket?: string;
    id_activo?: string;
    tipo_activo_snapshot?: string;
    sintoma_notas: string;
    limit?: number;
  }): Promise<any>;
  getPredictiveDriftAlerts(filters?: { id_area?: string }): Promise<any>;
  getPrescriptiveRecommendations(idArea?: string): Promise<any>;
  updateRecommendationStatus(idRecomendacion: string, estado: string): Promise<any>;
}

export interface ISuperAdminAnalyticsRepository {
  getGlobalPainHeatmap(filters?: {
    tipo_senal?: string;
    tipo_activo?: string;
    industria_vertical?: string;
  }): Promise<any>;
  upsertSolutionCatalogItem(solution: Record<string, any>): Promise<any>;
}
