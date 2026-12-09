/**
 * Prólogo · El Costo Invisible del ESD y la Auditoría en 72 Horas
 */
import { buildIntroSlideHtml } from '../lib/assetsBuilder.mjs';

export async function recordChapter00({ director }) {
  await director.page.setContent(buildIntroSlideHtml(), { waitUntil: 'load' });
  await director.page.waitForTimeout(300);

  await director.runScene('cap00_s01', async (d) => {
    await d.page.evaluate(() => window.showStage?.('s1'));
  });

  await director.runScene('cap00_s02', async (d) => {
    await d.page.evaluate(() => window.showStage?.('s2'));
  });

  await director.runScene('cap00_s03', async (d) => {
    await d.page.evaluate(() => window.showStage?.('s3'));
  });
}
