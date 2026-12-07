import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  CapaTicketDto,
  DashboardAuditRecordDto,
  EtlPreviewResponse,
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  PlantShiftDto,
  PredictiveAssetRisk,
  SavedEtlProfile,
  TenantWorkTeamDto,
} from '../../core/types/domain';
import type {
  AnalyticalAuditRecord,
  DashboardStationSummary,
} from '../dashboard/types';
import {
  applyExecutiveFilters,
  buildAppliedFilterChips,
  INITIAL_EXECUTIVE_FILTERS,
  resolveDateWindow,
  type ExecutiveAnalyticsFilters,
} from '../../shared/analytics/analyticsFilterModel';
import {
  StickyAnalyticsFilterBar,
  type ExecutiveExportAction,
} from '../../shared/analytics/StickyAnalyticsFilterBar';
import type { ChartCaptureRegistry } from '../../shared/analytics/HighResEChartCard';
import { exportExecutiveAnalysis } from '../../shared/analytics/executiveAnalyticsExporter';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { BiBoardStudioPanel } from './components/BiBoardStudioPanel';
import { ConsolidatedAuditPackPanel } from './components/ConsolidatedAuditPackPanel';
import { DataHubBiReportBuilderPanel } from './components/DataHubBiReportBuilderPanel';
import { DataHubReportPolicyPanel } from './components/DataHubReportPolicyPanel';
import { DataHubWebhooksPanel } from './components/DataHubWebhooksPanel';
import { RtlsHardwareConfigPanel } from '../rtls/RtlsHardwareConfigPanel';

type DataHubSectionTab =
  | 'board_studio'
  | 'audit_pack'
  | 'tabular_queries'
  | 'scheduled_reports'
  | 'report_policy'
  | 'webhooks'
  | 'rtls';

const DATASETS = [
  { id: 'MASTER_EAV_PIVOT', label: 'Registros de Auditorías', desc: 'Lecturas y dictámenes normativos S20.20' },
  { id: 'ASSETS_INVENTORY', label: 'Estaciones ESD', desc: 'Inventario maestro de activos y protocolos' },
  { id: 'CAPA_TICKETS', label: 'Acciones Correctivas', desc: 'Hallazgos, causa raíz y cierres verificados' },
  { id: 'AUDIT_TRAIL_ISO', label: 'Bitácora de Auditoría', desc: 'Trazabilidad histórica de eventos' },
  { id: 'QUALITY_CATALOG', label: 'Catálogo de Calidad', desc: 'Parámetros normativos y tolerancias' },
] as const;

export interface DataHubEtlViewProps {
  rtlsEnabled?: boolean;
  orgNodes?: OrgHierarchyNodeDto[];
  orgLevelLabels?: OrgHierarchyLevelLabelsConfig;
  stations?: Array<DashboardStationSummary & { id_planta?: string; id_area?: string }>;
  analyticalRecords?: AnalyticalAuditRecord[];
  rawAudits?: DashboardAuditRecordDto[];
  rawTickets?: CapaTicketDto[];
  plantShifts?: PlantShiftDto[];
  predictiveRisks?: PredictiveAssetRisk[];
  onOpenControlCenterAnalysis?: () => void;
}

export const DataHubEtlView: React.FC<DataHubEtlViewProps> = ({
  rtlsEnabled = true,
  orgNodes = [],
  orgLevelLabels,
  stations = [],
  analyticalRecords = [],
  rawAudits = [],
  rawTickets = [],
  plantShifts = [],
  predictiveRisks = [],
  onOpenControlCenterAnalysis,
}) => {
  const { repositories, etlProfiles, workspaceCatalogs, revalidateWorkspace } = useEnterpriseContext();
  const [sectionTab, setSectionTab] = useState<DataHubSectionTab>('board_studio');
  const [activeDataset, setActiveDataset] = useState<string>('MASTER_EAV_PIVOT');
  const [executiveFilters, setExecutiveFilters] =
    useState<ExecutiveAnalyticsFilters>(INITIAL_EXECUTIVE_FILTERS);
  const [workTeams, setWorkTeams] = useState<TenantWorkTeamDto[]>([]);
  const [exportingAnalysis, setExportingAnalysis] = useState(false);
  const chartCaptureRegistryRef = useRef<ChartCaptureRegistry>(new Map());

  const [destination, setDestination] = useState<'CSV_DOWNLOAD' | 'JSON_DOWNLOAD'>('CSV_DOWNLOAD');
  const [delimiter, setDelimiter] = useState<',' | ';' | '\t'>(',');
  const [profileName, setProfileName] = useState('Reporte Normativo S20.20');
  const [reportPrefix, setReportPrefix] = useState('ESD_S2020_Export');
  const [preview, setPreview] = useState<EtlPreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    let active = true;
    repositories.iamOrg
      ?.getOverview()
      .then((res) => {
        if (active && res?.success && Array.isArray(res.work_teams)) {
          setWorkTeams(res.work_teams);
        }
      })
      .catch(() => {
        // Fallback a equipos predeterminados
      });
    return () => {
      active = false;
    };
  }, [repositories]);

  const plants = workspaceCatalogs.plantas || [];
  const areas = workspaceCatalogs.areas || [];
  const effectiveShifts = plantShifts.length > 0 ? plantShifts : workspaceCatalogs.turnos || [];

  const uniqueProtocols = useMemo(
    () => Array.from(new Set(stations.map((s) => s.protocolo || 'ANSI/ESD S20.20'))),
    [stations]
  );

  const filteredExecutive = useMemo(
    () =>
      applyExecutiveFilters(stations, analyticalRecords, executiveFilters, {
        plants,
        areas,
        orgNodes,
        workTeams,
        rawTickets,
      }),
    [stations, analyticalRecords, executiveFilters, plants, areas, orgNodes, workTeams, rawTickets]
  );

  const appliedFilterChips = useMemo(
    () =>
      buildAppliedFilterChips(executiveFilters, {
        plants,
        areas,
        orgNodes,
        orgLevelLabels,
        workTeams,
      }),
    [executiveFilters, plants, areas, orgNodes, orgLevelLabels, workTeams]
  );

  const resolvedWindow = useMemo(
    () =>
      resolveDateWindow(
        executiveFilters.datePreset,
        executiveFilters.dateFrom,
        executiveFilters.dateTo
      ),
    [executiveFilters.datePreset, executiveFilters.dateFrom, executiveFilters.dateTo]
  );

  const derivedDictamen: 'TODOS' | 'SOLO_CUMPLE' | 'SOLO_FALLAS' =
    executiveFilters.status === 'CUMPLE'
      ? 'SOLO_CUMPLE'
      : executiveFilters.status === 'FALLA' ||
          executiveFilters.status === 'VENCIDO' ||
          executiveFilters.status === 'CRITICA' ||
          executiveFilters.status === 'ALTA'
        ? 'SOLO_FALLAS'
        : 'TODOS';

  const currentConfig: Partial<SavedEtlProfile> = useMemo(
    () => ({
      active_dataset: activeDataset,
      output_destination: destination,
      csv_delimiter: delimiter,
      report_prefix: reportPrefix,
      filters: {
        period: 'TODO',
        id_planta: executiveFilters.plantId === 'ALL' ? 'TODAS' : executiveFilters.plantId,
        dictamen: derivedDictamen,
        date_from: resolvedWindow.from || '',
        date_to: resolvedWindow.to || '',
      },
    }),
    [activeDataset, destination, delimiter, reportPrefix, executiveFilters.plantId, derivedDictamen, resolvedWindow]
  );

  const loadPreview = async (cfg: Partial<SavedEtlProfile> = currentConfig) => {
    setLoading(true);
    try {
      const res = await repositories.datahub.getPreview(cfg);
      if (res?.success) setPreview(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sectionTab === 'tabular_queries') {
      void loadPreview(currentConfig);
    }
  }, [sectionTab, activeDataset, executiveFilters.plantId, derivedDictamen, resolvedWindow.from, resolvedWindow.to]);

  const handleExportAnalysis = useCallback(
    async (action: ExecutiveExportAction) => {
      setExportingAnalysis(true);
      try {
        const capturedCharts = Array.from(chartCaptureRegistryRef.current.values())
          .map((fn) => fn())
          .filter((item): item is NonNullable<typeof item> => Boolean(item));

        const res = await exportExecutiveAnalysis(action, {
          moduleTitle: 'Reportes e Inteligencia Operativa · Análisis Ejecutivo',
          filePrefix: 'Reportes_Inteligencia_Operativa',
          appliedFilterLabels: appliedFilterChips.map((c) => c.label),
          dataset: filteredExecutive,
          capturedCharts,
        });
        if (!res.requiresGoogleSetup) {
          toast.success(`Exportación lista: ${res.fileName}`, { description: res.hint });
        }
      } catch (err: unknown) {
        toast.error('No se pudo exportar el análisis', {
          description: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setExportingAnalysis(false);
      }
    },
    [appliedFilterChips, filteredExecutive]
  );

  const triggerDownload = (content: string, mime: string, fileName: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExport = async () => {
    const res = await repositories.datahub.exportReport(currentConfig);
    if (!res?.success) return;
    if (res.jsonContent) {
      triggerDownload(res.jsonContent, 'application/json;charset=utf-8;', res.fileName || 'ESD_Export.json');
      toast.success(`Archivo JSON descargado (${res.rowsExported} filas)`);
    } else if (res.csvContent) {
      triggerDownload(res.csvContent, 'text/csv;charset=utf-8;', res.fileName || 'ESD_Export.csv');
      toast.success(`Archivo CSV descargado (${res.rowsExported} filas × ${res.columnsExported} columnas)`);
    }
  };

  const handleSaveProfile = async () => {
    if (!profileName.trim()) return;
    setSavingProfile(true);
    try {
      const newProf: SavedEtlProfile = {
        profile_id: `prf_${Date.now().toString().slice(-5)}`,
        profile_name: profileName.trim(),
        button_label: profileName.trim().slice(0, 22),
        icon: 'fa-file-export',
        quick_action_targets: ['dashboard', 'datahub'],
        active_dataset: activeDataset,
        output_destination: destination,
        csv_delimiter: delimiter,
        scientific_format: 'HUMAN_POW',
        null_placeholder: 'N/A',
        date_format: 'ISO_LOCAL',
        report_prefix: reportPrefix || 'ESD_Export',
        filters: {
          period: 'TODO',
          id_planta: executiveFilters.plantId === 'ALL' ? 'TODAS' : executiveFilters.plantId,
          dictamen: derivedDictamen,
          date_from: resolvedWindow.from || '',
          date_to: resolvedWindow.to || '',
        },
        joins: { include_asset_metadata: true, include_capa_summary: true, include_evaluation_result: true },
        base_columns: [],
        selected_question_ids: [],
        auto_include_all_questions: true,
      };
      const updated = [newProf, ...etlProfiles.filter((p) => p.profile_name !== newProf.profile_name)];
      const res = await repositories.admin.saveBranding({ ui: { etl_profiles: updated } });
      if (res?.success) {
        toast.success(`Perfil de exportación "${newProf.profile_name}" guardado`);
        await revalidateWorkspace({ forceRefresh: true });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabecera limpia de Reportes e Inteligencia (Estudio de Construcción y Configuración) */}
      <Card className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-lg bg-[var(--token-brand-tint)] text-[var(--token-brand-primary)] flex items-center justify-center shrink-0">
            <BrandIcon name="barChart" size={18} />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-[var(--token-text-primary)]">
              Reportes e Inteligencia
            </h2>
            <p className="text-xs text-[var(--token-text-muted)]">
              Diseña y publica tableros visuales para el Centro de Control, consulta datos en tablas y genera expedientes de auditoría.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-bold gap-0.5">
            {(
              [
                { id: 'board_studio', label: 'Constructor de Tableros' },
                { id: 'tabular_queries', label: 'Consultas y Tablas' },
                { id: 'audit_pack', label: 'Expediente de Auditoría' },
                { id: 'scheduled_reports', label: 'Entregas Programadas' },
                { id: 'report_policy', label: 'Reglas de Exportación' },
                { id: 'webhooks', label: 'Integraciones' },
                ...(rtlsEnabled ? [{ id: 'rtls' as const, label: 'Rastreo de Activos' }] : []),
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSectionTab(tab.id)}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition ${
                  sectionTab === tab.id
                    ? 'bg-[var(--token-brand-primary)] text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {sectionTab === 'tabular_queries' && (
            <>
              <button
                type="button"
                disabled={savingProfile}
                onClick={handleSaveProfile}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingProfile ? 'Guardando...' : 'Guardar Consulta'}
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer"
              >
                {destination === 'JSON_DOWNLOAD' ? 'Descargar JSON' : 'Descargar CSV'}
              </button>
            </>
          )}
        </div>
      </Card>

      {/* BARRA SUPERIOR DE FILTROS PARA PROBAR DATOS EN VIVO Y EXPORTAR */}
      {(sectionTab === 'board_studio' || sectionTab === 'tabular_queries') && (
        <StickyAnalyticsFilterBar
          filters={executiveFilters}
          onChange={setExecutiveFilters}
          totalCount={
            sectionTab === 'tabular_queries' ? preview?.totalRows || stations.length : stations.length
          }
          filteredCount={
            sectionTab === 'tabular_queries'
              ? preview?.rows?.length || filteredExecutive.stations.length
              : filteredExecutive.stations.length
          }
          countUnitLabel={sectionTab === 'tabular_queries' ? 'registros' : 'estaciones'}
          plants={plants}
          areas={areas}
          orgNodes={orgNodes}
          orgLevelLabels={orgLevelLabels}
          shifts={effectiveShifts}
          workTeams={workTeams}
          protocols={uniqueProtocols}
          onExportAnalysis={handleExportAnalysis}
          exporting={exportingAnalysis}
          capturedChartsCount={sectionTab === 'board_studio' ? chartCaptureRegistryRef.current.size : 0}
        />
      )}

      {/* PESTAÑA PRINCIPAL: CONSTRUCTOR VISUAL DE TABLEROS (react-grid-layout + Apache ECharts) */}
      {sectionTab === 'board_studio' && (
        <BiBoardStudioPanel
          dataset={filteredExecutive}
          plantShifts={effectiveShifts}
          rawAudits={rawAudits}
          predictiveRisks={predictiveRisks}
          captureRegistry={chartCaptureRegistryRef.current}
          onOpenControlCenterAnalysis={onOpenControlCenterAnalysis}
        />
      )}

      {sectionTab === 'audit_pack' && (
        <ConsolidatedAuditPackPanel
          plants={plants}
          orgNodes={orgNodes}
          level3Label={orgLevelLabels?.level_3 || 'Cuadrante / Ubicación'}
        />
      )}

      {sectionTab === 'scheduled_reports' && <DataHubBiReportBuilderPanel />}

      {sectionTab === 'report_policy' && <DataHubReportPolicyPanel />}

      {sectionTab === 'webhooks' && <DataHubWebhooksPanel />}

      {sectionTab === 'rtls' && <RtlsHardwareConfigPanel />}

      {sectionTab === 'tabular_queries' && (
        <div className="space-y-4">
          {/* Selector de 5 Fuentes de Datos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {DATASETS.map((ds) => {
              const active = activeDataset === ds.id;
              return (
                <button
                  key={ds.id}
                  type="button"
                  onClick={() => setActiveDataset(ds.id)}
                  className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                    active
                      ? 'border-[var(--token-brand-primary)] bg-[var(--token-brand-tint)] ring-1 ring-[var(--token-brand-primary)]'
                      : 'border-[var(--token-border-subtle)] bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900">{ds.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{ds.desc}</div>
                </button>
              );
            })}
          </div>

          {/* Perfiles guardados + Configuración de salida */}
          <Card className="p-4 space-y-3">
            {etlProfiles.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-slate-100 text-xs">
                <span className="font-bold text-slate-500 mr-1">Perfiles Rápidos:</span>
                {etlProfiles.map((p) => (
                  <button
                    key={p.profile_id}
                    type="button"
                    onClick={() => {
                      setActiveDataset(p.active_dataset || 'MASTER_EAV_PIVOT');
                      setExecutiveFilters((prev) => ({
                        ...prev,
                        plantId:
                          p.filters?.id_planta && p.filters.id_planta !== 'TODAS'
                            ? p.filters.id_planta
                            : 'ALL',
                        status:
                          p.filters?.dictamen === 'SOLO_CUMPLE'
                            ? 'CUMPLE'
                            : p.filters?.dictamen === 'SOLO_FALLAS'
                              ? 'FALLA'
                              : 'ALL',
                      }));
                      setDestination(p.output_destination === 'JSON_DOWNLOAD' ? 'JSON_DOWNLOAD' : 'CSV_DOWNLOAD');
                      setDelimiter(p.csv_delimiter || ',');
                      setProfileName(p.profile_name);
                      setReportPrefix(p.report_prefix || 'ESD_Export');
                    }}
                    className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 font-semibold text-slate-700 cursor-pointer"
                  >
                    {p.button_label || p.profile_name}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Nombre del Perfil
                </label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Formato de Descarga
                </label>
                <EnterpriseSelect
                  size="xs"
                  searchable={false}
                  value={destination}
                  onChange={(v) => setDestination(v as 'CSV_DOWNLOAD' | 'JSON_DOWNLOAD')}
                  options={[
                    { value: 'CSV_DOWNLOAD', label: 'CSV (Excel / Hojas de cálculo)' },
                    { value: 'JSON_DOWNLOAD', label: 'JSON (Integración de sistemas)' },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Separador y Prefijo de Archivo
                </label>
                <div className="flex gap-1.5">
                  <div className="w-20 shrink-0">
                    <EnterpriseSelect
                      size="xs"
                      searchable={false}
                      value={delimiter}
                      onChange={(v) => setDelimiter(v as ',' | ';' | '\t')}
                      options={[
                        { value: ',', label: ',' },
                        { value: ';', label: ';' },
                        { value: '\t', label: 'TAB' },
                      ]}
                    />
                  </div>
                  <input
                    type="text"
                    value={reportPrefix}
                    onChange={(e) => setReportPrefix(e.target.value)}
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Vista previa de tabla */}
          <Card className="overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">
                Vista Previa ({preview?.totalRows || 0} filas × {preview?.totalCols || 0} columnas)
              </span>
              <button
                type="button"
                onClick={() => void loadPreview(currentConfig)}
                className="text-xs font-semibold text-[var(--token-brand-primary)] hover:underline cursor-pointer"
              >
                Actualizar vista
              </button>
            </div>
            {loading ? (
              <div className="p-6 text-xs text-[var(--token-text-muted)]">
                Cargando vista previa de registros...
              </div>
            ) : preview && preview.headers.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      {preview.headers.map((h) => (
                        <th key={h} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--token-border-subtle)] bg-white font-mono text-[11px]">
                    {preview.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 whitespace-nowrap">
                            {String(cell ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-xs text-[var(--token-text-muted)]">
                Sin filas disponibles para los filtros seleccionados.
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
