/**
 * ============================================================================
 * ESD Control — Generador de Assets Determinísticos para la Grabación Demo
 * ============================================================================
 * Crea:
 *  - assets/bulk-assets-demo.xlsx  (Excel real para escena de Carga Masiva)
 *  - assets/evidence-ionizer.png   (Fotografía industrial HD simulada para Kiosco)
 *  - HTML de placas cinematográficas HD (Prólogo, Separadores de Capítulo y CTA)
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
    { wch: 28 },
    { wch: 12 },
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
          <div style="font-size:12px;color:#94a3b8;letter-spacing:1.5px;text-transform:uppercase;">Charged Plate Monitor · Balance Offset</div>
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

export function buildIntroSlideHtml() {
  return `<!doctype html>
  <html lang="es"><head><meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1920px; height: 1080px; overflow: hidden;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      background: radial-gradient(circle at 18% 20%, #0f294a 0%, #071324 55%, #030712 100%);
      color: #f8fafc; position: relative;
    }
    .grid {
      position: absolute; inset: 0;
      background-image: linear-gradient(rgba(56,189,248,0.06) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(56,189,248,0.06) 1px, transparent 1px);
      background-size: 64px 64px;
    }
    .stage { position: absolute; inset: 0; padding: 88px 110px; display: flex; flex-direction: column; justify-content: space-between; opacity: 0; transform: translateY(18px); transition: all 0.7s ease; }
    .stage.active { opacity: 1; transform: translateY(0); }
    .pill { display: inline-flex; align-items: center; gap: 10px; padding: 10px 20px; border-radius: 999px; font-size: 18px; font-weight: 700; letter-spacing: 0.6px; }
    .pill-danger { background: rgba(239,68,68,0.16); border: 1px solid rgba(248,113,113,0.45); color: #fecaca; }
    .pill-amber { background: rgba(245,158,11,0.16); border: 1px solid rgba(251,191,36,0.45); color: #fde68a; }
    .pill-brand { background: rgba(14,165,233,0.18); border: 1px solid rgba(56,189,248,0.5); color: #bae6fd; }
    h1 { font-size: 74px; line-height: 1.08; font-weight: 900; letter-spacing: -1.5px; max-width: 1450px; }
    .accent-red { color: #fb7185; }
    .accent-amber { color: #fbbf24; }
    .accent-sky { color: #38bdf8; }
    .subtitle { font-size: 30px; line-height: 1.45; color: #cbd5e1; max-width: 1320px; margin-top: 24px; font-weight: 400; }
    .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; margin-top: 36px; }
    .card { background: rgba(15,23,42,0.78); border: 1px solid rgba(148,163,184,0.22); border-radius: 22px; padding: 30px 32px; backdrop-filter: blur(8px); }
    .card-num { font-size: 50px; font-weight: 900; line-height: 1; }
    .card-title { font-size: 22px; font-weight: 800; margin-top: 14px; color: #f1f5f9; }
    .card-desc { font-size: 18px; color: #94a3b8; margin-top: 8px; line-height: 1.4; }
    .footer { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(148,163,184,0.18); padding-top: 24px; color: #94a3b8; font-size: 18px; }
    .logo { display: flex; align-items: center; gap: 14px; font-size: 26px; font-weight: 900; color: #ffffff; }
    .logo-mark { width: 46px; height: 46px; border-radius: 12px; background: linear-gradient(135deg,#0F4C81,#0284c7); display: grid; place-items: center; font-size: 24px; box-shadow: 0 8px 24px rgba(2,132,199,0.45); }
  </style></head><body>
    <div class="grid"></div>

    <section id="s1" class="stage active">
      <div><span class="pill pill-danger">⚡ CONTROL ELECTROSTÁTICO · ANSI/ESD S20.20</span></div>
      <div>
        <h1>Un defecto invisible debe controlarse con <span class="accent-sky">soluciones medibles y visibles</span>.</h1>
        <p class="subtitle">Una descarga electrostática de apenas <strong style="color:#fda4af;">100 voltios</strong> no se siente al tacto, pero atraviesa tu línea de ensamble y provoca fallas latentes en manos del cliente final.</p>
        <div class="cards">
          <div class="card"><div class="card-num accent-red">100 V</div><div class="card-title">Imperceptible para el operador</div><div class="card-desc">El umbral humano es 3,000 V; sin medición de Rtg, Rpp y balance iónico el riesgo es invisible.</div></div>
          <div class="card"><div class="card-num accent-amber">EPA</div><div class="card-title">Fallas latentes en campo</div><div class="card-desc">Componentes dañados superan el test de fábrica y fallan semanas después con el cliente final.</div></div>
          <div class="card"><div class="card-num accent-sky">S20.20</div><div class="card-title">Control medible y visible</div><div class="card-desc">Verificación de cumplimiento y trazabilidad de calibración auditables en tiempo real.</div></div>
        </div>
      </div>
      <div class="footer"><div class="logo"><div class="logo-mark">⚡</div>ESD Control · ANSI/ESD S20.20</div><span>Presentación Comercial Ejecutiva</span></div>
    </section>

    <section id="s2" class="stage">
      <div><span class="pill pill-amber">⏱️ AUDITORÍA DEL CLIENTE EN 72 HORAS</span></div>
      <div>
        <h1>Defender una auditoría con <span class="accent-amber">papel y Excel</span><br/>es un riesgo operativo inaceptable.</h1>
        <p class="subtitle">Bitácoras incompletas, capturas manuales con retraso y equipos vencidos sin alertas convierten cada auditoría en una crisis de último minuto.</p>
        <div class="cards">
          <div class="card"><div class="card-num accent-amber">Papel</div><div class="card-title">Cero visibilidad en turno</div><div class="card-desc">Las desviaciones se descubren días después, cuando el lote ya fue embarcado.</div></div>
          <div class="card"><div class="card-num accent-red">Excel</div><div class="card-title">Sin trazabilidad forense</div><div class="card-desc">Imposible demostrar quién cambió un límite, cuándo y bajo qué evidencia fotográfica.</div></div>
          <div class="card"><div class="card-num accent-amber">CAPA</div><div class="card-title">Seguimiento desconectado</div><div class="card-desc">Hallazgos abiertos en correos sin verificación técnica de cierre en estación.</div></div>
        </div>
      </div>
      <div class="footer"><div class="logo"><div class="logo-mark">⚡</div>ESD Control · ANSI/ESD S20.20</div><span>Del caos en papel a control blindado</span></div>
    </section>

    <section id="s3" class="stage">
      <div><span class="pill pill-brand">✓ PLATAFORMA CLOUD-NATIVE ANSI/ESD S20.20</span></div>
      <div>
        <h1><span class="accent-sky">ESD Control:</span> cumplimiento en vivo<br/>del piso de planta a la dirección.</h1>
        <p class="subtitle">Cuatro frentes conectados en una sola plataforma empresarial para operar sin papel, responder auditorías en minutos y escalar múltiples sedes.</p>
        <div class="cards" style="grid-template-columns: repeat(4, 1fr); gap: 20px;">
          <div class="card"><div class="card-num accent-sky" style="font-size:36px;">01</div><div class="card-title">Operación en Piso</div><div class="card-desc">Kiosco QR sin papel, foto obligatoria y contención inmediata.</div></div>
          <div class="card"><div class="card-num accent-sky" style="font-size:36px;">02</div><div class="card-title">Calidad + AgenteESD ⚡</div><div class="card-desc">Datos vivos, SOPs + S20.20 e Historial Diff Rev A → Rev B.</div></div>
          <div class="card"><div class="card-num accent-sky" style="font-size:36px;">03</div><div class="card-title">Escala Multi-Planta</div><div class="card-desc">Estructura multinivel, Excel masivo, QR en lote y calendario.</div></div>
          <div class="card"><div class="card-num accent-sky" style="font-size:36px;">04</div><div class="card-title">Comercial y Soporte</div><div class="card-desc">Radar de oportunidades IA, pedidos trazables y SLA en 1 clic.</div></div>
        </div>
      </div>
      <div class="footer"><div class="logo"><div class="logo-mark">⚡</div>ESD Control · ANSI/ESD S20.20</div><span>Planta Demo: ElectroTech Manufactura</span></div>
    </section>

    <script>
      window.showStage = function(id) {
        document.querySelectorAll('.stage').forEach(el => el.classList.remove('active'));
        const target = document.getElementById(id);
        if (target) target.classList.add('active');
      };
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
    h1 { font-size: 68px; font-weight: 900; line-height: 1.1; max-width: 1480px; }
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
    <div class="foot"><strong>ESD Control · Plataforma ANSI/ESD S20.20</strong><span>ElectroTech Manufactura</span></div>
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
    h1 { font-size: 74px; font-weight: 900; line-height: 1.08; max-width: 1480px; }
    .sub { font-size: 30px; color: #cbd5e1; margin-top: 24px; max-width: 1320px; line-height: 1.45; }
    .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px; margin-top: 48px; }
    .m { background: rgba(15,23,42,0.68); border: 1px solid rgba(148,163,184,0.25); border-radius: 20px; padding: 28px; }
    .m-val { font-size: 40px; font-weight: 900; color: #38bdf8; }
    .m-lbl { font-size: 19px; color: #e2e8f0; margin-top: 10px; font-weight: 600; }
    .cta { display: inline-flex; align-items: center; gap: 14px; margin-top: 44px; padding: 22px 38px; border-radius: 16px; background: #0284c7; color: #fff; font-size: 26px; font-weight: 900; box-shadow: 0 18px 40px rgba(2,132,199,0.45); }
    .foot { display: flex; justify-content: space-between; border-top: 1px solid rgba(255,255,255,0.18); padding-top: 24px; font-size: 20px; color: #94a3b8; }
  </style></head><body>
    <div><span class="badge">✓ LISTO PARA IMPLEMENTAR EN TU PLANTA</span></div>
    <div>
      <h1>Blindaje ESD real.<br/>De tu piso de planta a tu auditoría.</h1>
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
