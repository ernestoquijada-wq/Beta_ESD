import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  EtlPreviewResponse,
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  SavedEtlProfile,
} from '../../core/types/domain';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { UnifiedOperationalFilterBar } from '../../shared/ui/UnifiedOperationalFilterBar';
import {
  INITIAL_UNIFIED_OPERATIONAL_FILTERS,
  type UnifiedOperationalFilters,
} from '../../shared/utils/hierarchicalFilterHelpers';
import { ConsolidatedAuditPackPanel } from './components/ConsolidatedAuditPackPanel';
import { DataHubBiReportBuilderPanel } from './components/DataHubBiReportBuilderPanel';
import { DataHubReportPolicyPanel } from './components/DataHubReportPolicyPanel';
import { DataHubWebhooksPanel } from './components/DataHubWebhooksPanel';
import { SelfServiceBiCanvasPanel } from '../bi/SelfServiceBiCanvasPanel';
import { RtlsHardwareConfigPanel } from '../rtls/RtlsHardwareConfigPanel';

type DataHubSectionTab = 'audit_pack' | 'etl' | 'bi_canvas' | 'bi_builder' | 'report_policy' | 'webhooks' | 'rtls';

const DATASETS = [
  { id: 'MASTER_EAV_PIVOT', label: 'Auditorías EAV', desc: 'Lecturas científicas y dictámenes S20.20' },
  { id: 'ASSETS_INVENTORY', label: 'Estaciones ESD', desc: 'Censo maestro de activos y protocolos' },
  { id: 'CAPA_TICKETS', label: 'Tickets CAPA', desc: 'Hallazgos, RCA y mediciones de cierre' },
  { id: 'AUDIT_TRAIL_ISO', label: 'Bitácora ISO', desc: 'Trazabilidad inmutable de eventos' },
  { id: 'QUALITY_CATALOG', label: 'Catálogo Calidad', desc: 'Parámetros normativos y tolerancias' },
] as const;

export const DataHubEtlView: React.FC<{
  rtlsEnabled?: boolean;
  orgNodes?: OrgHierarchyNodeDto[];
  orgLevelLabels?: OrgHierarchyLevelLabelsConfig;
}> = ({ rtlsEnabled = true, orgNodes = [], orgLevelLabels }) => {
  const { repositories, etlProfiles, workspaceCatalogs, revalidateWorkspace } = useEnterpriseContext();
  const [sectionTab, setSectionTab] = useState<DataHubSectionTab>('audit_pack');
  const [activeDataset, setActiveDataset] = useState<string>('MASTER_EAV_PIVOT');
  const [filterPlanta, setFilterPlanta] = useState<string>('TODAS');
  const [filterDictamen, setFilterDictamen] = useState<'TODOS' | 'SOLO_CUMPLE' | 'SOLO_FALLAS'>('TODOS');
  const [unifiedFilters, setUnifiedFilters] = useState<UnifiedOperationalFilters>(INITIAL_UNIFIED_OPERATIONAL_FILTERS);
  const [destination, setDestination] = useState<'CSV_DOWNLOAD' | 'JSON_DOWNLOAD'>('CSV_DOWNLOAD');
  const [delimiter, setDelimiter] = useState<',' | ';' | '\t'>(',');
  const [profileName, setProfileName] = useState('Sábana Normativa S20.20');
  const [reportPrefix, setReportPrefix] = useState('ESD_S2020_Export');
  const [preview, setPreview] = useState<EtlPreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  const currentConfig: Partial<SavedEtlProfile> = {
    active_dataset: activeDataset,
    output_destination: destination,
    csv_delimiter: delimiter,
    report_prefix: reportPrefix,
    filters: {
      period: 'TODO',
      id_planta: filterPlanta,
      dictamen: filterDictamen,
      date_from: '',
      date_to: '',
    },
  };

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
    loadPreview();
  }, [activeDataset, filterPlanta, filterDictamen]);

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
      toast.success(`JSON exportado (${res.rowsExported} filas)`);
    } else if (res.csvContent) {
      triggerDownload(res.csvContent, 'text/csv;charset=utf-8;', res.fileName || 'ESD_Export.csv');
      toast.success(`CSV exportado (${res.rowsExported} filas × ${res.columnsExported} cols)`);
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
        filters: { period: 'TODO', id_planta: filterPlanta, dictamen: filterDictamen, date_from: '', date_to: '' },
        joins: { include_asset_metadata: true, include_capa_summary: true, include_evaluation_result: true },
        base_columns: [],
        selected_question_ids: [],
        auto_include_all_questions: true,
      };
      const updated = [newProf, ...etlProfiles.filter((p) => p.profile_name !== newProf.profile_name)];
      const res = await repositories.admin.saveBranding({ ui: { etl_profiles: updated } });
      if (res?.success) {
        toast.success(`Perfil ETL "${newProf.profile_name}" guardado`);
        await revalidateWorkspace({ forceRefresh: true });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-lg bg-[var(--token-brand-tint)] text-[var(--token-brand-primary)] flex items-center justify-center shrink-0">
            <BrandIcon name="database" size={18} />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-[var(--token-text-primary)]">
              Importar / Exportar Reportes, Tablero de Indicadores y Conexiones
            </h2>
            <p className="text-xs text-[var(--token-text-muted)]">
              Descarga reportes normativos en Excel o PDF, arma tableros de indicadores para tu empresa o envía notificaciones automáticas a otros sistemas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-bold">
            {(
              [
                { id: 'audit_pack', label: 'Expediente para Auditoría' },
                { id: 'etl', label: 'Exportar Excel / CSV' },
                { id: 'bi_canvas', label: 'Tablero de Indicadores' },
                { id: 'bi_builder', label: 'Constructor de Reportes' },
                { id: 'report_policy', label: 'Formato de Reportes PDF/Excel' },
                { id: 'webhooks', label: 'Notificaciones a Otros Sistemas' },
                ...(rtlsEnabled ? [{ id: 'rtls' as const, label: 'Sensores y Rastreo en Planta' }] : []),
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

          {sectionTab === 'etl' && (
            <>
              <button
                type="button"
                disabled={savingProfile}
                onClick={handleSaveProfile}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingProfile ? 'Guardando...' : 'Guardar Perfil'}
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

      {/* Barra Homologada de Filtros Jerárquicos para DataHub / BI 360° */}
      <UnifiedOperationalFilterBar
        moduleLabel="Reportes e Indicadores"
        filters={unifiedFilters}
        onChange={(next) => {
          setUnifiedFilters(next);
          setFilterPlanta(next.plantaId === 'ALL' ? 'TODAS' : next.plantaId);
          setFilterDictamen(
            next.estado === 'SOLO_CUMPLE' || next.estado === 'SOLO_FALLAS' ? next.estado : 'TODOS'
          );
        }}
        totalCount={preview?.totalRows || 0}
        filteredCount={preview?.rows?.length || 0}
        plants={workspaceCatalogs.plantas || []}
        areas={workspaceCatalogs.areas || []}
        orgNodes={orgNodes}
        orgLevelLabels={orgLevelLabels}
        estadoLabel="Dictamen / Estado"
        estadoOptions={[
          { value: 'SOLO_CUMPLE', label: 'Solo Conformes (CUMPLE)' },
          { value: 'SOLO_FALLAS', label: 'Solo Hallazgos / Fallas' },
        ]}
      />

      {sectionTab === 'audit_pack' && (
        <ConsolidatedAuditPackPanel
          plants={workspaceCatalogs.plantas || []}
          orgNodes={orgNodes}
          level3Label={orgLevelLabels?.level_3 || 'Cuadrante / Nodo Organizacional'}
        />
      )}

      {sectionTab === 'bi_canvas' && <SelfServiceBiCanvasPanel planeScope="TENANT" />}

      {sectionTab === 'bi_builder' && <DataHubBiReportBuilderPanel />}

      {sectionTab === 'report_policy' && <DataHubReportPolicyPanel />}

      {sectionTab === 'webhooks' && <DataHubWebhooksPanel />}

      {sectionTab === 'rtls' && <RtlsHardwareConfigPanel />}

      {sectionTab === 'etl' && (
        <div className="space-y-4">
      {/* Selector de 5 Datasets */}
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

      {/* Perfiles guardados + Configuración de filtros y destino */}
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
                  setFilterPlanta(p.filters?.id_planta || 'TODAS');
                  setFilterDictamen(p.filters?.dictamen || 'TODOS');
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Nombre del Perfil</label>
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Planta</label>
            <EnterpriseSelect
              size="xs"
              value={filterPlanta}
              onChange={(v) => setFilterPlanta(v)}
              options={[
                { value: 'TODAS', label: 'Todas las Plantas' },
                ...(workspaceCatalogs.plantas || []).map((pl) => ({
                  value: pl.id_planta,
                  label: pl.nombre_planta,
                })),
              ]}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Dictamen</label>
            <EnterpriseSelect
              size="xs"
              searchable={false}
              value={filterDictamen}
              onChange={(v) => setFilterDictamen(v as 'TODOS' | 'SOLO_CUMPLE' | 'SOLO_FALLAS')}
              options={[
                { value: 'TODOS', label: 'Todos' },
                { value: 'SOLO_CUMPLE', label: 'Solo Cumple', badgeTone: 'emerald' },
                { value: 'SOLO_FALLAS', label: 'Solo Fallas', badgeTone: 'rose' },
              ]}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Formato Destino</label>
            <EnterpriseSelect
              size="xs"
              searchable={false}
              value={destination}
              onChange={(v) => setDestination(v as 'CSV_DOWNLOAD' | 'JSON_DOWNLOAD')}
              options={[
                { value: 'CSV_DOWNLOAD', label: 'CSV (Excel / Power BI)' },
                { value: 'JSON_DOWNLOAD', label: 'JSON (API / Data Lake)' },
              ]}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Delimitador / Prefijo</label>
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

      {/* Vista previa de tabla materializada */}
      <Card className="overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700">
            Vista Previa ({preview?.totalRows || 0} filas × {preview?.totalCols || 0} columnas)
          </span>
          <button
            type="button"
            onClick={() => loadPreview()}
            className="text-xs font-semibold text-[var(--token-brand-primary)] hover:underline cursor-pointer"
          >
            Refrescar vista
          </button>
        </div>
        {loading ? (
          <div className="p-6 text-xs text-[var(--token-text-muted)]">Consultando dataset {activeDataset}...</div>
        ) : preview && preview.headers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-white">
                <tr>
                  {preview.headers.map((h) => (
                    <th key={h} className="px-3 py-2.5 font-semibold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--token-border-subtle)] bg-white font-mono text-[11px]">
                {preview.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 whitespace-nowrap">{String(cell ?? '')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 text-xs text-[var(--token-text-muted)]">Sin filas disponibles para el filtro seleccionado.</div>
        )}
      </Card>
        </div>
      )}
    </div>
  );
};
