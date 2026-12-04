import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import {
  BrandIcon,
  Card,
  DrawerDialog,
  Switch,
} from '../../shared/ui/EnterpriseDesignSystem';
import {
  EsdAssetIcon,
  getEsdAssetCategoryMeta,
  normalizeEsdAssetCategory,
} from '../../shared/ui/EsdAssetIcon';
import { EsdIconGlossary } from '../../shared/ui/EsdIconGlossary';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { UnifiedOperationalFilterBar } from '../../shared/ui/UnifiedOperationalFilterBar';
import { RevisionHistoryDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';
import {
  applyUnifiedOperationalFilters,
  INITIAL_UNIFIED_OPERATIONAL_FILTERS,
  type UnifiedOperationalFilters,
} from '../../shared/utils/hierarchicalFilterHelpers';
import {
  exportTabularDatasetReport,
  type OperationalExportFormat,
} from '../../shared/utils/multiFormatReportExporter';
import { RtlsHardwareConfigPanel } from '../rtls/RtlsHardwareConfigPanel';
import { VisualIconPickerGrid } from '../../shared/ui/VisualIconPickerGrid';
import {
  ModuleCollectionScaffold,
  type KpiCardDescriptor,
} from '../../shared/ui/ModuleCollectionScaffold';
import type {
  CustomFieldDefinitionDto,
  EsdAssetCategory,
  EstructuraEntityPayload,
  LabelSymbologyMode,
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  QualityProtocolPayload,
  StandardPackCode,
  TopologyTableName,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import {
  STANDARD_PACK_CATALOG,
  collectOrgSubtreeNodeIds,
} from '../../../../src/domain/services/OrgBiOrchestrationService';
import { LabelTemplateStudioModal } from './components/LabelTemplateStudioModal';
import { QrBarcodePreview } from './components/QrBarcodePreview';
import type { LabelAssetData } from './labelEngine';

export interface InventoryAssetItem {
  id_activo: string;
  descripcion: string;
  id_area?: string;
  area_nombre: string;
  id_planta?: string;
  planta_nombre: string;
  org_node_id?: string | null;
  org_node_path?: string | null;
  custom_attributes?: Record<string, string | number | boolean>;
  standard_pack_code?: StandardPackCode | string;
  id_formulario_default?: string;
  protocolo_nombre: string;
  tipo_activo?: string;
  frecuencia_dias?: number;
  tiene_protocolo?: boolean;
  tiene_coordenadas?: boolean;
  estado: 'ACTIVO' | 'BAJA' | 'MANTENIMIENTO';
}

type InventoryKpiKey =
  | 'ACTIVOS'
  | 'CON_PROTOCOLO'
  | 'SIN_PROTOCOLO'
  | 'SIN_CAD'
  | 'BAJA';

const INV_KPI_LABELS: Record<InventoryKpiKey, string> = {
  ACTIVOS: 'Estaciones Operativas',
  CON_PROTOCOLO: 'Con Protocolo S20.20',
  SIN_PROTOCOLO: 'Sin Protocolo Asignado',
  SIN_CAD: 'Sin Coordenadas CAD',
  BAJA: 'En Baja / Mantenimiento',
};

export interface AssetsInventoryViewProps {
  assets: InventoryAssetItem[];
  plants?: WorkspacePlantCatalogItem[];
  areas?: WorkspaceAreaCatalogItem[];
  orgNodes?: OrgHierarchyNodeDto[];
  orgLevelLabels?: OrgHierarchyLevelLabelsConfig;
  customFieldDefs?: CustomFieldDefinitionDto[];
  protocols?: QualityProtocolPayload[];
  nextConsecutiveId?: string;
  companyName?: string;
  companyLogoUrl?: string;
  rtlsEnabled?: boolean;
  onToggleAssetStatus: (assetId: string, nextActive: boolean) => void;
  onEditAsset: (asset: InventoryAssetItem) => void;
  onOpenAssetLifecycle?: (assetId: string) => void;
  onSaveEntity?: (table: TopologyTableName, item: EstructuraEntityPayload, idField: string) => Promise<string | void> | string | void;
  onDeleteEntity?: (table: TopologyTableName, idValue: string) => Promise<void> | void;
}

const INV_KPI_CARDS: ReadonlyArray<KpiCardDescriptor<InventoryKpiKey>> = [
  { key: 'ACTIVOS', label: 'Operativas', subtitle: 'Habilitadas para Kiosco', icon: 'fa-microchip', statusColor: 'emerald' },
  { key: 'CON_PROTOCOLO', label: 'Con Protocolo', subtitle: 'Checklist S20.20 asignado', icon: 'fa-clipboard-check', statusColor: 'blue' },
  { key: 'SIN_PROTOCOLO', label: 'Sin Protocolo', subtitle: 'Requieren vincular checklist', icon: 'fa-triangle-exclamation', statusColor: 'amber' },
  { key: 'SIN_CAD', label: 'Sin Plano CAD', subtitle: 'Pendientes de ubicar X/Y', icon: 'fa-location-crosshairs', statusColor: 'amber' },
  { key: 'BAJA', label: 'En Baja', subtitle: 'Pausadas temporalmente', icon: 'fa-ban', statusColor: 'rose' },
];

const INV_PREDICATES: Record<InventoryKpiKey, (a: InventoryAssetItem) => boolean> = {
  ACTIVOS: (a) => a.estado === 'ACTIVO',
  CON_PROTOCOLO: (a) =>
    a.tiene_protocolo !== undefined
      ? a.tiene_protocolo
      : Boolean(a.protocolo_nombre && a.protocolo_nombre !== 'Sin Checklist'),
  SIN_PROTOCOLO: (a) =>
    a.tiene_protocolo !== undefined
      ? !a.tiene_protocolo
      : !a.protocolo_nombre || a.protocolo_nombre === 'Sin Checklist',
  SIN_CAD: (a) => a.tiene_coordenadas === false,
  BAJA: (a) => a.estado !== 'ACTIVO',
};

const getAssetSearchFields = (a: InventoryAssetItem) => [
  a.descripcion,
  a.id_activo,
  a.area_nombre,
  a.planta_nombre,
  a.org_node_path || '',
  ...Object.values(a.custom_attributes || {}).map((v) => String(v)),
];

type ModalKind = 'PLANTA' | 'AREA' | 'ACTIVO';

export const AssetsInventoryView: React.FC<AssetsInventoryViewProps> = ({
  assets,
  plants = [],
  areas = [],
  orgNodes = [],
  orgLevelLabels,
  customFieldDefs = [],
  protocols = [],
  nextConsecutiveId = 'ESD-0007',
  companyName = 'ESD Control',
  rtlsEnabled = true,
  companyLogoUrl,
  onToggleAssetStatus,
  onEditAsset,
  onOpenAssetLifecycle,
  onSaveEntity,
  onDeleteEntity,
}) => {
  const { repositories } = useEnterpriseContext();
  const [activeTab, setActiveTab] = useState<'activos' | 'plantas' | 'areas' | 'rtls'>('activos');
  const [filterPlanta, setFilterPlanta] = useState<string>('TODAS');
  const [filterArea, setFilterArea] = useState<string>('TODAS');
  const [filterOrgNode, setFilterOrgNode] = useState<string>('TODOS');
  const [filterProtocolo, setFilterProtocolo] = useState<string>('TODOS');
  const [filterCategory, setFilterCategory] = useState<EsdAssetCategory | null>(null);
  const [unifiedFilters, setUnifiedFilters] = useState<UnifiedOperationalFilters>(INITIAL_UNIFIED_OPERATIONAL_FILTERS);
  const [revisionAsset, setRevisionAsset] = useState<InventoryAssetItem | null>(null);
  const [page, setPage] = useState(1);
  const [previewSeqId, setPreviewSeqId] = useState<string | null>(null);
  const pageSize = 10;

  // Selección múltiple para impresión de etiquetas en lote
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [labelStudioOpen, setLabelStudioOpen] = useState(false);
  const [labelStudioAssets, setLabelStudioAssets] = useState<LabelAssetData[]>([]);
  const [labelStudioSymbology, setLabelStudioSymbology] = useState<LabelSymbologyMode | undefined>(undefined);

  // Drawer state
  const [modalKind, setModalKind] = useState<ModalKind | null>(null);
  const [draft, setDraft] = useState<Record<string, string | number | boolean>>({});
  const [saving, setSaving] = useState(false);

  const plantNameMap = useMemo(
    () => new Map(plants.map((p) => [p.id_planta, p.nombre_planta])),
    [plants]
  );

  const cascadingAreas = useMemo(() => {
    if (filterPlanta === 'TODAS') return areas;
    return areas.filter((ar) => ar.id_planta === filterPlanta);
  }, [areas, filterPlanta]);

  const orgSubtreeIds = useMemo(
    () => collectOrgSubtreeNodeIds(orgNodes, filterOrgNode),
    [orgNodes, filterOrgNode]
  );

  const cascadedAssets = useMemo(() => {
    const byLegacy = assets.filter((a) => {
      if (filterPlanta !== 'TODAS' && a.id_planta !== filterPlanta) return false;
      if (filterArea !== 'TODAS' && a.id_area !== filterArea) return false;
      if (orgSubtreeIds && (!a.org_node_id || !orgSubtreeIds.has(a.org_node_id))) return false;
      if (filterProtocolo !== 'TODOS' && a.id_formulario_default !== filterProtocolo) return false;
      if (filterCategory && normalizeEsdAssetCategory(a.tipo_activo, a.descripcion) !== filterCategory) {
        return false;
      }
      return true;
    });
    return applyUnifiedOperationalFilters(byLegacy, unifiedFilters, orgNodes, (a) => ({
      id_planta: a.id_planta,
      org_node_id: a.org_node_id,
      id_area: a.id_area,
      area_nombre: a.area_nombre,
      estado: a.estado,
      disciplina: a.standard_pack_code || 'ANSI_S2020',
      extraValue: a.id_formulario_default,
      searchTokens: getAssetSearchFields(a),
    }));
  }, [assets, filterPlanta, filterArea, orgSubtreeIds, filterProtocolo, filterCategory, unifiedFilters, orgNodes]);

  const handleExportInventory = async (format: OperationalExportFormat) => {
    const res = await exportTabularDatasetReport(format, {
      filePrefix: 'ESD_Inventario_Activos',
      title: 'Inventario Maestro de Activos y Estaciones ESD',
      filterSummary: `${cascadedAssets.length} de ${assets.length} estaciones en alcance`,
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: ['ID Activo', 'Descripción', 'Categoría', 'Planta', 'Área / Cuadrante', 'Protocolo', 'Estado'],
      rows: cascadedAssets.map((a) => [
        a.id_activo,
        a.descripcion,
        getEsdAssetCategoryMeta(a.tipo_activo, a.descripcion).shortLabel,
        a.planta_nombre,
        a.org_node_path || a.area_nombre,
        a.protocolo_nombre,
        a.estado,
      ]),
      kpis: [
        { label: 'Total Activos', value: cascadedAssets.length, accent: 'indigo' },
        { label: 'Operativos', value: cascadedAssets.filter((a) => a.estado === 'ACTIVO').length, accent: 'emerald' },
        { label: 'Con Protocolo', value: cascadedAssets.filter((a) => a.tiene_protocolo).length, accent: 'blue' },
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ${res.fileName} exportado`, { description: res.hint });
    }
  };

  // Previsualización en vivo de la secuencia configurada por sede / nodo al dar de alta activo
  useEffect(() => {
    if (modalKind !== 'ACTIVO' || String(draft.id_activo || '').trim()) {
      setPreviewSeqId(null);
      return;
    }
    const previewFn = repositories.admin?.previewNextScopedAssetId;
    if (!previewFn) return;
    let cancelled = false;
    const scopeKey = String(draft.org_node_id || draft.id_planta || 'GLOBAL');
    previewFn(scopeKey)
      .then((res) => {
        if (!cancelled && res?.success && res.next_id) {
          setPreviewSeqId(res.next_id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [modalKind, draft.id_activo, draft.id_planta, draft.org_node_id, repositories.admin]);

  const toLabelAssetData = (a: InventoryAssetItem): LabelAssetData => ({
    id_activo: a.id_activo,
    descripcion: a.descripcion,
    tipo_activo: a.tipo_activo,
    planta: a.planta_nombre,
    area_epa: a.area_nombre,
    protocolo: a.protocolo_nombre,
    nombre_empresa: companyName,
    logo_empresa: companyLogoUrl,
  });

  const openLabelStudioFor = (items: LabelAssetData[], sym?: LabelSymbologyMode) => {
    setLabelStudioAssets(items);
    setLabelStudioSymbology(sym);
    setLabelStudioOpen(true);
  };

  const toggleAssetSelection = (assetId: string) => {
    setSelectedAssetIds((prev) =>
      prev.includes(assetId) ? prev.filter((id) => id !== assetId) : [...prev, assetId]
    );
  };

  const openEditor = (kind: ModalKind, item?: Record<string, unknown>) => {
    if (kind === 'ACTIVO' && !onSaveEntity && item) {
      onEditAsset(item as unknown as InventoryAssetItem);
      return;
    }
    setModalKind(kind);
    if (kind === 'PLANTA') {
      setDraft({
        id_planta: String(item?.id_planta || ''),
        nombre_planta: String(item?.nombre_planta || ''),
        ubicacion: String(item?.ubicacion || ''),
        activo: String(item?.activo || 'ACTIVO'),
      });
    } else if (kind === 'AREA') {
      setDraft({
        id_area: String(item?.id_area || ''),
        nombre_area: String(item?.nombre_area || ''),
        id_planta: String(item?.id_planta || plants[0]?.id_planta || ''),
        color_etiqueta: String(item?.color_etiqueta || '#1e40af'),
      });
    } else {
      const defPlant = String(item?.id_planta || plants[0]?.id_planta || '');
      const matchingArea = areas.find((ar) => ar.id_planta === defPlant);
      const existingAttrs =
        item && typeof item.custom_attributes === 'object' && item.custom_attributes !== null
          ? (item.custom_attributes as Record<string, string | number | boolean>)
          : {};
      const attrDraft: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(existingAttrs)) {
        attrDraft[`attr_${k}`] = v;
      }
      setDraft({
        id_activo: String(item?.id_activo || ''),
        descripcion: String(item?.descripcion || ''),
        id_planta: defPlant,
        id_area: String(item?.id_area || matchingArea?.id_area || ''),
        org_node_id: String(item?.org_node_id || ''),
        standard_pack_code: String(item?.standard_pack_code || 'ANSI_ESD_S2020'),
        id_formulario_default: String(item?.id_formulario_default || protocols[0]?.id_formulario || ''),
        tipo_activo: normalizeEsdAssetCategory(String(item?.tipo_activo || ''), String(item?.descripcion || '')),
        frecuencia_dias: Number(item?.frecuencia_dias || 7),
        estado: String(item?.estado || 'ACTIVO'),
        ...attrDraft,
      });
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalKind || !onSaveEntity) return;
    setSaving(true);
    try {
      if (modalKind === 'PLANTA') {
        await onSaveEntity('DB_Plantas', draft, 'id_planta');
        setModalKind(null);
      } else if (modalKind === 'AREA') {
        await onSaveEntity('DB_Areas', draft, 'id_area');
        setModalKind(null);
      } else {
        const isCreating = !String(draft.id_activo || '').trim();
        const customAttributes: Record<string, string | number | boolean> = {};
        const cleanPayload: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(draft)) {
          if (k.startsWith('attr_')) {
            if (v !== '' && v !== null && v !== undefined) customAttributes[k.slice(5)] = v;
          } else {
            cleanPayload[k] = v;
          }
        }
        cleanPayload.custom_attributes = customAttributes;
        const createdId = await onSaveEntity('DB_Activos', cleanPayload as EstructuraEntityPayload, 'id_activo');
        if (isCreating && typeof createdId === 'string' && createdId.trim()) {
          // Mantener abierto el modal mostrando inmediatamente el folio oficial y el QR/Code 128 generados
          setDraft((prev) => ({ ...prev, id_activo: createdId.trim() }));
        } else {
          setModalKind(null);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const modalAreas = useMemo(
    () => areas.filter((ar) => !draft.id_planta || ar.id_planta === String(draft.id_planta)),
    [areas, draft.id_planta]
  );

  return (
    <div className="space-y-4">
      {/* Cabecera con pestañas Plantas / Áreas / Activos + Botón de Alta */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center bg-[var(--token-surface-subtle)] p-0.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)] w-fit"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'activos'}
            onClick={() => setActiveTab('activos')}
            className={`px-3 py-1.5 rounded-[var(--token-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'activos'
                ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
            }`}
          >
            <BrandIcon name="cpu" size={13} />
            <span>Activos</span>
            <span className="px-1.5 rounded-full bg-slate-200/80 text-slate-700 text-[10px] font-mono tabular-nums">
              {assets.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'plantas'}
            onClick={() => setActiveTab('plantas')}
            className={`px-3 py-1.5 rounded-[var(--token-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'plantas'
                ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
            }`}
          >
            <BrandIcon name="building" size={13} />
            <span>Plantas</span>
            <span className="px-1.5 rounded-full bg-slate-200/80 text-slate-700 text-[10px] font-mono tabular-nums">
              {plants.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'areas'}
            onClick={() => setActiveTab('areas')}
            className={`px-3 py-1.5 rounded-[var(--token-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'areas'
                ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
            }`}
          >
            <BrandIcon name="layers" size={13} />
            <span>Áreas EPA</span>
            <span className="px-1.5 rounded-full bg-slate-200/80 text-slate-700 text-[10px] font-mono tabular-nums">
              {areas.length}
            </span>
          </button>
          {rtlsEnabled && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'rtls'}
              onClick={() => setActiveTab('rtls')}
              className={`px-3 py-1.5 rounded-[var(--token-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'rtls'
                  ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
                  : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
              }`}
            >
              <BrandIcon name="network" size={13} duotone />
              <span>RTLS / RFID / BLE</span>
            </button>
          )}
        </div>

        {onSaveEntity && (
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'activos' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const batch =
                      selectedAssetIds.length > 0
                        ? assets.filter((a) => selectedAssetIds.includes(a.id_activo)).map(toLabelAssetData)
                        : cascadedAssets.map(toLabelAssetData);
                    openLabelStudioFor(batch);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  {selectedAssetIds.length > 0
                    ? `Imprimir Etiquetas QR/128 (${selectedAssetIds.length})`
                    : 'Plantillas Etiquetas QR / 128'}
                </button>
                <button
                  type="button"
                  onClick={() => openEditor('ACTIVO')}
                  className="px-3.5 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold hover:opacity-95 cursor-pointer shadow-xs"
                >
                  + Nuevo Activo ({nextConsecutiveId})
                </button>
              </>
            )}
            {activeTab === 'plantas' && (
              <button
                type="button"
                onClick={() => openEditor('PLANTA')}
                className="px-3.5 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold hover:opacity-95 cursor-pointer shadow-xs"
              >
                + Nueva Planta
              </button>
            )}
            {activeTab === 'areas' && (
              <button
                type="button"
                onClick={() => openEditor('AREA')}
                className="px-3.5 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold hover:opacity-95 cursor-pointer shadow-xs"
              >
                + Nueva Área EPA
              </button>
            )}
          </div>
        )}
      </div>

      {/* SUBMÓDULO 1: ACTIVOS */}
      {activeTab === 'activos' && (
        <div className="space-y-3">
          <EsdIconGlossary
            items={assets}
            activeCategory={filterCategory}
            onSelectCategory={(cat) => {
              setFilterCategory(cat);
              setPage(1);
            }}
            showTrafficLight={false}
            title="Glosario Visual de Iconografía ESD (clic para filtrar inventario)"
          />

          <UnifiedOperationalFilterBar
            moduleLabel="Inventario de Activos ESD"
            filters={unifiedFilters}
            onChange={(next) => {
              setUnifiedFilters(next);
              setPage(1);
            }}
            totalCount={assets.length}
            filteredCount={cascadedAssets.length}
            plants={plants}
            areas={areas}
            orgNodes={orgNodes}
            orgLevelLabels={orgLevelLabels}
            showTurno={false}
            showDisciplina={false}
            estadoOptions={[
              { value: 'ACTIVO', label: 'Operativas (ACTIVO)' },
              { value: 'MANTENIMIENTO', label: 'Mantenimiento' },
              { value: 'BAJA', label: 'En Baja' },
            ]}
            extraFacetLabel="Protocolo Asignado"
            extraFacetOptions={protocols.map((pr) => ({
              value: pr.id_formulario || '',
              label: pr.nombre_formulario,
            }))}
            onExport={handleExportInventory}
          />

          <ModuleCollectionScaffold
          items={cascadedAssets}
          predicates={INV_PREDICATES}
          kpiCards={INV_KPI_CARDS}
          kpiLabels={INV_KPI_LABELS}
          defaultTitle="Catálogo de Estaciones y Equipos ESD"
          defaultStatusDotColor="bg-emerald-500"
          disclosureTitle="Mostrar u ocultar filtros en cascada"
          searchPlaceholder="Buscar estación, ID, área..."
          getSearchableFields={getAssetSearchFields}
          renderDisclosureContent={() => (
            <Card className={`p-3.5 grid grid-cols-1 ${orgNodes.length > 0 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-3 text-xs`}>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Planta Industrial</label>
                <EnterpriseSelect
                  value={filterPlanta}
                  onChange={(v) => {
                    setFilterPlanta(v);
                    setFilterArea('TODAS');
                    setFilterOrgNode('TODOS');
                    setPage(1);
                  }}
                  options={[
                    { value: 'TODAS', label: `Todas las Plantas (${plants.length})` },
                    ...plants.map((pl) => ({ value: pl.id_planta, label: pl.nombre_planta, meta: pl.id_planta })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Área / Cuadrante EPA</label>
                <EnterpriseSelect
                  value={filterArea}
                  onChange={(v) => {
                    setFilterArea(v);
                    setPage(1);
                  }}
                  options={[
                    { value: 'TODAS', label: `Todas las Áreas (${cascadingAreas.length})` },
                    ...cascadingAreas.map((ar) => ({ value: ar.id_area, label: ar.nombre_area })),
                  ]}
                />
              </div>
              {orgNodes.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {orgLevelLabels?.level_3 || 'Cuadrante / Nodo Jerárquico'}
                  </label>
                  <EnterpriseSelect
                    searchable
                    value={filterOrgNode}
                    onChange={(v) => {
                      setFilterOrgNode(v);
                      setPage(1);
                    }}
                    options={[
                      { value: 'TODOS', label: `Todos los Nodos (${orgNodes.length})` },
                      ...orgNodes
                        .filter((n) => filterPlanta === 'TODAS' || !n.id_planta_ref || n.id_planta_ref === filterPlanta)
                        .map((n) => ({
                          value: n.node_id,
                          label: `N${n.level_depth} · ${n.nombre}`,
                          badge: n.codigo_unico,
                        })),
                    ]}
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Protocolo Asignado</label>
                <EnterpriseSelect
                  value={filterProtocolo}
                  onChange={(v) => {
                    setFilterProtocolo(v);
                    setPage(1);
                  }}
                  options={[
                    { value: 'TODOS', label: `Todos los Protocolos (${protocols.length})` },
                    ...protocols.map((pr) => ({
                      value: pr.id_formulario || '',
                      label: pr.nombre_formulario,
                      meta: pr.id_formulario || '',
                    })),
                  ]}
                />
              </div>
            </Card>
          )}
          renderContent={({ visibleItems, layout }) => {
            const totalPages = Math.max(1, Math.ceil(visibleItems.length / pageSize));
            const safePage = Math.min(page, totalPages);
            const paginated = visibleItems.slice((safePage - 1) * pageSize, safePage * pageSize);

            const visibleIds = visibleItems.map((it) => it.id_activo);
            const allVisibleSelected =
              visibleIds.length > 0 && visibleIds.every((id) => selectedAssetIds.includes(id));

            return (
              <div className="space-y-3">
                {/* Barra de selección múltiple para impresión de etiquetas en lote */}
                {visibleItems.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={() => {
                          if (allVisibleSelected) {
                            setSelectedAssetIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
                          } else {
                            setSelectedAssetIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
                          }
                        }}
                        className="rounded border-slate-300"
                      />
                      <span>
                        {selectedAssetIds.length > 0
                          ? `${selectedAssetIds.length} estación(es) seleccionada(s) para etiquetas`
                          : `Seleccionar lote para imprimir etiquetas QR / Code 128 (${visibleItems.length})`}
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      {selectedAssetIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedAssetIds([])}
                          className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          Limpiar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const targets =
                            selectedAssetIds.length > 0
                              ? assets.filter((a) => selectedAssetIds.includes(a.id_activo))
                              : visibleItems;
                          openLabelStudioFor(targets.map(toLabelAssetData));
                        }}
                        className="px-3 py-1 rounded-lg bg-[var(--token-brand-primary)] text-white text-[11px] font-bold cursor-pointer hover:opacity-95"
                      >
                        Imprimir / PDF ({selectedAssetIds.length > 0 ? selectedAssetIds.length : visibleItems.length})
                      </button>
                    </div>
                  </div>
                )}

                {layout === 'grid' ? (
                  <div className="mwg-subgrid-cards">
                    {paginated.map((asset) => {
                      const isActive = asset.estado === 'ACTIVO';
                      const catMeta = getEsdAssetCategoryMeta(asset.tipo_activo, asset.descripcion);
                      return (
                        <article
                          key={asset.id_activo}
                          className={`mwg-subgrid-item group ${
                            !isActive ? 'opacity-80 bg-[var(--token-surface-subtle)]' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openEditor('ACTIVO', asset as unknown as Record<string, unknown>)}
                              className="mwg-stretched-trigger min-w-0 flex-1 flex items-center gap-2"
                            >
                              <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${catMeta.accentBg} ${catMeta.accentText}`}>
                                <EsdAssetIcon tipoActivo={asset.tipo_activo} descripcion={asset.descripcion} size={15} />
                              </span>
                              <div className="min-w-0 text-left">
                                <h3
                                  className={`text-sm font-semibold truncate group-hover:text-[var(--token-brand-primary)] ${
                                    isActive
                                      ? 'text-[var(--token-text-primary)]'
                                      : 'text-[var(--token-text-muted)]'
                                  }`}
                                >
                                  {asset.descripcion}
                                </h3>
                                <span className="text-[10px] font-bold text-[var(--token-text-muted)]">
                                  {catMeta.shortLabel}
                                </span>
                              </div>
                            </button>
                            <span className="px-2 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs font-semibold shrink-0 tabular-nums">
                              {asset.id_activo}
                            </span>
                          </div>

                          <p className="text-xs text-[var(--token-text-muted)] truncate">
                            {asset.org_node_path || asset.area_nombre} · {asset.planta_nombre} · {asset.protocolo_nombre}
                          </p>
                          {asset.custom_attributes && Object.keys(asset.custom_attributes).length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {Object.entries(asset.custom_attributes)
                                .filter(([, val]) => val !== '' && val !== null && val !== undefined)
                                .slice(0, 3)
                                .map(([k, val]) => (
                                  <span
                                    key={k}
                                    className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-mono text-slate-700"
                                  >
                                    {k}: {String(val)}
                                  </span>
                                ))}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--token-border-subtle)]">
                            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--token-text-secondary)] mwg-interactive-sibling cursor-pointer">
                              <input
                                type="checkbox"
                                checked={selectedAssetIds.includes(asset.id_activo)}
                                onChange={() => toggleAssetSelection(asset.id_activo)}
                                className="rounded border-slate-300"
                              />
                              <span>{isActive ? 'Operativa' : 'En baja'}</span>
                            </label>
                            <div className="flex items-center gap-2 mwg-interactive-sibling">
                              <button
                                type="button"
                                title={`Revisiones inmutables Rev A/B/C, Git Diff y verificaciones de ${asset.id_activo}`}
                                onClick={() => setRevisionAsset(asset)}
                                className="px-1.5 py-0.5 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] font-mono text-[10px] font-extrabold cursor-pointer"
                              >
                                Rev/Diff
                              </button>
                              {onOpenAssetLifecycle && (
                                <button
                                  type="button"
                                  title={`Abrir Hoja de Vida RUL/MTBF de ${asset.id_activo}`}
                                  onClick={() => onOpenAssetLifecycle(asset.id_activo)}
                                  className="px-1.5 py-0.5 rounded border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[10px] font-bold cursor-pointer"
                                >
                                  RUL/MTBF
                                </button>
                              )}
                              <button
                                type="button"
                                title={`Imprimir etiqueta QR / Code 128 de ${asset.id_activo}`}
                                onClick={() => openLabelStudioFor([toLabelAssetData(asset)])}
                                className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-blue-50 text-slate-700 text-[10px] font-mono font-bold cursor-pointer"
                              >
                                QR/128
                              </button>
                              <Switch
                                checked={isActive}
                                onChange={(next) => onToggleAssetStatus(asset.id_activo, next)}
                                title={isActive ? 'Pausar estación (Baja)' : 'Activar estación'}
                              />
                              <BrandIcon
                                name="chevronRight"
                                size={13}
                                className="text-[var(--token-text-muted)] group-hover:text-[var(--token-text-primary)]"
                              />
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
                    {paginated.map((asset) => {
                      const isActive = asset.estado === 'ACTIVO';
                      const catMeta = getEsdAssetCategoryMeta(asset.tipo_activo, asset.descripcion);
                      return (
                        <div
                          key={asset.id_activo}
                          className={`relative group px-4 py-3 flex items-center justify-between gap-4 transition-colors ${
                            isActive
                              ? 'hover:bg-[var(--token-surface-hover)]'
                              : 'bg-[var(--token-surface-subtle)] opacity-80'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openEditor('ACTIVO', asset as unknown as Record<string, unknown>)}
                            className="mwg-stretched-trigger flex items-center gap-3 min-w-0 flex-1"
                          >
                            <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${catMeta.accentBg} ${catMeta.accentText}`}>
                              <EsdAssetIcon tipoActivo={asset.tipo_activo} descripcion={asset.descripcion} size={16} />
                            </span>
                            <div className="w-16 h-8 rounded-[var(--token-radius-md)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] flex items-center justify-center shrink-0 font-mono text-xs font-bold px-2 tabular-nums">
                              {asset.id_activo}
                            </div>
                            <div className="min-w-0 text-left">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3
                                  className={`text-sm font-semibold truncate group-hover:text-[var(--token-brand-primary)] ${
                                    isActive
                                      ? 'text-[var(--token-text-primary)]'
                                      : 'text-[var(--token-text-muted)]'
                                  }`}
                                >
                                  {asset.descripcion}
                                </h3>
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${catMeta.accentBg} ${catMeta.accentText}`}>
                                  {catMeta.shortLabel}
                                </span>
                              </div>
                              <p className="text-xs text-[var(--token-text-muted)] truncate mt-0.5">
                                {asset.area_nombre} · {asset.planta_nombre} · {asset.protocolo_nombre}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-2.5 shrink-0 mwg-interactive-sibling">
                            <input
                              type="checkbox"
                              aria-label={`Seleccionar ${asset.id_activo} para etiquetas`}
                              checked={selectedAssetIds.includes(asset.id_activo)}
                              onChange={() => toggleAssetSelection(asset.id_activo)}
                              className="w-4 h-4 rounded border-slate-300 cursor-pointer"
                            />
                            {onOpenAssetLifecycle && (
                              <button
                                type="button"
                                title={`Abrir Hoja de Vida RUL/MTBF de ${asset.id_activo}`}
                                onClick={() => onOpenAssetLifecycle(asset.id_activo)}
                                className="px-2 py-1 rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[10px] font-bold cursor-pointer"
                              >
                                RUL/MTBF
                              </button>
                            )}
                            <button
                              type="button"
                              title={`Revisiones inmutables Rev A/B/C, Git Diff y verificaciones de ${asset.id_activo}`}
                              onClick={() => setRevisionAsset(asset)}
                              className="px-2 py-1 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] text-[10px] font-mono font-extrabold cursor-pointer"
                            >
                              Rev/Diff
                            </button>
                            <button
                              type="button"
                              title={`Imprimir etiqueta QR / Code 128 de ${asset.id_activo}`}
                              onClick={() => openLabelStudioFor([toLabelAssetData(asset)])}
                              className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 text-[10px] font-mono font-bold cursor-pointer"
                            >
                              QR/128
                            </button>
                            <Switch
                              checked={isActive}
                              onChange={(next) => onToggleAssetStatus(asset.id_activo, next)}
                              title={isActive ? 'Pausar estación (Baja)' : 'Activar estación'}
                            />
                            <BrandIcon
                              name="chevronRight"
                              size={13}
                              className="text-[var(--token-text-muted)] group-hover:text-[var(--token-text-primary)] group-hover:translate-x-0.5 transition-transform"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </Card>
                )}

                {visibleItems.length > pageSize && (
                  <Card className="px-4 py-2.5 flex items-center justify-between text-xs text-slate-600">
                    <span className="tabular-nums">
                      Mostrando {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, visibleItems.length)} de {visibleItems.length} estaciones
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                      >
                        Anterior
                      </button>
                      <span className="px-2.5 py-1 rounded bg-slate-900 text-white font-mono text-[11px]">
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                      >
                        Siguiente
                      </button>
                    </div>
                  </Card>
                )}
              </div>
            );
          }}
        />
        </div>
      )}

      {/* SUBMÓDULO 2: PLANTAS INDUSTRIALES */}
      {activeTab === 'plantas' && (
        <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
          {plants.map((pl) => (
            <div key={pl.id_planta} className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">{pl.nombre_planta}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-xs">{pl.id_planta}</span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{pl.ubicacion || 'Sin ubicación registrada'}</p>
              </div>
              <div className="flex items-center gap-2">
                {onSaveEntity && (
                  <button
                    type="button"
                    onClick={() => openEditor('PLANTA', pl as unknown as Record<string, unknown>)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                  >
                    Editar
                  </button>
                )}
                {onDeleteEntity && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`¿Eliminar planta ${pl.nombre_planta}?`)) return;
                      await onDeleteEntity('DB_Plantas', pl.id_planta);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                  >
                    Eliminar
                  </button>
                )}
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* SUBMÓDULO 3: ÁREAS / CUADRANTES EPA */}
      {activeTab === 'areas' && (
        <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
          {areas.map((ar) => (
            <div key={ar.id_area} className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: ar.color_etiqueta || '#1e40af' }}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{ar.nombre_area}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-xs">{ar.id_area}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{plantNameMap.get(ar.id_planta) || ar.id_planta}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onSaveEntity && (
                  <button
                    type="button"
                    onClick={() => openEditor('AREA', ar as unknown as Record<string, unknown>)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                  >
                    Editar
                  </button>
                )}
                {onDeleteEntity && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`¿Eliminar área ${ar.nombre_area}?`)) return;
                      await onDeleteEntity('DB_Areas', ar.id_area);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                  >
                    Eliminar
                  </button>
                )}
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* SUBMÓDULO 4: INFRAESTRUCTURA RTLS / RFID UHF / BLE / UWB + SIMULADOR */}
      {activeTab === 'rtls' && (
        <RtlsHardwareConfigPanel
          plants={plants}
          areas={areas}
          assets={assets}
        />
      )}

      {/* DRAWER DE ALTA / EDICIÓN DE PLANTA, ÁREA O ACTIVO */}
      <DrawerDialog
        open={Boolean(modalKind)}
        onClose={() => setModalKind(null)}
        title={
          modalKind === 'PLANTA'
            ? 'Configurar Planta Industrial'
            : modalKind === 'AREA'
              ? 'Configurar Área / Cuadrante EPA'
              : 'Configurar Estación o Equipo ESD'
        }
      >
        {modalKind && (
          <form onSubmit={handleSaveSubmit} className="space-y-4">
            {modalKind === 'PLANTA' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nombre de la Planta *</label>
                  <input
                    type="text"
                    required
                    value={String(draft.nombre_planta || '')}
                    onChange={(e) => setDraft({ ...draft, nombre_planta: e.target.value })}
                    placeholder="Ej. Planta Guadalajara Norte"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Ubicación Geográfica / Nave</label>
                  <input
                    type="text"
                    value={String(draft.ubicacion || '')}
                    onChange={(e) => setDraft({ ...draft, ubicacion: e.target.value })}
                    placeholder="Ej. Guadalajara, MX"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </>
            )}

            {modalKind === 'AREA' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nombre del Cuadrante / Línea *</label>
                  <input
                    type="text"
                    required
                    value={String(draft.nombre_area || '')}
                    onChange={(e) => setDraft({ ...draft, nombre_area: e.target.value })}
                    placeholder="Ej. Línea SMT 02"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Planta Perteneciente *</label>
                  <EnterpriseSelect
                    value={String(draft.id_planta || '')}
                    onChange={(v) => setDraft({ ...draft, id_planta: v })}
                    options={plants.map((pl) => ({ value: pl.id_planta, label: pl.nombre_planta, meta: pl.id_planta }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Color Distintivo del Cuadrante</label>
                  <input
                    type="color"
                    value={String(draft.color_etiqueta || '#1e40af')}
                    onChange={(e) => setDraft({ ...draft, color_etiqueta: e.target.value })}
                    className="w-full h-10 rounded-lg border border-slate-300 p-1 bg-white cursor-pointer"
                  />
                </div>
              </>
            )}

            {modalKind === 'ACTIVO' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Folio Consecutivo (ID)
                    </label>
                    <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
                      <span className="font-mono text-xs font-extrabold text-slate-900">
                        {String(draft.id_activo || previewSeqId || nextConsecutiveId)}
                      </span>
                      <span className="ml-auto px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-extrabold uppercase">
                        {draft.id_activo ? 'Asignado' : previewSeqId ? 'Secuencia Sede' : 'Auto'}
                      </span>
                    </div>
                  </div>
                  <div className="sm:col-span-7">
                    <label className="block text-xs font-bold text-slate-700 mb-1">Descripción Operativa *</label>
                    <input
                      type="text"
                      required
                      value={String(draft.descripcion || '')}
                      onChange={(e) => setDraft({ ...draft, descripcion: e.target.value })}
                      placeholder="Ej. Banco Ensamble SMT-08"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">1. Planta Industrial *</label>
                    <EnterpriseSelect
                      value={String(draft.id_planta || '')}
                      onChange={(nextPl) => {
                        const firstAr = areas.find((a) => a.id_planta === nextPl);
                        setDraft({ ...draft, id_planta: nextPl, id_area: firstAr?.id_area || '' });
                      }}
                      options={plants.map((pl) => ({ value: pl.id_planta, label: pl.nombre_planta, meta: pl.id_planta }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">2. Área / Cuadrante EPA *</label>
                    <EnterpriseSelect
                      value={String(draft.id_area || '')}
                      placeholder="Selecciona área..."
                      onChange={(v) => setDraft({ ...draft, id_area: v })}
                      options={[
                        { value: '', label: 'Selecciona área...' },
                        ...modalAreas.map((ar) => ({ value: ar.id_area, label: ar.nombre_area })),
                      ]}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">2b. Nodo Organizacional (5 Niveles)</label>
                    <EnterpriseSelect
                      value={String(draft.org_node_id || '')}
                      placeholder="Vincular nodo jerárquico..."
                      onChange={(v) => setDraft({ ...draft, org_node_id: v })}
                      options={[
                        { value: '', label: 'Sin nodo adicional (usar Área)' },
                        ...orgNodes
                          .filter((n) => !draft.id_planta || !n.id_planta_ref || n.id_planta_ref === String(draft.id_planta))
                          .map((n) => ({
                            value: n.node_id,
                            label: `N${n.level_depth} · ${n.nombre}`,
                            badge: n.codigo_unico,
                            meta: n.path_materialized,
                          })),
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Paquete Estándar (`standard_pack_code`)</label>
                    <EnterpriseSelect
                      searchable={false}
                      value={String(draft.standard_pack_code || 'ANSI_ESD_S2020')}
                      onChange={(v) => setDraft({ ...draft, standard_pack_code: v })}
                      options={STANDARD_PACK_CATALOG.map((p) => ({
                        value: p.code,
                        label: p.label,
                        badge: p.readyStatus === 'ACTIVE' ? 'ACTIVO' : 'OLA 6',
                      }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">3. Protocolo / Checklist</label>
                  <EnterpriseSelect
                    value={String(draft.id_formulario_default || '')}
                    onChange={(v) => setDraft({ ...draft, id_formulario_default: v })}
                    options={[
                      { value: '', label: 'Sin Checklist' },
                      ...protocols.map((pr) => ({
                        value: pr.id_formulario || '',
                        label: pr.nombre_formulario,
                        meta: pr.id_formulario || '',
                      })),
                    ]}
                  />
                </div>

                {/* AJUSTE 1: Visual Icon Picker Grid (sin <select> de texto plano) */}
                <VisualIconPickerGrid
                  label="4. Categoría Visual / Ícono de Equipo ESD"
                  value={String(draft.tipo_activo || 'OTRO')}
                  onChange={(cat) => setDraft({ ...draft, tipo_activo: cat })}
                />

                {customFieldDefs.filter((f) => f.activo !== false && (f.entity_scope === 'ASSET' || f.entity_scope === 'BOTH')).length > 0 && (
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                    <span className="text-[11px] font-bold text-slate-700 block">
                      Campos Personalizados de Ubicación / Activo
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {customFieldDefs
                        .filter((f) => f.activo !== false && (f.entity_scope === 'ASSET' || f.entity_scope === 'BOTH'))
                        .map((fld) => {
                          const attrKey = `attr_${fld.field_key}`;
                          return (
                            <div key={fld.field_id}>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                {fld.label}
                              </label>
                              {fld.field_type === 'SELECT' && fld.options.length > 0 ? (
                                <EnterpriseSelect
                                  value={String(draft[attrKey] || '')}
                                  onChange={(v) => setDraft({ ...draft, [attrKey]: v })}
                                  options={[
                                    { value: '', label: 'Seleccionar...' },
                                    ...fld.options.map((o) => ({ value: o, label: o })),
                                  ]}
                                />
                              ) : (
                                <input
                                  type={fld.field_type === 'NUMBER' ? 'number' : fld.field_type === 'DATE' ? 'date' : 'text'}
                                  value={String(draft[attrKey] || '')}
                                  onChange={(e) => setDraft({ ...draft, [attrKey]: e.target.value })}
                                  placeholder={fld.placeholder || fld.label}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                                />
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* Vista previa instantánea de QR + Code 128 vinculada al Kiosco */}
                <QrBarcodePreview
                  assetId={String(draft.id_activo || previewSeqId || nextConsecutiveId)}
                  isPreviewOnly={!draft.id_activo}
                  onOpenPrintStudio={(sym) => {
                    const effectiveId = String(draft.id_activo || previewSeqId || nextConsecutiveId);
                    const areaName =
                      areas.find((a) => a.id_area === String(draft.id_area || ''))?.nombre_area || 'Área EPA';
                    const plantName =
                      plantNameMap.get(String(draft.id_planta || '')) || String(draft.id_planta || 'Planta');
                    const protName =
                      protocols.find((p) => p.id_formulario === String(draft.id_formulario_default || ''))
                        ?.nombre_formulario || 'ANSI/ESD S20.20';
                    openLabelStudioFor(
                      [
                        {
                          id_activo: effectiveId,
                          descripcion: String(draft.descripcion || 'Estación EPA'),
                          tipo_activo: String(draft.tipo_activo || 'OTRO'),
                          planta: plantName,
                          area_epa: areaName,
                          protocolo: protName,
                          nombre_empresa: companyName,
                          logo_empresa: companyLogoUrl,
                        },
                      ],
                      sym
                    );
                  }}
                />

                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">Estado Operativo</span>
                    <span className="text-[11px] text-slate-500">Habilitada en Kiosco o pausada en baja</span>
                  </div>
                  <Switch
                    checked={draft.estado === 'ACTIVO'}
                    onChange={(next) => setDraft({ ...draft, estado: next ? 'ACTIVO' : 'BAJA' })}
                  />
                </div>
              </>
            )}

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
              <div>
                {modalKind === 'ACTIVO' && draft.id_activo && onDeleteEntity && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`¿Eliminar permanentemente ${draft.id_activo}?`)) return;
                      await onDeleteEntity('DB_Activos', String(draft.id_activo));
                      setModalKind(null);
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Archivar estación
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalKind(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </div>
          </form>
        )}
      </DrawerDialog>

      {/* EDITOR VISUAL DE PLANTILLAS DE ETIQUETAS QR / CODE 128 / HÍBRIDO E IMPRESIÓN EN LOTE */}
      <LabelTemplateStudioModal
        open={labelStudioOpen}
        onClose={() => setLabelStudioOpen(false)}
        assets={labelStudioAssets}
        initialSymbology={labelStudioSymbology}
      />
      <RevisionHistoryDrawer
        target={
          revisionAsset
            ? {
                entityType: 'ASSET',
                entityId: revisionAsset.id_activo,
                entityLabel: revisionAsset.descripcion,
                fallbackSnapshot: revisionAsset as unknown as Record<string, unknown>,
              }
            : null
        }
        onClose={() => setRevisionAsset(null)}
      />
    </div>
  );
};
