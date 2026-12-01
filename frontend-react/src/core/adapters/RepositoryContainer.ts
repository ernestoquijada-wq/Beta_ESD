import { IEnterpriseRepositories, ITransportAdapter } from '../contracts/IRepositories';
import { IdentityBrokerService } from '../security/IdentityBrokerService';
import { getViteEnv } from '../config/viteEnv';
import { AwsPostgresRestAdapter } from './AwsPostgresRestAdapter';
import { GasBridgeAdapter } from './GasBridgeAdapter';

/**
 * ============================================================================
 * 🏭 CONTENEDOR DE INYECCIÓN DE DEPENDENCIAS (REPOSITORY FACTORY)
 * ============================================================================
 * Conmuta entre el adaptador provisional de Google Apps Script (`GAS_BRIDGE`)
 * y el adaptador definitivo de AWS Aurora PostgreSQL (`AWS_POSTGRES_REST`)
 * usando `VITE_API_PROVIDER`, sin modificar ni un solo componente React.
 */
export function createEnterpriseRepositoryContainer(): {
  identityBroker: IdentityBrokerService;
  adapter: ITransportAdapter;
  repositories: IEnterpriseRepositories;
} {
  const identityBroker = new IdentityBrokerService();
  const configuredProvider = getViteEnv('VITE_API_PROVIDER', 'GAS_BRIDGE');

  const adapter: ITransportAdapter =
    configuredProvider === 'AWS_POSTGRES_REST'
      ? new AwsPostgresRestAdapter(identityBroker)
      : new GasBridgeAdapter(identityBroker);

  const repositories: IEnterpriseRepositories = {
    auth: {
      getSession: (updateLastAccess = true, preferredIdp) =>
        adapter.invoke('getUserSession', [updateLastAccess, preferredIdp || '']),
      refreshSsoToken: (preferredIdp) =>
        adapter.invoke('refreshCorporateSsoToken', [preferredIdp || '']),
      verifyJwt: (rawToken) =>
        adapter.invoke('verifyCorporateJwtToken', [rawToken], { silent: true })
    },
    dashboard: {
      getInitialWorkspacePayload: (options) =>
        adapter.invoke(
          'getInitialWorkspacePayload',
          [{ forceRefresh: Boolean(options?.forceRefresh), id_planta: options?.id_planta || '' }],
          { silent: Boolean(options?.silent) }
        ),
      getSnapshot: (forceRefresh = false) => adapter.invoke('getDashboardData', [Boolean(forceRefresh)]),
      getSyncDelta: (clientVersion) =>
        adapter.invoke('getSyncDelta', [clientVersion], { silent: true })
    },
    assets: {
      getTopology: () => adapter.invoke('getEstructuraData'),
      saveEntity: (table, item, idField) =>
        adapter.invoke('saveEstructuraItem', [table, item, idField]),
      deleteEntity: (table, idValue) =>
        adapter.invoke('deleteEstructuraItem', [table, idValue]),
      saveCoordinates: (idActivo, coordX, coordY, detectedAreaId) =>
        adapter.invoke('saveStationCoordinates', [idActivo, coordX, coordY, detectedAreaId]),
      saveFloorplanConfig: (idPlanta, configObj) =>
        adapter.invoke('saveFloorplanConfig', [idPlanta, configObj])
    },
    quality: {
      getCatalog: () => adapter.invoke('getCalidadData'),
      saveMetric: (metric) => adapter.invoke('savePregunta', [metric]),
      deleteMetric: (idPregunta) => adapter.invoke('deletePregunta', [idPregunta]),
      saveProtocol: (protocol) => adapter.invoke('saveFormulario', [protocol]),
      deleteProtocol: (idFormulario) => adapter.invoke('deleteFormulario', [idFormulario])
    },
    capa: {
      getTickets: () => adapter.invoke('getTicketsData'),
      resolveTicket: (payload) => adapter.invoke('resolveTicket', [payload])
    },
    datahub: {
      getPreview: (etlConfig) => adapter.invoke('getEtlPreviewData', [etlConfig]),
      exportReport: (etlConfig) => adapter.invoke('exportFlatReport', [etlConfig]),
      getWebhooks: () => adapter.invoke('getTenantWebhooks', [], { silent: true }),
      saveWebhook: (payload) => adapter.invoke('saveTenantWebhook', [payload]),
      deleteWebhook: (idWebhook) => adapter.invoke('deleteTenantWebhook', [idWebhook]),
      testWebhook: (idWebhook) => adapter.invoke('testTenantWebhook', [idWebhook])
    },
    admin: {
      getDirectory: () => adapter.invoke('getAdminData'),
      saveUser: (userPayload) => adapter.invoke('saveUser', [userPayload]),
      deleteUser: (email) => adapter.invoke('deleteUser', [email]),
      getAuditTrail: () => adapter.invoke('getAuditTrail', [], { silent: true }),
      getAiApiConfig: () => adapter.invoke('getAPIConfig', [], { silent: true }),
      saveAiApiConfig: (apiKey) => adapter.invoke('saveAPIConfig', [apiKey]),
      getCopilotAnalytics: () => adapter.invoke('getCopilotAnalytics', [], { silent: true }),
      getBranding: () => adapter.invoke('getBrandingTheme'),
      saveBranding: (payload) => adapter.invoke('saveBrandingTheme', [payload]),
      generateCertificate: (assetPayload) =>
        adapter.invoke('generateStationCertificate', [assetPayload]),
      getTenantEntitlements: () =>
        adapter.invoke('getTenantEntitlements', [], { silent: true }),
      getSsoGroupMappings: () =>
        adapter.invoke('getSsoGroupMappings', [], { silent: true }),
      saveSsoGroupMapping: (mapping) =>
        adapter.invoke('saveSsoGroupMapping', [mapping]),
      getTenantStorageConfig: () =>
        adapter.invoke('getTenantStorageConfig', [], { silent: true }),
      getPlantShifts: (idPlanta) =>
        adapter.invoke('getPlantShifts', [idPlanta || ''], { silent: true }),
      savePlantShift: (shift) =>
        adapter.invoke('savePlantShift', [shift]),
      deletePlantShift: (idTurno) =>
        adapter.invoke('deletePlantShift', [idTurno]),
      getNotifications: (filters) =>
        adapter.invoke('getEsdNotifications', [filters || {}], { silent: true }),
      evaluateScheduledNotifications: () =>
        adapter.invoke('evaluateScheduledNotifications', []),
      markNotificationRead: (idNotificacion) =>
        adapter.invoke('markNotificationRead', [idNotificacion], { silent: true }),
      getLabelTemplates: () =>
        adapter.invoke('getLabelTemplates', [], { silent: true }),
      saveLabelTemplate: (template) =>
        adapter.invoke('saveLabelTemplate', [template]),
      deleteLabelTemplate: (idPlantilla) =>
        adapter.invoke('deleteLabelTemplate', [idPlantilla])
    },
    billing: {
      getPlansCatalog: () => adapter.invoke('getCommercialPlansCatalog', [], { silent: true }),
      signupTrialTenant: (payload) => adapter.invoke('provisionCommercialTrialSignup', [payload]),
      completeCheckout: (payload) => adapter.invoke('completeCommercialCheckout', [payload]),
      getTenantBillingOverview: () => adapter.invoke('getTenantBillingOverview', [], { silent: true }),
      updateSubscriptionState: (payload) => adapter.invoke('updateTenantSubscriptionState', [payload])
    },
    kiosk: {
      getStation: (code) => adapter.invoke('getAssetForKiosk', [code]),
      submitAudit: (payload) => adapter.invoke('saveKioskAudit', [payload])
    },
    storage: {
      uploadEvidenceBlob: (payload) => adapter.invoke('uploadEvidenceBlob', [payload]),
      uploadSopDocument: (payload) => adapter.invoke('uploadSopDocument', [payload]),
      getSignedPreviewUrl: (resourceUri) =>
        adapter.invoke('getSignedPreviewUrl', [resourceUri], { silent: true })
    },
    leads: {
      submitB2BQuoteRequest: (payload) => adapter.invoke('submitB2BQuoteRequest', [payload]),
      getTenantQuoteRequests: () =>
        adapter.invoke('getTenantQuoteRequests', [], { silent: true })
    },
    ai: {
      queryCopilotRag: (payload) => adapter.invoke('queryCopilotRagV2', [payload]),
      queryAgenticCopilot: (payload) => adapter.invoke('queryAgenticCopilot', [payload]),
      suggestCapaRootCause: (payload) =>
        adapter.invoke('suggestCapaRootCause', [payload], { silent: true }),
      upsertTenantSopChunk: (chunk) => adapter.invoke('upsertTenantSopChunk', [chunk]),
      getPredictiveDriftAlerts: (filters) =>
        adapter.invoke('getPredictiveDriftAlerts', [filters || {}], { silent: true }),
      getPrescriptiveRecommendations: (idArea) =>
        adapter.invoke('getPrescriptiveRecommendations', [idArea || ''], { silent: true }),
      updateRecommendationStatus: (idRecomendacion, estado) =>
        adapter.invoke('updateRecommendationStatus', [idRecomendacion, estado], { silent: true })
    },
    superAdmin: {
      getGlobalPainHeatmap: (filters) =>
        adapter.invoke('getGlobalPainHeatmap', [filters || {}], { silent: true }),
      getCustomerSuccessRadar: (filters) =>
        adapter.invoke('getCustomerSuccessRadar', [filters || {}], { silent: true }),
      getCommercialLeads: (filters) =>
        adapter.invoke('getCommercialLeads', [filters || {}], { silent: true }),
      updateCommercialLeadStatus: (idSolicitud, estadoCrm) =>
        adapter.invoke('updateCommercialLeadStatus', [idSolicitud, estadoCrm]),
      getSolutionsCatalog: () =>
        adapter.invoke('getSolutionsCatalog', [], { silent: true }),
      upsertSolutionCatalogItem: (solution) =>
        adapter.invoke('upsertSolutionCatalogItem', [solution]),
      updateTenantEntitlements: (entitlements) =>
        adapter.invoke('updateTenantEntitlements', [entitlements]),
      saveTenantStorageConfig: (config) =>
        adapter.invoke('saveTenantStorageConfig', [config])
    }
  };

  return {
    identityBroker,
    adapter,
    repositories
  };
}
