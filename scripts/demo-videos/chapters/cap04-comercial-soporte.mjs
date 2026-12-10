/**
 * Capítulo 4 · Trazabilidad Comercial, Radar de Oportunidades IA y Mesa de Soporte
 * Protagonistas: Equipo Comercial y Mesa de Soporte ESD Control + Cierre Ejecutivo
 */
import { buildChapterBannerHtml, buildOutroSlideHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter04({ director }) {
  // Pre-cargar Centro Corporativo -> Altas y Accesos antes del overlay de título -> 0 flash blanco
  await director.switchPersonaSession({
    email: 'ernesto.quijada@electrotech-ems.com',
    tenantId: 'TNT-ELECTRO-01',
  });
  const altasVisible = await director.page.locator('aside button').filter({ hasText: 'Altas y Accesos' }).count();
  if (altasVisible === 0) {
    const switcherBtn = director.page.locator('aside button').filter({ hasText: /Planta|Centro Corporativo/i }).first();
    await director.safeClick(switcherBtn, 450);
    const corpOption = director.page.locator('aside button').filter({ hasText: /Centro Corporativo SaaS/i }).first();
    await director.safeClick(corpOption, 800);
  }
  await director.clickSidebar('Altas y Accesos', 550);
  await director.showChapterBannerOverlay(
    buildChapterBannerHtml({
      chapterNum: 'CAPÍTULO 04 · COMERCIAL, RADAR IA Y SOPORTE',
      title: 'Trazabilidad comercial, señales Zero-PII y soporte en 1 clic',
      roleTag: 'Comercial y Ventas · Mesa de Soporte ESD Control Suite',
      bullets: [
        'Cartera multi-empresa con avance de puesta en marcha',
        'Radar de Oportunidades IA con privacidad Zero-PII',
        'Pedidos trazables y activación en 1 clic en Soporte',
      ],
    })
  );
  await director.markContentReady(550);

  // s01: Transición oscura suave (0.4s) a Altas y Accesos ya cargado
  await director.runScene('cap04_s01', async (d) => {
    await d.page.waitForTimeout(d.dryRun ? 300 : 1900);
    await d.dismissChapterBannerOverlay(400);
    await d.smoothScroll(220, 650);
    await d.smoothScrollTop(450);
  });

  // s02: Radar de Oportunidades IA (Privacidad Zero-PII verificada)
  await director.runScene('cap04_s02', async (d) => {
    await d.clickSidebar('Oportunidades en Plantas', 850);
    const radarTab = d.page.getByRole('button', { name: /Radar de Oportunidades IA/i }).first();
    await d.safeClick(radarTab, 600);
    const zeroPiiBadge = d.page.locator('span').filter({ hasText: /Privacidad Zero-PII verificada/i }).first();
    await d.assertVisible(zeroPiiBadge, 'Insignia Privacidad Zero-PII verificada');
    await d.highlightLocator(zeroPiiBadge, 900);
  });

  // s03: Cotizar en 1 clic desde una señal real del Radar IA
  await director.runScene('cap04_s03', async (d) => {
    const quoteBtn = d.page.getByRole('button', { name: /Crear Cotización|Cotizar/i }).first();
    await d.assertVisible(quoteBtn, 'Botón Crear Cotización en Radar IA');
    await d.clickLocator(quoteBtn, 950);
    await d.moveTo(1080, 440, 450);
  });

  // s04: Pedidos y Cotizaciones (chip Señal IA -> Cotización -> Soporte + Enviar a Soporte)
  await director.runScene('cap04_s04', async (d) => {
    await d.clickSidebar('Pedidos y Cotizaciones', 850);
    await d.smoothScroll(340, 600);
    const traceChip = d.page.locator('span').filter({ hasText: /Señal IA/i }).first();
    await d.assertVisible(traceChip, 'Chip de trazabilidad Señal IA en Pedidos');
    await d.highlightLocator(traceChip, 850);
    const sendBtn = d.page.getByRole('button', { name: /Enviar a Soporte/i }).first();
    await d.assertVisible(sendBtn, 'Botón Enviar a Soporte');
    await d.clickLocator(sendBtn, 850);
  });

  // s05: Mesa de Soporte (SLA + Órdenes de Activación IA en 1 clic)
  await director.runScene('cap04_s05', async (d) => {
    await d.clickSidebar('Bandeja por Región', 850);
    const aiOrdersTab = d.page.getByRole('button', { name: /Órdenes de Activación|Activaciones IA/i }).first();
    await d.assertVisible(aiOrdersTab, 'Pestaña Órdenes de Activación IA en Soporte');
    await d.clickLocator(aiOrdersTab, 900);
    const approveBtn = d.page.getByRole('button', { name: /Autorizar y Aplicar|Aplicar Activación|Aprobar y Aplicar/i }).first();
    await d.assertVisible(approveBtn, 'Botón Autorizar / Aplicar Activación (1 clic) en Soporte');
    await d.clickLocator(approveBtn, 950);
    await d.moveTo(960, 450, 450);
  });

  // s06: Cierre ejecutivo con CTA (fade-in suave en overlay iframe 1920x1080 -> cero flash y cero esdmexico)
  await director.runScene('cap04_s06', async (d) => {
    const outroHtml = buildOutroSlideHtml();
    if (/esd[s]?mexico/i.test(outroHtml)) {
      throw new Error('[VERIFY FAIL] El cierre CTA todavía menciona esdmexico/esdsmexico.');
    }
    await d.showChapterBannerOverlay(outroHtml, { fadeInMs: 450 });
    d.assertions.push({ label: 'Placa de cierre CTA limpia y centrada (0 menciones a esdmexico.com)', ok: true });
    await d.page.waitForTimeout(400);
  });
}
