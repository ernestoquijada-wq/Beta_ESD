import React from 'react';
import { BrandIcon } from './BrandIcon';

export interface ModuleCollectionHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  statusDotColor?: string;
  countLabel?: React.ReactNode;
  filterChip?: React.ReactNode;
  disclosureTrigger?: React.ReactNode;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  actions?: React.ReactNode;
  viewToggle?: React.ReactNode;
  className?: string;
}

/**
 * Barra unificada de colección para Dashboard, Inventario, Calidad, CAPA y Admin.
 * Reemplaza cabeceras duplicadas e inputs con position:absolute frágil usando CSS Grid `.mwg-input-grid`.
 */
export const ModuleCollectionHeader: React.FC<ModuleCollectionHeaderProps> = ({
  title,
  subtitle,
  statusDotColor = 'bg-emerald-500',
  countLabel,
  filterChip,
  disclosureTrigger,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Buscar...',
  actions,
  viewToggle,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--token-border-subtle)] ${className}`.trim()}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotColor}`} />
          <h2 className="text-sm font-bold text-[var(--token-text-primary)] tracking-tight">
            {title}
          </h2>
          {countLabel !== undefined && (
            <span className="px-2 py-0.5 rounded-[var(--token-radius-md)] text-xs font-semibold bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] tabular-nums">
              {countLabel}
            </span>
          )}
          {filterChip}
          {disclosureTrigger}
        </div>
        {subtitle && (
          <p className="text-xs text-[var(--token-text-muted)] mt-0.5">{subtitle}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
        {onSearchChange !== undefined && (
          <label className="mwg-input-grid w-full sm:w-64">
            <BrandIcon name="search" size={13} className="text-[var(--token-text-muted)]" />
            <input
              type="text"
              value={searchValue ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
            />
            {searchValue ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Limpiar búsqueda"
                className="text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)] p-0.5 rounded"
              >
                <BrandIcon name="x" size={12} />
              </button>
            ) : null}
          </label>
        )}
        {actions}
        {viewToggle}
      </div>
    </div>
  );
};
