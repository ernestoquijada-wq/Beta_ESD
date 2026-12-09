/**
 * ============================================================================
 * ESD Control — Director de Escena Playwright (1920x1080 HD Sincronizado)
 * ============================================================================
 * Controla:
 *  - Detección automática de Chrome/Edge local (sin descargas pesadas)
 *  - Puntero visual suave y efecto de halo al hacer clic
 *  - Sincronización exacta con la duración real del audio de cada escena
 *  - Cambio limpio de persona/rol vía API + JWT (cero UI de QA en cámara)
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
  constructor({ page, sceneAudioMap, startEpochMs }) {
    this.page = page;
    this.sceneAudioMap = sceneAudioMap;
    this.startEpochMs = startEpochMs;
    this.timeline = [];
    this.cursorPos = { x: 960, y: 540 };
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
          position: fixed; left: 960px; top: 540px; width: 22px; height: 22px;
          border-radius: 999px; background: rgba(15, 76, 129, 0.22);
          border: 2.5px solid #0F4C81; pointer-events: none; z-index: 999999;
          transform: translate(-50%, -50%); transition: left 0.28s cubic-bezier(.2,.8,.2,1), top 0.28s cubic-bezier(.2,.8,.2,1);
          box-shadow: 0 2px 10px rgba(15,76,129,0.35);
        }
        .esd-demo-ripple {
          position: fixed; width: 16px; height: 16px; border-radius: 999px;
          border: 3px solid #0284c7; pointer-events: none; z-index: 999998;
          transform: translate(-50%, -50%) scale(1); opacity: 0.9;
          animation: esdDemoRipple 0.55s ease-out forwards;
        }
        @keyframes esdDemoRipple {
          to { transform: translate(-50%, -50%) scale(3.2); opacity: 0; }
        }
      `;
      document.head.appendChild(style);
      const el = document.createElement('div');
      el.id = 'esd-demo-cursor';
      document.body.appendChild(el);
    });
  }

  async moveTo(x, y, waitMs = 300) {
    this.cursorPos = { x, y };
    await this.page.mouse.move(x, y, { steps: 10 });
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

  async clickLocator(locator, pauseAfterMs = 550) {
    await locator.first().waitFor({ state: 'visible', timeout: 10000 });
    await locator.first().scrollIntoViewIfNeeded().catch(() => {});
    const box = await locator.first().boundingBox();
    if (box) {
      const cx = Math.round(box.x + box.width / 2);
      const cy = Math.round(box.y + box.height / 2);
      await this.moveTo(cx, cy, 260);
      await this.rippleAt(cx, cy);
    }
    await locator.first().click({ timeout: 8000 });
    if (pauseAfterMs > 0) await this.page.waitForTimeout(pauseAfterMs);
  }

  async safeClick(locator, pauseAfterMs = 500) {
    try {
      const count = await locator.count();
      if (count === 0) return false;
      await this.clickLocator(locator, pauseAfterMs);
      return true;
    } catch {
      return false;
    }
  }

  async clickSidebar(labelText, pauseAfterMs = 800) {
    const navBtn = this.page
      .locator('aside button, nav button')
      .filter({ hasText: labelText })
      .first();
    const ok = await this.safeClick(navBtn, pauseAfterMs);
    if (!ok) {
      const fallback = this.page.getByRole('button', { name: new RegExp(labelText, 'i') }).first();
      await this.safeClick(fallback, pauseAfterMs);
    }
    await this.page.waitForTimeout(300);
  }

  async switchPersonaSession({ email, tenantId = 'TNT-NOVATECH-01', openUrl = APP_URL }) {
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
      sessionStorage.setItem(
        'ESD_CORPORATE_JWT_SESSION',
        JSON.stringify({ jwtToken: sess.jwt_token, jwtClaims: sess.jwt_claims })
      );
    }, res.session);
    await this.page.reload({ waitUntil: 'networkidle' });
    await this.page.waitForTimeout(900);
    await this.installCursorOverlay();
  }

  /**
   * Ejecuta una escena sincronizada con su audio real:
   *  - Registra startMs exacto respecto al inicio del video del capítulo
   *  - Ejecuta la coreografía UI (actionFn)
   *  - Espera exactamente el tiempo restante para que el audio termine completo + respiro (450ms)
   */
  async runScene(sceneId, actionFn) {
    const audio = this.sceneAudioMap.get(sceneId);
    if (!audio) throw new Error(`No existe audio pre-generado para escena ${sceneId}`);

    const startMs = this.nowOffsetMs();
    const targetEndMs = startMs + audio.durationMs + 450;

    if (typeof actionFn === 'function') {
      await actionFn(this, audio.durationMs);
    }

    const remainingMs = targetEndMs - this.nowOffsetMs();
    if (remainingMs > 0) {
      await this.page.waitForTimeout(remainingMs);
    }

    const actualEndMs = this.nowOffsetMs();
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
