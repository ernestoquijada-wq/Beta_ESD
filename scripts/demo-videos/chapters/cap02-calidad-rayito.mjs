/**
 * Capítulo 2 · Calidad, Doble Poder de AgenteESD ⚡ (Datos Vivos + SOP/Norma) y Diff Dual (Activo + Protocolo)
 * Protagonista: Javier Morales · Responsable de Calidad S20.20 (ElectroTech Manufactura)
 */
import { buildChapterBannerHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter02({ director }) {
  await director.page.setContent(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 02 · CALIDAD E INTELIGENCIA',
      title: 'Doble poder de AgenteESD ⚡ y Trazabilidad Forense Diff',
      roleTag: 'Javier Morales · Responsable de Calidad S20.20',
      bullets: [
        'AgenteESD ⚡ sobre datos vivos y registros reales',
        'AgenteESD ⚡ sobre SOPs Capa 1 + Norma S20.20',
        'Historial Diff Rev A → Rev B en Activo y Protocolo',
      ],
    }),
    { waitUntil: 'load' }
  );
  await director.markContentReady(260);

  // s01: Centro de Control (indicadores, tendencias y mapa interactivo)
  await director.runScene('cap02_s01', async (d) => {
    await d.page.waitForTimeout(1600);
    await d.switchPersonaSession({
      email: 'carlos.mendoza@electrotech-ems.com',
      tenantId: 'TNT-ELECTRO-01',
    });
    await d.clickSidebar('Centro de Control', 700);
    await d.smoothScroll(360, 750);
    await d.smoothScrollTop(500);
  });

  // s02: Reportes e Inteligencia (4 pestañas Lean + Expediente de Auditoría)
  await director.runScene('cap02_s02', async (d) => {
    await d.clickSidebar('Reportes e Inteligencia', 750);
    const auditPackTab = d.page.getByRole('button', { name: /Expediente de Auditoría/i }).first();
    await d.safeClick(auditPackTab, 850);
    const boardTab = d.page.getByRole('button', { name: /Constructor de Tableros|Tableros/i }).first();
    await d.safeClick(boardTab, 600);
  });

  // s03: Doble poder de AgenteESD ⚡ — Consulta 1 (Datos Vivos de Registros de Planta)
  await director.runScene('cap02_s03', async (d) => {
    const agentFab = d.page.getByRole('button', { name: /AgenteESD|Asistente Normativo/i }).first();
    await d.safeClick(agentFab, 750);
    const promptInput = d.page.locator('textarea[placeholder*="AgenteESD"], input[placeholder*="AgenteESD"]').first();
    await d.typeHuman(promptInput, '¿Qué acciones correctivas CAPA están abiertas hoy en planta?', 45);
    await promptInput.press('Enter').catch(() => {});
    await d.page.waitForTimeout(1100);
  });

  // s04: Zoom cinematográfico sobre la respuesta de AgenteESD con datos reales de planta
  await director.runScene('cap02_s04', async (d) => {
    const agentPanel = d.page.locator('section').filter({ hasText: /AgenteESD/i }).first();
    await d.zoomToLocator(agentPanel, { scale: 1.56, durationMs: 750, holdMs: 900 });
    const liveCards = d.page.locator('div').filter({ hasText: /TKT-101|CAPA Abiertos/i }).last();
    await d.highlightLocator(liveCards, 1100);
  });

  // s05: Doble poder de AgenteESD ⚡ — Consulta 2 (SOP Capa 1 + Norma S20.20 Capa 2) con zoom enfocado
  await director.runScene('cap02_s05', async (d) => {
    const promptInput = d.page.locator('textarea[placeholder*="AgenteESD"], input[placeholder*="AgenteESD"]').first();
    await d.typeHuman(promptInput, '¿Cuál es el límite de balance de voltaje para ionizadores?', 38);
    await promptInput.press('Enter').catch(() => {});
    await d.page.waitForTimeout(1400);

    const agentPanel = d.page.locator('section').filter({ hasText: /AgenteESD/i }).first();
    await d.zoomToLocator(agentPanel, { scale: 1.58, durationMs: 650, holdMs: 1200 });
    const sopCitation = d.page.locator('span, div, button').filter({ hasText: /Capa 1|SOP-ION-008|Ir a Procedimientos/i }).first();
    await d.highlightLocator(sopCitation, 900);

    // Regresar suavemente al plano general y cerrar AgenteESD antes del Historial Diff
    await d.resetZoom(650);
    const closeBtn = d.page.locator('button[aria-label*="Minimizar AgenteESD"], button[aria-label*="Cerrar"], button').filter({ hasText: /^×$|^✕$/ }).first();
    await d.safeClick(closeBtn, 400);
  });

  // s06: Diff 1 — Abrir Historial Inmutable en un Activo real (Ionizador ESD-0003)
  await director.runScene('cap02_s06', async (d) => {
    await d.clickSidebar('Inventario de Activos', 850);
    const esd0003HistBtn = d.page.locator('button[title*="Historial de cambios y verificaciones de ESD-0003"]').first();
    const clicked = await d.safeClick(esd0003HistBtn, 950);
    if (!clicked) {
      const anyHist = d.page.locator('button[title*="Historial de cambios y verificaciones"]').first();
      await d.safeClick(anyHist, 950);
    }
    const integrityPill = d.page.locator('span').filter({ hasText: /Historial íntegro/i }).first();
    await d.highlightLocator(integrityPill, 800);
  });

  // s07: Diff 1 — Desplegar Comparador lado a lado (Rev A -> Rev B) en el Activo
  await director.runScene('cap02_s07', async (d) => {
    const compareTab = d.page.getByRole('button', { name: /Comparar/i }).first();
    await d.safeClick(compareTab, 950);
    await d.moveTo(1320, 460, 600);
    const diffTable = d.page.locator('table, div').filter({ hasText: /tolerancia|frecuencia|Antes|Después/i }).last();
    await d.highlightLocator(diffTable, 1100);

    // Cerrar drawer del activo
    await d.page.keyboard.press('Escape').catch(() => {});
    await d.page.waitForTimeout(350);
  });

  // s08: Diff 2 — Abrir Historial / Diff en Protocolo/Checklist (FRM-S2020-DIARIO)
  await director.runScene('cap02_s08', async (d) => {
    await d.clickSidebar('Protocolos y Criterios', 800);
    const checklistsTab = d.page.getByRole('button', { name: /Checklists|Protocolos/i }).first();
    await d.safeClick(checklistsTab, 600);
    const diffBtn = d.page.locator('span, button').filter({ hasText: /Historial \/ Diff/i }).first();
    await d.safeClick(diffBtn, 900);
    const compareTab = d.page.getByRole('button', { name: /Comparar/i }).first();
    await d.safeClick(compareTab, 950);
    await d.moveTo(1320, 480, 650);
  });
}
