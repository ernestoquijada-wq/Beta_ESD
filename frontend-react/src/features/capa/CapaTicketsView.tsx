import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import {
  ModuleCollectionScaffold,
  type KpiCardDescriptor,
} from '../../shared/ui/ModuleCollectionScaffold';
import { UnifiedOperationalFilterBar } from '../../shared/ui/UnifiedOperationalFilterBar';
import { RevisionHistoryDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';
import {
  applyUnifiedOperationalFilters,
  INITIAL_UNIFIED_OPERATIONAL_FILTERS,
  type UnifiedOperationalFilters,
} from '../../shared/utils/hierarchicalFilterHelpers';
import {
  exportTabularDatasetReport,
  type OperationalExportFormat,
} from '../../shared/utils/multiFormatReportExporter';
import type {
  CapaCorrectiveActionType,
  CapaDiscussionCommentDto,
  CapaRcaSuggestion,
  CapaRootCauseCategory,
  CapaRoutingHistoryEntryDto,
  MultidisciplinaryDiscipline,
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  PlantShiftDto,
  PrescriptiveRecommendation,
  TriajeFindingDto,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { PrescriptiveRecommendationBanner } from '../dashboard/components/PrescriptiveRecommendationBanner';
import { CapaRcaSuggestionsPanel } from './components/CapaRcaSuggestionsPanel';
import { TriajeFindingsPanel } from '../triaje/TriajeFindingsPanel';

interface CapaTicketBase {
  id_ticket: string;
  id_activo: string;
  id_planta?: string;
  org_node_id?: string | null;
  org_node_path?: string | null;
  disciplina_responsable?: MultidisciplinaryDiscipline;
  team_id?: string | null;
  asignado_a_nombre?: string | null;
  asignado_a_email?: string | null;
  sla_horas?: number | null;
  instrument_id?: string | null;
  instrument_nist_cert?: string | null;
  routing_history?: CapaRoutingHistoryEntryDto[];
  descripcion_activo: string;
  tipo_activo?: string;
  origen: string;
  notas: string;
  fecha_creacion: string;
  id_auditoria?: string;
  turno?: string;
  lectura_resumen?: string;
  evidencias?: string[];
  sop_referencia?: string;
  mfa_verified_at_utc?: string | null;
  discussion_comments?: CapaDiscussionCommentDto[];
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
  causa_raiz_categoria?: CapaRootCauseCategory;
  componente_afectado?: string;
  accion_correctiva_tipo?: CapaCorrectiveActionType;
  ai_quality_score?: number | null;
  ai_assisted_draft?: boolean;
  medicion_cierre?: string;
  reparado_por?: string;
  fecha_cierre?: string;
  evidencias?: string[];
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
  plants?: WorkspacePlantCatalogItem[];
  areas?: WorkspaceAreaCatalogItem[];
  shifts?: PlantShiftDto[];
  orgNodes?: OrgHierarchyNodeDto[];
  orgLevelLabels?: OrgHierarchyLevelLabelsConfig;
  onCertifyTicket: (ticket: CapaTicketRecord) => void;
  triajeFindings?: TriajeFindingDto[];
  onResolveTriajeFinding?: (payload: {
    id_hallazgo: string;
    action: 'RETURN_TO_STATION' | 'CONVERT_TO_CAPA' | 'DISMISS';
  }) => Promise<void>;
  onOpenAssetLifecycle?: (idActivo: string) => void;
  prescriptiveRecommendations?: PrescriptiveRecommendation[];
  rcaSuggestionsByTicket?: Record<string, CapaRcaSuggestion[]>;
  onApplyRcaSuggestion?: (ticketId: string, suggestion: CapaRcaSuggestion) => void;
  onActionRecommendation?: (rec: PrescriptiveRecommendation) => void;
  onDismissRecommendation?: (rec: PrescriptiveRecommendation) => void;
}

const CAPA_KPI_CARDS: ReadonlyArray<KpiCardDescriptor<CapaKpiKey>> = [
  { key: 'ABIERTOS', label: 'Abiertos', subtitle: 'Estaciones bloqueadas hoy', icon: 'fa-triangle-exclamation', statusColor: 'rose' },
  { key: 'AUDITORIA', label: 'Auditoría Kiosco', subtitle: 'Fallo en protocolo S20.20', icon: 'fa-clipboard-check', statusColor: 'amber' },
  { key: 'VERIFICACION', label: 'Verif. Rápida', subtitle: 'Chequeo express 1 lectura', icon: 'fa-bolt', statusColor: 'blue' },
  { key: 'CERRADOS', label: 'Resueltos (RCA)', subtitle: 'Certificados en norma', icon: 'fa-check-double', statusColor: 'emerald' },
];

const CAPA_PREDICATES: Record<CapaKpiKey, (t: CapaTicketRecord) => boolean> = {
  ABIERTOS: (t) => t.estado === 'ABIERTO',
  AUDITORIA: (t) => t.estado === 'ABIERTO' && t.origen !== 'VERIFICACION',
  VERIFICACION: (t) => t.estado === 'ABIERTO' && t.origen === 'VERIFICACION',
  CERRADOS: (t) => t.estado === 'CERRADO',
};

const getCapaSearchFields = (t: CapaTicketRecord) => [
  t.id_ticket,
  t.id_activo,
  t.descripcion_activo,
  t.notas,
  t.org_node_path || '',
  t.disciplina_responsable || '',
  t.asignado_a_nombre || '',
];

export const CapaTicketsView: React.FC<CapaTicketsViewProps> = ({
  tickets,
  plants = [],
  areas = [],
  shifts = [],
  orgNodes = [],
  orgLevelLabels,
  onCertifyTicket,
  triajeFindings = [],
  onResolveTriajeFinding,
  onOpenAssetLifecycle,
  prescriptiveRecommendations = [],
  rcaSuggestionsByTicket = {},
  onApplyRcaSuggestion,
  onActionRecommendation,
  onDismissRecommendation,
}) => {
  const [filters, setFilters] = useState<UnifiedOperationalFilters>(INITIAL_UNIFIED_OPERATIONAL_FILTERS);
  const [revisionTarget, setRevisionTarget] = useState<CapaTicketRecord | null>(null);

  const scopedTickets = useMemo(
    () =>
      applyUnifiedOperationalFilters(tickets, filters, orgNodes, (t) => ({
        id_planta: t.id_planta,
        org_node_id: t.org_node_id,
        area_nombre: t.org_node_path,
        estado: t.estado,
        turno: t.turno,
        disciplina: t.disciplina_responsable || 'MANTENIMIENTO',
        searchTokens: [
          t.id_ticket,
          t.id_activo,
          t.descripcion_activo,
          t.notas,
          t.org_node_path,
          t.disciplina_responsable,
          t.asignado_a_nombre,
        ],
      })),
    [tickets, filters, orgNodes]
  );

  const handleExportCapa = async (format: OperationalExportFormat) => {
    const res = await exportTabularDatasetReport(format, {
      filePrefix: 'ESD_Gestion_CAPA',
      title: 'Reporte Multidisciplinario de Tickets CAPA',
      filterSummary: `Tickets filtrados: ${scopedTickets.length} de ${tickets.length}`,
      generatedAt: new Date().toLocaleString('es-MX'),
      columns: ['Ticket', 'ID Activo', 'Estación', 'Estado', 'Disciplina', 'Turno', 'Cuadrante', 'Fecha', 'Notas'],
      rows: scopedTickets.map((t) => [
        t.id_ticket,
        t.id_activo,
        t.descripcion_activo,
        t.estado,
        t.disciplina_responsable || 'MANTENIMIENTO',
        t.turno || 'General',
        t.org_node_path || '—',
        t.fecha_creacion.slice(0, 10),
        t.notas,
      ]),
      kpis: [
        { label: 'Total CAPA', value: scopedTickets.length, accent: 'indigo' },
        { label: 'Abiertos', value: scopedTickets.filter((t) => t.estado === 'ABIERTO').length, accent: 'rose' },
        { label: 'Resueltos', value: scopedTickets.filter((t) => t.estado === 'CERRADO').length, accent: 'emerald' },
      ],
    });
    if (!res.requiresGoogleSetup) {
      toast.success(`Reporte ${res.fileName} exportado`, { description: res.hint });
    }
  };

  return (
    <>
      <ModuleCollectionScaffold
        items={scopedTickets}
        predicates={CAPA_PREDICATES}
        kpiCards={CAPA_KPI_CARDS}
        kpiLabels={CAPA_KPI_LABELS}
        defaultTitle="Bandeja Multidisciplinaria de Tickets CAPA"
        defaultStatusDotColor="bg-rose-500"
        searchPlaceholder="Buscar ticket, estación, cuadrante, disciplina o nota..."
        getSearchableFields={getCapaSearchFields}
        renderContent={({ visibleItems: visibleTickets, layout }) => (
          <>
            <UnifiedOperationalFilterBar
              moduleLabel="Gestión CAPA"
              filters={filters}
              onChange={setFilters}
              totalCount={tickets.length}
              filteredCount={scopedTickets.length}
              plants={plants}
              areas={areas}
              orgNodes={orgNodes}
              orgLevelLabels={orgLevelLabels}
              shifts={shifts}
              estadoOptions={[
                { value: 'ABIERTO', label: 'Abierto (Bloqueado)' },
                { value: 'CERRADO', label: 'Resuelto / Certificado' },
              ]}
              onExport={handleExportCapa}
            />
          {triajeFindings.length > 0 && onResolveTriajeFinding && (
        <TriajeFindingsPanel
          findings={triajeFindings}
          onResolveFinding={onResolveTriajeFinding}
          onOpenAssetLifecycle={onOpenAssetLifecycle}
        />
      )}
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
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  {t.disciplina_responsable && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold">
                      {t.disciplina_responsable}
                    </span>
                  )}
                  {t.org_node_path && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-slate-600">
                      {t.org_node_path}
                    </span>
                  )}
                </div>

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
                      role="button"
                      tabIndex={0}
                      title="Ver Historial de Cambios, Comparar Versiones y Resumen para Auditoría"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRevisionTarget(t);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.stopPropagation();
                          setRevisionTarget(t);
                        }
                      }}
                      className="px-2 py-0.5 rounded-md border border-slate-300 bg-white hover:border-[#0078D4] hover:bg-sky-50 text-[#0F4C81] font-mono text-[10px] font-extrabold cursor-pointer"
                    >
                      Historial
                    </span>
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
        </>
      )}
      />
      <RevisionHistoryDrawer
        target={
          revisionTarget
            ? {
                entityType: 'CAPA_TICKET',
                entityId: revisionTarget.id_ticket,
                entityLabel: `${revisionTarget.id_ticket} · ${revisionTarget.descripcion_activo}`,
                fallbackSnapshot: revisionTarget as unknown as Record<string, unknown>,
              }
            : null
        }
        onClose={() => setRevisionTarget(null)}
      />
    </>
  );
};
