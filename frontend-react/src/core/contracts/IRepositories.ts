import {
  AdminDirectoryResponse,
  AdminUserSavePayload,
  AiApiConfigResponse,
  AiFinOpsOverviewResponse,
  AiModelRegistryEntryDto,
  AiPlanQuotaDefaultsDto,
  AiPlatformPolicyDto,
  AiQuotaActivationOrderDto,
  ApiOperationResult,
  AssetLifecycleProfileDto,
  AssetSequenceScopeConfigDto,
  AssetSequenceScopeSavePayload,
  AuditTrailEntryDto,
  B2BCommercialLead,
  B2BQuoteRequestInput,
  B2BSolutionCatalogItem,
  BiCustomDashboardDto,
  BiCustomDashboardSavePayload,
  BiDatasetKey,
  BiQueryExecutionRequest,
  BiQueryExecutionResult,
  BiReadOnlyTokenCreateResult,
  BiReadOnlyTokenDto,
  BrandingThemeResponse,
  BulkAssetImportCommitResult,
  BulkAssetImportOptionsDto,
  BulkAssetImportPreviewResult,
  BulkAssetImportRowInput,
  CalibratedInstrumentDto,
  CapaRcaSuggestion,
  CapaRcaSuggestionRequest,
  CapaTicketDto,
  CapaTicketsResponse,
  CertificateExportResponse,
  CertificateRequestPayload,
  CmsLandingVersionDto,
  CmsMediaAssetDto,
  CommercialAiRadarWorkspaceResponse,
  CommercialAiSignalDto,
  CommercialCheckoutRequest,
  CommercialLeadCrmStatus,
  CommercialPlanTier,
  CommercialSignupRequest,
  ConsolidatedAuditPackDto,
  ConsolidatedAuditPackFilters,
  CopilotAnalyticsLogsResponse,
  CopilotQuotaSnapshotDto,
  CopilotRagQueryRequest,
  CreateAiQuotaActivationOrderPayload,
  CustomFieldDefinitionDto,
  ResolveAiQuotaActivationOrderPayload,
  SetTenantCustomAiQuotaPayload,
  SupportActivationQueueResponse,
  MultidisciplinaryDiscipline,
  MultidisciplinaryTeamDto,
  CopilotRagQueryResponse,
  CopilotStructuredResponse,
  CorporateUserSession,
  DashboardSnapshotResponse,
  DashboardSyncDeltaResponse,
  DualCommercialRadarResponse,
  DynamicWorkflowModuleDto,
  DynamicWorkflowRecordDto,
  EsdNotificationDto,
  EstructuraEntityPayload,
  EtlExecutionResult,
  EtlPreviewResponse,
  ExecutiveDirectionOverviewResponse,
  FloorplanConfigPayload,
  GlobalPainTelemetryCluster,
  IdentityProviderType,
  InitialWorkspacePayload,
  JwtVerificationResult,
  KioskAuditSubmissionPayload,
  KioskStationResponse,
  KnowledgeChunkInput,
  LabelTemplateDto,
  NoCodeRuntimeWorkspaceResponse,
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  OrgHierarchyNodeSavePayload,
  PlaneScope,
  PlantShiftDto,
  PlatformModuleRegistryEntryDto,
  PredictiveAssetRisk,
  PrescriptiveRecommendation,
  PrescriptiveRecommendationStatus,
  PreventiveMaintenanceOrderDto,
  QrSignedReportLinkDto,
  QualityCatalogResponse,
  QualityMetricPayload,
  QualityProtocolPayload,
  RadarSaludTenant,
  RegionalPodDto,
  ReportExportPolicy,
  ResolveCapaTicketPayload,
  RtlsAssetTagDto,
  RtlsAssetTagSavePayload,
  RtlsGatewayDto,
  RtlsGatewaySavePayload,
  RtlsLiveSnapshotDto,
  RtlsSimulationActionPayload,
  RtlsTelemetryEventDto,
  RtlsVendorProfile,
  RtlsVendorTestResultDto,
  SaasCommercialCatalogItemDto,
  SaasCustomerOrderDto,
  SaasOrderStatus,
  SaasPricingAddonDto,
  SaasPricingPlanRecordDto,
  SaasStaffMemberDto,
  SaasSupplierDto,
  SaasTenantOnboardingAccountDto,
  SaasTenantOnboardingChecklistDto,
  SaveBrandingPayload,
  SavedEtlProfile,
  SopDocumentDto,
  SopDocumentUploadPayload,
  SsoGroupMapping,
  SubscriptionStatus,
  SupportAgentAssistResponse,
  SupportFormSchemaDto,
  SupportJitAuditLogEntryDto,
  SupportSlaPolicyDto,
  SupportTicketCategory,
  SupportTicketCreatePayload,
  SupportTicketDto,
  SupportTicketMessageDto,
  SupportTicketStatus,
  SupportedCurrency,
  TelemetrySignalType,
  TenantAiGovernancePolicyDto,
  TenantAiGovernanceSavePayload,
  TenantBillingOverview,
  TenantEntitlements,
  TenantStorageConfig,
  TenantSupportJitGrantDto,
  SupportJitConfigAssistAction,
  SupportJitDiagnosticSnapshotDto,
  TenantWebhookDto,
  TenantWebhookSavePayload,
  TopologyDataResponse,
  TopologyTableName,
  TriajeFindingDto,
  TriajePolicyConfig,
  TriajeReportSubmissionPayload,
  UxFrictionDashboardResponse,
  WebhookDeliveryLogDto,
  EntityRevisionHistoryResponse,
  RevisionChangeKind,
  RevisionDiffResultDto,
  RevisionEntityType,
  RevisionRecordDto,
  BulkUserImportCommitResult,
  BulkUserImportPreviewResult,
  BulkUserImportRowInput,
  EmployeeStepUpMfaResult,
  EmployeeWebActivationPayload,
  EmployeeWebLoginPayload,
  GroupAuditScheduleDto,
  IamOrgWorkspaceOverviewResponse,
  KioskPinAuthPayload,
  KioskPinAuthResult,
  OffboardingHandoverResult,
  OffboardingReasonCode,
  PendingUserChangeRequestDto,
  QrOnboardingGatePolicyDto,
  QrOnboardingRequestDto,
  RbacRoleTemplateDto,
  ResolvedEmployeeAuditTaskDto,
  RosterRotationCreatePayload,
  RosterRotationDto,
  SelfRegistrationLinkDto,
  TenantIamUserDto,
  TenantIamUserSavePayload,
  TenantLifecyclePolicyDto,
  TenantTopologySchemaDto,
  TenantWorkTeamDto,
  CommercialDomainRulesDto,
  ControlPlaneGovernanceDomain,
  CorporateDomainRulesDto,
  DomainAccessProfileDto,
  DomainAreaConfigWorkspaceResponse,
  DomainStaffMemberDto,
  DomainWorkGroupDto,
  SupportDomainRulesDto,
  AuthAccessGovernancePolicyDto,
  InternalChatChannelType,
  InternalChatAttachmentDto,
  InternalChatThreadDto,
  ChatConnectorsConfigDto,
  ChatWebhookConnectorDto,
} from '../types/domain';

/**
 * ============================================================================
 * 📜 CONTRATOS DEL PATRÓN REPOSITORIO (CLEAN ARCHITECTURE INTERFACES, ZERO `any`)
 * ============================================================================
 * Desacopla la capa visual React del transporte REST Cloud-Native
 * (API REST local de simulación o AWS API Gateway + Aurora PostgreSQL).
 */

export interface ITransportAdapter {
  readonly providerName: 'AWS_POSTGRES_REST';
  invoke<T = unknown>(
    operation: string,
    args?: readonly unknown[],
    options?: { silent?: boolean; skipInterceptor?: boolean }
  ): Promise<T>;
}

export interface IAuthRepository {
  getSession(updateLastAccess?: boolean, preferredIdp?: IdentityProviderType): Promise<CorporateUserSession>;
  refreshSsoToken(preferredIdp?: IdentityProviderType): Promise<CorporateUserSession>;
  verifyJwt(rawToken: string): Promise<JwtVerificationResult>;
}

export interface IDashboardRepository {
  getInitialWorkspacePayload(options?: {
    forceRefresh?: boolean;
    id_planta?: string;
    silent?: boolean;
  }): Promise<InitialWorkspacePayload>;
  getSnapshot(forceRefresh?: boolean): Promise<DashboardSnapshotResponse>;
  getSyncDelta(clientVersion: string | number): Promise<DashboardSyncDeltaResponse>;
}

export interface IAssetRepository {
  getTopology(): Promise<TopologyDataResponse>;
  saveEntity(
    table: TopologyTableName,
    item: EstructuraEntityPayload,
    idField: string
  ): Promise<ApiOperationResult>;
  deleteEntity(table: TopologyTableName, idValue: string): Promise<ApiOperationResult>;
  saveCoordinates(
    idActivo: string,
    coordX: number,
    coordY: number,
    detectedAreaId?: string
  ): Promise<ApiOperationResult>;
  saveFloorplanConfig(
    idPlanta: string,
    configObj: FloorplanConfigPayload
  ): Promise<ApiOperationResult>;
  previewBulkAssetsImport?: (payload: {
    rows: BulkAssetImportRowInput[];
    options?: BulkAssetImportOptionsDto;
  }) => Promise<BulkAssetImportPreviewResult>;
  commitBulkAssetsImport?: (payload: {
    rows: BulkAssetImportRowInput[];
    options?: BulkAssetImportOptionsDto;
  }) => Promise<BulkAssetImportCommitResult>;
  getLifecycleProfile(idActivo: string): Promise<{
    success: boolean;
    profile?: AssetLifecycleProfileDto;
    error?: string;
  }>;
  schedulePreventiveOrder(payload: {
    id_activo: string;
    componente_objetivo?: string;
    motivo_predictivo?: string;
    fecha_programada?: string;
  }): Promise<{
    success: boolean;
    order?: PreventiveMaintenanceOrderDto;
    error?: string;
  }>;
  getSignedTriajeLink(idActivo: string): Promise<{
    success: boolean;
    link?: QrSignedReportLinkDto;
    error?: string;
  }>;
}

export interface IQualityRepository {
  getCatalog(): Promise<QualityCatalogResponse>;
  saveMetric(metric: QualityMetricPayload): Promise<ApiOperationResult>;
  deleteMetric(idPregunta: string): Promise<ApiOperationResult>;
  saveProtocol(protocol: QualityProtocolPayload): Promise<ApiOperationResult>;
  deleteProtocol?(idFormulario: string): Promise<ApiOperationResult>;
}

export interface ICapaRepository {
  getTickets(): Promise<CapaTicketsResponse>;
  resolveTicket(payload: ResolveCapaTicketPayload): Promise<ApiOperationResult>;
  requestStepUpMfaChallenge?(action?: string): Promise<{
    success: boolean;
    challenge_id?: string;
    method?: string;
    expires_at?: string;
    totp_preview_code?: string;
    error?: string;
  }>;
  addComment?(payload: { id_ticket: string; body: string }): Promise<{
    success: boolean;
    comment?: { id: string; author: string; role: string; body: string; timestamp: string };
    discussion_comments?: Array<{ id: string; author: string; role: string; body: string; timestamp: string }>;
    error?: string;
  }>;
  routeTicket?(payload: {
    id_ticket: string;
    disciplina_responsable: MultidisciplinaryDiscipline;
    team_id?: string;
    asignado_a_nombre?: string;
    asignado_a_email?: string;
    estado?: 'ABIERTO' | 'EN_PROCESO' | 'EN_VERIFICACION';
    nota_enrutamiento?: string;
  }): Promise<{ success: boolean; ticket?: CapaTicketDto; error?: string }>;
  getTriajeFindings(): Promise<{
    success: boolean;
    findings: TriajeFindingDto[];
    error?: string;
  }>;
  submitTriajeReport(payload: TriajeReportSubmissionPayload): Promise<{
    success: boolean;
    finding?: TriajeFindingDto;
    error?: string;
    code?: string;
  }>;
  resolveTriajeFinding(payload: {
    id_hallazgo: string;
    action: 'RETURN_TO_STATION' | 'CONVERT_TO_CAPA' | 'DISMISS';
    notas_resolucion?: string;
  }): Promise<{
    success: boolean;
    finding?: TriajeFindingDto;
    id_ticket_capa?: string;
    error?: string;
  }>;
}

export interface IDataHubRepository {
  getPreview(etlConfig: Partial<SavedEtlProfile>): Promise<EtlPreviewResponse>;
  exportReport(etlConfig: Partial<SavedEtlProfile>): Promise<EtlExecutionResult>;
  generateConsolidatedAuditPack?(filters: ConsolidatedAuditPackFilters): Promise<{
    success: boolean;
    pack?: ConsolidatedAuditPackDto;
    error?: string;
  }>;
  getWebhooks?(): Promise<{ success: boolean; webhooks: TenantWebhookDto[]; deliveries: WebhookDeliveryLogDto[]; error?: string }>;
  saveWebhook?(payload: TenantWebhookSavePayload): Promise<ApiOperationResult<TenantWebhookDto>>;
  deleteWebhook?(idWebhook: string): Promise<ApiOperationResult>;
  testWebhook?(idWebhook: string): Promise<{ success: boolean; delivery?: WebhookDeliveryLogDto; error?: string }>;
  getBiCanvasWorkspace?(planeScope?: PlaneScope): Promise<{
    success: boolean;
    allowed_datasets: BiDatasetKey[];
    dynamic_dataset_labels?: Record<string, string>;
    dashboards: BiCustomDashboardDto[];
    error?: string;
  }>;
  saveBiCustomDashboard?(payload: BiCustomDashboardSavePayload): Promise<{
    success: boolean;
    dashboard?: BiCustomDashboardDto;
    error?: string;
  }>;
  deleteBiCustomDashboard?(dashboardId: string, planeScope?: PlaneScope): Promise<ApiOperationResult>;
  executeBiCanvasQuery?(request: BiQueryExecutionRequest): Promise<BiQueryExecutionResult>;
  listBiReadOnlyTokens?(): Promise<{
    success: boolean;
    tokens: BiReadOnlyTokenDto[];
    error?: string;
  }>;
  createBiReadOnlyToken?(payload: {
    label: string;
    allowed_datasets?: BiDatasetKey[];
    expires_in_days?: number;
  }): Promise<BiReadOnlyTokenCreateResult>;
  revokeBiReadOnlyToken?(tokenId: string): Promise<ApiOperationResult>;
}

export interface IAdminRepository {
  getDirectory(): Promise<AdminDirectoryResponse>;
  saveUser(userPayload: AdminUserSavePayload): Promise<ApiOperationResult>;
  deleteUser?(email: string): Promise<ApiOperationResult>;
  getAuditTrail?(): Promise<{ success: boolean; logs: AuditTrailEntryDto[]; error?: string }>;
  getAiApiConfig?(): Promise<AiApiConfigResponse>;
  saveAiApiConfig?(apiKey: string): Promise<AiApiConfigResponse>;
  getCopilotAnalytics?(): Promise<CopilotAnalyticsLogsResponse>;
  getBranding(): Promise<BrandingThemeResponse>;
  saveBranding(payload: SaveBrandingPayload): Promise<ApiOperationResult>;
  generateCertificate(assetPayload: CertificateRequestPayload): Promise<CertificateExportResponse>;
  getTenantEntitlements(): Promise<{ success: boolean; entitlements: TenantEntitlements }>;
  getSsoGroupMappings(): Promise<{ success: boolean; mappings: SsoGroupMapping[] }>;
  saveSsoGroupMapping(mapping: SsoGroupMapping): Promise<{ success: boolean; id_mapping?: string }>;
  getTenantStorageConfig(): Promise<{ success: boolean; storage: TenantStorageConfig }>;
  getPlantShifts?(idPlanta?: string): Promise<{ success: boolean; turnos: PlantShiftDto[]; error?: string }>;
  savePlantShift?(shift: PlantShiftDto & { timezone_iana?: string }): Promise<ApiOperationResult<PlantShiftDto>>;
  deletePlantShift?(idTurno: string): Promise<ApiOperationResult>;
  getNotifications?(filters?: { id_planta?: string; solo_no_leidas?: boolean }): Promise<{
    success: boolean;
    notificaciones: EsdNotificationDto[];
    unreadCount: number;
    error?: string;
  }>;
  evaluateScheduledNotifications?(): Promise<{
    success: boolean;
    generadas: number;
    notificaciones: EsdNotificationDto[];
    error?: string;
  }>;
  markNotificationRead?(idNotificacion: string): Promise<ApiOperationResult>;
  getLabelTemplates?(): Promise<{ success: boolean; plantillas: LabelTemplateDto[]; error?: string }>;
  saveLabelTemplate?(template: LabelTemplateDto): Promise<ApiOperationResult<LabelTemplateDto>>;
  deleteLabelTemplate?(idPlantilla: string): Promise<ApiOperationResult>;
  getTriajePolicy?(): Promise<{ success: boolean; policy: TriajePolicyConfig; error?: string }>;
  saveTriajePolicy?(policy: Partial<TriajePolicyConfig>): Promise<{
    success: boolean;
    policy?: TriajePolicyConfig;
    error?: string;
  }>;
  getTenantAiGovernance?(): Promise<{
    success: boolean;
    policy?: TenantAiGovernancePolicyDto;
    error?: string;
  }>;
  saveTenantAiGovernance?(payload: TenantAiGovernanceSavePayload): Promise<{
    success: boolean;
    policy?: TenantAiGovernancePolicyDto;
    error?: string;
  }>;
  getReportExportPolicy?(): Promise<{
    success: boolean;
    policy?: ReportExportPolicy;
    error?: string;
  }>;
  saveReportExportPolicy?(policy: ReportExportPolicy): Promise<{
    success: boolean;
    policy?: ReportExportPolicy;
    error?: string;
  }>;
  getOrgHierarchyAndSequences?(): Promise<{
    success: boolean;
    level_labels: OrgHierarchyLevelLabelsConfig;
    nodes: OrgHierarchyNodeDto[];
    sequences: AssetSequenceScopeConfigDto[];
    error?: string;
  }>;
  saveOrgLevelLabels?(labels: OrgHierarchyLevelLabelsConfig): Promise<{
    success: boolean;
    level_labels?: OrgHierarchyLevelLabelsConfig;
    error?: string;
  }>;
  saveOrgHierarchyNode?(payload: OrgHierarchyNodeSavePayload): Promise<{
    success: boolean;
    node?: OrgHierarchyNodeDto;
    error?: string;
  }>;
  deleteOrgHierarchyNode?(nodeId: string): Promise<ApiOperationResult>;
  saveAssetSequenceScope?(payload: AssetSequenceScopeSavePayload): Promise<{
    success: boolean;
    sequence?: AssetSequenceScopeConfigDto;
    error?: string;
  }>;
  previewNextScopedAssetId?(scopeKey: string): Promise<{
    success: boolean;
    next_id?: string;
    scope_key?: string;
    id_mode?: string;
    error?: string;
  }>;
  getCustomFieldDefinitions?(): Promise<{
    success: boolean;
    definitions: CustomFieldDefinitionDto[];
    error?: string;
  }>;
  saveCustomFieldDefinition?(payload: Partial<CustomFieldDefinitionDto>): Promise<{
    success: boolean;
    field?: CustomFieldDefinitionDto;
    definitions?: CustomFieldDefinitionDto[];
    error?: string;
  }>;
  deleteCustomFieldDefinition?(fieldId: string): Promise<{
    success: boolean;
    definitions?: CustomFieldDefinitionDto[];
    error?: string;
  }>;
  getMultidisciplinaryTeams?(): Promise<{
    success: boolean;
    teams: MultidisciplinaryTeamDto[];
    error?: string;
  }>;
  saveMultidisciplinaryTeam?(payload: Partial<MultidisciplinaryTeamDto>): Promise<{
    success: boolean;
    team?: MultidisciplinaryTeamDto;
    teams?: MultidisciplinaryTeamDto[];
    error?: string;
  }>;
  deleteMultidisciplinaryTeam?(teamId: string): Promise<{
    success: boolean;
    teams?: MultidisciplinaryTeamDto[];
    error?: string;
  }>;
  getCalibratedInstruments?(filters?: { id_planta?: string }): Promise<{
    success: boolean;
    instruments: CalibratedInstrumentDto[];
    error?: string;
  }>;
  saveCalibratedInstrument?(payload: Partial<CalibratedInstrumentDto>): Promise<{
    success: boolean;
    instrument?: CalibratedInstrumentDto;
    instruments?: CalibratedInstrumentDto[];
    error?: string;
  }>;
  deleteCalibratedInstrument?(idInstrumento: string): Promise<ApiOperationResult>;
}

export interface IKioskRepository {
  getStation(code: string): Promise<KioskStationResponse>;
  submitAudit(payload: KioskAuditSubmissionPayload): Promise<ApiOperationResult>;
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
  listTenantSops(): Promise<{ success: boolean; documents: SopDocumentDto[] }>;
  uploadTenantSop(payload: SopDocumentUploadPayload): Promise<{
    success: boolean;
    document?: SopDocumentDto;
    chunks_indexed?: number;
    error?: string;
  }>;
  updateTenantSopStatus?(payload: {
    id_sop_doc: string;
    estado_documento: 'BORRADOR' | 'EN_REVISION' | 'APROBADO' | 'OBSOLETO';
    vigente_hasta?: string;
  }): Promise<{ success: boolean; document?: SopDocumentDto; error?: string }>;
  deleteTenantSop(idSopDoc: string): Promise<{ success: boolean; error?: string }>;
  getMatchingSopsForAsset(params: {
    tipo_activo?: string;
    descripcion?: string;
    query?: string;
  }): Promise<{
    success: boolean;
    matches: Array<{
      id_sop_doc: string;
      codigo_documento: string;
      titulo: string;
      section_ref: string;
      excerpt: string;
      authority_tier: 1 | 2 | 3 | 4;
      source_scope: string;
    }>;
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
  getDualCommercialRadar(): Promise<DualCommercialRadarResponse>;
  getSaasStaffAndPods(): Promise<{
    success: boolean;
    pods: RegionalPodDto[];
    staff: SaasStaffMemberDto[];
    error?: string;
  }>;
  saveRegionalPod(pod: RegionalPodDto): Promise<{
    success: boolean;
    pod?: RegionalPodDto;
    error?: string;
  }>;
  saveSaasStaffMember(staff: Partial<SaasStaffMemberDto>): Promise<{
    success: boolean;
    staff?: SaasStaffMemberDto;
    error?: string;
  }>;
  getAiPlatformConfig(): Promise<{
    success: boolean;
    registry: AiModelRegistryEntryDto[];
    policies: AiPlatformPolicyDto[];
    error?: string;
  }>;
  saveAiModelRegistryEntry(entry: Partial<AiModelRegistryEntryDto>): Promise<{
    success: boolean;
    entry?: AiModelRegistryEntryDto;
    error?: string;
  }>;
  deleteAiModelRegistryEntry(registryId: string): Promise<ApiOperationResult>;
  saveAiPlatformPolicy(policy: AiPlatformPolicyDto): Promise<{
    success: boolean;
    policy?: AiPlatformPolicyDto;
    error?: string;
  }>;
}

export interface IBillingRepository {
  getPlansCatalog(): Promise<{
    success: boolean;
    currencies: SupportedCurrency[];
    legal_versions: { terms_version: string; privacy_version: string; dpa_version: string };
    plans: CommercialPlanTier[];
    addons?: SaasPricingAddonDto[];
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

export interface IRtlsRepository {
  getLiveSnapshot(idPlanta?: string): Promise<RtlsLiveSnapshotDto>;
  saveGateway(payload: RtlsGatewaySavePayload): Promise<{
    success: boolean;
    gateway?: RtlsGatewayDto;
    issued_api_key?: string;
    error?: string;
  }>;
  deleteGateway(idGateway: string): Promise<ApiOperationResult>;
  saveAssetTag(payload: RtlsAssetTagSavePayload): Promise<{
    success: boolean;
    tag?: RtlsAssetTagDto;
    error?: string;
  }>;
  deleteAssetTag(idTag: string): Promise<ApiOperationResult>;
  simulateTelemetry(payload: RtlsSimulationActionPayload): Promise<{
    success: boolean;
    event?: RtlsTelemetryEventDto;
    tag?: RtlsAssetTagDto;
    error?: string;
  }>;
  acknowledgeAlert(idTag: string): Promise<{
    success: boolean;
    tag?: RtlsAssetTagDto;
    error?: string;
  }>;
  testGatewayVendorConnection(payload: {
    id_gateway: string;
    fabricante?: RtlsVendorProfile;
  }): Promise<RtlsVendorTestResultDto>;
}

export interface ISupportRepository {
  getTenantWorkspace(): Promise<{
    success: boolean;
    pod_code: string;
    tickets: SupportTicketDto[];
    form_schemas: SupportFormSchemaDto[];
    jit_grants: TenantSupportJitGrantDto[];
    jit_audit_logs: SupportJitAuditLogEntryDto[];
    error?: string;
  }>;
  createTicket(payload: SupportTicketCreatePayload): Promise<{
    success: boolean;
    ticket?: SupportTicketDto;
    error?: string;
  }>;
  postTicketMessage(payload: {
    id_ticket_soporte: string;
    body: string;
    is_internal_note?: boolean;
  }): Promise<{
    success: boolean;
    message?: SupportTicketMessageDto;
    ticket?: SupportTicketDto;
    error?: string;
  }>;
  grantJitToken(payload: {
    id_ticket_soporte?: string | null;
    access_scope: 'READ_ONLY_DIAG' | 'CONFIG_ASSIST';
    duration_hours: number;
    reason: string;
  }): Promise<{
    success: boolean;
    grant?: TenantSupportJitGrantDto;
    error?: string;
  }>;
  revokeJitToken(grantId: string): Promise<ApiOperationResult>;
  getControlPlaneQueue(): Promise<{
    success: boolean;
    assigned_pods: string[];
    tickets: SupportTicketDto[];
    sla_policies: SupportSlaPolicyDto[];
    form_schemas: SupportFormSchemaDto[];
    active_jit_grants: TenantSupportJitGrantDto[];
    jit_audit_logs: SupportJitAuditLogEntryDto[];
    error?: string;
  }>;
  updateTicketStatus(payload: {
    id_ticket_soporte: string;
    estado?: SupportTicketStatus;
    assigned_tier?: 'L1' | 'L2';
  }): Promise<{ success: boolean; ticket?: SupportTicketDto; error?: string }>;
  executeJitAction(payload: {
    grant_id: string;
    action_code: 'READ_ONLY_DIAG' | 'CONFIG_ASSIST';
    target_resource: string;
    detail: string;
    remediation_code?: SupportJitConfigAssistAction;
  }): Promise<{
    success: boolean;
    audit?: SupportJitAuditLogEntryDto;
    diagnostic_snapshot?: SupportJitDiagnosticSnapshotDto | null;
    error?: string;
  }>;
  getAgentAssist(idTicketSoporte: string): Promise<SupportAgentAssistResponse>;
  saveSlaPolicy(policy: Partial<SupportSlaPolicyDto>): Promise<{
    success: boolean;
    policy?: SupportSlaPolicyDto;
    error?: string;
  }>;
  saveFormSchema(schema: SupportFormSchemaDto): Promise<{
    success: boolean;
    schema?: SupportFormSchemaDto;
    error?: string;
  }>;
  getUxFrictionDashboard(): Promise<UxFrictionDashboardResponse>;
}

export interface ICmsRepository {
  getStudioWorkspace(): Promise<{
    success: boolean;
    can_edit: boolean;
    versions: CmsLandingVersionDto[];
    media_assets: CmsMediaAssetDto[];
    pricing_plans: SaasPricingPlanRecordDto[];
    addons: SaasPricingAddonDto[];
    error?: string;
  }>;
  saveDraftVersion(payload: Partial<CmsLandingVersionDto>): Promise<{
    success: boolean;
    version?: CmsLandingVersionDto;
    error?: string;
  }>;
  publishVersion(versionId: string): Promise<{
    success: boolean;
    version?: CmsLandingVersionDto;
    error?: string;
  }>;
  rollbackVersion(versionId: string): Promise<{
    success: boolean;
    version?: CmsLandingVersionDto;
    error?: string;
  }>;
  saveMediaAsset(payload: Partial<CmsMediaAssetDto>): Promise<{
    success: boolean;
    asset?: CmsMediaAssetDto;
    error?: string;
  }>;
  deleteMediaAsset(assetId: string): Promise<ApiOperationResult>;
  savePricingPlan(plan: Partial<SaasPricingPlanRecordDto>): Promise<{
    success: boolean;
    plan?: SaasPricingPlanRecordDto;
    error?: string;
  }>;
  savePricingAddon(addon: Partial<SaasPricingAddonDto>): Promise<{
    success: boolean;
    addon?: SaasPricingAddonDto;
    error?: string;
  }>;
}

export interface IExecutiveControlRepository {
  getOnboardingAccounts(): Promise<{
    success: boolean;
    accounts: SaasTenantOnboardingAccountDto[];
    error?: string;
  }>;
  createTenantAccount(payload: {
    razon_social: string;
    admin_email: string;
    admin_nombre: string;
    plan_codigo: string;
    pod_code: string;
    trial_days?: number;
    currency_code?: SupportedCurrency;
  }): Promise<{
    success: boolean;
    account?: SaasTenantOnboardingAccountDto;
    error?: string;
  }>;
  updateTenantAccount(payload: {
    tenant_id: string;
    plan_codigo?: string;
    pod_code?: string;
    estado_suscripcion?: SubscriptionStatus;
    extend_trial_days?: number;
    onboarding_checklist?: Partial<SaasTenantOnboardingChecklistDto>;
  }): Promise<{
    success: boolean;
    account?: SaasTenantOnboardingAccountDto;
    error?: string;
  }>;
  getCatalogAndSuppliers(): Promise<{
    success: boolean;
    can_view_margins: boolean;
    can_manage_suppliers: boolean;
    suppliers: SaasSupplierDto[];
    catalog: SaasCommercialCatalogItemDto[];
    error?: string;
  }>;
  saveSupplier(supplier: Partial<SaasSupplierDto>): Promise<{
    success: boolean;
    supplier?: SaasSupplierDto;
    error?: string;
  }>;
  saveCatalogItem(item: Partial<SaasCommercialCatalogItemDto>): Promise<{
    success: boolean;
    item?: SaasCommercialCatalogItemDto;
    error?: string;
  }>;
  getCustomerOrders(): Promise<{
    success: boolean;
    can_view_margins: boolean;
    orders: SaasCustomerOrderDto[];
    error?: string;
  }>;
  saveCustomerOrder(order: Partial<SaasCustomerOrderDto>): Promise<{
    success: boolean;
    order?: SaasCustomerOrderDto;
    error?: string;
  }>;
  updateOrderStatus(orderId: string, estadoPedido: SaasOrderStatus): Promise<{
    success: boolean;
    order?: SaasCustomerOrderDto;
    error?: string;
  }>;
  convertLeadToOrder?(payload: {
    id_solicitud: string;
    item_id?: string;
    cantidad?: number;
    moneda?: SupportedCurrency;
    notas_comerciales?: string;
  }): Promise<{
    success: boolean;
    order?: SaasCustomerOrderDto;
    error?: string;
  }>;
  getDirectionOverview(): Promise<ExecutiveDirectionOverviewResponse>;
  getDomainAreaConfig(domain?: ControlPlaneGovernanceDomain): Promise<DomainAreaConfigWorkspaceResponse>;
  saveDomainStaffMember(payload: Partial<DomainStaffMemberDto>): Promise<{
    success: boolean;
    member?: DomainStaffMemberDto;
    members?: DomainStaffMemberDto[];
    error?: string;
  }>;
  saveDomainAccessProfile(payload: Partial<DomainAccessProfileDto>): Promise<{
    success: boolean;
    profile?: DomainAccessProfileDto;
    profiles?: DomainAccessProfileDto[];
    error?: string;
  }>;
  saveDomainWorkGroup(payload: Partial<DomainWorkGroupDto>): Promise<{
    success: boolean;
    group?: DomainWorkGroupDto;
    groups?: DomainWorkGroupDto[];
    error?: string;
  }>;
  deleteDomainWorkGroup(domain: ControlPlaneGovernanceDomain, groupId: string): Promise<{
    success: boolean;
    groups?: DomainWorkGroupDto[];
    error?: string;
  }>;
  saveDomainModuleRules(
    domain: Exclude<ControlPlaneGovernanceDomain, 'MASTER'>,
    rulesPatch: Partial<CommercialDomainRulesDto | SupportDomainRulesDto | CorporateDomainRulesDto>
  ): Promise<{ success: boolean; domain?: string; rules?: unknown; error?: string }>;
  getCommercialAiRadarWorkspace?(): Promise<CommercialAiRadarWorkspaceResponse>;
  createQuoteFromAiSignal?(payload: {
    signal_id: string;
    item_id?: string;
    cantidad?: number;
    moneda?: SupportedCurrency;
    notas_comerciales?: string;
  }): Promise<{
    success: boolean;
    signal?: CommercialAiSignalDto;
    order?: SaasCustomerOrderDto;
    error?: string;
  }>;
  createAiQuotaActivationOrder?(payload: CreateAiQuotaActivationOrderPayload): Promise<{
    success: boolean;
    order?: AiQuotaActivationOrderDto;
    error?: string;
  }>;
  getSupportAiActivationQueue?(): Promise<SupportActivationQueueResponse>;
  resolveAiQuotaActivationOrder?(payload: ResolveAiQuotaActivationOrderPayload): Promise<{
    success: boolean;
    order?: AiQuotaActivationOrderDto;
    quota_snapshot?: CopilotQuotaSnapshotDto;
    escalated?: boolean;
    escalated_to_master?: boolean;
    error?: string;
  }>;
  getAiFinOpsMonitorWorkspace?(): Promise<AiFinOpsOverviewResponse>;
  saveAiPlanQuotaDefaults?(payload: {
    STARTER_EPA: number;
    PRO_MULTI_SITE: number;
    ENTERPRISE_AI: number;
    reason: string;
  }): Promise<{
    success: boolean;
    plan_defaults?: AiPlanQuotaDefaultsDto;
    error?: string;
  }>;
  setTenantCustomAiQuota?(payload: SetTenantCustomAiQuotaPayload): Promise<{
    success: boolean;
    tenant_id?: string;
    quota_snapshot?: CopilotQuotaSnapshotDto;
    error?: string;
  }>;
}

export interface INoCodeOrchestratorRepository {
  getRuntimeWorkspace(): Promise<NoCodeRuntimeWorkspaceResponse>;
  saveModuleRegistryEntry(entry: Partial<PlatformModuleRegistryEntryDto>): Promise<{
    success: boolean;
    entry?: PlatformModuleRegistryEntryDto;
    error?: string;
  }>;
  setModuleTenantOverride(payload: {
    module_key: string;
    tenant_id: string;
    enabled: boolean | null;
  }): Promise<{
    success: boolean;
    entry?: PlatformModuleRegistryEntryDto;
    error?: string;
  }>;
  saveDynamicWorkflowModule(moduleDef: Partial<DynamicWorkflowModuleDto>): Promise<{
    success: boolean;
    module?: DynamicWorkflowModuleDto;
    error?: string;
  }>;
  deleteDynamicWorkflowModule(workflowModuleId: string): Promise<{
    success: boolean;
    error?: string;
  }>;
  listDynamicWorkflowRecords(workflowModuleId: string): Promise<{
    success: boolean;
    module?: DynamicWorkflowModuleDto;
    records: DynamicWorkflowRecordDto[];
    error?: string;
  }>;
  createDynamicWorkflowRecord(payload: {
    workflow_module_id: string;
    id_planta?: string | null;
    org_node_id?: string | null;
    id_activo_ref?: string | null;
    form_data_json: Record<string, string | number | boolean | null>;
  }): Promise<{
    success: boolean;
    record?: DynamicWorkflowRecordDto;
    automations_fired?: number;
    error?: string;
  }>;
  transitionDynamicWorkflowRecord(payload: {
    record_id: string;
    to_state: string;
    comment?: string;
  }): Promise<{
    success: boolean;
    record?: DynamicWorkflowRecordDto;
    automations_fired?: number;
    error?: string;
  }>;
}

export interface IRevisionLedgerRepository {
  getEntityHistory(
    entityType: RevisionEntityType,
    entityId: string,
    options?: { entityLabel?: string; fallbackSnapshot?: Record<string, unknown> }
  ): Promise<EntityRevisionHistoryResponse>;
  compareRevisions(
    entityType: RevisionEntityType,
    entityId: string,
    fromRevision: string,
    toRevision: string
  ): Promise<{ success: boolean; diff?: RevisionDiffResultDto; error?: string }>;
  recordRevision(payload: {
    entity_type: RevisionEntityType;
    entity_id: string;
    entity_label?: string;
    change_reason: string;
    change_kind?: RevisionChangeKind;
    snapshot_json: Record<string, unknown>;
  }): Promise<{ success: boolean; revision?: RevisionRecordDto; error?: string }>;
  listRecentRevisions(filters?: {
    entity_type?: RevisionEntityType;
    limit?: number;
  }): Promise<{ success: boolean; revisions: RevisionRecordDto[]; error?: string }>;
}

export interface IIamOrgRepository {
  getOverview(): Promise<IamOrgWorkspaceOverviewResponse>;
  saveTopologySchema(payload: Partial<TenantTopologySchemaDto>): Promise<{
    success: boolean;
    topology_schema?: TenantTopologySchemaDto;
    error?: string;
  }>;
  saveWorkTeam(payload: Partial<TenantWorkTeamDto>): Promise<{
    success: boolean;
    team?: TenantWorkTeamDto;
    work_teams?: TenantWorkTeamDto[];
    error?: string;
  }>;
  deleteWorkTeam(teamId: string): Promise<{ success: boolean; work_teams?: TenantWorkTeamDto[]; error?: string }>;
  saveRoleTemplate(payload: Partial<RbacRoleTemplateDto>): Promise<{
    success: boolean;
    template?: RbacRoleTemplateDto;
    role_templates?: RbacRoleTemplateDto[];
    error?: string;
  }>;
  deleteRoleTemplate(templateId: string): Promise<{ success: boolean; role_templates?: RbacRoleTemplateDto[]; error?: string }>;
  saveIamUser(payload: TenantIamUserSavePayload): Promise<{
    success: boolean;
    user?: TenantIamUserDto;
    error?: string;
  }>;
  syncPayrollSiteFromExternalIdp(payload: {
    employee_number: string;
    new_payroll_site_id: string;
    provider?: string;
    sso_groups?: string[];
  }): Promise<{
    success: boolean;
    previous_payroll_site_id?: string;
    new_payroll_site_id?: string;
    admin_notified?: boolean;
    user?: TenantIamUserDto;
    error?: string;
  }>;
  previewBulkUsersImport(rows: BulkUserImportRowInput[]): Promise<BulkUserImportPreviewResult>;
  commitBulkUsersImport(
    rows: BulkUserImportRowInput[],
    options?: {
      source?: 'BULK_EXCEL' | 'SSO_SYNC';
      confirm_missing_offboarding_employee_numbers?: string[];
    }
  ): Promise<BulkUserImportCommitResult>;
  saveQrGatePolicy(payload: Partial<QrOnboardingGatePolicyDto>): Promise<{
    success: boolean;
    qr_gate_policy?: QrOnboardingGatePolicyDto;
    error?: string;
  }>;
  createSelfRegistrationLink(payload: {
    label: string;
    plant_id: string;
    org_node_id?: string | null;
    shift_id?: string | null;
    work_team_id?: string | null;
    default_role_template_id?: string | null;
    expires_in_days?: number;
  }): Promise<{ success: boolean; link?: SelfRegistrationLinkDto; self_registration_links?: SelfRegistrationLinkDto[]; error?: string }>;
  toggleSelfRegistrationLink(linkId: string, activo: boolean): Promise<{
    success: boolean;
    self_registration_links?: SelfRegistrationLinkDto[];
    error?: string;
  }>;
  reviewQrOnboardingRequest(payload: {
    request_id: string;
    decision: 'APPROVE' | 'REJECT';
    role_template_id?: string;
    work_team_id?: string | null;
    shift_id?: string | null;
    rejection_reason?: string;
  }): Promise<{ success: boolean; request?: QrOnboardingRequestDto; user?: TenantIamUserDto | null; error?: string }>;
  saveLifecyclePolicy(payload: Partial<TenantLifecyclePolicyDto>): Promise<{
    success: boolean;
    lifecycle_policy?: TenantLifecyclePolicyDto;
    error?: string;
  }>;
  requestOrExecuteOffboarding(payload: {
    employee_number: string;
    reason: OffboardingReasonCode;
    handover_target_employee_number?: string | null;
    force_immediate?: boolean;
  }): Promise<OffboardingHandoverResult>;
  resolveSelectiveChangeDiff(payload: {
    request_id: string;
    decisions: Record<string, 'APPROVED' | 'REJECTED'>;
  }): Promise<{
    success: boolean;
    request?: PendingUserChangeRequestDto;
    approved_fields?: string[];
    rejected_fields?: string[];
    user?: TenantIamUserDto;
    error?: string;
  }>;
  createRosterRotation(payload: RosterRotationCreatePayload): Promise<{
    success: boolean;
    rotation?: RosterRotationDto;
    roster_rotations?: RosterRotationDto[];
    error?: string;
  }>;
  bulkImportRosterRotations(list: RosterRotationCreatePayload[]): Promise<{
    success: boolean;
    created_count?: number;
    roster_rotations?: RosterRotationDto[];
    error?: string;
  }>;
  cancelRosterRotation(rotationId: string): Promise<{
    success: boolean;
    roster_rotations?: RosterRotationDto[];
    error?: string;
  }>;
  reconcileRosterRotationsNow(referenceIso?: string): Promise<{
    success: boolean;
    activated_ids?: string[];
    restored_ids?: string[];
    roster_rotations?: RosterRotationDto[];
  }>;
  saveGroupAuditSchedule(payload: Partial<GroupAuditScheduleDto>): Promise<{
    success: boolean;
    schedule?: GroupAuditScheduleDto;
    group_audit_schedules?: GroupAuditScheduleDto[];
    error?: string;
  }>;
  deleteGroupAuditSchedule(scheduleId: string): Promise<{
    success: boolean;
    group_audit_schedules?: GroupAuditScheduleDto[];
    error?: string;
  }>;
  getResolvedAuditsForEmployee(employeeNumber: string): Promise<{
    success: boolean;
    audits: ResolvedEmployeeAuditTaskDto[];
  }>;
  authenticateKioskByEmployeePin(payload: KioskPinAuthPayload): Promise<KioskPinAuthResult>;
  issueEmployeeOnboardingToken(employeeNumber: string, expiresHours?: number): Promise<{
    success: boolean;
    onboarding_token?: string;
    expires_at?: string;
    qr_activation_payload?: string;
    error?: string;
  }>;
  activateEmployeeWebCredentials(payload: EmployeeWebActivationPayload): Promise<{
    success: boolean;
    totp_enabled?: boolean;
    totp_secret?: string;
    totp_otpauth_uri?: string | null;
    sample_current_totp_code?: string | null;
    passkey_enrolled?: boolean;
    error?: string;
  }>;
  authenticateWebByEmployeeNumber(payload: EmployeeWebLoginPayload): Promise<{
    success: boolean;
    session?: CorporateUserSession;
    error?: string;
  }>;
  verifyEmployeeStepUpMfa(payload: {
    employee_number: string;
    totp_code?: string;
    passkey_assertion?: string;
  }): Promise<EmployeeStepUpMfaResult>;
}

export interface IAccessChatRepository {
  getAccessGovernancePolicy(): Promise<{
    success: boolean;
    policy?: AuthAccessGovernancePolicyDto;
    error?: string;
  }>;
  saveAccessGovernancePolicy(payload: Partial<AuthAccessGovernancePolicyDto>): Promise<{
    success: boolean;
    policy?: AuthAccessGovernancePolicyDto;
    error?: string;
  }>;
  listChatThreads(filters?: {
    channel_type?: InternalChatChannelType;
    ticket_id?: string;
    team_id?: string;
    request_id?: string;
  }): Promise<{
    success: boolean;
    threads: InternalChatThreadDto[];
    unread_total: number;
    error?: string;
  }>;
  openOrCreateChatThread(payload: {
    channel_type: InternalChatChannelType;
    title?: string;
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
    initial_message?: string;
  }): Promise<{
    success: boolean;
    thread?: InternalChatThreadDto;
    error?: string;
  }>;
  postChatMessage(payload: {
    thread_id: string;
    body: string;
    attachments?: InternalChatAttachmentDto[];
  }): Promise<{
    success: boolean;
    thread?: InternalChatThreadDto;
    error?: string;
  }>;
  resolveAccessFromChat(payload: {
    thread_id: string;
    plant_id?: string;
    area_id?: string;
    area_name?: string;
    role_template_id: string;
    note?: string;
  }): Promise<{
    success: boolean;
    thread?: InternalChatThreadDto;
    approved_employee_number?: string;
    error?: string;
  }>;
  getChatConnectorsConfig(): Promise<{
    success: boolean;
    config?: ChatConnectorsConfigDto;
    error?: string;
  }>;
  saveChatConnectorsConfig(payload: {
    connectors: ChatWebhookConnectorDto[];
  }): Promise<{
    success: boolean;
    config?: ChatConnectorsConfigDto;
    error?: string;
  }>;
  testChatConnectorWebhook(provider: 'GOOGLE_CHAT' | 'MICROSOFT_TEAMS'): Promise<{
    success: boolean;
    message?: string;
    config?: ChatConnectorsConfigDto;
    error?: string;
  }>;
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
  rtls: IRtlsRepository;
  support: ISupportRepository;
  cms: ICmsRepository;
  executive: IExecutiveControlRepository;
  nocode: INoCodeOrchestratorRepository;
  revisions: IRevisionLedgerRepository;
  iamOrg: IIamOrgRepository;
  accessChat: IAccessChatRepository;
}
