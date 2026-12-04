import React, { useState, useMemo, useCallback } from 'react';
import '../styles/tokens.css';
import { BrandIcon } from './primitives/BrandIcon';
import { DrawerDialog } from './primitives/DrawerDialog';
import { AnchoredPopover } from './primitives/AnchoredPopover';
import { DisclosureSection } from './primitives/DisclosureSection';
import { ModuleCollectionHeader } from './primitives/ModuleCollectionHeader';
import { EnterpriseAppShell, type BreadcrumbSegment, type EnterpriseNavGroup } from './EnterpriseAppShell';
import { CommandPaletteModal, type CommandPaletteItem } from './CommandPaletteModal';

export {
  BrandIcon,
  DrawerDialog,
  AnchoredPopover,
  DisclosureSection,
  ModuleCollectionHeader,
  EnterpriseAppShell,
  CommandPaletteModal,
  type BreadcrumbSegment,
  type CommandPaletteItem,
  type EnterpriseNavGroup,
};

// ============================================================================
// 1. Hook Maestro: useKpiFilter<T, K> — Filtrado Master-Detail en Cliente (0ms)
// ============================================================================
export interface UseKpiFilterResult<T, K extends string> {
  activeFilter: K | null;
  toggleFilter: (key: K) => void;
  clearFilter: () => void;
  filteredItems: T[];
  counts: Record<K, number>;
}

/**
 * Gestiona el estado interactivo Master-Detail entre la fila superior de
 * Micro-Cards KPI y la tabla inferior sin recargar la página ni disparar
 * peticiones redundantes al servidor.
 */
export function useKpiFilter<T, K extends string>(
  items: T[],
  predicates: Record<K, (item: T) => boolean>,
  initialFilter: K | null = null
): UseKpiFilterResult<T, K> {
  const [activeFilter, setActiveFilter] = useState<K | null>(initialFilter);

  const toggleFilter = useCallback((key: K) => {
    setActiveFilter((prev) => (prev === key ? null : key));
  }, []);

  const clearFilter = useCallback(() => {
    setActiveFilter(null);
  }, []);

  const counts = useMemo(() => {
    const result = {} as Record<K, number>;
    (Object.keys(predicates) as K[]).forEach((key) => {
      const matchFn = predicates[key];
      result[key] = items.filter(matchFn).length;
    });
    return result;
  }, [items, predicates]);

  const filteredItems = useMemo(() => {
    if (!activeFilter || !predicates[activeFilter]) {
      return items;
    }
    return items.filter(predicates[activeFilter]);
  }, [items, activeFilter, predicates]);

  return {
    activeFilter,
    toggleFilter,
    clearFilter,
    filteredItems,
    counts,
  };
}

// ============================================================================
// 2. <Card />, <KpiGrid /> & <MetricCard /> — High-Density Micro-Cards (@container)
// ============================================================================
export interface CardProps {
  children: React.ReactNode;
  className?: string;
  muted?: boolean;
  onClick?: () => void;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  muted = false,
  onClick,
}) => {
  return (
    <div
      onClick={onClick}
      className={`mwg-card transition-colors ${
        muted ? 'bg-[var(--token-surface-subtle)] opacity-80' : ''
      } ${onClick ? 'cursor-pointer hover:border-[var(--token-border-strong)]' : ''} ${className}`.trim()}
    >
      {children}
    </div>
  );
};

export interface KpiGridProps {
  count?: 4 | 5 | 6 | 7;
  children: React.ReactNode;
  className?: string;
}

export const KpiGrid: React.FC<KpiGridProps> = ({
  count = 4,
  children,
  className = '',
}) => {
  return (
    <div
      role="region"
      aria-label="Indicadores rápidos de filtrado"
      data-cols={count}
      className={`mwg-kpi-grid ${className}`.trim()}
    >
      {children}
    </div>
  );
};

export interface MetricCardProps {
  label: string;
  value: React.ReactNode;
  subtitle?: string;
  icon?: string;
  statusColor?: 'indigo' | 'emerald' | 'rose' | 'orange' | 'amber' | 'blue' | 'gray' | 'slate';
  active?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
}

const TOP_ACCENT_MAP: Record<NonNullable<MetricCardProps['statusColor']>, string> = {
  indigo: 'border-t-[3px] border-t-indigo-600',
  emerald: 'border-t-[3px] border-t-emerald-600',
  rose: 'border-t-[3px] border-t-rose-600',
  orange: 'border-t-[3px] border-t-orange-600',
  amber: 'border-t-[3px] border-t-amber-500',
  blue: 'border-t-[3px] border-t-[#0078d4]',
  gray: 'border-t-[3px] border-t-slate-400',
  slate: 'border-t-[3px] border-t-[#0f4c81]',
};

const VALUE_TONE_MAP: Record<NonNullable<MetricCardProps['statusColor']>, string> = {
  indigo: 'text-indigo-800',
  emerald: 'text-emerald-800',
  rose: 'text-rose-700',
  orange: 'text-orange-700',
  amber: 'text-amber-800',
  blue: 'text-[#0f4c81]',
  gray: 'text-slate-700',
  slate: 'text-slate-800',
};

const ICON_TONE_MAP: Record<NonNullable<MetricCardProps['statusColor']>, string> = {
  indigo: 'bg-indigo-100/90 text-indigo-700 border border-indigo-200/80',
  emerald: 'bg-emerald-100/90 text-emerald-700 border border-emerald-200/80',
  rose: 'bg-rose-100/90 text-rose-700 border border-rose-200/80',
  orange: 'bg-orange-100/90 text-orange-700 border border-orange-200/80',
  amber: 'bg-amber-100/90 text-amber-800 border border-amber-200/80',
  blue: 'bg-sky-100/90 text-[#0078d4] border border-sky-200/80',
  gray: 'bg-slate-200/75 text-slate-600 border border-slate-300/70',
  slate: 'bg-slate-200/80 text-slate-800 border border-slate-300/70',
};

const DEFAULT_ICON_MAP: Record<NonNullable<MetricCardProps['statusColor']>, string> = {
  indigo: 'layers',
  emerald: 'check',
  rose: 'alert',
  orange: 'alert',
  amber: 'clock',
  blue: 'wrench',
  gray: 'layers',
  slate: 'clipboardCheck',
};

/**
 * Micro-Card KPI de Alta Densidad impulsada por CSS Custom Properties (`--token-*`)
 * y Container Queries (`@container module-pane`).
 */
export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  subtitle,
  icon,
  statusColor = 'gray',
  active = false,
  dimmed = false,
  onClick,
}) => {
  const resolvedIcon = icon || DEFAULT_ICON_MAP[statusColor];

  return (
    <button
      type="button"
      aria-pressed={active}
      data-tone={statusColor}
      data-active={active ? 'true' : 'false'}
      data-dimmed={!active && dimmed ? 'true' : 'false'}
      onClick={onClick}
      title={
        active
          ? `Quitar filtro: ${label}`
          : `Filtrar registros por: ${label}`
      }
      className={`mwg-kpi-card ${TOP_ACCENT_MAP[statusColor]}`}
    >
      <div className="flex items-center justify-between gap-2 w-full">
        <div className="flex items-baseline gap-2 min-w-0">
          <span className={`text-xl font-extrabold tabular-nums leading-none ${VALUE_TONE_MAP[statusColor]}`}>
            {value}
          </span>
          <span className="text-xs font-bold text-[var(--token-text-primary)] truncate">
            {label}
          </span>
        </div>

        {active ? (
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-[var(--token-radius-md)] bg-[var(--token-brand-primary)] text-[var(--token-brand-primary-fg)] flex items-center justify-center shrink-0"
          >
            <BrandIcon name="x" size={13} />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className={`w-7 h-7 rounded-[var(--token-radius-md)] flex items-center justify-center shrink-0 ${ICON_TONE_MAP[statusColor]}`}
          >
            <BrandIcon name={resolvedIcon} size={13} />
          </span>
        )}
      </div>

      {subtitle && (
        <span className="text-xs text-[var(--token-text-muted)] truncate mt-1.5 block w-full">
          {subtitle}
        </span>
      )}
    </button>
  );
};

// ============================================================================
// 3. <ActiveFilterChip /> — Indicador Compacto en Cabecera de Tabla
// ============================================================================
export interface ActiveFilterChipProps {
  label: string | null;
  count?: number;
  onClear: () => void;
}

export const ActiveFilterChip: React.FC<ActiveFilterChipProps> = ({
  label,
  count,
  onClear,
}) => {
  if (!label) return null;
  return (
    <button
      type="button"
      onClick={onClear}
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[var(--token-radius-md)] bg-[var(--token-brand-primary)] text-[var(--token-brand-primary-fg)] hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--token-border-focus)]"
      title="Restablecer vista completa"
    >
      <span>
        {label}
        {count !== undefined ? ` (${count})` : ''}
      </span>
      <BrandIcon name="x" size={12} />
    </button>
  );
};

// ============================================================================
// 4. <Switch /> — Minimalist iOS-Style Toggle Switch (GPU translate3d)
// ============================================================================
export interface SwitchProps {
  checked: boolean;
  onChange: (nextValue: boolean) => void;
  disabled?: boolean;
  size?: 'md' | 'sm';
  activeColor?: 'emerald' | 'dark';
  title?: string;
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  size = 'md',
  activeColor = 'emerald',
  title,
}) => {
  const isSm = size === 'sm';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      title={title}
      data-variant={activeColor === 'emerald' ? 'emerald' : 'brand'}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      style={
        isSm
          ? {
              width: '2.125rem',
              height: '1.15rem',
              padding: '0.1rem',
            }
          : undefined
      }
      className={`mwg-switch mwg-interactive-sibling ${
        disabled ? 'opacity-50 cursor-not-allowed' : ''
      }`.trim()}
    >
      <span
        className="mwg-switch-thumb"
        style={
          isSm
            ? {
                width: '0.92rem',
                height: '0.92rem',
                transform: checked ? 'translate3d(0.95rem, 0, 0)' : 'translate3d(0, 0, 0)',
              }
            : undefined
        }
      />
    </button>
  );
};

// ============================================================================
// 5. <ViewToggle /> — Segmented Layout Switcher (Lista vs Cuadrícula)
// ============================================================================
export interface ViewToggleProps {
  mode: 'list' | 'grid';
  onChange: (nextMode: 'list' | 'grid') => void;
}

export const ViewToggle: React.FC<ViewToggleProps> = ({ mode, onChange }) => {
  return (
    <div
      className="inline-flex items-center bg-[var(--token-surface-subtle)] p-0.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)]"
      role="group"
      aria-label="Selector de vista"
    >
      <button
        type="button"
        onClick={() => onChange('list')}
        aria-pressed={mode === 'list'}
        className={`px-2.5 py-1 rounded-[var(--token-radius-sm)] text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
          mode === 'list'
            ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
            : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
        }`}
      >
        <BrandIcon name="list" size={13} />
        <span>Lista</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('grid')}
        aria-pressed={mode === 'grid'}
        className={`px-2.5 py-1 rounded-[var(--token-radius-sm)] text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
          mode === 'grid'
            ? 'bg-[var(--token-surface-card)] text-[var(--token-text-primary)] shadow-xs'
            : 'text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)]'
        }`}
      >
        <BrandIcon name="layoutGrid" size={13} />
        <span>Cuadrícula</span>
      </button>
    </div>
  );
};

// ============================================================================
// 6. <DisclosureTrigger /> & <DisclosurePanel /> — Smooth 60FPS Progressive Disclosure
// ============================================================================
export interface DisclosureTriggerProps {
  expanded: boolean;
  onClick: () => void;
  disabled?: boolean;
  label?: React.ReactNode;
  title?: string;
}

export const DisclosureTrigger: React.FC<DisclosureTriggerProps> = ({
  expanded,
  onClick,
  disabled = false,
  label,
  title = 'Desplegar configuración o detalles secundarios',
}) => {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-expanded={expanded}
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onClick();
      }}
      className={`mwg-interactive-sibling px-2 py-1 rounded-[var(--token-radius-md)] text-xs font-medium transition-colors inline-flex items-center gap-1.5 border ${
        disabled
          ? 'border-transparent text-[var(--token-text-muted)] opacity-45 cursor-not-allowed'
          : expanded
          ? 'bg-[var(--token-surface-subtle)] border-[var(--token-border-strong)] text-[var(--token-text-primary)] cursor-pointer'
          : 'border-transparent text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)] hover:bg-[var(--token-surface-subtle)] cursor-pointer'
      }`}
    >
      <BrandIcon
        name="cog"
        size={13}
        className={`transition-transform duration-200 ${
          expanded ? 'rotate-90 text-[var(--token-text-primary)]' : ''
        }`}
      />
      {label !== undefined && <span className="tabular-nums">{label}</span>}
    </button>
  );
};

export interface DisclosurePanelProps {
  expanded: boolean;
  title?: string;
  children: React.ReactNode;
}

export const DisclosurePanel: React.FC<DisclosurePanelProps> = ({
  expanded,
  title,
  children,
}) => {
  return (
    <DisclosureSection expanded={expanded} className="mwg-interactive-sibling">
      <div className="bg-[var(--token-surface-subtle)] border-t border-[var(--token-border-subtle)] px-4 py-3 sm:pl-14 space-y-2 rounded-b-[var(--token-radius-lg)]">
        {title && (
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--token-text-muted)]">
              {title}
            </span>
          </div>
        )}
        {children}
      </div>
    </DisclosureSection>
  );
};
