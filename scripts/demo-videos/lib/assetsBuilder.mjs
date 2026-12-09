/**
 * ============================================================================
 * ESD Control — Generador de Assets Determinísticos y Escenas SVG Animadas (v4)
 * ============================================================================
 * Crea:
 *  - assets/bulk-assets-demo.xlsx  (Excel real para escena de Carga Masiva)
 *  - assets/evidence-ionizer.png   (Fotografía industrial HD simulada para Kiosco)
 *  - Escenas animadas SVG/CSS de alto impacto para el Prólogo (s1, s2, s3)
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
        <span>VERIFICADO EN KIOSCO ESD CONTROL</span>
      </div>
    </div>
  </body></html>`);
  await page.screenshot({ path: imgPath, type: 'png' });
  await page.close();
  return imgPath;
}

/**
 * Prólogo Animado v4 (SVG/CSS Cinematográfico 1920x1080):
 *  - s1: Línea SMT animada con descarga electrostática invisible (100 V) sobre microchip,
 *        cruce falso por TEST PASS y viaje hacia falla latente en cliente final.
 *  - s2: Reloj en cuenta regresiva 72:00 hrs para auditoría ANSI/ESD S20.20, carpetas físicas
 *        desordenadas, Excel con celdas rojas y firmas faltantes en riesgo de contrato.
 *  - s3: Transformación fluida del caos en papel hacia interfaz digital ordenada ESD Control.
 */
export function buildIntroSlideHtml() {
  return `<!doctype html>
  <html lang="es"><head><meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1920px; height: 1080px; overflow: hidden;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      background: radial-gradient(circle at 18% 18%, #0f2c52 0%, #071426 54%, #030712 100%);
      color: #f8fafc; position: relative;
    }
    .grid {
      position: absolute; inset: 0;
      background-image: linear-gradient(rgba(56,189,248,0.055) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(56,189,248,0.055) 1px, transparent 1px);
      background-size: 64px 64px;
    }
    .glow-orb {
      position: absolute; width: 640px; height: 640px; border-radius: 999px;
      filter: blur(110px); opacity: 0.25; pointer-events: none;
    }
    .orb-1 { top: -180px; right: -120px; background: #0284c7; }
    .orb-2 { bottom: -220px; left: -120px; background: #1d4ed8; }

    .stage {
      position: absolute; inset: 0; padding: 66px 96px 56px;
      display: flex; flex-direction: column; justify-content: space-between;
      opacity: 0; transform: scale(0.985) translateY(14px);
      transition: opacity 0.75s cubic-bezier(.22,1,.36,1), transform 0.75s cubic-bezier(.22,1,.36,1);
      pointer-events: none;
    }
    .stage.active { opacity: 1; transform: scale(1) translateY(0); pointer-events: auto; }

    .pill {
      display: inline-flex; align-items: center; gap: 10px;
      padding: 9px 20px; border-radius: 999px; font-size: 16px; font-weight: 800; letter-spacing: 0.8px;
    }
    .pill-danger { background: rgba(239,68,68,0.16); border: 1px solid rgba(248,113,113,0.45); color: #fecaca; }
    .pill-amber  { background: rgba(245,158,11,0.16); border: 1px solid rgba(251,191,36,0.48); color: #fde68a; }
    .pill-brand  { background: rgba(14,165,233,0.18); border: 1px solid rgba(56,189,248,0.52); color: #bae6fd; }

    h1 { font-size: 60px; line-height: 1.08; font-weight: 900; letter-spacing: -1.3px; max-width: 1580px; margin-top: 16px; }
    .subtitle { font-size: 24px; line-height: 1.42; color: #cbd5e1; max-width: 1460px; margin-top: 14px; }
    .accent-red { color: #fb7185; }
    .accent-amber { color: #fbbf24; }
    .accent-sky { color: #38bdf8; }
    .accent-green { color: #34d399; }

    .scene-canvas {
      flex: 1; margin: 26px 0 22px; border-radius: 26px;
      background: linear-gradient(180deg, rgba(15,23,42,0.82) 0%, rgba(2,6,23,0.9) 100%);
      border: 1px solid rgba(148,163,184,0.22);
      box-shadow: 0 24px 60px rgba(0,0,0,0.45);
      position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center;
    }

    .footer {
      display: flex; justify-content: space-between; align-items: center;
      border-top: 1px solid rgba(148,163,184,0.18); padding-top: 18px; color: #94a3b8; font-size: 17px;
    }
    .logo { display: flex; align-items: center; gap: 12px; font-size: 23px; font-weight: 900; color: #ffffff; }
    .logo-mark {
      width: 40px; height: 40px; border-radius: 10px;
      background: linear-gradient(135deg,#0F4C81,#0284c7);
      display: grid; place-items: center; font-size: 21px;
      box-shadow: 0 8px 24px rgba(2,132,199,0.45);
    }

    /* ── ANIMACIONES ESCENA 1: LÍNEA SMT + ARCO 100V + FALLA LATENTE ── */
    @keyframes beltMove { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -48; } }
    @keyframes sparkFlash {
      0%, 100% { opacity: 0.15; filter: drop-shadow(0 0 2px #38bdf8); }
      20%, 26% { opacity: 1; filter: drop-shadow(0 0 18px #38bdf8); }
      23% { opacity: 0.35; }
      55% { opacity: 0.08; }
      72%, 76% { opacity: 0.95; filter: drop-shadow(0 0 22px #fb7185); }
    }
    @keyframes pulseRing {
      0% { transform: scale(0.7); opacity: 0.85; }
      100% { transform: scale(1.9); opacity: 0; }
    }
    @keyframes pulseRed {
      0%, 100% { opacity: 0.85; transform: scale(1); }
      50% { opacity: 1; transform: scale(1.04); }
    }
    @keyframes floatBoard {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-5px); }
    }
    .belt-dashes { animation: beltMove 1.1s linear infinite; }
    .spark-arc { animation: sparkFlash 2.2s ease-in-out infinite; }
    .ring-pulse { transform-box: fill-box; transform-origin: center; animation: pulseRing 2s ease-out infinite; }
    .latent-badge { transform-box: fill-box; transform-origin: center; animation: pulseRed 1.8s ease-in-out infinite; }
    .pcb-float { animation: floatBoard 3s ease-in-out infinite; }

    /* ── ANIMACIONES ESCENA 2: CAOS AUDITORÍA 72H + EXCEL EN ROJO ── */
    @keyframes cellBlink {
      0%, 100% { fill: rgba(239,68,68,0.22); stroke: #ef4444; }
      50% { fill: rgba(239,68,68,0.52); stroke: #fda4af; }
    }
    @keyframes paperTilt {
      0%, 100% { transform: rotate(-4deg) translateY(0px); }
      50% { transform: rotate(-2deg) translateY(-6px); }
    }
    @keyframes stampPulse {
      0%, 100% { opacity: 0.88; transform: rotate(-7deg) scale(1); }
      50% { opacity: 1; transform: rotate(-7deg) scale(1.05); }
    }
    .excel-err { animation: cellBlink 1.5s ease-in-out infinite; }
    .paper-chaos { transform-box: fill-box; transform-origin: center; animation: paperTilt 3.4s ease-in-out infinite; }
    .risk-stamp { transform-box: fill-box; transform-origin: center; animation: stampPulse 1.7s ease-in-out infinite; }

    /* ── ANIMACIONES ESCENA 3: TRANSFORMACIÓN CAOS → PLATAFORMA ESD CONTROL ── */
    @keyframes flowGlow {
      from { stroke-dashoffset: 60; }
      to { stroke-dashoffset: 0; }
    }
    @keyframes cardRise {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-4px); }
    }
    .energy-flow { stroke-dasharray: 12 8; animation: flowGlow 1.1s linear infinite; }
    .ui-card-float { animation: cardRise 3.2s ease-in-out infinite; }
  </style></head><body>
    <div class="grid"></div>
    <div class="glow-orb orb-1"></div>
    <div class="glow-orb orb-2"></div>

    <!-- ══════════════════ ESCENA 1: EL DEFECTO INVISIBLE EN LÍNEA SMT ══════════════════ -->
    <section id="s1" class="stage active">
      <div>
        <span class="pill pill-danger">⚡ RIESGO INVISIBLE EN ÁREAS PROTEGIDAS ESD (EPA)</span>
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

          <!-- Banda transportadora SMT -->
          <rect x="60" y="330" width="1600" height="44" rx="22" fill="#0f172a" stroke="#334155" stroke-width="2.5"/>
          <line x1="95" y1="352" x2="1625" y2="352" stroke="#38bdf8" stroke-width="4" stroke-dasharray="16 16" class="belt-dashes" opacity="0.65"/>

          <!-- Estación 1: Ensamble SMT + Descarga Invisible 100 V -->
          <g transform="translate(115, 68)">
            <rect x="0" y="0" width="430" height="236" rx="20" fill="rgba(15,23,42,0.88)" stroke="rgba(56,189,248,0.45)" stroke-width="2"/>
            <text x="24" y="36" fill="#7dd3fc" font-size="15" font-weight="800" letter-spacing="1.4">01 · LÍNEA DE ENSAMBLE SMT</text>
            <!-- PCB + Microchip -->
            <g transform="translate(88, 126)">
              <g class="pcb-float">
                <rect x="0" y="0" width="254" height="84" rx="10" fill="url(#pcbGrad)" stroke="#34d399" stroke-width="2"/>
                <line x1="20" y1="42" x2="86" y2="42" stroke="#6ee7b7" stroke-width="2" opacity="0.65"/>
                <line x1="168" y1="42" x2="234" y2="42" stroke="#6ee7b7" stroke-width="2" opacity="0.65"/>
                <rect x="92" y="14" width="70" height="56" rx="8" fill="#0f172a" stroke="#94a3b8" stroke-width="2"/>
                <text x="127" y="47" fill="#e2e8f0" font-size="13" font-weight="800" text-anchor="middle">MCU IC</text>
                <!-- Anillo de daño en microchip -->
                <circle cx="127" cy="42" r="24" fill="none" stroke="#fb7185" stroke-width="3" class="ring-pulse"/>
              </g>
            </g>
            <!-- Arco eléctrico 100 V -->
            <g class="spark-arc">
              <path d="M215 50 L200 84 L224 88 L206 124 L232 128 L215 162" fill="none" stroke="url(#sparkGrad)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
              <rect x="248" y="60" width="154" height="44" rx="12" fill="rgba(239,68,68,0.22)" stroke="#fb7185" stroke-width="2"/>
              <text x="325" y="88" fill="#fecaca" font-size="20" font-weight="900" text-anchor="middle">⚡ 100 V ESD</text>
            </g>
            <text x="24" y="220" fill="#94a3b8" font-size="14" font-weight="600">Umbral humano: 3,000 V · Operador NO la percibe</text>
          </g>

          <!-- Flecha 1 -> 2 -->
          <path d="M565 186 L640 186" stroke="#38bdf8" stroke-width="4" stroke-dasharray="8 6" class="energy-flow"/>
          <polygon points="642,178 658,186 642,194" fill="#38bdf8"/>

          <!-- Estación 2: Prueba Eléctrica Final (Engañoso PASS) -->
          <g transform="translate(668, 68)">
            <rect x="0" y="0" width="400" height="236" rx="20" fill="rgba(15,23,42,0.88)" stroke="rgba(52,211,153,0.45)" stroke-width="2"/>
            <text x="24" y="36" fill="#6ee7b7" font-size="15" font-weight="800" letter-spacing="1.4">02 · TEST ELÉCTRICO EN FÁBRICA</text>
            <rect x="64" y="68" width="272" height="92" rx="16" fill="rgba(16,185,129,0.16)" stroke="#34d399" stroke-width="2.5"/>
            <text x="200" y="114" fill="#34d399" font-size="34" font-weight="900" text-anchor="middle">✓ PASS</text>
            <text x="200" y="142" fill="#a7f3d0" font-size="15" font-weight="700" text-anchor="middle">Daño parcial oculto en compuerta</text>
            <text x="24" y="196" fill="#cbd5e1" font-size="15" font-weight="600">• La tarjeta sale de fábrica aparentemente sana</text>
            <text x="24" y="220" fill="#fbbf24" font-size="14" font-weight="700">• Sin control medible de Rtg / Rpp / ionización</text>
          </g>

          <!-- Flecha 2 -> 3 -->
          <path d="M1088 186 L1162 186" stroke="#fb7185" stroke-width="4" stroke-dasharray="8 6" class="energy-flow"/>
          <polygon points="1164,178 1180,186 1164,194" fill="#fb7185"/>

          <!-- Estación 3: Cliente Final -> Falla Latente -->
          <g transform="translate(1190, 68)">
            <rect x="0" y="0" width="420" height="236" rx="20" fill="rgba(69,10,10,0.68)" stroke="#f87171" stroke-width="2.5"/>
            <text x="24" y="36" fill="#fda4af" font-size="15" font-weight="800" letter-spacing="1.4">03 · CLIENTE FINAL (EN CAMPO)</text>
            <g class="latent-badge">
              <rect x="42" y="66" width="336" height="94" rx="16" fill="rgba(239,68,68,0.28)" stroke="#fb7185" stroke-width="2.5"/>
              <text x="210" y="110" fill="#fecaca" font-size="30" font-weight="900" text-anchor="middle">⚠ FALLA LATENTE</text>
              <text x="210" y="140" fill="#fda4af" font-size="16" font-weight="700" text-anchor="middle">Devoluciones · RMA · Penalización Tier-1</text>
            </g>
            <text x="24" y="196" fill="#fecdd3" font-size="15" font-weight="600">• Falla semanas después ya instalada</text>
            <text x="24" y="220" fill="#fde68a" font-size="14" font-weight="700">• Riesgo directo a tu contrato y reputación</text>
          </g>

          <!-- Banda inferior de métricas normativas -->
          <g transform="translate(96, 404)">
            <rect x="0" y="0" width="1528" height="62" rx="14" fill="rgba(15,76,129,0.28)" stroke="rgba(56,189,248,0.35)" stroke-width="1.5"/>
            <text x="32" y="37" fill="#bae6fd" font-size="18" font-weight="700">Norma ANSI/ESD S20.20 · Variables medibles críticas:</text>
            <text x="615" y="37" fill="#38bdf8" font-size="18" font-weight="800">Rtg (Resistencia a Tierra)   ·   Rpp (Punto a Punto)   ·   Balance de Ionización (±35 V)   ·   Calibración Trazable</text>
          </g>
        </svg>
      </div>

      <div class="footer">
        <div class="logo"><div class="logo-mark">⚡</div>ESD Control · Plataforma ANSI/ESD S20.20</div>
        <span>Presentación Comercial Ejecutiva · ElectroTech Manufactura</span>
      </div>
    </section>

    <!-- ══════════════════ ESCENA 2: CAOS EN AUDITORÍA (72:00 HRS + PAPEL + EXCEL) ══════════════════ -->
    <section id="s2" class="stage">
      <div>
        <span class="pill pill-amber">⏱️ AVISO DE AUDITORÍA DEL CLIENTE · 72 HORAS</span>
        <h1>Defender una auditoría con <span class="accent-amber">papel y Excel</span><br/>convierte la operación en una crisis.</h1>
        <p class="subtitle">Bitácoras incompletas, celdas sin trazabilidad y equipos vencidos sin alertas ponen en riesgo tu certificación ANSI/ESD S20.20 y tus contratos estratégicos.</p>
      </div>

      <div class="scene-canvas">
        <svg viewBox="0 0 1720 500" width="1720" height="500" xmlns="http://www.w3.org/2000/svg">
          <!-- Reloj en cuenta regresiva 72:00 hrs -->
          <g transform="translate(80, 56)">
            <rect x="0" y="0" width="460" height="176" rx="22" fill="rgba(69,10,10,0.72)" stroke="#ef4444" stroke-width="2.5"/>
            <text x="28" y="38" fill="#fca5a5" font-size="15" font-weight="800" letter-spacing="1.8">AUDITORÍA ANSI/ESD S20.20 EN:</text>
            <text id="countdown-clock" x="230" y="118" fill="#fb7185" font-family="Consolas,monospace" font-size="68" font-weight="900" text-anchor="middle">71:59:42</text>
            <text x="230" y="152" fill="#fde68a" font-size="16" font-weight="700" text-anchor="middle">Revisión sorpresa de cliente automotriz Tier-1</text>
          </g>

          <!-- Carpetas físicas desordenadas -->
          <g transform="translate(96, 268)">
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

          <!-- Hoja de Excel rota con celdas en rojo -->
          <g transform="translate(600, 48)">
            <rect x="0" y="0" width="1040" height="398" rx="22" fill="#0f172a" stroke="#475569" stroke-width="2"/>
            <rect x="0" y="0" width="1040" height="48" rx="22" fill="#1e293b"/>
            <text x="28" y="31" fill="#e2e8f0" font-size="17" font-weight="800">📊 Control_ESD_Planta_FINAL_v9_REVISADO.xlsx  —  Sin control de versiones</text>

            <!-- Encabezados tabla -->
            <g transform="translate(24, 68)" font-size="15" font-weight="800" fill="#94a3b8">
              <text x="16" y="24">ESTACIÓN</text><text x="200" y="24">LECTURA</text><text x="410" y="24">ESTADO</text><text x="615" y="24">TRAZABILIDAD / EVIDENCIA</text>
            </g>
            <!-- Fila 1 -->
            <g transform="translate(24, 108)">
              <rect x="0" y="0" width="992" height="58" rx="10" fill="rgba(30,41,59,0.75)" stroke="#334155"/>
              <text x="16" y="35" fill="#e2e8f0" font-size="17" font-weight="700">ESD-0003 Ionizador</text>
              <rect x="190" y="10" width="185" height="38" rx="8" class="excel-err" stroke-width="2"/>
              <text x="282" y="35" fill="#fecaca" font-size="17" font-weight="900" text-anchor="middle">+58 V (FALLA)</text>
              <text x="410" y="35" fill="#fb7185" font-size="16" font-weight="800">SIN CONTENCIÓN</text>
              <text x="615" y="35" fill="#fda4af" font-size="16" font-weight="700">¿Quién modificó el límite? #SIN_REGISTRO</text>
            </g>
            <!-- Fila 2 -->
            <g transform="translate(24, 180)">
              <rect x="0" y="0" width="992" height="58" rx="10" fill="rgba(30,41,59,0.75)" stroke="#334155"/>
              <text x="16" y="35" fill="#e2e8f0" font-size="17" font-weight="700">ESD-0002 Tapete SMT</text>
              <text x="200" y="35" fill="#fde68a" font-size="17" font-weight="700">9.2×10^8 Ω</text>
              <rect x="400" y="10" width="180" height="38" rx="8" fill="rgba(245,158,11,0.22)" stroke="#f59e0b" stroke-width="2"/>
              <text x="490" y="35" fill="#fde68a" font-size="16" font-weight="900" text-anchor="middle">VENCIDO 14d</text>
              <text x="615" y="35" fill="#cbd5e1" font-size="16">Nadie recibió alerta previa al vencimiento</text>
            </g>
            <!-- Fila 3 -->
            <g transform="translate(24, 252)">
              <rect x="0" y="0" width="992" height="58" rx="10" fill="rgba(30,41,59,0.75)" stroke="#334155"/>
              <text x="16" y="35" fill="#e2e8f0" font-size="17" font-weight="700">ESD-0005 Pulsera T3</text>
              <rect x="190" y="10" width="185" height="38" rx="8" class="excel-err" stroke-width="2"/>
              <text x="282" y="35" fill="#fecaca" font-size="17" font-weight="900" text-anchor="middle">#REF! ERROR</text>
              <text x="410" y="35" fill="#fb7185" font-size="16" font-weight="800">SIN FIRMA</text>
              <text x="615" y="35" fill="#fda4af" font-size="16">Hoja extraviada en cambio de turno</text>
            </g>

            <!-- Sello de riesgo de contrato -->
            <g transform="translate(650, 322)">
              <g class="risk-stamp">
                <rect x="0" y="0" width="350" height="60" rx="12" fill="rgba(185,28,28,0.92)" stroke="#fecaca" stroke-width="3"/>
                <text x="175" y="38" fill="#ffffff" font-size="22" font-weight="900" text-anchor="middle">⚠ CONTRATO EN RIESGO</text>
              </g>
            </g>
          </g>
        </svg>
      </div>

      <div class="footer">
        <div class="logo"><div class="logo-mark">⚡</div>ESD Control · Plataforma ANSI/ESD S20.20</div>
        <span>Sin control medible y trazable, cada auditoría es una vulnerabilidad</span>
      </div>
    </section>

    <!-- ══════════════════ ESCENA 3: PUENTE VISUAL → ESD CONTROL EN ACCIÓN ══════════════════ -->
    <section id="s3" class="stage">
      <div>
        <span class="pill pill-brand">✓ AQUÍ CAMBIA LA HISTORIA · ESD CONTROL EN ACCIÓN</span>
        <h1>Del caos en papel a <span class="accent-sky">control medible, visible y auditable</span> en tiempo real.</h1>
        <p class="subtitle">Observa cómo una sola plataforma en la nube conecta el piso de producción, la ingeniería de calidad, la escalabilidad multi-planta y el respaldo comercial y de soporte.</p>
      </div>

      <div class="scene-canvas">
        <svg viewBox="0 0 1720 500" width="1720" height="500" xmlns="http://www.w3.org/2000/svg">
          <!-- Izquierda: Caos antiguo desvaneciéndose -->
          <g transform="translate(76, 118)" opacity="0.52">
            <rect x="0" y="0" width="290" height="260" rx="20" fill="rgba(30,41,59,0.75)" stroke="#64748b" stroke-dasharray="6 6" stroke-width="2"/>
            <text x="145" y="46" fill="#94a3b8" font-size="16" font-weight="800" text-anchor="middle">OPERACIÓN ANTERIOR</text>
            <text x="36" y="102" fill="#fca5a5" font-size="18" font-weight="700">✗ Bitácoras en papel</text>
            <text x="36" y="144" fill="#fca5a5" font-size="18" font-weight="700">✗ Excel sin versiones</text>
            <text x="36" y="186" fill="#fca5a5" font-size="18" font-weight="700">✗ Desviaciones tardías</text>
            <text x="36" y="228" fill="#fca5a5" font-size="18" font-weight="700">✗ Estrés en auditorías</text>
          </g>

          <!-- Flujo de transformación digital -->
          <path d="M385 248 L505 248" stroke="#38bdf8" stroke-width="5" class="energy-flow"/>
          <polygon points="505,238 525,248 505,258" fill="#38bdf8"/>

          <!-- Derecha: Plataforma ESD Control ordenada (4 frentes vivos) -->
          <g transform="translate(544, 42)">
            <rect x="0" y="0" width="1100" height="414" rx="24" fill="rgba(15,23,42,0.92)" stroke="#0284c7" stroke-width="2.5"/>
            <rect x="0" y="0" width="1100" height="58" rx="24" fill="linear-gradient(90deg,#0F4C81,#0284c7)" opacity="0.28"/>
            <text x="32" y="37" fill="#38bdf8" font-size="20" font-weight="900">⚡ ESD CONTROL · PLATAFORMA EMPRESARIAL ANSI/ESD S20.20</text>
            <rect x="860" y="14" width="212" height="32" rx="999" fill="rgba(16,185,129,0.22)" stroke="#34d399"/>
            <text x="966" y="35" fill="#6ee7b7" font-size="14" font-weight="800" text-anchor="middle">● EN VIVO · 100% REAL</text>

            <g transform="translate(32, 82)">
              <g class="ui-card-float">
                <rect x="0" y="0" width="504" height="142" rx="16" fill="rgba(15,76,129,0.34)" stroke="rgba(56,189,248,0.45)"/>
                <text x="24" y="38" fill="#38bdf8" font-size="15" font-weight="900">01 · OPERACIÓN EN PISO (KIOSCO)</text>
                <text x="24" y="72" fill="#ffffff" font-size="22" font-weight="800">Cumple, Por Vencer y Falla en segundos</text>
                <text x="24" y="106" fill="#cbd5e1" font-size="16">Acceso ID+PIN, Rtg/Rpp en vivo, foto obligatoria y CAPA.</text>
              </g>
            </g>

            <g transform="translate(564, 82)">
              <g class="ui-card-float">
                <rect x="0" y="0" width="504" height="142" rx="16" fill="rgba(15,76,129,0.34)" stroke="rgba(56,189,248,0.45)"/>
                <text x="24" y="38" fill="#fbbf24" font-size="15" font-weight="900">02 · CALIDAD, AGENTEESD ⚡ E HISTORIAL DIFF</text>
                <text x="24" y="72" fill="#ffffff" font-size="22" font-weight="800">Datos vivos + SOPs + Trazabilidad Forense</text>
                <text x="24" y="106" fill="#cbd5e1" font-size="16">Respuestas normativas por capas y Diff Rev A → Rev B.</text>
              </g>
            </g>

            <g transform="translate(32, 244)">
              <g class="ui-card-float">
                <rect x="0" y="0" width="504" height="142" rx="16" fill="rgba(15,76,129,0.34)" stroke="rgba(56,189,248,0.45)"/>
                <text x="24" y="38" fill="#34d399" font-size="15" font-weight="900">03 · ESCALABILIDAD MULTI-PLANTA</text>
                <text x="24" y="72" fill="#ffffff" font-size="22" font-weight="800">Excel masivo, QR en lote y calendario</text>
                <text x="24" y="106" fill="#cbd5e1" font-size="16">De 2 a 10 niveles de planta y turnos únicos por sede.</text>
              </g>
            </g>

            <g transform="translate(564, 244)">
              <g class="ui-card-float">
                <rect x="0" y="0" width="504" height="142" rx="16" fill="rgba(15,76,129,0.34)" stroke="rgba(56,189,248,0.45)"/>
                <text x="24" y="38" fill="#a78bfa" font-size="15" font-weight="900">04 · COMERCIAL, RADAR IA Y SOPORTE</text>
                <text x="24" y="72" fill="#ffffff" font-size="22" font-weight="800">Señales Zero-PII, pedidos y SLA en 1 clic</text>
                <text x="24" y="106" fill="#cbd5e1" font-size="16">Trazabilidad comercial y respaldo técnico continuo.</text>
              </g>
            </g>
          </g>
        </svg>
      </div>

      <div class="footer">
        <div class="logo"><div class="logo-mark">⚡</div>ESD Control · Plataforma ANSI/ESD S20.20</div>
        <span>A continuación: recorrido 100% real en vivo sobre Planta Guadalajara</span>
      </div>
    </section>

    <script>
      window.showStage = function(id) {
        document.querySelectorAll('.stage').forEach(el => el.classList.remove('active'));
        const target = document.getElementById(id);
        if (target) target.classList.add('active');
      };
      // Animar reloj de cuenta regresiva en vivo en Escena 2
      let secs = 71 * 3600 + 59 * 60 + 58;
      setInterval(() => {
        secs = Math.max(0, secs - 1);
        const h = String(Math.floor(secs / 3600)).padStart(2, '0');
        const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
        const s = String(secs % 60).padStart(2, '0');
        const el = document.getElementById('countdown-clock');
        if (el) el.textContent = h + ':' + m + ':' + s;
      }, 1000);
    </script>
  </body></html>`;
}

export function buildChapterBannerHtml({ chapterNum, title, roleTag, bullets }) {
  return `<!doctype html>
  <html lang="es"><head><meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1920px; height: 1080px; overflow: hidden;
      font-family: 'Segoe UI', system-ui, sans-serif;
      background: linear-gradient(135deg, #0b1f3a 0%, #0f4c81 55%, #071324 100%);
      color: #fff; display: flex; flex-direction: column; justify-content: space-between; padding: 96px 120px;
    }
    .tag { display: inline-flex; padding: 10px 22px; border-radius: 999px; background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.28); font-size: 20px; font-weight: 700; letter-spacing: 0.8px; }
    .num { font-size: 26px; font-weight: 800; color: #7dd3fc; letter-spacing: 3px; text-transform: uppercase; margin-bottom: 18px; }
    h1 { font-size: 66px; font-weight: 900; line-height: 1.1; max-width: 1480px; }
    .bullets { display: flex; gap: 22px; margin-top: 42px; flex-wrap: wrap; }
    .bullet { background: rgba(15,23,42,0.45); border: 1px solid rgba(125,211,252,0.35); border-radius: 16px; padding: 18px 26px; font-size: 22px; font-weight: 600; color: #e0f2fe; }
    .foot { display: flex; justify-content: space-between; font-size: 20px; color: #bae6fd; border-top: 1px solid rgba(255,255,255,0.18); padding-top: 24px; }
  </style></head><body>
    <div><span class="tag">${roleTag}</span></div>
    <div>
      <div class="num">${chapterNum}</div>
      <h1>${title}</h1>
      <div class="bullets">${bullets.map((b) => `<div class="bullet">✓ ${b}</div>`).join('')}</div>
    </div>
    <div class="foot"><strong>ESD Control · Plataforma ANSI/ESD S20.20</strong><span>ElectroTech Manufactura · Planta Guadalajara</span></div>
  </body></html>`;
}

export function buildOutroSlideHtml() {
  return `<!doctype html>
  <html lang="es"><head><meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1920px; height: 1080px; overflow: hidden;
      font-family: 'Segoe UI', system-ui, sans-serif;
      background: radial-gradient(circle at 80% 20%, #0F4C81 0%, #091c36 55%, #030712 100%);
      color: #fff; display: flex; flex-direction: column; justify-content: space-between; padding: 96px 120px;
    }
    .badge { display: inline-flex; padding: 10px 22px; border-radius: 999px; background: rgba(16,185,129,0.18); border: 1px solid rgba(52,211,153,0.45); color: #a7f3d0; font-size: 20px; font-weight: 800; }
    h1 { font-size: 70px; font-weight: 900; line-height: 1.08; max-width: 1520px; }
    .sub { font-size: 28px; color: #cbd5e1; margin-top: 22px; max-width: 1360px; line-height: 1.45; }
    .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px; margin-top: 44px; }
    .m { background: rgba(15,23,42,0.68); border: 1px solid rgba(148,163,184,0.25); border-radius: 20px; padding: 28px; }
    .m-val { font-size: 40px; font-weight: 900; color: #38bdf8; }
    .m-lbl { font-size: 19px; color: #e2e8f0; margin-top: 10px; font-weight: 600; }
    .cta { display: inline-flex; align-items: center; gap: 14px; margin-top: 42px; padding: 22px 38px; border-radius: 16px; background: #0284c7; color: #fff; font-size: 26px; font-weight: 900; box-shadow: 0 18px 40px rgba(2,132,199,0.45); }
    .foot { display: flex; justify-content: space-between; border-top: 1px solid rgba(255,255,255,0.18); padding-top: 24px; font-size: 20px; color: #94a3b8; }
  </style></head><body>
    <div><span class="badge">✓ SOLUCIONES MEDIBLES, VISIBLES Y AUDITABLES</span></div>
    <div>
      <h1>Un defecto invisible merece<br/>un control de clase mundial.</h1>
      <p class="sub">Elimina el papel, acelera tus auditorías ANSI/ESD S20.20 y protege cada embarque ante tus clientes más exigentes.</p>
      <div class="metrics">
        <div class="m"><div class="m-val">100%</div><div class="m-lbl">Operación en piso sin papel con foto obligatoria</div></div>
        <div class="m"><div class="m-val">1 Clic</div><div class="m-lbl">Expediente de auditoría e Historial Diff Rev A → B</div></div>
        <div class="m"><div class="m-val">Minutos</div><div class="m-lbl">Migración masiva desde Excel y etiquetas QR</div></div>
        <div class="m"><div class="m-val">360°</div><div class="m-lbl">AgenteESD ⚡ IA + Radar Comercial + Mesa de Soporte</div></div>
      </div>
      <div class="cta">⚡ Agenda tu demostración personalizada · ESD Control</div>
    </div>
    <div class="foot"><strong style="color:#fff;">ESD Control · Plataforma Empresarial ANSI/ESD S20.20</strong><span>esdcontrol.io</span></div>
  </body></html>`;
}
