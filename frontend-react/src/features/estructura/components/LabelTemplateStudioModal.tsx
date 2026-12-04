import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';
import type {
  LabelPaperType,
  LabelSymbologyMode,
  LabelTemplateDto,
} from '../../../core/types/domain';
import {
  buildSingleLabelHtml,
  computeLabelImpositionPlan,
  DEFAULT_LABEL_TEMPLATES,
  exportLabelsPdfBatch,
  getPaperPresetDimensions,
  LABEL_TEMPLATE_VARIABLES,
  paginateLabelsForImposition,
  printLabelsBatch,
  SYMBOLOGY_META,
  type LabelAssetData,
  type LabelImpositionOptions,
  type LabelSheetFormat,
} from '../labelEngine';

export interface LabelTemplateStudioModalProps {
  open: boolean;
  onClose: () => void;
  assets: LabelAssetData[];
  initialSymbology?: LabelSymbologyMode;
}

type EditableTemplateField = 'headerTemplate' | 'titleTemplate' | 'subtitleTemplate' | 'footerTemplate';

export const LabelTemplateStudioModal: React.FC<LabelTemplateStudioModalProps> = ({
  open,
  onClose,
  assets,
  initialSymbology,
}) => {
  const { repositories } = useEnterpriseContext();
  const [templates, setTemplates] = useState<LabelTemplateDto[]>(DEFAULT_LABEL_TEMPLATES);
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_LABEL_TEMPLATES[0].id_plantilla);
  const [draft, setDraft] = useState<LabelTemplateDto>(DEFAULT_LABEL_TEMPLATES[0]);
  const [activeField, setActiveField] = useState<EditableTemplateField>('titleTemplate');
  const [previewIdx, setPreviewIdx] = useState<number>(0);
  const [previewMode, setPreviewMode] = useState<'SINGLE' | 'SHEET'>('SHEET');
  const [sheetPageIdx, setSheetPageIdx] = useState<number>(0);
  const [sheetFormatOverride, setSheetFormatOverride] = useState<'AUTO' | LabelSheetFormat>('AUTO');
  const [autoFitGrid, setAutoFitGrid] = useState<boolean>(false);
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [sheetCardsHtml, setSheetCardsHtml] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadTemplates = async () => {
    try {
      const res = await repositories.admin.getLabelTemplates?.();
      if (res?.success && Array.isArray(res.plantillas) && res.plantillas.length > 0) {
        setTemplates(res.plantillas);
        const def =
          (initialSymbology
            ? res.plantillas.find((t) => t.simbologia === initialSymbology)
            : null) ||
          res.plantillas.find((t) => t.es_default) ||
          res.plantillas[0];
        setSelectedId(def.id_plantilla);
        setDraft(initialSymbology ? { ...def, simbologia: initialSymbology } : def);
      }
    } catch {
      // Mantiene plantillas por defecto
    }
  };

  useEffect(() => {
    if (open) {
      setPreviewIdx(0);
      loadTemplates();
    }
  }, [open, initialSymbology]);

  const sampleAsset = useMemo<LabelAssetData>(() => {
    if (assets.length > 0) {
      return assets[previewIdx % assets.length];
    }
    return {
      id_activo: 'ESD-0001',
      descripcion: 'Estación Soldadura Reflow SMT-01',
      tipo_activo: 'CAUTIN',
      planta: 'Planta Azteca · Guadalajara',
      area_epa: 'Línea SMT Alta Velocidad',
      protocolo: 'Verificación Diaria EPA (S20.20)',
      proxima_auditoria: '2026-12-07',
      nombre_empresa: 'ESD Control',
    };
  }, [assets, previewIdx]);

  const batchAssets = useMemo<LabelAssetData[]>(
    () => (assets.length > 0 ? assets : [sampleAsset]),
    [assets, sampleAsset]
  );

  const impositionOptions = useMemo<LabelImpositionOptions>(
    () => ({
      ...(sheetFormatOverride !== 'AUTO' ? { sheetFormat: sheetFormatOverride } : {}),
      autoFit: autoFitGrid,
    }),
    [sheetFormatOverride, autoFitGrid]
  );

  const impositionPlan = useMemo(
    () => computeLabelImpositionPlan(draft, batchAssets.length, impositionOptions),
    [draft, batchAssets.length, impositionOptions]
  );

  const paginatedAssets = useMemo(
    () => paginateLabelsForImposition(batchAssets, impositionPlan),
    [batchAssets, impositionPlan]
  );

  const safeSheetPageIdx = Math.min(sheetPageIdx, Math.max(0, paginatedAssets.length - 1));

  useEffect(() => {
    if (!open) return;
    let alive = true;
    buildSingleLabelHtml(sampleAsset, draft)
      .then((html) => {
        if (alive) setPreviewHtml(html);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, sampleAsset, draft]);

  useEffect(() => {
    if (!open || previewMode !== 'SHEET') return;
    let alive = true;
    const pageSlice = paginatedAssets[safeSheetPageIdx] || [];
    Promise.all(pageSlice.map((a) => buildSingleLabelHtml(a, draft)))
      .then((cards) => {
        if (alive) setSheetCardsHtml(cards);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, previewMode, paginatedAssets, safeSheetPageIdx, draft]);

  if (!open) return null;

  const handleSelectTemplate = (tplId: string) => {
    const found = templates.find((t) => t.id_plantilla === tplId);
    if (!found) return;
    setSelectedId(found.id_plantilla);
    setDraft(found);
  };

  const handleCreateCustom = () => {
    const custom: LabelTemplateDto = {
      ...draft,
      id_plantilla: '',
      nombre: `Plantilla Personalizada ${templates.length + 1}`,
      descripcion: 'Diseño personalizado del cliente',
      es_default: false,
      es_sistema: false,
    };
    setSelectedId('NEW');
    setDraft(custom);
  };

  const handleInsertVariable = (token: string) => {
    if (token === '{{qr_code}}') {
      setDraft({ ...draft, simbologia: draft.simbologia === 'CODE128' ? 'HYBRID' : 'QR' });
      toast.info('Simbología actualizada para incluir Código QR');
      return;
    }
    if (token === '{{barcode_128}}') {
      setDraft({ ...draft, simbologia: draft.simbologia === 'QR' ? 'HYBRID' : 'CODE128' });
      toast.info('Simbología actualizada para incluir Código de Barras Code 128');
      return;
    }
    if (token === '{{logo_empresa}}') {
      setDraft({ ...draft, layout: { ...draft.layout, showLogo: true } });
      toast.info('Bloque de Logo de Empresa activado en la etiqueta');
      return;
    }
    const current = draft.layout[activeField] || '';
    const sep = current.trim() ? ' · ' : '';
    setDraft({
      ...draft,
      layout: {
        ...draft.layout,
        [activeField]: `${current}${sep}${token}`,
      },
    });
  };

  const handleSaveTemplate = async () => {
    if (!draft.nombre.trim()) {
      toast.error('Ingresa un nombre para la plantilla');
      return;
    }
    setSaving(true);
    try {
      const res = await repositories.admin.saveLabelTemplate?.(draft);
      if (res?.success) {
        toast.success(res.message || 'Plantilla guardada');
        await loadTemplates();
        if (res.id) setSelectedId(res.id);
      } else {
        toast.error(res?.error || 'No se pudo guardar la plantilla');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTemplate = async () => {
    if (!draft.id_plantilla || draft.es_sistema) return;
    if (!window.confirm(`¿Eliminar la plantilla "${draft.nombre}"?`)) return;
    const res = await repositories.admin.deleteLabelTemplate?.(draft.id_plantilla);
    if (res?.success) {
      toast.success('Plantilla eliminada');
      await loadTemplates();
    }
  };

  const handlePrintNow = async () => {
    setExporting(true);
    try {
      const plan = await printLabelsBatch(batchAssets, draft, impositionOptions);
      toast.success(
        plan?.mode === 'SHEET'
          ? `Impresión N-Up lista (${batchAssets.length} etiq. en ${plan.totalPages} hoja(s) · ${plan.cols}×${plan.rows})`
          : `Impresión térmica 1-Up abierta (${batchAssets.length} etiqueta(s))`
      );
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const fileName = await exportLabelsPdfBatch(batchAssets, draft, impositionOptions);
      toast.success(
        `PDF generado: ${fileName} (${batchAssets.length} etiq. · ${impositionPlan.totalPages} pág. ${impositionPlan.mode === 'SHEET' ? `${impositionPlan.cols}×${impositionPlan.rows}` : '1-Up'})`
      );
    } catch (err) {
      toast.error('Error al generar PDF', { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setExporting(false);
    }
  };

  const previewScale = draft.ancho_mm <= 60 ? 2.6 : 1.75;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-6xl max-h-[92vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Cabecera */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Motor y Editor Visual de Etiquetas ESD (QR · Code 128 · Híbrido)
            </h2>
            <p className="text-xs text-slate-600">
              Lote activo: <strong>{assets.length || 1} estación(es)</strong> · Diseña, guarda plantillas reutilizables e imprime en impresora térmica o Hoja Carta.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportPdf}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Descargar PDF ({assets.length || 1})
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handlePrintNow}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--token-brand-primary)] hover:opacity-95 text-white text-xs font-bold cursor-pointer shadow-xs disabled:opacity-50"
            >
              Imprimir Etiquetas ({assets.length || 1})
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar editor de etiquetas"
              className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>

        {/* Selector rápido de plantillas */}
        <div className="px-5 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {templates.map((tpl) => {
              const active = selectedId === tpl.id_plantilla;
              return (
                <button
                  key={tpl.id_plantilla}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.id_plantilla)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition ${
                    active
                      ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{tpl.nombre}</span>
                  <span className="ml-1.5 opacity-75 font-mono text-[10px]">
                    [{tpl.simbologia}]
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCreateCustom}
              className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 text-xs font-bold cursor-pointer"
            >
              + Nueva Plantilla
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveTemplate}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar Plantilla'}
            </button>
            {draft.id_plantilla && !draft.es_sistema && (
              <button
                type="button"
                onClick={handleDeleteTemplate}
                className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold cursor-pointer"
              >
                Eliminar
              </button>
            )}
          </div>
        </div>

        {/* Cuerpo principal: Editor (Izq) + Vista Previa a Escala (Der) */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Izquierda: Controles del Editor */}
          <div className="lg:col-span-6 p-5 border-b lg:border-b-0 lg:border-r border-slate-200 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre de Plantilla *</label>
                <input
                  type="text"
                  value={draft.nombre}
                  onChange={(e) => setDraft({ ...draft, nombre: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Formato / Papel</label>
                <EnterpriseSelect
                  searchable={false}
                  value={draft.tipo_papel}
                  onChange={(raw) => {
                    const nextPaper = raw as LabelPaperType;
                    const dims = getPaperPresetDimensions(nextPaper);
                    setDraft({ ...draft, tipo_papel: nextPaper, ...dims });
                  }}
                  options={[
                    { value: 'TERMICA_50x25', label: 'Térmica Compacta (50 × 25 mm · Rollo 1-Up)' },
                    { value: 'TERMICA_100x50', label: 'Térmica Industrial (100 × 50 mm · Rollo 1-Up)' },
                    { value: 'CARTA_GRID', label: 'Hoja Carta N-Up (2 × 5 = 10/hoja)' },
                    { value: 'A4_GRID', label: 'Hoja A4 N-Up (3 × 7 = 21/hoja)' },
                    { value: 'AVERY_3X7', label: 'Hoja Carta Avery (3 × 7 = 21/hoja)' },
                    { value: 'CUSTOM', label: 'Medidas Personalizadas (mm)' },
                  ]}
                />
              </div>
            </div>

            {/* Motor de Imposición N-Up (Hoja Carta / A4 / Rollo Térmico / Auto-Ajuste) */}
            <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-[#0F4C81]">
                  Imposición de Salida (N-Up / Rollo Térmico)
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-sky-200 font-mono text-[10px] font-bold text-[#0F4C81]">
                  {impositionPlan.mode === 'SHEET'
                    ? `${impositionPlan.sheetFormat} · ${impositionPlan.cols}×${impositionPlan.rows} = ${impositionPlan.labelsPerPage}/hoja (${impositionPlan.totalPages} hoja(s))`
                    : `Rollo 1-Up · ${impositionPlan.labelWidthMm}×${impositionPlan.labelHeightMm}mm`}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                <EnterpriseSelect
                  searchable={false}
                  value={sheetFormatOverride}
                  onChange={(v) => {
                    setSheetFormatOverride(v as 'AUTO' | LabelSheetFormat);
                    setSheetPageIdx(0);
                  }}
                  options={[
                    { value: 'AUTO', label: 'Según plantilla seleccionada' },
                    { value: 'LETTER', label: 'Forzar Hoja Carta (N-Up multi-etiqueta)' },
                    { value: 'A4', label: 'Forzar Hoja A4 (N-Up multi-etiqueta)' },
                    { value: 'THERMAL_ROLL', label: 'Forzar Rollo Térmico (1-Up individual)' },
                  ]}
                />
                <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer px-2 py-1 rounded-lg bg-white border border-slate-200">
                  <input
                    type="checkbox"
                    checked={autoFitGrid}
                    onChange={(e) => {
                      setAutoFitGrid(e.target.checked);
                      setSheetPageIdx(0);
                    }}
                  />
                  <span className="text-[11px]">Auto-ajuste N-Up por dimensiones</span>
                </label>
              </div>
            </div>

            {/* Selector Visual de Simbología (QR / Code 128 / Híbrido) */}
            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700">
                Simbología de Identificación (Escaneo en Piso)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {SYMBOLOGY_META.map((sym) => {
                  const active = draft.simbologia === sym.id;
                  return (
                    <button
                      key={sym.id}
                      type="button"
                      onClick={() => setDraft({ ...draft, simbologia: sym.id })}
                      className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'border-[var(--token-brand-primary)] bg-blue-50 text-[var(--token-brand-primary)] ring-2 ring-[var(--token-brand-primary)]/20'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-extrabold text-xs block">{sym.label}</span>
                      <span className="text-[10px] opacity-80 leading-tight block mt-0.5">{sym.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dimensiones físicas */}
            <div className="grid grid-cols-4 gap-2 font-mono">
              <label className="block">
                <span className="font-sans text-[10px] font-bold text-slate-600 block mb-0.5">Ancho (mm)</span>
                <input
                  type="number"
                  min={25}
                  max={210}
                  value={draft.ancho_mm}
                  onChange={(e) => setDraft({ ...draft, ancho_mm: Math.max(25, Number(e.target.value)) })}
                  className="w-full rounded border border-slate-300 px-2 py-1 text-center"
                />
              </label>
              <label className="block">
                <span className="font-sans text-[10px] font-bold text-slate-600 block mb-0.5">Alto (mm)</span>
                <input
                  type="number"
                  min={15}
                  max={140}
                  value={draft.alto_mm}
                  onChange={(e) => setDraft({ ...draft, alto_mm: Math.max(15, Number(e.target.value)) })}
                  className="w-full rounded border border-slate-300 px-2 py-1 text-center"
                />
              </label>
              <label className="block">
                <span className="font-sans text-[10px] font-bold text-slate-600 block mb-0.5">Columnas</span>
                <input
                  type="number"
                  min={1}
                  max={4}
                  value={draft.columnas_hoja}
                  onChange={(e) => setDraft({ ...draft, columnas_hoja: Math.max(1, Number(e.target.value)) })}
                  className="w-full rounded border border-slate-300 px-2 py-1 text-center"
                />
              </label>
              <label className="block">
                <span className="font-sans text-[10px] font-bold text-slate-600 block mb-0.5">Filas</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={draft.filas_hoja}
                  onChange={(e) => setDraft({ ...draft, filas_hoja: Math.max(1, Number(e.target.value)) })}
                  className="w-full rounded border border-slate-300 px-2 py-1 text-center"
                />
              </label>
            </div>

            {/* Paleta de Variables Dinámicas */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-800">
                  Variables Dinámicas (clic inserta en campo activo)
                </span>
                <span className="text-[10px] font-mono text-blue-700 font-bold">{activeField}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LABEL_TEMPLATE_VARIABLES.map((v) => (
                  <button
                    key={v.token}
                    type="button"
                    onClick={() => handleInsertVariable(v.token)}
                    className="px-2 py-0.5 rounded-md border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-300 text-[10px] font-mono font-bold text-slate-800 cursor-pointer"
                  >
                    {v.token}
                  </button>
                ))}
              </div>
            </div>

            {/* Campos de texto con variables */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { key: 'headerTemplate', label: 'Encabezado Superior' },
                  { key: 'titleTemplate', label: 'Título Principal (Folio)' },
                  { key: 'subtitleTemplate', label: 'Subtítulo Operativo' },
                  { key: 'footerTemplate', label: 'Pie de Etiqueta' },
                ] as const
              ).map((f) => (
                <div key={f.key}>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">{f.label}</label>
                  <input
                    type="text"
                    onFocus={() => setActiveField(f.key)}
                    value={draft.layout[f.key]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        layout: { ...draft.layout, [f.key]: e.target.value },
                      })
                    }
                    className={`w-full rounded-lg border px-2.5 py-1.5 font-mono text-[11px] ${
                      activeField === f.key
                        ? 'border-[var(--token-brand-primary)] ring-1 ring-[var(--token-brand-primary)]/30'
                        : 'border-slate-300'
                    }`}
                  />
                </div>
              ))}
            </div>

            {/* Estilo visual y tamaños de código */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.layout.showBorder}
                    onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, showBorder: e.target.checked } })}
                  />
                  <span>Borde</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.layout.showLogo}
                    onChange={(e) => setDraft({ ...draft, layout: { ...draft.layout, showLogo: e.target.checked } })}
                  />
                  <span>Logo</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.layout.showBarcodeText}
                    onChange={(e) =>
                      setDraft({ ...draft, layout: { ...draft.layout, showBarcodeText: e.target.checked } })
                    }
                  />
                  <span>Texto 128</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                  <span>Color:</span>
                  <input
                    type="color"
                    value={draft.layout.accentColor}
                    onChange={(e) =>
                      setDraft({ ...draft, layout: { ...draft.layout, accentColor: e.target.value } })
                    }
                    className="w-6 h-6 rounded border border-slate-300 cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex items-center gap-3 font-mono text-[11px]">
                <label className="inline-flex items-center gap-1">
                  <span>QR:</span>
                  <input
                    type="number"
                    min={12}
                    max={40}
                    value={draft.layout.qrSizeMm}
                    onChange={(e) =>
                      setDraft({ ...draft, layout: { ...draft.layout, qrSizeMm: Number(e.target.value) } })
                    }
                    className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center"
                  />
                  <span>mm</span>
                </label>
                <label className="inline-flex items-center gap-1">
                  <span>128:</span>
                  <input
                    type="number"
                    min={6}
                    max={24}
                    value={draft.layout.barcodeHeightMm}
                    onChange={(e) =>
                      setDraft({ ...draft, layout: { ...draft.layout, barcodeHeightMm: Number(e.target.value) } })
                    }
                    className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center"
                  />
                  <span>mm</span>
                </label>
              </div>
            </div>
          </div>

          {/* Derecha: Vista Previa en Vivo (Individual o Hoja Completa N-Up Exacta) */}
          <div className="lg:col-span-6 p-5 bg-slate-100/90 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-extrabold text-slate-900 block">
                  {previewMode === 'SHEET'
                    ? `Vista Previa Exacta · ${impositionPlan.mode === 'SHEET' ? `Hoja ${impositionPlan.sheetFormat} (${impositionPlan.cols}×${impositionPlan.rows})` : 'Rollo Térmico 1-Up'}`
                    : 'Vista Previa Etiqueta Individual'}
                </span>
                <span className="text-[11px] text-slate-600 font-mono">
                  {impositionPlan.labelWidthMm} × {impositionPlan.labelHeightMm} mm · {draft.simbologia} ·{' '}
                  {impositionPlan.labelsPerPage} etiq./hoja · {impositionPlan.totalPages} pág.
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-lg bg-white border border-slate-300 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('SHEET')}
                    className={`px-2 py-1 rounded cursor-pointer ${
                      previewMode === 'SHEET' ? 'bg-slate-900 text-white' : 'text-slate-700'
                    }`}
                  >
                    Hoja N-Up
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('SINGLE')}
                    className={`px-2 py-1 rounded cursor-pointer ${
                      previewMode === 'SINGLE' ? 'bg-slate-900 text-white' : 'text-slate-700'
                    }`}
                  >
                    Zoom 1×
                  </button>
                </div>

                {previewMode === 'SHEET' && paginatedAssets.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSheetPageIdx((i) => Math.max(0, i - 1))}
                      disabled={safeSheetPageIdx === 0}
                      className="px-2 py-1 rounded border border-slate-300 bg-white font-bold cursor-pointer disabled:opacity-40"
                    >
                      ◀
                    </button>
                    <span className="font-mono text-[11px] font-bold text-slate-700">
                      Hoja {safeSheetPageIdx + 1}/{paginatedAssets.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSheetPageIdx((i) => Math.min(paginatedAssets.length - 1, i + 1))}
                      disabled={safeSheetPageIdx >= paginatedAssets.length - 1}
                      className="px-2 py-1 rounded border border-slate-300 bg-white font-bold cursor-pointer disabled:opacity-40"
                    >
                      ▶
                    </button>
                  </div>
                )}

                {previewMode === 'SINGLE' && assets.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewIdx((i) => (i - 1 + assets.length) % assets.length)}
                      className="px-2 py-1 rounded border border-slate-300 bg-white font-bold cursor-pointer"
                    >
                      ◀
                    </button>
                    <span className="font-mono text-[11px] font-bold text-slate-700">
                      {(previewIdx % assets.length) + 1}/{assets.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewIdx((i) => (i + 1) % assets.length)}
                      className="px-2 py-1 rounded border border-slate-300 bg-white font-bold cursor-pointer"
                    >
                      ▶
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-[300px] rounded-xl border border-dashed border-slate-300 bg-slate-200/60 flex items-center justify-center overflow-auto p-4">
              {previewMode === 'SHEET' && impositionPlan.mode === 'SHEET' ? (
                <div
                  className="bg-white shadow-xl border border-slate-300 rounded-xs overflow-hidden shrink-0"
                  style={{
                    width: '320px',
                    aspectRatio: `${impositionPlan.pageWidthMm} / ${impositionPlan.pageHeightMm}`,
                    padding: `${(impositionPlan.marginYmm / impositionPlan.pageHeightMm) * 100}% ${(impositionPlan.marginXmm / impositionPlan.pageWidthMm) * 100}%`,
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(${impositionPlan.cols}, minmax(0, 1fr))`,
                      gap: '4px',
                      alignContent: 'start',
                    }}
                  >
                    {sheetCardsHtml.map((cardHtml, idx) => (
                      <div
                        key={idx}
                        className="overflow-hidden border border-slate-200/70 rounded-[2px] bg-white"
                        style={{
                          aspectRatio: `${impositionPlan.labelWidthMm} / ${impositionPlan.labelHeightMm}`,
                        }}
                      >
                        <div
                          style={{
                            transform: `scale(${Math.min(0.45, 280 / (impositionPlan.cols * impositionPlan.labelWidthMm * 3.78))})`,
                            transformOrigin: 'top left',
                            width: `${impositionPlan.labelWidthMm}mm`,
                            height: `${impositionPlan.labelHeightMm}mm`,
                          }}
                          dangerouslySetInnerHTML={{ __html: cardHtml }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    transform: `scale(${previewScale})`,
                    transformOrigin: 'center center',
                  }}
                  className="shadow-xl rounded"
                  dangerouslySetInnerHTML={{ __html: previewHtml }}
                />
              )}
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-3 text-[11px] text-slate-600 space-y-1">
              <p className="font-bold text-slate-800">Compatibilidad Industrial Verificada:</p>
              <p>
                • <strong>QR:</strong> enlaza directo al Kiosco de Auditoría (<span className="font-mono text-blue-700">?module=kiosco&amp;asset={sampleAsset.id_activo}</span>).
              </p>
              <p>
                • <strong>Code 128:</strong> vector SVG con zona muda (*quiet zone*) de 10 px optimizado para pistolas láser 1D.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
