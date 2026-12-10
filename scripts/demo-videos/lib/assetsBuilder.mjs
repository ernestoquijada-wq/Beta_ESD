/**
 * ============================================================================
 * ESD Control Suite — Generador de Assets y Escenas SVG Coreografiadas (v5)
 * ============================================================================
 * Crea:
 *  - assets/bulk-assets-demo.xlsx  (Excel real para escena de Carga Masiva)
 *  - assets/evidence-ionizer.png   (Fotografía industrial HD simulada para Kiosco)
 *  - Escenas animadas paso a paso (`window.setBeat`) para el Prólogo (s1, s2, s3)
 *  - Branding oficial ESD&S® LATAM (banderas, escudo holográfico, sin dominios externos)
 *  - Placas cinematográficas HD para separadores de capítulo y cierre CTA
 */
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';

export function ensureBulkExcelAsset(assetsDir) {
  fs.mkdirSync(assetsDir, { recursive: true });
  const xlsxPath = path.join(assetsDir, 'bulk-assets-demo.xlsx');

  const rows = [
    [
      'ID Estación',
      'Descripción / Equipo',
      'Tipo de Equipo',
      'Nivel 1',
      'Nivel 2',
      'Nivel 3',
      'Protocolo / Checklist',
      'Frecuencia (días)',
    ],
    [
      'ESD-0001',
      'Estación Soldadura Reflow SMT-01 (Actualizada Rev 2)',
      'CAUTIN',
      'Planta Guadalajara',
      'Nave Principal · Planta Guadalajara',
      'Línea SMT Alta Velocidad',
      'Verificación Inicio de Turno EPA (S20.20)',
      7,
    ],
    [
      'ESD-0021',
      'Tapete Disipativo Pick & Place Línea SMT-02A',
      'TAPETE',
      'Planta Guadalajara',
      'Nave Principal · Planta Guadalajara',
      'Línea SMT Alta Velocidad',
      'Verificación Inicio de Turno EPA (S20.20)',
      7,
    ],
    [
      'ESD-0022',
      'Ionizador de Banco SIMCO-08 Línea SMT-02A',
      'IONIZADOR',
      'Planta Guadalajara',
      'Nave Principal · Planta Guadalajara',
      'Línea SMT Alta Velocidad',
      'Auditoría de Ionizadores y Suelos',
      30,
    ],
    [
      'ESD-0023',
      'Estación Monitor Continuo Pulsera SMT-02B',
      'PULSERA',
      'Planta Guadalajara',
      'Nave Principal · Planta Guadalajara',
      'Línea SMT Alta Velocidad',
      'Verificación Inicio de Turno EPA (S20.20)',
      7,
    ],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 44 },
    { wch: 16 },
    { wch: 24 },
    { wch: 36 },
    { wch: 28 },
    { wch: 42 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Activos_ESD');
  XLSX.writeFile(wb, xlsxPath);
  return xlsxPath;
}

export async function ensureEvidencePhotoAsset(browser, assetsDir) {
  fs.mkdirSync(assetsDir, { recursive: true });
  const imgPath = path.join(assetsDir, 'evidence-ionizer.png');
  if (fs.existsSync(imgPath) && fs.statSync(imgPath).size > 5000) return imgPath;

  const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  await page.setContent(`<!doctype html>
  <html><body style="margin:0;background:#0f172a;font-family:Segoe UI,Arial,sans-serif;color:#f8fafc;display:flex;align-items:center;justify-content:center;width:960px;height:640px;">
    <div style="width:880px;height:560px;border-radius:18px;background:linear-gradient(135deg,#1e293b 0%,#0f172a 100%);border:2px solid #334155;padding:32px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;position:relative;overflow:hidden;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#38bdf8;font-weight:700;">Evidencia Fotográfica de Piso · ANSI/ESD STM3.1</div>
          <div style="font-size:24px;font-weight:800;margin-top:4px;">ESD-0003 · Ionizador de Banco SIMCO-03</div>
          <div style="font-size:14px;color:#94a3b8;margin-top:2px;">Planta Guadalajara · Línea SMT Alta Velocidad · Turno 1</div>
        </div>
        <div style="padding:8px 14px;border-radius:999px;background:#7f1d1d;border:1px solid #ef4444;color:#fecaca;font-weight:800;font-size:13px;">FUERA DE TOLERANCIA</div>
      </div>

      <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:24px;align-items:center;margin:16px 0;">
        <div style="background:#020617;border:4px solid #475569;border-radius:16px;padding:28px;box-shadow:inset 0 0 32px rgba(239,68,68,0.22);">
          <div style="font-size:12px;color:#94a3b8;letter-spacing:1.5px;text-transform:uppercase;">Charged Plate Monitor · Balance de Ionización</div>
          <div style="font-family:Consolas,monospace;font-size:84px;font-weight:900;color:#fb7185;line-height:1.1;margin:12px 0;">+58.0 V</div>
          <div style="display:flex;justify-content:space-between;font-size:13px;color:#cbd5e1;border-top:1px solid #1e293b;padding-top:10px;">
            <span>Límite S20.20: ±35 V</span>
            <span style="color:#fbbf24;font-weight:700;">Decaimiento: 4.8 s</span>
          </div>
        </div>
        <div style="background:rgba(15,23,42,0.75);border:1px solid #334155;border-radius:14px;padding:20px;font-size:14px;line-height:1.6;">
          <div style="font-weight:800;color:#e2e8f0;margin-bottom:8px;">Inspección Visual Emisores</div>
          <div style="color:#cbd5e1;">• Acumulación de residuo de flux en agujas emisoras de tungsteno.</div>
          <div style="color:#cbd5e1;margin-top:6px;">• Instrumento: CPM Trek-158 (Calibración vigente NIST).</div>
          <div style="color:#fda4af;margin-top:10px;font-weight:700;">• Acción: Estación etiquetada y contenida. Apertura automática CAPA.</div>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;font-size:12px;color:#94a3b8;font-family:Consolas,monospace;border-top:1px solid #334155;padding-top:12px;">
        <span>INSPECTOR: EMP-9001 (Ana Ruiz)</span>
        <span>SELLO: ${nowStr}</span>
        <span>VERIFICADO EN KIOSCO ESD CONTROL SUITE</span>
      </div>
    </div>
  </body></html>`);
  await page.screenshot({ path: imgPath, type: 'png' });
  await page.close();
  return imgPath;
}

/**
 * Componentes de Marca Oficial ESD&S® LATAM (sin dominios externos)
 * - Logotipo vectorial fiel en cápsula blanca de alto contraste + 4 banderas LATAM (MX, DO, CR, PR)
 * - Escudo holográfico ESD con anillos orbitales luminosos
 * - Cinta diagonal geométrica cian/azul marino con etiqueta de producto
 */
function renderEsdsLatamLockupHtml({ compact = false } = {}) {
  const pad = compact ? '8px 16px' : '12px 22px';
  const wordSize = compact ? '27px' : '34px';
  const latamSize = compact ? '13px' : '16px';
  const flagW = compact ? 22 : 28;
  const flagH = compact ? 14 : 18;
  return `
    <div style="display:inline-flex;align-items:center;gap:${compact ? 14 : 18}px;background:#ffffff;padding:${pad};border-radius:16px;box-shadow:0 12px 30px rgba(0,147,233,0.28), 0 0 0 1px rgba(255,255,255,0.85);position:relative;z-index:5;">
      <div style="display:flex;flex-direction:column;align-items:center;line-height:1;">
        <div style="font-family:'Segoe UI',Arial,sans-serif;font-weight:900;font-style:italic;font-size:${wordSize};letter-spacing:-1px;color:#0D2B5B;display:flex;align-items:flex-start;">
          ESD&amp;S<span style="font-size:${compact ? '11px' : '13px'};font-style:normal;margin-left:2px;margin-top:2px;color:#0D2B5B;">®</span>
        </div>
        <div style="font-family:'Segoe UI',Arial,sans-serif;font-weight:700;font-style:italic;font-size:${latamSize};letter-spacing:5px;color:#0077B6;margin-top:2px;padding-left:4px;">
          LATAM
        </div>
      </div>
      <div style="width:1px;height:${compact ? 36 : 46}px;background:linear-gradient(180deg,transparent,#cbd5e1,transparent);"></div>
      <div style="display:flex;align-items:center;gap:7px;">
        <svg width="${flagW}" height="${flagH}" viewBox="0 0 30 20" style="border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,0.25);">
          <rect width="10" height="20" x="0" fill="#006847"/>
          <rect width="10" height="20" x="10" fill="#ffffff"/>
          <rect width="10" height="20" x="20" fill="#ce1126"/>
          <circle cx="15" cy="10" r="2.6" fill="#7c4a1d"/>
        </svg>
        <svg width="${flagW}" height="${flagH}" viewBox="0 0 30 20" style="border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,0.25);">
          <rect width="30" height="20" fill="#ffffff"/>
          <rect width="13" height="8" x="0" y="0" fill="#002d62"/>
          <rect width="13" height="8" x="17" y="0" fill="#ce1126"/>
          <rect width="13" height="8" x="0" y="12" fill="#ce1126"/>
          <rect width="13" height="8" x="17" y="12" fill="#002d62"/>
          <rect width="3.2" height="3.2" x="13.4" y="8.4" rx="0.6" fill="#006847"/>
        </svg>
        <svg width="${flagW}" height="${flagH}" viewBox="0 0 30 20" style="border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,0.25);">
          <rect width="30" height="3.2" y="0" fill="#002b7f"/>
          <rect width="30" height="3.2" y="3.2" fill="#ffffff"/>
          <rect width="30" height="7.2" y="6.4" fill="#ce1126"/>
          <rect width="30" height="3.2" y="13.6" fill="#ffffff"/>
          <rect width="30" height="3.2" y="16.8" fill="#002b7f"/>
        </svg>
        <svg width="${flagW}" height="${flagH}" viewBox="0 0 30 20" style="border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,0.25);">
          <rect width="30" height="4" y="0" fill="#ed1c24"/>
          <rect width="30" height="4" y="4" fill="#ffffff"/>
          <rect width="30" height="4" y="8" fill="#ed1c24"/>
          <rect width="30" height="4" y="12" fill="#ffffff"/>
          <rect width="30" height="4" y="16" fill="#ed1c24"/>
          <polygon points="0,0 13,10 0,20" fill="#0050f0"/>
          <circle cx="4.5" cy="10" r="2.1" fill="#ffffff"/>
        </svg>
      </div>
    </div>`;
}

function renderHoloEsdShieldSvg(size = 210) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">
      <defs>
        <linearGradient id="esdsShieldStroke" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#bae6fd"/>
          <stop offset="50%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#0093e9"/>
        </linearGradient>
        <linearGradient id="esdsShieldFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="rgba(56,189,248,0.28)"/>
          <stop offset="100%" stop-color="rgba(13,43,91,0.55)"/>
        </linearGradient>
        <filter id="esdsNeonGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="5" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      <ellipse cx="120" cy="122" rx="108" ry="34" transform="rotate(-16 120 122)" fill="none" stroke="rgba(125,211,252,0.45)" stroke-width="2.2" filter="url(#esdsNeonGlow)"/>
      <ellipse cx="120" cy="122" rx="94" ry="26" transform="rotate(14 120 122)" fill="none" stroke="rgba(56,189,248,0.38)" stroke-width="1.8"/>
      <path d="M120 34 L184 58 V116 C184 162 154 192 120 208 C86 192 56 162 56 116 V58 Z"
            fill="url(#esdsShieldFill)" stroke="url(#esdsShieldStroke)" stroke-width="5" stroke-linejoin="round" filter="url(#esdsNeonGlow)"/>
      <polygon points="127,66 98,118 119,118 111,154 143,103 122,103" fill="#e0f2fe" filter="url(#esdsNeonGlow)"/>
      <text x="120" y="182" fill="#e0f2fe" font-family="'Segoe UI',Arial,sans-serif" font-size="24" font-weight="900" letter-spacing="2.5" text-anchor="middle">ESD</text>
    </svg>`;
}

function renderBrandDiagonalRibbonHtml(rightText = 'ESD Control Suite · S20.20') {
  return `
    <div style="position:absolute;right:-40px;bottom:0;width:540px;height:66px;pointer-events:none;z-index:20;">
      <svg viewBox="0 0 540 66" width="540" height="66" preserveAspectRatio="none" style="display:block;">
        <polygon points="90,0 540,0 540,66 48,66" fill="#0093E9"/>
        <polygon points="134,12 540,12 540,66 96,66" fill="#0B2249"/>
      </svg>
      <div style="position:absolute;inset:12px 70px 0 138px;display:flex;align-items:center;justify-content:center;font-family:'Segoe UI',Arial,sans-serif;font-size:20px;font-weight:800;letter-spacing:0.5px;color:#ffffff;">
        ${rightText}
      </div>
    </div>`;
}

/**
 * Prólogo Animado Secuencial v5 (SVG/CSS Coreografiado 1920x1080 · Cero Flash Blanco):
 * Controlado al segundo exacto vía `window.showStage('s1'|'s2'|'s3')` y `window.setBeat('s1', 0..3)`.
 */
export function buildIntroSlideHtml() {
  const brandLockup = renderEsdsLatamLockupHtml({ compact: true });
  const diagonalRibbon = renderBrandDiagonalRibbonHtml('ESD Control Suite · S20.20');
  return `<!doctype html>
  <html lang="es" style="background:#030916;"><head><meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1920px; height: 1080px; overflow: hidden;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      background: radial-gradient(circle at 18% 18%, #0f2f5c 0%, #071730 54%, #030916 100%);
      color: #f8fafc; position: relative;
    }
    .grid {
      position: absolute; inset: 0;
      background-image: linear-gradient(rgba(0,147,233,0.06) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(0,147,233,0.06) 1px, transparent 1px);
      background-size: 64px 64px;
    }
    .brand-slash-top {
      position: absolute; top: 0; right: 0; width: 420px; height: 10px;
      background: linear-gradient(90deg, transparent, #0093E9 45%, #38bdf8 100%);
      pointer-events: none; z-index: 15;
    }
    .glow-orb {
      position: absolute; width: 640px; height: 640px; border-radius: 999px;
      filter: blur(110px); opacity: 0.28; pointer-events: none;
    }
    .orb-1 { top: -180px; right: -120px; background: #0093E9; }
    .orb-2 { bottom: -220px; left: -120px; background: #0D2B5B; }

    .stage {
      position: absolute; inset: 0; padding: 52px 92px 46px;
      display: flex; flex-direction: column; justify-content: space-between;
      opacity: 0; transform: scale(0.985) translateY(14px);
      transition: opacity 0.65s cubic-bezier(.22,1,.36,1), transform 0.65s cubic-bezier(.22,1,.36,1);
      pointer-events: none;
    }
    .stage.active { opacity: 1; transform: scale(1) translateY(0); pointer-events: auto; }

    .top-bar { display: flex; align-items: center; justify-content: space-between; gap: 24px; }
    .pill {
      display: inline-flex; align-items: center; gap: 10px;
      padding: 9px 20px; border-radius: 999px; font-size: 16px; font-weight: 800; letter-spacing: 0.8px;
    }
    .pill-danger { background: rgba(239,68,68,0.16); border: 1px solid rgba(248,113,113,0.45); color: #fecaca; }
    .pill-amber  { background: rgba(245,158,11,0.16); border: 1px solid rgba(251,191,36,0.48); color: #fde68a; }
    .pill-brand  { background: rgba(0,147,233,0.2); border: 1px solid rgba(56,189,248,0.55); color: #bae6fd; }

    h1 { font-size: 56px; line-height: 1.08; font-weight: 900; letter-spacing: -1.2px; max-width: 1580px; margin-top: 14px; }
    .subtitle { font-size: 23px; line-height: 1.4; color: #cbd5e1; max-width: 1460px; margin-top: 12px; }
    .accent-red { color: #fb7185; }
    .accent-amber { color: #fbbf24; }
    .accent-sky { color: #38bdf8; }
    .accent-green { color: #34d399; }

    .scene-canvas {
      flex: 1; margin: 22px 0 20px; border-radius: 26px;
      background: linear-gradient(180deg, rgba(11,34,73,0.78) 0%, rgba(3,9,22,0.92) 100%);
      border: 1px solid rgba(56,189,248,0.28);
      box-shadow: 0 24px 60px rgba(0,0,0,0.48);
      position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center;
    }

    .footer {
      display: flex; justify-content: space-between; align-items: center; padding-right: 450px;
      border-top: 1px solid rgba(56,189,248,0.22); padding-top: 16px; color: #cbd5e1; font-size: 16px;
    }
    .logo { display: flex; align-items: center; gap: 12px; font-size: 21px; font-weight: 900; color: #ffffff; }
    .logo-mark {
      width: 38px; height: 38px; border-radius: 10px;
      background: linear-gradient(135deg,#0D2B5B,#0093E9);
      display: grid; place-items: center; font-size: 19px;
      box-shadow: 0 8px 22px rgba(0,147,233,0.45);
    }
    .tagline { font-style: italic; font-weight: 600; color: #7dd3fc; font-size: 17px; }

    /* ── COREOGRAFÍA SECUENCIAL POR BEATS (v5) ── */
    .beat-el {
      opacity: 0.14;
      filter: saturate(0.25);
      transition: opacity 0.65s cubic-bezier(.22,1,.36,1), filter 0.65s ease;
    }
    .beat-el.lit {
      opacity: 1;
      filter: saturate(1);
    }
    .beat-pop {
      opacity: 0;
      transition: opacity 0.55s cubic-bezier(.22,1,.36,1);
    }
    .beat-pop.lit {
      opacity: 1;
    }
    .legacy-box {
      opacity: 0.92;
      transition: opacity 0.85s ease, filter 0.85s ease;
    }
    .legacy-box.dimmed {
      opacity: 0.24;
      filter: grayscale(0.85);
    }

    /* ── ANIMACIONES CONTINUAS ── */
    @keyframes beltMove { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -48; } }
    @keyframes sparkFlash {
      0%, 100% { opacity: 0.25; filter: drop-shadow(0 0 4px #38bdf8); }
      20%, 28% { opacity: 1; filter: drop-shadow(0 0 22px #38bdf8); }
      24% { opacity: 0.45; }
      68%, 74% { opacity: 1; filter: drop-shadow(0 0 24px #fb7185); }
    }
    @keyframes pulseRing {
      0% { transform: scale(0.65); opacity: 0.95; }
      100% { transform: scale(2.1); opacity: 0; }
    }
    @keyframes pulseRed {
      0%, 100% { opacity: 0.9; transform: scale(1); }
      50% { opacity: 1; transform: scale(1.045); }
    }
    @keyframes floatBoard {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-5px); }
    }
    @keyframes cellBlink {
      0%, 100% { fill: rgba(239,68,68,0.22); stroke: #ef4444; }
      50% { fill: rgba(239,68,68,0.58); stroke: #fda4af; }
    }
    @keyframes paperTilt {
      0%, 100% { transform: rotate(-4deg) translateY(0px); }
      50% { transform: rotate(-1.5deg) translateY(-6px); }
    }
    @keyframes stampPulse {
      0%, 100% { opacity: 0.9; transform: rotate(-7deg) scale(1); }
      50% { opacity: 1; transform: rotate(-7deg) scale(1.05); }
    }
    @keyframes flowGlow {
      from { stroke-dashoffset: 60; }
      to { stroke-dashoffset: 0; }
    }
    @keyframes cardRise {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-4px); }
    }
    .belt-dashes { animation: beltMove 1.0s linear infinite; }
    .spark-arc { animation: sparkFlash 1.8s ease-in-out infinite; }
    .ring-pulse { transform-box: fill-box; transform-origin: center; animation: pulseRing 1.7s ease-out infinite; }
    .latent-badge { transform-box: fill-box; transform-origin: center; animation: pulseRed 1.5s ease-in-out infinite; }
    .pcb-float { animation: floatBoard 2.8s ease-in-out infinite; }
    .excel-err { animation: cellBlink 1.35s ease-in-out infinite; }
    .paper-chaos { transform-box: fill-box; transform-origin: center; animation: paperTilt 3.2s ease-in-out infinite; }
    .risk-stamp { transform-box: fill-box; transform-origin: center; animation: stampPulse 1.5s ease-in-out infinite; }
    .energy-flow { stroke-dasharray: 12 8; animation: flowGlow 0.95s linear infinite; }
    .ui-card-float { animation: cardRise 3.0s ease-in-out infinite; }
  </style></head><body>
    <div class="grid"></div>
    <div class="brand-slash-top"></div>
    <div class="glow-orb orb-1"></div>
    <div class="glow-orb orb-2"></div>
    ${diagonalRibbon}

    <!-- ══════════════════ ESCENA 1: EL DEFECTO INVISIBLE (COREOGRÁFIA SECUENCIAL) ══════════════════ -->
    <section id="s1" class="stage active">
      <div>
        <div class="top-bar">
          <span class="pill pill-danger">⚡ RIESGO INVISIBLE EN ÁREAS PROTEGIDAS ESD (EPA)</span>
          ${brandLockup}
        </div>
        <h1>Un defecto invisible debe controlarse con <span class="accent-sky">soluciones medibles y visibles</span>.</h1>
        <p class="subtitle">Una descarga electrostática de apenas <strong style="color:#fda4af;">100 voltios</strong> no se siente al tacto, pero atraviesa tu línea SMT y se convierte en una falla latente en manos del cliente final.</p>
      </div>

      <div class="scene-canvas">
        <svg viewBox="0 0 1720 500" width="1720" height="500" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="pcbGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#065f46"/><stop offset="100%" stop-color="#064e3b"/>
            </linearGradient>
            <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#7dd3fc"/><stop offset="55%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#fb7185"/>
            </linearGradient>
          </defs>

          <!-- Banda transportadora SMT siempre viva -->
          <rect x="60" y="330" width="1600" height="44" rx="22" fill="#0f172a" stroke="#334155" stroke-width="2.5"/>
          <line x1="95" y1="352" x2="1625" y2="352" stroke="#38bdf8" stroke-width="4" stroke-dasharray="16 16" class="belt-dashes" opacity="0.72"/>

          <!-- Paso 1 (Beat 1): Ensamble SMT + Impacto 100 V ESD -->
          <g transform="translate(115, 68)">
            <g id="s1_step1" class="beat-el lit">
              <rect x="0" y="0" width="430" height="236" rx="20" fill="rgba(15,23,42,0.9)" stroke="rgba(56,189,248,0.6)" stroke-width="2.5"/>
              <text x="24" y="36" fill="#7dd3fc" font-size="15" font-weight="800" letter-spacing="1.4">01 · LÍNEA DE ENSAMBLE SMT</text>
              <g transform="translate(88, 126)">
                <g class="pcb-float">
                  <rect x="0" y="0" width="254" height="84" rx="10" fill="url(#pcbGrad)" stroke="#34d399" stroke-width="2"/>
                  <line x1="20" y1="42" x2="86" y2="42" stroke="#6ee7b7" stroke-width="2" opacity="0.65"/>
                  <line x1="168" y1="42" x2="234" y2="42" stroke="#6ee7b7" stroke-width="2" opacity="0.65"/>
                  <rect x="92" y="14" width="70" height="56" rx="8" fill="#0f172a" stroke="#94a3b8" stroke-width="2"/>
                  <text x="127" y="47" fill="#e2e8f0" font-size="13" font-weight="800" text-anchor="middle">MCU IC</text>
                  <circle cx="127" cy="42" r="24" fill="none" stroke="#fb7185" stroke-width="3.5" class="ring-pulse"/>
                </g>
              </g>
              <g id="s1_spark" class="beat-pop spark-arc">
                <path d="M215 48 L200 84 L224 88 L206 124 L232 128 L215 162" fill="none" stroke="url(#sparkGrad)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
                <rect x="248" y="58" width="156" height="44" rx="12" fill="rgba(239,68,68,0.28)" stroke="#fb7185" stroke-width="2"/>
                <text x="326" y="86" fill="#fecaca" font-size="20" font-weight="900" text-anchor="middle">⚡ 100 V ESD</text>
              </g>
              <text x="24" y="220" fill="#94a3b8" font-size="14" font-weight="600">Umbral humano: 3,000 V · Operador NO la percibe</text>
            </g>
          </g>

          <!-- Flecha 1 -> 2 (Beat 2) -->
          <g id="s1_arrow1" class="beat-el">
            <path d="M565 186 L640 186" stroke="#38bdf8" stroke-width="4.5" stroke-dasharray="8 6" class="energy-flow"/>
            <polygon points="642,178 658,186 642,194" fill="#38bdf8"/>
          </g>

          <!-- Paso 2 (Beat 2): Prueba Eléctrica Final (Engañoso PASS) -->
          <g transform="translate(668, 68)">
            <g id="s1_step2" class="beat-el">
              <rect x="0" y="0" width="400" height="236" rx="20" fill="rgba(15,23,42,0.9)" stroke="rgba(52,211,153,0.6)" stroke-width="2.5"/>
              <text x="24" y="36" fill="#6ee7b7" font-size="15" font-weight="800" letter-spacing="1.4">02 · TEST ELÉCTRICO EN FÁBRICA</text>
              <rect x="64" y="68" width="272" height="92" rx="16" fill="rgba(16,185,129,0.18)" stroke="#34d399" stroke-width="2.5"/>
              <text x="200" y="114" fill="#34d399" font-size="34" font-weight="900" text-anchor="middle">✓ PASS</text>
              <text x="200" y="142" fill="#a7f3d0" font-size="15" font-weight="700" text-anchor="middle">Daño parcial oculto en compuerta</text>
              <text x="24" y="196" fill="#cbd5e1" font-size="15" font-weight="600">• La tarjeta sale de fábrica aparentemente sana</text>
              <text x="24" y="220" fill="#fbbf24" font-size="14" font-weight="700">• Sin control medible de Rtg / Rpp / ionización</text>
            </g>
          </g>

          <!-- Flecha 2 -> 3 (Beat 3) -->
          <g id="s1_arrow2" class="beat-el">
            <path d="M1088 186 L1162 186" stroke="#fb7185" stroke-width="4.5" stroke-dasharray="8 6" class="energy-flow"/>
            <polygon points="1164,178 1180,186 1164,194" fill="#fb7185"/>
          </g>

          <!-- Paso 3 (Beat 3): Cliente Final -> Falla Latente / RMA -->
          <g transform="translate(1190, 68)">
            <g id="s1_step3" class="beat-el">
              <rect x="0" y="0" width="420" height="236" rx="20" fill="rgba(69,10,10,0.74)" stroke="#f87171" stroke-width="2.5"/>
              <text x="24" y="36" fill="#fda4af" font-size="15" font-weight="800" letter-spacing="1.4">03 · CLIENTE FINAL (EN CAMPO)</text>
              <g class="latent-badge">
                <rect x="42" y="66" width="336" height="94" rx="16" fill="rgba(239,68,68,0.32)" stroke="#fb7185" stroke-width="2.5"/>
                <text x="210" y="110" fill="#fecaca" font-size="30" font-weight="900" text-anchor="middle">⚠ FALLA LATENTE</text>
                <text x="210" y="140" fill="#fda4af" font-size="16" font-weight="700" text-anchor="middle">Devoluciones · RMA · Penalización Tier-1</text>
              </g>
              <text x="24" y="196" fill="#fecdd3" font-size="15" font-weight="600">• Falla semanas después ya instalada</text>
              <text x="24" y="220" fill="#fde68a" font-size="14" font-weight="700">• Riesgo directo a tu contrato y reputación</text>
            </g>
          </g>

          <!-- Banda inferior de métricas normativas -->
          <g transform="translate(96, 404)">
            <g id="s1_bar" class="beat-el">
              <rect x="0" y="0" width="1528" height="62" rx="14" fill="rgba(0,147,233,0.22)" stroke="rgba(56,189,248,0.45)" stroke-width="1.5"/>
              <text x="32" y="37" fill="#bae6fd" font-size="18" font-weight="700">Norma ANSI/ESD S20.20 · Variables medibles críticas:</text>
              <text x="615" y="37" fill="#38bdf8" font-size="18" font-weight="800">Rtg (Resistencia a Tierra)   ·   Rpp (Punto a Punto)   ·   Balance de Ionización (±35 V)   ·   Calibración Trazable</text>
            </g>
          </g>
        </svg>
      </div>

      <div class="footer">
        <div class="logo"><div class="logo-mark">⚡</div>ESD Control Suite · Protección ESD confiable para tu producción</div>
        <span class="tagline">Más innovación. Más soluciones. Más valor para ti.</span>
      </div>
    </section>

    <!-- ══════════════════ ESCENA 2: CRISIS DE AUDITORÍA 72H (COREOGRÁFIA SECUENCIAL) ══════════════════ -->
    <section id="s2" class="stage">
      <div>
        <div class="top-bar">
          <span class="pill pill-amber">⏱️ AVISO DE AUDITORÍA DEL CLIENTE · 72 HORAS</span>
          ${brandLockup}
        </div>
        <h1>Defender una auditoría con <span class="accent-amber">papel y Excel</span><br/>convierte la operación en una crisis.</h1>
        <p class="subtitle">Bitácoras incompletas, celdas sin trazabilidad y equipos vencidos sin alertas ponen en riesgo tu certificación ANSI/ESD S20.20 y tus contratos estratégicos.</p>
      </div>

      <div class="scene-canvas">
        <svg viewBox="0 0 1720 500" width="1720" height="500" xmlns="http://www.w3.org/2000/svg">
          <!-- Reloj en cuenta regresiva 72:00:00 (Beat 0) -->
          <g transform="translate(80, 56)">
            <rect x="0" y="0" width="460" height="176" rx="22" fill="rgba(69,10,10,0.78)" stroke="#ef4444" stroke-width="2.5"/>
            <text x="28" y="38" fill="#fca5a5" font-size="15" font-weight="800" letter-spacing="1.8">AUDITORÍA ANSI/ESD S20.20 EN:</text>
            <text id="countdown-clock" x="230" y="118" fill="#fb7185" font-family="Consolas,monospace" font-size="68" font-weight="900" text-anchor="middle">72:00:00</text>
            <text x="230" y="152" fill="#fde68a" font-size="16" font-weight="700" text-anchor="middle">Revisión sorpresa de cliente automotriz Tier-1</text>
          </g>

          <!-- Carpetas físicas desordenadas (Beat 1) -->
          <g transform="translate(96, 268)">
            <g id="s2_papers" class="beat-el">
              <g class="paper-chaos">
                <rect x="0" y="24" width="210" height="150" rx="12" fill="#f8fafc" stroke="#94a3b8" stroke-width="2" transform="rotate(-7)"/>
                <rect x="44" y="10" width="210" height="150" rx="12" fill="#fef3c7" stroke="#f59e0b" stroke-width="2" transform="rotate(4)"/>
                <rect x="92" y="22" width="240" height="150" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" transform="rotate(-3)"/>
                <text x="115" y="64" fill="#0f172a" font-size="15" font-weight="900">BITÁCORA PISO T2</text>
                <line x1="115" y1="84" x2="295" y2="84" stroke="#94a3b8" stroke-width="2"/>
                <line x1="115" y1="106" x2="265" y2="106" stroke="#94a3b8" stroke-width="2"/>
                <text x="115" y="138" fill="#dc2626" font-size="15" font-weight="900">✗ FALTA FIRMA SUPERVISOR</text>
                <text x="115" y="158" fill="#b45309" font-size="13" font-weight="800">✗ SIN FOTO DE EVIDENCIA</text>
              </g>
            </g>
          </g>

          <!-- Hoja de Excel rota: filas iluminándose secuencialmente -->
          <g transform="translate(600, 48)">
            <rect x="0" y="0" width="1040" height="398" rx="22" fill="#0f172a" stroke="#475569" stroke-width="2"/>
            <rect x="0" y="0" width="1040" height="48" rx="22" fill="#1e293b"/>
            <text x="28" y="31" fill="#e2e8f0" font-size="17" font-weight="800">📊 Control_ESD_Planta_FINAL_v9_REVISADO.xlsx  —  Sin control de versiones</text>

            <g transform="translate(24, 68)" font-size="15" font-weight="800" fill="#94a3b8">
              <text x="16" y="24">ESTACIÓN</text><text x="200" y="24">LECTURA</text><text x="410" y="24">ESTADO</text><text x="615" y="24">TRAZABILIDAD / EVIDENCIA</text>
            </g>
            <g transform="translate(24, 108)">
              <g id="s2_row1" class="beat-el">
                <rect x="0" y="0" width="992" height="58" rx="10" fill="rgba(30,41,59,0.8)" stroke="#334155"/>
                <text x="16" y="35" fill="#e2e8f0" font-size="17" font-weight="700">ESD-0003 Ionizador</text>
                <rect x="190" y="10" width="185" height="38" rx="8" class="excel-err" stroke-width="2"/>
                <text x="282" y="35" fill="#fecaca" font-size="17" font-weight="900" text-anchor="middle">+58 V (FALLA)</text>
                <text x="410" y="35" fill="#fb7185" font-size="16" font-weight="800">SIN CONTENCIÓN</text>
                <text x="615" y="35" fill="#fda4af" font-size="16" font-weight="700">¿Quién modificó el límite? #SIN_REGISTRO</text>
              </g>
            </g>
            <g transform="translate(24, 180)">
              <g id="s2_row2" class="beat-el">
                <rect x="0" y="0" width="992" height="58" rx="10" fill="rgba(30,41,59,0.8)" stroke="#334155"/>
                <text x="16" y="35" fill="#e2e8f0" font-size="17" font-weight="700">ESD-0002 Tapete SMT</text>
                <text x="200" y="35" fill="#fde68a" font-size="17" font-weight="700">9.2×10^8 Ω</text>
                <rect x="400" y="10" width="180" height="38" rx="8" fill="rgba(245,158,11,0.28)" stroke="#f59e0b" stroke-width="2"/>
                <text x="490" y="35" fill="#fde68a" font-size="16" font-weight="900" text-anchor="middle">VENCIDO 14d</text>
                <text x="615" y="35" fill="#cbd5e1" font-size="16">Nadie recibió alerta previa al vencimiento</text>
              </g>
            </g>
            <g transform="translate(24, 252)">
              <g id="s2_row3" class="beat-el">
                <rect x="0" y="0" width="992" height="58" rx="10" fill="rgba(30,41,59,0.8)" stroke="#334155"/>
                <text x="16" y="35" fill="#e2e8f0" font-size="17" font-weight="700">ESD-0005 Pulsera T3</text>
                <rect x="190" y="10" width="185" height="38" rx="8" class="excel-err" stroke-width="2"/>
                <text x="282" y="35" fill="#fecaca" font-size="17" font-weight="900" text-anchor="middle">#REF! ERROR</text>
                <text x="410" y="35" fill="#fb7185" font-size="16" font-weight="800">SIN FIRMA</text>
                <text x="615" y="35" fill="#fda4af" font-size="16">Hoja extraviada en cambio de turno</text>
              </g>
            </g>

            <g transform="translate(650, 322)">
              <g id="s2_stamp" class="beat-pop">
                <g class="risk-stamp">
                  <rect x="0" y="0" width="350" height="60" rx="12" fill="rgba(185,28,28,0.95)" stroke="#fecaca" stroke-width="3"/>
                  <text x="175" y="38" fill="#ffffff" font-size="22" font-weight="900" text-anchor="middle">⚠ CONTRATO EN RIESGO</text>
                </g>
              </g>
            </g>
          </g>
        </svg>
      </div>

      <div class="footer">
        <div class="logo"><div class="logo-mark">⚡</div>ESD Control Suite · Plataforma ANSI/ESD S20.20</div>
        <span class="tagline">Más innovación. Más soluciones. Más valor para ti.</span>
      </div>
    </section>

    <!-- ══════════════════ ESCENA 3: TRANSFORMACIÓN → ESD CONTROL SUITE (SECUENCIAL) ══════════════════ -->
    <section id="s3" class="stage">
      <div>
        <div class="top-bar">
          <span class="pill pill-brand">✓ AQUÍ CAMBIA LA HISTORIA · ESD CONTROL SUITE EN ACCIÓN</span>
          ${brandLockup}
        </div>
        <h1>Protección ESD <span class="accent-sky">confiable, medible y auditable</span> para tu producción.</h1>
        <p class="subtitle">Soluciones completas para <strong style="color:#ffffff;">prevenir, controlar y monitorear</strong> la descarga electrostática: del caos en papel a una sola plataforma viva en la nube.</p>
      </div>

      <div class="scene-canvas">
        <svg viewBox="0 0 1720 500" width="1720" height="500" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="esdBarGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#0D2B5B"/><stop offset="100%" stop-color="#0093E9"/>
            </linearGradient>
          </defs>

          <!-- Izquierda: Operación Anterior en Papel que se apaga -->
          <g transform="translate(60, 108)">
            <g id="s3_legacy" class="legacy-box">
              <rect x="0" y="0" width="280" height="270" rx="20" fill="rgba(15,23,42,0.85)" stroke="#64748b" stroke-dasharray="6 6" stroke-width="2"/>
              <text x="140" y="46" fill="#94a3b8" font-size="16" font-weight="800" text-anchor="middle">OPERACIÓN ANTERIOR</text>
              <text x="30" y="102" fill="#fca5a5" font-size="18" font-weight="700">✗ Bitácoras en papel</text>
              <text x="30" y="144" fill="#fca5a5" font-size="18" font-weight="700">✗ Excel sin versiones</text>
              <text x="30" y="186" fill="#fca5a5" font-size="18" font-weight="700">✗ Desviaciones tardías</text>
              <text x="30" y="228" fill="#fca5a5" font-size="18" font-weight="700">✗ Estrés en auditorías</text>
            </g>
          </g>

          <!-- Escudo holográfico ESD + Rayo de energía (Beat 1) -->
          <g id="s3_bridge" class="beat-el">
            <g transform="translate(362, 168)">
              <ellipse cx="64" cy="76" rx="66" ry="20" transform="rotate(-15 64 76)" fill="none" stroke="rgba(56,189,248,0.65)" stroke-width="2.2"/>
              <path d="M64 14 L106 30 V70 C106 102 86 122 64 134 C42 122 22 102 22 70 V30 Z" fill="rgba(0,147,233,0.28)" stroke="#38bdf8" stroke-width="3.5"/>
              <polygon points="69,38 50,74 63,74 58,98 79,64 65,64" fill="#e0f2fe"/>
              <text x="64" y="117" fill="#bae6fd" font-size="15" font-weight="900" letter-spacing="1.5" text-anchor="middle">ESD</text>
            </g>
            <path d="M494 244 L548 244" stroke="#38bdf8" stroke-width="5" class="energy-flow"/>
            <polygon points="548,234 568,244 548,254" fill="#38bdf8"/>
          </g>

          <!-- Derecha: Plataforma ESD Control Suite — 4 Pilares que se iluminan en secuencia -->
          <g transform="translate(580, 36)">
            <rect x="0" y="0" width="1084" height="426" rx="24" fill="rgba(11,34,73,0.92)" stroke="#0093E9" stroke-width="2.5"/>
            <rect x="0" y="0" width="1084" height="58" rx="24" fill="url(#esdBarGrad)" opacity="0.92"/>
            <text x="32" y="37" fill="#ffffff" font-size="19" font-weight="900">⚡ ESD CONTROL SUITE by ESD&amp;S® LATAM · PLATAFORMA ANSI/ESD S20.20</text>
            <rect x="844" y="13" width="214" height="32" rx="999" fill="rgba(16,185,129,0.28)" stroke="#34d399"/>
            <text x="951" y="34" fill="#6ee7b7" font-size="14" font-weight="800" text-anchor="middle">● EN VIVO · 100% REAL</text>

            <g transform="translate(30, 80)">
              <g id="s3_p1" class="beat-el">
                <g class="ui-card-float">
                  <rect x="0" y="0" width="498" height="132" rx="16" fill="rgba(15,43,91,0.82)" stroke="#38bdf8" stroke-width="1.8"/>
                  <text x="22" y="35" fill="#38bdf8" font-size="15" font-weight="900">01 · OPERACIÓN EN PISO Y CAPA CON IA</text>
                  <text x="22" y="68" fill="#ffffff" font-size="21" font-weight="800">Cumple, Por Vencer, Falla y Cierre IA</text>
                  <text x="22" y="100" fill="#cbd5e1" font-size="15">Acceso ID+PIN, foto obligatoria y solución CAPA en 1 clic.</text>
                </g>
              </g>
            </g>

            <g transform="translate(556, 80)">
              <g id="s3_p2" class="beat-el">
                <g class="ui-card-float">
                  <rect x="0" y="0" width="498" height="132" rx="16" fill="rgba(15,43,91,0.82)" stroke="#fbbf24" stroke-width="1.8"/>
                  <text x="22" y="35" fill="#fbbf24" font-size="15" font-weight="900">02 · CALIDAD, AGENTEESD ⚡ E HISTORIAL DIFF</text>
                  <text x="22" y="68" fill="#ffffff" font-size="21" font-weight="800">Datos vivos + SOPs + Trazabilidad Forense</text>
                  <text x="22" y="100" fill="#cbd5e1" font-size="15">Ciclo de vida, Diff Rev A → B y exportación multiformato.</text>
                </g>
              </g>
            </g>

            <g transform="translate(30, 232)">
              <g id="s3_p3" class="beat-el">
                <g class="ui-card-float">
                  <rect x="0" y="0" width="498" height="132" rx="16" fill="rgba(15,43,91,0.82)" stroke="#34d399" stroke-width="1.8"/>
                  <text x="22" y="35" fill="#34d399" font-size="15" font-weight="900">03 · ESCALABILIDAD MULTI-PLANTA</text>
                  <text x="22" y="68" fill="#ffffff" font-size="21" font-weight="800">Excel masivo, QR en lote y calendario</text>
                  <text x="22" y="100" fill="#cbd5e1" font-size="15">De 2 a 10 niveles de planta, turnos únicos y rondas.</text>
                </g>
              </g>
            </g>

            <g transform="translate(556, 232)">
              <g id="s3_p4" class="beat-el">
                <g class="ui-card-float">
                  <rect x="0" y="0" width="498" height="132" rx="16" fill="rgba(15,43,91,0.82)" stroke="#a78bfa" stroke-width="1.8"/>
                  <text x="22" y="35" fill="#a78bfa" font-size="15" font-weight="900">04 · COMERCIAL, RADAR IA Y SOPORTE</text>
                  <text x="22" y="68" fill="#ffffff" font-size="21" font-weight="800">Señales Zero-PII, pedidos y SLA en 1 clic</text>
                  <text x="22" y="100" fill="#cbd5e1" font-size="15">Trazabilidad comercial y respaldo técnico continuo.</text>
                </g>
              </g>
            </g>

            <text x="542" y="400" fill="#7dd3fc" font-size="14" font-weight="800" letter-spacing="0.8" text-anchor="middle">
              Control de Eventos ESD   ·   Monitoreo de Tierra   ·   Ionizadores   ·   Monitoreo Continuo   ·   Pruebas y Diagnóstico
            </text>
          </g>
        </svg>
      </div>

      <div class="footer">
        <div class="logo"><div class="logo-mark">⚡</div>A continuación: recorrido 100% real en vivo sobre Planta Guadalajara</div>
        <span class="tagline">Más innovación. Más soluciones. Más valor para ti.</span>
      </div>
    </section>

    <script>
      window.showStage = function(id) {
        document.querySelectorAll('.stage').forEach(el => el.classList.remove('active'));
        const target = document.getElementById(id);
        if (target) target.classList.add('active');
      };

      function lit(id, on = true) {
        const el = document.getElementById(id);
        if (!el) return;
        if (on) el.classList.add('lit');
        else el.classList.remove('lit');
      }

      window.setBeat = function(stageId, beat) {
        if (stageId === 's1') {
          lit('s1_step1', true);
          lit('s1_spark', beat >= 1);
          lit('s1_arrow1', beat >= 2);
          lit('s1_step2', beat >= 2);
          lit('s1_arrow2', beat >= 3);
          lit('s1_step3', beat >= 3);
          lit('s1_bar', beat >= 3);
        } else if (stageId === 's2') {
          lit('s2_papers', beat >= 1);
          lit('s2_row1', beat >= 2);
          lit('s2_row2', beat >= 3);
          lit('s2_row3', beat >= 4);
          lit('s2_stamp', beat >= 5);
        } else if (stageId === 's3') {
          const leg = document.getElementById('s3_legacy');
          if (leg) {
            if (beat >= 1) leg.classList.add('dimmed');
            else leg.classList.remove('dimmed');
          }
          lit('s3_bridge', beat >= 1);
          lit('s3_p1', beat >= 2);
          lit('s3_p2', beat >= 3);
          lit('s3_p3', beat >= 4);
          lit('s3_p4', beat >= 5);
        }
      };

      // Reloj en cuenta regresiva en vivo para Escena 2 (arranca exactamente en 72:00:00)
      let secs = 72 * 3600;
      let timerStarted = false;
      window.startCountdown72h = function() {
        if (timerStarted) return;
        timerStarted = true;
        setInterval(() => {
          secs = Math.max(0, secs - 1);
          const h = String(Math.floor(secs / 3600)).padStart(2, '0');
          const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
          const s = String(secs % 60).padStart(2, '0');
          const el = document.getElementById('countdown-clock');
          if (el) el.textContent = h + ':' + m + ':' + s;
        }, 1000);
      };
    </script>
  </body></html>`;
}

export function buildChapterBannerHtml({ chapterNum, title, roleTag, bullets }) {
  const brandLockup = renderEsdsLatamLockupHtml({ compact: false });
  const holoShield = renderHoloEsdShieldSvg(290);
  const diagonalRibbon = renderBrandDiagonalRibbonHtml('ESD Control Suite · S20.20');
  return `<!doctype html>
  <html lang="es" style="background:#071730;"><head><meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { width: 1920px; height: 1080px; overflow: hidden; margin: 0; padding: 0; background: #071730; }
    body {
      width: 1920px; height: 1080px; overflow: hidden; position: relative;
      font-family: 'Segoe UI', system-ui, sans-serif;
      background: linear-gradient(135deg, #071730 0%, #0D2B5B 52%, #0066A4 100%);
      color: #fff; display: flex; flex-direction: column; justify-content: space-between; padding: 84px 116px 64px;
    }
    .grid {
      position: absolute; inset: 0; pointer-events: none;
      background-image: linear-gradient(rgba(56,189,248,0.06) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(56,189,248,0.06) 1px, transparent 1px);
      background-size: 64px 64px;
    }
    .top-bar { display: flex; justify-content: space-between; align-items: center; position: relative; z-index: 4; }
    .tag { display: inline-flex; padding: 12px 24px; border-radius: 999px; background: rgba(255,255,255,0.12); border: 1px solid rgba(125,211,252,0.42); font-size: 20px; font-weight: 700; letter-spacing: 0.8px; color: #e0f2fe; }
    .hero-wrap { display: flex; align-items: center; justify-content: space-between; gap: 48px; position: relative; z-index: 4; }
    .hero-copy { max-width: 1340px; }
    .num { font-size: 25px; font-weight: 800; color: #7dd3fc; letter-spacing: 3px; text-transform: uppercase; margin-bottom: 18px; }
    h1 { font-size: 64px; font-weight: 900; line-height: 1.1; }
    .bullets { display: flex; gap: 18px; margin-top: 40px; flex-wrap: wrap; }
    .bullet { background: rgba(7,23,48,0.58); border: 1px solid rgba(56,189,248,0.42); border-radius: 16px; padding: 16px 24px; font-size: 21px; font-weight: 600; color: #e0f2fe; }
    .shield-box { flex-shrink: 0; opacity: 0.92; }
    .foot { display: flex; justify-content: space-between; align-items: center; padding-right: 450px; font-size: 19px; color: #bae6fd; border-top: 1px solid rgba(255,255,255,0.2); padding-top: 22px; position: relative; z-index: 4; }
    .tagline { font-style: italic; font-weight: 600; color: #7dd3fc; }
  </style></head><body>
    <div class="grid"></div>
    ${diagonalRibbon}
    <div class="top-bar">
      <span class="tag">${roleTag}</span>
      ${brandLockup}
    </div>
    <div class="hero-wrap">
      <div class="hero-copy">
        <div class="num">${chapterNum}</div>
        <h1>${title}</h1>
        <div class="bullets">${bullets.map((b) => `<div class="bullet">✓ ${b}</div>`).join('')}</div>
      </div>
      <div class="shield-box">${holoShield}</div>
    </div>
    <div class="foot">
      <strong>ESD Control Suite · Plataforma ANSI/ESD S20.20 · ElectroTech Manufactura</strong>
      <span class="tagline">Más innovación. Más soluciones. Más valor para ti.</span>
    </div>
  </body></html>`;
}

export function buildOutroSlideHtml() {
  const brandLockup = renderEsdsLatamLockupHtml({ compact: false });
  const holoShield = renderHoloEsdShieldSvg(250);
  const diagonalRibbon = renderBrandDiagonalRibbonHtml('ESD Control Suite · S20.20');
  return `<!doctype html>
  <html lang="es" style="background:#040D1F;"><head><meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { width: 1920px; height: 1080px; overflow: hidden; margin: 0; padding: 0; background: #040D1F; }
    body {
      width: 1920px; height: 1080px; overflow: hidden; position: relative;
      font-family: 'Segoe UI', system-ui, sans-serif;
      background: radial-gradient(circle at 82% 18%, #0077B6 0%, #0D2B5B 48%, #040D1F 100%);
      color: #fff; display: flex; flex-direction: column; justify-content: space-between; padding: 72px 112px 54px;
    }
    .grid {
      position: absolute; inset: 0; pointer-events: none;
      background-image: linear-gradient(rgba(56,189,248,0.055) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(56,189,248,0.055) 1px, transparent 1px);
      background-size: 64px 64px;
    }
    .top-bar { display: flex; justify-content: space-between; align-items: center; position: relative; z-index: 4; }
    .badge { display: inline-flex; padding: 11px 24px; border-radius: 999px; background: rgba(16,185,129,0.2); border: 1px solid rgba(52,211,153,0.5); color: #a7f3d0; font-size: 19px; font-weight: 800; letter-spacing: 0.6px; }
    .hero-row { display: flex; justify-content: space-between; align-items: center; gap: 40px; position: relative; z-index: 4; }
    h1 { font-size: 64px; font-weight: 900; line-height: 1.07; max-width: 1320px; }
    .sub { font-size: 25px; color: #e2e8f0; margin-top: 18px; max-width: 1240px; line-height: 1.42; }
    .pillars { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 26px; }
    .pillar { display: inline-flex; align-items: center; gap: 9px; padding: 10px 18px; border-radius: 999px; background: rgba(255,255,255,0.1); border: 1px solid rgba(125,211,252,0.4); font-size: 16px; font-weight: 700; color: #e0f2fe; }
    .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin-top: 30px; position: relative; z-index: 4; }
    .m { background: rgba(7,23,48,0.72); border: 1px solid rgba(56,189,248,0.3); border-radius: 18px; padding: 24px; }
    .m-val { font-size: 38px; font-weight: 900; color: #38bdf8; }
    .m-lbl { font-size: 18px; color: #e2e8f0; margin-top: 8px; font-weight: 600; line-height: 1.35; }
    .cta-row { display: flex; align-items: center; gap: 28px; margin-top: 30px; position: relative; z-index: 4; }
    .cta { display: inline-flex; align-items: center; gap: 14px; padding: 20px 36px; border-radius: 16px; background: linear-gradient(90deg, #0093E9, #0284c7); color: #fff; font-size: 24px; font-weight: 900; box-shadow: 0 18px 40px rgba(0,147,233,0.45); border: 1px solid rgba(186,230,253,0.45); }
    .cta-note { font-size: 19px; color: #bae6fd; font-weight: 600; }
    .foot { display: flex; justify-content: space-between; align-items: center; padding-right: 450px; border-top: 1px solid rgba(255,255,255,0.2); padding-top: 20px; font-size: 19px; color: #cbd5e1; position: relative; z-index: 4; }
    .tagline { font-style: italic; font-weight: 700; color: #7dd3fc; font-size: 20px; }
  </style></head><body>
    <div class="grid"></div>
    ${diagonalRibbon}
    <div class="top-bar">
      <span class="badge">✓ PROTECCIÓN ESD CONFIABLE PARA TU PRODUCCIÓN</span>
      ${brandLockup}
    </div>
    <div>
      <div class="hero-row">
        <div>
          <h1>Un defecto invisible merece<br/>un control <span style="color:#38bdf8;">medible, visible y auditable</span>.</h1>
          <p class="sub">Soluciones completas para <strong>prevenir, controlar y monitorear</strong> la descarga electrostática bajo ANSI/ESD S20.20 y proteger cada embarque ante tus clientes más exigentes.</p>
          <div class="pillars">
            <span class="pillar">⚡ Control de Eventos ESD</span>
            <span class="pillar">⏚ Monitoreo de Tierra</span>
            <span class="pillar">💨 Ionizadores</span>
            <span class="pillar">📈 Monitoreo Continuo</span>
            <span class="pillar">🔎 Pruebas y Diagnóstico</span>
          </div>
        </div>
        <div style="flex-shrink:0;">${holoShield}</div>
      </div>

      <div class="metrics">
        <div class="m"><div class="m-val">100%</div><div class="m-lbl">Operación en piso sin papel con foto obligatoria y CAPA IA</div></div>
        <div class="m"><div class="m-val">1 Clic</div><div class="m-lbl">Expediente de auditoría e Historial Diff Rev A → B</div></div>
        <div class="m"><div class="m-val">Minutos</div><div class="m-lbl">Migración masiva desde Excel y etiquetas QR</div></div>
        <div class="m"><div class="m-val">360°</div><div class="m-lbl">AgenteESD ⚡ IA + Radar Comercial + Mesa de Soporte</div></div>
      </div>

      <div class="cta-row">
        <div class="cta">⚡ Agenda tu demostración personalizada · ESD Control Suite</div>
        <div class="cta-note">Respaldo técnico y comercial en México, Rep. Dominicana, Costa Rica y Puerto Rico</div>
      </div>
    </div>
    <div class="foot">
      <strong style="color:#ffffff;">ESD Control Suite · Plataforma Empresarial ANSI/ESD S20.20</strong>
      <span class="tagline">Más innovación. Más soluciones. Más valor para ti.</span>
    </div>
  </body></html>`;
}
