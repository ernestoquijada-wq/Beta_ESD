import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ModuleId, PlaneScope } from '../../core/types/domain';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import { CommandPaletteModal, type CommandPaletteItem } from './CommandPaletteModal';
import { BrandIcon } from './primitives/BrandIcon';

export interface WorkspaceSiteOption {
  id: string;
  label: string;
  organization: string;
  shortCode: string;
}

export interface BreadcrumbSegment {
  label: string;
  onClick?: () => void;
}

export interface EnterpriseNavItem {
  id: string;
  moduleId: ModuleId;
  label: string;
  icon: React.ReactNode;
  badgeCount?: number;
  plane?: PlaneScope;
}

export interface EnterpriseNavGroup {
  label: string;
  items: EnterpriseNavItem[];
}

export interface EnterpriseAppShellProps {
  activeNavId: string;
  onSelectNav: (navId: string, moduleId: ModuleId) => void;
  navGroups: EnterpriseNavGroup[];
  sites?: WorkspaceSiteOption[];
  brandTitle?: string;
  brandSubtitle?: string;
  breadcrumbTrail?: BreadcrumbSegment[];
  commandPaletteItems?: CommandPaletteItem[];
  topBarActions?: React.ReactNode;
  onNavigateToCheckout?: () => void;
  onOpenBillingAdmin?: () => void;
  onOpenAdminChat?: () => void;
  children: React.ReactNode;
}

/**
 * ============================================================================
 * 🏛️ ENTERPRISE APP SHELL — DOCKED COLLAPSIBLE SIDEBAR (240px <-> 64px)
 * ============================================================================
 * Estándar Linear / Stripe / Vercel:
 *  - Grid acoplado en escritorio sin backdrop bloqueante (60FPS).
 *  - Drawer off-canvas únicamente en viewport móvil (<768px).
 *  - Control único de colapso en cabecera del sidebar + atajo `[` o `Ctrl+B`.
 *  - Context Switcher superior (Global B2B Control Plane <-> Tenant Plane).
 */
export const EnterpriseAppShell: React.FC<EnterpriseAppShellProps> = ({
  activeNavId,
  onSelectNav,
  navGroups,
  sites = [],
  brandTitle = 'ESD Control',
  brandSubtitle = 'ANSI/ESD S20.20',
  breadcrumbTrail = [],
  commandPaletteItems = [],
  topBarActions,
  onNavigateToCheckout,
  onOpenBillingAdmin,
  onOpenAdminChat,
  children,
}) => {
  const {
    session,
    planeScope,
    activePlaneView,
    activeSiteId,
    switchWorkspaceContext,
    canAccessModule,
    subscriptionStatus,
    isReadOnlyBillingLock,
    canManageBilling,
    workspaceCatalogs,
    isRevalidating,
  } = useEnterpriseContext();

  const resolvedSites = useMemo<WorkspaceSiteOption[]>(() => {
    if (sites.length > 0) return sites;
    const orgLabel = session?.tenant_id || session?.id_cliente || 'Organización';
    return (workspaceCatalogs?.plantas || []).map((pl) => {
      const label = pl.nombre_planta || pl.id_planta;
      const shortCode = label.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'PL';
      return {
        id: pl.id_planta,
        label,
        organization: orgLabel,
        shortCode,
      };
    });
  }, [sites, workspaceCatalogs?.plantas, session?.tenant_id, session?.id_cliente]);

  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);
  const [isSwitcherOpen, setIsSwitcherOpen] = useState<boolean>(false);
  const [isCmdkOpen, setIsCmdkOpen] = useState<boolean>(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        setIsCmdkOpen((prev) => !prev);
      } else if (!isTyping && (ev.key === '[' || (ev.ctrlKey && ev.key.toLowerCase() === 'b'))) {
        ev.preventDefault();
        setIsCollapsed((prev) => !prev);
      } else if (ev.key === 'Escape') {
        setIsSwitcherOpen(false);
        setIsMobileOpen(false);
        setIsCmdkOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onOutsideClick = (ev: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(ev.target as Node)) {
        setIsSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const visibleGroups = useMemo(() => {
    return navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          const itemPlane = item.plane ?? 'TENANT';
          if (itemPlane !== activePlaneView && !(activePlaneView === 'CONTROL' && itemPlane === 'CONTROL')) {
            return false;
          }
          return canAccessModule(item.moduleId, itemPlane);
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [navGroups, activePlaneView, canAccessModule]);

  const activeGroupAndItem = useMemo(() => {
    for (const group of visibleGroups) {
      const found = group.items.find((i) => i.id === activeNavId);
      if (found) return { groupLabel: group.label, item: found };
    }
    return {
      groupLabel: visibleGroups[0]?.label ?? '',
      item: visibleGroups[0]?.items[0] ?? null,
    };
  }, [visibleGroups, activeNavId]);

  const activeItem = activeGroupAndItem.item;

  const builtInNavPaletteItems = useMemo<CommandPaletteItem[]>(() => {
    const list: CommandPaletteItem[] = [];
    for (const grp of visibleGroups) {
      for (const item of grp.items) {
        list.push({
          id: `nav-${item.id}`,
          label: item.label,
          subtitle: grp.label,
          category: 'MODULO',
          iconName: 'layers',
          badge: activePlaneView === 'CONTROL' ? 'Corporativo' : 'Planta',
          onSelect: () => onSelectNav(item.id, item.moduleId),
        });
      }
    }
    return [...commandPaletteItems, ...list];
  }, [visibleGroups, commandPaletteItems, activePlaneView, onSelectNav]);

  const activeSite = useMemo(
    () => resolvedSites.find((s) => s.id === activeSiteId) ?? resolvedSites[0] ?? null,
    [resolvedSites, activeSiteId]
  );

  const initials = useMemo(() => {
    const handle = String(session?.email || 'EQ').split('@')[0];
    const parts = handle.split(/[._-]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return handle.slice(0, 2).toUpperCase();
  }, [session?.email]);

  const displayName = useMemo(() => {
    const handle = String(session?.email || 'usuario@empresa.com').split('@')[0];
    return handle
      .split(/[._-]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }, [session?.email]);

  return (
    <div
      className="mwg-app-shell"
      data-collapsed={isCollapsed ? 'true' : 'false'}
      data-mobile-open={isMobileOpen ? 'true' : 'false'}
    >
      {/* Backdrop off-canvas exclusivamente en móvil (<768px) */}
      {isMobileOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 bg-slate-950/35 backdrop-blur-[1.5px] z-20 md:hidden"
        />
      )}

      {/* Docked Collapsible Sidebar */}
      <aside aria-label="Navegación principal" className="mwg-docked-sidebar select-none">
        {/* Cabecera + Único Botón de Colapso */}
        <div
          className={`h-[52px] px-3 border-b border-[var(--token-border-subtle)] flex items-center shrink-0 ${
            isCollapsed ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          {!isCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-7 h-7 rounded-[var(--token-radius-md)] bg-[var(--token-brand-primary)] flex items-center justify-center shrink-0"
                title="Escudo EPA · Puesta a Tierra ANSI/ESD S20.20"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 2.5L4.5 6v5.5c0 4.9 3.2 9.4 7.5 10.5 4.3-1.1 7.5-5.6 7.5-10.5V6L12 2.5Z"
                    stroke="white"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M12 7v6M8.5 13h7M10 15.5h4M11.2 18h1.6"
                    stroke="var(--token-brand-mark-accent)"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[var(--token-text-primary)] leading-tight truncate">
                  {brandTitle}
                </div>
                <div className="text-[10px] font-semibold text-[var(--token-text-muted)] tracking-wide truncate">
                  {brandSubtitle}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            title={isCollapsed ? 'Expandir menú lateral ([)' : 'Colapsar menú lateral ([)'}
            aria-label="Alternar barra lateral"
            className="hidden md:grid w-7 h-7 rounded-[var(--token-radius-sm)] place-items-center text-[var(--token-text-muted)] hover:text-[var(--token-text-primary)] hover:bg-[var(--token-surface-subtle)] transition"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className={`transition-transform duration-200 ${isCollapsed ? 'rotate-180' : ''}`}
            >
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <line x1="9" y1="3" x2="9" y2="21" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            aria-label="Cerrar menú"
            className="md:hidden w-7 h-7 rounded-[var(--token-radius-sm)] grid place-items-center text-[var(--token-text-muted)] hover:bg-[var(--token-surface-subtle)]"
          >
            ✕
          </button>
        </div>

        {/* Workspace / Context Switcher Superior (Control Plane <-> Tenant Plane) */}
        <div ref={switcherRef} className="px-2.5 pt-2.5 pb-1.5 relative shrink-0">
          <button
            type="button"
            onClick={() => setIsSwitcherOpen((prev) => !prev)}
            aria-expanded={isSwitcherOpen}
            title={
              activePlaneView === 'CONTROL'
                ? 'Centro Corporativo SaaS'
                : activeSite?.label || 'Operación de Planta'
            }
            className={`w-full flex items-center gap-2 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)] bg-[var(--token-surface-canvas)] hover:border-[var(--token-border-strong)] hover:bg-[var(--token-surface-subtle)] transition text-left ${
              isCollapsed ? 'justify-center py-1.5 px-0' : 'px-2.5 py-1.5'
            }`}
          >
            <span
              className={`w-6 h-6 rounded-[var(--token-radius-sm)] grid place-items-center text-[10px] font-bold shrink-0 ${
                activePlaneView === 'CONTROL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-[var(--token-brand-tint)] text-[var(--token-brand-primary)] border border-[var(--token-brand-border)]'
              }`}
            >
              {activePlaneView === 'CONTROL' ? 'HQ' : activeSite?.shortCode || 'PL'}
            </span>
            {!isCollapsed && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-[var(--token-text-primary)] leading-snug break-words">
                    {activePlaneView === 'CONTROL' ? 'Centro Corporativo' : activeSite?.label || 'Planta Activa'}
                  </span>
                  <span className="block text-[10px] text-[var(--token-text-muted)] leading-tight break-words">
                    {activePlaneView === 'CONTROL'
                      ? 'Gestión Corporativa SaaS'
                      : `Planta · ${activeSite?.organization || session?.tenant_id || 'Org'}`}
                  </span>
                </span>
                <span className="text-[11px] text-[var(--token-text-muted)]">▾</span>
              </>
            )}
          </button>

          {isSwitcherOpen && (
            <div className="absolute left-2.5 top-[calc(100%+4px)] w-[252px] bg-[var(--token-surface-elevated)] border border-[var(--token-border-strong)] rounded-[var(--token-radius-md)] shadow-[var(--token-shadow-popover)] p-1.5 z-50">
              {planeScope === 'CONTROL' && (
                <>
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--token-text-muted)]">
                    Centro Corporativo SaaS
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      switchWorkspaceContext('CONTROL', 'GLOBAL');
                      setIsSwitcherOpen(false);
                    }}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-[var(--token-radius-sm)] text-xs text-left hover:bg-[var(--token-surface-subtle)] ${
                      activePlaneView === 'CONTROL'
                        ? 'bg-[var(--token-surface-active)] font-semibold text-[var(--token-brand-primary)]'
                        : 'text-[var(--token-text-primary)]'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-[var(--token-radius-sm)] bg-slate-900 text-white grid place-items-center text-[9px] font-bold">
                      HQ
                    </span>
                    <span className="flex-1 leading-snug break-words">Centro Corporativo SaaS</span>
                  </button>
                  <div className="my-1 h-px bg-[var(--token-border-subtle)]" />
                </>
              )}

              {(planeScope === 'TENANT' || String(session?.rol || '').toUpperCase() === 'SAAS_OWNER') && (
                <>
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--token-text-muted)]">
                    Operación de Plantas
                  </div>
                  {resolvedSites.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        switchWorkspaceContext('TENANT', session?.id_planta || 'PLANTA_PRINCIPAL');
                        setIsSwitcherOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[var(--token-radius-sm)] text-xs text-left bg-[var(--token-surface-active)] font-semibold text-[var(--token-brand-primary)]"
                    >
                      <span>{session?.id_planta || 'Planta Principal'}</span>
                    </button>
                  ) : (
                    resolvedSites.map((site) => {
                      const selected = activePlaneView === 'TENANT' && activeSite?.id === site.id;
                      return (
                        <button
                          key={site.id}
                          type="button"
                          onClick={() => {
                            switchWorkspaceContext('TENANT', site.id);
                            setIsSwitcherOpen(false);
                          }}
                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-[var(--token-radius-sm)] text-xs text-left hover:bg-[var(--token-surface-subtle)] ${
                            selected
                              ? 'bg-[var(--token-surface-active)] font-semibold text-[var(--token-brand-primary)]'
                              : 'text-[var(--token-text-primary)]'
                          }`}
                        >
                          <span className="w-5 h-5 rounded-[var(--token-radius-sm)] bg-[var(--token-brand-tint)] text-[var(--token-brand-primary)] grid place-items-center text-[9px] font-bold shrink-0">
                            {site.shortCode}
                          </span>
                          <span className="flex-1 leading-snug break-words">{site.label}</span>
                        </button>
                      );
                    })
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Navegación Agrupada en Sentence Case */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-3.5 no-scrollbar">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              {!isCollapsed && (
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--token-text-muted)]">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = item.id === activeNavId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-active={isActive ? 'true' : 'false'}
                      title={isCollapsed ? item.label : undefined}
                      onClick={() => {
                        onSelectNav(item.id, item.moduleId);
                        setIsMobileOpen(false);
                      }}
                      className={`mwg-nav-item ${isCollapsed ? 'justify-center px-0' : ''}`}
                    >
                      <span
                        className={`w-4 h-4 flex items-center justify-center shrink-0 ${
                          isActive ? 'text-[var(--token-brand-primary)]' : 'text-[var(--token-text-muted)]'
                        }`}
                      >
                        {item.icon}
                      </span>
                      {!isCollapsed && (
                        <>
                          <span className="flex-1 whitespace-normal break-words leading-snug">{item.label}</span>
                          {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                            <span className="text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-status-danger-bg)] text-[var(--token-status-danger)] border border-[var(--token-status-danger-border)] shrink-0">
                              {item.badgeCount}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer Minimalista de Sesión */}
        <div className="border-t border-[var(--token-border-subtle)] p-2.5 space-y-2 shrink-0">
          <div className={`flex items-center gap-2.5 ${isCollapsed ? 'justify-center' : ''}`}>
            <div
              title={session?.email || 'Usuario corporativo'}
              className="w-[30px] h-[30px] rounded-[var(--token-radius-md)] bg-[var(--token-surface-subtle)] border border-[var(--token-border-strong)] text-[var(--token-text-primary)] text-[11px] font-bold grid place-items-center shrink-0"
            >
              {initials}
            </div>
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-[var(--token-text-primary)] truncate">
                  {displayName}
                </div>
                <div className="text-[11px] text-[var(--token-text-muted)] truncate">
                  {session?.employee_number || session?.rol || 'Cuenta activa'}
                </div>
              </div>
            )}
          </div>
          {!isCollapsed && onOpenAdminChat && activePlaneView === 'TENANT' && (
            <button
              type="button"
              onClick={onOpenAdminChat}
              className="w-full py-1.5 px-2.5 rounded-[var(--token-radius-sm)] border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] hover:bg-[var(--token-surface-hover)] text-[11px] font-semibold text-[var(--token-text-secondary)] hover:text-[var(--token-text-primary)] transition cursor-pointer text-left leading-snug"
            >
              Hablar con el Administrador
            </button>
          )}
        </div>
      </aside>

      {/* Área Principal (100% Full-Bleed Fluid Width) */}
      <div className="min-w-0 w-full max-w-full flex flex-col">
        <header className="min-h-[54px] bg-[var(--token-surface-elevated)] border-b border-[var(--token-border-subtle)] px-4 md:px-5 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 shrink-0">
          <nav aria-label="Ruta jerárquica" className="flex items-center gap-1.5 min-w-[240px] flex-1 flex-wrap">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              aria-label="Abrir navegación"
              className="md:hidden w-8 h-8 rounded-[var(--token-radius-sm)] border border-[var(--token-border-subtle)] bg-[var(--token-surface-canvas)] text-[var(--token-text-primary)] grid place-items-center shrink-0"
            >
              ☰
            </button>
            <span className="px-2 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] border border-[var(--token-border-subtle)] text-[11px] font-semibold text-[var(--token-text-secondary)] whitespace-nowrap">
              {activePlaneView === 'CONTROL'
                ? 'Centro Corporativo SaaS'
                : activeSite?.organization || session?.tenant_id || 'Corporativo'}
            </span>
            <span className="text-[var(--token-text-muted)] text-xs">/</span>
            <span className="text-xs font-medium text-[var(--token-text-secondary)] whitespace-nowrap">
              {activePlaneView === 'CONTROL'
                ? activeGroupAndItem.groupLabel || 'Gestión'
                : activeSite?.label || 'Planta Activa'}
            </span>
            <span className="text-[var(--token-text-muted)] text-xs">/</span>
            <span
              className={`text-[13px] leading-snug ${
                breadcrumbTrail.length > 0
                  ? 'font-medium text-[var(--token-text-secondary)]'
                  : 'font-bold text-[var(--token-text-primary)]'
              }`}
            >
              {activeItem?.label || 'Centro de Control'}
            </span>
            {breadcrumbTrail.map((seg, idx) => {
              const isLast = idx === breadcrumbTrail.length - 1;
              return (
                <React.Fragment key={`${seg.label}-${idx}`}>
                  <span className="text-[var(--token-text-muted)] text-xs">/</span>
                  {seg.onClick && !isLast ? (
                    <button
                      type="button"
                      onClick={seg.onClick}
                      className="text-xs font-medium text-[var(--token-brand-primary)] hover:underline cursor-pointer leading-snug"
                    >
                      {seg.label}
                    </button>
                  ) : (
                    <span className="text-[13px] font-bold text-[var(--token-text-primary)] leading-snug">
                      {seg.label}
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsCmdkOpen(true)}
              title="Búsqueda rápida global (Ctrl+K)"
              className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-strong)] bg-[var(--token-surface-canvas)] hover:border-[var(--token-brand-bright)] hover:bg-[var(--token-surface-card)] text-xs text-[var(--token-text-secondary)] transition cursor-pointer"
            >
              <BrandIcon name="search" size={13} className="text-[var(--token-text-muted)]" />
              <span className="hidden lg:inline">Buscar estación, CAPA, SOP...</span>
              <span className="lg:hidden">Buscar...</span>
              <kbd className="px-1.5 py-0.5 rounded border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] font-mono text-[10.5px] font-semibold text-[var(--token-text-secondary)]">
                Ctrl+K
              </kbd>
            </button>
            {isRevalidating && (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-50 text-[var(--token-brand-primary)] border border-blue-200 transition-opacity duration-200"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--token-brand-primary)] animate-pulse" />
                <span>Sincronizando...</span>
              </span>
            )}
            {topBarActions}
          </div>
        </header>

        {/* Banner condicional estricto: SOLO visible en PAST_DUE o SUSPENDIDO (Modo Solo Lectura) */}
        {isReadOnlyBillingLock && (
          <div
            role="alert"
            className="bg-amber-50 border-b border-amber-200 px-4 md:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950"
          >
            <div className="flex items-center gap-2">
              <span className="px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 font-bold uppercase text-[10px]">
                {subscriptionStatus === 'SUSPENDIDO' ? 'SUSPENDIDO · SOLO LECTURA' : 'PAST DUE · SOLO LECTURA'}
              </span>
              <span>
                El espacio operativo se encuentra en modo solo lectura por estado de suscripción. Los datos históricos y auditorías permanecen disponibles.
              </span>
            </div>
            {canManageBilling && (onOpenBillingAdmin || onNavigateToCheckout) && (
              <button
                type="button"
                onClick={onOpenBillingAdmin || onNavigateToCheckout}
                className="px-2.5 py-1 rounded-md bg-amber-900 text-white font-semibold hover:bg-amber-800 transition shrink-0"
              >
                Regularizar suscripción
              </button>
            )}
          </div>
        )}

        <main className="flex-1 min-w-0 w-full max-w-full mwg-full-bleed-pane">{children}</main>
      </div>

      <CommandPaletteModal
        open={isCmdkOpen}
        onClose={() => setIsCmdkOpen(false)}
        items={builtInNavPaletteItems}
      />
    </div>
  );
};
