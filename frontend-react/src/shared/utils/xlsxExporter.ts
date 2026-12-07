import type { ConsolidatedAuditPackDto } from '../../core/types/domain';

export interface XlsxSheetSpec {
  name: string;
  headers: string[];
  rows: Array<Array<string | number | boolean | null | undefined>>;
}

function escapeXml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnLetters(colIndexZeroBased: number): string {
  let n = colIndexZeroBased + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildWorksheetXml(sheet: XlsxSheetSpec): string {
  const allRows: Array<{ cells: Array<string | number | boolean | null | undefined>; isHeader: boolean }> = [
    { cells: sheet.headers, isHeader: true },
    ...sheet.rows.map((r) => ({ cells: r, isHeader: false })),
  ];

  const rowsXml = allRows
    .map((row, rowIdx) => {
      const rNum = rowIdx + 1;
      const cellsXml = row.cells
        .map((cell, colIdx) => {
          const ref = `${columnLetters(colIdx)}${rNum}`;
          const styleAttr = row.isHeader ? ' s="1"' : '';
          if (typeof cell === 'number' && Number.isFinite(cell)) {
            return `<c r="${ref}"${styleAttr}><v>${cell}</v></c>`;
          }
          const text = escapeXml(cell ?? '');
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${text}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>'
  );
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipStore(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const checksum = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, entry.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);
    centralParts.push(centralHeader);

    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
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

  const totalLen = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLen);
  let cursor = 0;
  for (const p of localParts) {
    output.set(p, cursor);
    cursor += p.length;
  }
  for (const p of centralParts) {
    output.set(p, cursor);
    cursor += p.length;
  }
  output.set(eocd, cursor);
  return output;
}

/**
 * Construye un archivo binario Excel OOXML (.xlsx) genuino con múltiples hojas
 * sin dependencias externas (compatible con Excel, LibreOffice y Google Sheets).
 */
export function buildXlsxBinary(sheets: XlsxSheetSpec[]): Uint8Array {
  const encoder = new TextEncoder();
  const safeSheets = sheets.map((s, idx) => ({
    ...s,
    safeName: s.name.replace(/[\\/*?:[\]]/g, '_').slice(0, 31) || `Hoja_${idx + 1}`,
  }));

  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    safeSheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    '</Types>';

  const rootRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' +
    safeSheets
      .map((s, i) => `<sheet name="${escapeXml(s.safeName)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('') +
    '</sheets></workbook>';

  const wbRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    safeSheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    '</Relationships>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F4C81"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
    '</styleSheet>';

  const zipEntries: Array<{ name: string; data: Uint8Array }> = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypes) },
    { name: '_rels/.rels', data: encoder.encode(rootRels) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(wbRels) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
    ...safeSheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: encoder.encode(buildWorksheetXml(s)),
    })),
  ];

  return buildZipStore(zipEntries);
}

export function buildConsolidatedAuditPackSheets(pack: ConsolidatedAuditPackDto): XlsxSheetSpec[] {
  const s = pack.summary;
  return [
    {
      name: '1_Resumen_Ejecutivo',
      headers: ['Indicador Normativo ANSI/ESD S20.20', 'Valor'],
      rows: [
        ['Empresa / Tenant', `${s.razon_social} (${s.tenant_id})`],
        ['Alcance del Expediente', s.scope_label],
        ['Fecha Emisión UTC', s.generated_at_utc],
        ['Emitido por', s.generated_by],
        ['Sello WORM SHA-256', pack.manifest_sha256],
        ['Estaciones Activas Auditadas', s.total_assets],
        ['Estaciones en Cumplimiento', s.compliant_assets],
        ['Tasa de Cumplimiento (%)', s.compliance_rate_pct],
        ['Auditorías en Periodo', s.total_audits],
        ['Auditorías CUMPLE', s.audits_pass],
        ['Auditorías FALLA', s.audits_fail],
        ['Tickets CAPA en Periodo', s.total_capas],
        ['CAPA Cerrados Certificados', s.capas_closed],
        ['CAPA con Firma Step-Up MFA', s.capas_mfa_verified],
        ['SOPs Aprobados Vigentes', s.active_sops_count],
        ['Instrumentos Calibrados Vigentes', s.instruments_vigentes],
        ['Instrumentos Vencidos', s.instruments_vencidos],
      ],
    },
    {
      name: '2_Auditorias_S2020',
      headers: [
        'Folio Auditoría',
        'Fecha UTC',
        'Activo',
        'Descripción',
        'Planta',
        'Cuadrante / Ruta',
        'Turno',
        'Dictamen',
        'Lectura Científica',
        'Instrumento',
        'Certificado NIST',
        'Auditor',
      ],
      rows: pack.audits.map((a) => [
        a.id_auditoria,
        a.fecha,
        a.id_activo,
        a.descripcion_activo,
        a.planta,
        a.cuadrante_path,
        a.turno,
        a.dictamen,
        a.lectura_resumen,
        a.instrument_id || 'N/A',
        a.instrument_nist_cert || 'N/A',
        a.auditor,
      ]),
    },
    {
      name: '3_Cierres_CAPA_MFA',
      headers: [
        'Folio CAPA',
        'Activo',
        'Planta',
        'Cuadrante / Ruta',
        'Disciplina',
        'Responsable',
        'Estado',
        'Fecha Creación',
        'Fecha Cierre',
        'Medición Cierre',
        'Puntaje Gatekeeper',
        'SOP Referencia',
        'Firma MFA UTC',
        'Método MFA',
        'Causa Raíz',
      ],
      rows: pack.tickets.map((t) => [
        t.id_ticket,
        t.id_activo,
        t.planta,
        t.cuadrante_path,
        t.disciplina_responsable,
        t.asignado_a,
        t.estado,
        t.fecha_creacion,
        t.fecha_cierre || '',
        t.medicion_cierre || '',
        t.ai_quality_score ?? '',
        t.sop_referencia,
        t.mfa_verified_at_utc || 'No aplica',
        t.mfa_method || '',
        t.causa_raiz,
      ]),
    },
    {
      name: '4_SOPs_Vigentes',
      headers: ['Código', 'Versión', 'Título', 'Tipo Activo', 'Pack Normativo', 'Vigente Hasta', 'Aprobado Por', 'SHA-256'],
      rows: pack.sops.map((d) => [
        d.codigo_documento,
        d.version_doc,
        d.titulo,
        d.tipo_activo_target,
        d.standard_pack_code,
        d.vigente_hasta || 'N/A',
        d.aprobado_por,
        d.content_sha256 || '',
      ]),
    },
    {
      name: '5_Instrumentos_NIST',
      headers: ['ID Instrumento', 'Tipo', 'Marca / Modelo', 'Núm. Serie', 'Certificado NIST', 'Laboratorio', 'Calibración', 'Vencimiento', 'Estado'],
      rows: pack.instruments.map((i) => [
        i.id_instrumento,
        i.tipo_instrumento,
        i.marca_modelo,
        i.numero_serie,
        i.certificado_nist,
        i.laboratorio_calibracion || 'ISO/IEC 17025',
        i.fecha_calibracion,
        i.fecha_vencimiento,
        i.estado,
      ]),
    },
  ];
}

export function downloadXlsxWorkbook(fileName: string, sheets: XlsxSheetSpec[]): void {
  const bytes = buildXlsxBinary(sheets);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadConsolidatedAuditPackXlsx(pack: ConsolidatedAuditPackDto): void {
  downloadXlsxWorkbook(
    `Expediente_ANSI_ESD_S2020_${pack.summary.tenant_id}_${pack.summary.generated_at_utc.slice(0, 10)}.xlsx`,
    buildConsolidatedAuditPackSheets(pack)
  );
}
