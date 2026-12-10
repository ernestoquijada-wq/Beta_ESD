/**
 * Capítulo 4 · Trazabilidad Comercial, Radar de Oportunidades IA y Mesa de Soporte
 * Protagonistas: Equipo Comercial y Mesa de Soporte ESD Control + Cierre Ejecutivo
 */
import { buildChapterBannerHtml, buildOutroSlideHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter04({ director }) {
  await director.page.setContent(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 04 · COMERCIAL, RADAR IA Y SOPORTE',
      title: 'Trazabilidad comercial, señales Zero-PII y soporte en 1 clic',
      roleTag: 'Comercial y Ventas · Mesa de Soporte ESD Control Suite',
      bullets: [
        'Cartera multi-empresa con avance de puesta en marcha',
        'Radar de Oportunidades IA con privacidad Zero-PII',
        'Pedidos trazables y activación en 1 clic en Soporte',
      ],
    }),
    { waitUntil: 'load' }
  );
  await director.markContentReady(260);

  // s01: Centro Corporativo -> Altas y Accesos (4 empresas reales consistentes)
  await director.runScene('cap04_s01', async (d) => {
    await d.page.waitForTimeout(1600);
    await d.switchPersonaSession({
      email: 'ernesto.quijada@electrotech-ems.com',
      tenantId: 'TNT-ELECTRO-01',
    });

    const altasVisible = await d.page.locator('aside button').filter({ hasText: 'Altas y Accesos' }).count();
    if (altasVisible === 0) {
      const switcherBtn = d.page.locator('aside button').filter({ hasText: /Planta|Centro Corporativo/i }).first();
      await d.safeClick(switcherBtn, 450);
      const corpOption = d.page.locator('aside button').filter({ hasText: /Centro Corporativo SaaS/i }).first();
      await d.safeClick(corpOption, 800);
    }

    await d.clickSidebar('Altas y Accesos', 800);
    await d.smoothScroll(220, 650);
    await d.smoothScrollTop(450);
  });

  // s02: Radar de Oportunidades IA (Privacidad Zero-PII verificada)
  await director.runScene('cap04_s02', async (d) => {
    await d.clickSidebar('Oportunidades en Plantas', 850);
    const radarTab = d.page.getByRole('button', { name: /Radar de Oportunidades IA/i }).first();
    await d.safeClick(radarTab, 600);
    const zeroPiiBadge = d.page.locator('span').filter({ hasText: /Privacidad Zero-PII verificada/i }).first();
    await d.highlightLocator(zeroPiiBadge, 1000);
  });

  // s03: Cotizar en 1 clic desde una señal real del Radar IA
  await director.runScene('cap04_s03', async (d) => {
    const quoteBtn = d.page.getByRole('button', { name: /Crear Cotización|Cotizar/i }).first();
    await d.safeClick(quoteBtn, 1000);
    await d.moveTo(1080, 440, 500);
  });

  // s04: Pedidos y Cotizaciones (chip Señal IA -> Cotización -> Soporte + Enviar a Soporte)
  await director.runScene('cap04_s04', async (d) => {
    await d.clickSidebar('Pedidos y Cotizaciones', 850);
    await d.smoothScroll(340, 600);
    const traceChip = d.page.locator('span').filter({ hasText: /Señal IA/i }).first();
    await d.highlightLocator(traceChip, 850);
    const sendBtn = d.page.getByRole('button', { name: /Enviar a Soporte/i }).first();
    await d.safeClick(sendBtn, 850);
  });

  // s05: Mesa de Soporte (SLA + Órdenes de Activación IA en 1 clic)
  await director.runScene('cap04_s05', async (d) => {
    await d.clickSidebar('Bandeja por Región', 850);
    const aiOrdersTab = d.page.getByRole('button', { name: /Órdenes de Activación|Activaciones IA/i }).first();
    await d.safeClick(aiOrdersTab, 900);
    const approveBtn = d.page.getByRole('button', { name: /Aprobar y Aplicar|Activar en 1 clic/i }).first();
    await d.safeClick(approveBtn, 950);
    await d.moveTo(960, 450, 500);
  });

  // s06: Cierre ejecutivo con CTA
  await director.runScene('cap04_s06', async (d) => {
    await d.page.setContent(buildOutroSlideHtml(), { waitUntil: 'load' });
    await d.page.waitForTimeout(800);
  });
}
