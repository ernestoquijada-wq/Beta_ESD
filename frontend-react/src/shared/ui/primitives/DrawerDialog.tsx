import React, { useEffect, useId, useRef } from 'react';
import { BrandIcon } from './BrandIcon';

export interface DrawerDialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  headerActions?: React.ReactNode;
  subheader?: React.ReactNode;
  footer?: React.ReactNode;
  widthClassName?: string;
  children: React.ReactNode;
}

/**
 * Top-Layer Off-Canvas Drawer nativo basado en <dialog>.showModal().
 * - Maneja tecla Esc y foco nativo sin librerías externas ni guerras de z-index.
 * - Transiciones 60FPS con @starting-style + transition-behavior: allow-discrete + translate3d.
 */
export const DrawerDialog: React.FC<DrawerDialogProps> = ({
  open,
  onClose,
  title,
  subtitle,
  headerActions,
  subheader,
  footer,
  widthClassName = 'max-w-2xl',
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      className={`mwg-dialog-drawer ${widthClassName}`}
    >
      <header className="px-6 py-4 border-b border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] flex items-start justify-between gap-4 shrink-0">
        <div className="min-w-0">
          <h3
            id={titleId}
            className="text-base font-bold text-[var(--token-text-primary)] tracking-tight truncate"
          >
            {title}
          </h3>
          {subtitle && (
            <div className="text-xs text-[var(--token-text-muted)] mt-0.5">{subtitle}</div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {headerActions}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel"
            className="w-8 h-8 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)] text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)] hover:bg-[var(--token-surface-subtle)] inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[var(--token-border-focus)]"
          >
            <BrandIcon name="x" size={14} />
          </button>
        </div>
      </header>

      {subheader && (
        <div className="px-6 py-3 border-b border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] shrink-0">
          {subheader}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-6 bg-[var(--token-surface-canvas)]">{children}</div>

      {footer && (
        <footer className="px-6 py-3.5 border-t border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] shrink-0">
          {footer}
        </footer>
      )}
    </dialog>
  );
};
