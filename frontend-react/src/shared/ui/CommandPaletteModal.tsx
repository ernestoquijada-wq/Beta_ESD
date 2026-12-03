import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BrandIcon } from './primitives/BrandIcon';

export type CommandPaletteCategory =
  | 'MODULO'
  | 'ESTACION'
  | 'TICKET_CAPA'
  | 'SOP'
  | 'ACCION';

export interface CommandPaletteItem {
  id: string;
  label: string;
  subtitle?: string;
  category: CommandPaletteCategory;
  iconName?: string;
  keywords?: string;
  badge?: string;
  onSelect: () => void;
}

const CATEGORY_LABELS: Record<CommandPaletteCategory, string> = {
  MODULO: 'Módulos y Navegación',
  ESTACION: 'Estaciones y Activos',
  TICKET_CAPA: 'Tickets CAPA Abiertos',
  SOP: 'Procesos y SOPs',
  ACCION: 'Acciones Rápidas',
};

const CATEGORY_ORDER: CommandPaletteCategory[] = [
  'MODULO',
  'ESTACION',
  'TICKET_CAPA',
  'SOP',
  'ACCION',
];

/**
 * ============================================================================
 * ⌨️ COMMAND PALETTE GLOBAL (`Ctrl+K` / `Cmd+K`) — INDUSTRIAL PRECISION UI
 * ============================================================================
 * Permite saltar en 2 teclas a cualquier estación, ticket CAPA, SOP o módulo
 * sin abandonar el teclado. Soporta ↑ / ↓ / Enter / Escape.
 */
export const CommandPaletteModal: React.FC<{
  open: boolean;
  onClose: () => void;
  items: readonly CommandPaletteItem[];
}> = ({ open, onClose, items }) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 18);
    return items
      .filter((it) => {
        const hay = `${it.label} ${it.subtitle || ''} ${it.keywords || ''} ${it.badge || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 24);
  }, [items, query]);

  const grouped = useMemo(() => {
    const groups: Array<{ category: CommandPaletteCategory; label: string; items: CommandPaletteItem[] }> = [];
    for (const cat of CATEGORY_ORDER) {
      const catItems = filtered.filter((i) => i.category === cat);
      if (catItems.length > 0) {
        groups.push({ category: cat, label: CATEGORY_LABELS[cat], items: catItems });
      }
    }
    return groups;
  }, [filtered]);

  const flatOrdered = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      } else if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        setActiveIndex((prev) => (flatOrdered.length > 0 ? (prev + 1) % flatOrdered.length : 0));
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        setActiveIndex((prev) =>
          flatOrdered.length > 0 ? (prev - 1 + flatOrdered.length) % flatOrdered.length : 0
        );
      } else if (ev.key === 'Enter' && flatOrdered[activeIndex]) {
        ev.preventDefault();
        flatOrdered[activeIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, flatOrdered, activeIndex, onClose]);

  if (!open) return null;

  let runningIndex = -1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Buscador global de la plataforma"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[120] bg-slate-950/45 backdrop-blur-[2px] flex items-start justify-center pt-[10vh] px-4"
    >
      <div
        className="w-full max-w-[640px] bg-[var(--token-surface-elevated)] border border-[var(--token-border-strong)] rounded-[var(--token-radius-xl)] overflow-hidden"
        style={{ boxShadow: 'var(--token-shadow-modal)' }}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--token-border-subtle)]">
          <BrandIcon name="search" size={16} className="text-[var(--token-text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ir a módulo, estación (ESD-0001), ticket CAPA o SOP..."
            className="flex-1 bg-transparent text-sm text-[var(--token-text-primary)] placeholder:text-[var(--token-text-muted)] outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] font-mono text-[11px] text-[var(--token-text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2 space-y-2">
          {flatOrdered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--token-text-muted)]">
              No se encontraron coincidencias para &quot;{query}&quot;.
            </div>
          ) : (
            grouped.map((grp) => (
              <div key={grp.category} className="space-y-0.5">
                <div className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--token-text-muted)]">
                  {grp.label}
                </div>
                {grp.items.map((item) => {
                  runningIndex += 1;
                  const idx = runningIndex;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        item.onSelect();
                        onClose();
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition cursor-pointer ${
                        isHighlighted
                          ? 'bg-[var(--token-surface-active)] text-[var(--token-brand-primary)]'
                          : 'text-[var(--token-text-primary)] hover:bg-[var(--token-surface-subtle)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <BrandIcon name={item.iconName || 'activity'} size={15} duotone badged />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{item.label}</div>
                          {item.subtitle && (
                            <div className="text-[11px] text-[var(--token-text-muted)] truncate">
                              {item.subtitle}
                            </div>
                          )}
                        </div>
                      </div>
                      {item.badge && (
                        <span className="px-2 py-0.5 rounded-md border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] font-mono text-[11px] font-semibold text-[var(--token-text-secondary)] shrink-0">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2 bg-[var(--token-surface-canvas)] border-t border-[var(--token-border-subtle)] flex items-center justify-between text-[11px] text-[var(--token-text-muted)]">
          <span>Usa ↑ ↓ para navegar · Enter para abrir</span>
          <span className="font-mono">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
