import type { OrgHierarchyNodeDto } from '../../core/types/domain';
import { collectOrgSubtreeNodeIds } from '../../../../src/domain/services/OrgBiOrchestrationService';

export interface UnifiedOperationalFilters {
  plantaId: string;       // 'ALL' o id_planta
  orgNodeId: string;      // 'ALL' o node_id (Cuadrante / Nivel Org con subárbol recursivo)
  areaId: string;         // 'ALL' o id_area (Línea / Zona EPA)
  estado: string;         // 'ALL' o estado concreto del submódulo
  turno: string;          // 'ALL' o turno
  disciplina: string;     // 'ALL' o disciplina responsable / estándar
  extraFacet?: string;    // 'ALL' o filtro específico (ej. protocolo o tipo_dato)
  query?: string;
}

export const INITIAL_UNIFIED_OPERATIONAL_FILTERS: UnifiedOperationalFilters = {
  plantaId: 'ALL',
  orgNodeId: 'ALL',
  areaId: 'ALL',
  estado: 'ALL',
  turno: 'ALL',
  disciplina: 'ALL',
  extraFacet: 'ALL',
  query: '',
};

export interface FilterableOperationalRecord {
  id_planta?: string | null;
  org_node_id?: string | null;
  id_area?: string | null;
  area_nombre?: string | null;
  estado?: string | null;
  turno?: string | null;
  disciplina?: string | null;
  extraValue?: string | null;
  searchTokens?: Array<string | null | undefined>;
}

/**
 * Motor puro y homologado de filtrado jerárquico para todos los submódulos de Operación e Ingeniería:
 * Planta → Cuadrante/Nodo Organizacional (recursivo por subárbol) → Línea/Área → Estado → Turno → Disciplina.
 */
export function applyUnifiedOperationalFilters<T>(
  items: ReadonlyArray<T>,
  filters: UnifiedOperationalFilters,
  orgNodes: ReadonlyArray<OrgHierarchyNodeDto>,
  extract: (item: T) => FilterableOperationalRecord
): T[] {
  const subtreeIds =
    filters.orgNodeId && filters.orgNodeId !== 'ALL' && filters.orgNodeId !== 'TODOS'
      ? collectOrgSubtreeNodeIds([...orgNodes], filters.orgNodeId)
      : null;

  const q = String(filters.query || '').trim().toLowerCase();

  return items.filter((item) => {
    const rec = extract(item);

    if (filters.plantaId && filters.plantaId !== 'ALL' && filters.plantaId !== 'TODAS') {
      if (String(rec.id_planta || '') !== filters.plantaId) return false;
    }

    if (subtreeIds) {
      if (!rec.org_node_id || !subtreeIds.has(rec.org_node_id)) return false;
    }

    if (filters.areaId && filters.areaId !== 'ALL' && filters.areaId !== 'TODAS') {
      const areaMatch =
        String(rec.id_area || '') === filters.areaId ||
        String(rec.area_nombre || '') === filters.areaId;
      if (!areaMatch) return false;
    }

    if (filters.estado && filters.estado !== 'ALL' && filters.estado !== 'TODOS') {
      if (String(rec.estado || '').toUpperCase() !== filters.estado.toUpperCase()) return false;
    }

    if (filters.turno && filters.turno !== 'ALL' && filters.turno !== 'TODOS') {
      if (String(rec.turno || '').toUpperCase() !== filters.turno.toUpperCase()) return false;
    }

    if (filters.disciplina && filters.disciplina !== 'ALL' && filters.disciplina !== 'TODAS') {
      if (String(rec.disciplina || '').toUpperCase() !== filters.disciplina.toUpperCase()) return false;
    }

    if (filters.extraFacet && filters.extraFacet !== 'ALL' && filters.extraFacet !== 'TODOS') {
      if (String(rec.extraValue || '').toUpperCase() !== filters.extraFacet.toUpperCase()) return false;
    }

    if (q) {
      const haystack = (rec.searchTokens || [])
        .map((t) => String(t ?? '').toLowerCase())
        .join(' ');
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export function countActiveUnifiedFilters(filters: UnifiedOperationalFilters): number {
  const keys: Array<keyof UnifiedOperationalFilters> = [
    'plantaId',
    'orgNodeId',
    'areaId',
    'estado',
    'turno',
    'disciplina',
    'extraFacet',
  ];
  return (
    keys.filter((k) => {
      const val = String(filters[k] || 'ALL');
      return val !== 'ALL' && val !== 'TODOS' && val !== 'TODAS' && val !== '';
    }).length + (filters.query?.trim() ? 1 : 0)
  );
}
