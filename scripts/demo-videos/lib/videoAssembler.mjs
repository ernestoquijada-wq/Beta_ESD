/**
 * ============================================================================
 * ESD Control — Ensamblador de Video HD 1080p v2 (FFmpeg xfade + acrossfade)
 * ============================================================================
 * Genera para cada capítulo y para la Película Maestra Continua:
 *   1) .mp4 HD 1920x1080 limpio con fades suaves (H.264 + AAC 192k)
 *   2) .srt sincronizado al milisegundo (compensando exacto el crossfade)
 *   3) _subtitled.mp4 con subtítulos incrustados (burned-in) discretos y nítidos
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';
import { buildSrtFromTimeline, probeDurationMs } from './ttsGenerator.mjs';

const execFileAsync = promisify(execFile);

const SUBTITLE_STYLE =
  'FontName=Segoe UI,FontSize=12,Bold=0,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&HC8081224,BorderStyle=4,Outline=0.5,Shadow=0,Alignment=2,MarginV=16,MarginL=64,MarginR=64';

async function runFfmpeg(args, cwd) {
  try {
    await execFileAsync(ffmpegStatic, args, {
      cwd,
      maxBuffer: 25 * 1024 * 1024,
    });
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr).slice(-1400) : String(err?.message || err);
    throw new Error(`FFmpeg falló:\n${stderr}`);
  }
}

export async function assembleChapterVideo({
  rawWebmPath,
  timeline,
  outputDir,
  slug,
  trimStartMs = 0,
}) {
  fs.mkdirSync(outputDir, { recursive: true });
  const cleanMp4 = path.join(outputDir, `${slug}.mp4`);
  const srtFile = path.join(outputDir, `${slug}.srt`);
  const burnedMp4 = path.join(outputDir, `${slug}_subtitled.mp4`);

  // 1) Generar .srt sincronizado
  const srtContent = buildSrtFromTimeline(timeline);
  fs.writeFileSync(srtFile, srtContent, 'utf8');

  // Recortar con margen de seguridad (+120ms) el pre-roll inicial de about:blank -> cero flash blanco
  const trimSec = Math.max(0, (trimStartMs + 120) / 1000);
  const lastEndMs = timeline.length > 0 ? timeline[timeline.length - 1].sceneEndMs : 3000;
  const rawDurMs = await probeDurationMs(rawWebmPath).catch(() => lastEndMs + trimStartMs + 500);
  const effectiveDurMs = Math.max(1500, Math.min(rawDurMs - trimStartMs - 120, lastEndMs + 500));
  const fadeOutStartSec = Math.max(0.5, (effectiveDurMs - 400) / 1000).toFixed(3);

  // 2) Construir pista de audio sincronizada con adelay por cada micro-escena
  const args = ['-y'];
  if (trimSec > 0.02) {
    args.push('-ss', trimSec.toFixed(3));
  }
  args.push('-i', rawWebmPath);
  const filterParts = [];
  const mixInputs = [];

  timeline.forEach((entry, idx) => {
    args.push('-i', entry.audioPath);
    const inputIdx = idx + 1;
    const delayMs = Math.max(0, Math.round(entry.startMs));
    filterParts.push(
      `[${inputIdx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs}[a${idx}]`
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

  // Video 1920x1080 30fps con fade-in oscuro suave (0.4s) y fade-out limpio (sin flash blanco)
  filterParts.push(
    `[0:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p,fade=t=in:st=0:d=0.40:color=0x030916,fade=t=out:st=${fadeOutStartSec}:d=0.40:color=0x030916[vout]`
  );

  args.push(
    '-filter_complex', filterParts.join(';'),
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', 'superfast',
    '-crf', '20',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    '-shortest',
    '-movflags', '+faststart',
    cleanMp4
  );

  await runFfmpeg(args, outputDir);

  // 3) Renderizar versión con subtítulos incrustados (burned-in)
  await runFfmpeg(
    [
      '-y',
      '-i', path.basename(cleanMp4),
      '-vf', `subtitles=${path.basename(srtFile)}:force_style='${SUBTITLE_STYLE}'`,
      '-c:v', 'libx264',
      '-preset', 'superfast',
      '-crf', '20',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'copy',
      '-movflags', '+faststart',
      path.basename(burnedMp4),
    ],
    outputDir
  );

  const durationMs = await probeDurationMs(cleanMp4);
  return { cleanMp4, srtFile, burnedMp4, durationMs };
}

export async function assembleMasterMovie({ chapterResults, outputDir, crossfadeSec = 0.6 }) {
  fs.mkdirSync(outputDir, { recursive: true });
  const masterMp4 = path.join(outputDir, 'ESD_Control_Suite_Master_1080p.mp4');
  const masterSrt = path.join(outputDir, 'ESD_Control_Suite_Master_1080p.srt');
  const masterBurnedMp4 = path.join(outputDir, 'ESD_Control_Suite_Master_1080p_subtitled.mp4');

  const fadeMs = chapterResults.length > 1 ? Math.round(crossfadeSec * 1000) : 0;

  // 1) Recalcular línea de tiempo acumulada exacta compensando cada disolvencia xfade
  let runningOffsetMs = 0;
  const combinedTimeline = [];
  chapterResults.forEach((ch, idx) => {
    for (const entry of ch.timeline) {
      combinedTimeline.push({
        ...entry,
        startMs: runningOffsetMs + entry.startMs,
        endMs: runningOffsetMs + entry.endMs,
      });
    }
    runningOffsetMs += ch.durationMs - (idx < chapterResults.length - 1 ? fadeMs : 0);
  });
  fs.writeFileSync(masterSrt, buildSrtFromTimeline(combinedTimeline), 'utf8');

  // 2) Ensamblar con xfade (disolvencia de video) + acrossfade (disolvencia de audio)
  const args = ['-y'];
  chapterResults.forEach((ch) => {
    args.push('-i', ch.cleanMp4);
  });

  if (chapterResults.length === 1) {
    args.push('-c', 'copy', masterMp4);
  } else {
    const filterParts = [];
    // Normalizar timebase / fps en cada entrada antes de xfade
    chapterResults.forEach((_, i) => {
      filterParts.push(`[${i}:v]fps=30,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[v${i}]`);
      filterParts.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS[a${i}]`);
    });

    let prevV = 'v0';
    let prevA = 'a0';
    let accSec = chapterResults[0].durationMs / 1000;

    for (let i = 1; i < chapterResults.length; i++) {
      const offsetSec = Math.max(0.2, accSec - crossfadeSec).toFixed(3);
      const nextV = i === chapterResults.length - 1 ? 'vfinal' : `vx${i}`;
      const nextA = i === chapterResults.length - 1 ? 'afinal' : `ax${i}`;
      filterParts.push(
        `[${prevV}][v${i}]xfade=transition=fade:duration=${crossfadeSec.toFixed(2)}:offset=${offsetSec}[${nextV}]`
      );
      filterParts.push(
        `[${prevA}][a${i}]acrossfade=d=${crossfadeSec.toFixed(2)}:c1=tri:c2=tri[${nextA}]`
      );
      prevV = nextV;
      prevA = nextA;
      accSec = accSec + chapterResults[i].durationMs / 1000 - crossfadeSec;
    }

    args.push(
      '-filter_complex', filterParts.join(';'),
      '-map', '[vfinal]',
      '-map', '[afinal]',
      '-c:v', 'libx264',
      '-preset', 'superfast',
      '-crf', '20',
      '-pix_fmt', 'yuv420p',
      '-r', '30',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', '48000',
      '-movflags', '+faststart',
      masterMp4
    );
  }

  await runFfmpeg(args, outputDir);

  // 3) Renderizar Película Maestra con subtítulos incrustados (burned-in)
  await runFfmpeg(
    [
      '-y',
      '-i', path.basename(masterMp4),
      '-vf', `subtitles=${path.basename(masterSrt)}:force_style='${SUBTITLE_STYLE}'`,
      '-c:v', 'libx264',
      '-preset', 'superfast',
      '-crf', '20',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'copy',
      '-movflags', '+faststart',
      path.basename(masterBurnedMp4),
    ],
    outputDir
  );

  const totalDurationMs = await probeDurationMs(masterMp4);
  return { masterMp4, masterSrt, masterBurnedMp4, totalDurationMs };
}
