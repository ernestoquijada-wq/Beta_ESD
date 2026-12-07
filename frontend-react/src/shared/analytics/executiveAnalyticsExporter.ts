import {
  getActiveReportTemplateConfig,
  GOOGLE_WORKSPACE_OAUTH_SETUP_EVENT,
  type GoogleWorkspaceOAuthSetupDetail,
  type TabularReportContext,
} from '../utils/multiFormatReportExporter';
import { publishToGoogleWorkspaceNative } from '../utils/googleWorkspacePublisher';
import {
  buildAutomaticInsights,
  STATUS_LABEL_ES,
  type FilteredExecutiveDataset,
} from './analyticsFilterModel';
import { buildExecutiveMultiSheetXlsxBytes } from './executiveXlsxBuilder';
import type { PlanComplianceSummary } from '../../../../src/domain/services/AuditPlanScheduleEngine';
import type { CapturedChartAsset } from './HighResEChartCard';
import type { ExecutiveExportAction } from './StickyAnalyticsFilterBar';

export { buildExecutiveMultiSheetXlsxBytes };

export interface ExecutiveExportInput {
  moduleTitle: string;
  filePrefix: string;
  appliedFilterLabels: string[];
  dataset: FilteredExecutiveDataset;
  capturedCharts: CapturedChartAsset[];
  goalPct?: number;
  planCompliance?: PlanComplianceSummary | null;
}

export interface ExecutiveExportResult {
  fileName: string;
  hint: string;
  url?: string;
  requiresGoogleSetup?: boolean;
}

function triggerFileDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Construye una presentación PowerPoint (.pptx / Google Slides) usando PptxGenJS
 * con portada ejecutiva KPI, conclusiones automáticas y capturas HD de las gráficas visibles en pantalla.
 */
async function buildExecutivePptxBytes(input: ExecutiveExportInput): Promise<Uint8Array> {
  const PptxGenJSModule = await import('pptxgenjs');
  const PptxGenJS = PptxGenJSModule.default;
  const pptx = new PptxGenJS();

  const cfg = getActiveReportTemplateConfig();
  const brandHex = String(cfg.headerColorHex || '#0F4C81').replace('#', '').toUpperCase();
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
  const filterSubtitle =
    input.appliedFilterLabels.length > 0
      ? `Filtros aplicados: ${input.appliedFilterLabels.join(' · ')}`
      : 'Alcance: Todas las estaciones y períodos disponibles';

  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = cfg.companyName;
  pptx.title = input.moduleTitle;
  pptx.subject = 'Presentación Ejecutiva de Cumplimiento Operativo';

  // ── DIAPOSITIVA 1: PORTADA EJECUTIVA + KPIS + CONCLUSIONES ──
  const cover = pptx.addSlide();
  cover.background = { color: 'F8FAFC' };

  cover.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: '100%',
    h: 1.55,
    fill: { color: brandHex },
  });

  cover.addText(cfg.companyName.toUpperCase(), {
    x: 0.6,
    y: 0.24,
    w: 9.5,
    h: 0.3,
    fontSize: 10,
    bold: true,
    color: 'BAE6FD',
    fontFace: 'Calibri',
  });

  cover.addText(input.moduleTitle, {
    x: 0.6,
    y: 0.52,
    w: 11.5,
    h: 0.55,
    fontSize: 26,
    bold: true,
    color: 'FFFFFF',
    fontFace: 'Calibri',
  });

  cover.addText(`Generado: ${generatedAt}  |  ${cfg.documentControlCode}`, {
    x: 0.6,
    y: 1.12,
    w: 11.5,
    h: 0.3,
    fontSize: 10,
    color: 'E0F2FE',
    fontFace: 'Calibri',
  });

  // Franja de filtros aplicados
  cover.addShape(pptx.ShapeType.roundRect, {
    x: 0.6,
    y: 1.78,
    w: 12.13,
    h: 0.5,
    fill: { color: 'FFFFFF' },
    line: { color: 'CBD5E1', width: 1 },
  });
  cover.addText(filterSubtitle.slice(0, 150), {
    x: 0.8,
    y: 1.88,
    w: 11.7,
    h: 0.3,
    fontSize: 10.5,
    bold: true,
    color: '334155',
    fontFace: 'Calibri',
  });

  // 4 Tarjetas KPI Ejecutivas
  const kpiDefs = [
    {
      label: 'CUMPLIMIENTO',
      value: `${compliancePct}%`,
      sub: `${inNorm} de ${totalStations} en norma (Meta ${goalPct}%)`,
      accent: compliancePct >= goalPct ? '059669' : 'D97706',
    },
    {
      label: 'ESTACIONES EN ALCANCE',
      value: String(totalStations),
      sub: `${areaSummary.length} áreas / cuadrantes`,
      accent: brandHex,
    },
    {
      label: 'VERIFICACIONES',
      value: String(audits.length),
      sub: `${audits.filter((a) => a.dictamen === 'CUMPLE').length} conformes`,
      accent: '0284C7',
    },
    {
      label: 'ACCIONES ABIERTAS',
      value: String(openCapas),
      sub: `${failed} estaciones en falla o vencidas`,
      accent: openCapas > 0 || failed > 0 ? 'E11D48' : '059669',
    },
  ];

  kpiDefs.forEach((k, idx) => {
    const x = 0.6 + idx * 3.08;
    cover.addShape(pptx.ShapeType.roundRect, {
      x,
      y: 2.52,
      w: 2.9,
      h: 1.48,
      fill: { color: 'FFFFFF' },
      line: { color: 'E2E8F0', width: 1 },
    });
    cover.addShape(pptx.ShapeType.rect, {
      x,
      y: 2.52,
      w: 2.9,
      h: 0.08,
      fill: { color: k.accent },
    });
    cover.addText(k.label, {
      x: x + 0.18,
      y: 2.7,
      w: 2.55,
      h: 0.25,
      fontSize: 9.5,
      bold: true,
      color: '64748B',
      fontFace: 'Calibri',
    });
    cover.addText(k.value, {
      x: x + 0.18,
      y: 2.98,
      w: 2.55,
      h: 0.55,
      fontSize: 28,
      bold: true,
      color: k.accent,
      fontFace: 'Calibri',
    });
    cover.addText(k.sub, {
      x: x + 0.18,
      y: 3.58,
      w: 2.55,
      h: 0.3,
      fontSize: 9.5,
      color: '475569',
      fontFace: 'Calibri',
    });
  });

  // Caja de Conclusiones Automáticas
  cover.addShape(pptx.ShapeType.roundRect, {
    x: 0.6,
    y: 4.28,
    w: 12.13,
    h: 2.65,
    fill: { color: 'FFFFFF' },
    line: { color: 'CBD5E1', width: 1 },
  });
  cover.addText('CONCLUSIONES AUTOMÁTICAS DEL PERÍODO', {
    x: 0.85,
    y: 4.44,
    w: 11.6,
    h: 0.3,
    fontSize: 11,
    bold: true,
    color: brandHex,
    fontFace: 'Calibri',
  });

  const insightBullets = insights.map((text) => ({
    text,
    options: { bullet: true, breakLine: true, fontSize: 12, color: '1E293B', paraSpaceAfter: 8 },
  }));
  cover.addText(insightBullets, {
    x: 0.85,
    y: 4.82,
    w: 11.6,
    h: 1.95,
    fontFace: 'Calibri',
    valign: 'top',
  });

  // ── DIAPOSITIVAS DE GRÁFICAS EN ALTA RESOLUCIÓN (CANVAS HD) ──
  for (const chart of input.capturedCharts) {
    const slide = pptx.addSlide();
    slide.background = { color: 'F8FAFC' };

    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: '100%',
      h: 0.92,
      fill: { color: brandHex },
    });

    slide.addText(chart.title, {
      x: 0.6,
      y: 0.16,
      w: 9.2,
      h: 0.36,
      fontSize: 19,
      bold: true,
      color: 'FFFFFF',
      fontFace: 'Calibri',
    });

    slide.addText(
      `${chart.subtitle || input.moduleTitle}  ·  Vista: ${chart.viewLabel}`,
      {
        x: 0.6,
        y: 0.54,
        w: 11.8,
        h: 0.28,
        fontSize: 10,
        color: 'E0F2FE',
        fontFace: 'Calibri',
      }
    );

    // Marco blanco de gráfica HD
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.55,
      y: 1.15,
      w: 12.23,
      h: 5.45,
      fill: { color: 'FFFFFF' },
      line: { color: 'E2E8F0', width: 1 },
    });

    slide.addImage({
      data: chart.dataUrl,
      x: 0.85,
      y: 1.35,
      w: 11.63,
      h: 5.05,
      sizing: { type: 'contain', w: 11.63, h: 5.05 },
    });

    slide.addText(
      chart.summaryHighlight
        ? `${chart.summaryHighlight}  |  ${filterSubtitle.slice(0, 95)}`
        : filterSubtitle.slice(0, 125),
      {
        x: 0.6,
        y: 6.82,
        w: 12.1,
        h: 0.35,
        fontSize: 9.5,
        color: '475569',
        fontFace: 'Calibri',
      }
    );
  }

  // ── DIAPOSITIVA ADICIONAL: CUMPLIMIENTO Y PUNTUALIDAD DEL PLAN PROGRAMADO ──
  if (input.planCompliance && input.planCompliance.ganttRows.length > 0) {
    const planSlide = pptx.addSlide();
    const pc = input.planCompliance;
    planSlide.background = { color: 'F8FAFC' };

    planSlide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: '100%',
      h: 0.92,
      fill: { color: brandHex },
    });
    planSlide.addText('Cumplimiento y Puntualidad del Plan: Auditorías vs. Verificaciones', {
      x: 0.6,
      y: 0.16,
      w: 11.8,
      h: 0.36,
      fontSize: 18,
      bold: true,
      color: 'FFFFFF',
      fontFace: 'Calibri',
    });
    planSlide.addText('Desglose En Tiempo · Fuera de Tiempo · Vencidas por Plan Activo', {
      x: 0.6,
      y: 0.54,
      w: 11.8,
      h: 0.28,
      fontSize: 10,
      color: 'E0F2FE',
      fontFace: 'Calibri',
    });

    const planKpis = [
      {
        title: 'PLAN DE AUDITORÍAS',
        pct: `${pc.auditPlanPct}%`,
        sub: `En Tiempo: ${pc.auditOnTime} · Fuera de Tiempo: ${pc.auditLate} · Vencidas: ${pc.auditExpired}`,
        accent: '4F46E5',
      },
      {
        title: 'PLAN DE VERIFICACIONES',
        pct: `${pc.verificationPlanPct}%`,
        sub: `En Tiempo: ${pc.verificationOnTime} · Fuera de Tiempo: ${pc.verificationLate} · Vencidas: ${pc.verificationExpired}`,
        accent: '059669',
      },
      {
        title: 'CUMPLIMIENTO GLOBAL DEL PLAN',
        pct: `${pc.globalPlanPct}%`,
        sub: `Puntualidad: ${pc.globalPunctualityPct}% (${pc.totalOnTime} en tiempo · ${pc.totalLate} tardías · ${pc.totalExpired} vencidas)`,
        accent: brandHex,
      },
    ];

    planKpis.forEach((pk, idx) => {
      const x = 0.6 + idx * 4.1;
      planSlide.addShape(pptx.ShapeType.roundRect, {
        x,
        y: 1.15,
        w: 3.9,
        h: 1.35,
        fill: { color: 'FFFFFF' },
        line: { color: 'CBD5E1', width: 1 },
      });
      planSlide.addShape(pptx.ShapeType.rect, {
        x,
        y: 1.15,
        w: 3.9,
        h: 0.08,
        fill: { color: pk.accent },
      });
      planSlide.addText(pk.title, {
        x: x + 0.16,
        y: 1.3,
        w: 3.6,
        h: 0.24,
        fontSize: 9,
        bold: true,
        color: '64748B',
        fontFace: 'Calibri',
      });
      planSlide.addText(pk.pct, {
        x: x + 0.16,
        y: 1.56,
        w: 3.6,
        h: 0.45,
        fontSize: 24,
        bold: true,
        color: pk.accent,
        fontFace: 'Calibri',
      });
      planSlide.addText(pk.sub, {
        x: x + 0.16,
        y: 2.04,
        w: 3.6,
        h: 0.36,
        fontSize: 8.5,
        color: '475569',
        fontFace: 'Calibri',
      });
    });

    const planTableRows: Array<Array<{ text: string; options?: Record<string, unknown> }>> = [
      [
        { text: 'Tipo', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex } } },
        { text: 'Plan', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex } } },
        { text: 'Estado', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex }, align: 'center' } },
        { text: 'En Tiempo', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex }, align: 'center' } },
        { text: 'Fuera Tiempo', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex }, align: 'center' } },
        { text: 'Vencidas', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex }, align: 'center' } },
        { text: 'Puntualidad', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex }, align: 'center' } },
      ],
      ...pc.ganttRows.slice(0, 8).map((r, idx) => {
        const bg = idx % 2 === 1 ? 'F1F5F9' : 'FFFFFF';
        return [
          { text: r.plan_type === 'AUDITORIA' ? 'Auditoría' : 'Verificación', options: { fill: { color: bg }, bold: true } },
          { text: r.nombre.slice(0, 36), options: { fill: { color: bg }, color: '0F172A' } },
          { text: r.window_label, options: { fill: { color: bg }, align: 'center', bold: true } },
          { text: String(r.on_time_count), options: { fill: { color: bg }, align: 'center', color: '059669', bold: true } },
          { text: String(r.late_count), options: { fill: { color: bg }, align: 'center', color: 'D97706', bold: true } },
          { text: String(r.expired_count), options: { fill: { color: bg }, align: 'center', color: 'E11D48', bold: true } },
          { text: `${r.punctuality_pct}%`, options: { fill: { color: bg }, align: 'center', bold: true } },
        ];
      }),
    ];

    planSlide.addTable(planTableRows, {
      x: 0.6,
      y: 2.72,
      w: 12.13,
      colW: [1.45, 4.18, 1.4, 1.25, 1.35, 1.2, 1.3],
      border: { type: 'solid', color: 'CBD5E1', pt: 0.75 },
      fontSize: 9.5,
      fontFace: 'Calibri',
      rowH: 0.4,
    });
  }

  // ── DIAPOSITIVA FINAL: TABLA RESUMEN POR ÁREA / CUADRANTE ──
  const tableSlide = pptx.addSlide();
  tableSlide.background = { color: 'F8FAFC' };

  tableSlide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: '100%',
    h: 0.92,
    fill: { color: brandHex },
  });
  tableSlide.addText('Resumen Operativo por Área / Cuadrante', {
    x: 0.6,
    y: 0.16,
    w: 11.5,
    h: 0.36,
    fontSize: 19,
    bold: true,
    color: 'FFFFFF',
    fontFace: 'Calibri',
  });
  tableSlide.addText(filterSubtitle.slice(0, 130), {
    x: 0.6,
    y: 0.54,
    w: 11.8,
    h: 0.28,
    fontSize: 10,
    color: 'E0F2FE',
    fontFace: 'Calibri',
  });

  const tableRows: Array<
    Array<{ text: string; options?: Record<string, unknown> }>
  > = [
    [
      { text: 'Área / Cuadrante', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex } } },
      { text: 'Planta', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex } } },
      { text: 'Estaciones', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex }, align: 'center' } },
      { text: 'En Norma', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex }, align: 'center' } },
      { text: 'Falla / Venc.', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex }, align: 'center' } },
      { text: '% Cumpl.', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex }, align: 'center' } },
      { text: 'Acc. Abiertas', options: { bold: true, color: 'FFFFFF', fill: { color: brandHex }, align: 'center' } },
    ],
    ...areaSummary.slice(0, 11).map((ar, idx) => {
      const bg = idx % 2 === 1 ? 'F1F5F9' : 'FFFFFF';
      return [
        { text: ar.area.slice(0, 32), options: { fill: { color: bg }, color: '0F172A', bold: true } },
        { text: ar.planta.slice(0, 24), options: { fill: { color: bg }, color: '475569' } },
        { text: String(ar.totalStations), options: { fill: { color: bg }, align: 'center' } },
        { text: String(ar.inNorm), options: { fill: { color: bg }, align: 'center', color: '059669', bold: true } },
        {
          text: String(ar.failed),
          options: {
            fill: { color: bg },
            align: 'center',
            color: ar.failed > 0 ? 'E11D48' : '475569',
            bold: ar.failed > 0,
          },
        },
        {
          text: `${ar.compliancePct}%`,
          options: {
            fill: { color: bg },
            align: 'center',
            bold: true,
            color: ar.compliancePct >= goalPct ? '059669' : 'D97706',
          },
        },
        { text: String(ar.openCapas), options: { fill: { color: bg }, align: 'center' } },
      ];
    }),
  ];

  tableSlide.addTable(tableRows, {
    x: 0.6,
    y: 1.2,
    w: 12.13,
    colW: [3.2, 2.3, 1.3, 1.3, 1.4, 1.3, 1.33],
    border: { type: 'solid', color: 'CBD5E1', pt: 0.75 },
    fontSize: 10.5,
    fontFace: 'Calibri',
    rowH: 0.42,
  });

  tableSlide.addText(cfg.footerText, {
    x: 0.6,
    y: 6.9,
    w: 12.1,
    h: 0.3,
    fontSize: 8.5,
    color: '64748B',
    fontFace: 'Calibri',
  });

  const out = await pptx.write({ outputType: 'uint8array' });
  return out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer);
}

function buildGoogleContextFallback(input: ExecutiveExportInput): TabularReportContext {
  const { stations, tickets } = input.dataset;
  const total = stations.length;
  const inNorm = stations.filter((s) => s.estado_auditoria === 'CUMPLE').length;
  const pct = total > 0 ? Math.round((inNorm / total) * 100) : 0;
  return {
    filePrefix: input.filePrefix,
    title: input.moduleTitle,
    filterSummary:
      input.appliedFilterLabels.length > 0
        ? input.appliedFilterLabels.join(' · ')
        : 'Alcance completo',
    generatedAt: new Date().toLocaleString('es-MX'),
    columns: ['ID Activo', 'Estación', 'Planta', 'Área', 'Norma', 'Estado', 'Acciones Abiertas'],
    rows: stations.map((s) => [
      s.id_activo,
      s.descripcion,
      s.planta || 'Planta Principal',
      s.area || 'General',
      s.protocolo || 'ANSI/ESD S20.20',
      STATUS_LABEL_ES[s.estado_auditoria] || s.estado_auditoria,
      Number(s.tickets_abiertos || 0),
    ]),
    kpis: [
      { label: 'Cumplimiento', value: `${pct}%`, accent: 'emerald' },
      { label: 'Estaciones', value: total, accent: 'blue' },
      { label: 'Acciones Abiertas', value: tickets.filter((t) => t.estado !== 'CERRADO').length, accent: 'rose' },
    ],
  };
}

/**
 * Despachador unificado de Exportación Inteligente:
 * - EXCEL_XLSX / GOOGLE_SHEETS: Datos filtrados + hoja Portada con Filtros + Resumen por Área
 * - PPTX_DECK / GOOGLE_SLIDES: Presentación ejecutiva con gráficas Canvas HD renderizadas
 */
export async function exportExecutiveAnalysis(
  action: ExecutiveExportAction,
  input: ExecutiveExportInput
): Promise<ExecutiveExportResult> {
  const cfg = getActiveReportTemplateConfig();
  const stamp = new Date().toISOString().slice(0, 10);
  const safePrefix = input.filePrefix.replace(/[^A-Za-z0-9_-]+/g, '_');
  const baseName = `${safePrefix}_${stamp}`;

  if (action === 'EXCEL_XLSX') {
    const bytes = buildExecutiveMultiSheetXlsxBytes({
      moduleTitle: input.moduleTitle,
      companyName: cfg.companyName,
      documentControlCode: cfg.documentControlCode,
      appliedFilterLabels: input.appliedFilterLabels,
      dataset: input.dataset,
      goalPct: input.goalPct,
      planCompliance: input.planCompliance,
    });
    triggerFileDownload(
      new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      `${baseName}.xlsx`
    );
    return {
      fileName: `${baseName}.xlsx`,
      hint: 'Libro Excel multi-hoja (Portada, Resumen por Área, Registros y Plan y Puntualidad) listo para Excel y Google Sheets.',
    };
  }

  if (action === 'PPTX_DECK') {
    const bytes = await buildExecutivePptxBytes(input);
    triggerFileDownload(
      new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      }),
      `${baseName}.pptx`
    );
    return {
      fileName: `${baseName}.pptx`,
      hint: `Presentación ejecutiva con portada KPI, conclusiones automáticas y ${input.capturedCharts.length} gráfica(s) en alta resolución (PowerPoint / Google Slides).`,
    };
  }

  const googleTarget = action === 'GOOGLE_SHEETS' ? 'GOOGLE_SHEETS' : 'GOOGLE_SLIDES';
  const tabularCtx = buildGoogleContextFallback(input);
  const pptxBytes = action === 'GOOGLE_SLIDES' ? await buildExecutivePptxBytes(input) : undefined;

  const result = await publishToGoogleWorkspaceNative({
    target: googleTarget,
    ctx: tabularCtx,
    cfg,
    xlsxBytes: () =>
      buildExecutiveMultiSheetXlsxBytes({
        moduleTitle: input.moduleTitle,
        companyName: cfg.companyName,
        documentControlCode: cfg.documentControlCode,
        appliedFilterLabels: input.appliedFilterLabels,
        dataset: input.dataset,
        goalPct: input.goalPct,
        planCompliance: input.planCompliance,
      }),
    pptxBytes: () => pptxBytes || new Uint8Array(),
    htmlContent: () => '',
  });

  if (result.published) {
    return {
      fileName: action === 'GOOGLE_SHEETS' ? 'Google Sheets (Drive)' : 'Google Slides (Drive)',
      hint: result.message,
      url: result.url,
    };
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<GoogleWorkspaceOAuthSetupDetail>(GOOGLE_WORKSPACE_OAUTH_SETUP_EVENT, {
        detail: { target: googleTarget, ctx: tabularCtx },
      })
    );
  }

  return {
    fileName: action === 'GOOGLE_SHEETS' ? 'Google Sheets' : 'Google Slides',
    hint: result.message,
    requiresGoogleSetup: true,
  };
}
