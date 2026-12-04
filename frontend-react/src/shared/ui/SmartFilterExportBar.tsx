import React, { useState } from 'react';
import { AnchoredPopover, BrandIcon, Card } from './EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from './EnterpriseSelect';
import { ReportExportMenuContent } from './ReportExportMenuContent';
import type { OperationalExportFormat } from '../utils/multiFormatReportExporter';

export interface SmartFacetConfig {
  key: string;
  label: string;
  value: string;
  allLabel?: string;
  options: EnterpriseSelectOption[];
}

export interface SmartFilterExportBarProps {
  title?: string;
  subtitle?: string;
  searchValue: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  facets: SmartFacetConfig[];
  onFacetChange: (key: string, value: string) => void;
  enableDateRange?: boolean;
  dateLabel?: string;
  dateFrom?: string;
  dateTo?: string;
  onDateFromChange?: (val: string) => void;
  onDateToChange?: (val: string) => void;
  totalCount: number;
  filteredCount: number;
  filterSummary?: string;
  onClearAll: () => void;
  onExport?: (format: OperationalExportFormat) => void | Promise<void>;
  defaultExpanded?: boolean;
  compact?: boolean;
}

/**
 * Helper puro para descubrir dinámicamente opciones de filtro a partir de datos reales
 * y catálogos vivos sin hardcodear valores estáticos.
 */
export function buildDynamicFacetOptions(
  values: ReadonlyArray<string | null | undefined>,
  labelResolver?: (val: string) => string
): EnterpriseSelectOption[] {
  const unique = Array.from(
    new Set(
      values
        .map((v) => String(v ?? '').trim())
        .filter((v) => v.length > 0)
    )
  ).sort((a, b) => a.localeCompare(b));

  return unique.map((v) => ({
    value: v,
    label: labelResolver ? labelResolver(v) : v.replace(/_/g, ' '),
  }));
}

/**
 * Barra estándar transversal de Filtro Inteligente Dinámico + Exportación Multi-Formato
 * (Excel .xlsx, PDF, PowerPoint .pptx, HTML y Google Sheets/Slides/Docs).
 */
export const SmartFilterExportBar: React.FC<SmartFilterExportBarProps> = ({
  title = 'Filtro Inteligente',
  subtitle,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Buscar registro...',
  facets,
  onFacetChange,
  enableDateRange = false,
  dateLabel = 'Fecha',
  dateFrom = '',
  dateTo = '',
  onDateFromChange,
  onDateToChange,
  totalCount,
  filteredCount,
  filterSummary,
  onClearAll,
  onExport,
  defaultExpanded = false,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const activeFacetCount =
    facets.filter((f) => f.value && f.value !== 'ALL').length +
    (dateFrom || dateTo ? 1 : 0);
  const hasAnyFilter = activeFacetCount > 0 || Boolean(searchValue.trim());

  return (
    <Card className={`${compact ? 'p-3' : 'p-3.5'} space-y-3 border-slate-200/90`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 min-w-[180px] max-w-md">
            <BrandIcon
              name="search"
              size={13}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#0078d4]"
            />
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
              expanded || activeFacetCount > 0
                ? 'bg-sky-50 border-sky-300 text-[#0f4c81]'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <BrandIcon name="cog" size={13} />
            <span>
              {title}
              {activeFacetCount > 0 ? ` (${activeFacetCount})` : ''}
            </span>
            <BrandIcon name={expanded ? 'chevronDown' : 'chevronRight'} size={11} />
          </button>

          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
            {filteredCount} de {totalCount}
          </span>

          {hasAnyFilter && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-[11px] font-bold cursor-pointer"
            >
              Limpiar
            </button>
          )}
        </div>

        {onExport && (
          <AnchoredPopover
            className="w-72"
            renderTrigger={(triggerProps) => (
              <button
                type="button"
                {...triggerProps}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0c3c66] text-white text-xs font-bold cursor-pointer shadow-xs transition-colors shrink-0"
              >
                <BrandIcon name="download" size={13} />
                <span>Exportar Reporte</span>
                <BrandIcon name="chevronDown" size={11} />
              </button>
            )}
          >
            {(closePopover) => (
              <ReportExportMenuContent
                countLabel={`Exportar (${filteredCount} registros)`}
                subtitle={filterSummary}
                onSelectFormat={(fmt) => {
                  closePopover();
                  void onExport(fmt);
                }}
              />
            )}
          </AnchoredPopover>
        )}
      </div>

      {expanded && (
        <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
          {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {facets.map((facet) => (
              <div key={facet.key}>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {facet.label}
                </label>
                <EnterpriseSelect
                  searchable
                  value={facet.value}
                  onChange={(v) => onFacetChange(facet.key, v)}
                  options={[
                    { value: 'ALL', label: facet.allLabel || `Todos (${facet.options.length})` },
                    ...facet.options,
                  ]}
                />
              </div>
            ))}

            {enableDateRange && onDateFromChange && onDateToChange && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {dateLabel} (Desde)
                  </label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => onDateFromChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#0078d4]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {dateLabel} (Hasta)
                  </label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => onDateToChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#0078d4]"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  );
};
