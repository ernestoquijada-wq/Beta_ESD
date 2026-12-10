/**
 * Capítulo 2 · Calidad, Spotlight Exclusivo en AgenteESD ⚡, Ciclo de Vida, Diff Dual y Exportación Multiformato
 * Protagonista: Javier Morales · Responsable de Calidad S20.20 (ElectroTech Manufactura)
 */
import { buildChapterBannerHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter02({ director }) {
  // Pre-cargar Centro de Control antes de mostrar el overlay de título -> 0 flash blanco
  await director.switchPersonaSession({
    email: 'carlos.mendoza@electrotech-ems.com',
    tenantId: 'TNT-ELECTRO-01',
  });
  await director.clickSidebar('Centro de Control', 550);
  await director.showChapterBannerOverlay(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 02 · CALIDAD E INTELIGENCIA',
      title: 'AgenteESD ⚡, Ciclo de Vida, Diff Dual y Exportación Multiformato',
      roleTag: 'Javier Morales · Responsable de Calidad S20.20',
      bullets: [
        'AgenteESD ⚡ en primer plano: datos vivos + SOPs + S20.20',
        'Ciclo de vida e Historial Diff en Activos y Checklists',
        'Exportación certificada: PDF, Excel, PowerPoint y Google Workspace',
      ],
    })
  );
  await director.markContentReady(550);

  // s01: Transición oscura suave (0.4s) al Centro de Control ya cargado
  await director.runScene('cap02_s01', async (d) => {
    await d.page.waitForTimeout(d.dryRun ? 300 : 2000);
    await d.dismissChapterBannerOverlay(400);
    await d.smoothScroll(360, 800);
    await d.smoothScrollTop(550);
  });

  // s02: Reportes e Inteligencia -> abrir Exportar Análisis y MANTENERLO ABIERTO toda la narración
  await director.runScene('cap02_s02', async (d) => {
    await d.clickSidebar('Reportes e Inteligencia', 850);
    const exportBtn = d.page.getByRole('button', { name: /Exportar Análisis/i }).first();
    await d.assertVisible(exportBtn, 'Botón Exportar Análisis en Reportes e Inteligencia');
    await d.clickLocator(exportBtn, 950);

    // Verificar y recorrer opciones visibles manteniéndolo ABIERTO hasta el final de s02
    const excelOpt = d.page.getByRole('button', { name: /Exportar a Excel/i }).first();
    const sheetsOpt = d.page.getByRole('button', { name: /Exportar a Google Sheets/i }).first();
    const pptxOpt = d.page.getByRole('button', { name: /Generar Presentación/i }).first();
    const slidesOpt = d.page.getByRole('button', { name: /Generar en Google Slides/i }).first();
    await d.assertVisible(excelOpt, 'Opción Exportar a Excel (.xlsx)');
    await d.assertVisible(sheetsOpt, 'Opción Exportar a Google Sheets');
    await d.assertVisible(slidesOpt, 'Opción Generar en Google Slides');

    await d.highlightLocator(excelOpt, 1400);
    await d.highlightLocator(sheetsOpt, 1400);
    await d.highlightLocator(pptxOpt, 1400);
    await d.highlightLocator(slidesOpt, 1400);
    // Confirmar que el menú SIGUE abierto al concluir s02
    await d.assertVisible(slidesOpt, 'Menú Exportar Análisis permanece abierto al cierre de s02');
  });

  // s03: Doble poder de AgenteESD ⚡ — Cerrar popover de exportación, abrir copiloto y escribir consulta viva
  await director.runScene('cap02_s03', async (d) => {
    await d.page.mouse.click(420, 260).catch(() => {});
    await d.page.waitForTimeout(300);

    const agentFab = d.page.locator('button[aria-label*="AgenteESD"], button').filter({ hasText: /AgenteESD/i }).last();
    await d.assertVisible(agentFab, 'Botón flotante AgenteESD');
    await d.clickLocator(agentFab, 750);
    const promptInput = d.page.locator('textarea[placeholder*="AgenteESD"], input[placeholder*="AgenteESD"]').first();
    await d.assertVisible(promptInput, 'Campo de consulta de AgenteESD');
    await d.typeHuman(promptInput, '¿Qué acciones correctivas CAPA están abiertas hoy en planta?', 45);
    await promptInput.press('Enter').catch(() => {});
    await d.page.waitForTimeout(1200);
  });

  // s04: Spotlight exclusivo SIN BLUR sobre la tarjeta de AgenteESD ⚡
  await director.runScene('cap02_s04', async (d) => {
    const agentPanel = d.page.locator('section').filter({ hasText: /AgenteESD/i }).first();
    await d.assertVisible(agentPanel, 'Panel AgenteESD visible para spotlight');
    await d.spotlightAgentPanel(agentPanel, { scale: 1.38, durationMs: 650 });
    const liveCards = agentPanel.locator('div').filter({ hasText: /CAPA Abiertos/i }).last();
    await d.assertVisible(liveCards, 'Tarjetas de datos vivos CAPA en AgenteESD');
    await d.highlightLocator(liveCards, 1500);
  });

  // s05: Consulta 2 (SOP Capa 1 + Norma S20.20 Capa 2) en spotlight nítido sin blur
  await director.runScene('cap02_s05', async (d) => {
    const agentPanel = d.page.locator('section').filter({ hasText: /AgenteESD/i }).first();
    const promptInput = agentPanel.locator('textarea, input').first();
    await d.typeHuman(promptInput, '¿Cuál es el límite de balance de voltaje para ionizadores?', 36);
    await promptInput.press('Enter').catch(() => {});
    await d.page.waitForTimeout(1500);

    const sopCitation = agentPanel.locator('span, div, button').filter({ hasText: /SOP-ION-008|Capa 1/i }).first();
    await d.assertVisible(sopCitation, 'Cita Capa 1 SOP-ION-008 en AgenteESD');
    await d.highlightLocator(sopCitation, 1500);

    await d.releaseSpotlightAgentPanel(600);
    const closeBtn = d.page.locator('button[aria-label="Minimizar AgenteESD"]').first();
    await d.clickLocator(closeBtn, 450);
  });

  // s06: Activos (ESD-0003) -> Recorrido pausado por la Línea de Tiempo del Ciclo de Vida Completo
  await director.runScene('cap02_s06', async (d) => {
    await d.clickSidebar('Inventario de Activos', 900);
    const esd0003HistBtn = d.page.locator('button[title*="ESD-0003"]').first();
    await d.assertVisible(esd0003HistBtn, 'Botón Historial de ESD-0003');
    await d.clickLocator(esd0003HistBtn, 1000);

    const drawerTitle = d.page.locator('h2, h3, span').filter({ hasText: /Hoja de Vida del Activo \(ESD-0003\)/i }).first();
    await d.assertVisible(drawerTitle, 'Hoja de Vida del Activo (ESD-0003)');

    const integrityPill = d.page.locator('span').filter({ hasText: /Historial íntegro/i }).first();
    await d.assertVisible(integrityPill, 'Insignia Historial íntegro');
    await d.highlightLocator(integrityPill, 1100);

    const timelineList = d.page.locator('ol').first();
    await d.highlightLocator(timelineList, 1300);
  });

  // s07: Comparativo Historial Diff (Antes -> Después) + Menú real de Exportación + Cierre verificado
  await director.runScene('cap02_s07', async (d) => {
    const dialog = d.page.locator('dialog[open]').last();
    await d.assertVisible(dialog, 'Drawer abierto de Hoja de Vida del Activo');

    const compareTab = dialog.getByRole('button', { name: /Comparar Cambios/i }).first();
    await d.assertVisible(compareTab, 'Pestaña Comparar Cambios en ESD-0003');
    await d.clickLocator(compareTab, 1000);

    const diffArea = dialog.locator('table, div').filter({ hasText: /Antes|Después|frecuencia|tolerancia/i }).last();
    await d.highlightLocator(diffArea, 1400);

    const exportReportBtn = dialog.getByRole('button', { name: /Exportar Reporte/i }).first();
    await d.assertVisible(exportReportBtn, 'Botón Exportar Reporte dentro de Hoja de Vida');
    await d.clickLocator(exportReportBtn, 900);

    const pdfOption = d.page.getByRole('button', { name: /PDF Ejecutivo/i }).first();
    const googleSheetsOpt = d.page.getByRole('button', { name: /Google Sheets/i }).first();
    await d.assertVisible(pdfOption, 'Opción PDF Ejecutivo (.pdf) en Hoja de Vida');
    await d.assertVisible(googleSheetsOpt, 'Opción Google Sheets en Hoja de Vida');
    await d.highlightLocator(pdfOption, 1000);
    await d.clickLocator(pdfOption, 850);

    // Cerrar drawer del activo y validar que quedó oculto
    const closeDrawerBtn = dialog.locator('button[aria-label="Cerrar panel"]').first();
    await d.clickLocator(closeDrawerBtn, 500);
    await d.assertHidden(
      d.page.locator('span').filter({ hasText: /Hoja de Vida del Activo \(ESD-0003\)/i }),
      'Drawer Hoja de Vida del Activo cerrado'
    );
  });

  // s08: Protocolos y Criterios -> 2. Listas de Verificación (Checklists) -> Historial / Diff de Checklist
  await director.runScene('cap02_s08', async (d) => {
    await d.clickSidebar('Protocolos y Criterios', 900);
    const checklistsTab = d.page.locator('button[role="tab"]').filter({ hasText: /2\. Listas de Verificación/i }).first();
    await d.assertVisible(checklistsTab, 'Pestaña 2. Listas de Verificación (Checklists)');
    await d.clickLocator(checklistsTab, 950);

    const protocolDiffBtn = d.page.locator('[title*="este protocolo"]').first();
    await d.assertVisible(protocolDiffBtn, 'Botón Historial / Diff del Checklist');
    await d.clickLocator(protocolDiffBtn, 1100);

    // Confirmar que NO se abrió Editar Parámetro, sino el Drawer de Revisiones del Checklist
    await d.assertHidden(
      d.page.locator('h2, h3').filter({ hasText: /Editar Parámetro/i }),
      'Modal Editar Parámetro NO abierto'
    );
    const revDialog = d.page.locator('dialog[open]').last();
    const compareTab = revDialog.getByRole('button', { name: /Comparar/i }).first();
    await d.assertVisible(compareTab, 'Pestaña Comparar dentro de Historial / Diff del Checklist');
    await d.clickLocator(compareTab, 1000);

    const diffRows = revDialog.locator('table, div').filter({ hasText: /Rev|Antes|Después/i }).last();
    await d.highlightLocator(diffRows, 1300);
  });
}
