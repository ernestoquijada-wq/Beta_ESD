import type {
  EsdAssetCategory,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';

export interface CadZoneItem {
  id_area: string;
  nombre_area: string;
  normativa?: string;
  icono_categoria?: EsdAssetCategory;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

const ZONE_PALETTE = ['#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#3b82f6', '#14b8a6'];

export const DEFAULT_CAD_ZONES: CadZoneItem[] = buildResponsiveZoneGrid([
  {
    id_area: 'AREA-SMT-01',
    nombre_area: 'ZONA EPA A · LÍNEAS SMT / ENSAMBLE',
    normativa: 'ANSI/ESD S20.20 Protected Area',
    color: '#06b6d4',
  },
  {
    id_area: 'AREA-ENS-02',
    nombre_area: 'ZONA EPA B · INSPECCIÓN & RETRABAJO',
    normativa: 'Ground Integrity Monitored',
    color: '#10b981',
  },
  {
    id_area: 'AREA-ALM-03',
    nombre_area: 'ZONA EPA C · EMPAQUE & LOGÍSTICA',
    normativa: 'Wrist/Footwear Audit Zone',
    color: '#f59e0b',
  },
]);

/**
 * Mantiene cualquier zona estrictamente dentro del lienzo [2..98]% x [4..96]%
 * para evitar desbordamiento visual en CAD 2D y CAD 3D.
 */
export function clampZoneBounds(zone: CadZoneItem): CadZoneItem {
  const safeW = Number(Math.min(94, Math.max(12, Number(zone.w) || 24)).toFixed(1));
  const safeH = Number(Math.min(90, Math.max(16, Number(zone.h) || 38)).toFixed(1));
  const maxX = Number((98 - safeW).toFixed(1));
  const maxY = Number((96 - safeH).toFixed(1));
  const safeX = Number(Math.min(maxX, Math.max(2, Number(zone.x) || 2)).toFixed(1));
  const safeY = Number(Math.min(maxY, Math.max(4, Number(zone.y) || 4)).toFixed(1));
  return {
    ...zone,
    x: safeX,
    y: safeY,
    w: safeW,
    h: safeH,
  };
}

/**
 * Calcula una retícula proporcional responsiva (cols x rows) para N zonas
 * garantizando que todas quepan dentro de [2.5..97.5]% x [5..95]% sin solaparse
 * ni desbordarse horizontalmente.
 */
export function buildResponsiveZoneGrid(
  items: Array<{
    id_area: string;
    nombre_area: string;
    normativa?: string;
    color?: string;
  }>
): CadZoneItem[] {
  const count = items.length;
  if (count === 0) return [];

  const cols = count === 1 ? 1 : count === 2 ? 2 : count === 3 ? 3 : count === 4 ? 2 : count <= 9 ? 3 : 4;
  const rows = Math.ceil(count / cols);

  const padX = 2.5;
  const padY = 5;
  const gapX = count > 3 ? 1.8 : 2.2;
  const gapY = rows > 1 ? 3.5 : 0;

  const usableW = 100 - padX * 2;
  const usableH = 100 - padY * 2;
  const rowH = Number(((usableH - gapY * (rows - 1)) / rows).toFixed(1));

  return items.map((item, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const isLastRow = row === rows - 1;
    const itemsInRow = isLastRow ? count - row * cols : cols;
    const cellW = Number(((usableW - gapX * (itemsInRow - 1)) / itemsInRow).toFixed(1));
    const x = Number((padX + col * (cellW + gapX)).toFixed(1));
    const y = Number((padY + row * (rowH + gapY)).toFixed(1));

    return clampZoneBounds({
      id_area: item.id_area || `ZONE-${idx + 1}`,
      nombre_area: item.nombre_area || `ZONA EPA ${String.fromCharCode(65 + (idx % 26))}`,
      normativa: item.normativa || 'ANSI/ESD S20.20 Protected Area',
      x,
      y,
      w: cellW,
      h: rowH,
      color: item.color || ZONE_PALETTE[idx % ZONE_PALETTE.length],
    });
  });
}

/**
 * Sincroniza el layout CAD con las áreas reales de la planta (`Cat_Areas`):
 * - Si hay áreas nuevas que no existen en `config_mapa.zones`, las integra automáticamente
 *   y recalcula una grilla proporcional limpia.
 * - Si alguna zona guardada excede el lienzo (`x + w > 98.5` o `y + h > 96.5`), la normaliza
 *   automáticamente para eliminar cualquier desbordamiento.
 */
export function resolveResponsiveZonesForPlant(
  plant: WorkspacePlantCatalogItem | undefined,
  plantAreas: WorkspaceAreaCatalogItem[]
): CadZoneItem[] {
  const cfgZones = plant?.config_mapa?.zones;
  const layoutMode = plant?.config_mapa?.layout_mode;

  if (Array.isArray(cfgZones) && cfgZones.length > 0) {
    const mapped: CadZoneItem[] = cfgZones.map((z, i) => ({
      id_area: z.id_area || `ZONE-${i + 1}`,
      nombre_area: z.nombre_area || `ZONA EPA ${i + 1}`,
      normativa: z.normativa || 'ANSI/ESD S20.20 Protected Area',
      x: Number(z.x ?? 4),
      y: Number(z.y ?? 6),
      w: Number(z.w ?? 28),
      h: Number(z.h ?? 80),
      color: z.color || ZONE_PALETTE[i % ZONE_PALETTE.length],
    }));

    const existingIds = new Set(mapped.map((z) => z.id_area));
    const missingAreas = plantAreas.filter((ar) => !existingIds.has(ar.id_area));
    const hasOverflow = mapped.some((z) => z.x + z.w > 98.5 || z.y + z.h > 96.5 || z.x < 1 || z.y < 2);

    if (missingAreas.length > 0 || hasOverflow || layoutMode === 'AUTO_GRID') {
      const combined = [
        ...mapped,
        ...missingAreas.map((ar, offset) => ({
          id_area: ar.id_area,
          nombre_area: `ZONA EPA ${String.fromCharCode(65 + ((mapped.length + offset) % 26))} · ${ar.nombre_area.toUpperCase()}`,
          normativa: 'ANSI/ESD S20.20 Protected Area',
          color: ar.color_etiqueta || ZONE_PALETTE[(mapped.length + offset) % ZONE_PALETTE.length],
        })),
      ];
      return buildResponsiveZoneGrid(combined);
    }

    return mapped.map(clampZoneBounds);
  }

  if (plantAreas.length > 0) {
    return buildResponsiveZoneGrid(
      plantAreas.map((ar, i) => ({
        id_area: ar.id_area,
        nombre_area: `ZONA EPA ${String.fromCharCode(65 + (i % 26))} · ${ar.nombre_area.toUpperCase()}`,
        normativa: 'ANSI/ESD S20.20 Protected Area',
        color: ar.color_etiqueta || ZONE_PALETTE[i % ZONE_PALETTE.length],
      }))
    );
  }

  return DEFAULT_CAD_ZONES;
}
