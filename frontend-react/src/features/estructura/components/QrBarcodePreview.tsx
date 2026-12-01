import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { LabelSymbologyMode } from '../../../core/types/domain';
import {
  buildKioskDeepLink,
  generateCode128DataUrl,
  generateCode128SvgString,
  generateQrDataUrl,
  generateQrSvgString,
  SYMBOLOGY_META,
} from '../labelEngine';

export interface QrBarcodePreviewProps {
  assetId: string;
  isPreviewOnly?: boolean;
  onOpenPrintStudio?: (symbology: LabelSymbologyMode) => void;
}

export const QrBarcodePreview: React.FC<QrBarcodePreviewProps> = ({
  assetId,
  isPreviewOnly = false,
  onOpenPrintStudio,
}) => {
  const [symbology, setSymbology] = useState<LabelSymbologyMode>('HYBRID');
  const [qrSvg, setQrSvg] = useState<string>('');
  const kioskUrl = useMemo(() => buildKioskDeepLink(assetId), [assetId]);

  useEffect(() => {
    let active = true;
    generateQrSvgString(kioskUrl)
      .then((svg) => {
        if (active) setQrSvg(svg);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [kioskUrl]);

  const barcodeSvg = useMemo(
    () => generateCode128SvgString(assetId, { heightPx: 36, displayValue: true, fontSizePx: 11 }),
    [assetId]
  );

  const handleDownloadPng = async () => {
    const dataUrl =
      symbology === 'CODE128'
        ? generateCode128DataUrl(assetId, { heightPx: 70, displayValue: true })
        : await generateQrDataUrl(kioskUrl, 400);
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${assetId}_${symbology}.png`;
    a.click();
    toast.success(`Código ${symbology} descargado (${assetId})`);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-slate-900">
              Identificación Instantánea ({assetId})
            </span>
            {isPreviewOnly && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                Autogenerado por servidor
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 font-mono truncate max-w-[340px]">
            {kioskUrl}
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5 text-[10px] font-bold">
          {SYMBOLOGY_META.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setSymbology(mode.id)}
              className={`px-2 py-1 rounded-md cursor-pointer transition ${
                symbology === mode.id
                  ? 'bg-[var(--token-brand-primary)] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode.id === 'QR' ? 'QR' : mode.id === 'CODE128' ? 'Code 128' : 'Híbrido'}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-center gap-4">
        {(symbology === 'QR' || symbology === 'HYBRID') && (
          <div className="flex flex-col items-center gap-1">
            <div
              className="w-24 h-24 p-1 rounded border border-slate-200 bg-white [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <span className="text-[10px] font-mono font-bold text-slate-500">QR → Kiosco</span>
          </div>
        )}

        {(symbology === 'CODE128' || symbology === 'HYBRID') && (
          <div className="flex flex-col items-center gap-1 min-w-[170px]">
            <div
              className="p-1.5 rounded border border-slate-200 bg-white [&>svg]:max-h-[56px] [&>svg]:w-auto"
              dangerouslySetInnerHTML={{ __html: barcodeSvg }}
            />
            <span className="text-[10px] font-mono font-bold text-slate-500">Code 128 (Láser 1D)</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(kioskUrl);
            toast.success('Enlace directo al Kiosco copiado');
          }}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold cursor-pointer"
        >
          Copiar enlace Kiosco
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold cursor-pointer"
          >
            Descargar PNG
          </button>
          {onOpenPrintStudio && (
            <button
              type="button"
              onClick={() => onOpenPrintStudio(symbology)}
              className="px-3 py-1.5 rounded-lg bg-[var(--token-brand-primary)] hover:opacity-95 text-white text-[11px] font-bold cursor-pointer"
            >
              Imprimir Etiqueta →
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
