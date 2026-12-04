import React from 'react';
import { getGoogleWorkspaceSessionInfo } from '../utils/googleWorkspacePublisher';
import {
  getActiveReportTemplateConfig,
  type OperationalExportFormat,
} from '../utils/multiFormatReportExporter';

export interface ReportExportMenuContentProps {
  countLabel: string;
  subtitle?: string;
  onSelectFormat: (format: OperationalExportFormat) => void;
}

const OFFICE_FORMATS: ReadonlyArray<
  readonly [OperationalExportFormat, string, string, string]
> = [
  ['XLSX', 'Excel (.xlsx)', 'Libro multi-hoja (Datos + KPI)', 'bg-emerald-50 text-emerald-700'],
  ['PDF', 'PDF Ejecutivo (.pdf)', 'Reporte corporativo controlado', 'bg-rose-50 text-rose-700'],
  ['PPTX', 'PowerPoint (.pptx)', 'Portada KPI y tablas nativas', 'bg-orange-50 text-orange-700'],
  ['DOC', 'Word (.doc)', 'Documento editable / plantilla', 'bg-blue-50 text-blue-700'],
  ['HTML', 'HTML Interactivo (.html)', 'Reporte web / plantilla propia', 'bg-sky-50 text-[#0f4c81]'],
];

/**
 * Contenido unificado del menú de exportación multi-formato (Descargas Directas + Google Workspace).
 * Muestra únicamente lenguaje de negocio limpio para el usuario final (sin términos técnicos de SSO/OAuth).
 */
export const ReportExportMenuContent: React.FC<ReportExportMenuContentProps> = ({
  countLabel,
  subtitle,
  onSelectFormat,
}) => {
  const cfg = getActiveReportTemplateConfig();
  const session = getGoogleWorkspaceSessionInfo(cfg);

  const isAvailable = session.connected || session.clientIdSource !== 'NONE';
  const badgeText = session.connected
    ? '● Conectado'
    : isAvailable
      ? 'Disponible'
      : 'No conectado';

  const badgeClass = session.connected
    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
    : isAvailable
      ? 'bg-sky-50 text-[#0F4C81] border border-sky-200'
      : 'bg-slate-100 text-slate-600 border border-slate-200';

  const folderLabel = cfg.googleTargetFolderName
    ? `en "${cfg.googleTargetFolderName}"`
    : 'en tu Google Drive';

  const googleFormats: ReadonlyArray<
    readonly [OperationalExportFormat, string, string, string, string]
  > = [
    [
      'GOOGLE_SHEETS',
      'Google Sheets',
      `Crea y abre hoja de cálculo ${folderLabel}`,
      'bg-emerald-100 text-emerald-800',
      'GS',
    ],
    [
      'GOOGLE_DOCS',
      'Google Docs',
      `Crea y abre documento ${folderLabel}`,
      'bg-blue-100 text-blue-800',
      'GD',
    ],
    [
      'GOOGLE_SLIDES',
      'Google Slides',
      `Crea y abre presentación ${folderLabel}`,
      'bg-amber-100 text-amber-800',
      'SL',
    ],
  ];

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="px-2 py-1 border-b border-slate-100">
        <div className="font-extrabold text-slate-800">{countLabel}</div>
        {subtitle && <div className="text-[11px] text-slate-500 truncate">{subtitle}</div>}
      </div>

      <div className="space-y-1">
        <div className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          Descargas Directas (Office y Web)
        </div>
        {OFFICE_FORMATS.map(([fmt, lbl, desc, pill]) => (
          <button
            key={fmt}
            type="button"
            onClick={() => onSelectFormat(fmt)}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-left cursor-pointer transition-colors"
          >
            <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold ${pill}`}>
              {fmt}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-slate-800">{lbl}</span>
              <span className="block text-[10px] text-slate-500 truncate">{desc}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="space-y-1 pt-1.5 border-t border-slate-100">
        <div className="px-2 flex items-center justify-between gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            Google Workspace (Tu Nube)
          </span>
          <span
            title={session.email ? `Conectado como ${session.email}` : undefined}
            className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold ${badgeClass}`}
          >
            {badgeText}
          </span>
        </div>
        {googleFormats.map(([fmt, lbl, desc, pill, code]) => (
          <button
            key={fmt}
            type="button"
            onClick={() => onSelectFormat(fmt)}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-left cursor-pointer transition-colors"
          >
            <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold ${pill}`}>
              {code}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-slate-800">{lbl}</span>
              <span className="block text-[10px] text-slate-500 truncate">{desc}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
