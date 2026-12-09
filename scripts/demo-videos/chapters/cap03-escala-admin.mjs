/**
 * Capítulo 3 · Configuración Multinivel, Carga Masiva Excel, Etiquetas QR y Programación Recurrente
 * Protagonista: Fernando Cruz (Operaciones y Administración de Planta)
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
        'Carga masiva Excel con preview Antes → Después',
        'Etiquetas QR en lote y calendario con hora de corte',
      ],
    }),
    { waitUntil: 'load' }
  );

  await director.runScene('cap03_s01', async (d) => {
    await d.page.waitForTimeout(2400);
    await d.switchPersonaSession({
      email: 'carlos.mendoza@electrotech-ems.com',
      tenantId: 'TNT-ELECTRO-01',
    });
    await d.clickSidebar('Configuración Organizacional', 1000);
    await d.moveTo(640, 320, 600);
    const shiftsTab = d.page.getByRole('button', { name: /Horarios de Turno|Turnos/i }).first();
    await d.safeClick(shiftsTab, 1100);
    await d.moveTo(960, 420, 500);
  });

  await director.runScene('cap03_s02', async (d) => {
    await d.clickSidebar('Inventario de Activos', 1000);
    const bulkBtn = d.page.getByRole('button', { name: /Carga Masiva|Importar Excel/i }).first();
    await d.safeClick(bulkBtn, 900);

    // Subir archivo Excel real (assets/bulk-assets-demo.xlsx)
    const fileInput = d.page.locator('input[type="file"]').first();
    if (await fileInput.count()) {
      await fileInput.setInputFiles(assets.bulkExcelPath).catch(() => {});
      await d.page.waitForTimeout(1400);
    }

    // Mostrar preview Antes -> Después
    const previewBtn = d.page.getByRole('button', { name: /Validar|Vista Previa|Previsualizar|Analizar/i }).first();
    await d.safeClick(previewBtn, 1200);
    await d.moveTo(960, 480, 700);
  });

  await director.runScene('cap03_s03', async (d) => {
    // Confirmar importación si está visible, o abrir Estudio de Etiquetas QR
    const commitBtn = d.page.getByRole('button', { name: /Confirmar|Aplicar Carga|Importar/i }).first();
    await d.safeClick(commitBtn, 1200);

    const qrStudioBtn = d.page.getByRole('button', { name: /Etiquetas QR|Imprimir Etiquetas|Estudio de Etiquetas/i }).first();
    const openedFromModal = await d.safeClick(qrStudioBtn, 1200);
    if (!openedFromModal) {
      // Cerrar modal y abrir estudio de etiquetas desde Inventario
      const closeBtn = d.page.getByRole('button', { name: /Cerrar|Listo|×/i }).first();
      await d.safeClick(closeBtn, 500);
      const invQrBtn = d.page.getByRole('button', { name: /Etiquetas|QR/i }).first();
      await d.safeClick(invQrBtn, 1100);
    }
    await d.moveTo(960, 460, 700);
  });

  await director.runScene('cap03_s04', async (d) => {
    // Cerrar cualquier modal abierto y navegar a Calendario y Programación Recurrente
    await d.page.keyboard.press('Escape').catch(() => {});
    await d.page.waitForTimeout(300);
    await d.clickSidebar('Protocolos y Criterios', 900);
    const calTab = d.page.getByRole('button', { name: /Calendario|Programación/i }).first();
    await d.safeClick(calTab, 1200);
    await d.moveTo(960, 420, 700);
    await d.page.evaluate(() => window.scrollBy({ top: 260, behavior: 'smooth' }));
    await d.page.waitForTimeout(1000);
  });
}
