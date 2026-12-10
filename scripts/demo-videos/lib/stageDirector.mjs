/**
 * ============================================================================
 * ESD Control — Director de Escena Playwright v2 (Micro-Paso Sincronizado)
 * ============================================================================
 * Mejoras v2:
 *  - Cursor orgánico con movimiento suave, halo de clic y resaltado sutil del campo activo
 *  - Escritura carácter por carácter (`typeHuman`) visible en cámara
 *  - Scroll suave cinematográfico (`smoothScroll`)
 *  - Sincronización exacta micro-paso (4–8s) con duración real de voz `es-MX-JorgeNeural`
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';

export const API_BASE = 'http://127.0.0.1:4010/v1';
export const APP_URL = 'http://127.0.0.1:5179/';

export function findLocalChromePath() {
  const candidates = [
    process.env.DEMO_CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

export async function launchDemoBrowser() {
  const executablePath = findLocalChromePath();
  return chromium.launch({
    headless: true,
    executablePath,
    args: [
      '--window-size=1920,1080',
      '--disable-gpu-sandbox',
      '--autoplay-policy=no-user-gesture-required',
      '--hide-scrollbars',
    ],
  });
}

export class StageDirector {
  constructor({ page, sceneAudioMap, startEpochMs, dryRun = false, dryRunShotsDir = null }) {
    this.page = page;
    this.sceneAudioMap = sceneAudioMap;
    this.startEpochMs = startEpochMs;
    this.dryRun = Boolean(dryRun);
    this.dryRunShotsDir = dryRunShotsDir;
    this.trimStartMs = 0;
    this.timeline = [];
    this.assertions = [];
    this.cursorPos = { x: 960, y: 540 };
  }

  async assertVisible(locator, label, timeoutMs = 6000) {
    const target = locator.first();
    try {
      await target.waitFor({ state: 'visible', timeout: timeoutMs });
      this.assertions.push({ label, ok: true });
      return true;
    } catch (err) {
      this.assertions.push({ label, ok: false, error: err?.message || String(err) });
      throw new Error(`[VERIFY FAIL] Se esperaba visible "${label}" pero no apareció en ${timeoutMs}ms.`);
    }
  }

  async assertHidden(locator, label, timeoutMs = 4000) {
    const target = locator.first();
    try {
      await target.waitFor({ state: 'hidden', timeout: timeoutMs });
      this.assertions.push({ label, ok: true });
      return true;
    } catch (err) {
      this.assertions.push({ label, ok: false, error: err?.message || String(err) });
      throw new Error(`[VERIFY FAIL] Se esperaba oculto/cerrado "${label}" pero sigue visible.`);
    }
  }

  /**
   * Marca el instante exacto en que el primer slide/banner ya pintó en pantalla,
   * permitiendo a FFmpeg recortar el pre-roll inicial de `about:blank` (cero página en blanco).
   */
  async markContentReady(settleMs = 220) {
    if (settleMs > 0) await this.page.waitForTimeout(settleMs);
    this.trimStartMs = this.nowOffsetMs();
  }

  /**
   * Monta la placa de título de capítulo como overlay iframe 1920x1080 (z-index máximo)
   * sobre la app React ya cargada y autenticada, eliminando por completo el flash blanco
   * al pasar del slide de título al tablero real (00:02 - 00:04).
   */
  async showChapterBannerOverlay(bannerHtml, { fadeInMs = 0 } = {}) {
    await this.page.evaluate(
      ({ html, fade }) => {
        const existing = document.getElementById('esd-chapter-banner-overlay');
        if (existing) existing.remove();
        const iframe = document.createElement('iframe');
        iframe.id = 'esd-chapter-banner-overlay';
        iframe.setAttribute('aria-hidden', 'true');
        iframe.style.cssText = [
          'position: fixed',
          'inset: 0',
          'width: 1920px',
          'height: 1080px',
          'border: 0',
          'margin: 0',
          'padding: 0',
          'background: #071730',
          'z-index: 2147483640',
          `opacity: ${fade > 0 ? '0' : '1'}`,
          `transition: opacity ${fade > 0 ? fade : 400}ms cubic-bezier(.22,1,.36,1)`,
          'pointer-events: none',
        ].join(';');
        iframe.srcdoc = html;
        document.body.appendChild(iframe);
        if (fade > 0) {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              iframe.style.opacity = '1';
            });
          });
        }
      },
      { html: bannerHtml, fade: fadeInMs }
    );
    await this.page.waitForTimeout(Math.max(350, fadeInMs + 100));
  }

  async dismissChapterBannerOverlay(fadeMs = 400) {
    await this.page.evaluate((ms) => {
      const el = document.getElementById('esd-chapter-banner-overlay');
      if (!el) return;
      el.style.transition = `opacity ${ms}ms cubic-bezier(.22,1,.36,1)`;
      el.style.opacity = '0';
      setTimeout(() => el.remove(), ms + 80);
    }, fadeMs);
    await this.page.waitForTimeout(fadeMs + 90);
  }

  nowOffsetMs() {
    return Math.max(0, Date.now() - this.startEpochMs);
  }

  async installCursorOverlay() {
    await this.page.evaluate(() => {
      if (document.getElementById('esd-demo-cursor')) return;
      const style = document.createElement('style');
      style.id = 'esd-demo-cursor-style';
      style.textContent = `
        #esd-demo-cursor {
          position: fixed; left: 960px; top: 540px; width: 20px; height: 20px;
          border-radius: 999px; background: rgba(15, 76, 129, 0.2);
          border: 2.5px solid #0F4C81; pointer-events: none; z-index: 999999;
          transform: translate(-50%, -50%);
          transition: left 0.32s cubic-bezier(.22,1,.36,1), top 0.32s cubic-bezier(.22,1,.36,1);
          box-shadow: 0 2px 12px rgba(15,76,129,0.35);
        }
        #esd-demo-highlight {
          position: fixed; pointer-events: none; z-index: 999990;
          border-radius: 12px; border: 2.5px solid #0284c7;
          background: rgba(2, 132, 199, 0.06);
          box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.22);
          transition: all 0.25s ease; opacity: 0;
        }
        .esd-demo-ripple {
          position: fixed; width: 16px; height: 16px; border-radius: 999px;
          border: 3px solid #0284c7; pointer-events: none; z-index: 999998;
          transform: translate(-50%, -50%) scale(1); opacity: 0.9;
          animation: esdDemoRipple 0.55s ease-out forwards;
        }
        @keyframes esdDemoRipple {
          to { transform: translate(-50%, -50%) scale(3.1); opacity: 0; }
        }
      `;
      document.head.appendChild(style);
      const cursor = document.createElement('div');
      cursor.id = 'esd-demo-cursor';
      document.body.appendChild(cursor);
      const hl = document.createElement('div');
      hl.id = 'esd-demo-highlight';
      document.body.appendChild(hl);
    });
  }

  async moveTo(x, y, waitMs = 280) {
    this.cursorPos = { x, y };
    await this.page.mouse.move(x, y, { steps: 12 });
    await this.page
      .evaluate(
        ({ cx, cy }) => {
          const el = document.getElementById('esd-demo-cursor');
          if (el) {
            el.style.left = `${cx}px`;
            el.style.top = `${cy}px`;
          }
        },
        { cx: x, cy: y }
      )
      .catch(() => {});
    if (waitMs > 0) await this.page.waitForTimeout(waitMs);
  }

  async rippleAt(x, y) {
    await this.page
      .evaluate(
        ({ cx, cy }) => {
          const r = document.createElement('div');
          r.className = 'esd-demo-ripple';
          r.style.left = `${cx}px`;
          r.style.top = `${cy}px`;
          document.body.appendChild(r);
          setTimeout(() => r.remove(), 600);
        },
        { cx: x, cy: y }
      )
      .catch(() => {});
  }

  async highlightLocator(locator, holdMs = 900) {
    try {
      const target = locator.first();
      if ((await target.count()) === 0) return false;
      await target.scrollIntoViewIfNeeded().catch(() => {});
      const box = await target.boundingBox();
      if (!box) return false;
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      await this.moveTo(cx, cy, 240);
      await this.page.evaluate((b) => {
        const hl = document.getElementById('esd-demo-highlight');
        if (!hl) return;
        hl.style.left = `${Math.max(4, b.x - 5)}px`;
        hl.style.top = `${Math.max(4, b.y - 5)}px`;
        hl.style.width = `${b.width + 10}px`;
        hl.style.height = `${b.height + 10}px`;
        hl.style.opacity = '1';
      }, box);
      if (holdMs > 0) await this.page.waitForTimeout(holdMs);
      await this.clearHighlight();
      return true;
    } catch {
      return false;
    }
  }

  async clearHighlight() {
    await this.page
      .evaluate(() => {
        const hl = document.getElementById('esd-demo-highlight');
        if (hl) hl.style.opacity = '0';
      })
      .catch(() => {});
  }

  /**
   * Encuadre exclusivo tipo estudio sobre el panel de AgenteESD ⚡:
   * atenúa el tablero de fondo con desenfoque oscuro limpio y centra únicamente
   * la tarjeta de AgenteESD ⚡ a escala nítida (sin gráficas cortadas a los lados).
   */
  async spotlightAgentPanel(locator, { scale = 1.38, durationMs = 650 } = {}) {
    try {
      const target = locator.first();
      if ((await target.count()) === 0) return false;
      const handle = await target.elementHandle();
      if (!handle) return false;

      await this.page.evaluate(
        ({ el, sc, dur }) => {
          let backdrop = document.getElementById('esd-agent-spotlight-backdrop');
          if (!backdrop) {
            backdrop = document.createElement('div');
            backdrop.id = 'esd-agent-spotlight-backdrop';
            backdrop.style.cssText = [
              'position: fixed',
              'inset: 0',
              'background: rgba(5, 16, 36, 0.86)',
              'z-index: 99980',
              'opacity: 0',
              `transition: opacity ${dur}ms cubic-bezier(.22,1,.36,1)`,
              'pointer-events: none',
            ].join(';');
            document.body.appendChild(backdrop);
          }

          if (!el.dataset.esdOrigStyle) {
            el.dataset.esdOrigStyle = el.getAttribute('style') || '';
          }
          // Elevar cualquier contenedor padre con stacking context (ej. div.fixed.z-40) por encima del backdrop (99980)
          const wrapper = el.parentElement;
          if (wrapper && wrapper !== document.body) {
            if (wrapper.dataset.esdOrigZ === undefined) {
              wrapper.dataset.esdOrigZ = wrapper.style.zIndex || '';
            }
            wrapper.dataset.esdSpotlightWrapper = '1';
            wrapper.style.zIndex = '99990';
          }
          el.dataset.esdSpotlightActive = '1';
          el.style.transition = `all ${dur}ms cubic-bezier(.22,1,.36,1)`;
          el.style.position = 'fixed';
          el.style.left = '50%';
          el.style.top = '50%';
          el.style.right = 'auto';
          el.style.bottom = 'auto';
          el.style.width = '560px';
          el.style.maxHeight = '700px';
          el.style.zIndex = '99992';
          el.style.transformOrigin = 'center center';
          el.style.transform = `translate(-50%, -50%) scale(${sc})`;
          el.style.boxShadow = '0 36px 96px rgba(0, 147, 233, 0.42), 0 0 0 2px rgba(56, 189, 248, 0.65)';

          requestAnimationFrame(() => {
            if (backdrop) backdrop.style.opacity = '1';
          });
        },
        { el: handle, sc: scale, dur: durationMs }
      );
      await this.page.waitForTimeout(durationMs + 100);
      return true;
    } catch {
      return false;
    }
  }

  async releaseSpotlightAgentPanel(durationMs = 550) {
    await this.page
      .evaluate((dur) => {
        const backdrop = document.getElementById('esd-agent-spotlight-backdrop');
        if (backdrop) {
          backdrop.style.opacity = '0';
          setTimeout(() => backdrop.remove(), dur + 60);
        }
        const wrapper = document.querySelector('[data-esd-spotlight-wrapper="1"]');
        const el = document.querySelector('[data-esd-spotlight-active="1"]');
        if (el) {
          el.style.transition = `all ${dur}ms cubic-bezier(.22,1,.36,1)`;
          el.style.transform = 'none';
          const orig = el.dataset.esdOrigStyle || '';
          setTimeout(() => {
            if (orig) el.setAttribute('style', orig);
            else el.removeAttribute('style');
            delete el.dataset.esdSpotlightActive;
            delete el.dataset.esdOrigStyle;
            if (wrapper) {
              wrapper.style.zIndex = wrapper.dataset.esdOrigZ || '';
              delete wrapper.dataset.esdSpotlightWrapper;
              delete wrapper.dataset.esdOrigZ;
            }
          }, dur + 40);
        }
      }, durationMs)
      .catch(() => {});
    await this.page.waitForTimeout(durationMs + 90);
  }

  async zoomToLocator(locator, { scale = 1.52, durationMs = 700, holdMs = 0 } = {}) {
    try {
      const target = locator.first();
      if ((await target.count()) === 0) return false;
      const box = await target.boundingBox();
      if (!box) return false;

      // Calcular punto focal dentro del viewport 1920x1080 con leve sesgo hacia la esquina del panel
      const originX = Math.min(100, Math.max(0, ((box.x + box.width * 0.62) / 1920) * 100));
      const originY = Math.min(100, Math.max(0, ((box.y + box.height * 0.56) / 1080) * 100));

      await this.page.evaluate(
        ({ ox, oy, sc, dur }) => {
          document.documentElement.style.overflow = 'hidden';
          document.body.style.transition = `transform ${dur}ms cubic-bezier(.22,1,.36,1)`;
          document.body.style.transformOrigin = `${ox.toFixed(1)}% ${oy.toFixed(1)}%`;
          document.body.style.transform = `scale(${sc})`;
        },
        { ox: originX, oy: originY, sc: scale, dur: durationMs }
      );
      await this.page.waitForTimeout(durationMs + 80);
      if (holdMs > 0) await this.page.waitForTimeout(holdMs);
      return true;
    } catch {
      return false;
    }
  }

  async resetZoom(durationMs = 650) {
    await this.page
      .evaluate((dur) => {
        document.body.style.transition = `transform ${dur}ms cubic-bezier(.22,1,.36,1)`;
        document.body.style.transform = 'scale(1)';
      }, durationMs)
      .catch(() => {});
    await this.page.waitForTimeout(durationMs + 60);
  }

  async clickLocator(locator, pauseAfterMs = 450) {
    const target = locator.first();
    await target.waitFor({ state: 'visible', timeout: 10000 });
    await target.scrollIntoViewIfNeeded().catch(() => {});
    const box = await target.boundingBox();
    if (box) {
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      await this.page.evaluate((b) => {
        const hl = document.getElementById('esd-demo-highlight');
        if (!hl) return;
        hl.style.left = `${Math.max(4, b.x - 4)}px`;
        hl.style.top = `${Math.max(4, b.y - 4)}px`;
        hl.style.width = `${b.width + 8}px`;
        hl.style.height = `${b.height + 8}px`;
        hl.style.opacity = '1';
      }, box).catch(() => {});
      await this.moveTo(cx, cy, 250);
      await this.rippleAt(cx, cy);
    }
    await target.click({ timeout: 8000 });
    await this.clearHighlight();
    if (pauseAfterMs > 0) await this.page.waitForTimeout(pauseAfterMs);
  }

  async safeClick(locator, pauseAfterMs = 450) {
    try {
      if ((await locator.count()) === 0) return false;
      await this.clickLocator(locator, pauseAfterMs);
      return true;
    } catch {
      await this.clearHighlight();
      return false;
    }
  }

  async typeHuman(locator, text, charDelayMs = 65) {
    try {
      const target = locator.first();
      if ((await target.count()) === 0) return false;
      await this.clickLocator(target, 150);
      await target.fill('');
      await target.type(String(text), { delay: charDelayMs });
      await this.page.waitForTimeout(220);
      return true;
    } catch {
      return false;
    }
  }

  async smoothScroll(deltaY, waitMs = 650) {
    await this.page.evaluate((dy) => {
      window.scrollBy({ top: dy, behavior: 'smooth' });
    }, deltaY).catch(() => {});
    if (waitMs > 0) await this.page.waitForTimeout(waitMs);
  }

  async smoothScrollTop(waitMs = 500) {
    await this.page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }).catch(() => {});
    if (waitMs > 0) await this.page.waitForTimeout(waitMs);
  }

  async clickSidebar(labelText, pauseAfterMs = 650) {
    const navBtn = this.page
      .locator('aside button, nav button')
      .filter({ hasText: labelText })
      .first();
    const ok = await this.safeClick(navBtn, pauseAfterMs);
    if (!ok) {
      const fallback = this.page.getByRole('button', { name: new RegExp(labelText, 'i') }).first();
      await this.safeClick(fallback, pauseAfterMs);
    }
    await this.page.waitForTimeout(250);
  }

  async switchPersonaSession({ email, tenantId = 'TNT-ELECTRO-01', openUrl = APP_URL }) {
    const res = await fetch(`${API_BASE}/dev/switch-persona`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, tenant_id: tenantId }),
    }).then((r) => r.json());

    if (!res?.success || !res?.session?.jwt_token) {
      throw new Error(`No se pudo autenticar persona ${email}: ${JSON.stringify(res)}`);
    }

    await this.page.goto(openUrl, { waitUntil: 'domcontentloaded' });
    await this.page.evaluate((sess) => {
      sessionStorage.clear();
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith('ESD_INIT_PAYLOAD_')) localStorage.removeItem(k);
      }
      sessionStorage.setItem(
        'ESD_CORPORATE_JWT_SESSION',
        JSON.stringify({ jwtToken: sess.jwt_token, jwtClaims: sess.jwt_claims })
      );
    }, res.session);
    await this.page.reload({ waitUntil: 'networkidle' });
    await this.page.waitForTimeout(750);
    await this.installCursorOverlay();
  }

  /**
   * Ejecuta una micro-escena sincronizada con su audio real:
   *  - Registra startMs exacto respecto al inicio del video del capítulo
   *  - Ejecuta la acción UI real correspondiente a esa frase
   *  - Espera exactamente lo necesario para completar el audio + respiro natural (260ms)
   */
  async runScene(sceneId, actionFn) {
    const audio = this.sceneAudioMap.get(sceneId);
    if (!audio && !this.dryRun) {
      throw new Error(`No existe audio pre-generado para escena ${sceneId}`);
    }

    const plannedDurMs = audio ? audio.durationMs : 4500;
    const startMs = Math.max(0, this.nowOffsetMs() - this.trimStartMs);
    const targetEndMs = this.nowOffsetMs() + plannedDurMs + 260;

    if (typeof actionFn === 'function') {
      await actionFn(this, this.dryRun ? Math.min(2600, plannedDurMs) : plannedDurMs);
    }

    if (this.dryRun) {
      if (this.dryRunShotsDir) {
        fs.mkdirSync(this.dryRunShotsDir, { recursive: true });
        await this.page.screenshot({ path: `${this.dryRunShotsDir}/${sceneId}.png` });
      }
      console.log(`      ✓ [DRY-RUN] ${sceneId} verificado`);
      return;
    }

    const remainingMs = targetEndMs - this.nowOffsetMs();
    if (remainingMs > 0) {
      await this.page.waitForTimeout(remainingMs);
    }

    const actualEndMs = Math.max(startMs + audio.durationMs, this.nowOffsetMs() - this.trimStartMs);
    this.timeline.push({
      sceneId,
      audioPath: audio.audioPath,
      text: audio.text,
      startMs,
      endMs: startMs + audio.durationMs,
      sceneEndMs: actualEndMs,
    });
  }
}
