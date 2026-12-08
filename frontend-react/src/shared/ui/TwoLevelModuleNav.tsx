import React from 'react';

export interface TwoLevelSectionItem<TSectionId extends string = string> {
  id: TSectionId;
  label: string;
  badge?: string;
}

export interface TwoLevelSubTabItem<
  TSubId extends string = string,
  TSectionId extends string = string,
> {
  id: TSubId;
  label: string;
  badge?: string;
  statusDot?: 'done' | 'pending';
  sections?: ReadonlyArray<TwoLevelSectionItem<TSectionId>>;
}

export interface TwoLevelMainTabItem<
  TTabId extends string = string,
  TSubId extends string = string,
  TSectionId extends string = string,
> {
  id: TTabId;
  label: string;
  badge?: string;
  badgeTone?: 'emerald' | 'indigo' | 'sky' | 'slate';
  subtabs: ReadonlyArray<TwoLevelSubTabItem<TSubId, TSectionId>>;
}

export interface TwoLevelModuleNavProps<
  TTabId extends string = string,
  TSubId extends string = string,
  TSectionId extends string = string,
> {
  tabs: ReadonlyArray<TwoLevelMainTabItem<TTabId, TSubId, TSectionId>>;
  activeTabId: TTabId;
  activeSubtabId: TSubId;
  onSelectTab: (tabId: TTabId, firstSubtabId: TSubId) => void;
  onSelectSubtab: (subtabId: TSubId) => void;
  activeSectionId?: TSectionId;
  onSelectSection?: (sectionId: TSectionId) => void;
  rightSlot?: React.ReactNode;
  className?: string;
}

const BADGE_TONE_CLS: Record<'emerald' | 'indigo' | 'sky' | 'slate', string> = {
  emerald: 'bg-emerald-100 text-emerald-800',
  indigo: 'bg-indigo-100 text-indigo-800',
  sky: 'bg-sky-100 text-sky-800',
  slate: 'bg-slate-100 text-slate-700',
};

/**
 * Navegación jerárquica uniforme de 2 niveles (estilo Stripe Settings / Linear / Shopify Admin):
 * - Nivel 1: Barra principal con 2 a 4 categorías.
 * - Nivel 2: Barra secundaria dinámica que muestra únicamente las subpestañas de la categoría activa.
 */
export function TwoLevelModuleNav<
  TTabId extends string = string,
  TSubId extends string = string,
  TSectionId extends string = string,
>({
  tabs,
  activeTabId,
  activeSubtabId,
  onSelectTab,
  onSelectSubtab,
  activeSectionId,
  onSelectSection,
  rightSlot,
  className = '',
}: TwoLevelModuleNavProps<TTabId, TSubId, TSectionId>): React.ReactElement | null {
  if (tabs.length === 0) return null;
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activeSubtab =
    activeTab.subtabs.find((s) => s.id === activeSubtabId) || activeTab.subtabs[0];
  const activeSections = activeSubtab?.sections || [];
  const effectiveSectionId =
    activeSections.find((sec) => sec.id === activeSectionId)?.id || activeSections[0]?.id;
  const activeSectionIdx = activeSections.findIndex((sec) => sec.id === effectiveSectionId);

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden ${className}`}
    >
      {/* Nivel 1: Pestañas Principales */}
      <div
        className="px-4 pt-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2"
        role="tablist"
        aria-label="Categorías principales"
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab.id;
            const tone = tab.badgeTone || 'slate';
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  const firstSub = tab.subtabs[0]?.id;
                  if (firstSub !== undefined) {
                    onSelectTab(tab.id, firstSub);
                  }
                }}
                className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
                  isActive
                    ? 'border-[#0F4C81] text-[#0F4C81]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${BADGE_TONE_CLS[tone]}`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {rightSlot && <div className="pb-2 shrink-0">{rightSlot}</div>}
      </div>

      {/* Nivel 2: Subpestañas Dinámicas con degradado sutil para separación visual */}
      {activeTab.subtabs.length > 0 && (
        <div
          className="px-4 py-2 bg-gradient-to-r from-[#eef4fb] via-[#f4f7fb] to-[#eef4fb] border-t border-slate-200/70 flex items-center gap-1.5 overflow-x-auto"
          role="tablist"
          aria-label="Subsecciones"
        >
          {activeTab.subtabs.map((sub) => {
            const isSubActive = sub.id === activeSubtabId;
            return (
              <button
                key={sub.id}
                type="button"
                role="tab"
                aria-selected={isSubActive}
                onClick={() => onSelectSubtab(sub.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  isSubActive
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {sub.statusDot && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      sub.statusDot === 'done' ? 'bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                )}
                <span>{sub.label}</span>
                {sub.badge && (
                  <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                    {sub.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Nivel 3 (Opcional): Subsecciones internas para evitar bloques largos apilados */}
      {activeSections.length > 0 && onSelectSection && (
        <div
          className="px-4 py-2 bg-gradient-to-r from-[#f8fafc] via-[#f1f5f9] to-[#f8fafc] border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2"
          role="tablist"
          aria-label="Secciones internas"
        >
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {activeSections.map((sec) => {
              const isSecActive = sec.id === effectiveSectionId;
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={isSecActive}
                  onClick={() => onSelectSection(sec.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                    isSecActive
                      ? 'bg-[#0F4C81] text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200/80 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  <span>{sec.label}</span>
                  {sec.badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        isSecActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {sec.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {activeSectionIdx >= 0 && (
            <span className="text-[11px] font-semibold text-slate-500 hidden sm:inline">
              Sección {activeSectionIdx + 1} de {activeSections.length}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
