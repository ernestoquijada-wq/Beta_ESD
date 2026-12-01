import type {
  LabelPaperType,
  LabelSymbologyMode,
  LabelTemplateDto,
} from '../../core/types/domain';
import { getEsdAssetCategoryMeta } from '../../shared/ui/esdAssetCategories';

export interface LabelAssetData {
  id_activo: string;
  descripcion: string;
  tipo_activo?: string;
  planta: string;
  area_epa: string;
  protocolo: string;
  proxima_auditoria?: string;
  nombre_empresa: string;
  logo_empresa?: string;
}

export const LABEL_TEMPLATE_VARIABLES: Array<{ token: string; label: string }> = [
  { token: '{{id_activo}}', label: 'ID Activo' },
  { token: '{{descripcion}}', label: 'Descripción' },
  { token: '{{area_epa}}', label: 'Área EPA' },
  { token: '{{planta}}', label: 'Planta' },
  { token: '{{tipo_activo}}', label: 'Categoría ESD' },
  { token: '{{protocolo}}', label: 'Protocolo' },
  { token: '{{proxima_auditoria}}', label: 'Próx. Auditoría' },
  { token: '{{nombre_empresa}}', label: 'Empresa' },
  { token: '{{logo_empresa}}', label: 'Logo Empresa' },
  { token: '{{qr_code}}', label: 'Código QR' },
  { token: '{{barcode_128}}', label: 'Code 128' },
];

export const SYMBOLOGY_META: Array<{
  id: LabelSymbologyMode;
  label: string;
  hint: string;
}> = [
  { id: 'QR', label: 'Solo Código QR', hint: 'Escaneo cámara/tablet directo al Kiosco' },
  { id: 'CODE128', label: 'Solo Code 128', hint: 'Barras 1D para lector láser industrial' },
  { id: 'HYBRID', label: 'Híbrido (QR + 128)', hint: 'Compatibilidad dual en piso' },
];

export const DEFAULT_LABEL_TEMPLATES: LabelTemplateDto[] = [
  {
    id_plantilla: 'TPL-THERMAL-50X25',
    nombre: 'Térmica Compacta (50 × 25 mm)',
    descripcion: 'Etiqueta estándar Zebra / Brother 2" × 1" para pulseras, cautines y tapetes.',
    tipo_papel: 'TERMICA_50x25',
    simbologia: 'QR',
    ancho_mm: 50,
    alto_mm: 25,
    columnas_hoja: 1,
    filas_hoja: 1,
    es_default: true,
    es_sistema: true,
    layout: {
      showLogo: false,
      showIcon: true,
      showBorder: true,
      accentColor: '#1e40af',
      headerTemplate: '{{nombre_empresa}}',
      titleTemplate: '{{id_activo}}',
      subtitleTemplate: '{{descripcion}}',
      footerTemplate: '{{area_epa}} · {{tipo_activo}}',
      qrSizeMm: 18,
      barcodeHeightMm: 9,
      showBarcodeText: true,
    },
  },
  {
    id_plantilla: 'TPL-THERMAL-100X50',
    nombre: 'Térmica Industrial Híbrida (100 × 50 mm)',
    descripcion: 'Formato 4" × 2" con QR (Kiosco) + Código de Barras Code 128 para lector láser 1D.',
    tipo_papel: 'TERMICA_100x50',
    simbologia: 'HYBRID',
    ancho_mm: 100,
    alto_mm: 50,
    columnas_hoja: 1,
    filas_hoja: 1,
    es_default: false,
    es_sistema: true,
    layout: {
      showLogo: true,
      showIcon: true,
      showBorder: true,
      accentColor: '#0f172a',
      headerTemplate: '{{nombre_empresa}} · {{planta}}',
      titleTemplate: '{{id_activo}} · {{descripcion}}',
      subtitleTemplate: 'Área EPA: {{area_epa}} · {{protocolo}}',
      footerTemplate: 'Próx. verificación: {{proxima_auditoria}}',
      qrSizeMm: 22,
      barcodeHeightMm: 11,
      showBarcodeText: true,
    },
  },
  {
    id_plantilla: 'TPL-LETTER-2X5',
    nombre: 'Hoja Carta en Cuadrícula (2 × 5 = 10/hoja)',
    descripcion: 'Impresión masiva en lote en impresora láser/oficina con guías de corte.',
    tipo_papel: 'CARTA_GRID',
    simbologia: 'HYBRID',
    ancho_mm: 95,
    alto_mm: 48,
    columnas_hoja: 2,
    filas_hoja: 5,
    es_default: false,
    es_sistema: true,
    layout: {
      showLogo: true,
      showIcon: true,
      showBorder: true,
      accentColor: '#1e40af',
      headerTemplate: '{{nombre_empresa}} · {{planta}}',
      titleTemplate: '{{id_activo}}',
      subtitleTemplate: '{{descripcion}} · {{area_epa}}',
      footerTemplate: '{{protocolo}} · Vigencia: {{proxima_auditoria}}',
      qrSizeMm: 20,
      barcodeHeightMm: 10,
      showBarcodeText: true,
    },
  },
];

export function buildKioskDeepLink(assetId: string, baseUrl?: string): string {
  const cleanId = encodeURIComponent(String(assetId || '').trim().toUpperCase());
  const origin =
    baseUrl ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://app.esdcontrol.local/');
  const cleanOrigin = origin.split('?')[0];
  return `${cleanOrigin}?module=kiosco&asset=${cleanId}`;
}

export function interpolateLabelTemplate(templateStr: string, data: LabelAssetData): string {
  const catMeta = getEsdAssetCategoryMeta(data.tipo_activo, data.descripcion);
  const replacements: Record<string, string> = {
    '{{id_activo}}': data.id_activo || 'ESD-0000',
    '{{descripcion}}': data.descripcion || 'Estación EPA',
    '{{area_epa}}': data.area_epa || 'Área EPA',
    '{{planta}}': data.planta || 'Planta',
    '{{tipo_activo}}': catMeta.shortLabel,
    '{{protocolo}}': data.protocolo || 'ANSI/ESD S20.20',
    '{{proxima_auditoria}}': data.proxima_auditoria || 'Programada',
    '{{nombre_empresa}}': data.nombre_empresa || 'ESD Control',
    '{{logo_empresa}}': data.logo_empresa || '',
    '{{qr_code}}': buildKioskDeepLink(data.id_activo),
    '{{barcode_128}}': data.id_activo || 'ESD-0000',
  };
  let out = String(templateStr || '');
  for (const [token, val] of Object.entries(replacements)) {
    out = out.split(token).join(val);
  }
  return out.trim();
}

export function getPaperPresetDimensions(paper: LabelPaperType): {
  ancho_mm: number;
  alto_mm: number;
  columnas_hoja: number;
  filas_hoja: number;
} {
  if (paper === 'TERMICA_50x25') return { ancho_mm: 50, alto_mm: 25, columnas_hoja: 1, filas_hoja: 1 };
  if (paper === 'TERMICA_100x50') return { ancho_mm: 100, alto_mm: 50, columnas_hoja: 1, filas_hoja: 1 };
  if (paper === 'CARTA_GRID') return { ancho_mm: 95, alto_mm: 48, columnas_hoja: 2, filas_hoja: 5 };
  return { ancho_mm: 70, alto_mm: 35, columnas_hoja: 1, filas_hoja: 1 };
}

export function escapeLabelHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function composeLabelCardHtml(
  asset: LabelAssetData,
  template: LabelTemplateDto,
  svgs: { qrSvg?: string; barcodeSvg?: string }
): string {
  const { layout, simbologia, ancho_mm, alto_mm } = template;
  const showQr = (simbologia === 'QR' || simbologia === 'HYBRID') && Boolean(svgs.qrSvg);
  const showBarcode = (simbologia === 'CODE128' || simbologia === 'HYBRID') && Boolean(svgs.barcodeSvg);

  const headerText = escapeLabelHtml(interpolateLabelTemplate(layout.headerTemplate, asset));
  const titleText = escapeLabelHtml(interpolateLabelTemplate(layout.titleTemplate, asset));
  const subtitleText = escapeLabelHtml(interpolateLabelTemplate(layout.subtitleTemplate, asset));
  const footerText = escapeLabelHtml(interpolateLabelTemplate(layout.footerTemplate, asset));
  const compact = alto_mm <= 30;

  return `
    <div class="esd-label" style="
      width:${ancho_mm}mm;
      height:${alto_mm}mm;
      border:${layout.showBorder ? `0.4mm solid ${layout.accentColor}` : '0.2mm dashed #cbd5e1'};
      border-radius:1.5mm;
      padding:${compact ? '1.4mm 1.8mm' : '2.2mm 2.8mm'};
      box-sizing:border-box;
      display:flex;
      flex-direction:column;
      justify-content:space-between;
      background:#ffffff;
      color:#0f172a;
      font-family:Inter,Arial,sans-serif;
      overflow:hidden;
      page-break-inside:avoid;
    ">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:1.5mm;border-bottom:0.25mm solid #e2e8f0;padding-bottom:0.8mm;">
        <div style="display:flex;align-items:center;gap:1.2mm;min-width:0;">
          ${layout.showLogo && asset.logo_empresa ? `<img src="${escapeLabelHtml(asset.logo_empresa)}" alt="logo" style="height:${compact ? '3mm' : '4.5mm'};object-fit:contain;" />` : ''}
          <span style="font-size:${compact ? '5.5pt' : '7pt'};font-weight:800;text-transform:uppercase;color:${layout.accentColor};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${headerText}</span>
        </div>
        <span style="font-family:monospace;font-size:${compact ? '5.5pt' : '6.5pt'};font-weight:800;color:#475569;">ANSI/ESD S20.20</span>
      </div>

      <div style="display:flex;align-items:center;gap:${compact ? '1.8mm' : '2.6mm'};flex:1;min-height:0;padding:0.8mm 0;">
        ${showQr && svgs.qrSvg ? `<div style="width:${Math.min(layout.qrSizeMm, alto_mm - 7)}mm;height:${Math.min(layout.qrSizeMm, alto_mm - 7)}mm;flex-shrink:0;display:flex;align-items:center;justify-content:center;">${svgs.qrSvg.replace('<svg ', '<svg style="width:100%;height:100%;display:block;" ')}</div>` : ''}
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:0.6mm;">
          <div style="font-size:${compact ? '7.5pt' : '9.5pt'};font-weight:900;font-family:monospace;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${titleText}</div>
          <div style="font-size:${compact ? '5.5pt' : '7pt'};font-weight:600;color:#334155;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${subtitleText}</div>
          ${showBarcode && svgs.barcodeSvg ? `<div style="margin-top:0.5mm;max-height:${layout.barcodeHeightMm + 4}mm;overflow:hidden;">${svgs.barcodeSvg.replace('<svg ', '<svg style="width:100%;max-height:100%;height:auto;display:block;" ')}</div>` : ''}
        </div>
      </div>

      <div style="font-size:${compact ? '5pt' : '6.2pt'};font-weight:700;color:#475569;border-top:0.2mm solid #e2e8f0;padding-top:0.6mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
        ${footerText}
      </div>
    </div>
  `;
}
