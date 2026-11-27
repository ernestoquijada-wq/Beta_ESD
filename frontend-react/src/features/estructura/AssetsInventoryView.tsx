import React, { useMemo, useState } from 'react';
import {
  ActiveFilterChip,
  BrandIcon,
  Card,
  DisclosureSection,
  DisclosureTrigger,
  KpiGrid,
  MetricCard,
  ModuleCollectionHeader,
  Switch,
  ViewToggle,
  useKpiFilter,
} from '../../shared/ui/EnterpriseDesignSystem';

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

export const AssetsInventoryView: React.FC<AssetsInventoryViewProps> = ({
  assets,
  onToggleAssetStatus,
  onEditAsset,
}) => {
  const [layout, setLayout] = useState<'list' | 'grid'>('list');
  const [showFilters, setShowFilters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const predicates = useMemo<
    Record<InventoryKpiKey, (a: InventoryAssetItem) => boolean>
  >(
    () => ({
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
    }),
    []
  );

  const { activeFilter, toggleFilter, clearFilter, filteredItems, counts } =
    useKpiFilter<InventoryAssetItem, InventoryKpiKey>(assets, predicates);

  const visibleAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return filteredItems;
    return filteredItems.filter(
      (a) =>
        a.descripcion.toLowerCase().includes(q) ||
        a.id_activo.toLowerCase().includes(q) ||
        a.area_nombre.toLowerCase().includes(q) ||
        a.planta_nombre.toLowerCase().includes(q)
    );
  }, [filteredItems, searchQuery]);

  const hasFilter = activeFilter !== null;

  return (
    <section className="mwg-module-scope space-y-3.5">
      <KpiGrid count={5}>
        <MetricCard
          label="Operativas"
          value={counts.ACTIVOS}
          subtitle="Habilitadas para Kiosco"
          icon="fa-microchip"
          statusColor="emerald"
          active={activeFilter === 'ACTIVOS'}
          dimmed={hasFilter && activeFilter !== 'ACTIVOS'}
          onClick={() => toggleFilter('ACTIVOS')}
        />
        <MetricCard
          label="Con Protocolo"
          value={counts.CON_PROTOCOLO}
          subtitle="Checklist S20.20 asignado"
          icon="fa-clipboard-check"
          statusColor="blue"
          active={activeFilter === 'CON_PROTOCOLO'}
          dimmed={hasFilter && activeFilter !== 'CON_PROTOCOLO'}
          onClick={() => toggleFilter('CON_PROTOCOLO')}
        />
        <MetricCard
          label="Sin Protocolo"
          value={counts.SIN_PROTOCOLO}
          subtitle="Requieren vincular checklist"
          icon="fa-triangle-exclamation"
          statusColor="amber"
          active={activeFilter === 'SIN_PROTOCOLO'}
          dimmed={hasFilter && activeFilter !== 'SIN_PROTOCOLO'}
          onClick={() => toggleFilter('SIN_PROTOCOLO')}
        />
        <MetricCard
          label="Sin Plano CAD"
          value={counts.SIN_CAD}
          subtitle="Pendientes de ubicar X/Y"
          icon="fa-location-crosshairs"
          statusColor="amber"
          active={activeFilter === 'SIN_CAD'}
          dimmed={hasFilter && activeFilter !== 'SIN_CAD'}
          onClick={() => toggleFilter('SIN_CAD')}
        />
        <MetricCard
          label="En Baja"
          value={counts.BAJA}
          subtitle="Pausadas temporalmente"
          icon="fa-ban"
          statusColor="rose"
          active={activeFilter === 'BAJA'}
          dimmed={hasFilter && activeFilter !== 'BAJA'}
          onClick={() => toggleFilter('BAJA')}
        />
      </KpiGrid>

      <ModuleCollectionHeader
        title={
          activeFilter
            ? INV_KPI_LABELS[activeFilter]
            : 'Catálogo de Estaciones y Equipos ESD'
        }
        statusDotColor={hasFilter ? 'bg-[var(--token-brand-primary)]' : 'bg-emerald-500'}
        countLabel={`${visibleAssets.length} de ${assets.length}`}
        filterChip={
          <ActiveFilterChip
            label={activeFilter ? INV_KPI_LABELS[activeFilter] : null}
            onClear={clearFilter}
          />
        }
        disclosureTrigger={
          <DisclosureTrigger
            expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
            label="Filtros"
            title="Mostrar u ocultar filtros en cascada"
          />
        }
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Buscar estación, ID, área..."
        viewToggle={<ViewToggle mode={layout} onChange={setLayout} />}
      />

      <DisclosureSection expanded={showFilters}>
        <Card className="p-3.5 text-xs text-[var(--token-text-secondary)]">
          Filtros en cascada por Planta, Área EPA y Protocolo Normativo ANSI/ESD S20.20.
        </Card>
      </DisclosureSection>

      {/* Zero Redundancy UI + Stretched Native Button Trigger (sin controles interactivos anidados) */}
      {layout === 'grid' ? (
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
      )}
    </section>
  );
};
