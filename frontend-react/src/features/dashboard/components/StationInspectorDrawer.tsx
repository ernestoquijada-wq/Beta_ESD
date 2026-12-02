import React, { useEffect, useMemo, useState } from 'react';
import {
  AnchoredPopover,
  BrandIcon,
  DrawerDialog,
} from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';
import type {
  CapaTicketDto,
  DashboardAuditRecordDto,
  InspectionExecutionMode,
  ReportExportFormat,
  ReportExportPolicy,
  ReportExportTimeScope,
  SegmentedStationExportRequest,
} from '../../../core/types/domain';
import type { DashboardStationSummary } from '../types';

export interface StationInspectorDrawerProps {
  station: DashboardStationSummary | null;
  stationAudits?: DashboardAuditRecordDto[];
  stationTickets?: CapaTicketDto[];
  reportExportPolicy: ReportExportPolicy;
  onClose: () => void;
  onStartInspection?: (
    station: DashboardStationSummary,
    mode: InspectionExecutionMode
  ) => void;
  onExportSegmentedReport?: (request: SegmentedStationExportRequest) => void;
  onOpenAssetLifecycle?: (assetId: string) => void;
}

export const StationInspectorDrawer: React.FC<StationInspectorDrawerProps> = ({
  station,
  stationAudits = [],
  stationTickets = [],
  reportExportPolicy,
  onClose,
  onStartInspection,
  onExportSegmentedReport,
  onOpenAssetLifecycle,
}) => {
  const [innerTab, setInnerTab] = useState<'lecturas' | 'general' | 'historial'>('lecturas');
  const [exportDraft, setExportDraft] = useState({
    time_scope: reportExportPolicy.time_scope,
    general_info: reportExportPolicy.sections.general_info,
    technical_readings: reportExportPolicy.sections.technical_readings,
    capa_resolutions: reportExportPolicy.sections.capa_resolutions,
  });

  useEffect(() => {
    setInnerTab('lecturas');
    setExportDraft({
      time_scope: reportExportPolicy.time_scope,
      general_info: reportExportPolicy.sections.general_info,
      technical_readings: reportExportPolicy.sections.technical_readings,
      capa_resolutions: reportExportPolicy.sections.capa_resolutions,
    });
  }, [station?.id_activo, reportExportPolicy]);

  const metrics = useMemo(() => {
    const total = stationAudits.length;
    const aprobadas = stationAudits.filter((a) => a.dictamen === 'CUMPLE').length;
    const pct = total > 0 ? Math.round((aprobadas / total) * 100) : 0;
    return { total, aprobadas, pct };
  }, [stationAudits]);

  const handleExport = (format: ReportExportFormat, closePopover: () => void) => {
    if (!station) return;
    closePopover();
    onExportSegmentedReport?.({
      id_activo: station.id_activo,
      format,
      override: reportExportPolicy.allow_user_override_in_drawer
        ? {
            time_scope: exportDraft.time_scope as ReportExportTimeScope,
            sections: {
              general_info: exportDraft.general_info,
              technical_readings: exportDraft.technical_readings,
              capa_resolutions: exportDraft.capa_resolutions,
            },
          }
        : undefined,
    });
  };

  return (
    <DrawerDialog
      open={Boolean(station)}
      onClose={onClose}
      title={
        station ? (
          <span className="inline-flex items-center gap-2 flex-wrap">
            <span>{station.descripcion}</span>
            <span className="px-1.5 py-0.5 rounded-[var(--token-radius-sm)] bg-[var(--token-surface-subtle)] text-[var(--token-text-secondary)] font-mono text-xs tabular-nums">
              {station.id_activo}
            </span>
          </span>
        ) : (
          ''
        )
      }
      subtitle={
        station
          ? `${station.area} · ${station.planta} · ${station.protocolo || 'ANSI/ESD S20.20'}`
          : undefined
      }
      headerActions={
        station && (
          <div className="flex items-center gap-2">
            {onOpenAssetLifecycle && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAssetLifecycle(station.id_activo);
                }}
                className="px-2.5 py-1.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] hover:bg-[var(--token-surface-subtle)] text-[var(--token-text-primary)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                title="Abrir Hoja de Vida (RUL, MTBF y línea de tiempo)"
              >
                <BrandIcon name="activity" size={13} className="text-[var(--token-brand-primary)]" />
                <span>Hoja de Vida</span>
              </button>
            )}
            <AnchoredPopover
              renderTrigger={(triggerProps) => (
                <button
                  type="button"
                  {...triggerProps}
                  className="px-3 py-1.5 rounded-[var(--token-radius-md)] bg-[var(--token-brand-primary)] text-[var(--token-brand-primary-fg)] hover:opacity-90 text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity cursor-pointer"
                >
                  <BrandIcon name="clipboardCheck" size={13} />
                  <span>Inspeccionar</span>
                  <BrandIcon name="chevronDown" size={11} />
                </button>
              )}
            >
              {(closePopover) => (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--token-text-muted)] px-1 pb-1 border-b border-[var(--token-border-subtle)]">
                    ¿Realizar Auditoría o Verificación?
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      closePopover();
                      onClose();
                      onStartInspection?.(station, 'AUDITORIA');
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-[var(--token-radius-md)] hover:bg-[var(--token-surface-subtle)] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--token-text-primary)]">Auditoría Normativa</span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">Certifica</span>
                    </div>
                    <p className="text-[11px] text-[var(--token-text-muted)] mt-0.5">Renueva vigencia ANSI/ESD S20.20 completa.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closePopover();
                      onClose();
                      onStartInspection?.(station, 'VERIFICACION');
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-[var(--token-radius-md)] hover:bg-[var(--token-surface-subtle)] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--token-text-primary)]">Verificación Rápida</span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">Rutina</span>
                    </div>
                    <p className="text-[11px] text-[var(--token-text-muted)] mt-0.5">Control diario/por turno sin alterar vigencia.</p>
                  </button>
                </div>
              )}
            </AnchoredPopover>

            <AnchoredPopover
              className="w-80"
              renderTrigger={(triggerProps) => (
                <button
                  type="button"
                  {...triggerProps}
                  className="px-2.5 py-1.5 rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)] bg-[var(--token-surface-card)] hover:bg-[var(--token-surface-subtle)] text-[var(--token-text-primary)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <BrandIcon name="fileExport" size={13} />
                  <span>Exportar</span>
                </button>
              )}
            >
              {(closePopover) => (
                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-bold text-[var(--token-text-primary)]">Exportación Segmentada del Equipo</p>
                    <p className="text-[11px] text-[var(--token-text-muted)]">Descarga expediente oficial ANSI/ESD S20.20</p>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[var(--token-text-secondary)] block mb-1">Ventana Histórica</label>
                    <EnterpriseSelect
                      size="xs"
                      searchable={false}
                      value={exportDraft.time_scope}
                      disabled={!reportExportPolicy.allow_user_override_in_drawer}
                      onChange={(v) => setExportDraft((p) => ({ ...p, time_scope: v as ReportExportTimeScope }))}
                      options={[
                        { value: 'LAST_30_DAYS', label: 'Últimos 30 días' },
                        { value: 'LAST_90_DAYS', label: 'Últimos 90 días' },
                        { value: 'LAST_10_AUDITS', label: 'Últimas 10 evaluaciones' },
                        { value: 'LAST_12_MONTHS', label: 'Últimos 12 meses' },
                        { value: 'ALL_HISTORY', label: 'Historial completo' },
                      ]}
                    />
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={exportDraft.general_info} onChange={(e) => setExportDraft((p) => ({ ...p, general_info: e.target.checked }))} />
                      <span>1. Información General y Vigencia</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={exportDraft.technical_readings} onChange={(e) => setExportDraft((p) => ({ ...p, technical_readings: e.target.checked }))} />
                      <span>2. Lecturas Técnicas (Telemetría)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={exportDraft.capa_resolutions} onChange={(e) => setExportDraft((p) => ({ ...p, capa_resolutions: e.target.checked }))} />
                      <span>3. Historial de Resoluciones CAPA</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--token-border-subtle)]">
                    <button
                      type="button"
                      onClick={() => handleExport('PDF', closePopover)}
                      className="px-3 py-1.5 rounded-[var(--token-radius-md)] bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <BrandIcon name="filePdf" size={13} />
                      <span>Certificado</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport('XLSX', closePopover)}
                      className="px-3 py-1.5 rounded-[var(--token-radius-md)] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <BrandIcon name="fileExcel" size={13} />
                      <span>Excel / CSV</span>
                    </button>
                  </div>
                </div>
              )}
            </AnchoredPopover>
          </div>
        )
      }
    >
      {station && (
        <div className="space-y-4">
          {/* Banner de Cumplimiento Histórico + 3 Tarjetas Clave */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-slate-500 text-[10px]">
                Cumplimiento Histórico ({metrics.aprobadas}/{metrics.total} OK)
              </span>
              <span className="font-mono font-extrabold text-sm text-slate-900">
                {metrics.total > 0 ? `${metrics.pct}%` : 'S/D'}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  metrics.pct >= 85 ? 'bg-emerald-600' : metrics.pct >= 65 ? 'bg-amber-500' : 'bg-rose-600'
                }`}
                style={{ width: `${metrics.total > 0 ? metrics.pct : 0}%` }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-lg bg-white border border-slate-200 p-2">
                <span className="text-[10px] text-slate-500 block">Estatus</span>
                <span className="text-xs font-extrabold text-slate-900">{station.estado_auditoria}</span>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2">
                <span className="text-[10px] text-slate-500 block">Última Lectura</span>
                <span className="text-xs font-mono font-bold text-slate-900">{station.ultima_lectura || 'Sin registro'}</span>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2">
                <span className="text-[10px] text-slate-500 block">Vigencia</span>
                <span className="text-xs font-mono font-bold text-slate-900">{station.proxima_auditoria || 'N/A'}</span>
              </div>
            </div>
          </div>

          {/* 3 Pestañas Internas del Expediente */}
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            {([
              ['lecturas', `Lecturas (${stationAudits.length})`],
              ['general', 'Información General'],
              ['historial', `CAPA (${stationTickets.length})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setInnerTab(key)}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  innerTab === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {innerTab === 'lecturas' && (
            <div className="space-y-2">
              {stationAudits.length === 0 ? (
                <div className="rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                  Sin auditorías registradas para esta estación. Usa <strong>Inspeccionar</strong> para capturar la primera lectura.
                </div>
              ) : (
                stationAudits.map((au) => (
                  <div key={au.id_auditoria} className="rounded-xl border border-slate-200 bg-white p-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">{au.id_auditoria}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                          {au.modo_ejecucion || 'AUDITORIA'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {String(au.fecha).slice(0, 10)} · {au.auditor} {au.turno ? `· ${au.turno}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-slate-900">
                        {au.lectura_resumen || (au.valor_log10 != null ? `log10=${au.valor_log10}` : 'N/A')}
                      </div>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          au.dictamen === 'CUMPLE'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {au.dictamen}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {innerTab === 'general' && (
            <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 text-xs">
              <div className="px-3.5 py-2.5 flex justify-between">
                <span className="text-slate-500">Código Estación</span>
                <span className="font-mono font-bold text-slate-900">{station.id_activo}</span>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between">
                <span className="text-slate-500">Descripción</span>
                <span className="font-semibold text-slate-900">{station.descripcion}</span>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between">
                <span className="text-slate-500">Planta Industrial</span>
                <span className="font-semibold text-slate-900">{station.planta}</span>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between">
                <span className="text-slate-500">Área / Cuadrante EPA</span>
                <span className="font-semibold text-slate-900">{station.area}</span>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between">
                <span className="text-slate-500">Protocolo S20.20</span>
                <span className="font-semibold text-slate-900">{station.protocolo || 'ANSI/ESD S20.20'}</span>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between">
                <span className="text-slate-500">Tickets CAPA Abiertos</span>
                <span className="font-mono font-bold text-slate-900">{station.tickets_abiertos || 0}</span>
              </div>
            </div>
          )}

          {innerTab === 'historial' && (
            <div className="space-y-2">
              {stationTickets.length === 0 ? (
                <div className="rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                  Sin incidentes CAPA registrados para esta estación.
                </div>
              ) : (
                stationTickets.map((tk) => (
                  <div key={tk.id_ticket} className="rounded-xl border border-slate-200 bg-white p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900">{tk.id_ticket}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          tk.estado === 'CERRADO'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {tk.estado}
                      </span>
                    </div>
                    <p className="text-slate-700">{tk.sintoma_notas}</p>
                    {tk.causa_raiz && (
                      <p className="text-[11px] text-slate-500">
                        <strong>RCA:</strong> {tk.causa_raiz}
                      </p>
                    )}
                    {tk.medicion_cierre && (
                      <p className="text-[11px] font-mono text-emerald-700 font-semibold">
                        Cierre verificado: {tk.medicion_cierre}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </DrawerDialog>
  );
};
