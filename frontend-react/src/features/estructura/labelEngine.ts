import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import type { LabelTemplateDto } from '../../core/types/domain';
import {
  buildKioskDeepLink,
  composeLabelCardHtml,
  DEFAULT_LABEL_TEMPLATES,
  escapeLabelHtml,
  getPaperPresetDimensions,
  interpolateLabelTemplate,
  LABEL_TEMPLATE_VARIABLES,
  SYMBOLOGY_META,
  type LabelAssetData,
} from './labelTemplateHelpers';

export {
  buildKioskDeepLink,
  composeLabelCardHtml,
  DEFAULT_LABEL_TEMPLATES,
  getPaperPresetDimensions,
  interpolateLabelTemplate,
  LABEL_TEMPLATE_VARIABLES,
  SYMBOLOGY_META,
  type LabelAssetData,
};

export async function generateQrSvgString(payload: string): Promise<string> {
  return QRCode.toString(payload, {
    type: 'svg',
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#ffffff' },
  });
}

export async function generateQrDataUrl(payload: string, widthPx = 280): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: widthPx,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#ffffff' },
  });
}

export function generateCode128SvgString(
  codeValue: string,
  options?: { heightPx?: number; displayValue?: boolean; fontSizePx?: number }
): string {
  const safeVal = String(codeValue || 'ESD-0001').trim().toUpperCase();
  if (typeof document === 'undefined') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 44"><rect width="180" height="44" fill="#fff"/><text x="90" y="26" text-anchor="middle" font-family="monospace" font-size="12">${escapeLabelHtml(safeVal)}</text></svg>`;
  }
  const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  JsBarcode(svgEl, safeVal, {
    format: 'CODE128',
    lineColor: '#000000',
    background: '#ffffff',
    width: 1.6,
    height: options?.heightPx ?? 36,
    margin: 10,
    displayValue: options?.displayValue !== false,
    font: 'monospace',
    fontSize: options?.fontSizePx ?? 11,
    textMargin: 2,
  });
  return new XMLSerializer().serializeToString(svgEl);
}

export function generateCode128DataUrl(
  codeValue: string,
  options?: { heightPx?: number; displayValue?: boolean }
): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, String(codeValue || 'ESD-0001').trim().toUpperCase(), {
    format: 'CODE128',
    lineColor: '#000000',
    background: '#ffffff',
    width: 2.2,
    height: options?.heightPx ?? 56,
    margin: 14,
    displayValue: options?.displayValue !== false,
    font: 'monospace',
    fontSize: 14,
    textMargin: 3,
  });
  return canvas.toDataURL('image/png');
}

export async function buildSingleLabelHtml(
  asset: LabelAssetData,
  template: LabelTemplateDto
): Promise<string> {
  const { layout, simbologia, alto_mm } = template;
  const kioskUrl = buildKioskDeepLink(asset.id_activo);
  const showQr = simbologia === 'QR' || simbologia === 'HYBRID';
  const showBarcode = simbologia === 'CODE128' || simbologia === 'HYBRID';

  const qrSvg = showQr ? await generateQrSvgString(kioskUrl) : undefined;
  const barcodeSvg = showBarcode
    ? generateCode128SvgString(asset.id_activo, {
        heightPx: Math.max(22, Math.round(layout.barcodeHeightMm * 3.2)),
        displayValue: layout.showBarcodeText,
        fontSizePx: alto_mm <= 30 ? 9 : 11,
      })
    : undefined;

  return composeLabelCardHtml(asset, template, { qrSvg, barcodeSvg });
}

export async function printLabelsBatch(
  assets: LabelAssetData[],
  template: LabelTemplateDto
): Promise<void> {
  if (assets.length === 0 || typeof document === 'undefined') return;
  const renderedCards = await Promise.all(assets.map((a) => buildSingleLabelHtml(a, template)));
  const isSheet = template.tipo_papel === 'CARTA_GRID' || template.columnas_hoja > 1 || template.filas_hoja > 1;
  const pageSizeCss = isSheet
    ? 'letter portrait'
    : `${template.ancho_mm}mm ${template.alto_mm}mm`;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Etiquetas ESD · ${escapeLabelHtml(template.nombre)}</title>
  <style>
    @page { size: ${pageSizeCss}; margin: ${isSheet ? '8mm' : '0'}; }
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 0; background: #fff; }
    .sheet-grid {
      display: grid;
      grid-template-columns: repeat(${template.columnas_hoja}, ${template.ancho_mm}mm);
      gap: ${isSheet ? '3mm' : '0'};
      justify-content: center;
    }
    .roll-item { page-break-after: always; }
    .roll-item:last-child { page-break-after: auto; }
  </style>
</head>
<body>
  ${
    isSheet
      ? `<div class="sheet-grid">${renderedCards.join('')}</div>`
      : renderedCards.map((c) => `<div class="roll-item">${c}</div>`).join('')
  }
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  await new Promise<void>((resolve) => {
    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
        resolve();
      }, 600);
    }, 250);
  });
}

export async function exportLabelsPdfBatch(
  assets: LabelAssetData[],
  template: LabelTemplateDto
): Promise<string> {
  if (assets.length === 0) return '';
  const { jsPDF } = await import('jspdf');
  const isSheet = template.tipo_papel === 'CARTA_GRID' || template.columnas_hoja > 1 || template.filas_hoja > 1;
  const doc = new jsPDF({
    orientation: isSheet ? 'portrait' : template.ancho_mm >= template.alto_mm ? 'landscape' : 'portrait',
    unit: 'mm',
    format: isSheet ? 'letter' : [template.ancho_mm, template.alto_mm],
  });

  const cols = Math.max(1, template.columnas_hoja);
  const rows = Math.max(1, template.filas_hoja);
  const perPage = isSheet ? cols * rows : 1;
  const marginX = isSheet ? 10 : 0;
  const marginY = isSheet ? 12 : 0;
  const gapX = isSheet ? 4 : 0;
  const gapY = isSheet ? 4 : 0;

  for (let i = 0; i < assets.length; i++) {
    const asset = assets[i];
    if (i > 0 && i % perPage === 0) doc.addPage();
    const slot = i % perPage;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const ox = marginX + col * (template.ancho_mm + gapX);
    const oy = marginY + row * (template.alto_mm + gapY);
    const w = template.ancho_mm;
    const h = template.alto_mm;
    const compact = h <= 30;
    const { layout, simbologia } = template;

    if (layout.showBorder) {
      doc.setDrawColor(layout.accentColor);
      doc.setLineWidth(0.35);
      doc.roundedRect(ox + 0.5, oy + 0.5, w - 1, h - 1, 1.5, 1.5);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(compact ? 5.5 : 7);
    doc.setTextColor(layout.accentColor);
    doc.text(interpolateLabelTemplate(layout.headerTemplate, asset).slice(0, 42), ox + 2, oy + (compact ? 3.5 : 4.5));

    const showQr = simbologia === 'QR' || simbologia === 'HYBRID';
    const showBarcode = simbologia === 'CODE128' || simbologia === 'HYBRID';
    const qrSide = Math.min(layout.qrSizeMm, h - 8);
    let textStartX = ox + 2.5;

    if (showQr) {
      const qrPng = await generateQrDataUrl(buildKioskDeepLink(asset.id_activo), 260);
      doc.addImage(qrPng, 'PNG', ox + 2, oy + (compact ? 4.8 : 6.2), qrSide, qrSide);
      textStartX = ox + 3.2 + qrSide;
    }

    const availW = Math.max(12, ox + w - 2 - textStartX);
    doc.setTextColor('#0f172a');
    doc.setFont('courier', 'bold');
    doc.setFontSize(compact ? 7.5 : 10);
    doc.text(interpolateLabelTemplate(layout.titleTemplate, asset).slice(0, 32), textStartX, oy + (compact ? 8.5 : 11));

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(compact ? 5.5 : 7);
    doc.setTextColor('#334155');
    doc.text(interpolateLabelTemplate(layout.subtitleTemplate, asset).slice(0, 40), textStartX, oy + (compact ? 12 : 15.5));

    if (showBarcode) {
      const barPng = generateCode128DataUrl(asset.id_activo, {
        heightPx: 50,
        displayValue: layout.showBarcodeText,
      });
      if (barPng) {
        const barH = Math.min(layout.barcodeHeightMm + 3, h - (compact ? 14 : 22));
        doc.addImage(barPng, 'PNG', textStartX, oy + (compact ? 13 : 18), availW, Math.max(7, barH));
      }
    }

    doc.setFontSize(compact ? 5 : 6);
    doc.setTextColor('#475569');
    doc.text(interpolateLabelTemplate(layout.footerTemplate, asset).slice(0, 52), ox + 2, oy + h - 2);
  }

  const fileName = `Etiquetas_ESD_${template.simbologia}_${assets.length}pcs.pdf`;
  doc.save(fileName);
  return fileName;
}
