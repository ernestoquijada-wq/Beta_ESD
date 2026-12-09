import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import { BrandIcon, Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { getGoogleWorkspaceSessionInfo } from '../../shared/utils/googleWorkspacePublisher';
import {
  DEFAULT_REPORT_TEMPLATE_CONFIG,
  exportTabularDatasetReport,
  getActiveReportTemplateConfig,
  renderTabularHtmlWithTemplate,
  setActiveReportTemplateConfig,
  type OperationalExportFormat,
  type ReportTemplateConfig,
  type TabularReportContext,
} from '../../shared/utils/multiFormatReportExporter';

const TEMPLATE_TOKENS: ReadonlyArray<{ token: string; desc: string }> = [
  { token: '{{TITULO_REPORTE}}', desc: 'Título del módulo o reporte' },
  { token: '{{EMPRESA}}', desc: 'Nombre corporativo configurado' },
  { token: '{{CODIGO_FORMATO}}', desc: 'Código controlado ISO (ej. FOR-ESD-014)' },
  { token: '{{FECHA_GENERACION}}', desc: 'Fecha y hora de emisión' },
  { token: '{{FILTROS_APLICADOS}}', desc: 'Criterios activos del Filtro Inteligente' },
  { token: '{{TOTAL_REGISTROS}}', desc: 'Cantidad de filas filtradas' },
  { token: '{{KPI_BLOQUE_HTML}}', desc: 'Tarjetas KPI estilizadas (HTML)' },
  { token: '{{KPI_RESUMEN_TEXTO}}', desc: 'Resumen KPI en texto plano' },
  { token: '{{TABLA_DATOS_HTML}}', desc: 'Tabla completa de datos (HTML)' },
  { token: '{{TABLA_DATOS_CSV}}', desc: 'Tabla en formato CSV' },
  { token: '{{TABLA_DATOS_MD}}', desc: 'Tabla en formato Markdown' },
  { token: '{{PIE_PAGINA}}', desc: 'Texto legal o confidencialidad' },
];

const STARTER_CUSTOM_TEMPLATE = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>{{TITULO_REPORTE}} — {{EMPRESA}}</title>
</head>
<body style="font-family: 'Segoe UI', Arial, sans-serif; margin: 28px; color: #0f172a;">
  <table style="width:100%; border-bottom: 3px solid #0F4C81; margin-bottom: 16px;">
    <tr>
      <td>
        <div style="font-size:11px; color:#64748b; font-weight:700;">{{EMPRESA}}</div>
        <h1 style="margin:4px 0; font-size:20px; color:#0F4C81;">{{TITULO_REPORTE}}</h1>
        <div style="font-size:11px; color:#475569;">Criterios: {{FILTROS_APLICADOS}}</div>
      </td>
      <td style="text-align:right; font-family:monospace; font-size:11px; color:#334155;">
        <div><strong>{{CODIGO_FORMATO}}</strong></div>
        <div>Emitido: {{FECHA_GENERACION}}</div>
        <div>Registros: {{TOTAL_REGISTROS}}</div>
      </td>
    </tr>
  </table>

  {{KPI_BLOQUE_HTML}}

  <h3 style="font-size:13px; color:#0F4C81; margin:16px 0 8px;">Detalle de Registros</h3>
  {{TABLA_DATOS_HTML}}

  <div style="margin-top:24px; padding-top:10px; border-top:1px solid #cbd5e1; font-size:11px; color:#64748b; display:flex; justify-content:space-between;">
    <span>{{PIE_PAGINA}}</span>
    <span>Firma Responsable Calidad: ___________________________</span>
  </div>
</body>
</html>`;

const SAMPLE_PREVIEW_CONTEXT: TabularReportContext = {
  filePrefix: 'ESD_Vista_Previa_Plantilla',
  title: 'Reporte Operativo de Estaciones ESD (Vista Previa)',
  filterSummary: 'Planta Guadalajara Guadalajara · Línea SMT Alta Velocidad · ANSI/ESD S20.20',
  generatedAt: new Date().toLocaleString('es-MX'),
  columns: ['ID Activo', 'Estación', 'Categoría', 'Área EPA', 'Estado', 'Última Lectura'],
  rows: [
    ['ESD-0001', 'Estación Soldadura Reflow SMT-01', 'Tapete', 'Línea SMT Alta Velocidad', 'CUMPLE', '1.4 × 10^7 Ω'],
    ['ESD-0002', 'Banco Pick & Place SMT-04', 'Tapete', 'Línea SMT Alta Velocidad', 'POR_VENCER', '9.1 × 10^8 Ω'],
    ['ESD-0003', 'Ionizador de Banco SIMCO-03', 'Ionizador', 'Línea SMT Alta Velocidad', 'FALLA', '+58 V (STM3.1)'],
  ],
  kpis: [
    { label: 'Total Activos', value: 3, accent: 'indigo' },
    { label: 'En Norma', value: 1, accent: 'emerald' },
    { label: 'Por Vencer', value: 1, accent: 'amber' },
    { label: 'Falla ESD', value: 1, accent: 'rose' },
  ],
};

export interface ReportTemplatesConfigPanelProps {
  onOpenSsoSettings?: () => void;
}

export const ReportTemplatesConfigPanel: React.FC<ReportTemplatesConfigPanelProps> = ({
  onOpenSsoSettings,
}) => {
  const { repositories, brandingTheme, revalidateWorkspace } = useEnterpriseContext();

  const persisted = (brandingTheme?.ui as Record<string, unknown> | undefined)?.report_template_config as
    | Partial<ReportTemplateConfig>
    | undefined;

  const [config, setConfig] = useState<ReportTemplateConfig>(() => ({
    ...getActiveReportTemplateConfig(),
    ...(persisted || {}),
  }));
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [googleSessionTick, setGoogleSessionTick] = useState(0);

  const googleSession = useMemo(
    () => getGoogleWorkspaceSessionInfo(config),
    [config, googleSessionTick]
  );

  useEffect(() => {
    if (persisted) {
      const merged = setActiveReportTemplateConfig(persisted);
      setConfig(merged);
    }
  }, [persisted]);

  const previewHtml = useMemo(
    () => renderTabularHtmlWithTemplate(SAMPLE_PREVIEW_CONTEXT, config),
    [config]
  );

  const handleUploadTemplateFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      if (!content.trim()) {
        toast.error('El archivo seleccionado está vacío.');
        return;
      }
      setConfig((prev) => ({
        ...prev,
        customTemplateName: file.name,
        customTemplateContent: content,
      }));
      toast.success(`Plantilla "${file.name}" cargada`, {
        description: 'Revisa la vista previa abajo y pulsa "Guardar Configuración" para aplicarla a todos los reportes.',
      });
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleInsertToken = (token: string) => {
    setConfig((prev) => ({
      ...prev,
      customTemplateName: prev.customTemplateName || 'Plantilla_Personalizada.html',
      customTemplateContent: `${prev.customTemplateContent || STARTER_CUSTOM_TEMPLATE}\n${token}`,
    }));
    navigator.clipboard?.writeText(token).catch(() => {});
    toast.info(`Variable ${token} copiada e insertada`);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      setActiveReportTemplateConfig(config);
      const res = await repositories.admin.saveBranding({
        ui: {
          report_template_config: config,
        },
      });
      if (res?.success) {
        toast.success('Configuración y plantilla de reportes guardada', {
          description: 'Todos los módulos (Centro de Control, Comercial, Soporte y Dirección) usarán este formato.',
        });
        await revalidateWorkspace({ forceRefresh: true });
      } else {
        toast.warning('Plantilla guardada localmente en este navegador');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTestExport = async (fmt: OperationalExportFormat) => {
    setActiveReportTemplateConfig(config);
    try {
      const res = await exportTabularDatasetReport(fmt, SAMPLE_PREVIEW_CONTEXT);
      setGoogleSessionTick((t) => t + 1);
      if (!res.requiresGoogleSetup) {
        toast.success(`Prueba ${res.fileName}`, { description: res.hint });
      }
    } catch (err) {
      toast.error('No se pudo completar la prueba de exportación', {
        description: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 border-t-[3px] border-t-[#0F4C81] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <BrandIcon name="filePdf" size={18} duotone badged />
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Plantillas y Configuración de Reportes Corporativos
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Define cómo se generan tus reportes en Excel, PDF, PowerPoint, Word, HTML y Google Workspace, o sube tu propio template corporativo para inyectar datos automáticamente.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setConfig((prev) => ({
                ...DEFAULT_REPORT_TEMPLATE_CONFIG,
                googleWorkspaceAuthMode: prev.googleWorkspaceAuthMode,
                googleOAuthClientId: prev.googleOAuthClientId,
                googleHostedDomain: prev.googleHostedDomain,
                googlePickerApiKey: prev.googlePickerApiKey,
                googleAppId: prev.googleAppId,
                googleDriveApiVersion: prev.googleDriveApiVersion,
                googleTargetFolderId: prev.googleTargetFolderId,
                googleTargetFolderName: prev.googleTargetFolderName,
                googleAutoCreateFolder: prev.googleAutoCreateFolder,
              }))
            }
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Restablecer Estándar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-xs font-bold cursor-pointer disabled:opacity-50 shadow-xs"
          >
            <BrandIcon name="check" size={13} />
            <span>{saving ? 'Guardando...' : 'Guardar Configuración'}</span>
          </button>
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* COLUMNA IZQUIERDA (5 cols): PARÁMETROS GENERALES Y SECCIONES */}
        <Card className="xl:col-span-5 p-4 space-y-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F4C81]">
            1. Identidad, Formato y Reglas de Generación
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Nombre Corporativo en Encabezados
              </label>
              <input
                type="text"
                value={config.companyName}
                onChange={(e) => setConfig({ ...config, companyName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Código de Formato Controlado (ISO)
              </label>
              <input
                type="text"
                value={config.documentControlCode}
                onChange={(e) => setConfig({ ...config, documentControlCode: e.target.value })}
                placeholder="Ej. FOR-ESD-014 Rev. 03"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Color Primario de Reportes
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={config.headerColorHex}
                  onChange={(e) => setConfig({ ...config, headerColorHex: e.target.value })}
                  className="h-8 w-12 rounded border border-slate-300 bg-white cursor-pointer"
                />
                <input
                  type="text"
                  value={config.headerColorHex}
                  onChange={(e) => setConfig({ ...config, headerColorHex: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Orientación PDF
              </label>
              <EnterpriseSelect
                value={config.pdfOrientation}
                onChange={(v) => setConfig({ ...config, pdfOrientation: v as 'landscape' | 'portrait' })}
                options={[
                  { value: 'landscape', label: 'Horizontal (Apaisado — más columnas)' },
                  { value: 'portrait', label: 'Vertical (Carta / A4 clásico)' },
                ]}
                searchable={false}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Pie de Página / Leyenda Normativa
              </label>
              <input
                type="text"
                value={config.footerText}
                onChange={(e) => setConfig({ ...config, footerText: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Secciones Incluidas en Reportes
            </div>
            {(
              [
                ['includeKpiSummary', 'Incluir cinta ejecutiva de KPIs'],
                ['includeFilterCriteria', 'Incluir resumen de filtros aplicados'],
                ['includeTimestamp', 'Incluir fecha y hora de emisión'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700">{label}</span>
                <Switch
                  size="sm"
                  checked={Boolean(config[key])}
                  onChange={(next) => setConfig({ ...config, [key]: next })}
                />
              </div>
            ))}
          </div>

          {/* ESTADO INFORMATIVO DE GOOGLE WORKSPACE (SOLO LECTURA — CONFIGURADO EN SSO) */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Estado de Google Workspace (Informativo)
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  googleSession.connected || googleSession.clientIdSource !== 'NONE'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                {googleSession.connected
                  ? '● Conectado'
                  : googleSession.clientIdSource !== 'NONE'
                    ? '● Disponible'
                    : 'No conectado'}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5">
              {googleSession.connected || googleSession.clientIdSource !== 'NONE' ? (
                <>
                  <div className="font-bold text-slate-800">
                    Google Sheets, Docs y Slides habilitados para la organización
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Destino en nube:{' '}
                    <strong>
                      {config.googleTargetFolderName
                        ? config.googleTargetFolderName
                        : config.googleAutoCreateFolder !== false
                          ? 'Carpeta "Reportes ESD Control"'
                          : 'Mi Unidad del usuario'}
                    </strong>
                    {googleSession.hostedDomain ? ` · Dominio @${googleSession.hostedDomain}` : ''}
                  </div>
                </>
              ) : (
                <>
                  <div className="font-bold text-slate-700">
                    Integración con Google Workspace no conectada
                  </div>
                  <div className="text-[11px] text-slate-500">
                    La vinculación con Google Drive y cuentas corporativas se administra exclusivamente desde <strong>SSO Entra ID &amp; BYOS</strong>.
                  </div>
                </>
              )}

              {onOpenSsoSettings && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={onOpenSsoSettings}
                    className="text-[11px] font-extrabold text-[#0F4C81] hover:underline cursor-pointer"
                  >
                    Administrar conexión en SSO Entra ID &amp; BYOS →
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Probar Generación en Vivo
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['XLSX', 'Excel (.xlsx)'],
                  ['PDF', 'PDF'],
                  ['PPTX', 'PowerPoint (.pptx)'],
                  ['DOC', 'Word (.doc)'],
                  ['HTML', 'HTML'],
                  ['GOOGLE_SHEETS', 'Google Sheets'],
                  ['GOOGLE_DOCS', 'Google Docs'],
                  ['GOOGLE_SLIDES', 'Google Slides'],
                ] as const
              ).map(([fmt, lbl]) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => void handleTestExport(fmt)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#0078D4] hover:bg-sky-50 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {/* COLUMNA DERECHA (7 cols): SUBIDA DE TEMPLATE PROPIO + PLACEHOLDERS + PREVIEW */}
        <Card className="xl:col-span-7 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F4C81]">
                2. Plantilla Personalizada del Cliente (Inyección de Datos)
              </h3>
              <p className="text-[11px] text-slate-500">
                Sube tu formato corporativo (.html, .htm, .md, .txt, .svg) con variables <code>{'{{...}}'}</code> para inyectar tablas y KPIs automáticamente.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">
                <BrandIcon name="upload" size={13} />
                <span>Subir Template</span>
                <input
                  type="file"
                  accept=".html,.htm,.md,.txt,.csv,.svg"
                  onChange={handleUploadTemplateFile}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  setConfig({
                    ...config,
                    customTemplateName: 'Plantilla_Corporativa_S2020.html',
                    customTemplateContent: STARTER_CUSTOM_TEMPLATE,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] text-xs font-bold cursor-pointer"
              >
                Cargar Ejemplo Editable
              </button>
              {config.customTemplateContent && (
                <button
                  type="button"
                  onClick={() =>
                    setConfig({
                      ...config,
                      customTemplateName: null,
                      customTemplateContent: null,
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                >
                  Quitar Template
                </button>
              )}
            </div>
          </div>

          {config.customTemplateName && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
              <span className="font-bold text-emerald-900">
                Plantilla activa: <span className="font-mono">{config.customTemplateName}</span>
              </span>
              <span className="text-[11px] text-emerald-700">
                Se aplicará a reportes HTML, Word y Google Docs
              </span>
            </div>
          )}

          {/* Variables disponibles */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-600">
              Variables dinámicas disponibles (haz clic para copiar/insertar):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_TOKENS.map((item) => (
                <button
                  key={item.token}
                  type="button"
                  title={item.desc}
                  onClick={() => handleInsertToken(item.token)}
                  className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:border-[#0078D4] hover:bg-sky-50 font-mono text-[10px] font-bold text-[#0F4C81] cursor-pointer"
                >
                  {item.token}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={8}
            value={config.customTemplateContent || ''}
            onChange={(e) =>
              setConfig({
                ...config,
                customTemplateName: config.customTemplateName || 'Plantilla_Personalizada.html',
                customTemplateContent: e.target.value,
              })
            }
            placeholder="Sube un archivo arriba o pulsa 'Cargar Ejemplo Editable' para personalizar el HTML/Markdown de tus reportes..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50/50 px-3 py-2 text-[11px] font-mono text-slate-800 focus:outline-none focus:border-[#0078D4]"
          />

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700">
                Vista Previa en Vivo (con datos insertados)
              </span>
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer"
              >
                {showPreview ? 'Ocultar vista previa' : 'Mostrar vista previa'}
              </button>
            </div>
            {showPreview && (
              <iframe
                title="Vista previa de plantilla de reportes"
                srcDoc={previewHtml}
                sandbox=""
                className="w-full h-[320px] rounded-xl border border-slate-200 bg-white"
              />
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};
