/**
 * Prólogo Cinematográfico v5 · Coreografía Secuencial Paso a Paso (Cero Flash Blanco)
 *  - s01: Impacto 100 V ESD en SMT -> TEST PASS engañoso -> FALLA LATENTE / RMA en campo
 *  - s02: Reloj vivo 72:00:00 -> Carpetas desordenadas -> Excel fila por fila -> CONTRATO EN RIESGO
 *  - s03: Apagado de Operación Anterior -> Escudo ESD -> Iluminación secuencial de 4 pilares
 */
import { buildIntroSlideHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter00({ director }) {
  await director.page.setContent(buildIntroSlideHtml(), { waitUntil: 'load' });
  await director.page.evaluate(() => {
    window.showStage?.('s1');
    window.setBeat?.('s1', 0);
  });
  // Asentar 650ms sobre fondo oscuro #030916 antes de marcar trimStartMs -> cero flash blanco
  await director.markContentReady(650);

  // s01: Recorrido en tiempo real al ritmo de la narración
  await director.runScene('cap00_s01', async (d, durMs) => {
    await d.page.waitForTimeout(Math.round(durMs * 0.22));
    await d.page.evaluate(() => window.setBeat?.('s1', 1)); // Impacto arco 100 V en microchip
    await d.page.waitForTimeout(Math.round(durMs * 0.30));
    await d.page.evaluate(() => window.setBeat?.('s1', 2)); // Pasa prueba eléctrica PASS en fábrica
    await d.page.waitForTimeout(Math.round(durMs * 0.24));
    await d.page.evaluate(() => window.setBeat?.('s1', 3)); // Detona en FALLA LATENTE / RMA en cliente final
  });

  // s02: Crisis de auditoría en 72h con iluminación progresiva de carpetas, filas Excel y sello
  await director.runScene('cap00_s02', async (d, durMs) => {
    await d.page.evaluate(() => {
      window.showStage?.('s2');
      window.setBeat?.('s2', 0);
      window.startCountdown72h?.();
    });
    await d.page.waitForTimeout(Math.round(durMs * 0.24));
    await d.page.evaluate(() => window.setBeat?.('s2', 1)); // Carpetas físicas desordenadas
    await d.page.waitForTimeout(Math.round(durMs * 0.14));
    await d.page.evaluate(() => window.setBeat?.('s2', 2)); // Fila 1 Excel (+58 V SIN CONTENCIÓN)
    await d.page.waitForTimeout(Math.round(durMs * 0.14));
    await d.page.evaluate(() => window.setBeat?.('s2', 3)); // Fila 2 Excel (VENCIDO 14d)
    await d.page.waitForTimeout(Math.round(durMs * 0.14));
    await d.page.evaluate(() => window.setBeat?.('s2', 4)); // Fila 3 Excel (#REF! ERROR · SIN FIRMA)
    await d.page.waitForTimeout(Math.round(durMs * 0.14));
    await d.page.evaluate(() => window.setBeat?.('s2', 5)); // Sello CONTRATO EN RIESGO
  });

  // s03: Apagado del caos en papel e iluminación secuencial de los 4 pilares de ESD Control Suite
  await director.runScene('cap00_s03', async (d, durMs) => {
    await d.page.evaluate(() => {
      window.showStage?.('s3');
      window.setBeat?.('s3', 0);
    });
    await d.page.waitForTimeout(Math.round(durMs * 0.18));
    await d.page.evaluate(() => window.setBeat?.('s3', 1)); // Apaga Operación Anterior + Escudo ESD
    await d.page.waitForTimeout(Math.round(durMs * 0.16));
    await d.page.evaluate(() => window.setBeat?.('s3', 2)); // Pilar 01
    await d.page.waitForTimeout(Math.round(durMs * 0.16));
    await d.page.evaluate(() => window.setBeat?.('s3', 3)); // Pilar 02
    await d.page.waitForTimeout(Math.round(durMs * 0.16));
    await d.page.evaluate(() => window.setBeat?.('s3', 4)); // Pilar 03
    await d.page.waitForTimeout(Math.round(durMs * 0.15));
    await d.page.evaluate(() => window.setBeat?.('s3', 5)); // Pilar 04
  });
}
