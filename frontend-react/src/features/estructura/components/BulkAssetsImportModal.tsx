import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type {
  BulkAssetImportAction,
  BulkAssetImportCommitResult,
  BulkAssetImportPreviewResult,
  BulkAssetImportRowInput,
  CustomFieldDefinitionDto,
  DashboardStationDto,
  GroupAuditScheduleDto,
  OrgHierarchyNodeDto,
  QualityProtocolPayload,
  TopologyLevelSpecDto,
} from '../../../core/types/domain';
import {
  TOPOLOGY_PRESET_LEVELS,
  parseCsvMatrix,
  parseXlsxArrayBuffer,
} from '../../../../../src/domain/services/EnterpriseIamOrgService';
import {
  buildBulkAssetErrorWorkbookSheets,
  buildBulkAssetTemplateCsv,
  buildBulkAssetTemplateSheets,
  mapMatrixToBulkAssetRows,
} from '../../../../../src/domain/services/BulkAssetImportService';
import { downloadXlsxWorkbook } from '../../../shared/utils/xlsxExporter';

const ADMIN_AUTO_CREATE_ROLES = new Set(['SAAS_OWNER', 'CLIENT_ADMIN', 'ADMIN', 'ADMIN_PLANTA']);

export interface BulkAssetsImportModalProps {
  open: boolean;
  orgNodes: OrgHierarchyNodeDto[];
  protocols: QualityProtocolPayload[];
  customFieldDefs?: CustomFieldDefinitionDto[];
  onClose: () => void;
  onCommitted: () => Promise<void> | void;
  onOpenLabelStudioForAssets: (assets: DashboardStationDto[]) => void;
}

type FilterKey = 'ALL' | BulkAssetImportAction;

export const BulkAssetsImportModal: React.FC<BulkAssetsImportModalProps> = ({
  open,
  orgNodes,
  protocols,
  customFieldDefs = [],
  onClose,
  onCommitted,
  onOpenLabelStudioForAssets,
}) => {
  const { repositories, session } = useEnterpriseContext();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [levels, setLevels] = useState<TopologyLevelSpecDto[]>(TOPOLOGY_PRESET_LEVELS.INDUSTRIAL_5);
  const [schedules, setSchedules] = useState<GroupAuditScheduleDto[]>([]);
  const [parsedRows, setParsedRows] = useState<BulkAssetImportRowInput[]>([]);
  const [fileName, setFileName] = useState('');
  const [csvPaste, setCsvPaste] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);

  const [autoAssignPlanChecklist, setAutoAssignPlanChecklist] = useState(true);
  const [autoCreateMissingLocs, setAutoCreateMissingLocs] = useState(false);

  const [preview, setPreview] = useState<BulkAssetImportPreviewResult | null>(null);
  const [commitResult, setCommitResult] = useState<BulkAssetImportCommitResult | null>(null);
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [labelScope, setLabelScope] = useState<'ONLY_NEW' | 'ALL_COMMITTED'>('ALL_COMMITTED');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);

  const isAdminRole = ADMIN_AUTO_CREATE_ROLES.has(String(session?.rol || '').trim().toUpperCase());

  useEffect(() => {
    if (!open) return;
    repositories.iamOrg
      .getOverview()
      .then((res) => {
        if (res?.success) {
          if (res.topology_schema?.levels?.length) {
            setLevels([...res.topology_schema.levels].sort((a, b) => a.depth - b.depth));
          }
          setSchedules(res.group_audit_schedules || []);
        }
      })
      .catch(() => {});
  }, [open, repositories]);

  const resetWizard = () => {
    setStep(1);
    setParsedRows([]);
    setFileName('');
    setCsvPaste('');
    setPreview(null);
    setCommitResult(null);
    setFilter('ALL');
  };

  const runPreview = async (
    rowsToAnalyze: BulkAssetImportRowInput[],
    nextAutoCreate = autoCreateMissingLocs,
    nextAutoChecklist = autoAssignPlanChecklist
  ) => {
    if (!repositories.assets.previewBulkAssetsImport) {
      toast.error('El servicio de vista previa masiva no está disponible.');
      return;
    }
    if (rowsToAnalyze.length === 0) {
      toast.warning('El archivo no contiene filas válidas de activos.');
      return;
    }
    setLoadingPreview(true);
    try {
      const res = await repositories.assets.previewBulkAssetsImport({
        rows: rowsToAnalyze,
        options: {
          auto_create_missing_locations: isAdminRole && nextAutoCreate,
          auto_assign_plan_checklist: nextAutoChecklist,
        },
      });
      if (res?.success) {
        setPreview(res);
        setFilter('ALL');
        setStep(2);
      } else {
        toast.error(res?.error || 'No se pudo analizar el archivo.');
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al analizar el archivo.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const lower = file.name.toLowerCase();
      let matrix: string[][];
      if (lower.endsWith('.xlsx')) {
        const buf = await file.arrayBuffer();
        matrix = await parseXlsxArrayBuffer(buf);
      } else {
        const text = await file.text();
        matrix = parseCsvMatrix(text);
      }
      const mapped = mapMatrixToBulkAssetRows(matrix, levels, customFieldDefs);
      if (mapped.length === 0) {
        toast.warning('No se detectaron filas de activos debajo del encabezado.');
        return;
      }
      setParsedRows(mapped);
      await runPreview(mapped);
    } catch (err: unknown) {
      toast.error('No se pudo leer el archivo Excel/CSV', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleAnalyzePaste = async () => {
    if (!csvPaste.trim()) return;
    const matrix = parseCsvMatrix(csvPaste);
    const mapped = mapMatrixToBulkAssetRows(matrix, levels, customFieldDefs);
    setFileName('Pegado_Rapido_CSV');
    setParsedRows(mapped);
    await runPreview(mapped);
  };

  const handleDownloadTemplateXlsx = () => {
    const sheets = buildBulkAssetTemplateSheets({
      levels,
      orgNodes,
      protocols,
      schedules,
      customFieldDefs,
    });
    downloadXlsxWorkbook(`Plantilla_Activos_ESD_${levels.length}Niveles.xlsx`, sheets);
    toast.success(`Plantilla Excel (${levels.length} niveles · 3 hojas) descargada`);
  };

  const handleDownloadTemplateCsv = () => {
    const csv = buildBulkAssetTemplateCsv({
      levels,
      orgNodes,
      protocols,
      schedules,
      customFieldDefs,
    });
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Plantilla_Activos_ESD_${levels.length}Niveles.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success('Plantilla CSV descargada');
  };

  const handleDownloadErrorExcel = () => {
    const errorRows = (commitResult?.error_rows || preview?.rows || []).filter(
      (r) => r.action === 'ERROR'
    );
    if (errorRows.length === 0) return;
    const sheets = buildBulkAssetErrorWorkbookSheets(errorRows, levels, customFieldDefs);
    downloadXlsxWorkbook(`Activos_Con_Errores_${errorRows.length}_filas.xlsx`, sheets);
    toast.info(`Excel descargado con ${errorRows.length} fila(s) con error y motivo detallado`);
  };

  const handleCommit = async () => {
    if (!repositories.assets.commitBulkAssetsImport || parsedRows.length === 0) return;
    setCommitting(true);
    try {
      const res = await repositories.assets.commitBulkAssetsImport({
        rows: parsedRows,
        options: {
          auto_create_missing_locations: isAdminRole && autoCreateMissingLocs,
          auto_assign_plan_checklist: autoAssignPlanChecklist,
        },
      });
      if (res?.success) {
        setCommitResult(res);
        setLabelScope(res.created_count > 0 && res.updated_count === 0 ? 'ONLY_NEW' : 'ALL_COMMITTED');
        setStep(3);
        toast.success(
          `Lote ${res.batch_id}: ${res.created_count} creados y ${res.updated_count} actualizados`
        );
        await onCommitted();
      } else {
        toast.error(res?.error || 'No se pudo completar la importación.');
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al confirmar importación.');
    } finally {
      setCommitting(false);
    }
  };

  const visiblePreviewRows = useMemo(() => {
    const list = preview?.rows || [];
    return filter === 'ALL' ? list : list.filter((r) => r.action === filter);
  }, [preview, filter]);

  if (!open) return null;

  const validToCommitCount = (preview?.summary.create_count || 0) + (preview?.summary.update_count || 0);
  const labelBatchAssets =
    labelScope === 'ONLY_NEW'
      ? commitResult?.created_assets || []
      : commitResult?.committed_assets || [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Alta y Actualización Masiva de Activos"
    >
      <div className="w-full max-w-6xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Alta y Actualización Masiva de Activos (Excel / CSV)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Adaptado a tus <strong>{levels.length} niveles de estructura</strong> · Validación de ubicaciones · Herencia de Checklist por plan · Etiquetas QR en lote.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-500 font-bold cursor-pointer"
            aria-label="Cerrar asistente"
          >
            ✕
          </button>
        </div>

        {/* Barra de 3 Pasos */}
        <div className="px-6 py-2.5 bg-gradient-to-r from-[#eef4fb] via-[#f4f7fb] to-[#eef4fb] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
          <div className="flex items-center gap-2">
            {(
              [
                [1, '1. Plantilla y Carga'],
                [2, '2. Vista Previa (Antes → Después)'],
                [3, '3. Resultado y Etiquetas QR'],
              ] as const
            ).map(([num, lbl], idx) => (
              <React.Fragment key={num}>
                {idx > 0 && <span className="text-slate-400 font-bold">→</span>}
                <span
                  className={`px-3 py-1 rounded-lg font-bold ${
                    step === num
                      ? 'bg-[#0F4C81] text-white shadow-xs'
                      : num < step
                      ? 'bg-white text-emerald-700 border border-emerald-200'
                      : 'bg-white/70 text-slate-500 border border-slate-200'
                  }`}
                >
                  {lbl}
                </span>
              </React.Fragment>
            ))}
          </div>
          {fileName && (
            <span className="text-[11px] font-mono text-slate-600">
              Archivo: <strong>{fileName}</strong>
            </span>
          )}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {step === 1 && (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Niveles de Estructura Activos ({levels.length} columnas dinámicas)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Niveles con <strong>✓ Ancla</strong> permiten alojar equipos directamente
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {levels.map((l, i) => (
                    <React.Fragment key={l.depth}>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                          l.anchor_assets
                            ? 'bg-[#eef4fb] border-blue-200 text-[#0F4C81] font-bold'
                            : 'bg-white border-slate-200 text-slate-600 font-semibold'
                        }`}
                      >
                        <span className="text-[10px] opacity-70">N{l.depth}</span>
                        <span>{l.label}</span>
                        {l.anchor_assets && (
                          <span className="text-[10px] text-emerald-700 font-extrabold">✓ Ancla</span>
                        )}
                      </span>
                      {i < levels.length - 1 && <span className="text-slate-400">→</span>}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      1. Descarga tu Plantilla Inteligente (3 Hojas)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Incluye <strong>Hoja 1 (Activos)</strong> con tus {levels.length} niveles,{' '}
                      <strong>Hoja 2 (Catálogo Ubicaciones)</strong> y{' '}
                      <strong>Hoja 3 (Protocolos y Planes)</strong>.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadTemplateXlsx}
                      className="px-4 py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0c3d68] text-white text-xs font-bold cursor-pointer shadow-xs"
                    >
                      ↓ Descargar Excel (.xlsx · 3 hojas)
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadTemplateCsv}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      ↓ Descargar CSV
                    </button>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 space-y-1">
                    <div>
                      • Deja <strong>ID Activo vacío</strong> para generar folios automáticos según cada sede.
                    </div>
                    <div>
                      • Coloca un <strong>ID Activo existente</strong> para actualizar sus datos con comparativo Antes → Después.
                    </div>
                    <div>
                      • Si omites el protocolo en un activo nuevo, se heredará el Checklist del plan activo de su zona.
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      2. Sube tu archivo Excel (.xlsx) o CSV
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Compatible con Microsoft Excel, Google Sheets y LibreOffice.
                    </p>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <button
                    type="button"
                    disabled={loadingPreview}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full rounded-xl border-2 border-dashed border-[#0F4C81]/40 bg-[#f4f8fc] hover:bg-[#eef4fb] p-5 text-center space-y-1.5 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <div className="text-xs font-extrabold text-[#0F4C81]">
                      {loadingPreview ? 'Analizando archivo...' : '↑ Seleccionar archivo .xlsx o .csv'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Analizará ubicaciones, folios y planes activos antes de guardar cambios
                    </div>
                  </button>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-xs">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoAssignPlanChecklist}
                        onChange={(e) => setAutoAssignPlanChecklist(e.target.checked)}
                        className="mt-0.5 w-3.5 h-3.5 accent-[#0F4C81]"
                      />
                      <span>
                        <strong className="text-slate-800">Asignar Checklist del plan activo</strong>
                        <span className="block text-[11px] text-slate-500">
                          Hereda el protocolo del plan activo si la fila nueva viene sin Checklist.
                        </span>
                      </span>
                    </label>

                    {isAdminRole && (
                      <label className="flex items-start gap-2 cursor-pointer pt-1.5 border-t border-slate-200">
                        <input
                          type="checkbox"
                          checked={autoCreateMissingLocs}
                          onChange={(e) => setAutoCreateMissingLocs(e.target.checked)}
                          className="mt-0.5 w-3.5 h-3.5 accent-amber-600"
                        />
                        <span>
                          <strong className="text-slate-800">Crear automáticamente ubicaciones faltantes</strong>
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                            Solo Admin
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            Por defecto se aplica validación estricta (rechaza niveles inexistentes).
                          </span>
                        </span>
                      </label>
                    )}
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowPasteBox((v) => !v)}
                      className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer"
                    >
                      {showPasteBox ? 'Ocultar pegado rápido CSV' : 'O pegar contenido CSV manualmente'}
                    </button>
                    {showPasteBox && (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={4}
                          value={csvPaste}
                          onChange={(e) => setCsvPaste(e.target.value)}
                          placeholder="Pega aquí encabezados y filas separadas por coma o tabulador..."
                          className="w-full rounded-lg border border-slate-300 p-2 font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          disabled={loadingPreview || !csvPaste.trim()}
                          onClick={handleAnalyzePaste}
                          className="px-3.5 py-1.5 rounded-lg bg-[#0F4C81] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          Analizar texto pegado →
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 2 && preview && (
            <>
              {preview.quota.exceeded && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900">
                  ⚠ {preview.error}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {(
                  [
                    ['ALL', 'Total analizadas', preview.summary.total_rows, 'text-slate-600'],
                    ['CREATE', 'Nuevos activos', preview.summary.create_count, 'text-emerald-700'],
                    ['UPDATE', 'Actualizaciones', preview.summary.update_count, 'text-sky-700'],
                    ['UNCHANGED', 'Sin cambios', preview.summary.unchanged_count, 'text-slate-500'],
                    ['ERROR', 'Con error (omitidas)', preview.summary.error_count, 'text-rose-700'],
                  ] as const
                ).map(([key, lbl, count, tone]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-xl border p-3 text-left cursor-pointer transition-all ${
                      filter === key
                        ? 'border-[#0F4C81] bg-[#eef4fb] ring-1 ring-[#0F4C81]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className={`text-[11px] font-bold ${tone}`}>{lbl}</div>
                    <div className="text-xl font-black text-slate-900 mt-0.5 tabular-nums">{count}</div>
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                    ✓ {preview.summary.plans_linked_count} activos vinculados a planes activos
                  </span>
                  {preview.quota.max_assets && (
                    <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                      Cuota proyectada: <strong>{preview.quota.projected_active}</strong> / {preview.quota.max_assets}
                    </span>
                  )}
                  {isAdminRole && (
                    <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoCreateMissingLocs}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setAutoCreateMissingLocs(next);
                          void runPreview(parsedRows, next, autoAssignPlanChecklist);
                        }}
                        className="w-3.5 h-3.5 accent-amber-600"
                      />
                      <span>Crear ubicaciones faltantes (Solo Admin)</span>
                    </label>
                  )}
                </div>

                {preview.summary.error_count > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadErrorExcel}
                    className="px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold cursor-pointer"
                  >
                    ↓ Descargar Excel con {preview.summary.error_count} fila(s) con error
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500 text-left">
                      <th className="px-3 py-2.5">Fila</th>
                      <th className="px-3 py-2.5">Acción</th>
                      <th className="px-3 py-2.5">Folio Activo</th>
                      <th className="px-3 py-2.5">Equipo y Ubicación</th>
                      <th className="px-3 py-2.5">Comparativo Antes → Después / Detalle</th>
                      <th className="px-3 py-2.5">Planes Activos y Checklist</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {visiblePreviewRows.map((r) => (
                      <tr key={`${r.row_number}-${r.resolved_id_activo}`} className={r.action === 'ERROR' ? 'bg-rose-50/40' : 'hover:bg-slate-50/60'}>
                        <td className="px-3 py-2.5 font-mono font-bold text-slate-500 align-top">#{r.row_number}</td>
                        <td className="px-3 py-2.5 align-top">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                              r.action === 'CREATE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.action === 'UPDATE'
                                ? 'bg-sky-100 text-sky-800'
                                : r.action === 'UNCHANGED'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {r.action === 'CREATE'
                              ? 'NUEVO'
                              : r.action === 'UPDATE'
                              ? 'ACTUALIZAR'
                              : r.action === 'UNCHANGED'
                              ? 'SIN CAMBIOS'
                              : 'ERROR'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 align-top whitespace-nowrap">
                          <div className="font-mono font-extrabold text-slate-900">{r.resolved_id_activo}</div>
                          <div className="text-[10px] text-slate-400">
                            {r.auto_generated_id ? 'Auto por sede' : r.input_id_activo || '—'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <div className="font-bold text-slate-900">{r.descripcion || '—'}</div>
                          <div className="text-[11px] text-slate-500">
                            {r.tipo_activo} ·{' '}
                            <code className="font-mono text-[10px] text-[#0F4C81]">{r.org_node_path || '—'}</code>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-top space-y-1 max-w-[340px]">
                          {r.errors.map((errMsg, idx) => (
                            <div key={idx} className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800">
                              ✕ {errMsg}
                            </div>
                          ))}
                          {r.diffs.map((d, idx) => (
                            <div key={idx} className="text-[11px] flex flex-wrap items-center gap-1">
                              <span className="font-bold text-slate-600">{d.label}:</span>
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 line-through">{d.before}</span>
                              <span className="text-slate-400">→</span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold">{d.after}</span>
                            </div>
                          ))}
                          {r.warnings.map((w, idx) => (
                            <div key={idx} className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                              ⚡ {w}
                            </div>
                          ))}
                        </td>
                        <td className="px-3 py-2.5 align-top space-y-1">
                          <div className="text-[11px] font-semibold text-slate-800">
                            {r.protocolo_nombre}
                            {r.checklist_auto_assigned && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">
                                Auto por plan
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {r.matched_plans.map((mp) => (
                              <span key={mp.schedule_id} className="px-1.5 py-0.5 rounded bg-[#eef4fb] text-[#0F4C81] text-[10px] font-bold">
                                {mp.nombre}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {step === 3 && commitResult && (
            <>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-extrabold text-emerald-950">
                    ✓ Importación Masiva Completada · Lote #{commitResult.batch_id}
                  </div>
                  <div className="text-xs text-emerald-800">
                    <strong>{commitResult.created_count} activos creados</strong> ·{' '}
                    <strong>{commitResult.updated_count} actualizados (con historial inmutable)</strong> ·{' '}
                    <strong>{commitResult.plans_linked_count} vinculados a planes activos</strong>
                    {commitResult.created_nodes_count > 0 && (
                      <> · <strong>{commitResult.created_nodes_count} ubicaciones creadas</strong></>
                    )}
                    .
                  </div>
                </div>
                {commitResult.skipped_error_count > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadErrorExcel}
                    className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-rose-700 text-xs font-bold cursor-pointer"
                  >
                    ↓ Descargar Excel de {commitResult.skipped_error_count} error(es) omitidos
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Impresión en Lote de Etiquetas QR / Code 128
                    </h3>
                    <p className="text-xs text-slate-500">
                      Abre directamente el Estudio de Etiquetas (térmica 1-Up o hoja Carta N-Up) con los activos importados.
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setLabelScope('ONLY_NEW')}
                      className={`px-3 py-1 rounded-md cursor-pointer ${
                        labelScope === 'ONLY_NEW' ? 'bg-[#0F4C81] text-white' : 'text-slate-600'
                      }`}
                    >
                      Solo nuevos ({commitResult.created_count})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLabelScope('ALL_COMMITTED')}
                      className={`px-3 py-1 rounded-md cursor-pointer ${
                        labelScope === 'ALL_COMMITTED' ? 'bg-[#0F4C81] text-white' : 'text-slate-600'
                      }`}
                    >
                      Nuevos + Actualizados ({commitResult.committed_assets.length})
                    </button>
                  </div>
                </div>

                {labelBatchAssets.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                    {labelBatchAssets.slice(0, 12).map((a) => (
                      <div key={a.id_activo} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 flex items-center gap-2.5">
                        <div className="w-11 h-11 rounded-lg bg-slate-900 text-white grid place-items-center shrink-0 font-mono text-[9px] font-bold">
                          QR
                        </div>
                        <div className="min-w-0">
                          <div className="font-mono font-extrabold text-xs text-slate-900">{a.id_activo}</div>
                          <div className="text-[11px] font-semibold text-slate-700 truncate">{a.descripcion}</div>
                          <div className="text-[10px] text-slate-500 truncate">{a.org_node_path || a.nombre_area}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={resetWizard}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Realizar otra carga masiva
                  </button>
                  <button
                    type="button"
                    disabled={labelBatchAssets.length === 0}
                    onClick={() => {
                      onClose();
                      onOpenLabelStudioForAssets(labelBatchAssets);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#0F4C81] hover:bg-[#0c3d68] text-white text-xs font-bold cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    Imprimir Etiquetas QR / Code 128 ({labelBatchAssets.length} activos)
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer para Paso 2 */}
        {step === 2 && preview && (
          <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              ← Volver a subir archivo
            </button>
            <button
              type="button"
              disabled={committing || validToCommitCount === 0 || preview.quota.exceeded}
              onClick={handleCommit}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs disabled:opacity-50"
            >
              {committing
                ? 'Importando lote...'
                : `✓ Confirmar e Importar ${validToCommitCount} filas válidas (${preview.summary.create_count} nuevos · ${preview.summary.update_count} actualizados) →`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
