import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  EnterpriseRootProvider,
  useEnterpriseContext,
} from './core/context/EnterpriseProviders';
import { EnterpriseRouter } from './core/routing/EnterpriseRouter';
import type {
  B2BCommercialLead,
  B2BSolutionCatalogItem,
  CalibratedInstrumentDto,
  CapaRcaSuggestion,
  CapaTicketDto,
  CommercialLeadCrmStatus,
  ControlPlaneExecutiveViewId,
  CustomFieldDefinitionDto,
  DashboardAuditRecordDto,
  DashboardStationDto,
  DualCommercialRadarResponse,
  DynamicWorkflowModuleDto,
  EffectiveModuleResolutionDto,
  GlobalPainTelemetryCluster,
  InspectionExecutionMode,
  ModuleId,
  MultidisciplinaryTeamDto,
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  PlantShiftDto,
  PredictiveAssetRisk,
  PrescriptiveRecommendation,
  QualityMetricPayload,
  QualityProtocolPayload,
  RadarSaludTenant,
  ReportExportPolicy,
  SsoGroupMapping,
  TenantStorageConfig,
  TopologyLevelSpecDto,
  TriajeFindingDto,
  TriajePolicyConfig,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from './core/types/domain';
import {
  BrandIcon,
  Card,
  EnterpriseAppShell,
  type BreadcrumbSegment,
  type CommandPaletteItem,
  type EnterpriseNavGroup,
} from './shared/ui/EnterpriseDesignSystem';
import {
  OperationalDashboardView,
  type AnalyticalAuditRecord,
  type DashboardStationSummary,
} from './features/dashboard/OperationalDashboardView';
import { KioskAuditView } from './features/kiosco/KioskAuditView';
import {
  AssetsInventoryView,
  type InventoryAssetItem,
} from './features/estructura/AssetsInventoryView';
import {
  QualityEngineView,
  type QualityParameterItem,
} from './features/calidad/QualityEngineView';
import {
  CapaTicketsView,
  type CapaTicketRecord,
} from './features/capa/CapaTicketsView';
import {
  CapaResolutionDrawer,
  type CapaMatchedSopCitation,
} from './features/capa/components/CapaResolutionDrawer';
import { downloadCertifiedStationPdf } from './shared/utils/certifiedPdfExporter';
import { CapaWorkItemView } from './features/capa/components/CapaWorkItemView';
import { DataHubEtlView } from './features/datahub/DataHubEtlView';
import { SopLibraryView } from './features/sops/SopLibraryView';
import { AssetLifecycleDrawer } from './features/activos/AssetLifecycleDrawer';
import { GoogleWorkspaceSsoConfigCard } from './features/admin/GoogleWorkspaceSsoConfigCard';
import { GlobalRevisionLedgerHost } from './shared/ui/revision/RevisionHistoryPanel';
import { GOOGLE_WORKSPACE_OAUTH_SETUP_EVENT } from './shared/utils/multiFormatReportExporter';
import {
  FeatureFlagsManager,
  type TenantModuleFlagConfig,
} from './features/admin/FeatureFlagsManager';
import {
  buildClientModuleCatalog,
  buildClientSidebarGroups,
  isClientModuleActive,
  resolveClientModuleLabel,
  serializeClientModuleFlags,
} from './core/catalog/clientModuleCatalog';
import { SsoFederationGovernancePanel } from './features/admin/SsoFederationGovernancePanel';
import { TenantBillingPanel } from './features/admin/TenantBillingPanel';
import { SaaSGlobalPainDashboard } from './features/admin/SaaSGlobalPainDashboard';
import { SaasPlatformOrchestrationPanel } from './features/admin/SaasPlatformOrchestrationPanel';
import { OrgHierarchySequencesPanel } from './features/admin/OrgHierarchySequencesPanel';
import { PolymorphicTopologyPanel } from './features/admin/PolymorphicTopologyPanel';
import { WorkTeamsRoutingPanel } from './features/admin/WorkTeamsRoutingPanel';
import { EnterpriseIamUsersHubPanel } from './features/admin/EnterpriseIamUsersHubPanel';
import { QrOnboardingGateConfigPanel } from './features/admin/QrOnboardingGateConfigPanel';
import { AccessAndChatGovernancePanel } from './features/admin/AccessAndChatGovernancePanel';
import { InternalTeamChatDrawer } from './features/chat/InternalTeamChatDrawer';
import { UNASSIGNED_BASIC_BANNER_STORAGE_KEY } from './features/workspace/EmployeeWebAuthModal';
import { RosterRotationsSchedulesPanel } from './features/admin/RosterRotationsSchedulesPanel';
import { ReportTemplatesConfigPanel } from './features/admin/ReportTemplatesConfigPanel';
import { DataHubReportPolicyPanel } from './features/datahub/components/DataHubReportPolicyPanel';
import { DataHubWebhooksPanel } from './features/datahub/components/DataHubWebhooksPanel';
import { RayitoFloatingWidget } from './features/copilot/RayitoFloatingWidget';
import { TeamsAndInstrumentsPanel } from './features/admin/TeamsAndInstrumentsPanel';
import { TenantSupportPortalView } from './features/support/TenantSupportPortalView';
import { ControlPlaneHelpdeskPanel } from './features/support/ControlPlaneHelpdeskPanel';
import { CmsVisualStudioView } from './features/cms/CmsVisualStudioView';
import {
  CustomerOrdersPipelineView,
  OnboardingAccountsView,
} from './features/executive/CommercialWorkspaceViews';
import {
  ProductDemandSuppliersView,
  ProductImprovementView,
  RevenueSubscriptionsView,
} from './features/executive/CorporateDirectionViews';
import {
  MasterCatalogSuppliersView,
  RulesAiConsolidatedView,
} from './features/executive/MasterCatalogSuppliersView';
import { NoCodeOrchestratorStudioView } from './features/executive/NoCodeOrchestratorStudioView';
import { DomainAreaConfigView } from './features/executive/DomainAreaConfigView';
import { CommercialAiRadarPanel } from './features/executive/CommercialAiRadarPanel';
import { DynamicWorkflowRunnerView } from './features/nocode/DynamicWorkflowRunnerView';
import {
  canRoleAccessExecutiveView,
  canRoleManageGovernanceDomain,
  resolveExecutiveNavForRole,
} from '../../src/domain/services/ControlPlaneExecutiveService';
import {
  AiSecurityVaultPanel,
  AuditTrailPanel,
  BrandingIdentityPanel,
  PlantShiftsPanel,
} from './features/admin/AdminGovernancePanels';
import {
  canSaasRolePerform,
  isControlPlaneRole,
  normalizeControlPlaneRole,
  resolveAllowedAdminTabsForRole,
} from '../../src/domain/services/SaasOrchestrationService';
import { LocalCloudToolbar } from './features/workspace/LocalCloudToolbar';
import { TwoLevelModuleNav, type TwoLevelMainTabItem } from './shared/ui/TwoLevelModuleNav';
import type { CommercialRoute } from './features/commercial/CommercialOnboardingPortal';

function mapDashboardStatus(raw: string): DashboardStationSummary['estado_auditoria'] {
  const s = String(raw || '').toUpperCase();
  if (s === 'CUMPLE' || s === 'POR_VENCER' || s === 'VENCIDO' || s === 'FALLA') return s;
  return 'SIN_AUDITORIA';
}

function normalizeShiftLabel(raw?: string): AnalyticalAuditRecord['turno'] {
  const clean = String(raw || '').trim();
  if (!clean) return 'Matutino (T1)';
  const s = clean.toLowerCase();
  if (s === 't1' || s === 't1 (matutino)') return 'Matutino (T1)';
  if (s === 't2' || s === 't2 (vespertino)') return 'Vespertino (T2)';
  if (s === 't3' || s === 't3 (nocturno)') return 'Nocturno (T3)';
  return clean;
}

function normalizeAssetStatus(raw?: string): InventoryAssetItem['estado'] {
  const s = String(raw || 'ACTIVO').toUpperCase();
  if (s === 'BAJA' || s === 'INACTIVO') return 'BAJA';
  if (s === 'MANTENIMIENTO') return 'MANTENIMIENTO';
  return 'ACTIVO';
}

type AdminSubTabKey = 'flags' | 'jerarquia' | 'equipos_instrumentos' | 'turnos' | 'rotaciones' | 'usuarios' | 'audit' | 'branding' | 'reportes' | 'ia' | 'sso';

const WorkspaceScreen: React.FC<{
  navigateToCommercialRoute: (route: CommercialRoute) => void;
  navigateToReportRoute: (reportUrl: string) => void;
}> = ({ navigateToCommercialRoute, navigateToReportRoute }) => {
  const {
    repositories,
    session,
    activePlaneView,
    activeSiteId,
    switchWorkspaceContext,
    featureFlags,
    applyFeatureFlags,
    workspaceCatalogs,
    kpiSnapshot,
    canManageBilling,
    isLoadingAuth,
    revalidateWorkspace,
  } = useEnterpriseContext();

  const initialNavFromUrl = (() => {
    if (typeof window === 'undefined') return { nav: 'dashboard', asset: undefined as string | undefined };
    const params = new URLSearchParams(window.location.search);
    const mod = params.get('module');
    const assetParam = params.get('asset')?.trim().toUpperCase() || undefined;
    if (mod === 'kiosco' || assetParam) {
      return { nav: 'kiosco', asset: assetParam };
    }
    return { nav: 'dashboard', asset: undefined };
  })();

  const [activeNavId, setActiveNavId] = useState<string>(initialNavFromUrl.nav);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInitialChannel, setChatInitialChannel] = useState<'ADMIN_DIRECT' | 'WORK_TEAM' | 'CORRECTIVE_ACTION'>('ADMIN_DIRECT');
  const [chatInitialTicketId, setChatInitialTicketId] = useState<string | undefined>(undefined);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const [unassignedBanner, setUnassignedBanner] = useState<{
    nombre?: string;
    email?: string | null;
    employee_number?: string | null;
    message?: string;
  } | null>(() => {
    try {
      const raw = sessionStorage.getItem(UNASSIGNED_BASIC_BANNER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (!unassignedBanner || !session) return;
    const assignedRoles = new Set([
      'SAAS_OWNER',
      'SAAS_SUPPORT',
      'SAAS_CS_ANALYST',
      'CLIENT_ADMIN',
      'ADMIN_PLANTA',
      'SUPERVISOR',
      'AUDITOR',
      'TECNICO_CAPA',
      'AUDITOR_EXTERNO',
    ]);
    const roleUpper = String(session.rol || '').trim().toUpperCase();
    const emailMismatch =
      Boolean(unassignedBanner.email) &&
      Boolean(session.email) &&
      unassignedBanner.email?.toLowerCase() !== session.email?.toLowerCase();
    const empMismatch =
      Boolean(unassignedBanner.employee_number) &&
      Boolean(session.employee_number) &&
      unassignedBanner.employee_number !== session.employee_number;
    if (assignedRoles.has(roleUpper) || emailMismatch || empMismatch) {
      sessionStorage.removeItem(UNASSIGNED_BASIC_BANNER_STORAGE_KEY);
      setUnassignedBanner(null);
    }
  }, [session, unassignedBanner]);
  const [selectedKioskAssetId, setSelectedKioskAssetId] = useState<string | undefined>(initialNavFromUrl.asset);
  const [selectedKioskMode, setSelectedKioskMode] = useState<InspectionExecutionMode | undefined>(undefined);

  // Domain State loaded from Cloud Simulator API / GAS
  const [rawStations, setRawStations] = useState<DashboardStationDto[]>([]);
  const [rawAudits, setRawAudits] = useState<DashboardAuditRecordDto[]>([]);
  const [rawPlants, setRawPlants] = useState<WorkspacePlantCatalogItem[]>([]);
  const [rawAreas, setRawAreas] = useState<WorkspaceAreaCatalogItem[]>([]);
  const [rawShifts, setRawShifts] = useState<PlantShiftDto[]>([]);
  const [rawMetrics, setRawMetrics] = useState<QualityMetricPayload[]>([]);
  const [rawProtocols, setRawProtocols] = useState<QualityProtocolPayload[]>([]);
  const [rawTickets, setRawTickets] = useState<CapaTicketDto[]>([]);
  const [predictiveRisks, setPredictiveRisks] = useState<PredictiveAssetRisk[]>([]);
  const [recommendations, setRecommendations] = useState<PrescriptiveRecommendation[]>([]);
  const [rcaByTicket, setRcaByTicket] = useState<Record<string, CapaRcaSuggestion[]>>({});

  // Admin & Governance State
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTabKey>('jerarquia');
  const [adminSectionBySubTab, setAdminSectionBySubTab] = useState<
    Partial<Record<AdminSubTabKey, string>>
  >({
    jerarquia: 'niveles',
    usuarios: 'iam_users',
    equipos_instrumentos: 'teams_routing',
    reportes: 'report_templates',
    sso: 'sso_entra',
  });
  const [reportExportPolicy, setReportExportPolicy] = useState<ReportExportPolicy | undefined>(undefined);
  const [localModules, setLocalModules] = useState<TenantModuleFlagConfig[]>([]);
  const [isSavingModules, setIsSavingModules] = useState(false);
  const [hasUnsavedModuleChanges, setHasUnsavedModuleChanges] = useState(false);
  const [ssoMappings, setSsoMappings] = useState<SsoGroupMapping[]>([]);
  const [storageConfig, setStorageConfig] = useState<TenantStorageConfig | null>(null);
  const [triajePolicy, setTriajePolicy] = useState<TriajePolicyConfig | null>(null);
  const [triajeFindings, setTriajeFindings] = useState<TriajeFindingDto[]>([]);
  const [orgNodes, setOrgNodes] = useState<OrgHierarchyNodeDto[]>([]);
  const [orgLevelLabels, setOrgLevelLabels] = useState<OrgHierarchyLevelLabelsConfig | undefined>(undefined);
  const [topologyLevels, setTopologyLevels] = useState<TopologyLevelSpecDto[] | undefined>(undefined);
  const [schemaSyncKey, setSchemaSyncKey] = useState(0);
  const [customFieldDefs, setCustomFieldDefs] = useState<CustomFieldDefinitionDto[]>([]);
  const [teams, setTeams] = useState<MultidisciplinaryTeamDto[]>([]);
  const [calibratedInstruments, setCalibratedInstruments] = useState<CalibratedInstrumentDto[]>([]);

  // No-Code Orchestrator Runtime State (Sprint B)
  const [effectiveModules, setEffectiveModules] = useState<Record<string, EffectiveModuleResolutionDto>>({});
  const [dynamicModules, setDynamicModules] = useState<DynamicWorkflowModuleDto[]>([]);

  // Control Plane Global B2B State
  const [clusters, setClusters] = useState<GlobalPainTelemetryCluster[]>([]);
  const [solutionsCatalog, setSolutionsCatalog] = useState<B2BSolutionCatalogItem[]>([]);
  const [radarEntries, setRadarEntries] = useState<RadarSaludTenant[]>([]);
  const [commercialLeads, setCommercialLeads] = useState<B2BCommercialLead[]>([]);
  const [dualCommercialRadar, setDualCommercialRadar] = useState<DualCommercialRadarResponse | null>(null);
  const [opportunitiesSubView, setOpportunitiesSubView] = useState<'ai_radar' | 'plant_pain'>('ai_radar');

  // CAPA Resolution Drawer & Asset Lifecycle Drawer state
  const [certifyingTicket, setCertifyingTicket] = useState<CapaTicketRecord | null>(null);
  const [matchedSopByTicket, setMatchedSopByTicket] = useState<Record<string, CapaMatchedSopCitation | null>>({});
  const [lifecycleAssetId, setLifecycleAssetId] = useState<string | null>(null);

  const allowedAdminTabs = useMemo(
    () => resolveAllowedAdminTabsForRole(session?.rol),
    [session?.rol]
  );
  const canConfigureSso = canManageBilling || String(session?.rol || '').toUpperCase() === 'ADMIN_SSO_TI';

  // Auto-ajusta pestaña activa de administración al primer módulo autorizado por rol
  useEffect(() => {
    if (allowedAdminTabs.length > 0 && !allowedAdminTabs.includes(adminSubTab)) {
      setAdminSubTab(allowedAdminTabs[0] as AdminSubTabKey);
    }
  }, [allowedAdminTabs, adminSubTab]);

  // Hidrata la política corporativa de reportes PDF/Excel para Centro de Control y exportaciones
  useEffect(() => {
    let active = true;
    repositories.admin.getReportExportPolicy?.().then((res) => {
      if (active && res?.success && res.policy) {
        setReportExportPolicy(res.policy);
      }
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [repositories, session?.tenant_id]);

  // Aviso por rol cuando el usuario intenta exportar a Google Workspace y TI aún no lo activa en SSO
  useEffect(() => {
    const handleGoogleNotConfigured = () => {
      if (canConfigureSso) {
        toast.warning('Google Workspace pendiente de activación', {
          description:
            'Configura la integración OAuth 2.0 en Configuración y SSO para habilitar creación directa en Google Sheets, Docs y Slides.',
          action: {
            label: 'Ir a SSO →',
            onClick: () => {
              if (activePlaneView !== 'TENANT') {
                switchWorkspaceContext('TENANT', activeSiteId);
              }
              setActiveNavId('admin');
              setAdminSubTab('sso');
            },
          },
        });
      } else {
        toast.info('Google Workspace aún no disponible', {
          description:
            'La conexión con Google Workspace aún no ha sido habilitada por el administrador de tu organización. Puedes descargar tu reporte en Excel, PDF, PowerPoint, Word o HTML.',
        });
      }
    };
    window.addEventListener(GOOGLE_WORKSPACE_OAUTH_SETUP_EVENT, handleGoogleNotConfigured);
    return () =>
      window.removeEventListener(GOOGLE_WORKSPACE_OAUTH_SETUP_EVENT, handleGoogleNotConfigured);
  }, [canConfigureSso, activePlaneView, activeSiteId, switchWorkspaceContext]);

  const loadNoCodeRuntime = useCallback(async () => {
    try {
      const rtRes = await repositories.nocode.getRuntimeWorkspace().catch(() => null);
      if (rtRes?.success) {
        setEffectiveModules(rtRes.effective_modules || {});
        setDynamicModules(rtRes.dynamic_modules || []);
      }
    } catch {
      // Non-blocking runtime hydration
    }
  }, [repositories]);

  const loadDomainData = useCallback(async () => {
    const roleUpper = String(session?.rol || '').toUpperCase();
    const isRestrictedControlStaff = isControlPlaneRole(roleUpper) && normalizeControlPlaneRole(roleUpper) !== 'SAAS_OWNER';
    if (isRestrictedControlStaff) {
      await loadNoCodeRuntime();
      repositories.accessChat
        .listChatThreads()
        .then((chatRes) => {
          if (chatRes?.success) setUnreadChatCount(chatRes.unread_total || 0);
        })
        .catch(() => {});
      return;
    }
    try {
      const [dashRes, topoRes, qualRes, tktRes, driftRes, recRes, shiftsRes, triajeRes, orgRes, fldRes, teamRes, instRes] = await Promise.all([
        repositories.dashboard.getSnapshot(false),
        repositories.assets.getTopology(),
        repositories.quality.getCatalog(),
        repositories.capa.getTickets(),
        repositories.ai.getPredictiveDriftAlerts({}),
        repositories.ai.getPrescriptiveRecommendations(''),
        repositories.admin.getPlantShifts ? repositories.admin.getPlantShifts().catch(() => null) : Promise.resolve(null),
        repositories.capa.getTriajeFindings().catch(() => null),
        repositories.admin.getOrgHierarchyAndSequences
          ? repositories.admin.getOrgHierarchyAndSequences().catch(() => null)
          : Promise.resolve(null),
        repositories.admin.getCustomFieldDefinitions
          ? repositories.admin.getCustomFieldDefinitions().catch(() => null)
          : Promise.resolve(null),
        repositories.admin.getMultidisciplinaryTeams
          ? repositories.admin.getMultidisciplinaryTeams().catch(() => null)
          : Promise.resolve(null),
        repositories.admin.getCalibratedInstruments
          ? repositories.admin.getCalibratedInstruments().catch(() => null)
          : Promise.resolve(null),
      ]);
      await loadNoCodeRuntime();
      repositories.accessChat
        .listChatThreads()
        .then((chatRes) => {
          if (chatRes?.success) setUnreadChatCount(chatRes.unread_total || 0);
        })
        .catch(() => {});

      if (dashRes?.success) {
        setRawStations(dashRes.activos || []);
        setRawAudits(dashRes.auditorias || []);
        if (dashRes.catalogos?.turnos && dashRes.catalogos.turnos.length > 0) {
          setRawShifts(dashRes.catalogos.turnos);
        }
      } else if (topoRes?.success) {
        setRawStations(topoRes.activos || []);
      }

      if (shiftsRes?.success && Array.isArray(shiftsRes.turnos)) {
        setRawShifts(shiftsRes.turnos);
      }

      if (topoRes?.success) {
        setRawPlants(topoRes.plantas || []);
        setRawAreas(topoRes.areas || []);
      }

      if (qualRes?.success) {
        setRawMetrics(qualRes.preguntas || []);
        setRawProtocols(qualRes.formularios || []);
      }
      if (tktRes?.success) setRawTickets(tktRes.tickets || []);
      if (driftRes?.success) {
        const list = driftRes.predictions || [];
        setPredictiveRisks(list);
      }
      if (recRes?.success) setRecommendations(recRes.recommendations || []);
      if (triajeRes?.success && Array.isArray(triajeRes.findings)) {
        setTriajeFindings(triajeRes.findings);
      }
      if (orgRes?.success && Array.isArray(orgRes.nodes)) {
        setOrgNodes(orgRes.nodes);
        if (orgRes.level_labels) setOrgLevelLabels(orgRes.level_labels);
      }
      if (fldRes?.success && Array.isArray(fldRes.definitions)) {
        setCustomFieldDefs(fldRes.definitions);
      }
      if (teamRes?.success && Array.isArray(teamRes.teams)) {
        setTeams(teamRes.teams);
      }
      if (instRes?.success && Array.isArray(instRes.instruments)) {
        setCalibratedInstruments(instRes.instruments);
      }
    } catch {
      // Interceptors already surface errors
    }
  }, [repositories, loadNoCodeRuntime, session?.rol]);

  useEffect(() => {
    if (!isLoadingAuth && session?.success !== false) {
      loadDomainData();
    }
  }, [isLoadingAuth, session?.email, session?.tenant_id, loadDomainData]);

  const disabledModuleKeys = useMemo(() => {
    const disabled = new Set<string>();
    Object.values(effectiveModules).forEach((entry) => {
      if (!entry.enabled) disabled.add(entry.module_key);
    });
    return disabled;
  }, [effectiveModules]);

  // Sincronización del catálogo de Módulos de la Plataforma con la Fuente Única de Verdad
  useEffect(() => {
    setLocalModules(buildClientModuleCatalog(featureFlags, dynamicModules, disabledModuleKeys));
    setHasUnsavedModuleChanges(false);
  }, [featureFlags, dynamicModules, disabledModuleKeys]);

  useEffect(() => {
    if (activeNavId === 'admin' && canManageBilling) {
      Promise.all([
        repositories.admin.getSsoGroupMappings().catch(() => null),
        repositories.admin.getTenantStorageConfig().catch(() => null),
        repositories.admin.getTriajePolicy ? repositories.admin.getTriajePolicy().catch(() => null) : Promise.resolve(null),
      ]).then(([ssoRes, stRes, triajePolRes]) => {
        if (ssoRes?.success) setSsoMappings(ssoRes.mappings || []);
        if (stRes?.success) setStorageConfig(stRes.storage || null);
        if (triajePolRes?.success) setTriajePolicy(triajePolRes.policy || null);
      });
    }
    if (
      (activeNavId === 'cp_opportunities' || activeNavId === 'control_plane' || activePlaneView === 'CONTROL') &&
      canSaasRolePerform(session?.rol, 'RADAR_B2B')
    ) {
      Promise.all([
        repositories.superAdmin.getGlobalPainHeatmap({}).catch(() => null),
        repositories.superAdmin.getSolutionsCatalog().catch(() => null),
        repositories.superAdmin.getCustomerSuccessRadar({}).catch(() => null),
        repositories.superAdmin.getCommercialLeads({}).catch(() => null),
        repositories.superAdmin.getDualCommercialRadar().catch(() => null),
      ]).then(([painRes, solRes, radRes, leadRes, dualRes]) => {
        if (painRes?.success) setClusters(painRes.clusters || []);
        if (solRes?.success) setSolutionsCatalog(solRes.solutions || []);
        if (radRes?.success) setRadarEntries(radRes.radar || []);
        if (leadRes?.success) setCommercialLeads(leadRes.leads || []);
        if (dualRes?.success) setDualCommercialRadar(dualRes);
      });
    }
  }, [activeNavId, activePlaneView, canManageBilling, repositories, session?.rol]);

  const effectivePlants = rawPlants.length > 0 ? rawPlants : workspaceCatalogs.plantas || [];
  const effectiveAreas = rawAreas.length > 0 ? rawAreas : workspaceCatalogs.areas || [];
  const effectiveShifts = rawShifts.length > 0 ? rawShifts : workspaceCatalogs.turnos || [];

  const plantNameMap = useMemo(() => {
    const map = new Map<string, string>();
    effectivePlants.forEach((p) => map.set(p.id_planta, p.nombre_planta));
    return map;
  }, [effectivePlants]);

  const protocolNameMap = useMemo(() => {
    const map = new Map<string, string>();
    rawProtocols.forEach((f) => {
      if (f.id_formulario) map.set(f.id_formulario, f.nombre_formulario);
    });
    return map;
  }, [rawProtocols]);

  const scopedStations = useMemo(() => {
    if (!activeSiteId || activeSiteId === 'ALL' || activeSiteId === 'GLOBAL') return rawStations;
    return rawStations.filter((s) => s.id_planta === activeSiteId);
  }, [rawStations, activeSiteId]);

  const nextConsecutiveId = useMemo(
    () =>
      kpiSnapshot?.nextConsecutiveAssetId ||
      `ESD-${String(rawStations.length + 1).padStart(4, '0')}`,
    [kpiSnapshot?.nextConsecutiveAssetId, rawStations.length]
  );

  const dashboardStations = useMemo(
    () =>
      scopedStations.map((s) => ({
        id_activo: s.id_activo,
        id_planta: s.id_planta,
        id_area: s.id_area,
        org_node_id: s.org_node_id,
        org_node_path: s.org_node_path,
        custom_attributes: s.custom_attributes,
        descripcion: s.descripcion,
        tipo_activo: s.tipo_activo,
        area: s.nombre_area || s.id_area,
        planta: plantNameMap.get(s.id_planta) || s.id_planta,
        protocolo:
          s.protocolo_nombre ||
          (s.id_formulario_default ? protocolNameMap.get(s.id_formulario_default) : undefined) ||
          'ANSI/ESD S20.20',
        estado_auditoria: mapDashboardStatus(s.estado_kpi),
        ultima_lectura: s.ultima_lectura || undefined,
        ultima_auditoria: s.ultima_auditoria ? String(s.ultima_auditoria).slice(0, 10) : undefined,
        tickets_abiertos: rawTickets.filter((t) => t.id_activo === s.id_activo && t.estado !== 'CERRADO').length,
        proxima_auditoria: s.proxima_auditoria ? String(s.proxima_auditoria).slice(0, 10) : undefined,
        coord_x: s.coord_x,
        coord_y: s.coord_y,
      })),
    [scopedStations, plantNameMap, protocolNameMap, rawTickets]
  );

  const analyticalRecords = useMemo<AnalyticalAuditRecord[]>(() => {
    const stMap = new Map(scopedStations.map((s) => [s.id_activo, s]));
    return rawAudits
      .filter((au) => stMap.has(au.id_activo))
      .map((au) => {
        const st = stMap.get(au.id_activo)!;
        return {
          id: au.id_auditoria,
          id_activo: au.id_activo,
          descripcion_activo: st.descripcion,
          planta: plantNameMap.get(st.id_planta) || st.id_planta,
          area: st.nombre_area || st.id_area,
          org_node_id: st.org_node_id,
          org_node_path: st.org_node_path,
          turno: normalizeShiftLabel(au.turno),
          fecha: au.fecha,
          dictamen: au.dictamen === 'CUMPLE' ? 'CUMPLE' : 'NO CUMPLE',
          minutos_ciclo: Number(au.minutos_ciclo || 2),
          motivo: au.motivo || (au.dictamen === 'CUMPLE' ? 'Cumplimiento nominal' : 'Desviación normativa S20.20'),
          auditor: au.auditor,
        };
      });
  }, [rawAudits, scopedStations, plantNameMap]);

  const inventoryAssets = useMemo<InventoryAssetItem[]>(
    () =>
      scopedStations.map((s) => {
        const protName =
          s.protocolo_nombre ||
          (s.id_formulario_default ? protocolNameMap.get(s.id_formulario_default) : undefined) ||
          'Sin Checklist';
        return {
          id_activo: s.id_activo,
          descripcion: s.descripcion,
          id_area: s.id_area,
          area_nombre: s.nombre_area || s.id_area,
          id_planta: s.id_planta,
          planta_nombre: plantNameMap.get(s.id_planta) || s.id_planta,
          org_node_id: s.org_node_id,
          org_node_path: s.org_node_path,
          custom_attributes: s.custom_attributes,
          standard_pack_code: s.standard_pack_code,
          id_formulario_default: s.id_formulario_default,
          protocolo_nombre: protName,
          tipo_activo: s.tipo_activo,
          frecuencia_dias: s.frecuencia_dias,
          tiene_protocolo: Boolean(s.id_formulario_default && protName !== 'Sin Checklist'),
          tiene_coordenadas: Boolean(s.coord_x && s.coord_y),
          estado: normalizeAssetStatus(s.estado),
        };
      }),
    [scopedStations, plantNameMap, protocolNameMap]
  );

  const qualityParams = useMemo<QualityParameterItem[]>(
    () =>
      rawMetrics.map((m, idx) => ({
        id_pregunta: m.id_pregunta || `PRG-${idx + 1}`,
        enunciado: m.texto_pregunta,
        tipo_respuesta: (m.tipo_dato as QualityParameterItem['tipo_respuesta']) || 'CIENTIFICA',
        unidad: m.unidad_medida,
        rango_resumen:
          m.valor_min !== null && m.valor_max !== null && m.valor_min !== undefined
            ? `${m.valor_min} .. ${m.valor_max}`
            : undefined,
        tiene_candado: Boolean(
          m.config?.validacion?.activa || (m.valor_min !== null && m.valor_min !== undefined)
        ),
        bloqueo_estricto:
          m.config?.validacion?.reglas?.some((r) => r.modo_incumplimiento === 'STRICT_BLOCK') ||
          Boolean(m.obligatoria),
      })),
    [rawMetrics]
  );

  const capaTickets = useMemo<CapaTicketRecord[]>(() => {
    const assetMap = new Map(rawStations.map((s) => [s.id_activo, s]));
    return rawTickets.map((t) => {
      const asset = assetMap.get(t.id_activo);
      const base = {
        id_ticket: t.id_ticket,
        id_activo: t.id_activo,
        id_planta: t.id_planta || asset?.id_planta,
        org_node_id: t.org_node_id ?? asset?.org_node_id,
        org_node_path: t.org_node_path ?? asset?.org_node_path,
        disciplina_responsable: t.disciplina_responsable,
        team_id: t.team_id,
        asignado_a_nombre: t.asignado_a_nombre,
        asignado_a_email: t.asignado_a_email,
        sla_horas: t.sla_horas,
        instrument_id: t.instrument_id,
        instrument_nist_cert: t.instrument_nist_cert,
        routing_history: t.routing_history,
        descripcion_activo: asset?.descripcion || t.id_activo,
        tipo_activo: asset?.tipo_activo,
        origen: t.origen || 'AUDITORIA',
        notas: t.sintoma_notas || '',
        fecha_creacion: String(t.fecha_creacion || '').slice(0, 10),
        id_auditoria: t.id_auditoria,
        turno: t.turno,
        lectura_resumen: t.lectura_resumen,
        evidencias: t.evidencias,
        sop_referencia: t.sop_referencia,
        mfa_verified_at_utc: t.mfa_verified_at_utc,
        discussion_comments: t.discussion_comments,
      };
      if (t.estado === 'CERRADO') {
        return {
          ...base,
          estado: 'CERRADO' as const,
          causa_raiz: t.causa_raiz || '',
          notas_reparacion: t.acciones_correctivas || '',
          causa_raiz_categoria: t.causa_raiz_categoria,
          componente_afectado: t.componente_afectado,
          accion_correctiva_tipo: t.accion_correctiva_tipo,
          ai_quality_score: t.ai_quality_score,
          ai_assisted_draft: t.ai_assisted_draft,
          medicion_cierre: t.medicion_cierre,
          reparado_por: t.reparado_por,
          fecha_cierre: t.fecha_cierre ? String(t.fecha_cierre).slice(0, 10) : undefined,
          evidencias: t.evidencias,
        };
      }
      return {
        ...base,
        estado: 'ABIERTO' as const,
        causa_raiz: t.causa_raiz || undefined,
        notas_reparacion: t.acciones_correctivas || undefined,
      };
    });
  }, [rawTickets, rawStations]);

  const openTicketsCount = useMemo(
    () => capaTickets.filter((t) => t.estado === 'ABIERTO').length,
    [capaTickets]
  );

  const executiveNavGroups = useMemo<EnterpriseNavGroup[]>(() => {
    if (!isControlPlaneRole(session?.rol)) return [];
    const domainConfigNavByWorkspace: Record<
      string,
      { id: string; label: string; domain: 'COMMERCIAL' | 'SUPPORT' | 'CORPORATE' | 'MASTER'; iconName: string }
    > = {
      COMERCIAL_CLIENTES: { id: 'cp_config_commercial', label: 'Configuración del Área', domain: 'COMMERCIAL', iconName: 'settings' },
      MESA_SOPORTE: { id: 'cp_config_support', label: 'Configuración del Área', domain: 'SUPPORT', iconName: 'settings' },
      DIRECCION_CORPORATIVA: { id: 'cp_config_corporate', label: 'Configuración del Área', domain: 'CORPORATE', iconName: 'settings' },
      ADMIN_MAESTRA: { id: 'cp_config_master', label: 'Panel Maestro de Plataforma', domain: 'MASTER', iconName: 'shield' },
    };
    const baseGroups: EnterpriseNavGroup[] = resolveExecutiveNavForRole(session?.rol, disabledModuleKeys).map((grp) => {
      const items: EnterpriseNavGroup['items'] = grp.items.map((item) => ({
        id: item.id,
        moduleId: 'control_plane' as ModuleId,
        label: item.label,
        icon: <BrandIcon name={item.iconName} size={16} duotone />,
        plane: 'CONTROL' as const,
      }));
      const cfg = domainConfigNavByWorkspace[grp.workspaceId];
      if (cfg && canRoleManageGovernanceDomain(session?.rol, cfg.domain)) {
        items.push({
          id: cfg.id,
          moduleId: 'control_plane' as ModuleId,
          label: cfg.label,
          icon: <BrandIcon name={cfg.iconName} size={16} duotone />,
          plane: 'CONTROL' as const,
        });
      }
      return { label: grp.label, items };
    });
    const controlDynamic = dynamicModules.filter((m) => m.activo && m.target_plane === 'CONTROL');
    if (controlDynamic.length > 0) {
      baseGroups.push({
        label: 'Flujos Corporativos (No-Code)',
        items: controlDynamic.map((m) => ({
          id: `dyn_${m.workflow_module_id}`,
          moduleId: 'control_plane' as ModuleId,
          label: m.nombre_ejecutivo,
          icon: <BrandIcon name={m.icon_name || 'layers'} size={16} duotone />,
          plane: 'CONTROL' as const,
        })),
      });
    }
    return baseGroups;
  }, [session?.rol, disabledModuleKeys, dynamicModules]);

  const firstExecutiveNavId = executiveNavGroups[0]?.items[0]?.id || 'cp_onboarding';

  const copilotEnabled = useMemo(
    () => isClientModuleActive('copiloto_ia', featureFlags, disabledModuleKeys),
    [featureFlags, disabledModuleKeys]
  );

  useEffect(() => {
    if (!copilotEnabled && copilotOpen) {
      setCopilotOpen(false);
    }
  }, [copilotEnabled, copilotOpen]);

  const navGroups = useMemo<EnterpriseNavGroup[]>(() => {
    // Fuente Única de Verdad del menú lateral del cliente (incluye Operación, Calidad y Documentación, Administración y Soporte y Módulos Corporativos)
    const tenantGroups: EnterpriseNavGroup[] = buildClientSidebarGroups(
      featureFlags,
      dynamicModules,
      disabledModuleKeys
    ).map((group) => ({
      label: group.label,
      items: group.items.map((item) => ({
        id: item.id,
        moduleId: item.moduleId,
        label: item.label,
        icon: <BrandIcon name={item.icon} size={16} duotone />,
        badgeCount: item.id === 'capa' ? openTicketsCount : undefined,
        plane: 'TENANT' as const,
      })),
    }));

    return [...tenantGroups, ...executiveNavGroups];
  }, [featureFlags, openTicketsCount, executiveNavGroups, disabledModuleKeys, dynamicModules]);

  useEffect(() => {
    if (activePlaneView === 'CONTROL' && isControlPlaneRole(session?.rol)) {
      const allowedIds = new Set(executiveNavGroups.flatMap((g) => g.items.map((i) => i.id)));
      if (!allowedIds.has(activeNavId)) {
        setActiveNavId(firstExecutiveNavId);
      }
    } else if (
      activePlaneView === 'TENANT' &&
      (activeNavId === 'control_plane' || activeNavId.startsWith('cp_'))
    ) {
      setActiveNavId('dashboard');
    }
  }, [activePlaneView, session?.rol, executiveNavGroups, firstExecutiveNavId, activeNavId]);

  const handleOpenCapaCertification = async (ticket: CapaTicketRecord) => {
    setCertifyingTicket(ticket);
    if (ticket.estado === 'CERRADO') return;
    const [rcaRes, sopRes] = await Promise.all([
      repositories.ai
        .suggestCapaRootCause({
          id_ticket: ticket.id_ticket,
          id_activo: ticket.id_activo,
          sintoma_notas: ticket.notas,
        })
        .catch(() => null),
      repositories.ai
        .getMatchingSopsForAsset({
          tipo_activo: ticket.tipo_activo,
          descripcion: ticket.descripcion_activo,
          query: ticket.notas,
        })
        .catch(() => null),
    ]);
    if (rcaRes?.success && Array.isArray(rcaRes.suggestions)) {
      setRcaByTicket((prev) => ({ ...prev, [ticket.id_ticket]: rcaRes.suggestions }));
    }
    if (sopRes?.success && Array.isArray(sopRes.matches) && sopRes.matches.length > 0) {
      setMatchedSopByTicket((prev) => ({ ...prev, [ticket.id_ticket]: sopRes.matches[0] }));
    } else {
      setMatchedSopByTicket((prev) => ({ ...prev, [ticket.id_ticket]: null }));
    }
  };

  const renderMainContent = () => {
    if (isLoadingAuth) {
      return (
        <div className="p-6 text-xs text-[var(--token-text-muted)]">
          Hidratando sesión OIDC y contexto Cloud PostgreSQL...
        </div>
      );
    }

    if (activeNavId === 'control_plane' || activeNavId.startsWith('cp_')) {
      if (!isControlPlaneRole(session?.rol)) {
        return (
          <Card className="p-6 border-rose-200 bg-rose-50/60 space-y-2">
            <h2 className="text-sm font-extrabold text-rose-900">
              Acceso Restringido — Centro Corporativo SaaS
            </h2>
            <p className="text-xs text-rose-700">
              Tu sesión actual pertenece a operación de planta ({session?.rol}). El Centro Corporativo está estrictamente reservado para el equipo interno SaaS.
            </p>
          </Card>
        );
      }

      const canonicalSaasRole = normalizeControlPlaneRole(session?.rol);
      const domainConfigMap: Record<string, 'COMMERCIAL' | 'SUPPORT' | 'CORPORATE' | 'MASTER'> = {
        cp_config_commercial: 'COMMERCIAL',
        cp_config_support: 'SUPPORT',
        cp_config_corporate: 'CORPORATE',
        cp_config_master: 'MASTER',
      };
      const matchedGovernanceDomain = domainConfigMap[activeNavId];
      if (matchedGovernanceDomain && canRoleManageGovernanceDomain(session?.rol, matchedGovernanceDomain)) {
        return (
          <DomainAreaConfigView
            initialDomain={matchedGovernanceDomain}
            onNavigateExecutiveView={(viewId) => setActiveNavId(viewId)}
          />
        );
      }

      const requestedView = activeNavId.startsWith('cp_')
        ? (activeNavId as ControlPlaneExecutiveViewId)
        : (firstExecutiveNavId as ControlPlaneExecutiveViewId);
      const effectiveExecView: ControlPlaneExecutiveViewId = canRoleAccessExecutiveView(
        session?.rol,
        requestedView
      )
        ? requestedView
        : (firstExecutiveNavId as ControlPlaneExecutiveViewId);

      if (effectiveExecView === 'cp_onboarding') {
        return <OnboardingAccountsView />;
      }

      if (effectiveExecView === 'cp_opportunities') {
        return (
          <div className="space-y-4">
            <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Oportunidades Comerciales y Radar IA</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Señales estructuradas de AgenteESD ⚡ (privacidad Zero-PII verificada) y necesidades originadas en fallas recurrentes de planta.
                </p>
              </div>
              <div className="flex gap-1.5 bg-slate-100 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setOpportunitiesSubView('ai_radar')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                    opportunitiesSubView === 'ai_radar' ? 'bg-indigo-700 text-white' : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  ⚡ Radar de Oportunidades IA
                </button>
                <button
                  type="button"
                  onClick={() => setOpportunitiesSubView('plant_pain')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                    opportunitiesSubView === 'plant_pain' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  Dolor Operativo en Plantas
                </button>
              </div>
            </Card>
            {opportunitiesSubView === 'ai_radar' ? (
              <CommercialAiRadarPanel onNavigateOrders={() => setActiveNavId('cp_orders')} />
            ) : (
            <SaaSGlobalPainDashboard
              clusters={clusters}
              solutionsCatalog={solutionsCatalog}
              radarEntries={radarEntries}
              commercialLeads={commercialLeads}
              dualCommercialRadar={dualCommercialRadar}
              onSaveSolutionCatalog={
                canonicalSaasRole === 'SAAS_OWNER'
                  ? async (sol) => {
                      const res = await repositories.superAdmin.upsertSolutionCatalogItem(sol);
                      if (res?.success) {
                        toast.success('Solución comercial guardada');
                        const refreshed = await repositories.superAdmin.getSolutionsCatalog();
                        if (refreshed?.success) setSolutionsCatalog(refreshed.solutions || []);
                      }
                    }
                  : undefined
              }
              onUpdateLeadStatus={async (idSol, nextStatus: CommercialLeadCrmStatus) => {
                const res = await repositories.superAdmin.updateCommercialLeadStatus(idSol, nextStatus);
                if (res?.success) {
                  toast.success(`Oportunidad ${idSol} actualizada a ${nextStatus}`);
                  setCommercialLeads((prev) =>
                    prev.map((l) => (l.id_solicitud === idSol ? { ...l, estado_crm: nextStatus } : l))
                  );
                }
              }}
              onConvertLeadToOrder={async (idSol) => {
                if (!repositories.executive.convertLeadToOrder) return;
                const res = await repositories.executive.convertLeadToOrder({ id_solicitud: idSol });
                if (res?.success && res.order) {
                  toast.success(`Oportunidad ${idSol} convertida en Pedido ${res.order.order_id}`);
                  setCommercialLeads((prev) =>
                    prev.map((l) => (l.id_solicitud === idSol ? { ...l, estado_crm: 'COTIZACION_ENVIADA' } : l))
                  );
                } else {
                  toast.error(res?.error || 'No se pudo convertir la oportunidad en pedido.');
                }
              }}
            />
            )}
          </div>
        );
      }

      if (effectiveExecView === 'cp_orders') {
        return <CustomerOrdersPipelineView onNavigateSupport={() => setActiveNavId('cp_support_inbox')} />;
      }

      if (effectiveExecView === 'cp_support_inbox') {
        return <ControlPlaneHelpdeskPanel key="exec-support-inbox" focusSection="inbox" initialSubTab="queue" />;
      }

      if (effectiveExecView === 'cp_support_assist') {
        return <ControlPlaneHelpdeskPanel key="exec-support-assist" focusSection="assist" initialSubTab="queue" />;
      }

      if (effectiveExecView === 'cp_support_remote') {
        return <ControlPlaneHelpdeskPanel key="exec-support-remote" focusSection="remote" initialSubTab="queue" />;
      }

      if (effectiveExecView === 'cp_revenue') {
        return <RevenueSubscriptionsView />;
      }

      if (effectiveExecView === 'cp_demand_suppliers') {
        return <ProductDemandSuppliersView />;
      }

      if (effectiveExecView === 'cp_product_improvement') {
        return <ProductImprovementView />;
      }

      if (effectiveExecView === 'cp_nocode_orchestrator') {
        return <NoCodeOrchestratorStudioView onRuntimeChanged={loadNoCodeRuntime} />;
      }

      if (effectiveExecView === 'cp_master_catalog') {
        return <MasterCatalogSuppliersView onOpenWebPricingEditor={() => setActiveNavId('cp_web_editor')} />;
      }

      if (effectiveExecView === 'cp_web_editor') {
        return (
          <CmsVisualStudioView
            onOpenPreviewRoute={(vId) => navigateToReportRoute(`/preview?v=${encodeURIComponent(vId)}`)}
          />
        );
      }

      if (effectiveExecView === 'cp_rules_ai') {
        return <RulesAiConsolidatedView />;
      }

      if (effectiveExecView === 'cp_internal_team') {
        return <SaasPlatformOrchestrationPanel key="exec-internal-team" initialTab="staff_pods" />;
      }

      return (
        <Card className="p-6 space-y-2 border-indigo-200 bg-indigo-50/50">
          <h2 className="text-sm font-extrabold text-slate-900">
            Centro Corporativo SaaS — {canonicalSaasRole}
          </h2>
          <p className="text-xs text-slate-600">
            Selecciona un módulo del menú lateral izquierdo para iniciar tu jornada.
          </p>
        </Card>
      );
    }

    const tenantGuardableNavs = new Set([
      'capa',
      'estructura',
      'calidad',
      'sops',
      'datahub',
      'soporte',
    ]);
    const isGuardableClientNav =
      tenantGuardableNavs.has(activeNavId) || activeNavId.startsWith('dyn_');
    if (
      isGuardableClientNav &&
      !isClientModuleActive(activeNavId, featureFlags, disabledModuleKeys)
    ) {
      const moduleLabel = resolveClientModuleLabel(activeNavId, dynamicModules);
      return (
        <Card className="p-6 max-w-2xl mx-auto mt-6 space-y-2 border-amber-200 bg-amber-50/40">
          <div className="flex items-center gap-2 text-amber-900 font-extrabold text-sm">
            <BrandIcon name="lock" size={16} duotone />
            <span>Módulo pausado para tu organización</span>
          </div>
          <p className="text-xs text-slate-600">
            El módulo <strong>{moduleLabel}</strong> está pausado actualmente. Puedes reactivarlo desde{' '}
            <strong>Configuración Organizacional → Módulos de la Plataforma</strong> o contactar a tu administrador.
          </p>
        </Card>
      );
    }

    if (activeNavId.startsWith('dyn_')) {
      const targetModId = activeNavId.slice(4);
      const matchedMod = dynamicModules.find((m) => m.workflow_module_id === targetModId);
      if (matchedMod) {
        return (
          <DynamicWorkflowRunnerView
            moduleDef={matchedMod}
            stations={scopedStations}
            orgNodes={orgNodes}
            onDataMutated={loadDomainData}
          />
        );
      }
    }

    if (activeNavId === 'kiosco') {
      return (
        <KioskAuditView
          stations={scopedStations}
          recentAudits={rawAudits}
          capaTickets={rawTickets}
          calibratedInstruments={calibratedInstruments}
          plantShifts={effectiveShifts}
          orgLevelLabels={orgLevelLabels}
          preselectedAssetId={selectedKioskAssetId}
          preselectedMode={selectedKioskMode}
          onAuditCompleted={async () => {
            setSelectedKioskMode(undefined);
            await loadDomainData();
            await revalidateWorkspace({ forceRefresh: true });
          }}
          onOpenCopilot={(assetId) => {
            if (assetId) setSelectedKioskAssetId(assetId);
            setCopilotOpen(true);
          }}
          onOpenCapaTicket={(ticketId) => {
            const found = capaTickets.find((t) => t.id_ticket === ticketId);
            if (found) {
              handleOpenCapaCertification(found);
            } else {
              setActiveNavId('capa');
            }
          }}
          onNavigateToCapa={() => setActiveNavId('capa')}
        />
      );
    }

    if (activeNavId === 'estructura') {
      return (
        <AssetsInventoryView
          assets={inventoryAssets}
          plants={effectivePlants}
          areas={effectiveAreas}
          orgNodes={orgNodes}
          orgLevelLabels={orgLevelLabels}
          customFieldDefs={customFieldDefs}
          protocols={rawProtocols}
          nextConsecutiveId={nextConsecutiveId}
          rtlsEnabled={!disabledModuleKeys.has('rtls')}
          onToggleAssetStatus={async (assetId, nextActive) => {
            const res = await repositories.assets.saveEntity(
              'DB_Activos',
              { id_activo: assetId, estado: nextActive ? 'ACTIVO' : 'BAJA' },
              'id_activo'
            );
            if (res?.success) {
              toast.success(`Estación ${assetId} ${nextActive ? 'activada' : 'pausada (Baja)'}`);
              await loadDomainData();
            }
          }}
          onEditAsset={() => {}}
          onOpenAssetLifecycle={(assetId) => setLifecycleAssetId(assetId)}
          onSaveEntity={async (table, item, idField) => {
            const res = await repositories.assets.saveEntity(table, item, idField);
            if (res?.success) {
              toast.success(res.message || 'Registro guardado en topología EPA');
              await loadDomainData();
              await revalidateWorkspace({ forceRefresh: true });
              return res.id;
            }
          }}
          onDeleteEntity={async (table, idValue) => {
            const res = await repositories.assets.deleteEntity(table, idValue);
            if (res?.success) {
              toast.success(`Registro ${idValue} eliminado`);
              await loadDomainData();
              await revalidateWorkspace({ forceRefresh: true });
            }
          }}
          onBulkImportCompleted={async () => {
            await loadDomainData();
            await revalidateWorkspace({ forceRefresh: true });
          }}
        />
      );
    }

    if (activeNavId === 'calidad') {
      return (
        <QualityEngineView
          parameters={qualityParams}
          rawMetrics={rawMetrics}
          protocols={rawProtocols}
          plants={effectivePlants}
          orgNodes={orgNodes}
          plantShifts={effectiveShifts}
          stations={dashboardStations}
          onEditParameter={() => {}}
          onNavigateControlCenterAnalysis={() => {
            if (typeof window !== 'undefined') {
              window.sessionStorage.setItem('esd_dashboard_initial_tab', 'bi');
            }
            setActiveNavId('dashboard');
          }}
          onSaveMetric={async (metric) => {
            const res = await repositories.quality.saveMetric(metric);
            if (res?.success) {
              toast.success(res.message || 'Parámetro S20.20 guardado');
              await loadDomainData();
            }
          }}
          onDeleteMetric={async (idPregunta) => {
            const res = await repositories.quality.deleteMetric(idPregunta);
            if (res?.success) {
              toast.success(`Parámetro ${idPregunta} eliminado`);
              await loadDomainData();
            }
          }}
          onSaveProtocol={async (protocol) => {
            const res = await repositories.quality.saveProtocol(protocol);
            if (res?.success) {
              toast.success(res.message || 'Checklist guardado');
              await loadDomainData();
              await revalidateWorkspace({ forceRefresh: true });
            }
          }}
          onDeleteProtocol={async (idFormulario) => {
            if (!repositories.quality.deleteProtocol) return;
            const res = await repositories.quality.deleteProtocol(idFormulario);
            if (res?.success) {
              toast.success(`Checklist ${idFormulario} eliminado`);
              await loadDomainData();
              await revalidateWorkspace({ forceRefresh: true });
            }
          }}
        />
      );
    }

    if (activeNavId === 'capa') {
      if (certifyingTicket) {
        return (
          <CapaWorkItemView
            ticket={certifyingTicket}
            rcaSuggestions={rcaByTicket[certifyingTicket.id_ticket] || []}
            matchedSop={matchedSopByTicket[certifyingTicket.id_ticket] || null}
            teams={teams}
            calibratedInstruments={calibratedInstruments}
            actorEmail={session?.email}
            onBack={() => setCertifyingTicket(null)}
            onOpenAssetLifecycle={(assetId) => setLifecycleAssetId(assetId)}
            onRouteTicket={
              repositories.capa.routeTicket
                ? async (payload) => {
                    const res = await repositories.capa.routeTicket!(payload);
                    if (res?.success) {
                      toast.success(`Ticket ${payload.id_ticket} enrutado a ${payload.disciplina_responsable}`);
                      await loadDomainData();
                    }
                  }
                : undefined
            }
            onRequestMfaChallenge={
              repositories.capa.requestStepUpMfaChallenge
                ? (action) => repositories.capa.requestStepUpMfaChallenge!(action)
                : undefined
            }
            onLoadAuditTrail={
              repositories.admin.getAuditTrail
                ? () => repositories.admin.getAuditTrail!()
                : undefined
            }
            onAddComment={
              repositories.capa.addComment
                ? async (payload) => {
                    const res = await repositories.capa.addComment!(payload);
                    if (res?.success) await loadDomainData();
                    return res;
                  }
                : undefined
            }
            onUploadPhoto={(payload) => repositories.storage.uploadEvidenceBlob(payload)}
            onResolve={async (payload) => {
              const res = await repositories.capa.resolveTicket({
                id_ticket: payload.id_ticket,
                causa_raiz: payload.causa_raiz,
                acciones_correctivas: payload.acciones_correctivas,
                causa_raiz_categoria: payload.causa_raiz_categoria,
                componente_afectado: payload.componente_afectado,
                accion_correctiva_tipo: payload.accion_correctiva_tipo,
                lectura_post_mantisa: payload.lectura_post_mantisa,
                lectura_post_exponente: payload.lectura_post_exponente,
                lectura_post_voltios: payload.lectura_post_voltios,
                ai_quality_score: payload.ai_quality_score,
                ai_assisted_draft: payload.ai_assisted_draft,
                sop_referencia: payload.sop_referencia,
                instrument_id: payload.instrument_id,
                step_up_mfa: payload.step_up_mfa,
                medicion_cierre: payload.medicion_cierre,
                medicion_cierre_log10: payload.medicion_cierre_log10,
                evidencias: payload.evidencias,
                evidencia_url: payload.evidencias[0],
                estado: 'CERRADO',
              });
              if (res?.success) {
                toast.success(`Ticket ${payload.id_ticket} certificado y estación liberada`);
                setCertifyingTicket(null);
                await loadDomainData();
              }
            }}
          />
        );
      }

      return (
        <CapaTicketsView
          tickets={capaTickets}
          plants={effectivePlants}
          areas={effectiveAreas}
          shifts={effectiveShifts}
          orgNodes={orgNodes}
          orgLevelLabels={orgLevelLabels}
          triajeFindings={triajeFindings}
          onResolveTriajeFinding={async (payload) => {
            const res = await repositories.capa.resolveTriajeFinding(payload);
            if (res?.success) {
              toast.success(
                payload.action === 'CONVERT_TO_CAPA'
                  ? `Hallazgo convertido a Ticket CAPA ${res.id_ticket_capa || ''} en 1 clic`
                  : 'Hallazgo de triaje actualizado y estación devuelta a operación'
              );
              await loadDomainData();
            }
          }}
          onOpenAssetLifecycle={(assetId) => setLifecycleAssetId(assetId)}
          prescriptiveRecommendations={recommendations}
          rcaSuggestionsByTicket={rcaByTicket}
          onCertifyTicket={handleOpenCapaCertification}
          onApplyRcaSuggestion={(tId) => {
            const target = capaTickets.find((t) => t.id_ticket === tId);
            if (target) handleOpenCapaCertification(target);
          }}
          onActionRecommendation={async (rec) => {
            await repositories.leads.submitB2BQuoteRequest({
              id_solucion: rec.id_solucion,
              origen_disparo: 'TICKET_CAPA',
              contexto_tecnico_json: rec.contexto_disparo_json,
            });
            await repositories.ai.updateRecommendationStatus(rec.id_recomendacion, 'SOLICITADA');
            toast.success('Solicitud B2B enviada al equipo de Ingeniería ESD');
            await loadDomainData();
          }}
          onDismissRecommendation={async (rec) => {
            await repositories.ai.updateRecommendationStatus(rec.id_recomendacion, 'DESCARTADA');
            await loadDomainData();
          }}
        />
      );
    }

    if (activeNavId === 'sops') {
      const roleUpper = String(session?.rol || '').toUpperCase();
      const canManageSops =
        roleUpper === 'CLIENT_ADMIN' ||
        roleUpper === 'ADMIN' ||
        roleUpper === 'SUPERVISOR' ||
        roleUpper === 'SAAS_OWNER';
      return <SopLibraryView plants={effectivePlants} canManage={canManageSops} />;
    }

    if (activeNavId === 'datahub') {
      return (
        <DataHubEtlView
          rtlsEnabled={!disabledModuleKeys.has('rtls')}
          orgNodes={orgNodes}
          orgLevelLabels={orgLevelLabels}
          stations={dashboardStations}
          analyticalRecords={analyticalRecords}
          rawAudits={rawAudits}
          rawTickets={rawTickets}
          plantShifts={effectiveShifts}
          predictiveRisks={predictiveRisks}
          onOpenControlCenterAnalysis={() => {
            if (typeof window !== 'undefined') {
              window.sessionStorage.setItem('esd_dashboard_initial_tab', 'bi');
            }
            setActiveNavId('dashboard');
          }}
        />
      );
    }

    if (activeNavId === 'billing') {
      return <TenantBillingPanel onNavigateToCheckout={() => navigateToCommercialRoute('/checkout')} />;
    }

    if (activeNavId === 'soporte') {
      return <TenantSupportPortalView />;
    }

    if (activeNavId === 'admin') {
      const allowedSet = new Set(allowedAdminTabs);
      const guidedSteps = (
        [
          { id: 'jerarquia', step: 1, label: '1. Estructura y Ubicaciones', completed: orgNodes.length > 0, show: allowedSet.has('jerarquia') },
          { id: 'turnos', step: 2, label: '2. Horarios de Turno', completed: effectiveShifts.length > 0, show: allowedSet.has('turnos') },
          { id: 'usuarios', step: 3, label: '3. Perfiles, Colaboradores y Activación', completed: true, show: allowedSet.has('usuarios') },
          { id: 'equipos_instrumentos', step: 4, label: '4. Equipos, Reglas y Medidores', completed: teams.length > 0 || calibratedInstruments.length > 0, show: allowedSet.has('equipos_instrumentos') },
          { id: 'rotaciones', step: 5, label: '5. Rotaciones de Personal', completed: effectiveShifts.length > 0, show: allowedSet.has('rotaciones') },
        ] as Array<{ id: AdminSubTabKey; step: number; label: string; completed: boolean; show: boolean }>
      ).filter((t) => t.show);

      const controlTabs = (
        [
          { id: 'flags', label: 'Módulos Activos', show: allowedSet.has('flags') },
          { id: 'branding', label: 'Identidad Visual', show: allowedSet.has('branding') },
          { id: 'reportes', label: 'Plantillas de Reportes', show: allowedSet.has('reportes') },
          { id: 'audit', label: 'Bitácora de Auditoría', show: allowedSet.has('audit') },
        ] as Array<{ id: AdminSubTabKey; label: string; show: boolean }>
      ).filter((t) => t.show);

      const itTabs = (
        [
          { id: 'sso', label: 'Accesos Corporativos y Google Drive', show: allowedSet.has('sso') },
          { id: 'ia', label: 'Inteligencia Artificial Propia', show: allowedSet.has('ia') },
        ] as Array<{ id: AdminSubTabKey; label: string; show: boolean }>
      ).filter((t) => t.show);

      const completedGuidedCount = guidedSteps.filter((s) => s.completed).length;
      const guidedPct = guidedSteps.length > 0 ? Math.round((completedGuidedCount / guidedSteps.length) * 100) : 0;

      const openQualityCalendar = () => {
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem('esd_quality_initial_tab', 'calendario');
        }
        setActiveNavId('calidad');
      };

      const adminSectionsBySubTab: Partial<
        Record<AdminSubTabKey, Array<{ id: string; label: string; badge?: string }>>
      > = {
        jerarquia: [
          {
            id: 'niveles',
            label: '1.1 Niveles de Estructura',
            badge: `${topologyLevels?.length || 5} niveles`,
          },
          {
            id: 'mapa',
            label: '1.2 Árbol y Mapa de Ubicaciones',
            badge: `${orgNodes.length}`,
          },
          {
            id: 'folios',
            label: '1.3 Reglas de Foliado Automático',
          },
        ],
        usuarios: [
          { id: 'iam_users', label: '3.1 Perfiles y Colaboradores' },
          { id: 'activation_pass', label: '3.2 Pases de Activación Sin Correo' },
          { id: 'qr_links', label: '3.3 Enlaces QR y Solicitudes' },
        ],
        equipos_instrumentos: [
          {
            id: 'teams_routing',
            label: '4.1 Equipos y Reglas de Enrutamiento',
            badge: `${teams.length}`,
          },
          {
            id: 'instruments',
            label: '4.2 Catálogo de Medidores / Instrumentos',
            badge: `${calibratedInstruments.length}`,
          },
        ],
        reportes: [
          { id: 'report_templates', label: 'Plantillas y Formato PDF/Docs' },
          { id: 'report_policy', label: 'Política de Exportación y Dossier' },
        ],
        sso: [
          { id: 'sso_entra', label: '1. SSO Corporativo y Evidencias' },
          { id: 'sso_gws', label: '2. Google Workspace (Drive / Sheets)' },
          { id: 'sso_chat', label: '3. Alertas Teams / Google Chat' },
          { id: 'sso_qr_pin', label: '4. Política QR y PIN en Estación' },
          { id: 'sso_webhooks', label: '5. Webhooks ERP / MES' },
        ],
      };

      const adminTwoLevelTabs: TwoLevelMainTabItem<'setup' | 'control' | 'ti', AdminSubTabKey>[] = [];
      if (guidedSteps.length > 0) {
        adminTwoLevelTabs.push({
          id: 'setup',
          label: 'Estructura Operativa',
          badge: `${completedGuidedCount}/${guidedSteps.length} configurados`,
          badgeTone: 'emerald',
          subtabs: guidedSteps.map((s) => ({
            id: s.id,
            label: s.label,
            statusDot: s.completed ? 'done' : 'pending',
            sections: adminSectionsBySubTab[s.id],
          })),
        });
      }
      if (controlTabs.length > 0) {
        adminTwoLevelTabs.push({
          id: 'control',
          label: 'Personalización y Control',
          subtabs: controlTabs.map((t) => ({
            id: t.id,
            label: t.label,
            sections: adminSectionsBySubTab[t.id],
          })),
        });
      }
      if (itTabs.length > 0) {
        adminTwoLevelTabs.push({
          id: 'ti',
          label: 'Conexiones y Seguridad TI',
          badge: 'Solo TI',
          badgeTone: 'indigo',
          subtabs: itTabs.map((t) => ({
            id: t.id,
            label: t.label,
            sections: adminSectionsBySubTab[t.id],
          })),
        });
      }

      const activeAdminMainTab: 'setup' | 'control' | 'ti' =
        adminTwoLevelTabs.find((t) => t.subtabs.some((s) => s.id === adminSubTab))?.id ||
        adminTwoLevelTabs[0]?.id ||
        'setup';

      const activeSubTabSections = adminSectionsBySubTab[adminSubTab] || [];
      const activeAdminSection =
        activeSubTabSections.find((sec) => sec.id === adminSectionBySubTab[adminSubTab])?.id ||
        activeSubTabSections[0]?.id ||
        '';

      return (
        <div className="space-y-4">
          <TwoLevelModuleNav
            tabs={adminTwoLevelTabs}
            activeTabId={activeAdminMainTab}
            activeSubtabId={adminSubTab}
            onSelectTab={(_tabId, firstSubId) => setAdminSubTab(firstSubId)}
            onSelectSubtab={(subId) => setAdminSubTab(subId)}
            activeSectionId={activeAdminSection}
            onSelectSection={(sectionId) =>
              setAdminSectionBySubTab((prev) => ({ ...prev, [adminSubTab]: sectionId }))
            }
          />

          {adminSubTab === 'flags' && (
            <FeatureFlagsManager
              modules={localModules}
              isSaving={isSavingModules}
              hasUnsavedChanges={hasUnsavedModuleChanges}
              onNavigateToDataHub={
                isClientModuleActive('datahub', featureFlags, disabledModuleKeys)
                  ? () => setActiveNavId('datahub')
                  : undefined
              }
              onToggleModule={(modId) => {
                setLocalModules((prev) =>
                  prev.map((m) => (m.id === modId && !m.locked ? { ...m, enabled: !m.enabled } : m))
                );
                setHasUnsavedModuleChanges(true);
              }}
              onToggleSubFeature={(modId, subKey) => {
                setLocalModules((prev) =>
                  prev.map((m) =>
                    m.id === modId
                      ? {
                          ...m,
                          subFeatures: m.subFeatures.map((sf) =>
                            sf.key === subKey ? { ...sf, enabled: !sf.enabled } : sf
                          ),
                        }
                      : m
                  )
                );
                setHasUnsavedModuleChanges(true);
              }}
              onSaveChanges={async () => {
                setIsSavingModules(true);
                try {
                  const nextFlags = serializeClientModuleFlags(localModules);
                  const res = await repositories.admin.saveBranding({
                    ui: {
                      feature_flags: nextFlags,
                    },
                  });
                  if (res?.success) {
                    applyFeatureFlags(nextFlags);
                    setHasUnsavedModuleChanges(false);
                    toast.success('Configuración de módulos guardada y aplicada al menú');
                    await revalidateWorkspace({ forceRefresh: true });
                  }
                } finally {
                  setIsSavingModules(false);
                }
              }}
            />
          )}

          {adminSubTab === 'jerarquia' && (
            <div className="space-y-4">
              {activeAdminSection === 'niveles' && (
                <PolymorphicTopologyPanel
                  onSchemaSaved={async (savedSchema) => {
                    setTopologyLevels(savedSchema.levels);
                    setSchemaSyncKey((k) => k + 1);
                    await loadDomainData();
                    await revalidateWorkspace({ forceRefresh: true });
                  }}
                />
              )}
              {activeAdminSection === 'mapa' && (
                <OrgHierarchySequencesPanel
                  plants={effectivePlants}
                  topologyLevels={topologyLevels}
                  schemaSyncKey={schemaSyncKey}
                  section="tree"
                  onHierarchyChanged={async () => {
                    await loadDomainData();
                    await revalidateWorkspace({ forceRefresh: true });
                  }}
                />
              )}
              {activeAdminSection === 'folios' && (
                <OrgHierarchySequencesPanel
                  plants={effectivePlants}
                  topologyLevels={topologyLevels}
                  schemaSyncKey={schemaSyncKey}
                  section="sequences"
                  onHierarchyChanged={async () => {
                    await loadDomainData();
                    await revalidateWorkspace({ forceRefresh: true });
                  }}
                />
              )}
            </div>
          )}

          {adminSubTab === 'equipos_instrumentos' && (
            <div className="space-y-4">
              {activeAdminSection === 'teams_routing' && (
                <WorkTeamsRoutingPanel
                  plants={effectivePlants}
                  orgNodes={orgNodes}
                  shifts={effectiveShifts}
                  onTeamsChanged={async () => {
                    await loadDomainData();
                    await revalidateWorkspace({ forceRefresh: true });
                  }}
                />
              )}
              {activeAdminSection === 'instruments' && (
                <TeamsAndInstrumentsPanel
                  plants={effectivePlants}
                  orgNodes={orgNodes}
                  initialSection="instruments"
                  onCatalogChanged={async () => {
                    await loadDomainData();
                    await revalidateWorkspace({ forceRefresh: true });
                  }}
                />
              )}
            </div>
          )}

          {adminSubTab === 'turnos' && (
            <div className="space-y-4">
              <PlantShiftsPanel
                plants={effectivePlants}
                onShiftsChanged={async () => {
                  await loadDomainData();
                  await revalidateWorkspace({ forceRefresh: true });
                }}
              />
            </div>
          )}

          {adminSubTab === 'rotaciones' && (
            <div className="space-y-4">
              <RosterRotationsSchedulesPanel
                plants={effectivePlants}
                orgNodes={orgNodes}
                shifts={effectiveShifts}
                protocols={rawProtocols}
                rotationsOnly
                onOpenQualityCalendar={openQualityCalendar}
              />
            </div>
          )}

          {adminSubTab === 'usuarios' && (
            <div className="space-y-4">
              {activeAdminSection === 'iam_users' && (
                <EnterpriseIamUsersHubPanel plants={effectivePlants} shifts={effectiveShifts} />
              )}
              {activeAdminSection === 'activation_pass' && (
                <AccessAndChatGovernancePanel section="ACTIVATION_PASS" />
              )}
              {activeAdminSection === 'qr_links' && (
                <QrOnboardingGateConfigPanel
                  plants={effectivePlants}
                  shifts={effectiveShifts}
                  section="LINKS_AND_REQUESTS"
                />
              )}
            </div>
          )}
          {adminSubTab === 'audit' && <AuditTrailPanel />}
          {adminSubTab === 'branding' && <BrandingIdentityPanel />}
          {adminSubTab === 'reportes' && (
            <div className="space-y-4">
              {activeAdminSection === 'report_templates' && (
                <ReportTemplatesConfigPanel
                  onOpenSsoSettings={canConfigureSso ? () => setAdminSubTab('sso') : undefined}
                />
              )}
              {activeAdminSection === 'report_policy' && (
                <DataHubReportPolicyPanel onPolicySaved={(saved) => setReportExportPolicy(saved)} />
              )}
            </div>
          )}
          {adminSubTab === 'ia' && <AiSecurityVaultPanel />}

          {adminSubTab === 'sso' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 px-4 py-2.5 text-xs text-indigo-950">
                <strong>Zona Exclusiva de TI y Seguridad:</strong> Selecciona arriba la conexión que necesites configurar.
                Los pases de activación sin correo y enlaces QR de piso viven ahora en el{' '}
                <button
                  type="button"
                  onClick={() => setAdminSubTab('usuarios')}
                  className="underline font-bold cursor-pointer"
                >
                  Paso 3 · Perfiles, Colaboradores y Activación
                </button>
                .
              </div>

              {activeAdminSection === 'sso_entra' && (
                <SsoFederationGovernancePanel
                  mappings={ssoMappings}
                  storageConfig={storageConfig}
                  triajePolicy={triajePolicy}
                  availableSites={effectivePlants}
                  onSaveMapping={async (mapping) => {
                    const res = await repositories.admin.saveSsoGroupMapping(mapping);
                    if (res?.success) {
                      toast.success('Regla de acceso corporativo guardada');
                      const refreshed = await repositories.admin.getSsoGroupMappings();
                      if (refreshed?.success) setSsoMappings(refreshed.mappings || []);
                    }
                  }}
                  onSaveTriajePolicy={async (nextPolicy) => {
                    if (!repositories.admin.saveTriajePolicy) return;
                    const res = await repositories.admin.saveTriajePolicy(nextPolicy);
                    if (res?.success && res.policy) {
                      setTriajePolicy(res.policy);
                      toast.success(
                        res.policy.require_sso_for_qr_report
                          ? 'Política actualizada: el reporte por QR ahora requiere sesión corporativa'
                          : 'Política actualizada: el reporte por QR permite envío rápido verificado sin contraseña'
                      );
                    }
                  }}
                />
              )}

              {activeAdminSection === 'sso_gws' && <GoogleWorkspaceSsoConfigCard />}

              {activeAdminSection === 'sso_chat' && (
                <AccessAndChatGovernancePanel section="IT_ONLY" />
              )}

              {activeAdminSection === 'sso_qr_pin' && (
                <QrOnboardingGateConfigPanel
                  plants={effectivePlants}
                  shifts={effectiveShifts}
                  section="SECURITY_POLICY"
                />
              )}

              {activeAdminSection === 'sso_webhooks' && <DataHubWebhooksPanel />}
            </div>
          )}
        </div>
      );
    }

    // Default: Operational Dashboard View
    return (
      <OperationalDashboardView
        stations={dashboardStations}
        analyticalRecords={analyticalRecords}
        rawAudits={rawAudits}
        rawTickets={rawTickets}
        plants={effectivePlants}
        areas={effectiveAreas}
        orgNodes={orgNodes}
        orgLevelLabels={orgLevelLabels}
        plantShifts={effectiveShifts}
        reportExportPolicy={reportExportPolicy}
        nextConsecutiveId={nextConsecutiveId}
        predictiveRisks={predictiveRisks}
        prescriptiveRecommendations={recommendations}
        onSelectStation={(st) => {
          setSelectedKioskAssetId(st.id_activo);
        }}
        onStartInspection={(st, mode) => {
          setSelectedKioskAssetId(st.id_activo);
          setSelectedKioskMode(mode);
          setActiveNavId('kiosco');
        }}
        onSaveCoordinates={async (assetId, coordX, coordY, detectedAreaId) => {
          const res = await repositories.assets.saveCoordinates(assetId, coordX, coordY, detectedAreaId);
          if (res?.success) {
            toast.success(`Coordenadas CAD actualizadas para ${assetId} (${coordX}%, ${coordY}%)`);
            await loadDomainData();
          }
        }}
        onSaveFloorplanConfig={async (idPlanta, configObj) => {
          const res = await repositories.assets.saveFloorplanConfig(idPlanta, configObj);
          if (res?.success) {
            await loadDomainData();
            await revalidateWorkspace({ forceRefresh: true });
          }
        }}
        onSaveHotspotTheme={async (bgUrl) => {
          await repositories.admin.saveBranding({
            ui: { hotspot_bg_url: bgUrl },
          });
          await revalidateWorkspace({ forceRefresh: true });
        }}
        onPersistBiConfig={async (cfg) => {
          await repositories.admin.saveBranding({
            ui: { bi_builder_config: cfg },
          });
          await revalidateWorkspace({ forceRefresh: true });
        }}
        onQuickExportDataset={async (dataset, destination = 'CSV_DOWNLOAD') => {
          const res = await repositories.datahub.exportReport({
            active_dataset: dataset,
            output_destination: destination,
            report_prefix: `ESD_${dataset}`,
          });
          if (res?.success) {
            const content = res.jsonContent || res.csvContent || '';
            const mime = res.jsonContent ? 'application/json;charset=utf-8;' : 'text/csv;charset=utf-8;';
            const blob = new Blob([content], { type: mime });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = res.fileName || `ESD_${dataset}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            toast.success(`Exportado ${res.fileName} (${res.rowsExported} filas)`);
          }
        }}
        onNavigateDataHub={() => setActiveNavId('datahub')}
        onRefreshDashboard={async () => {
          await loadDomainData();
          await revalidateWorkspace({ forceRefresh: true });
        }}
        onExportSegmentedReport={async (req) => {
          const res = await repositories.admin.generateCertificate({
            id_activo: req.id_activo,
            format: req.format,
            override: req.override,
          });
          if (res?.success) {
            if (req.format === 'PDF' && res.sha256 && res.asset) {
              downloadCertifiedStationPdf({
                idActivo: res.asset.id_activo || req.id_activo,
                descripcion: res.asset.descripcion,
                plantName: (res as { plant_name?: string }).plant_name || res.asset.plantName,
                estadoKpi: res.asset.estado_kpi,
                sha256: res.sha256,
                generatedAt: res.generated_at || new Date().toISOString(),
                linkedSops: res.linked_sops,
                audits: res.audits,
                tickets: res.tickets,
              });
              toast.success(`Certificado PDF ${req.id_activo} descargado`, {
                description: `Sello SHA-256: ${res.sha256.slice(0, 16)}…`,
              });
              return;
            }
            if (res.url) {
              const a = document.createElement('a');
              a.href = res.url;
              a.download = res.fileName || `Certificado_${req.id_activo}`;
              a.click();
            }
            toast.success(`Expediente ${res.fileName} descargado`, {
              description: 'Trazabilidad oficial ANSI/ESD S20.20.',
            });
          }
        }}
        onActionRecommendation={async (rec) => {
          await repositories.leads.submitB2BQuoteRequest({
            id_solucion: rec.id_solucion,
            origen_disparo: 'DASHBOARD_ALERT',
            contexto_tecnico_json: rec.contexto_disparo_json,
          });
          await repositories.ai.updateRecommendationStatus(rec.id_recomendacion, 'SOLICITADA');
          toast.success('Solicitud B2B registrada en CRM');
          await loadDomainData();
        }}
        onDismissRecommendation={async (rec) => {
          await repositories.ai.updateRecommendationStatus(rec.id_recomendacion, 'DESCARTADA');
          await loadDomainData();
        }}
        onOpenAssetLifecycle={(assetId) => setLifecycleAssetId(assetId)}
      />
    );
  };

  const commandPaletteItems = useMemo<CommandPaletteItem[]>(() => {
    const items: CommandPaletteItem[] = [];
    if (activePlaneView === 'TENANT') {
      if (copilotEnabled) {
        items.push({
          id: 'act-copilot',
          label: 'Abrir Asistente Normativo IA',
          subtitle: 'Consultas guiadas sobre tus procedimientos aprobados',
          category: 'ACCION',
          iconName: 'sparkles',
          badge: 'IA',
          onSelect: () => setCopilotOpen(true),
        });
      }
      items.push({
        id: 'act-new-audit',
        label: 'Iniciar Nueva Auditoría / Verificación',
        subtitle: 'Inspección de campo con lectura científica 10^n',
        category: 'ACCION',
        iconName: 'qr',
        badge: 'Auditorías',
        onSelect: () => {
          setSelectedKioskAssetId(undefined);
          setSelectedKioskMode('AUDITORIA');
          setActiveNavId('kiosco');
        },
      });
      for (const st of scopedStations.slice(0, 12)) {
        items.push({
          id: `st-${st.id_activo}`,
          label: `${st.id_activo} · ${st.descripcion}`,
          subtitle: `${st.nombre_area || st.id_area} · ${plantNameMap.get(st.id_planta) || st.id_planta}`,
          category: 'ESTACION',
          iconName: 'cpu',
          badge: st.estado_kpi || 'ACTIVO',
          keywords: `${st.id_activo} ${st.descripcion} ${st.tipo_activo || ''}`,
          onSelect: () => setLifecycleAssetId(st.id_activo),
        });
      }
      for (const t of capaTickets.filter((x) => x.estado === 'ABIERTO').slice(0, 10)) {
        items.push({
          id: `capa-${t.id_ticket}`,
          label: `${t.id_ticket} · ${t.descripcion_activo}`,
          subtitle: t.notas || 'Ticket CAPA abierto pendiente de cierre certificado',
          category: 'TICKET_CAPA',
          iconName: 'wrench',
          badge: t.id_activo,
          keywords: `${t.id_ticket} ${t.id_activo} ${t.notas}`,
          onSelect: () => {
            setActiveNavId('capa');
            handleOpenCapaCertification(t);
          },
        });
      }
    }
    return items;
  }, [activePlaneView, copilotEnabled, scopedStations, plantNameMap, capaTickets]);

  const breadcrumbTrail = useMemo<BreadcrumbSegment[]>(() => {
    const trail: BreadcrumbSegment[] = [];
    if (activeNavId === 'admin') {
      const labels: Record<AdminSubTabKey, string> = {
        flags: 'Módulos Activos',
        jerarquia: '1. Estructura y Ubicaciones',
        equipos_instrumentos: '4. Equipos, Reglas y Medidores',
        turnos: '2. Horarios de Turno',
        rotaciones: '5. Rotaciones de Personal',
        usuarios: '3. Perfiles, Colaboradores y Activación',
        audit: 'Bitácora de Auditoría',
        branding: 'Identidad Visual',
        reportes: 'Plantillas de Reportes',
        ia: 'Inteligencia Artificial Propia',
        sso: 'Accesos Corporativos y Google Drive',
      };
      trail.push({ label: labels[adminSubTab] });
    }
    if (certifyingTicket) {
      trail.push({
        label: certifyingTicket.id_ticket,
        onClick: () => setCertifyingTicket(null),
      });
    } else if (lifecycleAssetId) {
      trail.push({
        label: `Hoja de Vida · ${lifecycleAssetId}`,
        onClick: () => setLifecycleAssetId(null),
      });
    }
    return trail;
  }, [activeNavId, adminSubTab, certifyingTicket, lifecycleAssetId]);

  return (
    <>
      <EnterpriseAppShell
        activeNavId={activeNavId}
        onSelectNav={(navId: string, _moduleId: ModuleId) => {
          if (navId === 'copiloto_ia') {
            setCopilotOpen(true);
            return;
          }
          if (navId === 'kiosco') {
            setSelectedKioskAssetId(undefined);
            setSelectedKioskMode(undefined);
          }
          setActiveNavId(navId);
        }}
        navGroups={navGroups}
        breadcrumbTrail={breadcrumbTrail}
        commandPaletteItems={commandPaletteItems}
        onNavigateToCheckout={() => navigateToCommercialRoute('/checkout')}
        onOpenBillingAdmin={() => {
          setActiveNavId('billing');
        }}
        onOpenAdminChat={() => {
          setChatInitialChannel('ADMIN_DIRECT');
          setChatInitialTicketId(undefined);
          setChatOpen(true);
        }}
        topBarActions={
          <LocalCloudToolbar
            unreadChatCount={unreadChatCount}
            onOpenChat={() => {
              setChatInitialChannel('ADMIN_DIRECT');
              setChatInitialTicketId(undefined);
              setChatOpen(true);
            }}
            onOpenQuickFailureReport={() => navigateToReportRoute('/report')}
            onNavigateCommercial={navigateToCommercialRoute}
            onDataChanged={loadDomainData}
            onOpenAssetInKiosk={(assetId) => {
              setSelectedKioskAssetId(assetId);
              setSelectedKioskMode('AUDITORIA');
              setActiveNavId('kiosco');
            }}
          />
        }
      >
        {unassignedBanner && (
          <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
            <div>
              <strong>Perfil de Permisos pendiente de asignación</strong> ·{' '}
              {unassignedBanner.message ||
                'Puedes consultar información y levantar reportes rápidos de falla mientras el Administrador activa tu perfil.'}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setChatInitialChannel('ADMIN_DIRECT');
                  setChatOpen(true);
                }}
                className="px-3 py-1 rounded-lg bg-amber-900 text-white font-bold text-[11px] cursor-pointer"
              >
                Enviar mensaje al Administrador
              </button>
              <button
                type="button"
                onClick={() => {
                  sessionStorage.removeItem(UNASSIGNED_BASIC_BANNER_STORAGE_KEY);
                  setUnassignedBanner(null);
                }}
                className="text-amber-800 hover:underline text-[11px] font-semibold cursor-pointer"
              >
                Ocultar
              </button>
            </div>
          </div>
        )}
        {renderMainContent()}
      </EnterpriseAppShell>

      <InternalTeamChatDrawer
        open={chatOpen}
        initialChannel={chatInitialChannel}
        initialTicketId={chatInitialTicketId}
        plants={effectivePlants}
        areas={effectiveAreas}
        onClose={() => setChatOpen(false)}
        onAccessResolved={async () => {
          await loadDomainData();
          await revalidateWorkspace({ forceRefresh: true });
        }}
      />

      <RayitoFloatingWidget
        open={copilotOpen}
        enabled={copilotEnabled && activePlaneView === 'TENANT'}
        onToggleOpen={setCopilotOpen}
        activeModule={activeNavId}
        activeAssetId={lifecycleAssetId || certifyingTicket?.id_activo || selectedKioskAssetId}
        onAskCopilot={(payload) => repositories.ai.queryAgenticCopilot(payload)}
        onSubmitQuoteRequest={(quote) => repositories.leads.submitB2BQuoteRequest(quote)}
        onExecuteNavigationAction={(action) => {
          if (action.action_kind === 'OPEN_ASSET' && action.target_entity_id) {
            setLifecycleAssetId(action.target_entity_id);
            return;
          }
          if (action.action_kind === 'START_AUDIT' && action.target_entity_id) {
            setSelectedKioskAssetId(action.target_entity_id);
            setSelectedKioskMode('VERIFICACION');
            setActiveNavId('kiosco');
            setCopilotOpen(false);
            return;
          }
          if (action.target_module === 'calidad' && action.target_subtab === 'calendario') {
            if (typeof window !== 'undefined') {
              window.sessionStorage.setItem('esd_quality_initial_tab', 'calendario');
            }
          }
          setActiveNavId(action.target_module);
          setCopilotOpen(false);
        }}
      />

      <CapaResolutionDrawer
        ticket={activeNavId === 'capa' ? null : certifyingTicket}
        rcaSuggestions={certifyingTicket ? rcaByTicket[certifyingTicket.id_ticket] : []}
        matchedSop={certifyingTicket ? matchedSopByTicket[certifyingTicket.id_ticket] || null : null}
        onClose={() => setCertifyingTicket(null)}
        onUploadPhoto={(payload) => repositories.storage.uploadEvidenceBlob(payload)}
        onResolve={async (payload) => {
          const res = await repositories.capa.resolveTicket({
            id_ticket: payload.id_ticket,
            causa_raiz: payload.causa_raiz,
            acciones_correctivas: payload.acciones_correctivas,
            causa_raiz_categoria: payload.causa_raiz_categoria,
            componente_afectado: payload.componente_afectado,
            accion_correctiva_tipo: payload.accion_correctiva_tipo,
            lectura_post_mantisa: payload.lectura_post_mantisa,
            lectura_post_exponente: payload.lectura_post_exponente,
            ai_quality_score: payload.ai_quality_score,
            ai_assisted_draft: payload.ai_assisted_draft,
            medicion_cierre: payload.medicion_cierre,
            medicion_cierre_log10: payload.medicion_cierre_log10,
            evidencias: payload.evidencias,
            evidencia_url: payload.evidencias[0],
            estado: 'CERRADO',
          });
          if (res?.success) {
            toast.success(`Ticket ${payload.id_ticket} certificado y estación liberada`);
            setCertifyingTicket(null);
            await loadDomainData();
          }
        }}
      />
      <AssetLifecycleDrawer
        assetId={lifecycleAssetId}
        onClose={() => setLifecycleAssetId(null)}
        onOpenReportUrl={navigateToReportRoute}
      />
      <GlobalRevisionLedgerHost />
    </>
  );
};

export const App: React.FC = () => {
  return (
    <EnterpriseRootProvider>
      <EnterpriseRouter
        renderWorkspace={({ navigateToCommercialRoute, navigateToReportRoute }) => (
          <WorkspaceScreen
            navigateToCommercialRoute={navigateToCommercialRoute}
            navigateToReportRoute={navigateToReportRoute}
          />
        )}
      />
    </EnterpriseRootProvider>
  );
};

export default App;
