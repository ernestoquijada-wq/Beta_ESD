/**
 * Capítulo 1 · Operación Guiada en Piso (Cumple, Por Vencer, Falla) + Resolución CAPA con IA en 1 Clic
 * Protagonista: Ana Ruiz · Auditora e Inspectora de Piso (ElectroTech Manufactura)
 */
import { buildChapterBannerHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter01({ director, assets }) {
  // Pre-cargar y autenticar la app en el módulo inicial ANTES de markContentReady -> 0 flash blanco (00:02 - 00:04)
  await director.switchPersonaSession({
    email: 'carlos.mendoza@electrotech-ems.com',
    tenantId: 'TNT-ELECTRO-01',
  });
  await director.clickSidebar('Verificaciones y Auditorías', 500);
  await director.showChapterBannerOverlay(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 01 · OPERACIÓN EN PISO Y CAPA IA',
      title: 'Cumple, Por Vencer, Falla y resolución CAPA asistida por IA',
      roleTag: 'Ana Ruiz · Auditora e Inspectora de Piso',
      bullets: [
        '3 estados reales en piso: Cumple, Por Vencer y Falla',
        'Evidencia fotográfica obligatoria y disparo CAPA',
        'Asistente CAPA con IA por capas y redacción en 1 clic',
      ],
    })
  );
  await director.markContentReady(550);

  // s01: Transición oscura suave (0.4s) del título al módulo Verificaciones y Auditorías ya montado
  await director.runScene('cap01_s01', async (d) => {
    await d.page.waitForTimeout(d.dryRun ? 300 : 2100);
    await d.dismissChapterBannerOverlay(400);
    await d.moveTo(860, 380, 500);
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
    const inputs = d.page.locator('input[type="number"], input[inputmode="decimal"]');
    if ((await inputs.count()) >= 2) {
      await d.typeHuman(inputs.nth(0), '2.2', 70);
      await d.typeHuman(inputs.nth(1), '6', 70);
    }
    const nextBtn = d.page.getByRole('button', { name: /Siguiente Parámetro/i }).first();
    await d.safeClick(nextBtn, 500);

    const passBtn = d.page.getByRole('button', { name: /Cumple \/ Pasa|Cumple/i }).first();
    await d.safeClick(passBtn, 450);

    const finishBtn = d.page.getByRole('button', { name: /Finalizar y Registrar|Finalizar/i }).first();
    await d.safeClick(finishBtn, 900);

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

  // s07: Escenario 3 (FALLA) — Re-validar PIN, entrar a ESD-0003 y capturar +58 V
  await director.runScene('cap01_s07', async (d) => {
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

    const sciInputs = d.page.locator('input[type="number"], input[inputmode="decimal"]');
    if ((await sciInputs.count()) >= 2) {
      await d.typeHuman(sciInputs.nth(0), '2.1', 45);
      await d.typeHuman(sciInputs.nth(1), '7', 45);
      const nextBtn = d.page.getByRole('button', { name: /Siguiente Parámetro/i }).first();
      await d.safeClick(nextBtn, 450);
    }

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

  // s09: Acciones Correctivas -> abrir TKT-101, revisar hallazgo y capas de decisión (Historial RCA + SOP/Norma)
  await director.runScene('cap01_s09', async (d) => {
    await d.clickSidebar('Acciones Correctivas', 850);
    // Clic directo sobre el <button> de la fila que contiene TKT-101 (CapaTicketsView.tsx L332)
    const tktRowBtn = d.page.locator('button').filter({ hasText: /TKT-101/ }).first();
    await d.assertVisible(tktRowBtn, 'Fila TKT-101 en Acciones Correctivas');
    await d.clickLocator(tktRowBtn, 1050);

    // Verificar que realmente se abrió la vista detallada CapaWorkItemView
    const aiDraftBtn = d.page.getByRole('button', { name: /Redactar con IA/i }).first();
    await d.assertVisible(aiDraftBtn, 'Botón Redactar con IA dentro de TKT-101');

    // Resaltar Capa 1 (Correlación Histórica RCA) si existe y Capa 2 (SOP Interno / ANSI S20.20)
    const rcaPanel = d.page.locator('div').filter({ hasText: /Correlación Histórica RCA/i }).last();
    if (await rcaPanel.count()) {
      await d.highlightLocator(rcaPanel, 1200);
    }
    const sopCard = d.page.locator('div').filter({ hasText: /N1 · SOP Interno|Norma Aplicable/i }).last();
    await d.assertVisible(sopCard, 'Tarjeta de referencia normativa S20.20 / SOP en TKT-101');
    await d.highlightLocator(sopCard, 1100);
  });

  // s10: Asistente de IA dentro de CAPA -> Redactar solución autónoma en 1 clic tras revisión humana
  await director.runScene('cap01_s10', async (d) => {
    await d.smoothScroll(260, 500);

    // Clic real en Redactar con IA y confirmar que ambos textareas se rellenan con contenido técnico
    const aiDraftBtn = d.page.getByRole('button', { name: /Redactar con IA/i }).first();
    await d.assertVisible(aiDraftBtn, 'Botón Redactar con IA visible');
    await d.clickLocator(aiDraftBtn, 1000);

    const rcaTextarea = d.page.locator('textarea').nth(0);
    const actionTextarea = d.page.locator('textarea').nth(1);
    const rcaVal = await rcaTextarea.inputValue().catch(() => '');
    const actVal = await actionTextarea.inputValue().catch(() => '');
    if (rcaVal.trim().length < 15 || actVal.trim().length < 15) {
      throw new Error(`[VERIFY FAIL] Redactar con IA no rellenó causa raíz (${rcaVal.length} chars) o acciones (${actVal.length} chars).`);
    }
    d.assertions.push({ label: 'Causa raíz y acciones autocompletadas por IA en 1 clic', ok: true });

    await d.highlightLocator(rcaTextarea, 1050);
    await d.highlightLocator(actionTextarea, 1050);

    await d.smoothScrollTop(500);
    const certifyBtn = d.page.getByRole('button', { name: /Certificar Cierre CAPA/i }).first();
    await d.assertVisible(certifyBtn, 'Botón Certificar Cierre CAPA visible');
    await d.highlightLocator(certifyBtn, 1200);
  });
}
