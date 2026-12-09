/**
 * Capítulo 3 · Escalabilidad Multinivel, Carga Masiva Excel, Etiquetas QR y Calendario Recurrente
 * Protagonista: Fernando Cruz · Operaciones y Administración (ElectroTech Manufactura)
 */
import { buildChapterBannerHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter03({ director, assets }) {
  await director.page.setContent(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 03 · ESCALABILIDAD Y OPERACIONES',
      title: 'Estructura multinivel, Excel masivo, QR y rondas recurrentes',
      roleTag: 'Fernando Cruz · Operaciones y Administración',
      bullets: [
        'Jerarquía flexible de 2 a 10 niveles y turnos sin duplicados',
        'Carga masiva Excel con preview 100% validado',
        'Etiquetas QR en lote y calendario con hora de corte',
      ],
    }),
    { waitUntil: 'load' }
  );
  await director.markContentReady(260);

  // s01: Configuración Organizacional (estructura multinivel y turnos sin duplicados)
  await director.runScene('cap03_s01', async (d) => {
    await d.page.waitForTimeout(1600);
    await d.switchPersonaSession({
      email: 'carlos.mendoza@electrotech-ems.com',
      tenantId: 'TNT-ELECTRO-01',
    });
    await d.clickSidebar('Configuración Organizacional', 750);
    const shiftsTab = d.page.getByRole('button', { name: /Horarios de Turno/i }).first();
    await d.safeClick(shiftsTab, 850);
    await d.moveTo(960, 420, 500);
  });

  // s02: Inventario de Activos -> abrir Carga Masiva Excel y subir plantilla real
  await director.runScene('cap03_s02', async (d) => {
    await d.clickSidebar('Inventario de Activos', 750);
    const bulkBtn = d.page.getByRole('button', { name: /Importar Excel|Carga Masiva/i }).first();
    await d.safeClick(bulkBtn, 700);
    const fileInput = d.page.locator('input[type="file"]').first();
    if (await fileInput.count()) {
      await fileInput.setInputFiles(assets.bulkExcelPath).catch(() => {});
      await d.page.waitForTimeout(1100);
    }
  });

  // s03: Resaltar Vista Previa Antes -> Después (4/4 filas válidas, 0 errores, planes vinculados)
  await director.runScene('cap03_s03', async (d) => {
    const validPill = d.page.locator('div, span').filter({ hasText: /4 activos vinculados a planes activos/i }).first();
    await d.highlightLocator(validPill, 1100);
    await d.moveTo(960, 520, 600);
  });

  // s04: Confirmar importación y abrir Estudio de Etiquetas QR en lote
  await director.runScene('cap03_s04', async (d) => {
    const confirmBtn = d.page.getByRole('button', { name: /Confirmar e Importar/i }).first();
    await d.safeClick(confirmBtn, 1000);
    const qrBtn = d.page.getByRole('button', { name: /Etiquetas QR|Imprimir Etiquetas/i }).first();
    const opened = await d.safeClick(qrBtn, 1000);
    if (!opened) {
      await d.page.keyboard.press('Escape').catch(() => {});
      const invQrBtn = d.page.getByRole('button', { name: /Plantillas Etiquetas QR/i }).first();
      await d.safeClick(invQrBtn, 950);
    }
    await d.moveTo(960, 460, 600);
  });

  // s05: Calendario y Programación Recurrente
  await director.runScene('cap03_s05', async (d) => {
    await d.page.keyboard.press('Escape').catch(() => {});
    await d.page.waitForTimeout(300);
    await d.clickSidebar('Protocolos y Criterios', 750);
    const calTab = d.page.getByRole('button', { name: /Calendario|Programación/i }).first();
    await d.safeClick(calTab, 900);
    await d.smoothScroll(260, 750);
  });
}
