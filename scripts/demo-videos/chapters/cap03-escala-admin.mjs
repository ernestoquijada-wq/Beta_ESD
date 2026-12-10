/**
 * Capítulo 3 · Escalabilidad Multinivel, Excel Masivo, Etiquetas QR y Calendario (Sincronía 100% Real)
 * Protagonista: Fernando Cruz · Operaciones y Administración (ElectroTech Manufactura)
 */
import { buildChapterBannerHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter03({ director, assets }) {
  // Pre-cargar Configuración Organizacional antes de mostrar el overlay de título -> 0 flash blanco
  await director.switchPersonaSession({
    email: 'carlos.mendoza@electrotech-ems.com',
    tenantId: 'TNT-ELECTRO-01',
  });
  await director.clickSidebar('Configuración Organizacional', 550);
  await director.showChapterBannerOverlay(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 03 · ESCALABILIDAD Y OPERACIONES',
      title: 'Estructura multinivel, Excel masivo, QR y rondas recurrentes',
      roleTag: 'Fernando Cruz · Operaciones y Administración',
      bullets: [
        'Jerarquía flexible de 2 a 10 niveles y turnos sin duplicados',
        'Carga masiva Excel con validación fila por fila',
        'Etiquetas QR / Code 128 en lote y calendario con hora de corte',
      ],
    })
  );
  await director.markContentReady(550);

  // s01: Transición oscura suave (0.4s) a 1. Estructura (2 a 10 niveles) y luego clic explícito en 2. Horarios de Turno
  await director.runScene('cap03_s01', async (d, durMs) => {
    await d.page.waitForTimeout(d.dryRun ? 300 : 1900);
    await d.dismissChapterBannerOverlay(400);

    const structureTab = d.page.locator('button[role="tab"], button').filter({ hasText: /1\. Estructura y Ubicaciones/i }).first();
    await d.assertVisible(structureTab, 'Pestaña 1. Estructura y Ubicaciones');
    await d.clickLocator(structureTab, 750);
    await d.moveTo(760, 430, d.dryRun ? 300 : Math.max(900, Math.round(durMs * 0.25)));

    const shiftsTab = d.page.locator('button[role="tab"], button').filter({ hasText: /2\. Horarios de Turno/i }).first();
    await d.assertVisible(shiftsTab, 'Pestaña 2. Horarios de Turno');
    await d.clickLocator(shiftsTab, 900);
    await d.assertVisible(
      d.page.locator('div, span, td, h2, h3').filter({ hasText: /Matutino|Vespertino|Turnos/i }).first(),
      'Horarios de Turno cargados sin duplicados'
    );
    await d.moveTo(960, 440, 500);
  });

  // s02: Inventario de Activos -> abrir Carga Masiva Excel y subir plantilla real
  await director.runScene('cap03_s02', async (d) => {
    await d.clickSidebar('Inventario de Activos', 850);
    const bulkBtn = d.page.getByRole('button', { name: /Importar Excel|Carga Masiva/i }).first();
    await d.assertVisible(bulkBtn, 'Botón Importar Excel en Inventario');
    await d.clickLocator(bulkBtn, 750);
    const fileInput = d.page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(assets.bulkExcelPath);
    await d.page.waitForTimeout(1150);
  });

  // s03: Análisis fila por fila del preview validado (4/4 filas válidas, 0 errores, planes vinculados)
  await director.runScene('cap03_s03', async (d) => {
    const validPill = d.page.locator('div, span').filter({ hasText: /4 activos vinculados a planes activos|4 válidas/i }).first();
    await d.assertVisible(validPill, 'Resumen 4 activos vinculados a planes activos');
    await d.highlightLocator(validPill, 900);

    const rows = d.page.locator('table tbody tr');
    const rowCount = Math.min(4, await rows.count());
    for (let i = 0; i < rowCount; i++) {
      await d.highlightLocator(rows.nth(i), d.dryRun ? 200 : 520);
    }
  });

  // s04: Confirmar importación, mostrar Etiquetas QR / Code 128 generadas y CERRAR explícitamente con validación
  await director.runScene('cap03_s04', async (d) => {
    const confirmBtn = d.page.getByRole('button', { name: /Confirmar e Importar/i }).first();
    await d.assertVisible(confirmBtn, 'Botón Confirmar e Importar');
    await d.clickLocator(confirmBtn, 1050);

    const qrBtn = d.page.getByRole('button', { name: /Imprimir Etiquetas QR/i }).first();
    await d.assertVisible(qrBtn, 'Botón Imprimir Etiquetas QR / Code 128');
    await d.clickLocator(qrBtn, 1150);

    const modalHeading = d.page.locator('h2').filter({ hasText: /Etiquetas ESD/i }).first();
    await d.assertVisible(modalHeading, 'Modal Motor y Editor Visual de Etiquetas ESD (QR / Code 128)');
    await d.highlightLocator(modalHeading, 850);
    await d.moveTo(1060, 560, d.dryRun ? 350 : 1400);

    // Cerrar explícitamente el editor de etiquetas QR y validar que NINGÚN modal sigue visible
    const closeQrBtn = d.page.locator('button[aria-label="Cerrar editor de etiquetas"]').first();
    await d.clickLocator(closeQrBtn, 550);
    const closeWizardAfter = d.page.locator('button[aria-label="Cerrar asistente"]').first();
    if (await closeWizardAfter.count()) {
      await d.clickLocator(closeWizardAfter, 450);
    }
    await d.assertHidden(modalHeading, 'Modal Editor de Etiquetas QR cerrado');
    await d.assertHidden(
      d.page.locator('h2').filter({ hasText: /Alta y Actualización Masiva/i }),
      'Modal Carga Masiva Excel cerrado'
    );
  });

  // s05: Con los modales cerrados, navegar a Protocolos y Criterios -> Programación y Control -> 3. Calendario
  await director.runScene('cap03_s05', async (d) => {
    await d.clickSidebar('Protocolos y Criterios', 850);

    const progGroupBtn = d.page.locator('button[role="tab"]').filter({ hasText: /Programación y Control/i }).first();
    await d.assertVisible(progGroupBtn, 'Grupo Programación y Control (3→4)');
    await d.clickLocator(progGroupBtn, 750);

    const calTab = d.page.locator('button[role="tab"]').filter({ hasText: /3\. Calendario y Programación/i }).first();
    await d.assertVisible(calTab, 'Pestaña 3. Calendario y Programación');
    await d.clickLocator(calTab, 950);

    await d.assertVisible(
      d.page.locator('h2, h3, button, span').filter({ hasText: /Calendario|Rondas|Programación|Corte/i }).first(),
      'Vista de Calendario y Programación Recurrente visible'
    );
    await d.smoothScroll(280, 750);
    await d.moveTo(960, 480, 600);
  });
}
