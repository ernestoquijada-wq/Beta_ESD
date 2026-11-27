import React, { useEffect, useState } from 'react';
import {
  AnchoredPopover,
  BrandIcon,
  DrawerDialog,
} from '../../../shared/ui/EnterpriseDesignSystem';
import type {
  InspectionExecutionMode,
  ReportExportFormat,
  ReportExportPolicy,
  ReportExportTimeScope,
  SegmentedStationExportRequest,
} from '../../../core/types/domain';
import type { DashboardStationSummary } from '../types';

export interface StationInspectorDrawerProps {
  station: DashboardStationSummary | null;
  reportExportPolicy: ReportExportPolicy;
  onClose: () => void;
  onStartInspection?: (
    station: DashboardStationSummary,
    mode: InspectionExecutionMode
  ) => void;
  onExportSegmentedReport?: (request: SegmentedStationExportRequest) => void;
}

/**
 * Off-Canvas Drawer nativo en Top Layer (`<dialog>.showModal()`)
 * con Popover API + CSS Anchor Positioning para:
 * 1) Flujo Unificado de Inspección (*¿Realizar Auditoría o Verificación?*)
 * 2) Motor de Exportación Configurable y Segmentado (PDF / Excel)
 */
export const StationInspectorDrawer: React.FC<StationInspectorDrawerProps> = ({
  station,
  reportExportPolicy,
  onClose,
  onStartInspection,
  onExportSegmentedReport,
}) => {
  const [exportDraft, setExportDraft] = useState({
    time_scope: reportExportPolicy.time_scope,
    general_info: reportExportPolicy.sections.general_info,
    technical_readings: reportExportPolicy.sections.technical_readings,
    capa_resolutions: reportExportPolicy.sections.capa_resolutions,
  });

  // Sincroniza borrador cuando cambia estación o política desde backend
  useEffect(() => {
    setExportDraft({
      time_scope: reportExportPolicy.time_scope,
      general_info: reportExportPolicy.sections.general_info,
      technical_readings: reportExportPolicy.sections.technical_readings,
      capa_resolutions: reportExportPolicy.sections.capa_resolutions,
    });
  }, [station?.id_activo, reportExportPolicy]);

  const handleExport = (format: ReportExportFormat, closePopover: () => void) => {
    if (!station) return;
    closePopover();
    if (onExportSegmentedReport) {
      onExportSegmentedReport({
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
    }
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
                      <span className="text-xs font-bold text-[var(--token-text-primary)]">
                        Auditoría Normativa
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                        Certifica
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--token-text-muted)] mt-0.5">
                      Renueva vigencia ANSI/ESD S20.20 completa.
                    </p>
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
                      <span className="text-xs font-bold text-[var(--token-text-primary)]">
                        Verificación Rápida
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">
                        Rutina
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--token-text-muted)] mt-0.5">
                      Control diario/por turno sin alterar vigencia.
                    </p>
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
                    <p className="text-xs font-bold text-[var(--token-text-primary)]">
                      Exportación Segmentada del Equipo
                    </p>
                    <p className="text-[11px] text-[var(--token-text-muted)]">
                      Selecciona alcance histórico y secciones del expediente
                    </p>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-[var(--token-text-secondary)] block mb-1">
                      Ventana Histórica
                    </label>
                    <select
                      value={exportDraft.time_scope}
                      disabled={!reportExportPolicy.allow_user_override_in_drawer}
                      onChange={(e) =>
                        setExportDraft((prev) => ({
                          ...prev,
                          time_scope: e.target.value as ReportExportTimeScope,
                        }))
                      }
                      className="w-full rounded-[var(--token-radius-md)] border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--token-text-primary)] disabled:opacity-60"
                    >
                      <option value="LAST_30_DAYS">Últimos 30 días</option>
                      <option value="LAST_90_DAYS">Últimos 90 días</option>
                      <option value="LAST_10_AUDITS">Últimas 10 evaluaciones</option>
                      <option value="LAST_12_MONTHS">Últimos 12 meses</option>
                      <option value="ALL_HISTORY">Historial completo</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-[var(--token-text-secondary)] block">
                      Secciones Incluidas
                    </span>
                    <label className="flex items-center gap-2 text-xs text-[var(--token-text-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportDraft.general_info}
                        disabled={!reportExportPolicy.allow_user_override_in_drawer}
                        onChange={(e) =>
                          setExportDraft((p) => ({ ...p, general_info: e.target.checked }))
                        }
                      />
                      <span>1. Información General y Vigencia</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[var(--token-text-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportDraft.technical_readings}
                        disabled={!reportExportPolicy.allow_user_override_in_drawer}
                        onChange={(e) =>
                          setExportDraft((p) => ({ ...p, technical_readings: e.target.checked }))
                        }
                      />
                      <span>2. Lecturas Técnicas (Telemetría)</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[var(--token-text-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportDraft.capa_resolutions}
                        disabled={!reportExportPolicy.allow_user_override_in_drawer}
                        onChange={(e) =>
                          setExportDraft((p) => ({ ...p, capa_resolutions: e.target.checked }))
                        }
                      />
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
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport('EXCEL', closePopover)}
                      className="px-3 py-1.5 rounded-[var(--token-radius-md)] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <BrandIcon name="fileExcel" size={13} />
                      <span>Excel</span>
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="p-3 rounded-[var(--token-radius-lg)] bg-[var(--token-surface-card)] border border-[var(--token-border-subtle)]">
              <span className="text-[11px] font-medium text-[var(--token-text-muted)] block">
                Estatus Normativo
              </span>
              <span className="text-sm font-bold text-[var(--token-text-primary)]">
                {station.estado_auditoria}
              </span>
            </div>
            <div className="p-3 rounded-[var(--token-radius-lg)] bg-[var(--token-surface-card)] border border-[var(--token-border-subtle)]">
              <span className="text-[11px] font-medium text-[var(--token-text-muted)] block">
                Última Telemetría
              </span>
              <span className="text-sm font-bold font-mono text-[var(--token-text-primary)] tabular-nums">
                {station.ultima_lectura || 'Sin registro'}
              </span>
            </div>
            <div className="p-3 rounded-[var(--token-radius-lg)] bg-[var(--token-surface-card)] border border-[var(--token-border-subtle)]">
              <span className="text-[11px] font-medium text-[var(--token-text-muted)] block">
                Próxima Vigencia
              </span>
              <span className="text-sm font-bold font-mono text-[var(--token-text-primary)] tabular-nums">
                {station.proxima_auditoria || 'N/A'}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-[var(--token-radius-lg)] bg-[var(--token-surface-card)] border border-[var(--token-border-subtle)]">
            <h4 className="text-xs font-bold text-[var(--token-text-primary)] mb-1">
              Interacción directa (Zero Redundancy UI)
            </h4>
            <p className="text-xs text-[var(--token-text-muted)] leading-relaxed">
              Usa <strong>Inspeccionar</strong> en la cabecera para elegir entre Auditoría
              Normativa (certifica vigencia ANSI/ESD S20.20) o Verificación Rápida, o presiona{' '}
              <strong>Exportar</strong> para emitir reportes segmentados sin sobrecargar la tabla principal.
            </p>
          </div>
        </div>
      )}
    </DrawerDialog>
  );
};
