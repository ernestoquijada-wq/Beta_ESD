import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  filterSelectOptions,
  findFirstEnabledOptionIndex,
  moveActiveOptionIndex,
  type SearchableOptionLike,
} from './enterpriseSelectHelpers';

export type EnterpriseSelectBadgeTone = 'emerald' | 'amber' | 'rose' | 'blue' | 'slate';

export interface EnterpriseSelectOption extends SearchableOptionLike {
  icon?: React.ReactNode;
  badgeTone?: EnterpriseSelectBadgeTone;
}

export interface EnterpriseSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: readonly EnterpriseSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  searchable?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  required?: boolean;
  size?: 'xs' | 'sm' | 'md';
  tone?: 'light' | 'dark';
  className?: string;
  dropdownClassName?: string;
  ariaLabel?: string;
  id?: string;
}

const BADGE_TONE_CLASSES: Record<EnterpriseSelectBadgeTone, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'px-2 py-1 text-[11px] min-h-[28px] rounded-md',
  sm: 'px-2.5 py-1.5 text-xs min-h-[34px] rounded-lg',
  md: 'px-3 py-2 text-sm min-h-[40px] rounded-xl',
};

/**
 * Selector Enterprise unificado (<EnterpriseSelect /> / <SearchableCombobox />).
 * Reemplaza <select> nativos con búsqueda instantánea, íconos vectoriales,
 * badges de estado, metadatos secundarios, navegación por teclado (WAI-ARIA)
 * y tokens del Design System.
 */
export const EnterpriseSelect: React.FC<EnterpriseSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Seleccionar...',
  searchPlaceholder = 'Buscar opción...',
  emptyText = 'Sin coincidencias',
  searchable,
  clearable = false,
  disabled = false,
  size = 'sm',
  tone = 'light',
  className = '',
  dropdownClassName = '',
  ariaLabel,
  id,
}) => {
  const autoId = useId();
  const listboxId = `${id || autoId}-listbox`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [openUpward, setOpenUpward] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showSearch = searchable ?? options.length >= 5;
  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );
  const filteredOptions = useMemo(
    () => (showSearch ? filterSelectOptions(options, query) : [...options]),
    [options, query, showSearch]
  );

  // Cierre al hacer clic fuera
  useEffect(() => {
    if (!open) return;
    const handleOutside = (ev: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  // Al abrir: decidir dirección (arriba/abajo), enfocar buscador e inicializar índice activo
  useEffect(() => {
    if (!open) return;
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUpward(spaceBelow < 260 && rect.top > spaceBelow);
    }
    setActiveIndex(findFirstEnabledOptionIndex(filteredOptions, value));
    if (showSearch) {
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  }, [open]);

  // Ajustar índice activo al cambiar el filtro de búsqueda
  useEffect(() => {
    if (open) {
      setActiveIndex(findFirstEnabledOptionIndex(filteredOptions, value));
    }
  }, [query, filteredOptions.length]);

  const handleSelect = (opt: EnterpriseSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQuery('');
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => moveActiveOptionIndex(filteredOptions, prev, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => moveActiveOptionIndex(filteredOptions, prev, -1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(findFirstEnabledOptionIndex(filteredOptions));
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = filteredOptions.length - 1; i >= 0; i--) {
        if (!filteredOptions[i].disabled) {
          setActiveIndex(i);
          break;
        }
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredOptions[activeIndex];
      if (target && !target.disabled) {
        handleSelect(target);
      }
    } else if (e.key === 'Tab') {
      setOpen(false);
      setQuery('');
    }
  };

  const isDark = tone === 'dark';
  const triggerToneClass = isDark
    ? 'bg-slate-800 border-slate-700 text-slate-100 hover:border-slate-500'
    : 'bg-[var(--token-surface-card,#ffffff)] border-[var(--token-border-subtle,#cbd5e1)] text-[var(--token-text-primary,#0f172a)] hover:border-slate-400';

  return (
    <div
      ref={rootRef}
      className={`relative inline-block w-full ${className}`}
      onKeyDown={handleKeyDown}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 border font-medium transition-colors text-left focus:outline-none focus:ring-2 focus:ring-[var(--token-brand-primary,#1d4ed8)]/30 focus:border-[var(--token-brand-primary,#1d4ed8)] disabled:opacity-50 disabled:cursor-not-allowed ${SIZE_CLASSES[size]} ${triggerToneClass}`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {selectedOption?.icon && <span className="shrink-0 flex items-center">{selectedOption.icon}</span>}
          <span className={`truncate ${selectedOption ? '' : 'text-slate-400'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                BADGE_TONE_CLASSES[selectedOption.badgeTone || 'slate']
              }`}
            >
              {selectedOption.badge}
            </span>
          )}
        </span>

        <span className="flex items-center gap-1 shrink-0">
          {clearable && value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Limpiar selección"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="px-1 rounded hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 text-xs"
            >
              ✕
            </span>
          )}
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`transition-transform duration-150 ${isDark ? 'text-slate-400' : 'text-slate-500'} ${
              open ? 'rotate-180' : ''
            }`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>

      {open && (
        <div
          className={`absolute left-0 right-0 z-50 min-w-[210px] rounded-xl border shadow-xl overflow-hidden ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } ${
            isDark
              ? 'bg-slate-900 border-slate-700 text-slate-100'
              : 'bg-white border-slate-200 text-slate-900'
          } ${dropdownClassName}`}
        >
          {showSearch && (
            <div className={`p-2 border-b ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
              <div className="relative flex items-center">
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  className="absolute left-2.5 text-slate-400 pointer-events-none"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className={`w-full pl-8 pr-2.5 py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-[var(--token-brand-primary,#1d4ed8)]/30 ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-400'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>
            </div>
          )}

          <ul
            id={listboxId}
            role="listbox"
            className="max-h-60 overflow-y-auto py-1 divide-y divide-transparent"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-3 text-center text-xs text-slate-400">{emptyText}</li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={`${opt.value}-${idx}`}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={opt.disabled}
                    onMouseEnter={() => !opt.disabled && setActiveIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(opt);
                    }}
                    className={`px-3 py-2 flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                      opt.disabled
                        ? 'opacity-45 cursor-not-allowed'
                        : isSelected
                          ? isDark
                            ? 'bg-blue-900/50 text-blue-100'
                            : 'bg-blue-50/90 text-blue-950'
                          : isActive
                            ? isDark
                              ? 'bg-slate-800'
                              : 'bg-slate-100/90'
                            : ''
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      {opt.icon && <span className="mt-0.5 shrink-0">{opt.icon}</span>}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`text-xs ${isSelected ? 'font-bold' : 'font-medium'} truncate`}>
                            {opt.label}
                          </span>
                          {opt.badge && (
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                BADGE_TONE_CLASSES[opt.badgeTone || 'slate']
                              }`}
                            >
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        {(opt.description || opt.meta) && (
                          <p className={`text-[11px] truncate mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {opt.description || opt.meta}
                          </p>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="shrink-0 mt-0.5 text-[var(--token-brand-primary,#1d4ed8)]"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};

export const SearchableCombobox = EnterpriseSelect;
