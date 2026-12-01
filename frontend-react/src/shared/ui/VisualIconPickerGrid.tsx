import React from 'react';
import type { EsdAssetCategory } from '../../core/types/domain';
import {
  ESD_ASSET_CATEGORIES,
  EsdAssetIcon,
  normalizeEsdAssetCategory,
} from './EsdAssetIcon';

export interface VisualIconPickerGridProps {
  value?: string | null;
  onChange: (category: EsdAssetCategory) => void;
  label?: string;
  compact?: boolean;
}

export const VisualIconPickerGrid: React.FC<VisualIconPickerGridProps> = ({
  value,
  onChange,
  label = 'Categoría Visual / Ícono de Estación ESD',
  compact = false,
}) => {
  const selected = normalizeEsdAssetCategory(value);

  return (
    <div className="space-y-1.5">
      {label && <span className="block text-xs font-bold text-slate-700">{label}</span>}
      <div
        role="radiogroup"
        aria-label={label}
        className={`grid gap-2 ${compact ? 'grid-cols-5' : 'grid-cols-2 sm:grid-cols-5'}`}
      >
        {ESD_ASSET_CATEGORIES.map((cat) => {
          const isSelected = selected === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(cat.id)}
              className={`relative rounded-xl border p-2.5 flex flex-col items-center justify-center gap-1.5 text-center transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--token-brand-primary)] ${
                isSelected
                  ? 'border-[var(--token-brand-primary)] bg-blue-50/90 text-[var(--token-brand-primary)] ring-2 ring-[var(--token-brand-primary)]/25 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[var(--token-brand-primary)] text-white text-[10px] font-black flex items-center justify-center"
                >
                  ✓
                </span>
              )}
              <span
                className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors ${
                  isSelected
                    ? 'bg-[var(--token-brand-primary)] border-[var(--token-brand-primary)] text-white shadow-xs'
                    : `${cat.accentBg} ${cat.accentText}`
                }`}
              >
                <EsdAssetIcon tipoActivo={cat.id} size={22} />
              </span>
              <span className="text-[11px] font-bold leading-tight">{cat.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
