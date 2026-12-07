import {
  buildAutomaticInsights,
  STATUS_LABEL_ES,
  type FilteredExecutiveDataset,
} from './analyticsFilterModel';
import type { PlanComplianceSummary } from '../../../../src/domain/services/AuditPlanScheduleEngine';

export interface ExecutiveXlsxBuildInput {
  moduleTitle: string;
  companyName?: string;
  documentControlCode?: string;
  appliedFilterLabels: string[];
  dataset: FilteredExecutiveDataset;
  goalPct?: number;
  planCompliance?: PlanComplianceSummary | null;
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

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

function buildZipStoreBytes(entries: ReadonlyArray<{ name: string; content: string }>): Uint8Array {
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
    cv.setUint16(10, 0, true);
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

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of localParts) {
    result.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    result.set(part, pos);
    pos += part.length;
  }
  result.set(eocd, pos);
  return result;
}

function buildWorksheetXml(
  rows: ReadonlyArray<ReadonlyArray<string | number>>,
  headerRowIndex: number = 0
): string {
  const xmlRows = rows
    .map((cells, rIdx) => {
      const rowNum = rIdx + 1;
      const cellXml = cells
        .map((val, cIdx) => {
          const ref = `${colLetter(cIdx)}${rowNum}`;
          const styleAttr = rIdx === headerRowIndex ? ' s="1"' : '';
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}"${styleAttr}><v>${val}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${xmlRows}</sheetData>
</worksheet>`;
}

/**
 * Construye un libro Excel (.xlsx) multi-hoja compatible con Microsoft Excel y Google Sheets:
 * - Hoja 1: Portada y Filtros (KPIs ejecutivos, filtros aplicados y conclusiones automáticas)
 * - Hoja 2: Resumen por Area (tabla agregada de cumplimiento y fallas)
 * - Hoja 3: Registros Filtrados (estaciones en alcance exacto)
 */
export function buildExecutiveMultiSheetXlsxBytes(input: ExecutiveXlsxBuildInput): Uint8Array {
  const companyName = input.companyName || 'ESD Control Corporativo';
  const documentControlCode = input.documentControlCode || 'FOR-ESD-014 Rev. 03';
  const goalPct = input.goalPct ?? 95;
  const generatedAt = new Date().toLocaleString('es-MX');
  const { stations, audits, tickets, areaSummary } = input.dataset;
  const totalStations = stations.length;
  const inNorm = stations.filter((s) => s.estado_auditoria === 'CUMPLE').length;
  const failed = stations.filter(
    (s) => s.estado_auditoria === 'FALLA' || s.estado_auditoria === 'VENCIDO'
  ).length;
  const openCapas = tickets.filter((t) => t.estado !== 'CERRADO').length;
  const compliancePct = totalStations > 0 ? Math.round((inNorm / totalStations) * 100) : 0;
  const insights = buildAutomaticInsights(input.dataset, goalPct);

  const coverRows: Array<Array<string | number>> = [
    [`${companyName} · ${input.moduleTitle}`, 'Reporte de Datos Filtrados'],
    ['Fecha de generación', generatedAt],
    ['Control documental', documentControlCode],
    ['', ''],
    ['INDICADORES PRINCIPALES', 'VALOR'],
    ['Cumplimiento normativo (%)', `${compliancePct}%`],
    ['Estaciones en alcance', totalStations],
    ['Estaciones en norma', inNorm],
    ['Estaciones en falla o vencidas', failed],
    ['Verificaciones en período', audits.length],
    ['Acciones correctivas abiertas', openCapas],
    ...(input.planCompliance
      ? [
          ['', ''],
          ['CUMPLIMIENTO Y PUNTUALIDAD DEL PLAN PROGRAMADO', 'VALOR'],
          ['Cumplimiento Plan de Auditorías (%)', `${input.planCompliance.auditPlanPct}% (Puntualidad ${input.planCompliance.auditPunctualityPct}%)`],
          ['Auditorías En Tiempo / Fuera de Tiempo / Vencidas', `${input.planCompliance.auditOnTime} / ${input.planCompliance.auditLate} / ${input.planCompliance.auditExpired}`],
          ['Cumplimiento Plan de Verificaciones (%)', `${input.planCompliance.verificationPlanPct}% (Puntualidad ${input.planCompliance.verificationPunctualityPct}%)`],
          ['Verificaciones En Tiempo / Fuera de Tiempo / Vencidas', `${input.planCompliance.verificationOnTime} / ${input.planCompliance.verificationLate} / ${input.planCompliance.verificationExpired}`],
          ['Cumplimiento Global del Plan (%)', `${input.planCompliance.globalPlanPct}% (Puntualidad ${input.planCompliance.globalPunctualityPct}%)`],
          ['Totales En Tiempo / Fuera de Tiempo / Vencidas', `${input.planCompliance.totalOnTime} / ${input.planCompliance.totalLate} / ${input.planCompliance.totalExpired}`],
        ]
      : []),
    ['', ''],
    ['FILTROS APLICADOS EN PANTALLA', 'ESTADO'],
    ...(input.appliedFilterLabels.length > 0
      ? input.appliedFilterLabels.map((lbl, idx) => [`Filtro ${idx + 1}`, lbl])
      : [['Alcance', 'Sin filtros restrictivos (vista completa)']]),
    ['', ''],
    ['CONCLUSIONES AUTOMÁTICAS', 'DETALLE'],
    ...insights.map((ins, idx) => [`Conclusión ${idx + 1}`, ins]),
  ];

  const areaRows: Array<Array<string | number>> = [
    [
      'Área / Cuadrante',
      'Planta',
      'Total Estaciones',
      'En Norma',
      'Por Vencer / Pendiente',
      'Falla / Vencida',
      '% Cumplimiento',
      'Verificaciones',
      'Hallazgos',
      'Acciones Abiertas',
    ],
    ...areaSummary.map((a) => [
      a.area,
      a.planta,
      a.totalStations,
      a.inNorm,
      a.warning,
      a.failed,
      a.compliancePct,
      a.auditsCount,
      a.auditFails,
      a.openCapas,
    ]),
  ];

  const stationRows: Array<Array<string | number>> = [
    [
      'ID Activo',
      'Estación / Descripción',
      'Planta',
      'Área / Cuadrante',
      'Norma / Protocolo',
      'Estado',
      'Última Lectura',
      'Última Verificación',
      'Próxima Vigencia',
      'Acciones Abiertas',
    ],
    ...stations.map((s) => [
      s.id_activo,
      s.descripcion,
      s.planta || 'Planta Principal',
      s.area || 'General',
      s.protocolo || 'ANSI/ESD S20.20',
      STATUS_LABEL_ES[s.estado_auditoria] || s.estado_auditoria,
      s.ultima_lectura || 'Sin lectura',
      s.ultima_auditoria || '—',
      s.proxima_auditoria || '—',
      Number(s.tickets_abiertos || 0),
    ]),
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
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F4C81"/></patternFill></fill>
  </fills>
  <borders count="1"><border/></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  const planRows: Array<Array<string | number>> = [
    [
      'Tipo de Plan',
      'Nombre del Plan',
      'Estado Actual',
      'Tiempo Restante',
      'Límite de Ejecución',
      'Planeadas',
      'Ejecutadas',
      'En Tiempo',
      'Fuera de Tiempo',
      'Vencidas',
      '% Cumplimiento',
      '% Puntualidad',
      'Política al Vencer',
    ],
    ...(input.planCompliance?.ganttRows || []).map((r) => [
      r.plan_type === 'AUDITORIA' ? 'Auditoría de Proceso' : 'Verificación Técnica',
      r.nombre,
      r.window_label,
      r.remaining_label,
      r.deadline_summary,
      r.planned_count,
      r.executed_count,
      r.on_time_count,
      r.late_count,
      r.expired_count,
      r.compliance_pct,
      r.punctuality_pct,
      r.expiry_policy === 'BLOCK_AND_ESCALATE' ? 'Bloquear y escalar' : 'Permitir entrega tardía',
    ]),
  ];

  const includePlanSheet = Boolean(input.planCompliance && input.planCompliance.ganttRows.length > 0);

  return buildZipStoreBytes([
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>${
    includePlanSheet
      ? '\n  <Override PartName="/xl/worksheets/sheet4.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
      : ''
  }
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
    <sheet name="Portada y Filtros" sheetId="1" r:id="rId1"/>
    <sheet name="Resumen por Area" sheetId="2" r:id="rId2"/>
    <sheet name="Registros Filtrados" sheetId="3" r:id="rId3"/>${
      includePlanSheet ? '\n    <sheet name="Plan y Puntualidad" sheetId="4" r:id="rId4"/>' : ''
    }
  </sheets>
</workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>${
    includePlanSheet
      ? '\n  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet4.xml"/>\n  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
      : '\n  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
  }
</Relationships>`,
    },
    { name: 'xl/styles.xml', content: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', content: buildWorksheetXml(coverRows, 0) },
    { name: 'xl/worksheets/sheet2.xml', content: buildWorksheetXml(areaRows, 0) },
    { name: 'xl/worksheets/sheet3.xml', content: buildWorksheetXml(stationRows, 0) },
    ...(includePlanSheet ? [{ name: 'xl/worksheets/sheet4.xml', content: buildWorksheetXml(planRows, 0) }] : []),
  ]);
}
