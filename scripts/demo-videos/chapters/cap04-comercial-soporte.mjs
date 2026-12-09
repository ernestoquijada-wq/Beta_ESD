/**
 * Capítulo 4 · Gestión Interna, Comercial y Ventas, Radar de Oportunidades IA y Mesa de Soporte
 * Protagonistas: Equipo Comercial y Mesa de Soporte ESD Control + Cierre Ejecutivo
 */
import { buildChapterBannerHtml, buildOutroSlideHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter04({ director }) {
  await director.page.setContent(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 04 · COMERCIAL, RADAR IA Y SOPORTE',
      title: 'Trazabilidad comercial, señales Zero-PII y soporte en 1 clic',
      roleTag: 'Comercial y Ventas · Mesa de Soporte ESD Control',
      bullets: [
        'Cartera multi-empresa con avance de onboarding',
        'Radar de Oportunidades IA (privacidad Zero-PII)',
        'Pedidos trazables y activación en Mesa de Soporte',
      ],
    }),
    { waitUntil: 'load' }
  );

  await director.runScene('cap04_s01', async (d) => {
    await d.page.waitForTimeout(2400);
    await d.switchPersonaSession({
      email: 'ernesto.quijada@esdcontrol.io',
      tenantId: 'TNT-NOVATECH-01',
    });

    // Asegurar que estamos en el plano Centro Corporativo sin dejar el dropdown abierto
    const altasVisible = await d.page.locator('aside button').filter({ hasText: 'Altas y Accesos' }).count();
    if (altasVisible === 0) {
      const switcherBtn = d.page.locator('aside button').filter({ hasText: /Planta|Centro Corporativo/i }).first();
      await d.safeClick(switcherBtn, 500);
      const corpOption = d.page.locator('aside button').filter({ hasText: /Centro Corporativo SaaS/i }).first();
      await d.safeClick(corpOption, 900);
    }

    await d.clickSidebar('Altas y Accesos', 1000);
    await d.moveTo(880, 400, 600);
    await d.page.evaluate(() => window.scrollBy({ top: 240, behavior: 'smooth' }));
    await d.page.waitForTimeout(900);
    await d.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  });

  await director.runScene('cap04_s02', async (d) => {
    await d.clickSidebar('Oportunidades en Plantas', 1100);
    await d.moveTo(760, 320, 600);
    // Asegurar subvista Radar de Oportunidades IA
    const radarBtn = d.page.getByRole('button', { name: /Radar de Oportunidades IA/i }).first();
    await d.safeClick(radarBtn, 800);

    // Crear cotización en 1 clic desde una señal real si el botón está visible
    const quoteBtn = d.page.getByRole('button', { name: /Crear Cotización|Cotizar/i }).first();
    await d.safeClick(quoteBtn, 1100);
    await d.moveTo(1060, 460, 600);
  });

  await director.runScene('cap04_s03', async (d) => {
    await d.clickSidebar('Pedidos y Cotizaciones', 1100);
    await d.moveTo(860, 520, 600);
    await d.page.evaluate(() => window.scrollBy({ top: 340, behavior: 'smooth' }));
    await d.page.waitForTimeout(900);

    // Demostrar chip de trazabilidad y envío directo a Mesa de Soporte
    const sendSupportBtn = d.page.getByRole('button', { name: /Enviar a Soporte/i }).first();
    await d.safeClick(sendSupportBtn, 1000);
  });

  await director.runScene('cap04_s04', async (d) => {
    await d.clickSidebar('Bandeja por Región', 1100);
    await d.moveTo(760, 260, 500);

    // Abrir pestaña Órdenes de Activación IA y aprobar en 1 clic
    const aiOrdersTab = d.page.getByRole('button', { name: /Órdenes de Activación|Activaciones IA/i }).first();
    await d.safeClick(aiOrdersTab, 1100);

    const approveBtn = d.page.getByRole('button', { name: /Aprobar y Aplicar|Activar en 1 clic/i }).first();
    await d.safeClick(approveBtn, 1100);
    await d.moveTo(960, 460, 600);
  });

  await director.runScene('cap04_s05', async (d) => {
    await d.page.setContent(buildOutroSlideHtml(), { waitUntil: 'load' });
    await d.page.waitForTimeout(1000);
  });
}
