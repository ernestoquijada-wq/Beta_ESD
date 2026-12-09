/**
 * ============================================================================
 * ESD Control — Ensamblador de Video HD 1080p (FFmpeg Portable + SRT + Burn-in)
 * ============================================================================
 * Genera para cada capítulo y para la película maestra:
 *   1) .mp4 HD 1920x1080 limpio (H.264 + AAC 192k)
 *   2) .srt sincronizado al milisegundo
 *   3) _subtitled.mp4 con subtítulos incrustados (burned-in) estilo broadcast
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';
import { buildSrtFromTimeline, probeDurationMs } from './ttsGenerator.mjs';

const execFileAsync = promisify(execFile);

async function runFfmpeg(args, cwd) {
  try {
    await execFileAsync(ffmpegStatic, args, {
      cwd,
      maxBuffer: 20 * 1024 * 1024,
    });
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr).slice(-1200) : String(err?.message || err);
    throw new Error(`FFmpeg falló:\n${stderr}`);
  }
}

export async function assembleChapterVideo({
  rawWebmPath,
  timeline,
  outputDir,
  slug,
}) {
  fs.mkdirSync(outputDir, { recursive: true });
  const cleanMp4 = path.join(outputDir, `${slug}.mp4`);
  const srtFile = path.join(outputDir, `${slug}.srt`);
  const burnedMp4 = path.join(outputDir, `${slug}_subtitled.mp4`);

  // 1) Generar archivo .srt sincronizado
  const srtContent = buildSrtFromTimeline(timeline);
  fs.writeFileSync(srtFile, srtContent, 'utf8');

  // 2) Construir pista de audio sincronizada con adelay por cada escena
  const args = ['-y', '-i', rawWebmPath];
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

  // Asegurar video 1920x1080 30fps limpio
  filterParts.push('[0:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p[vout]');

  args.push(
    '-filter_complex', filterParts.join(';'),
    '-map', '[vout]',
    '-map', '[aout]',
    '-c:v', 'libx264',
    '-preset', 'medium',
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

  // 3) Renderizar versión con subtítulos incrustados (burned-in) para LinkedIn/WhatsApp
  const srtBasename = path.basename(srtFile);
  const subtitleStyle =
    'FontName=Segoe UI,FontSize=12,Bold=0,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&HC8081224,BorderStyle=4,Outline=0.5,Shadow=0,Alignment=2,MarginV=16,MarginL=64,MarginR=64';

  await runFfmpeg(
    [
      '-y',
      '-i', path.basename(cleanMp4),
      '-vf', `subtitles=${srtBasename}:force_style='${subtitleStyle}'`,
      '-c:v', 'libx264',
      '-preset', 'medium',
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

export async function assembleMasterMovie({ chapterResults, outputDir }) {
  fs.mkdirSync(outputDir, { recursive: true });
  const masterMp4 = path.join(outputDir, 'ESD_Control_Master_1080p.mp4');
  const masterSrt = path.join(outputDir, 'ESD_Control_Master_1080p.srt');
  const masterBurnedMp4 = path.join(outputDir, 'ESD_Control_Master_1080p_subtitled.mp4');

  // 1) Recalcular línea de tiempo acumulada exacta para SRT Maestro
  let runningOffsetMs = 0;
  const combinedTimeline = [];
  for (const ch of chapterResults) {
    for (const entry of ch.timeline) {
      combinedTimeline.push({
        ...entry,
        startMs: runningOffsetMs + entry.startMs,
        endMs: runningOffsetMs + entry.endMs,
      });
    }
    runningOffsetMs += ch.durationMs;
  }
  fs.writeFileSync(masterSrt, buildSrtFromTimeline(combinedTimeline), 'utf8');

  // 2) Concatenar todos los capítulos con filtro concat (audio+video perfectamente alineados)
  const args = ['-y'];
  const streamRefs = [];
  chapterResults.forEach((ch, idx) => {
    args.push('-i', ch.cleanMp4);
    streamRefs.push(`[${idx}:v][${idx}:a]`);
  });

  args.push(
    '-filter_complex', `${streamRefs.join('')}concat=n=${chapterResults.length}:v=1:a=1[v][a]`,
    '-map', '[v]',
    '-map', '[a]',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '20',
    '-pix_fmt', 'yuv420p',
    '-r', '30',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    '-movflags', '+faststart',
    masterMp4
  );

  await runFfmpeg(args, outputDir);

  // 3) Renderizar Película Maestra con subtítulos incrustados (burned-in)
  const subtitleStyle =
    'FontName=Segoe UI,FontSize=12,Bold=0,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&HC8081224,BorderStyle=4,Outline=0.5,Shadow=0,Alignment=2,MarginV=16,MarginL=64,MarginR=64';

  await runFfmpeg(
    [
      '-y',
      '-i', path.basename(masterMp4),
      '-vf', `subtitles=${path.basename(masterSrt)}:force_style='${subtitleStyle}'`,
      '-c:v', 'libx264',
      '-preset', 'medium',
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
