import React, { useMemo } from 'react';
import type {
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  PlantShiftDto,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import type { OperationalExportFormat } from '../utils/multiFormatReportExporter';
import {
  countActiveUnifiedFilters,
  INITIAL_UNIFIED_OPERATIONAL_FILTERS,
  type UnifiedOperationalFilters,
} from '../utils/hierarchicalFilterHelpers';
import { SmartFilterExportBar, type SmartFacetConfig } from './SmartFilterExportBar';
import type { EnterpriseSelectOption } from './EnterpriseSelect';
import {
  resolveUniqueScopedAreas,
  resolveUniqueScopedOrgNodes,
  resolveUniqueShiftFilterOptions,
} from '../utils/catalogDedupHelpers';

export interface UnifiedOperationalFilterBarProps {
  moduleLabel: string;
  filters: UnifiedOperationalFilters;
  onChange: (next: UnifiedOperationalFilters) => void;
  totalCount: number;
  filteredCount: number;
  plants?: WorkspacePlantCatalogItem[];
  areas?: WorkspaceAreaCatalogItem[];
  orgNodes?: OrgHierarchyNodeDto[];
  orgLevelLabels?: OrgHierarchyLevelLabelsConfig;
  shifts?: PlantShiftDto[];
  estadoOptions?: EnterpriseSelectOption[];
  estadoLabel?: string;
  disciplinaOptions?: EnterpriseSelectOption[];
  disciplinaLabel?: string;
  extraFacetOptions?: EnterpriseSelectOption[];
  extraFacetLabel?: string;
  showPlanta?: boolean;
  showOrgNode?: boolean;
  showArea?: boolean;
  showTurno?: boolean;
  showDisciplina?: boolean;
  searchPlaceholder?: string;
  onExport?: (format: OperationalExportFormat) => void | Promise<void>;
  defaultExpanded?: boolean;
}

const DEFAULT_DISCIPLINE_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'CALIDAD', label: 'Calidad y Metrología' },
  { value: 'MANTENIMIENTO', label: 'Mantenimiento Eléctrico / Tierras' },
  { value: 'INGENIERIA', label: 'Ingeniería de Procesos' },
  { value: 'PRODUCCION', label: 'Producción / Piso' },
];

/**
 * Barra homologada de Filtros Jerárquicos (Planta, Cuadrante/Nivel Org, Línea/Área, Estado, Turno, Disciplina)
 * con exportación multi-formato integrada. Homologa Centro de Control en CAPA, Inventario, Calidad,
 * Banco de Preguntas y DataHub / BI 360°.
 */
export const UnifiedOperationalFilterBar: React.FC<UnifiedOperationalFilterBarProps> = ({
  moduleLabel,
  filters,
  onChange,
  totalCount,
  filteredCount,
  plants = [],
  areas = [],
  orgNodes = [],
  orgLevelLabels,
  shifts = [],
  estadoOptions = [],
  estadoLabel = 'Estado',
  disciplinaOptions = DEFAULT_DISCIPLINE_OPTIONS,
  disciplinaLabel = 'Disciplina',
  extraFacetOptions = [],
  extraFacetLabel,
  showPlanta = true,
  showOrgNode = true,
  showArea = true,
  showTurno = true,
  showDisciplina = true,
  searchPlaceholder,
  onExport,
  defaultExpanded = false,
}) => {
  const cascadingAreas = useMemo(
    () => resolveUniqueScopedAreas(areas, filters.plantaId),
    [areas, filters.plantaId]
  );

  const cascadingOrgNodes = useMemo(
    () => resolveUniqueScopedOrgNodes(orgNodes, filters.plantaId),
    [orgNodes, filters.plantaId]
  );

  const shiftOptions = useMemo<EnterpriseSelectOption[]>(
    () => resolveUniqueShiftFilterOptions(shifts, filters.plantaId),
    [shifts, filters.plantaId]
  );

  const facets = useMemo<SmartFacetConfig[]>(() => {
    const list: SmartFacetConfig[] = [];

    if (showPlanta && plants.length > 0) {
      list.push({
        key: 'plantaId',
        label: orgLevelLabels?.level_1 || 'Planta / Sede',
        value: filters.plantaId,
        allLabel: `Todas las plantas (${plants.length})`,
        options: plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta })),
      });
    }

    if (showOrgNode && cascadingOrgNodes.length > 0) {
      list.push({
        key: 'orgNodeId',
        label: orgLevelLabels?.level_3 || 'Cuadrante / Nivel Org.',
        value: filters.orgNodeId,
        allLabel: `Todos los nodos (${cascadingOrgNodes.length})`,
        options: cascadingOrgNodes.map((n) => ({
          value: n.node_id,
          label: `N${n.level_depth} · ${n.nombre}`,
          meta: n.path_materialized,
        })),
      });
    }

    if (showArea && cascadingAreas.length > 0) {
      list.push({
        key: 'areaId',
        label: orgLevelLabels?.level_2 || 'Línea / Área EPA',
        value: filters.areaId,
        allLabel: `Todas las líneas (${cascadingAreas.length})`,
        options: cascadingAreas.map((ar) => ({ value: ar.id_area, label: ar.nombre_area })),
      });
    }

    if (estadoOptions.length > 0) {
      list.push({
        key: 'estado',
        label: estadoLabel,
        value: filters.estado,
        allLabel: 'Todos los estados',
        options: estadoOptions,
      });
    }

    if (showTurno) {
      list.push({
        key: 'turno',
        label: 'Turno',
        value: filters.turno,
        allLabel: 'Todos los turnos',
        options: shiftOptions,
      });
    }

    if (showDisciplina && disciplinaOptions.length > 0) {
      list.push({
        key: 'disciplina',
        label: disciplinaLabel,
        value: filters.disciplina,
        allLabel: 'Todas las disciplinas',
        options: disciplinaOptions,
      });
    }

    if (extraFacetLabel && extraFacetOptions.length > 0) {
      list.push({
        key: 'extraFacet',
        label: extraFacetLabel,
        value: filters.extraFacet || 'ALL',
        allLabel: 'Todos',
        options: extraFacetOptions,
      });
    }

    return list;
  }, [
    showPlanta,
    plants,
    orgLevelLabels,
    filters,
    showOrgNode,
    orgNodes,
    showArea,
    cascadingAreas,
    estadoOptions,
    estadoLabel,
    showTurno,
    shiftOptions,
    showDisciplina,
    disciplinaOptions,
    disciplinaLabel,
    extraFacetLabel,
    extraFacetOptions,
  ]);

  const activeCount = countActiveUnifiedFilters(filters);
  const filterSummary =
    activeCount > 0
      ? facets
          .filter((f) => f.value && f.value !== 'ALL')
          .map((f) => `${f.label}: ${f.options.find((o) => o.value === f.value)?.label || f.value}`)
          .join(' · ') || `${moduleLabel} filtrado`
      : `${moduleLabel} · Alcance completo`;

  return (
    <SmartFilterExportBar
      title="Filtros Jerárquicos"
      subtitle={`Homologado con Centro de Control · ${moduleLabel}`}
      searchValue={filters.query || ''}
      onSearchChange={(val) => onChange({ ...filters, query: val })}
      searchPlaceholder={searchPlaceholder || `Buscar en ${moduleLabel}...`}
      facets={facets}
      onFacetChange={(key, value) => {
        if (key === 'plantaId') {
          onChange({ ...filters, plantaId: value, areaId: 'ALL' });
          return;
        }
        onChange({ ...filters, [key]: value });
      }}
      totalCount={totalCount}
      filteredCount={filteredCount}
      filterSummary={filterSummary}
      onClearAll={() => onChange({ ...INITIAL_UNIFIED_OPERATIONAL_FILTERS })}
      onExport={onExport}
      defaultExpanded={defaultExpanded}
      compact
    />
  );
};
