/**
 * ============================================================================
 * ESD Control — Orquestador Maestro de Producción de Video HD 1080p
 * ============================================================================
 * Uso:
 *   node run-demo-production.mjs --chapter=all
 *   node run-demo-production.mjs --chapter=cap01
 *   node run-demo-production.mjs --assemble-only
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { generateSceneAudio } from './lib/ttsGenerator.mjs';
import { ensureBulkExcelAsset, ensureEvidencePhotoAsset } from './lib/assetsBuilder.mjs';
import { API_BASE, APP_URL, StageDirector, launchDemoBrowser } from './lib/stageDirector.mjs';
import { assembleChapterVideo, assembleMasterMovie } from './lib/videoAssembler.mjs';

import { recordChapter00 } from './chapters/cap00-intro.mjs';
import { recordChapter01 } from './chapters/cap01-piso-kiosco.mjs';
import { recordChapter02 } from './chapters/cap02-calidad-rayito.mjs';
import { recordChapter03 } from './chapters/cap03-escala-admin.mjs';
import { recordChapter04 } from './chapters/cap04-comercial-soporte.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const STORYBOARD_PATH = path.join(__dirname, 'config', 'storyboard.json');
const VOICES_PATH = path.join(__dirname, 'config', 'voices.json');
const ASSETS_DIR = path.join(__dirname, 'assets');
const TMP_DIR = path.join(__dirname, '.tmp');
const AUDIO_CACHE_DIR = path.join(TMP_DIR, 'audio');
const RAW_VIDEO_DIR = path.join(TMP_DIR, 'raw-video');
const TIMELINE_DIR = path.join(TMP_DIR, 'timelines');
const OUTPUT_DIR = path.join(__dirname, 'output');
const CHAPTERS_OUT_DIR = path.join(OUTPUT_DIR, 'chapters');

const CHAPTER_HANDLERS = {
  cap00: recordChapter00,
  cap01: recordChapter01,
  cap02: recordChapter02,
  cap03: recordChapter03,
  cap04: recordChapter04,
};

function parseArgs() {
  const args = process.argv.slice(2);
  let chapter = 'all';
  let assembleOnly = false;
  let dryRun = false;
  for (const a of args) {
    if (a.startsWith('--chapter=')) chapter = a.split('=')[1].trim();
    if (a === '--assemble-only') assembleOnly = true;
    if (a === '--dry-run') dryRun = true;
  }
  return { chapter, assembleOnly, dryRun };
}

async function waitForUrl(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const resp = await fetch(url);
      if (resp.ok || resp.status < 500) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  throw new Error(`Timeout esperando servidor en ${url}`);
}

async function runDemoReset() {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'scripts', 'demo-reset.mjs')], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`demo-reset.mjs falló con código ${code}`));
    });
  });
}

function startLocalServers() {
  const apiProc = spawn(process.execPath, [path.join(ROOT_DIR, 'cloud-simulator-api', 'server.mjs')], {
    cwd: ROOT_DIR,
    env: { ...process.env, CLOUD_API_PORT: '4010' },
    stdio: 'pipe',
  });

  const viteBin = path.join(ROOT_DIR, 'frontend-react', 'node_modules', 'vite', 'bin', 'vite.js');
  const feProc = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', '5179', '--strictPort'], {
    cwd: path.join(ROOT_DIR, 'frontend-react'),
    env: {
      ...process.env,
      VITE_API_PROVIDER: 'AWS_POSTGRES_REST',
      VITE_AWS_API_BASE_URL: API_BASE,
      VITE_DEFAULT_TENANT_ID: 'TNT-ELECTRO-01',
      VITE_ENABLE_LOCAL_PERSONA_SWITCHER: 'false',
    },
    stdio: 'pipe',
  });

  apiProc.stderr.on('data', (d) => {
    const msg = String(d).trim();
    if (msg) console.error('[API stderr]', msg);
  });
  feProc.stderr.on('data', (d) => {
    const msg = String(d).trim();
    if (msg && !msg.includes('DeprecationWarning')) console.error('[FE stderr]', msg);
  });

  return {
    apiProc,
    feProc,
    stop: () => {
      try { apiProc.kill('SIGTERM'); } catch {}
      try { feProc.kill('SIGTERM'); } catch {}
    },
  };
}

async function main() {
  const { chapter, assembleOnly, dryRun } = parseArgs();
  const storyboard = JSON.parse(fs.readFileSync(STORYBOARD_PATH, 'utf8'));
  const voicesCatalog = fs.existsSync(VOICES_PATH)
    ? JSON.parse(fs.readFileSync(VOICES_PATH, 'utf8'))
    : null;
  const activeVoiceId = process.env.DEMO_VOICE_ID || voicesCatalog?.defaultVoiceId;
  const voiceConfig = (activeVoiceId && voicesCatalog?.voices?.[activeVoiceId]) || storyboard.voice;

  fs.mkdirSync(AUDIO_CACHE_DIR, { recursive: true });
  fs.mkdirSync(RAW_VIDEO_DIR, { recursive: true });
  fs.mkdirSync(TIMELINE_DIR, { recursive: true });
  fs.mkdirSync(CHAPTERS_OUT_DIR, { recursive: true });

  const targetChapters =
    chapter === 'all'
      ? storyboard.chapters
      : storyboard.chapters.filter((c) => c.id === chapter);

  if (targetChapters.length === 0) {
    throw new Error(`Capítulo no encontrado: ${chapter}`);
  }

  // 1) Pre-generar toda la locución neuronal (omitida en --dry-run para verificación ultrarrápida)
  const sceneAudioMap = new Map();
  if (!dryRun) {
    console.log(`\n🎙️  [1/5] Generando voz en off (${voiceConfig.edgeVoice}) para ${targetChapters.length} capítulo(s)...`);
    for (const ch of targetChapters) {
      for (const sc of ch.scenes) {
        const audioMeta = await generateSceneAudio({
          scene: sc,
          voiceConfig,
          cacheDir: AUDIO_CACHE_DIR,
        });
        sceneAudioMap.set(sc.id, audioMeta);
        console.log(`   ✓ ${sc.id} (${(audioMeta.durationMs / 1000).toFixed(2)}s · ${audioMeta.provider})`);
      }
    }
  } else {
    console.log(`\n🧪 [DRY-RUN] Modo verificación de coreografía y aserciones UI (${targetChapters.length} capítulo(s), sin render .mp4)...`);
  }

  let chapterResults = [];

  if (!assembleOnly) {
    // 2) Restaurar semilla demo limpia (ElectroTech, 4 empresas, 0 ElectroTech) y levantar servidores
    console.log('\n🌱 [2/5] Restaurando semilla demo limpia (ElectroTech · 0 ElectroTech) y levantando servidores locales...');
    await runDemoReset();
    const servers = startLocalServers();
    let browser = null;

    try {
      await waitForUrl(`${API_BASE}/health`);
      await waitForUrl(APP_URL);
      console.log('   ✓ API dedicada (4010) y Frontend dedicado (5179) listos en modo cámara limpia.');

      // 3) Preparar navegador y assets determinísticos
      console.log('\n🎬 [3/5] Preparando navegador HD 1920x1080 y assets reales (Excel + Evidencia)...');
      browser = await launchDemoBrowser();
      const bulkExcelPath = ensureBulkExcelAsset(ASSETS_DIR);
      const evidencePhotoPath = await ensureEvidencePhotoAsset(browser, ASSETS_DIR);
      const assets = { bulkExcelPath, evidencePhotoPath };

      // 4) Grabar o verificar cada capítulo en 1920x1080 HD
      const dryRunShotsDir = path.join(TMP_DIR, 'dry-run');
      if (dryRun) {
        fs.rmSync(dryRunShotsDir, { recursive: true, force: true });
        fs.mkdirSync(dryRunShotsDir, { recursive: true });
      }
      console.log(
        dryRun
          ? '\n🧪 [4/4] Ejecutando verificación real de clics, modales y capturas de control...'
          : '\n📹 [4/5] Grabando capítulos en 1920x1080 HD y sincronizando audio/subtítulos...'
      );
      let totalAssertions = 0;
      for (const ch of targetChapters) {
        const handler = CHAPTER_HANDLERS[ch.id];
        if (!handler) throw new Error(`Falta handler para capítulo ${ch.id}`);

        console.log(`\n   ▶ ${dryRun ? 'Verificando' : 'Grabando'} ${ch.slug} — ${ch.title}`);
        const rawDir = path.join(RAW_VIDEO_DIR, ch.id);
        if (!dryRun) {
          fs.rmSync(rawDir, { recursive: true, force: true });
          fs.mkdirSync(rawDir, { recursive: true });
        }

        const context = await browser.newContext({
          viewport: { width: 1920, height: 1080 },
          deviceScaleFactor: 1,
          locale: 'es-MX',
          ...(dryRun
            ? {}
            : {
                recordVideo: {
                  dir: rawDir,
                  size: { width: 1920, height: 1080 },
                },
              }),
        });
        const page = await context.newPage();
        const startEpochMs = Date.now();
        const director = new StageDirector({
          page,
          sceneAudioMap,
          startEpochMs,
          dryRun,
          dryRunShotsDir,
        });

        await handler({ director, assets, chapterMeta: ch });
        totalAssertions += director.assertions.length;

        if (dryRun) {
          await context.close();
          console.log(`   ✅ ${ch.slug} VERIFICADO (${director.assertions.length} aserciones en verde)`);
          continue;
        }

        await page.waitForTimeout(500);
        const videoObj = page.video();
        await context.close();
        const rawWebmPath = await videoObj.path();

        const assembled = await assembleChapterVideo({
          rawWebmPath,
          timeline: director.timeline,
          outputDir: CHAPTERS_OUT_DIR,
          slug: ch.slug,
          trimStartMs: director.trimStartMs,
        });

        const chapterRecord = {
          id: ch.id,
          slug: ch.slug,
          title: ch.title,
          timeline: director.timeline,
          ...assembled,
        };
        fs.writeFileSync(
          path.join(TIMELINE_DIR, `${ch.id}.json`),
          JSON.stringify(chapterRecord, null, 2),
          'utf8'
        );
        chapterResults.push(chapterRecord);
        console.log(
          `   ✓ ${ch.slug} listo (${(assembled.durationMs / 1000).toFixed(1)}s) → .mp4 + .srt + _subtitled.mp4`
        );
      }
      if (dryRun) {
        console.log('\n====================================================================');
        console.log(`✅ DRY-RUN 100% VERIFICADO (${targetChapters.length} capítulos · ${totalAssertions} aserciones UI en verde)`);
        console.log(`   Capturas de control: ${dryRunShotsDir}`);
        console.log('====================================================================\n');
        return;
      }
    } finally {
      if (browser) await browser.close().catch(() => {});
      servers.stop();
    }
  } else {
    for (const ch of storyboard.chapters) {
      const metaPath = path.join(TIMELINE_DIR, `${ch.id}.json`);
      if (fs.existsSync(metaPath)) {
        chapterResults.push(JSON.parse(fs.readFileSync(metaPath, 'utf8')));
      }
    }
  }

  // 5) Ensamblar Película Maestra Continua si se produjeron todos los capítulos
  if (chapter === 'all' || assembleOnly) {
    console.log('\n🎞️  [5/5] Ensamblando Película Maestra Continua con transiciones xfade (ESD_Control_Suite_Master_1080p.mp4 + .srt + burned-in)...');
    const master = await assembleMasterMovie({
      chapterResults,
      outputDir: OUTPUT_DIR,
      crossfadeSec: Number(storyboard.video?.crossfadeSec ?? 0.6),
    });
    console.log('\n====================================================================');
    console.log('✅ PRODUCCIÓN COMPLETADA EN HD 1920x1080');
    console.log(`   Duración total: ${(master.totalDurationMs / 1000).toFixed(1)}s (${(master.totalDurationMs / 60000).toFixed(2)} min)`);
    console.log(`   Master limpio   : ${master.masterMp4}`);
    console.log(`   Master SRT      : ${master.masterSrt}`);
    console.log(`   Master Burned-in: ${master.masterBurnedMp4}`);
    console.log(`   Capítulos dir   : ${CHAPTERS_OUT_DIR}`);
    console.log('====================================================================\n');
  }
}

main().catch((err) => {
  console.error('\n❌ Error en producción de video:', err);
  process.exit(1);
});
