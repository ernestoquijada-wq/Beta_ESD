import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';
import {
  EsdAssetIcon,
  getEsdAssetCategoryMeta,
  normalizeEsdAssetCategory,
} from '../../../shared/ui/EsdAssetIcon';
import {
  EsdIconGlossary,
  type GlossaryStatusKey,
} from '../../../shared/ui/EsdIconGlossary';
import { VisualIconPickerGrid } from '../../../shared/ui/VisualIconPickerGrid';
import type {
  EsdAssetCategory,
  FloorplanConfigPayload,
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  RtlsAssetTagDto,
  RtlsLiveSnapshotDto,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../../core/types/domain';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import { collectOrgSubtreeNodeIds } from '../../../../../src/domain/services/OrgBiOrchestrationService';
import type { DashboardStationSummary } from '../types';
import {
  buildResponsiveZoneGrid,
  clampZoneBounds,
  resolveResponsiveZonesForPlant,
  type CadZoneItem,
} from '../floorplanLayoutUtils';

export type { CadZoneItem };

export interface FloorplanCad2DTabProps {
  stations: Array<
    DashboardStationSummary & {
      id_planta?: string;
      id_area?: string;
      coord_x?: number | null;
      coord_y?: number | null;
    }
  >;
  plants?: WorkspacePlantCatalogItem[];
  areas?: WorkspaceAreaCatalogItem[];
  orgNodes?: OrgHierarchyNodeDto[];
  orgLevelLabels?: OrgHierarchyLevelLabelsConfig;
  onSelectStation: (station: DashboardStationSummary) => void;
  onSaveCoordinates?: (
    assetId: string,
    coordX: number,
    coordY: number,
    detectedAreaId?: string
  ) => Promise<void> | void;
  onSaveFloorplanConfig?: (
    idPlanta: string,
    config: FloorplanConfigPayload
  ) => Promise<void> | void;
}

type ZoneInteractionState =
  | {
      mode: 'move' | 'resize';
      zoneIndex: number;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | null;

type PanInteractionState = {
  startClientX: number;
  startClientY: number;
  origPanX: number;
  origPanY: number;
} | null;

type CameraPresetKey = 'iso' | 'front' | 'east';
type FloorStatusFilterKey =
  | 'TODOS'
  | 'CUMPLE'
  | 'POR_VENCER'
  | 'VENCIDO'
  | 'FALLA'
  | 'FALLA_VENCIDO'
  | 'SIN_AUDITORIA';
type TrackingModeFilterKey = 'TODOS' | 'CON_TAG' | 'SIN_TAG' | 'GEOFENCE_ALERT';

export const FloorplanCad2DTab: React.FC<FloorplanCad2DTabProps> = ({
  stations,
  plants = [],
  areas = [],
  orgNodes = [],
  orgLevelLabels,
  onSelectStation,
  onSaveCoordinates,
  onSaveFloorplanConfig,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [selectedPlantId, setSelectedPlantId] = useState<string>(plants[0]?.id_planta || 'ALL');
  const [viewMode, setViewMode] = useState<'2D' | '3D'>('2D');
  const [zoom, setZoom] = useState<number>(100);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [tiltDeg, setTiltDeg] = useState<number>(54);
  const [yawDeg, setYawDeg] = useState<number>(-24);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetKey>('iso');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [blueprintUrl, setBlueprintUrl] = useState('');

  // Interacciones directas con mouse
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [zoneDrag, setZoneDrag] = useState<ZoneInteractionState>(null);
  const [panDrag, setPanDrag] = useState<PanInteractionState>(null);
  const [localCoords, setLocalCoords] = useState<Record<string, { x: number; y: number }>>({});
  const movedRef = useRef(false);

  // Filtros Inteligentes y Glosario Visual (unificados)
  const [searchQuery, setSearchQuery] = useState('');
  const [smartFilterOpen, setSmartFilterOpen] = useState(false);
  const [areaFilter, setAreaFilter] = useState<string>('TODAS');
  const [orgLevelSelections, setOrgLevelSelections] = useState<Record<number, string>>({});
  const [customAttrFilters, setCustomAttrFilters] = useState<Record<string, string>>({});
  const [protocolFilter, setProtocolFilter] = useState<string>('TODOS');
  const [trackingModeFilter, setTrackingModeFilter] = useState<TrackingModeFilterKey>('TODOS');
  const [glossaryCategory, setGlossaryCategory] = useState<EsdAssetCategory | null>(null);
  const [statusFilter, setStatusFilter] = useState<FloorStatusFilterKey>('TODOS');

  // Capa RTLS en Vivo (BLE / RFID UHF / UWB)
  const { repositories } = useEnterpriseContext();
  const [rtlsLayerEnabled, setRtlsLayerEnabled] = useState(true);
  const [rtlsSnapshot, setRtlsSnapshot] = useState<RtlsLiveSnapshotDto | null>(null);
  const [rtlsBusy, setRtlsBusy] = useState(false);

  const refreshRtlsOverlay = async (plantaId?: string) => {
    try {
      const res = await repositories.rtls.getLiveSnapshot(plantaId || selectedPlantId);
      if (res?.success) setRtlsSnapshot(res);
    } catch {
      // Non-blocking overlay load
    }
  };

  useEffect(() => {
    if (rtlsLayerEnabled) {
      refreshRtlsOverlay(selectedPlantId);
    }
  }, [rtlsLayerEnabled, selectedPlantId]);

  const rtlsTagByAssetId = useMemo(() => {
    const map = new Map<string, RtlsAssetTagDto>();
    for (const t of rtlsSnapshot?.tags || []) {
      map.set(t.id_activo, t);
    }
    return map;
  }, [rtlsSnapshot]);

  const activePlant = useMemo(
    () => plants.find((p) => p.id_planta === selectedPlantId) || plants[0],
    [plants, selectedPlantId]
  );

  useEffect(() => {
    const savedImage = activePlant?.config_mapa?.imageUrl;
    setBlueprintUrl(typeof savedImage === 'string' ? savedImage : '');
  }, [activePlant?.id_planta, activePlant?.config_mapa?.imageUrl]);

  const plantAreas = useMemo(
    () => (activePlant ? areas.filter((a) => a.id_planta === activePlant.id_planta) : areas),
    [areas, activePlant]
  );

  const [customZones, setCustomZones] = useState<CadZoneItem[] | null>(null);
  const zones = useMemo(
    () => (customZones ? customZones.map(clampZoneBounds) : resolveResponsiveZonesForPlant(activePlant, plantAreas)),
    [customZones, activePlant, plantAreas]
  );

  const [jsonText, setJsonText] = useState('');

  const plantStations = useMemo(() => {
    if (!selectedPlantId || selectedPlantId === 'ALL') return stations;
    const filtered = stations.filter((s) => s.id_planta === selectedPlantId);
    return filtered.length > 0 ? filtered : stations;
  }, [stations, selectedPlantId]);

  const uniqueProtocols = useMemo(
    () => Array.from(new Set(plantStations.map((s) => s.protocolo || 'ANSI/ESD S20.20'))),
    [plantStations]
  );

  const uniqueCategoryOptions = useMemo(() => {
    const seen = new Map<EsdAssetCategory, string>();
    for (const s of plantStations) {
      const cat = normalizeEsdAssetCategory(s.tipo_activo, s.descripcion);
      if (!seen.has(cat)) {
        seen.set(cat, getEsdAssetCategoryMeta(cat).label);
      }
    }
    return Array.from(seen.entries()).map(([value, label]) => ({ value, label }));
  }, [plantStations]);

  const dynamicOrgLevelSelectors = useMemo(() => {
    const plantScopedNodes = orgNodes.filter(
      (n) => selectedPlantId === 'ALL' || !n.id_planta_ref || n.id_planta_ref === selectedPlantId
    );
    const depths = Array.from(new Set(plantScopedNodes.map((n) => Number(n.level_depth || 1))))
      .filter((d) => d >= 1 && d <= 5)
      .sort((a, b) => a - b);

    const levelLabelMap: Record<number, string> = {
      1: orgLevelLabels?.level_1 || 'Planta / Sede (N1)',
      2: orgLevelLabels?.level_2 || 'Nave / Edificio (N2)',
      3: orgLevelLabels?.level_3 || 'Línea / Proyecto (N3)',
      4: orgLevelLabels?.level_4 || 'Celda / Zona EPA (N4)',
      5: orgLevelLabels?.level_5 || 'Estación / Nodo (N5)',
    };

    return depths.map((depth) => {
      let parentSelectedId: string | null = null;
      for (let prevD = depth - 1; prevD >= 1; prevD--) {
        const val = orgLevelSelections[prevD];
        if (val && val !== 'TODOS') {
          parentSelectedId = val;
          break;
        }
      }
      const allowedSubtree = parentSelectedId
        ? collectOrgSubtreeNodeIds(plantScopedNodes, parentSelectedId)
        : null;

      const nodesAtDepth = plantScopedNodes.filter(
        (n) =>
          Number(n.level_depth || 1) === depth &&
          (!allowedSubtree || allowedSubtree.has(n.node_id))
      );

      return {
        depth,
        label: levelLabelMap[depth] || `Nivel ${depth}`,
        selectedValue: orgLevelSelections[depth] || 'TODOS',
        nodes: nodesAtDepth,
      };
    });
  }, [orgNodes, selectedPlantId, orgLevelLabels, orgLevelSelections]);

  const deepestSelectedOrgNodeId = useMemo(() => {
    for (let d = 5; d >= 1; d--) {
      const val = orgLevelSelections[d];
      if (val && val !== 'TODOS') return val;
    }
    return 'TODOS';
  }, [orgLevelSelections]);

  const orgSubtree = useMemo(
    () => collectOrgSubtreeNodeIds(orgNodes, deepestSelectedOrgNodeId),
    [orgNodes, deepestSelectedOrgNodeId]
  );

  const dynamicCustomAttributeFacets = useMemo(() => {
    const byKey = new Map<string, Set<string>>();
    for (const s of plantStations) {
      const attrs = s.custom_attributes;
      if (!attrs || typeof attrs !== 'object') continue;
      for (const [k, rawVal] of Object.entries(attrs)) {
        if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') continue;
        const set = byKey.get(k) || new Set<string>();
        set.add(String(rawVal));
        byKey.set(k, set);
      }
    }
    return Array.from(byKey.entries())
      .filter(([, vals]) => vals.size > 0)
      .map(([key, vals]) => ({
        key,
        label: key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        values: Array.from(vals).sort(),
      }));
  }, [plantStations]);

  const activeSmartFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim()) count += 1;
    if (areaFilter !== 'TODAS') count += 1;
    for (const val of Object.values(orgLevelSelections)) {
      if (val && val !== 'TODOS') count += 1;
    }
    for (const val of Object.values(customAttrFilters)) {
      if (val && val !== 'TODOS') count += 1;
    }
    if (glossaryCategory) count += 1;
    if (statusFilter !== 'TODOS') count += 1;
    if (protocolFilter !== 'TODOS') count += 1;
    if (trackingModeFilter !== 'TODOS') count += 1;
    return count;
  }, [
    searchQuery,
    areaFilter,
    orgLevelSelections,
    customAttrFilters,
    glossaryCategory,
    statusFilter,
    protocolFilter,
    trackingModeFilter,
  ]);

  const resetFloorFilters = useCallback(() => {
    setSearchQuery('');
    setAreaFilter('TODAS');
    setOrgLevelSelections({});
    setCustomAttrFilters({});
    setGlossaryCategory(null);
    setStatusFilter('TODOS');
    setProtocolFilter('TODOS');
    setTrackingModeFilter('TODOS');
  }, []);

  const statusCounts = useMemo(() => {
    let cumple = 0;
    let porVencer = 0;
    let fallaVencido = 0;
    let sinAuditoria = 0;
    let conTag = 0;
    let geofenceAlerts = 0;
    for (const st of plantStations) {
      if (st.estado_auditoria === 'CUMPLE') cumple += 1;
      else if (st.estado_auditoria === 'POR_VENCER') porVencer += 1;
      else if (st.estado_auditoria === 'FALLA' || st.estado_auditoria === 'VENCIDO') fallaVencido += 1;
      else sinAuditoria += 1;
      const tag = rtlsTagByAssetId.get(st.id_activo);
      if (tag) {
        conTag += 1;
        if (tag.alerta_geofence) geofenceAlerts += 1;
      }
    }
    return {
      total: plantStations.length,
      cumple,
      porVencer,
      fallaVencido,
      sinAuditoria,
      conTag,
      geofenceAlerts,
    };
  }, [plantStations, rtlsTagByAssetId]);

  const glossaryStatusValue: GlossaryStatusKey | null = useMemo(() => {
    if (statusFilter === 'CUMPLE' || statusFilter === 'POR_VENCER' || statusFilter === 'FALLA_VENCIDO' || statusFilter === 'SIN_AUDITORIA') {
      return statusFilter;
    }
    if (statusFilter === 'FALLA' || statusFilter === 'VENCIDO') return 'FALLA_VENCIDO';
    return null;
  }, [statusFilter]);

  const visibleStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plantStations.filter((st) => {
      if (areaFilter !== 'TODAS' && st.id_area !== areaFilter) return false;
      if (orgSubtree && (!st.org_node_id || !orgSubtree.has(st.org_node_id))) return false;
      for (const [attrKey, attrVal] of Object.entries(customAttrFilters)) {
        if (!attrVal || attrVal === 'TODOS') continue;
        if (String(st.custom_attributes?.[attrKey] ?? '') !== attrVal) return false;
      }
      if (glossaryCategory) {
        const cat = normalizeEsdAssetCategory(st.tipo_activo, st.descripcion);
        if (cat !== glossaryCategory) return false;
      }
      if (statusFilter !== 'TODOS') {
        if (statusFilter === 'FALLA_VENCIDO') {
          if (st.estado_auditoria !== 'FALLA' && st.estado_auditoria !== 'VENCIDO') return false;
        } else if (st.estado_auditoria !== statusFilter) {
          return false;
        }
      }
      if (protocolFilter !== 'TODOS' && (st.protocolo || 'ANSI/ESD S20.20') !== protocolFilter) {
        return false;
      }
      const tag = rtlsTagByAssetId.get(st.id_activo);
      if (trackingModeFilter === 'CON_TAG' && !tag) return false;
      if (trackingModeFilter === 'SIN_TAG' && tag) return false;
      if (trackingModeFilter === 'GEOFENCE_ALERT' && !tag?.alerta_geofence) return false;
      if (q) {
        const haystack = [
          st.id_activo,
          st.descripcion,
          st.area,
          st.planta,
          st.protocolo,
          tag?.tecnologia,
          tag?.tag_mac_epc,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    plantStations,
    areaFilter,
    orgSubtree,
    customAttrFilters,
    glossaryCategory,
    statusFilter,
    protocolFilter,
    trackingModeFilter,
    searchQuery,
    rtlsTagByAssetId,
  ]);

  const getCoords = (
    st: DashboardStationSummary & { coord_x?: number | null; coord_y?: number | null },
    idx: number
  ) => {
    if (localCoords[st.id_activo]) return localCoords[st.id_activo];
    const x = typeof st.coord_x === 'number' && st.coord_x > 0 ? st.coord_x : 14 + ((idx * 19) % 72);
    const y = typeof st.coord_y === 'number' && st.coord_y > 0 ? st.coord_y : 26 + ((idx * 21) % 52);
    return { x, y };
  };

  const detectZoneForPoint = (x: number, y: number): CadZoneItem | undefined =>
    zones.find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h);

  const handleResetView = () => {
    setZoom(100);
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 10 : -10;
      setZoom((prev) => Math.min(240, Math.max(50, prev + step)));
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode !== '2D') return;
    if (draggingId || zoneDrag) return;
    setPanDrag({
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode !== '2D') return;

    // 1. Arrastre de estación (Pin Drag & Drop)
    if (draggingId && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const x = Math.min(96, Math.max(4, Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1))));
      const y = Math.min(92, Math.max(8, Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1))));
      movedRef.current = true;
      setLocalCoords((prev) => ({ ...prev, [draggingId]: { x, y } }));
      return;
    }

    // 2. Movimiento o Redimensionamiento directo de Zona EPA con mouse
    if (zoneDrag && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const dxPct = ((e.clientX - zoneDrag.startClientX) / rect.width) * 100;
      const dyPct = ((e.clientY - zoneDrag.startClientY) / rect.height) * 100;
      const next = [...zones];
      const target = next[zoneDrag.zoneIndex];
      if (!target) return;

      if (zoneDrag.mode === 'move') {
        next[zoneDrag.zoneIndex] = clampZoneBounds({
          ...target,
          x: Number((zoneDrag.origX + dxPct).toFixed(1)),
          y: Number((zoneDrag.origY + dyPct).toFixed(1)),
        });
      } else {
        next[zoneDrag.zoneIndex] = clampZoneBounds({
          ...target,
          w: Number((zoneDrag.origW + dxPct).toFixed(1)),
          h: Number((zoneDrag.origH + dyPct).toFixed(1)),
        });
      }
      setCustomZones(next);
      return;
    }

    // 3. Pan directo del lienzo arrastrando el fondo
    if (panDrag) {
      setPan({
        x: Math.round(panDrag.origPanX + (e.clientX - panDrag.startClientX)),
        y: Math.round(panDrag.origPanY + (e.clientY - panDrag.startClientY)),
      });
    }
  };

  const handlePointerUp = async () => {
    if (panDrag) setPanDrag(null);
    if (zoneDrag) setZoneDrag(null);

    if (!draggingId) return;
    const targetId = draggingId;
    const coords = localCoords[targetId];
    setDraggingId(null);
    if (movedRef.current && coords && onSaveCoordinates) {
      const detected = detectZoneForPoint(coords.x, coords.y);
      await onSaveCoordinates(targetId, coords.x, coords.y, detected?.id_area);
      if (detected) {
        toast.info(`Zona autodetectada: ${targetId} → ${detected.nombre_area}`);
      }
    }
    movedRef.current = false;
  };

  const handleSaveFloorplan = async () => {
    const pid = activePlant?.id_planta || 'PLT-AZT-01';
    const clampedZones = zones.map(clampZoneBounds);
    const payload: FloorplanConfigPayload = {
      imageUrl: blueprintUrl.trim() || undefined,
      layout_mode: 'CUSTOM',
      zones: clampedZones.map((z) => ({
        id_area: z.id_area,
        nombre_area: z.nombre_area,
        normativa: z.normativa,
        icono_categoria: z.icono_categoria,
        x: z.x,
        y: z.y,
        w: z.w,
        h: z.h,
        color: z.color,
      })),
    };
    if (onSaveFloorplanConfig) {
      await onSaveFloorplanConfig(pid, payload);
    }
    toast.success(`Layout CAD guardado para ${activePlant?.nombre_planta || pid}`);
    setBuilderOpen(false);
  };

  const handleToggleJson = () => {
    if (!jsonOpen) {
      setJsonText(
        JSON.stringify(
          {
            planta: activePlant?.id_planta || 'PLT-AZT-01',
            imageUrl: blueprintUrl || null,
            zones,
          },
          null,
          2
        )
      );
    }
    setJsonOpen((v) => !v);
  };

  const handleApplyJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      if (Array.isArray(parsed.zones)) {
        setCustomZones(parsed.zones.map(clampZoneBounds));
      }
      if (typeof parsed.imageUrl === 'string') {
        setBlueprintUrl(parsed.imageUrl);
      }
      toast.success('JSON Schema aplicado al plano CAD');
      setJsonOpen(false);
    } catch (err) {
      toast.error('JSON inválido', { description: err instanceof Error ? err.message : String(err) });
    }
  };

  const applyCameraPreset = (preset: CameraPresetKey) => {
    setCameraPreset(preset);
    if (preset === 'iso') {
      setTiltDeg(54);
      setYawDeg(-24);
    } else if (preset === 'front') {
      setTiltDeg(62);
      setYawDeg(0);
    } else {
      setTiltDeg(52);
      setYawDeg(28);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* CABECERA PISO EN VIVO UNIFICADO (CAD 2D/3D + MAPEO RTLS EN TIEMPO REAL) */}
      <Card className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-extrabold text-slate-900">
              Piso en Vivo · Plano CAD 2D/3D y Rastreo en Tiempo Real
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-bold">
              {viewMode === '3D' ? 'Vista Isométrica 3D' : 'CAD 2D · Zoom / Pan / Drag / Resize'}
            </span>
            {rtlsLayerEnabled && statusCounts.conTag > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-800 text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
                <span>{statusCounts.conTag} mapeados en tiempo real</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600">
            Visualiza el plano CAD de la planta: los activos con <strong>tag RTLS</strong> se mapean en tiempo real y el resto en su ubicación asignada. Filtra inteligentemente para consultar estatus o haz clic en cualquier activo para abrir su expediente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector de Planta */}
          {plants.length > 0 && (
            <div className="min-w-[205px]">
              <EnterpriseSelect
                size="xs"
                value={selectedPlantId}
                onChange={(v) => {
                  setSelectedPlantId(v);
                  setAreaFilter('TODAS');
                  setOrgLevelSelections({});
                  setCustomZones(null);
                  handleResetView();
                }}
                options={[
                  { value: 'ALL', label: 'Plano: Todas las Plantas' },
                  ...plants.map((pl) => ({ value: pl.id_planta, label: `Plano: ${pl.nombre_planta}` })),
                ]}
              />
            </div>
          )}

          {/* Segmented Control 2D / 3D */}
          <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('2D')}
              className={`px-3 py-1 rounded-md cursor-pointer transition ${
                viewMode === '2D'
                  ? 'bg-[var(--token-brand-primary)] text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              CAD 2D
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3D')}
              className={`px-3 py-1 rounded-md cursor-pointer transition ${
                viewMode === '3D'
                  ? 'bg-[var(--token-brand-primary)] text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              CAD 3D
            </button>
          </div>

          {/* Controles Zoom + Fit (Secondary neutral outline) */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-slate-800">
            <button
              type="button"
              title="Alejar zoom"
              onClick={() => setZoom((z) => Math.max(50, z - 15))}
              className="px-1.5 py-0.5 rounded hover:bg-slate-100 font-bold text-slate-800 cursor-pointer"
            >
              −
            </button>
            <span className="min-w-[42px] text-center font-bold">{zoom}%</span>
            <button
              type="button"
              title="Acercar zoom"
              onClick={() => setZoom((z) => Math.min(240, z + 15))}
              className="px-1.5 py-0.5 rounded hover:bg-slate-100 font-bold text-slate-800 cursor-pointer"
            >
              +
            </button>
            <button
              type="button"
              title="Centrar y ajustar a 100%"
              onClick={handleResetView}
              className="ml-1 pl-2 border-l border-slate-200 text-[11px] font-sans font-bold text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              Ajustar
            </button>
          </div>

          {/* Toggle Capa RTLS en Vivo (BLE / RFID UHF / UWB) */}
          <button
            type="button"
            onClick={() => setRtlsLayerEnabled((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition inline-flex items-center gap-1.5 ${
              rtlsLayerEnabled
                ? (rtlsSnapshot?.summary.geofence_alerts || 0) > 0
                  ? 'bg-rose-600 border-rose-700 text-white animate-pulse shadow-xs'
                  : 'bg-cyan-600 border-cyan-700 text-white shadow-xs'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
            }`}
          >
            <span>📡 Capa RTLS en Vivo</span>
            {rtlsSnapshot && (
              <span className="px-1.5 py-0.2 rounded bg-black/20 font-mono text-[10px]">
                {rtlsSnapshot.summary.tracked_assets} tags
              </span>
            )}
          </button>

          {/* Primary / Active Toggle: Modo Builder */}
          <button
            type="button"
            onClick={() => {
              setBuilderOpen((v) => !v);
              if (viewMode === '3D') setViewMode('2D');
            }}
            className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition ${
              builderOpen
                ? 'bg-[var(--token-brand-primary)] border-[var(--token-brand-primary)] text-white shadow-xs'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50 hover:border-slate-400'
            }`}
          >
            {builderOpen ? '✓ Editando Zonas' : '⊞ Modo Builder / Editor'}
          </button>

          {/* Secondary: JSON Schema */}
          <button
            type="button"
            onClick={handleToggleJson}
            className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-bold cursor-pointer transition ${
              jsonOpen
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50 hover:border-slate-400'
            }`}
          >
            {'</>'} JSON Schema
          </button>
        </div>
      </Card>

      {/* BARRA RÁPIDA DE TELEMETRÍA RTLS EN VIVO (BLE / RFID UHF / UWB) */}
      {rtlsLayerEnabled && rtlsSnapshot && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
            rtlsSnapshot.summary.geofence_alerts > 0
              ? 'border-rose-300 bg-rose-50 text-rose-950'
              : 'border-cyan-200 bg-cyan-50/70 text-cyan-950'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-extrabold">
              📡 RTLS Activo · {rtlsSnapshot.summary.online_gateways} Gateways/Portales ·{' '}
              {rtlsSnapshot.summary.tracked_assets} Tags (RFID/BLE/UWB)
            </span>
            {rtlsSnapshot.summary.geofence_alerts > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold animate-pulse">
                🚨 {rtlsSnapshot.summary.geofence_alerts} ALERTA(S) DE SALIDA DE ZONA EPA
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {rtlsSnapshot.tags.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={rtlsBusy}
                  onClick={async () => {
                    const target = rtlsSnapshot.tags[0];
                    setRtlsBusy(true);
                    try {
                      const res = await repositories.rtls.simulateTelemetry({
                        scenario: 'MOVE_INSIDE_ZONE',
                        id_activo: target.id_activo,
                      });
                      if (res?.success) {
                        toast.success(`Posición RTLS actualizada: ${target.id_activo}`);
                        await refreshRtlsOverlay(selectedPlantId);
                      }
                    } finally {
                      setRtlsBusy(false);
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-cyan-300 text-cyan-900 hover:bg-cyan-100 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  📍 Simular Movimiento
                </button>
                <button
                  type="button"
                  disabled={rtlsBusy}
                  onClick={async () => {
                    const target = rtlsSnapshot.tags[0];
                    setRtlsBusy(true);
                    try {
                      const res = await repositories.rtls.simulateTelemetry({
                        scenario: 'PORTAL_EXIT_BREACH',
                        id_activo: target.id_activo,
                      });
                      if (res?.success) {
                        toast.error(res.event?.mensaje || `Alerta Geocerca RFID en ${target.id_activo}`);
                        await refreshRtlsOverlay(selectedPlantId);
                      }
                    } finally {
                      setRtlsBusy(false);
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  🚨 Simular Cruce Portal RFID
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* BARRA DE ESTATUS EN VIVO + FILTRO INTELIGENTE DE ACTIVOS */}
      <Card className="p-3.5 space-y-3 border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Chips de Estatus Rápidos (conocen y filtran el estatus de activos al instante) */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  key: 'TODOS' as const,
                  label: 'Todos',
                  count: statusCounts.total,
                  dot: 'bg-indigo-500',
                  activeClass: 'bg-slate-900 border-slate-900 text-white',
                  idleClass: 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100',
                },
                {
                  key: 'CUMPLE' as const,
                  label: 'En Norma',
                  count: statusCounts.cumple,
                  dot: 'bg-emerald-500',
                  activeClass: 'bg-emerald-600 border-emerald-600 text-white',
                  idleClass: 'bg-emerald-50/70 border-emerald-200 text-emerald-900 hover:bg-emerald-100/70',
                },
                {
                  key: 'POR_VENCER' as const,
                  label: 'Por Vencer',
                  count: statusCounts.porVencer,
                  dot: 'bg-amber-400',
                  activeClass: 'bg-amber-500 border-amber-500 text-slate-950',
                  idleClass: 'bg-amber-50/70 border-amber-200 text-amber-900 hover:bg-amber-100/70',
                },
                {
                  key: 'FALLA_VENCIDO' as const,
                  label: 'Falla / Vencido',
                  count: statusCounts.fallaVencido,
                  dot: 'bg-rose-500',
                  activeClass: 'bg-rose-600 border-rose-600 text-white',
                  idleClass: 'bg-rose-50/70 border-rose-200 text-rose-900 hover:bg-rose-100/70',
                },
                {
                  key: 'SIN_AUDITORIA' as const,
                  label: 'Sin Auditar',
                  count: statusCounts.sinAuditoria,
                  dot: 'bg-slate-400',
                  activeClass: 'bg-slate-700 border-slate-700 text-white',
                  idleClass: 'bg-slate-100/80 border-slate-200 text-slate-700 hover:bg-slate-200/70',
                },
              ]
            ).map((pill) => {
              const isActive = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() =>
                    setStatusFilter((prev) => (prev === pill.key && pill.key !== 'TODOS' ? 'TODOS' : pill.key))
                  }
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    isActive ? pill.activeClass : pill.idleClass
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-white/90' : pill.dot}`} />
                  <span>{pill.label}</span>
                  <span className="font-mono text-[10px] opacity-90">({pill.count})</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() =>
                setTrackingModeFilter((prev) => (prev === 'CON_TAG' ? 'TODOS' : 'CON_TAG'))
              }
              title="Mostrar únicamente activos con tag RTLS mapeados en tiempo real"
              className={`px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                trackingModeFilter === 'CON_TAG'
                  ? 'bg-cyan-600 border-cyan-600 text-white shadow-xs'
                  : 'bg-cyan-50/70 border-cyan-200 text-cyan-900 hover:bg-cyan-100/70'
              }`}
            >
              <span>📡 Con Tag en Vivo</span>
              <span className="font-mono text-[10px] opacity-90">({statusCounts.conTag})</span>
            </button>

            {statusCounts.geofenceAlerts > 0 && (
              <button
                type="button"
                onClick={() =>
                  setTrackingModeFilter((prev) => (prev === 'GEOFENCE_ALERT' ? 'TODOS' : 'GEOFENCE_ALERT'))
                }
                className={`px-2.5 py-1 rounded-full border text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  trackingModeFilter === 'GEOFENCE_ALERT'
                    ? 'bg-rose-700 border-rose-800 text-white'
                    : 'bg-rose-100 border-rose-300 text-rose-900 animate-pulse'
                }`}
              >
                <span>🚨 Alerta Geocerca</span>
                <span className="font-mono text-[10px]">({statusCounts.geofenceAlerts})</span>
              </button>
            )}
          </div>

          {/* Buscador rápido + Toggle Filtro Inteligente + Limpiar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[210px] flex-1 sm:flex-initial">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                <BrandIcon name="search" size={13} />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar ID, activo, área o tag..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0078d4]"
              />
            </div>

            <button
              type="button"
              onClick={() => setSmartFilterOpen((v) => !v)}
              aria-expanded={smartFilterOpen}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                smartFilterOpen || activeSmartFilterCount > 0
                  ? 'bg-sky-50 border-sky-300 text-[#0f4c81]'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <BrandIcon name="filter" size={13} />
              <span>
                {activeSmartFilterCount > 0
                  ? `Filtro Inteligente (${activeSmartFilterCount})`
                  : 'Filtro Inteligente'}
              </span>
              <BrandIcon name={smartFilterOpen ? 'chevronDown' : 'chevronRight'} size={12} />
            </button>

            {activeSmartFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFloorFilters}
                className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>

        {/* PANEL DESPLEGABLE: FILTRO INTELIGENTE MULTI-CONCEPTO */}
        {smartFilterOpen && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                Combina área/zona EPA, jerarquía, categoría, protocolo, estatus normativo y rastreo RTLS para ubicar activos al instante en el plano.
              </p>
              <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[11px] font-mono font-bold text-[#0f4c81]">
                {visibleStations.length} de {plantStations.length} activos en plano
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Área / Zona EPA</label>
                <EnterpriseSelect
                  searchable
                  value={areaFilter}
                  onChange={setAreaFilter}
                  options={[
                    { value: 'TODAS', label: `Todas las Áreas (${plantAreas.length})` },
                    ...plantAreas.map((ar) => ({ value: ar.id_area, label: ar.nombre_area })),
                  ]}
                />
              </div>

              {dynamicOrgLevelSelectors.map((lvl) => (
                <div key={`floor-org-lvl-${lvl.depth}`}>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">{lvl.label}</label>
                  <EnterpriseSelect
                    searchable
                    value={lvl.selectedValue}
                    onChange={(nextNodeId) => {
                      setOrgLevelSelections((prev) => {
                        const updated: Record<number, string> = {};
                        for (const [k, v] of Object.entries(prev)) {
                          const d = Number(k);
                          if (d < lvl.depth) updated[d] = v;
                        }
                        if (nextNodeId && nextNodeId !== 'TODOS') {
                          updated[lvl.depth] = nextNodeId;
                        }
                        return updated;
                      });
                    }}
                    options={[
                      { value: 'TODOS', label: `Todos · ${lvl.label} (${lvl.nodes.length})` },
                      ...lvl.nodes.map((n) => ({
                        value: n.node_id,
                        label: n.nombre,
                        badge: n.codigo_unico,
                        meta: n.path_materialized,
                      })),
                    ]}
                  />
                </div>
              ))}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Categoría de Activo ESD</label>
                <EnterpriseSelect
                  searchable
                  value={glossaryCategory || 'TODAS'}
                  onChange={(v) => setGlossaryCategory(v === 'TODAS' ? null : (v as EsdAssetCategory))}
                  options={[
                    { value: 'TODAS', label: `Todas las Categorías (${uniqueCategoryOptions.length})` },
                    ...uniqueCategoryOptions,
                  ]}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Estado Normativo</label>
                <EnterpriseSelect
                  value={statusFilter}
                  onChange={(v) => setStatusFilter(v as FloorStatusFilterKey)}
                  options={[
                    { value: 'TODOS', label: 'Todos los Estados' },
                    { value: 'CUMPLE', label: 'En Norma (CUMPLE)', badge: 'OK', badgeTone: 'emerald' },
                    { value: 'POR_VENCER', label: 'Por Vencer (≤ 7d)', badge: 'WARN', badgeTone: 'amber' },
                    { value: 'FALLA_VENCIDO', label: 'Falla o Vencido', badge: 'CRIT', badgeTone: 'rose' },
                    { value: 'VENCIDO', label: 'Solo Vencidas', badge: 'EXP', badgeTone: 'rose' },
                    { value: 'FALLA', label: 'Solo Falla ESD', badge: 'FAIL', badgeTone: 'rose' },
                    { value: 'SIN_AUDITORIA', label: 'Sin Auditar', badge: 'NEW', badgeTone: 'slate' },
                  ]}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Rastreo / Tag RTLS</label>
                <EnterpriseSelect
                  value={trackingModeFilter}
                  onChange={(v) => setTrackingModeFilter(v as TrackingModeFilterKey)}
                  options={[
                    { value: 'TODOS', label: 'Todos (CAD + RTLS en Vivo)' },
                    { value: 'CON_TAG', label: `Con Tag RTLS en Vivo (${statusCounts.conTag})`, badge: 'LIVE', badgeTone: 'blue' },
                    { value: 'SIN_TAG', label: `Posición CAD Fija (${statusCounts.total - statusCounts.conTag})`, badge: 'CAD', badgeTone: 'slate' },
                    { value: 'GEOFENCE_ALERT', label: `Con Alerta de Geocerca (${statusCounts.geofenceAlerts})`, badge: 'EPA', badgeTone: 'rose' },
                  ]}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Protocolo Normativo</label>
                <EnterpriseSelect
                  searchable
                  value={protocolFilter}
                  onChange={setProtocolFilter}
                  options={[
                    { value: 'TODOS', label: 'Todos los Protocolos' },
                    ...uniqueProtocols.map((p) => ({ value: p, label: p })),
                  ]}
                />
              </div>

              {dynamicCustomAttributeFacets.map((facet) => (
                <div key={`floor-attr-${facet.key}`}>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">{facet.label}</label>
                  <EnterpriseSelect
                    searchable
                    value={customAttrFilters[facet.key] || 'TODOS'}
                    onChange={(val) =>
                      setCustomAttrFilters((prev) => ({
                        ...prev,
                        [facet.key]: val,
                      }))
                    }
                    options={[
                      { value: 'TODOS', label: `Todos (${facet.values.length})` },
                      ...facet.values.map((v) => ({ value: v, label: v })),
                    ]}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* GLOSARIO VISUAL INTERACTIVO DE ICONOGRAFÍA Y SEMÁFORO */}
      <EsdIconGlossary
        items={plantStations}
        activeCategory={glossaryCategory}
        onSelectCategory={setGlossaryCategory}
        activeStatus={glossaryStatusValue}
        onSelectStatus={(st) => setStatusFilter(st ?? 'TODOS')}
        title="Glosario Visual de Iconografía y Semáforo ESD (clic para filtrar en plano)"
      />

      {/* CONTROLES DE CÁMARA 3D — ALTO CONTRASTE WCAG AA (SIN COLISIÓN .mwg-card) */}
      {viewMode === '3D' && (
        <div className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-white text-xs shadow-sm">
          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2.5">
              <span className="text-slate-200 font-bold">Rotación Z ({yawDeg}°):</span>
              <input
                type="range"
                min={-60}
                max={60}
                value={yawDeg}
                onChange={(e) => setYawDeg(Number(e.target.value))}
                className="w-28 accent-cyan-400 cursor-pointer"
              />
            </label>
            <label className="inline-flex items-center gap-2.5">
              <span className="text-slate-200 font-bold">Inclinación X ({tiltDeg}°):</span>
              <input
                type="range"
                min={25}
                max={68}
                value={tiltDeg}
                onChange={(e) => setTiltDeg(Number(e.target.value))}
                className="w-28 accent-cyan-400 cursor-pointer"
              />
            </label>
          </div>
          <div className="flex items-center gap-2">
            {(
              [
                { id: 'iso', label: 'Isométrica' },
                { id: 'front', label: 'Frontal 3D' },
                { id: 'east', label: 'Perspectiva Este' },
              ] as const
            ).map((preset) => {
              const active = cameraPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyCameraPreset(preset.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition ${
                    active
                      ? 'bg-cyan-400 border-cyan-300 text-slate-950 shadow-sm'
                      : 'bg-slate-800 border-slate-600 text-white hover:bg-slate-700 hover:border-slate-500'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* MODO BUILDER / EDITOR DE ZONAS EPA */}
      {builderOpen && (
        <Card className="p-4 space-y-3 border-slate-300 bg-slate-50 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-extrabold text-slate-900">
                Editor de Zonas EPA y Plano Base · Manipulación Directa con Mouse Activa
              </h4>
              <p className="text-[11px] text-slate-600">
                En el plano inferior, arrastra el encabezado de cualquier zona para moverla o jala su esquina inferior derecha (↘) para redimensionarla al vuelo.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextIdx = zones.length;
                  const unmatchedArea = plantAreas.find((a) => !zones.some((z) => z.id_area === a.id_area));
                  const nextList = [
                    ...zones,
                    {
                      id_area: unmatchedArea?.id_area || `ZONE-${nextIdx + 1}`,
                      nombre_area: unmatchedArea
                        ? `ZONA EPA ${String.fromCharCode(65 + (nextIdx % 26))} · ${unmatchedArea.nombre_area.toUpperCase()}`
                        : `ZONA EPA ${String.fromCharCode(65 + (nextIdx % 26))} · NUEVA`,
                      normativa: 'ANSI/ESD S20.20 Protected Area',
                      color: unmatchedArea?.color_etiqueta || ['#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'][nextIdx % 5],
                    },
                  ];
                  setCustomZones(buildResponsiveZoneGrid(nextList));
                  toast.info(`Zona agregada y reacomodada proporcionalmente (${nextList.length} zonas)`);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 font-bold cursor-pointer"
              >
                + Agregar Zona
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomZones(buildResponsiveZoneGrid(zones));
                  toast.success('Zonas auto-acomodadas en grilla proporcional sin desbordes');
                }}
                className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 font-bold cursor-pointer"
              >
                ↻ Auto-Acomodar Zonas
              </button>
              <button
                type="button"
                onClick={handleSaveFloorplan}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--token-brand-primary)] hover:opacity-95 text-white font-bold cursor-pointer shadow-xs"
              >
                Guardar Layout en BD
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              URL de Plano CAD / Imagen de Fondo (Opcional)
            </label>
            <input
              type="text"
              value={blueprintUrl}
              onChange={(e) => setBlueprintUrl(e.target.value)}
              placeholder="https://... (opcional; sin URL se muestra la retícula CAD técnica)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {zones.map((z, idx) => (
              <div key={`${z.id_area}-${idx}`} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={z.nombre_area}
                    onChange={(e) => {
                      const next = [...zones];
                      next[idx] = { ...z, nombre_area: e.target.value };
                      setCustomZones(next);
                    }}
                    className="flex-1 text-xs font-bold text-slate-900 border-b border-slate-200 pb-0.5 outline-none focus:border-[var(--token-brand-primary)]"
                  />
                  <input
                    type="color"
                    value={z.color}
                    onChange={(e) => {
                      const next = [...zones];
                      next[idx] = { ...z, color: e.target.value };
                      setCustomZones(next);
                    }}
                    className="w-6 h-6 rounded cursor-pointer border border-slate-200"
                  />
                </div>

                <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px]">
                  {(['x', 'y', 'w', 'h'] as const).map((field) => (
                    <label key={field} className="block">
                      <span className="text-[9px] uppercase text-slate-500 font-bold block">{field}%</span>
                      <input
                        type="number"
                        value={z[field]}
                        onChange={(e) => {
                          const next = [...zones];
                          next[idx] = clampZoneBounds({ ...z, [field]: Number(e.target.value) });
                          setCustomZones(next);
                        }}
                        className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-center text-slate-900"
                      />
                    </label>
                  ))}
                </div>

                <VisualIconPickerGrid
                  compact
                  label="Ícono predominante de Zona"
                  value={z.icono_categoria || 'MESA_EPA'}
                  onChange={(cat) => {
                    const next = [...zones];
                    next[idx] = { ...z, icono_categoria: cat };
                    setCustomZones(next);
                  }}
                />

                {zones.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const remaining = zones.filter((_, i) => i !== idx);
                      setCustomZones(buildResponsiveZoneGrid(remaining));
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Eliminar zona y reajustar
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* VISOR / EDITOR JSON SCHEMA (CONTENEDOR OSCURO NATIVO) */}
      {jsonOpen && (
        <div className="rounded-xl p-4 space-y-2.5 bg-slate-950 text-slate-100 border border-slate-800 shadow-sm">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-bold text-cyan-300">Floorplan JSON Schema (Importar / Exportar)</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(jsonText);
                  toast.success('JSON copiado al portapapeles');
                }}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-[11px] font-bold cursor-pointer"
              >
                Copiar
              </button>
              <button
                type="button"
                onClick={handleApplyJson}
                className="px-3 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-[11px] font-extrabold cursor-pointer"
              >
                Aplicar JSON
              </button>
            </div>
          </div>
          <textarea
            rows={8}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            className="w-full rounded-lg bg-slate-900 border border-slate-700 p-3 font-mono text-[11px] text-emerald-300"
          />
        </div>
      )}

      {/* LIENZO INTERACTIVO CAD 2D / 3D ISOMÉTRICO */}
      <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#050b18] text-white shadow-md">
        <div
          ref={viewportRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className={`relative w-full h-[520px] overflow-hidden flex items-center justify-center ${
            viewMode === '2D'
              ? panDrag
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-default'
          }`}
          style={{ perspective: viewMode === '3D' ? '1250px' : undefined }}
        >
          <div
            ref={canvasRef}
            className={`relative w-full h-full select-none ${
              panDrag || zoneDrag || draggingId ? '' : 'transition-transform duration-200'
            }`}
            style={{
              transformStyle: viewMode === '3D' ? 'preserve-3d' : 'flat',
              transform:
                viewMode === '3D'
                  ? `scale(${(zoom / 100) * 0.82}) rotateX(${tiltDeg}deg) rotateZ(${yawDeg}deg)`
                  : `translate(${pan.x}px, ${pan.y}px) scale(${zoom / 100})`,
              backgroundImage: blueprintUrl
                ? `url("${blueprintUrl}")`
                : 'linear-gradient(to right, rgba(148,163,184,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.09) 1px, transparent 1px)',
              backgroundSize: blueprintUrl ? 'cover' : '32px 32px',
              backgroundPosition: 'center',
              boxShadow: viewMode === '3D' ? '0 32px 70px rgba(0,0,0,0.85)' : undefined,
              border: viewMode === '3D' ? '2px solid rgba(56,189,248,0.35)' : undefined,
              borderRadius: viewMode === '3D' ? '18px' : undefined,
            }}
          >
            {/* ZONAS EPA (2D con Move & Resize directo en Builder / 3D extruidas) */}
            {zones.map((z, idx) => {
              const countInZone = visibleStations.filter((st, sIdx) => {
                const c = getCoords(st, sIdx);
                return c.x >= z.x && c.x <= z.x + z.w && c.y >= z.y && c.y <= z.y + z.h;
              }).length;
              const interactiveZone = builderOpen && viewMode === '2D';

              return (
                <div
                  key={`${z.id_area}-${idx}`}
                  style={{
                    left: `${z.x}%`,
                    top: `${z.y}%`,
                    width: `${z.w}%`,
                    height: `${z.h}%`,
                    borderColor: z.color,
                    backgroundColor: `${z.color}1c`,
                    transform: viewMode === '3D' ? 'translateZ(8px)' : undefined,
                    boxShadow: viewMode === '3D' ? `0 10px 0 ${z.color}33, inset 0 0 24px ${z.color}22` : undefined,
                  }}
                  className={`absolute rounded-xl border-2 border-dashed flex flex-col items-center pt-4 ${
                    interactiveZone ? 'pointer-events-auto z-10' : 'pointer-events-none'
                  }`}
                >
                  <div
                    onPointerDown={(e) => {
                      if (!interactiveZone) return;
                      e.stopPropagation();
                      setZoneDrag({
                        mode: 'move',
                        zoneIndex: idx,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: z.x,
                        origY: z.y,
                        origW: z.w,
                        origH: z.h,
                      });
                    }}
                    title={interactiveZone ? 'Arrastra para mover esta zona EPA' : undefined}
                    className={`px-3 py-1.5 rounded-lg bg-slate-950/90 border text-center shadow-md inline-flex items-center gap-2 ${
                      interactiveZone ? 'cursor-move ring-1 ring-white/20' : ''
                    }`}
                    style={{ borderColor: z.color }}
                  >
                    {z.icono_categoria && (
                      <span style={{ color: z.color }}>
                        <EsdAssetIcon tipoActivo={z.icono_categoria} size={14} />
                      </span>
                    )}
                    <div>
                      <span
                        className="font-mono text-[10px] font-extrabold uppercase tracking-wider block"
                        style={{ color: z.color }}
                      >
                        {z.nombre_area}
                      </span>
                      <span className="font-mono text-[9px] text-slate-300 block">
                        {z.normativa || 'ANSI/ESD S20.20 Protected Area'} • {countInZone} est.
                      </span>
                    </div>
                  </div>

                  {/* Handle de Redimensionamiento directo con Mouse */}
                  {interactiveZone && (
                    <div
                      role="slider"
                      aria-label={`Redimensionar ${z.nombre_area}`}
                      aria-valuenow={Math.round(z.w)}
                      title="Arrastra para redimensionar esta zona EPA"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setZoneDrag({
                          mode: 'resize',
                          zoneIndex: idx,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: z.x,
                          origY: z.y,
                          origW: z.w,
                          origH: z.h,
                        });
                      }}
                      className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-md bg-white text-slate-950 border-2 border-slate-900 shadow-lg flex items-center justify-center text-xs font-black cursor-nwse-resize hover:scale-110 transition-transform"
                    >
                      ↘
                    </div>
                  )}
                </div>
              );
            })}

            {/* GATEWAYS Y PORTALES RTLS EN VIVO (BLE / RFID UHF / UWB) */}
            {rtlsLayerEnabled &&
              (rtlsSnapshot?.gateways || []).map((gw) => {
                const isPortal = gw.rol_fisico === 'PORTAL_ACCESO_EPA';
                return (
                  <div
                    key={gw.id_gateway}
                    title={`${gw.nombre} (${gw.tecnologia} · ${gw.rol_fisico})`}
                    style={{
                      left: `${gw.x_pct}%`,
                      top: `${gw.y_pct}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className="absolute z-15 pointer-events-none flex flex-col items-center"
                  >
                    <span
                      className={`px-2 py-0.5 rounded-md border-2 text-[10px] font-mono font-extrabold shadow-lg inline-flex items-center gap-1 ${
                        isPortal
                          ? 'bg-violet-700/95 border-violet-300 text-white'
                          : 'bg-cyan-800/95 border-cyan-300 text-white'
                      }`}
                    >
                      <span>{isPortal ? '⛩️ PORTAL' : '📡 GW'}</span>
                      <span>{gw.tecnologia}</span>
                    </span>
                    <span className="mt-0.5 px-1.5 py-0.2 rounded bg-slate-950/90 border border-slate-700 text-[9px] text-cyan-200 whitespace-nowrap">
                      {gw.nombre}
                    </span>
                  </div>
                );
              })}

            {/* ESTACIONES (PINES DRAG & DROP EN 2D / COLUMNAS VOLUMÉTRICAS EN 3D CON ICONOGRAFÍA ESD) */}
            {visibleStations.map((st, idx) => {
              const rtlsTag = rtlsLayerEnabled ? rtlsTagByAssetId.get(st.id_activo) : undefined;
              const baseCoords = getCoords(st, idx);
              const x = rtlsTag && typeof rtlsTag.live_x === 'number' && !localCoords[st.id_activo] ? rtlsTag.live_x : baseCoords.x;
              const y = rtlsTag && typeof rtlsTag.live_y === 'number' && !localCoords[st.id_activo] ? rtlsTag.live_y : baseCoords.y;
              const isDragging = draggingId === st.id_activo;
              const isGeofenceBreach = Boolean(rtlsTag?.alerta_geofence);
              const isFail = isGeofenceBreach || st.estado_auditoria === 'FALLA' || st.estado_auditoria === 'VENCIDO';
              const isWarn = !isGeofenceBreach && (st.estado_auditoria === 'POR_VENCER' || rtlsTag?.tracking_status === 'BATERIA_BAJA');
              const isUnAudited = !isGeofenceBreach && st.estado_auditoria === 'SIN_AUDITORIA';
              const pinColor = isFail ? '#e11d48' : isWarn ? '#f59e0b' : isUnAudited ? '#64748b' : '#10b981';
              const towerHeight = isFail ? 64 : isWarn ? 46 : 34;
              const catMeta = getEsdAssetCategoryMeta(st.tipo_activo, st.descripcion);

              return (
                <button
                  key={st.id_activo}
                  type="button"
                  title={`${st.id_activo} · ${catMeta.label} · ${st.descripcion}${rtlsTag ? ` · RTLS ${rtlsTag.tecnologia} (${rtlsTag.tracking_status})` : ''}`}
                  onPointerDown={(e) => {
                    if (viewMode !== '2D') return;
                    e.stopPropagation();
                    movedRef.current = false;
                    setDraggingId(st.id_activo);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!movedRef.current) onSelectStation(st);
                  }}
                  style={{
                    left: `${x}%`,
                    top: `${y}%`,
                    transformStyle: viewMode === '3D' ? 'preserve-3d' : 'flat',
                    transform:
                      viewMode === '3D'
                        ? `translate(-50%, -50%) translateZ(${towerHeight}px) rotateZ(${-yawDeg}deg) rotateX(${-tiltDeg}deg)`
                        : 'translate(-50%, -50%)',
                  }}
                  className={`absolute flex flex-col items-center focus:outline-none transition-[left,top] duration-500 ${
                    isDragging ? 'z-30 scale-110 cursor-grabbing' : 'z-20 cursor-pointer'
                  }`}
                >
                  {rtlsTag && (
                    <span
                      className={`absolute -inset-2 rounded-full pointer-events-none animate-ping opacity-40 ${
                        isGeofenceBreach ? 'bg-rose-500' : 'bg-cyan-400'
                      }`}
                    />
                  )}
                  {viewMode === '3D' && (
                    <span
                      className="w-1 rounded-full mb-1 pointer-events-none"
                      style={{
                        height: `${towerHeight}px`,
                        background: `linear-gradient(to top, transparent, ${pinColor})`,
                      }}
                    />
                  )}

                  <span
                    className={`px-2.5 py-1 rounded-full border-2 shadow-xl font-mono text-xs font-extrabold inline-flex items-center gap-1.5 ${
                      isFail ? 'animate-pulse' : ''
                    }`}
                    style={{
                      backgroundColor: pinColor,
                      borderColor: '#ffffff',
                      color: isWarn ? '#0f172a' : '#ffffff',
                    }}
                  >
                    <EsdAssetIcon tipoActivo={st.tipo_activo} descripcion={st.descripcion} size={14} />
                    <span>{st.id_activo}</span>
                    {rtlsTag && (
                      <span className="px-1 py-0.2 rounded bg-black/25 text-[9px] font-mono inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 animate-pulse" />
                        <span>
                          {rtlsTag.tecnologia === 'RFID_UHF' ? 'RFID' : rtlsTag.tecnologia}
                          {typeof rtlsTag.bateria_pct === 'number' ? ` ${rtlsTag.bateria_pct}%` : ''}
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="mt-1 px-2 py-0.5 rounded bg-slate-950/90 border border-slate-700 text-[10px] font-semibold text-slate-100 whitespace-nowrap shadow inline-flex items-center gap-1">
                    {isGeofenceBreach && <span className="text-rose-400 font-extrabold">🚨 SALIDA EPA ·</span>}
                    <span className="text-slate-300">{catMeta.shortLabel}</span>
                    <span>·</span>
                    <span>{st.descripcion}</span>
                    <span>·</span>
                    <span className="font-mono text-cyan-300">{st.ultima_lectura || 'S/D'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* BARRA INFERIOR DE ESTADO Y AYUDA DE MOUSE */}
        <div className="px-4 py-2.5 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> En Cumplimiento
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Por Vencer
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Falla / Vencido
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Sin Auditar
            </span>
            <span className="inline-flex items-center gap-1.5 text-cyan-300">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" /> Tag RTLS (En Vivo)
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate-300">
            Mostrando {visibleStations.length}/{plantStations.length} ·{' '}
            {viewMode === '3D'
              ? 'Vista 3D Isométrica · Rueda = Zoom • Clic en baliza abre Expediente'
              : builderOpen
                ? 'Modo Builder · Arrastra encabezado de zona para mover • Jala ↘ para redimensionar'
                : 'Rueda = Zoom • Arrastra fondo = Pan • Arrastra estación = Reubicar & Autodetectar Zona'}
          </span>
        </div>
      </div>
    </div>
  );
};
