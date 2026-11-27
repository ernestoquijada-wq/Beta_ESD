import React, { useMemo, useState } from 'react';
import {
  ActiveFilterChip,
  BrandIcon,
  Card,
  KpiGrid,
  MetricCard,
  ModuleCollectionHeader,
  ViewToggle,
  useKpiFilter,
} from '../../shared/ui/EnterpriseDesignSystem';
import type {
  CapaRcaSuggestion,
  PrescriptiveRecommendation,
} from '../../core/types/domain';
import { PrescriptiveRecommendationBanner } from '../dashboard/components/PrescriptiveRecommendationBanner';
import { CapaRcaSuggestionsPanel } from './components/CapaRcaSuggestionsPanel';

interface CapaTicketBase {
  id_ticket: string;
  id_activo: string;
  descripcion_activo: string;
  origen: string;
  notas: string;
  fecha_creacion: string;
}

export interface OpenCapaTicketRecord extends CapaTicketBase {
  estado: 'ABIERTO';
  causa_raiz?: string;
  notas_reparacion?: string;
  medicion_cierre?: never;
}

export interface ClosedCapaTicketRecord extends CapaTicketBase {
  estado: 'CERRADO';
  causa_raiz: string;
  notas_reparacion?: string;
  medicion_cierre?: string;
}

export type CapaTicketRecord = OpenCapaTicketRecord | ClosedCapaTicketRecord;

type CapaKpiKey = 'ABIERTOS' | 'AUDITORIA' | 'VERIFICACION' | 'CERRADOS';

const CAPA_KPI_LABELS: Record<CapaKpiKey, string> = {
  ABIERTOS: 'Incidentes Abiertos',
  AUDITORIA: 'Origen Auditoría Kiosco',
  VERIFICACION: 'Origen Verificación Rápida',
  CERRADOS: 'Historial Resueltos (RCA)',
};

export interface CapaTicketsViewProps {
  tickets: CapaTicketRecord[];
  onCertifyTicket: (ticket: CapaTicketRecord) => void;
  prescriptiveRecommendations?: PrescriptiveRecommendation[];
  rcaSuggestionsByTicket?: Record<string, CapaRcaSuggestion[]>;
  onApplyRcaSuggestion?: (ticketId: string, suggestion: CapaRcaSuggestion) => void;
  onActionRecommendation?: (rec: PrescriptiveRecommendation) => void;
  onDismissRecommendation?: (rec: PrescriptiveRecommendation) => void;
}

export const CapaTicketsView: React.FC<CapaTicketsViewProps> = ({
  tickets,
  onCertifyTicket,
  prescriptiveRecommendations = [],
  rcaSuggestionsByTicket = {},
  onApplyRcaSuggestion,
  onActionRecommendation,
  onDismissRecommendation,
}) => {
  const [layout, setLayout] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');

  const predicates = useMemo<
    Record<CapaKpiKey, (t: CapaTicketRecord) => boolean>
  >(
    () => ({
      ABIERTOS: (t) => t.estado === 'ABIERTO',
      AUDITORIA: (t) => t.estado === 'ABIERTO' && t.origen !== 'VERIFICACION',
      VERIFICACION: (t) => t.estado === 'ABIERTO' && t.origen === 'VERIFICACION',
      CERRADOS: (t) => t.estado === 'CERRADO',
    }),
    []
  );

  const { activeFilter, toggleFilter, clearFilter, filteredItems, counts } =
    useKpiFilter<CapaTicketRecord, CapaKpiKey>(tickets, predicates);

  const visibleTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return filteredItems;
    return filteredItems.filter(
      (t) =>
        t.id_ticket.toLowerCase().includes(q) ||
        t.id_activo.toLowerCase().includes(q) ||
        (t.descripcion_activo || '').toLowerCase().includes(q) ||
        (t.notas || '').toLowerCase().includes(q)
    );
  }, [filteredItems, searchQuery]);

  const hasFilter = activeFilter !== null;

  return (
    <section className="mwg-module-scope space-y-3.5">
      <KpiGrid count={4}>
        <MetricCard
          label="Abiertos"
          value={counts.ABIERTOS}
          subtitle="Estaciones bloqueadas hoy"
          icon="fa-triangle-exclamation"
          statusColor="rose"
          active={activeFilter === 'ABIERTOS'}
          dimmed={hasFilter && activeFilter !== 'ABIERTOS'}
          onClick={() => toggleFilter('ABIERTOS')}
        />
        <MetricCard
          label="Auditoría Kiosco"
          value={counts.AUDITORIA}
          subtitle="Fallo en protocolo S20.20"
          icon="fa-clipboard-check"
          statusColor="amber"
          active={activeFilter === 'AUDITORIA'}
          dimmed={hasFilter && activeFilter !== 'AUDITORIA'}
          onClick={() => toggleFilter('AUDITORIA')}
        />
        <MetricCard
          label="Verif. Rápida"
          value={counts.VERIFICACION}
          subtitle="Chequeo express 1 lectura"
          icon="fa-bolt"
          statusColor="blue"
          active={activeFilter === 'VERIFICACION'}
          dimmed={hasFilter && activeFilter !== 'VERIFICACION'}
          onClick={() => toggleFilter('VERIFICACION')}
        />
        <MetricCard
          label="Resueltos (RCA)"
          value={counts.CERRADOS}
          subtitle="Certificados en norma"
          icon="fa-check-double"
          statusColor="emerald"
          active={activeFilter === 'CERRADOS'}
          dimmed={hasFilter && activeFilter !== 'CERRADOS'}
          onClick={() => toggleFilter('CERRADOS')}
        />
      </KpiGrid>

      <ModuleCollectionHeader
        title={
          activeFilter
            ? CAPA_KPI_LABELS[activeFilter]
            : 'Bandeja General de Tickets CAPA'
        }
        statusDotColor={hasFilter ? 'bg-[var(--token-brand-primary)]' : 'bg-rose-500'}
        countLabel={`${visibleTickets.length} de ${tickets.length}`}
        filterChip={
          <ActiveFilterChip
            label={activeFilter ? CAPA_KPI_LABELS[activeFilter] : null}
            onClear={clearFilter}
          />
        }
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Buscar ticket, estación, nota..."
        viewToggle={<ViewToggle mode={layout} onChange={setLayout} />}
      />

      {prescriptiveRecommendations.length > 0 && (
        <PrescriptiveRecommendationBanner
          recommendations={prescriptiveRecommendations}
          onAction={onActionRecommendation}
          onDismiss={onDismissRecommendation}
        />
      )}

      {layout === 'grid' ? (
        <div className="mwg-subgrid-cards">
          {visibleTickets.map((t) => {
            const isOpen = t.estado === 'ABIERTO';
            return (
              <button
                key={t.id_ticket}
                type="button"
                onClick={() => onCertifyTicket(t)}
                className="mwg-subgrid-item group text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--token-border-focus)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isOpen ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                    />
                    <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)] truncate">
                      {t.descripcion_activo || t.id_activo}
                    </span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs shrink-0 tabular-nums">
                    {t.id_ticket}
                  </span>
                </div>

                <p className="text-xs text-[var(--token-text-muted)] line-clamp-2">
                  {t.notas}
                </p>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--token-border-subtle)]">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      isOpen
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {isOpen ? 'ABIERTO' : 'RESUELTO'}
                  </span>
                  <span className="text-xs text-[var(--token-text-muted)] inline-flex items-center gap-1 tabular-nums">
                    <span>{t.fecha_creacion.slice(0, 10)}</span>
                    <BrandIcon name="chevronRight" size={12} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
          {visibleTickets.map((t) => {
            const isOpen = t.estado === 'ABIERTO';
            const rcaSuggestions = isOpen ? rcaSuggestionsByTicket[t.id_ticket] : undefined;
            return (
              <div key={t.id_ticket}>
                <button
                  type="button"
                  onClick={() => onCertifyTicket(t)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--token-surface-hover)] transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--token-border-focus)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isOpen ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--token-text-primary)] group-hover:text-[var(--token-brand-primary)] truncate">
                          {t.descripcion_activo || t.id_activo}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs tabular-nums">
                          {t.id_ticket}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--token-text-muted)] truncate mt-0.5">
                        {t.notas}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                        isOpen
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {isOpen ? 'ABIERTO' : 'RESUELTO'}
                    </span>
                    <BrandIcon
                      name="chevronRight"
                      size={13}
                      className="text-[var(--token-text-muted)] group-hover:text-[var(--token-text-primary)] group-hover:translate-x-0.5 transition-transform"
                    />
                  </div>
                </button>
                {rcaSuggestions && rcaSuggestions.length > 0 && (
                  <div className="px-4 pb-3">
                    <CapaRcaSuggestionsPanel
                      ticketId={t.id_ticket}
                      suggestions={rcaSuggestions}
                      onApplySuggestion={onApplyRcaSuggestion}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}
    </section>
  );
};
