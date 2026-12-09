/**
 * Capítulo 1 · Operación Guiada en Piso: 3 Escenarios Reales (Cumple, Por Vencer y Falla)
 * Protagonista: Ana Ruiz · Auditora e Inspectora de Piso (ElectroTech Manufactura)
 */
import { buildChapterBannerHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter01({ director, assets }) {
  // Placa de entrada de capítulo
  await director.page.setContent(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 01 · OPERACIÓN EN PISO',
      title: 'Flujo guiado en piso: Cumple, Por Vencer y Falla',
      roleTag: 'Ana Ruiz · Auditora e Inspectora de Piso',
      bullets: [
        'Escenario 1: Validación en norma (Cumple)',
        'Escenario 2: Alerta preventiva (Por Vencer)',
        'Escenario 3: Falla con foto obligatoria y CAPA',
      ],
    }),
    { waitUntil: 'load' }
  );
  await director.markContentReady(260);

  // s01: Introducción y entrada al módulo Verificaciones y Auditorías
  await director.runScene('cap01_s01', async (d) => {
    await d.page.waitForTimeout(1600);
    await d.switchPersonaSession({
      email: 'carlos.mendoza@electrotech-ems.com',
      tenantId: 'TNT-ELECTRO-01',
    });
    await d.clickSidebar('Verificaciones y Auditorías', 600);
  });

  // s02: Escritura paso a paso de EMP-9001 + PIN 2468 y colapso a píldora verde
  await director.runScene('cap01_s02', async (d) => {
    const empInput = d.page.locator('input[placeholder*="EMP-9001"], input[placeholder*="NÚMERO DE EMPLEADO"]').first();
    await d.typeHuman(empInput, 'EMP-9001', 75);
    const pinInput = d.page.locator('input[placeholder*="PIN"], input[type="password"]').first();
    await d.typeHuman(pinInput, '2468', 90);
    const verifyBtn = d.page.getByRole('button', { name: /Verificar Identidad|Verificar/i }).first();
    await d.safeClick(verifyBtn, 700);
    const activePill = d.page.locator('div, span').filter({ hasText: /Inspector activo: EMP-9001/i }).first();
    await d.highlightLocator(activePill, 900);
  });

  // s03: Escenario 1 (CUMPLE) — Escribir ESD-0001 y elegir Auditoría Completa
  await director.runScene('cap01_s03', async (d) => {
    const qrInput = d.page.locator('input[placeholder*="ESD-0001"], input[placeholder*="FOLIO"]').first();
    await d.typeHuman(qrInput, 'ESD-0001', 75);
    const startBtn = d.page.getByRole('button', { name: /Iniciar Inspección/i }).first();
    await d.safeClick(startBtn, 700);
    const fullAuditBtn = d.page.getByRole('button', { name: /Auditoría Completa/i }).first();
    await d.safeClick(fullAuditBtn, 650);
  });

  // s04: Escenario 1 (CUMPLE) — Capturar 1.4 x 10^7 Ω y mostrar badge verde CUMPLE NORMA
  await director.runScene('cap01_s04', async (d) => {
    const inputs = d.page.locator('input[type="number"], input[inputmode="decimal"]');
    if ((await inputs.count()) >= 2) {
      await d.typeHuman(inputs.nth(0), '1.4', 85);
      await d.typeHuman(inputs.nth(1), '7', 85);
    }
    const okBadge = d.page.locator('div, span').filter({ hasText: /CUMPLE NORMA/i }).first();
    await d.highlightLocator(okBadge, 950);
    const nextBtn = d.page.getByRole('button', { name: /Siguiente Parámetro/i }).first();
    await d.safeClick(nextBtn, 550);
  });

  // s05: Escenario 1 (CUMPLE) — Completar muñequera + visual y finalizar registro
  await director.runScene('cap01_s05', async (d) => {
    // Paso 2: Muñequera (2.2 x 10^6 Ω)
    const inputs = d.page.locator('input[type="number"], input[inputmode="decimal"]');
    if ((await inputs.count()) >= 2) {
      await d.typeHuman(inputs.nth(0), '2.2', 70);
      await d.typeHuman(inputs.nth(1), '6', 70);
    }
    const nextBtn = d.page.getByRole('button', { name: /Siguiente Parámetro/i }).first();
    await d.safeClick(nextBtn, 500);

    // Paso 3: Visual booleana (Cumple / Pasa)
    const passBtn = d.page.getByRole('button', { name: /Cumple \/ Pasa|Cumple/i }).first();
    await d.safeClick(passBtn, 450);

    // Finalizar y Registrar Auditoría
    const finishBtn = d.page.getByRole('button', { name: /Finalizar y Registrar|Finalizar/i }).first();
    await d.safeClick(finishBtn, 900);

    // Volver al escáner principal para ver actualización en el feed
    const backBtn = d.page.getByRole('button', { name: /Auditar otra estación|Nueva|Escanear otra|Volver/i }).first();
    await d.safeClick(backBtn, 600);
  });

  // s06: Escenario 2 (POR VENCER) — Filtrar Próximas a Vencer y resaltar ESD-0002 en ámbar
  await director.runScene('cap01_s06', async (d) => {
    await d.smoothScroll(360, 450);
    const soonFilter = d.page.getByRole('button', { name: /Próximas a Vencer|Por Vencer/i }).first();
    await d.safeClick(soonFilter, 650);
    const esd0002Card = d.page.locator('div, button').filter({ hasText: /ESD-0002/i }).filter({ hasText: /Tapete Pick/i }).first();
    await d.highlightLocator(esd0002Card, 1200);
    await d.smoothScrollTop(400);
  });

  // s07: Escenario 3 (FALLA) — Re-validar PIN tras cierre de seguridad, entrar a ESD-0003 y capturar +58 V
  await director.runScene('cap01_s07', async (d) => {
    // Si el Kiosco cerró sesión automáticamente tras concluir ESD-0001 (seguridad), re-validar PIN rápido
    const pinInput = d.page.locator('input[placeholder*="PIN"], input[type="password"]').first();
    if (await pinInput.count()) {
      await pinInput.fill('2468');
      const verifyBtn = d.page.getByRole('button', { name: /Verificar Identidad|Verificar/i }).first();
      await d.safeClick(verifyBtn, 450);
    }

    const qrInput = d.page.locator('input[placeholder*="ESD-0001"], input[placeholder*="FOLIO"]').first();
    await d.typeHuman(qrInput, 'ESD-0003', 65);
    const startBtn = d.page.getByRole('button', { name: /Iniciar Inspección/i }).first();
    await d.safeClick(startBtn, 550);
    const quickModeBtn = d.page.getByRole('button', { name: /Verificación Rápida/i }).first();
    await d.safeClick(quickModeBtn, 550);

    // Paso 1 de FRM-S2020-MENSUAL (PRG-01 Tapete): lectura rápida válida para llegar a PRG-04 Ionizador
    const sciInputs = d.page.locator('input[type="number"], input[inputmode="decimal"]');
    if ((await sciInputs.count()) >= 2) {
      await d.typeHuman(sciInputs.nth(0), '2.1', 45);
      await d.typeHuman(sciInputs.nth(1), '7', 45);
      const nextBtn = d.page.getByRole('button', { name: /Siguiente Parámetro/i }).first();
      await d.safeClick(nextBtn, 450);
    }

    // Paso 2 (PRG-04 Voltaje Residual Ionizador): capturar +58 V (FALLA)
    const voltInput = d.page.locator('input[type="number"], input[inputmode="decimal"]').first();
    await d.typeHuman(voltInput, '58', 85);
    const failBadge = d.page.locator('div, span').filter({ hasText: /FUERA DE TOLERANCIA|FALLA/i }).first();
    await d.highlightLocator(failBadge, 700);
  });

  // s08: Escenario 3 (FALLA) — Adjuntar evidencia fotográfica industrial y registrar contención
  await director.runScene('cap01_s08', async (d) => {
    const fileInput = d.page.locator('input[type="file"]').first();
    if (await fileInput.count()) {
      await fileInput.setInputFiles(assets.evidencePhotoPath).catch(() => {});
      await d.page.waitForTimeout(850);
    }
    const previewImg = d.page.locator('img[src^="data:image"], img[alt*="evidencia" i]').first();
    await d.highlightLocator(previewImg, 800);

    const finishBtn = d.page.getByRole('button', { name: /Finalizar y Registrar|Finalizar/i }).first();
    await d.safeClick(finishBtn, 850);
  });

  // s09: Mostrar Acción Correctiva (CAPA) disparada en el módulo Acciones Correctivas
  await director.runScene('cap01_s09', async (d) => {
    await d.clickSidebar('Acciones Correctivas', 800);
    const tktRow = d.page.locator('button, tr, div').filter({ hasText: /TKT-101|Ionizador de Banco/i }).first();
    await d.safeClick(tktRow, 750);
    await d.moveTo(1180, 480, 450);
  });
}
