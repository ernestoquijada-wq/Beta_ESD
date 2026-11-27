import { ITransportClient } from '../core/transport/ITransportClient';
import {
  IAdminRepository,
  IAiIntelligenceRepository,
  IAssetRepository,
  ICapaRepository,
  IDashboardRepository,
  IKioskRepository,
  IQualityRepository,
  ISuperAdminAnalyticsRepository
} from '../domain/repositories/IRepositories';

/**
 * ============================================================================
 * IMPLEMENTACIÓN DE REPOSITORIOS AGNÓSTICOS AL PROVEEDOR
 * ============================================================================
 */
export class EnterpriseRepositories {
  public readonly dashboard: IDashboardRepository;
  public readonly assets: IAssetRepository;
  public readonly quality: IQualityRepository;
  public readonly capa: ICapaRepository;
  public readonly admin: IAdminRepository;
  public readonly kiosk: IKioskRepository;
  public readonly ai: IAiIntelligenceRepository;
  public readonly superAdmin: ISuperAdminAnalyticsRepository;

  constructor(private readonly transport: ITransportClient) {
    this.dashboard = {
      getOverview: () => this.transport.invoke('getDashboardData'),
      getSyncDelta: (clientVersion: string) =>
        this.transport.invoke('getSyncDelta', [clientVersion], { silent: true })
    };

    this.assets = {
      getAllTopology: () => this.transport.invoke('getEstructuraData'),
      saveEntity: (table, item, idField) =>
        this.transport.invoke('saveEstructuraItem', [table, item, idField]),
      deleteEntity: (table, idValue) =>
        this.transport.invoke('deleteEstructuraItem', [table, idValue])
    };

    this.quality = {
      getCatalog: () => this.transport.invoke('getCalidadData'),
      saveMetric: (metric) => this.transport.invoke('savePregunta', [metric]),
      deleteMetric: (metricId) => this.transport.invoke('deletePregunta', [metricId]),
      saveProtocol: (protocol) => this.transport.invoke('saveFormulario', [protocol])
    };

    this.capa = {
      getTickets: () => this.transport.invoke('getTicketsData'),
      resolveTicket: (payload) => this.transport.invoke('resolveTicket', [payload])
    };

    this.admin = {
      getDirectory: () => this.transport.invoke('getAdminData'),
      saveUserAccess: (user) => this.transport.invoke('saveUser', [user]),
      getBranding: () => this.transport.invoke('getBrandingTheme'),
      saveBranding: (payload) => this.transport.invoke('saveBrandingTheme', [payload]),
      exportFlatReport: () => this.transport.invoke('exportFlatReport'),
      getAiVaultStatus: () => this.transport.invoke('getAPIConfig', [], { silent: true }),
      saveAiApiKey: (rawKey) => this.transport.invoke('saveAPIConfig', [rawKey]),
      getCopilotTelemetry: () => this.transport.invoke('getCopilotAnalytics', [], { silent: true })
    };

    this.kiosk = {
      lookupStation: (code) => this.transport.invoke('getAssetForKiosk', [code]),
      submitEvaluation: (payload) => this.transport.invoke('saveKioskAudit', [payload])
    };

    this.ai = {
      queryCopilotRag: (payload) => this.transport.invoke('queryCopilotRagV2', [payload]),
      suggestCapaRootCause: (payload) =>
        this.transport.invoke('suggestCapaRootCause', [payload], { silent: true }),
      getPredictiveDriftAlerts: (filters) =>
        this.transport.invoke('getPredictiveDriftAlerts', [filters || {}], { silent: true }),
      getPrescriptiveRecommendations: (idArea) =>
        this.transport.invoke('getPrescriptiveRecommendations', [idArea || ''], { silent: true }),
      updateRecommendationStatus: (idRecomendacion, estado) =>
        this.transport.invoke('updateRecommendationStatus', [idRecomendacion, estado], { silent: true })
    };

    this.superAdmin = {
      getGlobalPainHeatmap: (filters) =>
        this.transport.invoke('getGlobalPainHeatmap', [filters || {}], { silent: true }),
      upsertSolutionCatalogItem: (solution) =>
        this.transport.invoke('upsertSolutionCatalogItem', [solution])
    };
  }
}
