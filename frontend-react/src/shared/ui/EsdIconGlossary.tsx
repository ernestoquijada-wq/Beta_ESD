import React, { useMemo, useState } from 'react';
import type { EsdAssetCategory } from '../../core/types/domain';
import {
  ESD_ASSET_CATEGORIES,
  EsdAssetIcon,
  normalizeEsdAssetCategory,
} from './EsdAssetIcon';

export type GlossaryStatusKey = 'CUMPLE' | 'POR_VENCER' | 'FALLA_VENCIDO' | 'SIN_AUDITORIA';

export interface GlossaryItemSummary {
  tipo_activo?: string | null;
  descripcion?: string | null;
  estado_auditoria?: string | null;
}

export interface EsdIconGlossaryProps {
  items: GlossaryItemSummary[];
  activeCategory: EsdAssetCategory | null;
  onSelectCategory: (cat: EsdAssetCategory | null) => void;
  activeStatus?: GlossaryStatusKey | null;
  onSelectStatus?: (status: GlossaryStatusKey | null) => void;
  showTrafficLight?: boolean;
  defaultOpen?: boolean;
  title?: string;
}

const CATEGORY_HINTS: Record<EsdAssetCategory, string> = {
  PULSERA: 'Correa de muñeca y cordón a tierra',
  TAPETE: 'Superficie disipativa (RtG / RtP)',
  IONIZADOR: 'Neutralizador de carga por aire (±35 V)',
  CARRITO: 'Transporte móvil con ruedas conductivas',
  CAUTIN: 'Estación de soldadura y punta a tierra',
  MESA_EPA: 'Banco o mesa de trabajo certificada',
  PISO_CONDUCTIVO: 'Suelo disipativo o rack aterrizado',
  LUPA: 'Lupa o microscopio de inspección óptica ESD',
  STENCIL: 'Marco y malla stencil SMT para impresión de pasta',
  OTRO: 'Equipo auxiliar protegido ANSI/ESD',
};

const TRAFFIC_LIGHT: Array<{
  key: GlossaryStatusKey;
  label: string;
  meaning: string;
  dotClass: string;
  activeClass: string;
}> = [
  {
    key: 'CUMPLE',
    label: 'Cumple',
    meaning: 'Dentro de tolerancia ANSI/ESD S20.20',
    dotClass: 'bg-emerald-500',
    activeClass: 'bg-emerald-50 border-emerald-400 text-emerald-900',
  },
  {
    key: 'POR_VENCER',
    label: 'Por Vencer',
    meaning: 'Recalibración preventiva próxima',
    dotClass: 'bg-amber-400',
    activeClass: 'bg-amber-50 border-amber-400 text-amber-900',
  },
  {
    key: 'FALLA_VENCIDO',
    label: 'Falla / Vencido',
    meaning: 'Fuera de rango o vigencia expirada',
    dotClass: 'bg-rose-500',
    activeClass: 'bg-rose-50 border-rose-400 text-rose-900',
  },
  {
    key: 'SIN_AUDITORIA',
    label: 'Sin Auditar',
    meaning: 'Pendiente de primera verificación',
    dotClass: 'bg-slate-400',
    activeClass: 'bg-slate-100 border-slate-400 text-slate-900',
  },
];

export const EsdIconGlossary: React.FC<EsdIconGlossaryProps> = ({
  items,
  activeCategory,
  onSelectCategory,
  activeStatus = null,
  onSelectStatus,
  showTrafficLight = true,
  defaultOpen = false,
  title = 'Glosario Visual de Iconografía y Semáforo ESD',
}) => {
  const [open, setOpen] = useState(defaultOpen);

  const countsByCategory = useMemo(() => {
    const map: Record<EsdAssetCategory, number> = {
      PULSERA: 0,
      TAPETE: 0,
      IONIZADOR: 0,
      CARRITO: 0,
      CAUTIN: 0,
      MESA_EPA: 0,
      PISO_CONDUCTIVO: 0,
      LUPA: 0,
      STENCIL: 0,
      OTRO: 0,
    };
    for (const item of items) {
      const cat = normalizeEsdAssetCategory(item.tipo_activo, item.descripcion);
      map[cat] += 1;
    }
    return map;
  }, [items]);

  const hasActiveFilter = Boolean(activeCategory || activeStatus);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50/90 border-b border-slate-200/80">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 hover:text-[var(--token-brand-primary)] cursor-pointer"
        >
          <span className="w-5 h-5 rounded-md bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center text-[11px]">
            i
          </span>
          <span>{title}</span>
          <span className="text-[10px] font-semibold text-slate-500">
            ({open ? 'Ocultar' : 'Mostrar leyenda interactiva'})
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {!open &&
            ESD_ASSET_CATEGORIES.filter((c) => countsByCategory[c.id] > 0).map((cat) => {
              const isSelected = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  title={`${cat.label}: ${CATEGORY_HINTS[cat.id]}`}
                  onClick={() => onSelectCategory(isSelected ? null : cat.id)}
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                    isSelected
                      ? 'bg-[var(--token-brand-primary)] border-[var(--token-brand-primary)] text-white'
                      : `${cat.accentBg} ${cat.accentText} hover:opacity-85`
                  }`}
                >
                  <EsdAssetIcon tipoActivo={cat.id} size={11} />
                  <span>{cat.shortLabel}</span>
                  <span className="font-mono opacity-80">({countsByCategory[cat.id]})</span>
                </button>
              );
            })}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                onSelectCategory(null);
                onSelectStatus?.(null);
              }}
              className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold cursor-pointer hover:bg-slate-700"
            >
              × Limpiar filtro
            </button>
          )}
        </div>
      </div>

      {open && (
        <div className="p-3.5 space-y-3 bg-white">
          <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-5 gap-2">
            {ESD_ASSET_CATEGORIES.map((cat) => {
              const isSelected = activeCategory === cat.id;
              const count = countsByCategory[cat.id];
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory(isSelected ? null : cat.id)}
                  title={`Filtrar por ${cat.label}`}
                  className={`rounded-lg border p-2 text-left flex flex-col gap-1 transition cursor-pointer ${
                    isSelected
                      ? 'border-[var(--token-brand-primary)] bg-blue-50 ring-2 ring-[var(--token-brand-primary)]/20'
                      : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`w-7 h-7 rounded-md border flex items-center justify-center ${
                        isSelected
                          ? 'bg-[var(--token-brand-primary)] border-[var(--token-brand-primary)] text-white'
                          : `${cat.accentBg} ${cat.accentText}`
                      }`}
                    >
                      <EsdAssetIcon tipoActivo={cat.id} size={15} />
                    </span>
                    <span className="px-1.5 py-0.2 rounded-full bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                      {count}
                    </span>
                  </div>
                  <span className="text-[11px] font-extrabold text-slate-900 leading-tight">
                    {cat.shortLabel}
                  </span>
                  <span className="text-[9px] text-slate-500 leading-snug line-clamp-2">
                    {CATEGORY_HINTS[cat.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {showTrafficLight && (
            <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mr-1">
                Semáforo S20.20:
              </span>
              {TRAFFIC_LIGHT.map((st) => {
                const isSelected = activeStatus === st.key;
                const clickable = Boolean(onSelectStatus);
                return (
                  <button
                    key={st.key}
                    type="button"
                    disabled={!clickable}
                    onClick={() => onSelectStatus?.(isSelected ? null : st.key)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] inline-flex items-center gap-2 transition ${
                      clickable ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      isSelected
                        ? `${st.activeClass} font-extrabold shadow-xs`
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.dotClass}`} />
                    <span className="font-bold">{st.label}</span>
                    <span className="text-[10px] opacity-75 hidden md:inline">· {st.meaning}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
