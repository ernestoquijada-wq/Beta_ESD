import { jsPDF } from 'jspdf';
import {
  publishToGoogleWorkspaceNative,
  type GoogleWorkspaceTarget,
} from './googleWorkspacePublisher';

export interface OperationalReportRow {
  id_activo: string;
  descripcion: string;
  tipo_activo: string;
  planta: string;
  area: string;
  protocolo: string;
  estado_auditoria: string;
  ultima_lectura: string;
  ultima_auditoria: string;
  proxima_auditoria: string;
  tickets_abiertos: number;
}

export interface OperationalReportContext {
  title: string;
  subtitle?: string;
  filterSummary: string;
  generatedAt: string;
  rows: OperationalReportRow[];
  kpis: {
    total: number;
    cumple: number;
    por_vencer: number;
    vencido: number;
    falla: number;
    capa_abiertos: number;
    sin_auditoria: number;
    cumplimiento_pct: number;
  };
}

export type OperationalExportFormat =
  | 'XLSX'
  | 'PDF'
  | 'PPTX'
  | 'DOC'
  | 'HTML'
  | 'GOOGLE_SHEETS'
  | 'GOOGLE_SLIDES'
  | 'GOOGLE_DOCS';

export interface TabularReportKpi {
  label: string;
  value: string | number;
  accent?: 'indigo' | 'emerald' | 'amber' | 'orange' | 'rose' | 'blue' | 'slate';
}

export interface TabularReportContext {
  filePrefix: string;
  title: string;
  filterSummary: string;
  generatedAt: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  kpis: TabularReportKpi[];
}

export interface ReportTemplateConfig {
  companyName: string;
  documentControlCode: string;
  headerColorHex: string;
  footerText: string;
  pdfOrientation: 'landscape' | 'portrait';
  includeKpiSummary: boolean;
  includeFilterCriteria: boolean;
  includeTimestamp: boolean;
  googleWorkspaceAuthMode: 'PLATFORM_DEFAULT' | 'CORPORATE_BYO';
  googleOAuthClientId?: string | null;
  googleHostedDomain?: string | null;
  googlePickerApiKey?: string | null;
  googleAppId?: string | null;
  googleDriveApiVersion?: string;
  googleTargetFolderId?: string | null;
  googleTargetFolderName?: string | null;
  googleAutoCreateFolder?: boolean;
  customTemplateName?: string | null;
  customTemplateContent?: string | null;
}

export const DEFAULT_REPORT_TEMPLATE_CONFIG: ReportTemplateConfig = {
  companyName: 'ESD Control Corporativo',
  documentControlCode: 'FOR-ESD-014 Rev. 03',
  headerColorHex: '#0F4C81',
  footerText: 'Documento controlado · Trazabilidad oficial ANSI/ESD S20.20',
  pdfOrientation: 'landscape',
  includeKpiSummary: true,
  includeFilterCriteria: true,
  includeTimestamp: true,
  googleWorkspaceAuthMode: 'PLATFORM_DEFAULT',
  googleOAuthClientId: null,
  googleHostedDomain: null,
  googlePickerApiKey: null,
  googleAppId: null,
  googleDriveApiVersion: 'v3',
  googleTargetFolderId: null,
  googleTargetFolderName: null,
  googleAutoCreateFolder: true,
  customTemplateName: null,
  customTemplateContent: null,
};

const STORAGE_KEY = 'esd_report_template_config_v1';
let activeTemplateConfigCache: ReportTemplateConfig | null = null;

export function getActiveReportTemplateConfig(): ReportTemplateConfig {
  if (activeTemplateConfigCache) return activeTemplateConfigCache;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ReportTemplateConfig>;
        activeTemplateConfigCache = { ...DEFAULT_REPORT_TEMPLATE_CONFIG, ...parsed };
        return activeTemplateConfigCache;
      }
    } catch {
      // Fallback to default config
    }
  }
  return DEFAULT_REPORT_TEMPLATE_CONFIG;
}

export function setActiveReportTemplateConfig(cfg: Partial<ReportTemplateConfig> | null | undefined): ReportTemplateConfig {
  const merged: ReportTemplateConfig = {
    ...DEFAULT_REPORT_TEMPLATE_CONFIG,
    ...(cfg || {}),
  };
  activeTemplateConfigCache = merged;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore storage error
    }
  }
  return merged;
}

const OPERATIONAL_HEADERS = [
  'ID Activo',
  'Estación / Descripción',
  'Categoría',
  'Planta',
  'Área EPA',
  'Protocolo',
  'Estado',
  'Última Lectura',
  'Última Auditoría',
  'Próxima Vigencia',
  'CAPA Abiertos',
];

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseHexColor(hex: string): { hex6: string; rgb: [number, number, number] } {
  const clean = String(hex || '#0F4C81').replace('#', '').trim();
  const full = /^[0-9A-Fa-f]{6}$/.test(clean) ? clean.toUpperCase() : '0F4C81';
  return {
    hex6: full,
    rgb: [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    ],
  };
}

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* --------------------------------------------------------------------------
 * Mini-empaquetador ZIP (Store / UTF-8) para OpenXML (.xlsx / .pptx)
 * -------------------------------------------------------------------------- */
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  content: string;
}

export function buildOpenXmlZipBytes(entries: ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const checksum = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const output = new Uint8Array(offset + centralSize + eocd.length);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    output.set(part, cursor);
    cursor += part.length;
  }
  return output;
}

const ACCENT_HEX: Record<
  NonNullable<TabularReportKpi['accent']>,
  { bg: string; fg: string; border: string; rgbBg: [number, number, number]; rgbFg: [number, number, number] }
> = {
  indigo: { bg: 'E0E7FF', fg: '312E81', border: '#4F46E5', rgbBg: [238, 242, 255], rgbFg: [49, 46, 129] },
  emerald: { bg: 'D1FAE5', fg: '065F46', border: '#059669', rgbBg: [236, 253, 245], rgbFg: [4, 120, 87] },
  amber: { bg: 'FEF3C7', fg: '92400E', border: '#D97706', rgbBg: [255, 251, 235], rgbFg: [180, 83, 9] },
  orange: { bg: 'FFEDD5', fg: '9A3412', border: '#EA580C', rgbBg: [255, 247, 237], rgbFg: [194, 65, 12] },
  rose: { bg: 'FFE4E6', fg: '9F1239', border: '#E11D48', rgbBg: [255, 241, 242], rgbFg: [190, 18, 60] },
  blue: { bg: 'DBEAFE', fg: '0F4C81', border: '#0078D4', rgbBg: [239, 246, 255], rgbFg: [15, 76, 129] },
  slate: { bg: 'F1F5F9', fg: '334155', border: '#64748B', rgbBg: [241, 245, 249], rgbFg: [51, 65, 85] },
};

/* --------------------------------------------------------------------------
 * 1. MOTOR DE INYECCIÓN DE PLANTILLA PERSONALIZADA ({{PLACEHOLDERS}})
 * -------------------------------------------------------------------------- */
function buildCsvString(ctx: TabularReportContext): string {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [ctx.columns.map(esc).join(','), ...ctx.rows.map((r) => r.map(esc).join(','))].join('\n');
}

function buildMarkdownTable(ctx: TabularReportContext): string {
  const head = `| ${ctx.columns.join(' | ')} |`;
  const sep = `| ${ctx.columns.map(() => '---').join(' | ')} |`;
  const body = ctx.rows.map((r) => `| ${r.map((c) => String(c ?? '—').replace(/\|/g, '/')).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

function buildKpiHtmlFragment(kpis: TabularReportKpi[]): string {
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:14px 0;">${kpis
    .slice(0, 6)
    .map((k) => {
      const pal = ACCENT_HEX[k.accent || 'blue'];
      return `<div style="background:#fff;border:1px solid #e2e8f0;border-top:3px solid ${pal.border};border-radius:10px;padding:10px 12px;"><strong style="display:block;font-size:19px;color:#${pal.fg}">${escapeHtml(k.value)}</strong><span style="font-size:11px;color:#475569;font-weight:700">${escapeHtml(k.label)}</span></div>`;
    })
    .join('')}</div>`;
}

function buildTableHtmlFragment(ctx: TabularReportContext, headerHex: string): string {
  const bodyHtml = ctx.rows
    .map(
      (row, idx) =>
        `<tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'}">${row
          .map((cell) => `<td style="padding:7px 9px;border-bottom:1px solid #e2e8f0;font-size:12px;">${escapeHtml(cell)}</td>`)
          .join('')}</tr>`
    )
    .join('');

  return `<table style="width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e8f0;font-family:-apple-system,Segoe UI,sans-serif;">
  <thead><tr>${ctx.columns
    .map(
      (h) =>
        `<th style="background:#${headerHex};color:#fff;text-align:left;padding:8px 9px;font-size:11px;text-transform:uppercase;">${escapeHtml(h)}</th>`
    )
    .join('')}</tr></thead>
  <tbody>${bodyHtml}</tbody>
</table>`;
}

export function renderTabularHtmlWithTemplate(
  ctx: TabularReportContext,
  overrideConfig?: Partial<ReportTemplateConfig>
): string {
  const cfg = { ...getActiveReportTemplateConfig(), ...(overrideConfig || {}) };
  const { hex6 } = parseHexColor(cfg.headerColorHex);
  const kpiHtml = cfg.includeKpiSummary ? buildKpiHtmlFragment(ctx.kpis) : '';
  const kpiText = ctx.kpis.map((k) => `${k.label}: ${k.value}`).join(' | ');
  const tableHtml = buildTableHtmlFragment(ctx, hex6);

  if (cfg.customTemplateContent && cfg.customTemplateContent.trim().length > 10) {
    const replacements: Record<string, string> = {
      '{{TITULO_REPORTE}}': escapeHtml(ctx.title),
      '{{EMPRESA}}': escapeHtml(cfg.companyName),
      '{{CODIGO_FORMATO}}': escapeHtml(cfg.documentControlCode),
      '{{FECHA_GENERACION}}': escapeHtml(ctx.generatedAt),
      '{{FILTROS_APLICADOS}}': escapeHtml(ctx.filterSummary),
      '{{TOTAL_REGISTROS}}': String(ctx.rows.length),
      '{{KPI_BLOQUE_HTML}}': kpiHtml,
      '{{KPI_RESUMEN_TEXTO}}': escapeHtml(kpiText),
      '{{TABLA_DATOS_HTML}}': tableHtml,
      '{{TABLA_DATOS_CSV}}': escapeHtml(buildCsvString(ctx)),
      '{{TABLA_DATOS_MD}}': escapeHtml(buildMarkdownTable(ctx)),
      '{{PIE_PAGINA}}': escapeHtml(cfg.footerText),
    };
    let rendered = cfg.customTemplateContent;
    for (const [token, val] of Object.entries(replacements)) {
      rendered = rendered.split(token).join(val);
    }
    return rendered;
  }

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(ctx.title)} — ${escapeHtml(cfg.companyName)}</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;margin:24px;color:#0f172a;background:#f8fafc;">
  <div style="background:linear-gradient(135deg,#${hex6},#0078d4);color:#fff;padding:18px 22px;border-radius:12px;margin-bottom:16px;">
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;opacity:.9;margin-bottom:4px;">
      <strong>${escapeHtml(cfg.companyName)}</strong>
      <span style="font-family:monospace">${escapeHtml(cfg.documentControlCode)}</span>
    </div>
    <h1 style="margin:0;font-size:20px">${escapeHtml(ctx.title)}</h1>
    ${cfg.includeTimestamp ? `<p style="margin:6px 0 0;font-size:12px;opacity:.92">Registros: <strong>${ctx.rows.length}</strong> · Generado: ${escapeHtml(ctx.generatedAt)}</p>` : ''}
    ${cfg.includeFilterCriteria ? `<p style="margin:4px 0 0;font-size:11px;opacity:.85">Filtros: ${escapeHtml(ctx.filterSummary)}</p>` : ''}
  </div>
  ${kpiHtml}
  ${tableHtml}
  <p style="margin-top:16px;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:8px;">${escapeHtml(cfg.footerText)}</p>
</body>
</html>`;
}

/* --------------------------------------------------------------------------
 * 2. EXCEL NATIVO (.xlsx OpenXML Multi-Hoja con encabezado configurable)
 * -------------------------------------------------------------------------- */
function colLetter(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildXlsxWorksheetXml(rows: Array<Array<string | number>>): string {
  const rowsXml = rows
    .map((cells, rIdx) => {
      const rowNum = rIdx + 1;
      const cellsXml = cells
        .map((val, cIdx) => {
          const ref = `${colLetter(cIdx)}${rowNum}`;
          const styleAttr = rIdx === 0 ? ' s="1"' : '';
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}"${styleAttr}><v>${val}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

export function buildTabularXlsxBytes(ctx: TabularReportContext): Uint8Array {
  const cfg = getActiveReportTemplateConfig();
  const { hex6 } = parseHexColor(cfg.headerColorHex);

  const summaryRows: Array<Array<string | number>> = [
    ['Campo de Control', 'Valor'],
    ['Empresa', cfg.companyName],
    ['Código de Formato', cfg.documentControlCode],
    ['Reporte', ctx.title],
    ...(cfg.includeFilterCriteria ? [['Criterios / Filtros', ctx.filterSummary]] : []),
    ...(cfg.includeTimestamp ? [['Fecha de Generación', ctx.generatedAt]] : []),
    ['Total Registros', ctx.rows.length],
    ...(cfg.includeKpiSummary ? ctx.kpis.map((k) => [k.label, k.value]) : []),
    ['Pie de Página', cfg.footerText],
  ];

  const detailRows: Array<Array<string | number>> = [ctx.columns, ...ctx.rows];

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="10"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF${hex6}"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  return buildOpenXmlZipBytes([
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`,
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Datos Filtrados" sheetId="1" r:id="rId1"/>
    <sheet name="Resumen KPI" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    { name: 'xl/styles.xml', content: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', content: buildXlsxWorksheetXml(detailRows) },
    { name: 'xl/worksheets/sheet2.xml', content: buildXlsxWorksheetXml(summaryRows) },
  ]);
}

/* --------------------------------------------------------------------------
 * 3. POWERPOINT NATIVO (.pptx OpenXML COMPLETO con Theme + Tablas DrawingML)
 * -------------------------------------------------------------------------- */
const PPT_THEME_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="ESD Industrial">
  <a:themeElements>
    <a:clrScheme name="ESD">
      <a:dk1><a:srgbClr val="0F172A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E293B"/></a:dk2><a:lt2><a:srgbClr val="F8FAFC"/></a:lt2>
      <a:accent1><a:srgbClr val="0F4C81"/></a:accent1><a:accent2><a:srgbClr val="0078D4"/></a:accent2>
      <a:accent3><a:srgbClr val="059669"/></a:accent3><a:accent4><a:srgbClr val="D97706"/></a:accent4>
      <a:accent5><a:srgbClr val="E11D48"/></a:accent5><a:accent6><a:srgbClr val="4F46E5"/></a:accent6>
      <a:hlink><a:srgbClr val="0078D4"/></a:hlink><a:folHlink><a:srgbClr val="4F46E5"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Calibri">
      <a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="ESD">
      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
      <a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`;

function pptTextBox(
  id: number,
  name: string,
  x: number,
  y: number,
  cx: number,
  cy: number,
  paragraphs: Array<{ text: string; size?: number; bold?: boolean; color?: string }>,
  fillHex?: string
): string {
  const fillXml = fillHex ? `<a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>` : '<a:noFill/>';
  const pXml = paragraphs
    .map(
      (p) =>
        `<a:p><a:r><a:rPr lang="es-MX" sz="${(p.size ?? 13) * 100}" b="${p.bold ? '1' : '0'}" dirty="0"><a:solidFill><a:srgbClr val="${p.color ?? '0F172A'}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(p.text)}</a:t></a:r></a:p>`
    )
    .join('');

  return `<p:sp>
    <p:nvSpPr><p:cNvPr id="${id}" name="${escapeXml(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
    <p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillXml}</p:spPr>
    <p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="68580" rIns="91440" bIns="68580"/><a:lstStyle/>${pXml}</p:txBody>
  </p:sp>`;
}

function pptNativeTable(
  id: number,
  x: number,
  y: number,
  cx: number,
  cy: number,
  columns: string[],
  rows: Array<Array<string | number>>,
  headerHex: string
): string {
  const colCount = Math.max(1, Math.min(6, columns.length));
  const colWidth = Math.floor(cx / colCount);
  const gridCols = Array.from({ length: colCount }, () => `<a:gridCol w="${colWidth}"/>`).join('');

  const makeCell = (text: string, isHeader: boolean, altRow: boolean) => {
    const bg = isHeader ? headerHex : altRow ? 'F1F5F9' : 'FFFFFF';
    const fg = isHeader ? 'FFFFFF' : '0F172A';
    return `<a:tc>
      <a:txBody><a:bodyPr/><a:lstStyle/>
        <a:p><a:r><a:rPr lang="es-MX" sz="${isHeader ? 1000 : 950}" b="${isHeader ? '1' : '0'}" dirty="0"><a:solidFill><a:srgbClr val="${fg}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(text.slice(0, 32))}</a:t></a:r></a:p>
      </a:txBody>
      <a:tcPr marL="68580" marR="68580" marT="45720" marB="45720"><a:solidFill><a:srgbClr val="${bg}"/></a:solidFill></a:tcPr>
    </a:tc>`;
  };

  const headerRowXml = `<a:tr h="340000">${columns
    .slice(0, colCount)
    .map((h) => makeCell(h, true, false))
    .join('')}</a:tr>`;

  const dataRowsXml = rows
    .map(
      (r, idx) =>
        `<a:tr h="330000">${r
          .slice(0, colCount)
          .map((c) => makeCell(String(c ?? '—'), false, idx % 2 === 1))
          .join('')}</a:tr>`
    )
    .join('');

  return `<p:graphicFrame>
    <p:nvGraphicFramePr><p:cNvPr id="${id}" name="TablaDatos"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>
    <p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm>
    <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">
      <a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${gridCols}</a:tblGrid>${headerRowXml}${dataRowsXml}</a:tbl>
    </a:graphicData></a:graphic>
  </p:graphicFrame>`;
}

function wrapPptSlide(shapesXml: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${shapesXml}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

export function buildTabularPptxBytes(ctx: TabularReportContext): Uint8Array {
  const cfg = getActiveReportTemplateConfig();
  const { hex6 } = parseHexColor(cfg.headerColorHex);
  const kpiCards = cfg.includeKpiSummary ? ctx.kpis.slice(0, 6) : [];

  const slide1Shapes = [
    pptTextBox(
      2,
      'HeaderBanner',
      0,
      0,
      9144000,
      1520000,
      [
        { text: `${cfg.companyName.toUpperCase()}  ·  ${cfg.documentControlCode}`, size: 10, bold: true, color: 'BAE6FD' },
        { text: ctx.title.toUpperCase(), size: 22, bold: true, color: 'FFFFFF' },
        ...(cfg.includeTimestamp ? [{ text: `Registros: ${ctx.rows.length}  |  Generado: ${ctx.generatedAt}`, size: 11, color: 'E0F2FE' }] : []),
        ...(cfg.includeFilterCriteria ? [{ text: `Criterios: ${ctx.filterSummary}`, size: 10, color: 'DBEAFE' }] : []),
      ],
      hex6
    ),
    ...kpiCards.map((k, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const pal = ACCENT_HEX[k.accent || 'blue'];
      return pptTextBox(
        10 + idx,
        `Kpi_${idx}`,
        380000 + col * 2850000,
        1920000 + row * 1500000,
        2620000,
        1250000,
        [
          { text: k.label.toUpperCase(), size: 10, bold: true, color: pal.fg },
          { text: String(k.value), size: 26, bold: true, color: pal.fg },
        ],
        pal.bg
      );
    }),
    pptTextBox(
      30,
      'Footer',
      380000,
      6250000,
      8380000,
      400000,
      [{ text: cfg.footerText, size: 9, color: '64748B' }]
    ),
  ].join('\n');

  const slidesXml: string[] = [wrapPptSlide(slide1Shapes)];
  const chunkSize = 10;
  const totalPages = Math.max(1, Math.ceil(ctx.rows.length / chunkSize));

  for (let page = 0; page < totalPages; page++) {
    const slice = ctx.rows.slice(page * chunkSize, (page + 1) * chunkSize);
    const detailShapes = [
      pptTextBox(
        2,
        `Title_${page}`,
        0,
        0,
        9144000,
        860000,
        [
          { text: `${ctx.title.toUpperCase()} (${page + 1}/${totalPages})`, size: 17, bold: true, color: 'FFFFFF' },
          { text: `${cfg.companyName}  ·  ${ctx.filterSummary}`, size: 10, color: 'E0F2FE' },
        ],
        hex6
      ),
      slice.length > 0
        ? pptNativeTable(3, 280000, 1040000, 8580000, 5000000, ctx.columns, slice, hex6)
        : pptTextBox(3, 'EmptyMsg', 280000, 1400000, 8580000, 800000, [
            { text: 'Sin registros para los filtros seleccionados.', size: 13, color: '64748B' },
          ]),
      pptTextBox(4, `Footer_${page}`, 280000, 6280000, 8580000, 380000, [
        { text: `${cfg.documentControlCode}  ·  ${cfg.footerText}`, size: 9, color: '64748B' },
      ]),
    ].join('\n');

    slidesXml.push(wrapPptSlide(detailShapes));
  }

  const slideOverrides = slidesXml
    .map(
      (_, i) =>
        `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    )
    .join('\n  ');
  const slideRels = slidesXml
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`
    )
    .join('\n  ');
  const slideIdList = slidesXml.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('');

  const entries: ZipEntryInput[] = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${slideOverrides}
</Types>`,
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`,
    },
    {
      name: 'ppt/presentation.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${slideIdList}</p:sldIdLst>
  <p:sldSz cx="9144000" cy="6858000" type="screen4x3"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`,
    },
    {
      name: 'ppt/_rels/presentation.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  ${slideRels}
</Relationships>`,
    },
    { name: 'ppt/theme/theme1.xml', content: PPT_THEME_XML },
    {
      name: 'ppt/slideMasters/slideMaster1.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
  <p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles>
</p:sldMaster>`,
    },
    {
      name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`,
    },
    {
      name: 'ppt/slideLayouts/slideLayout1.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`,
    },
    {
      name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`,
    },
  ];

  slidesXml.forEach((xml, i) => {
    entries.push({ name: `ppt/slides/slide${i + 1}.xml`, content: xml });
    entries.push({
      name: `ppt/slides/_rels/slide${i + 1}.xml.rels`,
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`,
    });
  });

  return buildOpenXmlZipBytes(entries);
}

/* --------------------------------------------------------------------------
 * 4. PDF EJECUTIVO (jsPDF gobernado por ReportTemplateConfig)
 * -------------------------------------------------------------------------- */
function downloadTabularPdf(ctx: TabularReportContext, baseName: string): void {
  const cfg = getActiveReportTemplateConfig();
  const { rgb } = parseHexColor(cfg.headerColorHex);
  const doc = new jsPDF({ orientation: cfg.pdfOrientation, unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const drawHeader = () => {
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    doc.rect(0, 0, pageW, 60, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`${cfg.companyName} · ${ctx.title}`, 28, 26);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(cfg.documentControlCode, pageW - 28, 26, { align: 'right' });
    const metaParts: string[] = [];
    if (cfg.includeTimestamp) metaParts.push(`Generado: ${ctx.generatedAt}`);
    if (cfg.includeFilterCriteria) metaParts.push(`Filtros: ${ctx.filterSummary.slice(0, 95)}`);
    doc.text(metaParts.join('  |  '), 28, 44);
  };

  drawHeader();
  let y = 78;

  if (cfg.includeKpiSummary && ctx.kpis.length > 0) {
    const kpis = ctx.kpis.slice(0, 6);
    const boxW = (pageW - 56 - (kpis.length - 1) * 8) / kpis.length;
    kpis.forEach((k, i) => {
      const pal = ACCENT_HEX[k.accent || 'blue'];
      const bx = 28 + i * (boxW + 8);
      doc.setFillColor(pal.rgbBg[0], pal.rgbBg[1], pal.rgbBg[2]);
      doc.roundedRect(bx, y, boxW, 38, 4, 4, 'F');
      doc.setTextColor(pal.rgbFg[0], pal.rgbFg[1], pal.rgbFg[2]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.text(String(k.value).slice(0, 16), bx + 8, y + 18);
      doc.setFontSize(7.5);
      doc.text(k.label.slice(0, 20), bx + 8, y + 31);
    });
    y += 52;
  }

  const maxCols = Math.min(cfg.pdfOrientation === 'portrait' ? 5 : 8, ctx.columns.length);
  const colW = (pageW - 56) / Math.max(1, maxCols);

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(28, y, pageW - 56, 20, 'F');
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    for (let c = 0; c < maxCols; c++) {
      doc.text(String(ctx.columns[c] || '').slice(0, 17), 32 + c * colW, y + 13);
    }
    y += 22;
  };

  drawTableHeader();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  ctx.rows.forEach((row, idx) => {
    if (y > pageH - 48) {
      doc.addPage();
      drawHeader();
      y = 78;
      drawTableHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
    }
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(28, y - 2, pageW - 56, 18, 'F');
    }
    doc.setTextColor(15, 23, 42);
    for (let c = 0; c < maxCols; c++) {
      doc.text(String(row[c] ?? '—').slice(0, 21), 32 + c * colW, y + 10);
    }
    y += 18;
  });

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(cfg.footerText, 28, pageH - 18);
  doc.save(`${baseName}.pdf`);
}

/* --------------------------------------------------------------------------
 * 5. EVENTO DE CONFIGURACIÓN OAUTH 2.0 GOOGLE WORKSPACE (ZERO APPS SCRIPT)
 * -------------------------------------------------------------------------- */
export interface GoogleWorkspaceOAuthSetupDetail {
  target: GoogleWorkspaceTarget;
  ctx: TabularReportContext;
}

export const GOOGLE_WORKSPACE_OAUTH_SETUP_EVENT = 'esd:open-google-workspace-oauth-setup';

/* --------------------------------------------------------------------------
 * 6. DESPACHADOR UNIFICADO (TODOS LOS MÓDULOS + PLANTILLAS DEL CLIENTE)
 * -------------------------------------------------------------------------- */
export async function exportTabularDatasetReport(
  format: OperationalExportFormat,
  ctx: TabularReportContext
): Promise<{ fileName: string; hint: string; url?: string; requiresGoogleSetup?: boolean }> {
  const cfg = getActiveReportTemplateConfig();
  const stamp = new Date().toISOString().slice(0, 10);
  const safePrefix = ctx.filePrefix.replace(/[^A-Za-z0-9_-]+/g, '_');
  const baseName = `${safePrefix}_${stamp}`;

  if (format === 'XLSX') {
    const bytes = buildTabularXlsxBytes(ctx);
    triggerDownload(
      new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      `${baseName}.xlsx`
    );
    return { fileName: `${baseName}.xlsx`, hint: 'Libro Excel (.xlsx) descargado con Datos Filtrados y Resumen KPI.' };
  }

  if (format === 'PDF') {
    downloadTabularPdf(ctx, baseName);
    return { fileName: `${baseName}.pdf`, hint: `PDF ejecutivo (${cfg.pdfOrientation}) generado con ${cfg.documentControlCode}.` };
  }

  if (format === 'PPTX') {
    const bytes = buildTabularPptxBytes(ctx);
    triggerDownload(
      new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      }),
      `${baseName}.pptx`
    );
    return {
      fileName: `${baseName}.pptx`,
      hint: 'Presentación PowerPoint (.pptx) con tema corporativo, portada KPI y tablas nativas.',
    };
  }

  if (format === 'DOC') {
    const html = renderTabularHtmlWithTemplate(ctx);
    triggerDownload(new Blob([html], { type: 'application/msword;charset=utf-8' }), `${baseName}.doc`);
    return {
      fileName: `${baseName}.doc`,
      hint: cfg.customTemplateName
        ? `Documento Word generado con tu plantilla "${cfg.customTemplateName}".`
        : 'Documento Word (.doc) estructurado descargado.',
    };
  }

  if (format === 'HTML') {
    const html = renderTabularHtmlWithTemplate(ctx);
    triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${baseName}.html`);
    return {
      fileName: `${baseName}.html`,
      hint: cfg.customTemplateName
        ? `Reporte HTML generado con tu plantilla "${cfg.customTemplateName}".`
        : 'Reporte HTML autocontenido descargado.',
    };
  }

  // GOOGLE WORKSPACE NATIVO (OAuth 2.0 GIS + Drive API parametrizado — CERO descargas Office, CERO Apps Script)
  const googleTarget: GoogleWorkspaceTarget = format;
  const labelMap: Record<GoogleWorkspaceTarget, string> = {
    GOOGLE_SHEETS: 'Google Sheets',
    GOOGLE_DOCS: 'Google Docs',
    GOOGLE_SLIDES: 'Google Slides',
  };

  const result = await publishToGoogleWorkspaceNative({
    target: googleTarget,
    ctx,
    cfg,
    xlsxBytes: () => buildTabularXlsxBytes(ctx),
    pptxBytes: () => buildTabularPptxBytes(ctx),
    htmlContent: () => renderTabularHtmlWithTemplate(ctx),
  });

  if (result.published) {
    return {
      fileName: `${labelMap[googleTarget]} (Google Drive)`,
      hint: result.message,
      url: result.url,
    };
  }

  // Aún no existe un Client ID de Google OAuth configurado (ni en plataforma ni en el tenant)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<GoogleWorkspaceOAuthSetupDetail>(GOOGLE_WORKSPACE_OAUTH_SETUP_EVENT, {
        detail: { target: googleTarget, ctx },
      })
    );
  }
  return {
    fileName: `${labelMap[googleTarget]} (Autorización Google)`,
    hint: result.message,
    requiresGoogleSetup: true,
  };
}

export async function exportOperationalReport(
  format: OperationalExportFormat,
  ctx: OperationalReportContext
): Promise<{ fileName: string; hint: string; url?: string; requiresGoogleSetup?: boolean }> {
  return exportTabularDatasetReport(format, {
    filePrefix: 'ESD_Control_Operativo',
    title: ctx.title,
    filterSummary: ctx.filterSummary,
    generatedAt: ctx.generatedAt,
    columns: OPERATIONAL_HEADERS,
    rows: ctx.rows.map((r) => [
      r.id_activo,
      r.descripcion,
      r.tipo_activo,
      r.planta,
      r.area,
      r.protocolo,
      r.estado_auditoria,
      r.ultima_lectura || 'Sin lectura',
      r.ultima_auditoria || '—',
      r.proxima_auditoria || '—',
      r.tickets_abiertos,
    ]),
    kpis: [
      { label: 'Total Activos', value: ctx.kpis.total, accent: 'indigo' },
      { label: 'En Norma', value: ctx.kpis.cumple, accent: 'emerald' },
      { label: 'Por Vencer', value: ctx.kpis.por_vencer, accent: 'amber' },
      { label: 'Vencidas', value: ctx.kpis.vencido, accent: 'orange' },
      { label: 'Falla ESD', value: ctx.kpis.falla, accent: 'rose' },
      { label: 'Cumplimiento', value: `${ctx.kpis.cumplimiento_pct}%`, accent: 'blue' },
    ],
  });
}
