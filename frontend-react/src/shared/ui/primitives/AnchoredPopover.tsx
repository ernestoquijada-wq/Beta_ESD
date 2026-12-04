import React, { useEffect, useId, useRef, useState } from 'react';

export interface AnchoredPopoverProps {
  renderTrigger: (props: {
    onClick: (ev?: React.MouseEvent) => void;
    'aria-expanded': boolean;
    'aria-controls': string;
    style: React.CSSProperties;
  }) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  className?: string;
}

/**
 * Menú contextual nativo en Top Layer via Popover API (`popover="auto"`)
 * y CSS Anchor Positioning (`anchor-name` / `position-anchor`), sin z-index hacks.
 * Incluye fallback automático con position fixed si el navegador carece de Anchor Positioning.
 */
export const AnchoredPopover: React.FC<AnchoredPopoverProps> = ({
  renderTrigger,
  children,
  className = '',
}) => {
  const rawId = useId();
  const safeId = `mwg-pop-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const anchorName = `--anchor-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom');

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;

    el.setAttribute('popover', 'auto');

    const handleToggle = (e: Event) => {
      const toggleEvent = e as Event & { newState?: 'open' | 'closed' };
      if (toggleEvent.newState) {
        setIsOpen(toggleEvent.newState === 'open');
      } else {
        setIsOpen(el.matches(':popover-open'));
      }
    };

    el.addEventListener('toggle', handleToggle);
    return () => el.removeEventListener('toggle', handleToggle);
  }, []);

  const toggle = (ev?: React.MouseEvent) => {
    const el = popoverRef.current as (HTMLDivElement & {
      togglePopover?: () => void;
    }) | null;
    if (!el) return;

    if (typeof window !== 'undefined' && ev?.currentTarget instanceof HTMLElement) {
      const rect = ev.currentTarget.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setPlacement(spaceBelow < 360 && spaceAbove > spaceBelow ? 'top' : 'bottom');
    }

    if (typeof el.togglePopover === 'function') {
      el.togglePopover();
    } else {
      setIsOpen((prev) => !prev);
    }
  };

  const close = () => {
    const el = popoverRef.current as (HTMLDivElement & {
      hidePopover?: () => void;
    }) | null;
    if (!el) return;

    if (typeof el.hidePopover === 'function') {
      try {
        el.hidePopover();
      } catch {
        setIsOpen(false);
      }
    } else {
      setIsOpen(false);
    }
  };

  return (
    <>
      {renderTrigger({
        onClick: toggle,
        'aria-expanded': isOpen,
        'aria-controls': safeId,
        style: { anchorName } as React.CSSProperties,
      })}

      <div
        ref={popoverRef}
        id={safeId}
        data-anchored="true"
        data-placement={placement}
        style={{ positionAnchor: anchorName } as React.CSSProperties}
        className={`mwg-popover ${className}`.trim()}
      >
        {children(close)}
      </div>
    </>
  );
};
