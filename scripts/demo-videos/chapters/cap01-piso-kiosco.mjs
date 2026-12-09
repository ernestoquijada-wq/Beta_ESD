/**
 * Capítulo 1 · Operación en Piso Sin Papel, Evidencia Fotográfica y Contención Inmediata
 * Protagonista: Ana Ruiz (Auditora de Piso SMT)
 */
import { buildChapterBannerHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter01({ director, assets }) {
  // Placa de entrada de capítulo
  await director.page.setContent(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 01 · OPERACIÓN EN PISO',
      title: 'Ejecución sin papel, foto obligatoria y contención inmediata',
      roleTag: 'Ana Ruiz · Auditora e Inspectora de Piso',
      bullets: [
        'Acceso ID Empleado + PIN (sin correo)',
        'Escaneo QR y lectura normativa en vivo',
        'Evidencia fotográfica + CAPA automática',
      ],
    }),
    { waitUntil: 'load' }
  );

  await director.runScene('cap01_s01', async (d) => {
    await d.page.waitForTimeout(2600);
    await d.switchPersonaSession({
      email: 'carlos.mendoza@electrotech-ems.com',
      tenantId: 'TNT-ELECTRO-01',
    });
    await d.clickSidebar('Verificaciones y Auditorías', 900);
  });

  await director.runScene('cap01_s02', async (d) => {
    // Validar identidad del inspector en barra compacta (EMP-9001 / PIN 2468)
    const empInput = d.page.locator('input[placeholder*="EMP-9001"], input[placeholder*="NÚMERO DE EMPLEADO"]').first();
    if (await empInput.count()) {
      await d.clickLocator(empInput, 250);
      await empInput.fill('EMP-9001');
      const pinInput = d.page.locator('input[placeholder*="PIN"], input[type="password"]').first();
      if (await pinInput.count()) {
        await d.clickLocator(pinInput, 200);
        await pinInput.fill('2468');
      }
      const verifyBtn = d.page.getByRole('button', { name: /Verificar Identidad|Verificar/i }).first();
      await d.safeClick(verifyBtn, 900);
    }
    await d.moveTo(640, 240, 600);
  });

  await director.runScene('cap01_s03', async (d) => {
    // Mostrar feed vivo de últimas 10 verificaciones y alertas simétricas
    await d.moveTo(460, 460, 700);
    await d.moveTo(1320, 460, 700);

    // Ingresar folio ESD-0003 en banner QR e iniciar inspección
    const qrInput = d.page.locator('input[placeholder*="ESD-0001"], input[placeholder*="FOLIO"]').first();
    if (await qrInput.count()) {
      await d.clickLocator(qrInput, 250);
      await qrInput.fill('ESD-0003');
      const startBtn = d.page.getByRole('button', { name: /Iniciar Inspección|Iniciar/i }).first();
      await d.safeClick(startBtn, 900);
    }
    // Si aparece selector de modo (Verificación Técnica vs Auditoría), elegir Verificación Técnica
    const modeBtn = d.page.getByRole('button', { name: /Verificación Técnica|Continuar|Iniciar Verificación/i }).first();
    await d.safeClick(modeBtn, 800);
  });

  await director.runScene('cap01_s04', async (d) => {
    // Capturar lectura fuera de norma (+58 V) y adjuntar fotografía industrial real
    const numInputs = d.page.locator('input[type="number"], input[inputmode="decimal"]');
    const count = await numInputs.count();
    if (count >= 1) {
      await d.clickLocator(numInputs.first(), 200);
      await numInputs.first().fill('58');
      if (count >= 2) {
        const val2 = await numInputs.nth(1).inputValue().catch(() => '');
        if (!val2) {
          await numInputs.nth(1).fill('0');
        }
      }
    }

    // Inyectar foto real en EvidenceCaptureField (input[type="file"])
    const fileInput = d.page.locator('input[type="file"]').first();
    if (await fileInput.count()) {
      await fileInput.setInputFiles(assets.evidencePhotoPath).catch(() => {});
      await d.page.waitForTimeout(900);
    }

    // Avanzar/finalizar si hay botón de siguiente o guardar
    const submitBtn = d.page.getByRole('button', { name: /Registrar Verificación|Finalizar|Guardar|Siguiente/i }).first();
    await d.safeClick(submitBtn, 900);
  });

  await director.runScene('cap01_s05', async (d) => {
    // Mostrar módulo de Acciones Correctivas (CAPA) con contención abierta
    await d.clickSidebar('Acciones Correctivas', 1000);
    await d.moveTo(780, 380, 600);
    const firstTicket = d.page.locator('button, tr, div').filter({ hasText: /TKT-101|Ionizador de Banco/i }).first();
    await d.safeClick(firstTicket, 900);
    await d.moveTo(1180, 520, 600);
  });
}
