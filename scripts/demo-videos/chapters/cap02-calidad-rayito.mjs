/**
 * Capítulo 2 · Calidad, Inteligencia Contextual con Rayito ⚡ e Historial Diff (Rev A → Rev B)
 * Protagonista: Javier Morales (Gerente de Calidad S20.20)
 */
import { buildChapterBannerHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter02({ director }) {
  await director.page.setContent(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 02 · CALIDAD E INGENIERÍA',
      title: 'Gráficas en vivo, Rayito ⚡ e Historial Inmutable Diff',
      roleTag: 'Javier Morales · Responsable de Calidad S20.20',
      bullets: [
        'Centro de Control con tendencia y mapa de planta',
        'Reportes e Inteligencia en 4 pestañas Lean',
        'Rayito ⚡ sobre SOPs Nivel 1 + Diff Rev A → Rev B',
      ],
    }),
    { waitUntil: 'load' }
  );

  await director.runScene('cap02_s01', async (d) => {
    await d.page.waitForTimeout(2400);
    await d.switchPersonaSession({
      email: 'carlos.mendoza@electrotech-ems.com',
      tenantId: 'TNT-ELECTRO-01',
    });
    await d.clickSidebar('Centro de Control', 1000);
    await d.moveTo(860, 320, 500);
    await d.page.evaluate(() => window.scrollBy({ top: 380, behavior: 'smooth' }));
    await d.page.waitForTimeout(1200);
    await d.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  });

  await director.runScene('cap02_s02', async (d) => {
    await d.clickSidebar('Reportes e Inteligencia', 1100);
    await d.moveTo(640, 260, 600);
    // Recorrer pestañas Lean (Expediente de Auditoría / Consultas Tabulares)
    const auditPackTab = d.page.getByRole('button', { name: /Expediente de Auditoría|Expediente/i }).first();
    await d.safeClick(auditPackTab, 1200);
    await d.moveTo(920, 440, 600);
    const boardTab = d.page.getByRole('button', { name: /Diseñador de Tableros|Tableros/i }).first();
    await d.safeClick(boardTab, 800);
  });

  await director.runScene('cap02_s03', async (d) => {
    // Abrir Rayito ⚡ (botón flotante o botón superior)
    const rayitoFab = d.page.getByRole('button', { name: /Rayito|Asistente Normativo/i }).first();
    await d.safeClick(rayitoFab, 900);

    // Hacer clic en un prompt sugerido o escribir consulta de ionizadores
    const promptInput = d.page.locator('textarea[placeholder*="Rayito"], input[placeholder*="Rayito"], textarea[placeholder*="consulta"], input[placeholder*="Pregunta"]').first();
    if (await promptInput.count()) {
      await d.clickLocator(promptInput, 250);
      await promptInput.fill('¿Cuál es el límite de balance de voltaje para ionizadores según nuestro SOP?');
      await promptInput.press('Enter');
      await d.page.waitForTimeout(1800);
    } else {
      const quickPrompt = d.page.getByRole('button', { name: /límite de balance|Expediente de Auditoría|cumplimiento/i }).first();
      await d.safeClick(quickPrompt, 1600);
    }
    await d.moveTo(1560, 520, 800);

    // Cerrar Rayito limpiamente para pasar al Diff
    const closeRayito = d.page.locator('button[aria-label*="Cerrar"], button').filter({ hasText: /^×$|^✕$/ }).first();
    await d.safeClick(closeRayito, 400);
  });

  await director.runScene('cap02_s04', async (d) => {
    // Entrar a Protocolos y Criterios y abrir Historial / Diff (Rev A -> Rev B)
    await d.clickSidebar('Protocolos y Criterios', 1000);
    const checklistsTab = d.page.getByRole('button', { name: /Checklists|Protocolos/i }).first();
    await d.safeClick(checklistsTab, 700);

    const diffBtn = d.page.locator('span, button').filter({ hasText: /Historial \/ Diff/i }).first();
    await d.safeClick(diffBtn, 1100);

    // Cambiar a la pestaña de Comparar Cambios (Diff campo por campo)
    const compareTab = d.page.getByRole('button', { name: /Comparar|Diff/i }).first();
    await d.safeClick(compareTab, 1200);
    await d.moveTo(1320, 480, 900);
  });
}
