import React from 'react';
import { BrandIcon, Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import {
  ModuleCollectionScaffold,
  type KpiCardDescriptor,
} from '../../shared/ui/ModuleCollectionScaffold';

export interface InventoryAssetItem {
  id_activo: string;
  descripcion: string;
  area_nombre: string;
  planta_nombre: string;
  protocolo_nombre: string;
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
  onToggleAssetStatus: (assetId: string, nextActive: boolean) => void;
  onEditAsset: (asset: InventoryAssetItem) => void;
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
];

export const AssetsInventoryView: React.FC<AssetsInventoryViewProps> = ({
  assets,
  onToggleAssetStatus,
  onEditAsset,
}) => (
  <ModuleCollectionScaffold
    items={assets}
    predicates={INV_PREDICATES}
    kpiCards={INV_KPI_CARDS}
    kpiLabels={INV_KPI_LABELS}
    defaultTitle="Catálogo de Estaciones y Equipos ESD"
    defaultStatusDotColor="bg-emerald-500"
    disclosureTitle="Mostrar u ocultar filtros en cascada"
    searchPlaceholder="Buscar estación, ID, área..."
    getSearchableFields={getAssetSearchFields}
    renderDisclosureContent={() => (
      <Card className="p-3.5 text-xs text-[var(--token-text-secondary)]">
        Filtros en cascada por Planta, Área EPA y Protocolo Normativo ANSI/ESD S20.20.
      </Card>
    )}
    renderContent={({ visibleItems: visibleAssets, layout }) =>
      layout === 'grid' ? (
        <div className="mwg-subgrid-cards">
          {visibleAssets.map((asset) => {
            const isActive = asset.estado === 'ACTIVO';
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
                    onClick={() => onEditAsset(asset)}
                    className="mwg-stretched-trigger min-w-0 flex-1"
                  >
                    <h3
                      className={`text-sm font-semibold truncate group-hover:text-[var(--token-brand-primary)] ${
                        isActive
                          ? 'text-[var(--token-text-primary)]'
                          : 'text-[var(--token-text-muted)]'
                      }`}
                    >
                      {asset.descripcion}
                    </h3>
                  </button>
                  <span className="px-2 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs font-semibold shrink-0 tabular-nums">
                    {asset.id_activo}
                  </span>
                </div>

                <p className="text-xs text-[var(--token-text-muted)] truncate">
                  {asset.area_nombre} · {asset.planta_nombre} · {asset.protocolo_nombre}
                </p>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--token-border-subtle)]">
                  <span className="text-xs font-medium text-[var(--token-text-secondary)]">
                    {isActive ? 'Operativa' : 'En baja'}
                  </span>
                  <div className="flex items-center gap-2 mwg-interactive-sibling">
                    <Switch
                      checked={isActive}
                      onChange={(next) =>
                        onToggleAssetStatus(asset.id_activo, next)
                      }
                      title={
                        isActive ? 'Pausar estación (Baja)' : 'Activar estación'
                      }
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
          {visibleAssets.map((asset) => {
            const isActive = asset.estado === 'ACTIVO';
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
                  onClick={() => onEditAsset(asset)}
                  className="mwg-stretched-trigger flex items-center gap-3 min-w-0 flex-1"
                >
                  <div className="w-10 h-8 rounded-[var(--token-radius-md)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] flex items-center justify-center shrink-0 font-mono text-xs font-bold px-2 tabular-nums">
                    {asset.id_activo}
                  </div>
                  <div className="min-w-0">
                    <h3
                      className={`text-sm font-semibold truncate group-hover:text-[var(--token-brand-primary)] ${
                        isActive
                          ? 'text-[var(--token-text-primary)]'
                          : 'text-[var(--token-text-muted)]'
                      }`}
                    >
                      {asset.descripcion}
                    </h3>
                    <p className="text-xs text-[var(--token-text-muted)] truncate mt-0.5">
                      {asset.area_nombre} · {asset.planta_nombre} ·{' '}
                      {asset.protocolo_nombre}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-3 shrink-0 mwg-interactive-sibling">
                  <Switch
                    checked={isActive}
                    onChange={(next) =>
                      onToggleAssetStatus(asset.id_activo, next)
                    }
                    title={
                      isActive ? 'Pausar estación (Baja)' : 'Activar estación'
                    }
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
      )
    }
  />
);
