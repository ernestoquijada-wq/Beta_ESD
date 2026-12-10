/**
 * ============================================================================
 * ESD Control Suite — Re-doblaje Rápido (Solo Voz) sin Regrabar Playwright
 * ============================================================================
 * Reutiliza los videos HD 1920x1080 ya grabados (`output/chapters/*.mp4`) y los
 * timelines exactos (`.tmp/timelines/cap*.json`), regenera únicamente los audios
 * modificados en `storyboard.json`, reemplaza la pista de audio sin recodificar
 * el video limpio (`-c:v copy`), regenera `.srt` y `_subtitled.mp4`, y ensambla
 * la Película Maestra Continua `ESD_Control_Suite_Master_1080p.mp4`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import ffmpegStatic from 'ffmpeg-static';
import { generateSceneAudio, buildSrtFromTimeline, probeDurationMs } from './lib/ttsGenerator.mjs';
import { assembleMasterMovie } from './lib/videoAssembler.mjs';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STORYBOARD_PATH = path.join(__dirname, 'config', 'storyboard.json');
const VOICES_PATH = path.join(__dirname, 'config', 'voices.json');
const TMP_DIR = path.join(__dirname, '.tmp');
const AUDIO_CACHE_DIR = path.join(TMP_DIR, 'audio');
const TIMELINE_DIR = path.join(TMP_DIR, 'timelines');
const OUTPUT_DIR = path.join(__dirname, 'output');
const CHAPTERS_OUT_DIR = path.join(OUTPUT_DIR, 'chapters');

const SUBTITLE_STYLE =
  'FontName=Segoe UI,FontSize=12,Bold=0,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&HC8081224,BorderStyle=4,Outline=0.5,Shadow=0,Alignment=2,MarginV=16,MarginL=64,MarginR=64';

async function runFfmpeg(args, cwd) {
  try {
    await execFileAsync(ffmpegStatic, args, { cwd, maxBuffer: 25 * 1024 * 1024 });
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr).slice(-1400) : String(err?.message || err);
    throw new Error(`FFmpeg falló:\n${stderr}`);
  }
}

async function main() {
  const storyboard = JSON.parse(fs.readFileSync(STORYBOARD_PATH, 'utf8'));
  const voicesCatalog = fs.existsSync(VOICES_PATH)
    ? JSON.parse(fs.readFileSync(VOICES_PATH, 'utf8'))
    : null;
  const activeVoiceId = process.env.DEMO_VOICE_ID || voicesCatalog?.defaultVoiceId;
  const voiceConfig = (activeVoiceId && voicesCatalog?.voices?.[activeVoiceId]) || storyboard.voice;

  console.log(`\n🎙️  [1/3] Regenerando solo pistas de voz modificadas (${voiceConfig.edgeVoice})...`);
  const sceneAudioMap = new Map();
  for (const ch of storyboard.chapters) {
    for (const sc of ch.scenes) {
      const meta = await generateSceneAudio({
        scene: sc,
        voiceConfig,
        cacheDir: AUDIO_CACHE_DIR,
      });
      sceneAudioMap.set(sc.id, meta);
      console.log(`   ✓ ${sc.id} (${(meta.durationMs / 1000).toFixed(2)}s · ${meta.provider})`);
    }
  }

  console.log('\n🎚️  [2/3] Reemplazando audio en capítulos HD existentes (sin regrabar video)...');
  const chapterResults = [];

  for (const ch of storyboard.chapters) {
    const timelinePath = path.join(TIMELINE_DIR, `${ch.id}.json`);
    if (!fs.existsSync(timelinePath)) {
      throw new Error(`No existe timeline previo para ${ch.id}: ${timelinePath}`);
    }
    const prevRecord = JSON.parse(fs.readFileSync(timelinePath, 'utf8'));
    const cleanMp4 = path.join(CHAPTERS_OUT_DIR, `${ch.slug}.mp4`);
    const srtFile = path.join(CHAPTERS_OUT_DIR, `${ch.slug}.srt`);
    const burnedMp4 = path.join(CHAPTERS_OUT_DIR, `${ch.slug}_subtitled.mp4`);
    const tempMuxMp4 = path.join(CHAPTERS_OUT_DIR, `${ch.slug}.__voice_tmp.mp4`);

    const videoDurMs = await probeDurationMs(cleanMp4);
    const updatedTimeline = prevRecord.timeline.map((entry, idx) => {
      const fresh = sceneAudioMap.get(entry.sceneId);
      if (!fresh) throw new Error(`Falta audio para escena ${entry.sceneId}`);

      // Calcular espacio real disponible antes de la siguiente escena (o fin del video)
      const nextStartMs =
        idx < prevRecord.timeline.length - 1
          ? prevRecord.timeline[idx + 1].startMs - 80
          : videoDurMs - 150;
      const slotMs = Math.max(1000, nextStartMs - entry.startMs);

      let atempo = 1.0;
      let effectiveDurMs = fresh.durationMs;
      if (fresh.durationMs > slotMs) {
        atempo = Math.min(1.12, fresh.durationMs / slotMs);
        effectiveDurMs = Math.round(fresh.durationMs / atempo);
      }

      return {
        ...entry,
        audioPath: fresh.audioPath,
        text: fresh.subtitleText,
        subtitleText: fresh.subtitleText,
        endMs: entry.startMs + effectiveDurMs,
        atempo,
      };
    });

    // Construir nueva pista de audio sincronizada con las mismas marcas startMs
    const args = ['-y', '-i', cleanMp4];
    const filterParts = [];
    const mixInputs = [];

    updatedTimeline.forEach((entry, idx) => {
      args.push('-i', entry.audioPath);
      const inputIdx = idx + 1;
      const delayMs = Math.max(0, Math.round(entry.startMs));
      const tempoFilter = entry.atempo > 1.005 ? `atempo=${entry.atempo.toFixed(4)},` : '';
      filterParts.push(
        `[${inputIdx}:a]${tempoFilter}aresample=48000,aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs}[a${idx}]`
      );
      mixInputs.push(`[a${idx}]`);
    });

    if (mixInputs.length === 1) {
      filterParts.push(`${mixInputs[0]}apad=pad_dur=0.6,volume=1.08[aout]`);
    } else {
      filterParts.push(
        `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=longest:normalize=0,apad=pad_dur=0.6,volume=1.08[aout]`
      );
    }

    // Copiar stream de video sin recodificar (-c:v copy) y reemplazar solo el audio
    args.push(
      '-filter_complex', filterParts.join(';'),
      '-map', '0:v:0',
      '-map', '[aout]',
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', '48000',
      '-shortest',
      '-movflags', '+faststart',
      tempMuxMp4
    );

    await runFfmpeg(args, CHAPTERS_OUT_DIR);
    fs.renameSync(tempMuxMp4, cleanMp4);

    // Regenerar .srt y versión burned-in con subtítulos
    fs.writeFileSync(srtFile, buildSrtFromTimeline(updatedTimeline), 'utf8');
    await runFfmpeg(
      [
        '-y',
        '-i', path.basename(cleanMp4),
        '-vf', `subtitles=${path.basename(srtFile)}:force_style='${SUBTITLE_STYLE}'`,
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', '20',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'copy',
        '-movflags', '+faststart',
        path.basename(burnedMp4),
      ],
      CHAPTERS_OUT_DIR
    );

    const finalDurMs = await probeDurationMs(cleanMp4);
    const updatedRecord = {
      ...prevRecord,
      timeline: updatedTimeline,
      durationMs: finalDurMs,
    };
    fs.writeFileSync(timelinePath, JSON.stringify(updatedRecord, null, 2), 'utf8');
    chapterResults.push(updatedRecord);
    console.log(`   ✓ ${ch.slug} voz actualizada (${(finalDurMs / 1000).toFixed(1)}s)`);
  }

  console.log('\n🎞️  [3/3] Re-ensamblando Película Maestra Continua (ESD_Control_Suite_Master_1080p.mp4 + .srt + burned-in)...');
  const master = await assembleMasterMovie({
    chapterResults,
    outputDir: OUTPUT_DIR,
    crossfadeSec: storyboard.video.crossfadeSec || 0.65,
  });

  console.log('\n====================================================================');
  console.log('✅ RE-DOBLAJE COMPLETADO (SOLO VOZ · SIN REGRABAR VIDEO)');
  console.log(`   Duración total  : ${(master.totalDurationMs / 1000).toFixed(1)}s (${(master.totalDurationMs / 60000).toFixed(2)} min)`);
  console.log(`   Master limpio   : ${master.masterMp4}`);
  console.log(`   Master SRT      : ${master.masterSrt}`);
  console.log(`   Master Burned-in: ${master.masterBurnedMp4}`);
  console.log('====================================================================\n');
}

main().catch((err) => {
  console.error('\n❌ Error en remux-voice-only:', err);
  process.exit(1);
});
