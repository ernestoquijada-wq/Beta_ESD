import { IEnterpriseRepositories, ITransportAdapter } from '../contracts/IRepositories';
import { IdentityBrokerService } from '../security/IdentityBrokerService';
import { AwsPostgresRestAdapter } from './AwsPostgresRestAdapter';

/**
 * ============================================================================
 * 🏭 CONTENEDOR DE INYECCIÓN DE DEPENDENCIAS (REPOSITORY FACTORY)
 * ============================================================================
 * Inyecta el canal de transporte oficial Cloud-Native (`AWS_POSTGRES_REST`)
 * sobre REST/JSON (API local `http://localhost:4000/v1` o AWS API Gateway +
 * Aurora PostgreSQL con RLS).
 */
export function createEnterpriseRepositoryContainer(): {
  identityBroker: IdentityBrokerService;
  adapter: ITransportAdapter;
  repositories: IEnterpriseRepositories;
} {
  const identityBroker = new IdentityBrokerService();
  const adapter: ITransportAdapter = new AwsPostgresRestAdapter(identityBroker);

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
        adapter.invoke('saveFloorplanConfig', [idPlanta, configObj]),
      getLifecycleProfile: (idActivo) =>
        adapter.invoke('getAssetLifecycleProfile', [idActivo], { silent: true }),
      schedulePreventiveOrder: (payload) =>
        adapter.invoke('schedulePreventiveOrder', [payload]),
      getSignedTriajeLink: (idActivo) =>
        adapter.invoke('getSignedTriajeLink', [idActivo], { silent: true }),
      previewBulkAssetsImport: (payload) =>
        adapter.invoke('previewBulkAssetsImport', [payload]),
      commitBulkAssetsImport: (payload) =>
        adapter.invoke('commitBulkAssetsImport', [payload]),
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
      resolveTicket: (payload) => adapter.invoke('resolveTicket', [payload]),
      requestStepUpMfaChallenge: (action) =>
        adapter.invoke('requestStepUpMfaChallenge', [{ action: action || 'CAPA_CLOSURE' }]),
      addComment: (payload) => adapter.invoke('addCapaComment', [payload]),
      routeTicket: (payload) => adapter.invoke('routeCapaTicket', [payload]),
      getTriajeFindings: () => adapter.invoke('getTriajeFindings', [], { silent: true }),
      submitTriajeReport: (payload) => adapter.invoke('submitTriajeReport', [payload]),
      resolveTriajeFinding: (payload) => adapter.invoke('resolveTriajeFinding', [payload])
    },
    datahub: {
      getPreview: (etlConfig) => adapter.invoke('getEtlPreviewData', [etlConfig]),
      exportReport: (etlConfig) => adapter.invoke('exportFlatReport', [etlConfig]),
      generateConsolidatedAuditPack: (filters) =>
        adapter.invoke('generateConsolidatedAuditPack', [filters || {}]),
      getWebhooks: () => adapter.invoke('getTenantWebhooks', [], { silent: true }),
      saveWebhook: (payload) => adapter.invoke('saveTenantWebhook', [payload]),
      deleteWebhook: (idWebhook) => adapter.invoke('deleteTenantWebhook', [idWebhook]),
      testWebhook: (idWebhook) => adapter.invoke('testTenantWebhook', [idWebhook]),
      getBiCanvasWorkspace: (planeScope) =>
        adapter.invoke('getBiCanvasWorkspace', [planeScope || 'TENANT'], { silent: true }),
      saveBiCustomDashboard: (payload) =>
        adapter.invoke('saveBiCustomDashboard', [payload]),
      deleteBiCustomDashboard: (dashboardId, planeScope) =>
        adapter.invoke('deleteBiCustomDashboard', [dashboardId, planeScope || 'TENANT']),
      executeBiCanvasQuery: (request) =>
        adapter.invoke('executeBiCanvasQuery', [request], { silent: true }),
      listBiReadOnlyTokens: () =>
        adapter.invoke('listBiReadOnlyTokens', [], { silent: true }),
      createBiReadOnlyToken: (payload) =>
        adapter.invoke('createBiReadOnlyToken', [payload]),
      revokeBiReadOnlyToken: (tokenId) =>
        adapter.invoke('revokeBiReadOnlyToken', [tokenId])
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
        adapter.invoke('deleteLabelTemplate', [idPlantilla]),
      getTriajePolicy: () =>
        adapter.invoke('getTriajePolicy', [], { silent: true }),
      saveTriajePolicy: (policy) =>
        adapter.invoke('saveTriajePolicy', [policy]),
      getTenantAiGovernance: () =>
        adapter.invoke('getTenantAiGovernance', [], { silent: true }),
      saveTenantAiGovernance: (payload) =>
        adapter.invoke('saveTenantAiGovernance', [payload]),
      getReportExportPolicy: () =>
        adapter.invoke('getReportExportPolicy', [], { silent: true }),
      saveReportExportPolicy: (policy) =>
        adapter.invoke('saveReportExportPolicy', [policy]),
      getOrgHierarchyAndSequences: () =>
        adapter.invoke('getOrgHierarchyAndSequences', [], { silent: true }),
      saveOrgLevelLabels: (labels) =>
        adapter.invoke('saveOrgLevelLabels', [labels]),
      saveOrgHierarchyNode: (payload) =>
        adapter.invoke('saveOrgHierarchyNode', [payload]),
      deleteOrgHierarchyNode: (nodeId) =>
        adapter.invoke('deleteOrgHierarchyNode', [nodeId]),
      saveAssetSequenceScope: (payload) =>
        adapter.invoke('saveAssetSequenceScope', [payload]),
      previewNextScopedAssetId: (scopeKey) =>
        adapter.invoke('previewNextScopedAssetId', [scopeKey], { silent: true }),
      getCustomFieldDefinitions: () =>
        adapter.invoke('getCustomFieldDefinitions', [], { silent: true }),
      saveCustomFieldDefinition: (payload) =>
        adapter.invoke('saveCustomFieldDefinition', [payload]),
      deleteCustomFieldDefinition: (fieldId) =>
        adapter.invoke('deleteCustomFieldDefinition', [fieldId]),
      getMultidisciplinaryTeams: () =>
        adapter.invoke('getMultidisciplinaryTeams', [], { silent: true }),
      saveMultidisciplinaryTeam: (payload) =>
        adapter.invoke('saveMultidisciplinaryTeam', [payload]),
      deleteMultidisciplinaryTeam: (teamId) =>
        adapter.invoke('deleteMultidisciplinaryTeam', [teamId]),
      getCalibratedInstruments: (filters) =>
        adapter.invoke('getCalibratedInstruments', [filters || {}], { silent: true }),
      saveCalibratedInstrument: (payload) =>
        adapter.invoke('saveCalibratedInstrument', [payload]),
      deleteCalibratedInstrument: (idInstrumento) =>
        adapter.invoke('deleteCalibratedInstrument', [idInstrumento])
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
      listTenantSops: () => adapter.invoke('listTenantSops', [], { silent: true }),
      uploadTenantSop: (payload) => adapter.invoke('uploadTenantSop', [payload]),
      updateTenantSopStatus: (payload) => adapter.invoke('updateTenantSopStatus', [payload]),
      deleteTenantSop: (idSopDoc) => adapter.invoke('deleteTenantSop', [idSopDoc]),
      getMatchingSopsForAsset: (params) =>
        adapter.invoke('getMatchingSopsForAsset', [params || {}], { silent: true }),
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
        adapter.invoke('saveTenantStorageConfig', [config]),
      getDualCommercialRadar: () =>
        adapter.invoke('getDualCommercialRadar', [], { silent: true }),
      getSaasStaffAndPods: () =>
        adapter.invoke('getSaasStaffAndPods', [], { silent: true }),
      saveRegionalPod: (pod) =>
        adapter.invoke('saveRegionalPod', [pod]),
      saveSaasStaffMember: (staff) =>
        adapter.invoke('saveSaasStaffMember', [staff]),
      getAiPlatformConfig: () =>
        adapter.invoke('getAiPlatformConfig', [], { silent: true }),
      saveAiModelRegistryEntry: (entry) =>
        adapter.invoke('saveAiModelRegistryEntry', [entry]),
      deleteAiModelRegistryEntry: (registryId) =>
        adapter.invoke('deleteAiModelRegistryEntry', [registryId]),
      saveAiPlatformPolicy: (policy) =>
        adapter.invoke('saveAiPlatformPolicy', [policy])
    },
    rtls: {
      getLiveSnapshot: (idPlanta) =>
        adapter.invoke('getRtlsLiveSnapshot', [idPlanta || ''], { silent: true }),
      saveGateway: (payload) =>
        adapter.invoke('saveRtlsGateway', [payload]),
      deleteGateway: (idGateway) =>
        adapter.invoke('deleteRtlsGateway', [idGateway]),
      saveAssetTag: (payload) =>
        adapter.invoke('saveRtlsAssetTag', [payload]),
      deleteAssetTag: (idTag) =>
        adapter.invoke('deleteRtlsAssetTag', [idTag]),
      simulateTelemetry: (payload) =>
        adapter.invoke('simulateRtlsTelemetry', [payload]),
      acknowledgeAlert: (idTag) =>
        adapter.invoke('acknowledgeRtlsAlert', [idTag]),
      testGatewayVendorConnection: (payload) =>
        adapter.invoke('testRtlsGatewayVendorConnection', [payload])
    },
    support: {
      getTenantWorkspace: () =>
        adapter.invoke('getTenantSupportWorkspace', [], { silent: true }),
      createTicket: (payload) =>
        adapter.invoke('createSupportTicket', [payload]),
      postTicketMessage: (payload) =>
        adapter.invoke('postSupportTicketMessage', [payload]),
      grantJitToken: (payload) =>
        adapter.invoke('grantTenantSupportJitToken', [payload]),
      revokeJitToken: (grantId) =>
        adapter.invoke('revokeTenantSupportJitToken', [grantId]),
      getControlPlaneQueue: () =>
        adapter.invoke('getControlPlaneSupportQueue', [], { silent: true }),
      updateTicketStatus: (payload) =>
        adapter.invoke('updateSupportTicketStatus', [payload]),
      executeJitAction: (payload) =>
        adapter.invoke('executeSupportJitAction', [payload]),
      getAgentAssist: (idTicketSoporte) =>
        adapter.invoke('getSupportAgentAssist', [idTicketSoporte], { silent: true }),
      saveSlaPolicy: (policy) =>
        adapter.invoke('saveSupportSlaPolicy', [policy]),
      saveFormSchema: (schema) =>
        adapter.invoke('saveSupportFormSchema', [schema]),
      getUxFrictionDashboard: () =>
        adapter.invoke('getUxFrictionDashboard', [], { silent: true })
    },
    cms: {
      getStudioWorkspace: () =>
        adapter.invoke('getCmsStudioWorkspace', [], { silent: true }),
      saveDraftVersion: (payload) =>
        adapter.invoke('saveCmsDraftVersion', [payload]),
      publishVersion: (versionId) =>
        adapter.invoke('publishCmsVersion', [versionId]),
      rollbackVersion: (versionId) =>
        adapter.invoke('rollbackCmsVersion', [versionId]),
      saveMediaAsset: (payload) =>
        adapter.invoke('saveCmsMediaAsset', [payload]),
      deleteMediaAsset: (assetId) =>
        adapter.invoke('deleteCmsMediaAsset', [assetId]),
      savePricingPlan: (plan) =>
        adapter.invoke('saveSaasPricingPlan', [plan]),
      savePricingAddon: (addon) =>
        adapter.invoke('saveSaasPricingAddon', [addon])
    },
    executive: {
      getOnboardingAccounts: () =>
        adapter.invoke('getExecutiveOnboardingAccounts', [], { silent: true }),
      createTenantAccount: (payload) =>
        adapter.invoke('createExecutiveTenantAccount', [payload]),
      updateTenantAccount: (payload) =>
        adapter.invoke('updateExecutiveTenantAccount', [payload]),
      getCatalogAndSuppliers: () =>
        adapter.invoke('getExecutiveCatalogAndSuppliers', [], { silent: true }),
      saveSupplier: (supplier) =>
        adapter.invoke('saveSaasSupplier', [supplier]),
      saveCatalogItem: (item) =>
        adapter.invoke('saveSaasCommercialCatalogItem', [item]),
      getCustomerOrders: () =>
        adapter.invoke('getExecutiveCustomerOrders', [], { silent: true }),
      saveCustomerOrder: (order) =>
        adapter.invoke('saveSaasCustomerOrder', [order]),
      updateOrderStatus: (orderId, estadoPedido) =>
        adapter.invoke('updateSaasCustomerOrderStatus', [orderId, estadoPedido]),
      convertLeadToOrder: (payload) =>
        adapter.invoke('convertCommercialLeadToOrder', [payload]),
      getDirectionOverview: () =>
        adapter.invoke('getExecutiveDirectionOverview', [], { silent: true }),
      getDomainAreaConfig: (domain) =>
        adapter.invoke('getDomainAreaConfigWorkspace', [domain], { silent: true }),
      saveDomainStaffMember: (payload) =>
        adapter.invoke('saveDomainStaffMember', [payload]),
      saveDomainAccessProfile: (payload) =>
        adapter.invoke('saveDomainAccessProfile', [payload]),
      saveDomainWorkGroup: (payload) =>
        adapter.invoke('saveDomainWorkGroup', [payload]),
      deleteDomainWorkGroup: (domain, groupId) =>
        adapter.invoke('deleteDomainWorkGroup', [domain, groupId]),
      saveDomainModuleRules: (domain, rulesPatch) =>
        adapter.invoke('saveDomainModuleRules', [domain, rulesPatch]),
      getCommercialAiRadarWorkspace: () =>
        adapter.invoke('getCommercialAiRadarWorkspace', [], { silent: true }),
      createQuoteFromAiSignal: (payload) =>
        adapter.invoke('createQuoteFromAiSignal', [payload]),
      createAiQuotaActivationOrder: (payload) =>
        adapter.invoke('createAiQuotaActivationOrder', [payload]),
      getSupportAiActivationQueue: () =>
        adapter.invoke('getSupportAiActivationQueue', [], { silent: true }),
      resolveAiQuotaActivationOrder: (payload) =>
        adapter.invoke('resolveAiQuotaActivationOrder', [payload]),
      getAiFinOpsMonitorWorkspace: () =>
        adapter.invoke('getAiFinOpsMonitorWorkspace', [], { silent: true }),
      saveAiPlanQuotaDefaults: (payload) =>
        adapter.invoke('saveAiPlanQuotaDefaults', [payload]),
      setTenantCustomAiQuota: (payload) =>
        adapter.invoke('setTenantCustomAiQuota', [payload])
    },
    nocode: {
      getRuntimeWorkspace: () =>
        adapter.invoke('getNoCodeRuntimeWorkspace', [], { silent: true }),
      saveModuleRegistryEntry: (entry) =>
        adapter.invoke('savePlatformModuleRegistryEntry', [entry]),
      setModuleTenantOverride: (payload) =>
        adapter.invoke('setPlatformModuleTenantOverride', [payload]),
      saveDynamicWorkflowModule: (moduleDef) =>
        adapter.invoke('saveDynamicWorkflowModule', [moduleDef]),
      deleteDynamicWorkflowModule: (workflowModuleId) =>
        adapter.invoke('deleteDynamicWorkflowModule', [workflowModuleId]),
      listDynamicWorkflowRecords: (workflowModuleId) =>
        adapter.invoke('listDynamicWorkflowRecords', [workflowModuleId], { silent: true }),
      createDynamicWorkflowRecord: (payload) =>
        adapter.invoke('createDynamicWorkflowRecord', [payload]),
      transitionDynamicWorkflowRecord: (payload) =>
        adapter.invoke('transitionDynamicWorkflowRecord', [payload])
    },
    revisions: {
      getEntityHistory: (entityType, entityId, options) =>
        adapter.invoke('getEntityRevisions', [entityType, entityId, options || {}], { silent: true }),
      compareRevisions: (entityType, entityId, fromRevision, toRevision) =>
        adapter.invoke('compareEntityRevisions', [entityType, entityId, fromRevision, toRevision], { silent: true }),
      recordRevision: (payload) =>
        adapter.invoke('recordEntityRevision', [payload]),
      listRecentRevisions: (filters) =>
        adapter.invoke('listRecentRevisions', [filters || {}], { silent: true })
    },
    iamOrg: {
      getOverview: () => adapter.invoke('getIamOrgWorkspaceOverview', [], { silent: true }),
      saveTopologySchema: (payload) => adapter.invoke('saveTenantTopologySchema', [payload]),
      saveWorkTeam: (payload) => adapter.invoke('saveTenantWorkTeam', [payload]),
      deleteWorkTeam: (teamId) => adapter.invoke('deleteTenantWorkTeam', [teamId]),
      saveRoleTemplate: (payload) => adapter.invoke('saveRbacRoleTemplate', [payload]),
      deleteRoleTemplate: (templateId) => adapter.invoke('deleteRbacRoleTemplate', [templateId]),
      saveIamUser: (payload) => adapter.invoke('saveTenantIamUser', [payload]),
      syncPayrollSiteFromExternalIdp: (payload) => adapter.invoke('syncPayrollSiteFromExternalIdp', [payload]),
      previewBulkUsersImport: (rows) => adapter.invoke('previewBulkUsersImport', [rows]),
      commitBulkUsersImport: (rows, options) => adapter.invoke('commitBulkUsersImport', [rows, options || {}]),
      saveQrGatePolicy: (payload) => adapter.invoke('saveQrOnboardingGatePolicy', [payload]),
      createSelfRegistrationLink: (payload) => adapter.invoke('createSelfRegistrationLink', [payload]),
      toggleSelfRegistrationLink: (linkId, activo) => adapter.invoke('toggleSelfRegistrationLink', [linkId, activo]),
      reviewQrOnboardingRequest: (payload) => adapter.invoke('reviewQrOnboardingRequest', [payload]),
      saveLifecyclePolicy: (payload) => adapter.invoke('saveTenantLifecyclePolicy', [payload]),
      requestOrExecuteOffboarding: (payload) => adapter.invoke('requestOrExecuteUserOffboarding', [payload]),
      resolveSelectiveChangeDiff: (payload) => adapter.invoke('resolveSelectiveChangeRequestDiff', [payload]),
      createRosterRotation: (payload) => adapter.invoke('createRosterRotation', [payload]),
      bulkImportRosterRotations: (list) => adapter.invoke('bulkImportRosterRotations', [list]),
      cancelRosterRotation: (rotationId) => adapter.invoke('cancelRosterRotation', [rotationId]),
      reconcileRosterRotationsNow: (referenceIso) => adapter.invoke('reconcileRosterRotationsNow', [referenceIso]),
      saveGroupAuditSchedule: (payload) => adapter.invoke('saveGroupAuditSchedule', [payload]),
      deleteGroupAuditSchedule: (scheduleId) => adapter.invoke('deleteGroupAuditSchedule', [scheduleId]),
      getResolvedAuditsForEmployee: (employeeNumber) =>
        adapter.invoke('getResolvedAuditsForEmployee', [employeeNumber], { silent: true }),
      authenticateKioskByEmployeePin: (payload) => adapter.invoke('authenticateKioskByEmployeePin', [payload]),
      issueEmployeeOnboardingToken: (employeeNumber, expiresHours) =>
        adapter.invoke('issueEmployeeOnboardingToken', [employeeNumber, expiresHours]),
      activateEmployeeWebCredentials: (payload) => adapter.invoke('activateEmployeeWebCredentials', [payload]),
      authenticateWebByEmployeeNumber: (payload) => adapter.invoke('authenticateWebByEmployeeNumber', [payload]),
      verifyEmployeeStepUpMfa: (payload) => adapter.invoke('verifyEmployeeStepUpMfa', [payload])
    },
    accessChat: {
      getAccessGovernancePolicy: () => adapter.invoke('getAccessGovernancePolicy', [], { silent: true }),
      saveAccessGovernancePolicy: (payload) => adapter.invoke('saveAccessGovernancePolicy', [payload]),
      listChatThreads: (filters) => adapter.invoke('listInternalChatThreads', [filters || {}], { silent: true }),
      openOrCreateChatThread: (payload) => adapter.invoke('openOrCreateChatThread', [payload]),
      postChatMessage: (payload) => adapter.invoke('postInternalChatMessage', [payload]),
      resolveAccessFromChat: (payload) => adapter.invoke('resolveAccessFromChatThread', [payload]),
      getChatConnectorsConfig: () => adapter.invoke('getChatConnectorsConfig', [], { silent: true }),
      saveChatConnectorsConfig: (payload) => adapter.invoke('saveChatConnectorsConfig', [payload]),
      testChatConnectorWebhook: (provider) => adapter.invoke('testChatConnectorWebhook', [provider])
    }
  };

  return {
    identityBroker,
    adapter,
    repositories
  };
}
