import { jsPDF } from 'jspdf';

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
  | 'HTML'
  | 'GOOGLE_SHEETS'
  | 'GOOGLE_SLIDES'
  | 'GOOGLE_DOCS';

const HEADERS = [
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

function toRowCells(r: OperationalReportRow): Array<string | number> {
  return [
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
  ];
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
 * Mini-empaquetador ZIP (Store / sin dependencias) para OpenXML (.xlsx / .pptx)
 * -------------------------------------------------------------------------- */
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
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
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // Store
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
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
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    output.set(part, cursor);
    cursor += part.length;
  }
  return output;
}

/* --------------------------------------------------------------------------
 * 1. EXCEL NATIVO (.xlsx OpenXML Multi-Hoja: Resumen KPI + Estaciones)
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

export function buildOperationalXlsxBytes(ctx: OperationalReportContext): Uint8Array {
  const summaryRows: Array<Array<string | number>> = [
    ['Indicador Operativo ANSI/ESD S20.20', 'Valor'],
    ['Reporte', ctx.title],
    ['Filtros Aplicados', ctx.filterSummary],
    ['Fecha de Generación', ctx.generatedAt],
    ['Total Estaciones Filtradas', ctx.kpis.total],
    ['% Cumplimiento EPA', `${ctx.kpis.cumplimiento_pct}%`],
    ['En Norma (CUMPLE)', ctx.kpis.cumple],
    ['Por Vencer (≤ 7d)', ctx.kpis.por_vencer],
    ['Vencidas', ctx.kpis.vencido],
    ['Falla ESD', ctx.kpis.falla],
    ['CAPA Abiertos', ctx.kpis.capa_abiertos],
    ['Sin Auditar', ctx.kpis.sin_auditoria],
  ];

  const detailRows: Array<Array<string | number>> = [
    HEADERS,
    ...ctx.rows.map(toRowCells),
  ];

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="10"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F4C81"/><bgColor indexed="64"/></patternFill></fill>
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
    <sheet name="Estaciones ESD" sheetId="1" r:id="rId1"/>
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
 * 2. POWERPOINT NATIVO (.pptx OpenXML — compatible PowerPoint y Google Slides)
 * -------------------------------------------------------------------------- */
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
  const fillXml = fillHex
    ? `<a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>`
    : '<a:noFill/>';
  const pXml = paragraphs
    .map(
      (p) =>
        `<a:p><a:r><a:rPr lang="es-MX" sz="${(p.size ?? 14) * 100}" b="${p.bold ? '1' : '0'}"><a:solidFill><a:srgbClr val="${p.color ?? '0F172A'}"/></a:solidFill></a:rPr><a:t>${escapeXml(p.text)}</a:t></a:r></a:p>`
    )
    .join('');

  return `<p:sp>
    <p:nvSpPr><p:cNvPr id="${id}" name="${escapeXml(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
    <p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillXml}</p:spPr>
    <p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="68580" rIns="91440" bIns="68580"/><a:lstStyle/>${pXml}</p:txBody>
  </p:sp>`;
}

function wrapPptSlide(shapesXml: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${shapesXml}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

export function buildOperationalPptxBytes(ctx: OperationalReportContext): Uint8Array {
  // Slide 1: Portada Ejecutiva + KPIs principales
  const kpiBlocks = [
    { label: 'EN NORMA', val: String(ctx.kpis.cumple), bg: 'D1FAE5', fg: '065F46' },
    { label: 'POR VENCER', val: String(ctx.kpis.por_vencer), bg: 'FEF3C7', fg: '92400E' },
    { label: 'VENCIDAS', val: String(ctx.kpis.vencido), bg: 'FFEDD5', fg: '9A3412' },
    { label: 'FALLA ESD', val: String(ctx.kpis.falla), bg: 'FFE4E6', fg: '9F1239' },
    { label: 'CAPA ABIERTOS', val: String(ctx.kpis.capa_abiertos), bg: 'DBEAFE', fg: '0F4C81' },
    { label: 'SIN AUDITAR', val: String(ctx.kpis.sin_auditoria), bg: 'F1F5F9', fg: '334155' },
  ];

  const slide1Shapes = [
    pptTextBox(
      2,
      'HeaderBanner',
      0,
      0,
      9144000,
      1450000,
      [
        { text: `ESD CONTROL · ${ctx.title.toUpperCase()}`, size: 22, bold: true, color: 'FFFFFF' },
        { text: `Cumplimiento EPA: ${ctx.kpis.cumplimiento_pct}%  |  Activos en reporte: ${ctx.kpis.total}  |  Generado: ${ctx.generatedAt}`, size: 11, color: 'E0F2FE' },
        { text: `Criterios: ${ctx.filterSummary}`, size: 10, color: 'BAE6FD' },
      ],
      '0F4C81'
    ),
    ...kpiBlocks.map((k, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      return pptTextBox(
        10 + idx,
        `Kpi_${idx}`,
        380000 + col * 2850000,
        1850000 + row * 1450000,
        2620000,
        1200000,
        [
          { text: k.label, size: 11, bold: true, color: k.fg },
          { text: k.val, size: 30, bold: true, color: k.fg },
        ],
        k.bg
      );
    }),
  ].join('\n');

  // Slide 2+: Detalle de Estaciones (hasta 12 filas por slide)
  const slidesXml: string[] = [wrapPptSlide(slide1Shapes)];
  const chunkSize = 12;
  const totalPages = Math.max(1, Math.ceil(ctx.rows.length / chunkSize));

  for (let page = 0; page < totalPages; page++) {
    const slice = ctx.rows.slice(page * chunkSize, (page + 1) * chunkSize);
    const lines = slice.length > 0
      ? slice.map((r) => ({
          text: `${r.id_activo}  |  ${r.descripcion.slice(0, 34)}  |  ${r.area.slice(0, 20)}  |  ${r.estado_auditoria}  |  ${r.ultima_lectura || 'Sin lectura'}  |  Vig: ${r.proxima_auditoria || '—'}`,
          size: 11,
          bold: r.estado_auditoria === 'FALLA' || r.estado_auditoria === 'VENCIDO',
          color:
            r.estado_auditoria === 'FALLA'
              ? 'BE123C'
              : r.estado_auditoria === 'VENCIDO'
                ? 'C2410C'
                : r.estado_auditoria === 'CUMPLE'
                  ? '047857'
                  : '1E293B',
        }))
      : [{ text: 'Sin estaciones que coincidan con el filtro seleccionado.', size: 12, color: '64748B' }];

    const detailShapes = [
      pptTextBox(
        2,
        `SlideTitle_${page}`,
        0,
        0,
        9144000,
        820000,
        [
          { text: `DETALLE DE ESTACIONES ESD (${page + 1}/${totalPages})`, size: 18, bold: true, color: 'FFFFFF' },
          { text: ctx.filterSummary, size: 10, color: 'E0F2FE' },
        ],
        '0F4C81'
      ),
      pptTextBox(
        3,
        `TableBody_${page}`,
        260000,
        980000,
        8620000,
        5600000,
        [
          { text: 'ID  |  ESTACIÓN  |  ÁREA EPA  |  ESTADO  |  LECTURA  |  VIGENCIA', size: 11, bold: true, color: '0F4C81' },
          ...lines,
        ],
        'F8FAFC'
      ),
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
  const slideIdList = slidesXml
    .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`)
    .join('');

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
    {
      name: 'ppt/slideMasters/slideMaster1.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`,
    },
    {
      name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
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
 * 3. PDF EJECUTIVO (jsPDF apaisado con KPIs y tabla detallada)
 * -------------------------------------------------------------------------- */
function downloadOperationalPdf(ctx: OperationalReportContext, baseName: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const drawHeader = () => {
    doc.setFillColor(15, 76, 129);
    doc.rect(0, 0, pageW, 56, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(`ESD CONTROL · ${ctx.title}`, 28, 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Generado: ${ctx.generatedAt}  |  Criterios: ${ctx.filterSummary.slice(0, 115)}`, 28, 44);
  };

  drawHeader();
  let y = 74;

  // Strip KPI resumido
  const kpiBoxes = [
    { label: 'En Norma', val: String(ctx.kpis.cumple), bg: [236, 253, 245] as const, fg: [4, 120, 87] as const },
    { label: 'Por Vencer', val: String(ctx.kpis.por_vencer), bg: [255, 251, 235] as const, fg: [180, 83, 9] as const },
    { label: 'Vencidas', val: String(ctx.kpis.vencido), bg: [255, 247, 237] as const, fg: [194, 65, 12] as const },
    { label: 'Falla ESD', val: String(ctx.kpis.falla), bg: [255, 241, 242] as const, fg: [190, 18, 60] as const },
    { label: 'CAPA Abiertos', val: String(ctx.kpis.capa_abiertos), bg: [239, 246, 255] as const, fg: [15, 76, 129] as const },
    { label: 'Cumplimiento', val: `${ctx.kpis.cumplimiento_pct}%`, bg: [241, 245, 249] as const, fg: [15, 23, 42] as const },
  ];
  const boxW = (pageW - 56 - 50) / 6;
  kpiBoxes.forEach((b, i) => {
    const bx = 28 + i * (boxW + 10);
    doc.setFillColor(b.bg[0], b.bg[1], b.bg[2]);
    doc.roundedRect(bx, y, boxW, 38, 4, 4, 'F');
    doc.setTextColor(b.fg[0], b.fg[1], b.fg[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(b.val, bx + 10, y + 18);
    doc.setFontSize(8);
    doc.text(b.label, bx + 10, y + 31);
  });

  y += 54;
  const cols = [
    { label: 'ID', x: 28, w: 68 },
    { label: 'Estación / Activo', x: 96, w: 165 },
    { label: 'Cat.', x: 261, w: 62 },
    { label: 'Planta / Área', x: 323, w: 155 },
    { label: 'Estado', x: 478, w: 72 },
    { label: 'Últ. Lectura', x: 550, w: 92 },
    { label: 'Últ. Audit.', x: 642, w: 72 },
    { label: 'Vigencia', x: 714, w: 72 },
    { label: 'CAPA', x: 786, w: 30 },
  ];

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(28, y, pageW - 56, 20, 'F');
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    cols.forEach((c) => doc.text(c.label, c.x + 3, y + 13));
    y += 22;
  };

  drawTableHeader();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  ctx.rows.forEach((r, idx) => {
    if (y > pageH - 42) {
      doc.addPage();
      drawHeader();
      y = 74;
      drawTableHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
    }
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(28, y - 2, pageW - 56, 18, 'F');
    }
    doc.setTextColor(15, 23, 42);
    doc.text(r.id_activo.slice(0, 12), cols[0].x + 3, y + 10);
    doc.text(r.descripcion.slice(0, 32), cols[1].x + 3, y + 10);
    doc.text(r.tipo_activo.slice(0, 11), cols[2].x + 3, y + 10);
    doc.text(`${r.area} · ${r.planta}`.slice(0, 30), cols[3].x + 3, y + 10);
    doc.text(r.estado_auditoria, cols[4].x + 3, y + 10);
    doc.text((r.ultima_lectura || 'Sin lectura').slice(0, 18), cols[5].x + 3, y + 10);
    doc.text((r.ultima_auditoria || '—').slice(0, 10), cols[6].x + 3, y + 10);
    doc.text((r.proxima_auditoria || '—').slice(0, 10), cols[7].x + 3, y + 10);
    doc.text(String(r.tickets_abiertos), cols[8].x + 6, y + 10);
    y += 18;
  });

  doc.save(`${baseName}.pdf`);
}

/* --------------------------------------------------------------------------
 * 4. HTML INTERACTIVO & GOOGLE DOCS (.html / .doc) + TSV / CSV GOOGLE SHEETS
 * -------------------------------------------------------------------------- */
export function buildOperationalHtmlReport(ctx: OperationalReportContext): string {
  const statusColor = (st: string) => {
    if (st === 'CUMPLE') return '#047857;background:#ecfdf5;border:1px solid #a7f3d0';
    if (st === 'POR_VENCER') return '#b45309;background:#fffbeb;border:1px solid #fde68a';
    if (st === 'VENCIDO') return '#c2410c;background:#fff7ed;border:1px solid #fed7aa';
    if (st === 'FALLA') return '#be123c;background:#fff1f2;border:1px solid #fecdd3';
    return '#475569;background:#f1f5f9;border:1px solid #cbd5e1';
  };

  const rowsHtml = ctx.rows
    .map(
      (r) => `<tr>
      <td style="font-family:monospace;font-weight:700">${escapeHtml(r.id_activo)}</td>
      <td>${escapeHtml(r.descripcion)}</td>
      <td>${escapeHtml(r.tipo_activo)}</td>
      <td>${escapeHtml(r.planta)}</td>
      <td>${escapeHtml(r.area)}</td>
      <td>${escapeHtml(r.protocolo)}</td>
      <td><span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;color:${statusColor(r.estado_auditoria)}">${escapeHtml(r.estado_auditoria)}</span></td>
      <td style="font-family:monospace">${escapeHtml(r.ultima_lectura || 'Sin lectura')}</td>
      <td>${escapeHtml(r.ultima_auditoria || '—')}</td>
      <td>${escapeHtml(r.proxima_auditoria || '—')}</td>
      <td style="text-align:center;font-weight:700">${r.tickets_abiertos}</td>
    </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(ctx.title)} — ESD Control</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; margin: 24px; color: #0f172a; background: #f8fafc; }
  .banner { background: linear-gradient(135deg,#0f4c81,#0078d4); color: #fff; padding: 20px 24px; border-radius: 12px; margin-bottom: 18px; }
  .kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; margin-bottom: 18px; }
  .kpi { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
  .kpi strong { display: block; font-size: 20px; }
  .kpi span { font-size: 11px; color: #475569; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 10px; overflow: hidden; box-shadow: 0 1px 3px rgba(15,23,42,.08); font-size: 12px; }
  th { background: #0f4c81; color: #fff; text-align: left; padding: 9px 10px; font-size: 11px; text-transform: uppercase; }
  td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
  tr:nth-child(even) td { background: #f8fafc; }
</style>
</head>
<body>
  <div class="banner">
    <h1 style="margin:0;font-size:20px">${escapeHtml(ctx.title)}</h1>
    <p style="margin:6px 0 0;font-size:12px;opacity:.92">Cumplimiento EPA: <strong>${ctx.kpis.cumplimiento_pct}%</strong> · Activos: <strong>${ctx.kpis.total}</strong> · Generado: ${escapeHtml(ctx.generatedAt)}</p>
    <p style="margin:4px 0 0;font-size:11px;opacity:.85">Filtros: ${escapeHtml(ctx.filterSummary)}</p>
  </div>
  <div class="kpis">
    <div class="kpi" style="border-top:3px solid #059669"><strong style="color:#047857">${ctx.kpis.cumple}</strong><span>En Norma</span></div>
    <div class="kpi" style="border-top:3px solid #d97706"><strong style="color:#b45309">${ctx.kpis.por_vencer}</strong><span>Por Vencer</span></div>
    <div class="kpi" style="border-top:3px solid #ea580c"><strong style="color:#c2410c">${ctx.kpis.vencido}</strong><span>Vencidas</span></div>
    <div class="kpi" style="border-top:3px solid #e11d48"><strong style="color:#be123c">${ctx.kpis.falla}</strong><span>Falla ESD</span></div>
    <div class="kpi" style="border-top:3px solid #0078d4"><strong style="color:#0f4c81">${ctx.kpis.capa_abiertos}</strong><span>CAPA Abiertos</span></div>
    <div class="kpi" style="border-top:3px solid #64748b"><strong style="color:#334155">${ctx.kpis.sin_auditoria}</strong><span>Sin Auditar</span></div>
  </div>
  <table>
    <thead><tr>${HEADERS.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;
}

function buildTsv(ctx: OperationalReportContext): string {
  const lines = [
    HEADERS.join('\t'),
    ...ctx.rows.map((r) => toRowCells(r).map((c) => String(c).replace(/\t|\r|\n/g, ' ')).join('\t')),
  ];
  return lines.join('\n');
}

/* --------------------------------------------------------------------------
 * 5. DESPACHADOR UNIFICADO DE EXPORTACIÓN
 * -------------------------------------------------------------------------- */
export async function exportOperationalReport(
  format: OperationalExportFormat,
  ctx: OperationalReportContext
): Promise<{ fileName: string; hint: string }> {
  const stamp = new Date().toISOString().slice(0, 10);
  const baseName = `ESD_Control_Reporte_${stamp}`;

  if (format === 'XLSX') {
    const bytes = buildOperationalXlsxBytes(ctx);
    triggerDownload(
      new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      `${baseName}.xlsx`
    );
    return {
      fileName: `${baseName}.xlsx`,
      hint: 'Libro Excel (.xlsx) con 2 hojas: Estaciones ESD y Resumen KPI.',
    };
  }

  if (format === 'PDF') {
    downloadOperationalPdf(ctx, baseName);
    return {
      fileName: `${baseName}.pdf`,
      hint: 'Documento PDF ejecutivo apaisado ANSI/ESD S20.20 descargado.',
    };
  }

  if (format === 'PPTX') {
    const bytes = buildOperationalPptxBytes(ctx);
    triggerDownload(
      new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      }),
      `${baseName}.pptx`
    );
    return {
      fileName: `${baseName}.pptx`,
      hint: 'Presentación PowerPoint (.pptx) con portada KPI y tabla paginada.',
    };
  }

  if (format === 'HTML') {
    const html = buildOperationalHtmlReport(ctx);
    triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${baseName}.html`);
    return {
      fileName: `${baseName}.html`,
      hint: 'Reporte HTML interactivo autocontenido listo para navegador o impresión.',
    };
  }

  if (format === 'GOOGLE_SHEETS') {
    const bytes = buildOperationalXlsxBytes(ctx);
    triggerDownload(
      new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      `${baseName}_GoogleSheets.xlsx`
    );
    try {
      await navigator.clipboard?.writeText(buildTsv(ctx));
    } catch {
      // Clipboard optional
    }
    window.open('https://sheets.new', '_blank', 'noopener,noreferrer');
    return {
      fileName: `${baseName}_GoogleSheets.xlsx`,
      hint: 'Tabla copiada al portapapeles (pega con Ctrl+V en Google Sheets) y .xlsx descargado para importar.',
    };
  }

  if (format === 'GOOGLE_SLIDES') {
    const bytes = buildOperationalPptxBytes(ctx);
    triggerDownload(
      new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      }),
      `${baseName}_GoogleSlides.pptx`
    );
    window.open('https://slides.new', '_blank', 'noopener,noreferrer');
    return {
      fileName: `${baseName}_GoogleSlides.pptx`,
      hint: 'Presentación .pptx descargada y Google Slides abierto (Archivo → Importar diapositivas).',
    };
  }

  // GOOGLE_DOCS
  const html = buildOperationalHtmlReport(ctx);
  triggerDownload(new Blob([html], { type: 'application/msword;charset=utf-8' }), `${baseName}_GoogleDocs.doc`);
  window.open('https://docs.new', '_blank', 'noopener,noreferrer');
  return {
    fileName: `${baseName}_GoogleDocs.doc`,
    hint: 'Documento .doc estructurado descargado y Google Docs abierto para subir/editar.',
  };
}
