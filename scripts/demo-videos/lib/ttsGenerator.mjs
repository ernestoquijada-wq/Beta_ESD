/**
 * ============================================================================
 * ESD Control Suite — Generador de Voz en Off Neuronal SSML + Subtítulos .SRT
 * ============================================================================
 * Proveedor por defecto : Microsoft Edge Neural TTS (`es-MX-JorgeNeural`, costo $0)
 * Conector de estudio   : ElevenLabs (activar definiendo ELEVENLABS_API_KEY y ELEVENLABS_VOICE_ID)
 *
 * Soporta separación estricta entre:
 *  - `subtitleText`: escritura formal en pantalla para `.srt` y `_subtitled.mp4`
 *    (ej. `ESD Control Suite`, `ANSI/ESD S20.20`, `EPA`, `Rtg`, `Rpp`, `±35 V`).
 *  - `voiceText` (con etiquetas SSML `<break time="..."/>` y `<emphasis>`):
 *    lectura fonética fluida envuelta en `<speak><voice><prosody rate="-4%">`.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';

const execFileAsync = promisify(execFile);

export async function probeDurationMs(mediaPath) {
  const { stdout } = await execFileAsync(ffprobeStatic.path, [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    mediaPath,
  ]);
  const sec = Number.parseFloat(String(stdout || '').trim());
  if (!Number.isFinite(sec) || sec <= 0) {
    throw new Error(`No se pudo medir duración de ${mediaPath}`);
  }
  return Math.round(sec * 1000);
}

function escapeXmlText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function stripSsmlTags(text) {
  return String(text || '')
    .replace(/<break\b[^>]*\/?>/gi, ' ')
    .replace(/<\/?(?:speak|voice|prosody|emphasis|say-as|sub|phoneme)\b[^>]*>/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Envuelve un fragmento fonético (con posibles etiquetas `<break>` y `<emphasis>`)
 * en un documento SSML W3C 1.0 completo para referencia, auditoría o motores Azure/SSML.
 */
export function buildSceneSsml({ voiceText, voiceConfig }) {
  const voiceName = voiceConfig.edgeVoice || 'es-MX-JorgeNeural';
  const rate = voiceConfig.rate || '-4%';
  const pitch = voiceConfig.pitch || '+0Hz';
  const langMatch = /\b[a-z]{2,}-[A-Z]{2}\b/.exec(voiceName);
  const lang = langMatch ? langMatch[0] : 'es-MX';
  const raw = String(voiceText || '').trim();
  if (raw.startsWith('<speak')) return raw;
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice name="${voiceName}"><prosody rate="${rate}" pitch="${pitch}">${raw}</prosody></voice></speak>`;
}

/**
 * Parsea `voiceText` en secuencia ordenada de segmentos hablados y pausas `<break time="Xms"/>`
 * para que las pausas respiratorias de estudio se ejecuten al milisegundo exacto incluso
 * en el endpoint consumer de Microsoft Edge TTS (que restringe `<break>` y `<emphasis>`).
 */
function parseSsmlSegments(voiceText) {
  const regex = /<break\s+time=["'](\d+(?:\.\d+)?)(ms|s)["']\s*\/?>/gi;
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(voiceText)) !== null) {
    const spokenRaw = voiceText.slice(lastIndex, match.index);
    const spokenClean = stripSsmlTags(spokenRaw);
    if (spokenClean) {
      parts.push({ type: 'text', value: spokenClean });
    }
    const amount = Number.parseFloat(match[1]);
    const unit = match[2].toLowerCase();
    const breakMs = Math.max(80, Math.min(2500, Math.round(unit === 's' ? amount * 1000 : amount)));
    parts.push({ type: 'break', ms: breakMs });
    lastIndex = regex.lastIndex;
  }

  const tailClean = stripSsmlTags(voiceText.slice(lastIndex));
  if (tailClean) {
    parts.push({ type: 'text', value: tailClean });
  }
  return parts.length > 0 ? parts : [{ type: 'text', value: stripSsmlTags(voiceText) }];
}

async function synthesizeEdgeChunk({ text, outFile, voiceName, rate, pitch }) {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const langMatch = /\b[a-z]{2,}-[A-Z]{2}\b/.exec(voiceName);
    const lang = langMatch ? langMatch[0] : 'es-MX';
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice name="${voiceName}"><prosody rate="${rate}" pitch="${pitch}">${escapeXmlText(text)}</prosody></voice></speak>`;
    const { audioStream } = tts.rawToStream(ssml);

    await new Promise((resolve, reject) => {
      const chunks = [];
      audioStream.on('data', (chunk) => chunks.push(chunk));
      audioStream.on('end', () => {
        try {
          const buf = Buffer.concat(chunks);
          if (buf.length < 256) {
            return reject(new Error('Audio vacío recibido de Edge TTS'));
          }
          fs.writeFileSync(outFile, buf);
          resolve();
        } catch (err) {
          reject(err);
        }
      });
      audioStream.on('error', reject);
    });
  } finally {
    try {
      tts.close();
    } catch {
      // noop
    }
  }
}

async function synthesizeWithElevenLabs({ voiceText, outFile, voiceConfig }) {
  const apiKey = process.env[voiceConfig.elevenLabsApiKeyEnv || 'ELEVENLABS_API_KEY'];
  const voiceId = process.env[voiceConfig.elevenLabsVoiceIdEnv || 'ELEVENLABS_VOICE_ID'];
  if (!apiKey || !voiceId) {
    throw new Error('Faltan ELEVENLABS_API_KEY o ELEVENLABS_VOICE_ID en variables de entorno.');
  }
  const cleanText = stripSsmlTags(voiceText);
  const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: cleanText,
      model_id: voiceConfig.elevenLabsModelId || 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.55,
        similarity_boost: 0.78,
        style: 0.25,
        use_speaker_boost: true,
      },
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`ElevenLabs HTTP ${resp.status}: ${errText.slice(0, 200)}`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  fs.writeFileSync(outFile, buf);
}

async function synthesizeWithEdgeTts({ voiceText, outFile, voiceConfig }) {
  const voiceName = voiceConfig.edgeVoice || 'es-MX-JorgeNeural';
  const rate = voiceConfig.rate || '-4%';
  const pitch = voiceConfig.pitch || '+0Hz';

  const segments = parseSsmlSegments(voiceText);
  const hasBreaks = segments.some((s) => s.type === 'break');

  if (!hasBreaks && segments.length === 1 && segments[0].type === 'text') {
    await synthesizeEdgeChunk({ text: segments[0].value, outFile, voiceName, rate, pitch });
    return;
  }

  // Sintetizar cada segmento hablado y unir con silencios exactos (<break time="..."/>) vía FFmpeg
  const tmpDir = path.join(path.dirname(outFile), `_seg_${path.basename(outFile, '.mp3')}`);
  fs.mkdirSync(tmpDir, { recursive: true });

  try {
    const inputArgs = ['-y'];
    const filterParts = [];
    let inputIdx = 0;

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (seg.type === 'text') {
        const chunkFile = path.join(tmpDir, `chunk_${i}.mp3`);
        await synthesizeEdgeChunk({ text: seg.value, outFile: chunkFile, voiceName, rate, pitch });
        inputArgs.push('-i', chunkFile);
        filterParts.push(`[${inputIdx}:a]aresample=24000,aformat=channel_layouts=mono[s${i}]`);
        inputIdx++;
      } else if (seg.type === 'break') {
        const durSec = (seg.ms / 1000).toFixed(3);
        filterParts.push(`anullsrc=r=24000:cl=mono:d=${durSec}[s${i}]`);
      }
    }

    const concatInputs = segments.map((_, i) => `[s${i}]`).join('');
    filterParts.push(`${concatInputs}concat=n=${segments.length}:v=0:a=1[aout]`);

    await execFileAsync(
      ffmpegStatic,
      [
        ...inputArgs,
        '-filter_complex', filterParts.join(';'),
        '-map', '[aout]',
        '-c:a', 'libmp3lame',
        '-b:a', '96k',
        '-ar', '24000',
        '-ac', '1',
        outFile,
      ],
      { maxBuffer: 15 * 1024 * 1024 }
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function generateSceneAudio({ scene, voiceConfig, cacheDir }) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const subtitleText = String(scene.subtitleText || scene.text || '').trim();
  const voiceText = String(scene.voiceText || scene.text || subtitleText).trim();
  const ssmlDoc = buildSceneSsml({ voiceText, voiceConfig });

  const useEleven =
    process.env.DEMO_TTS_PROVIDER === 'elevenlabs' ||
    Boolean(
      process.env[voiceConfig.elevenLabsApiKeyEnv || 'ELEVENLABS_API_KEY'] &&
      process.env[voiceConfig.elevenLabsVoiceIdEnv || 'ELEVENLABS_VOICE_ID']
    );

  const providerKey = useEleven
    ? `eleven:${process.env[voiceConfig.elevenLabsVoiceIdEnv || 'ELEVENLABS_VOICE_ID']}`
    : `edge-ssml-v4:${voiceConfig.edgeVoice || 'es-MX-JorgeNeural'}:${voiceConfig.rate || '-4%'}:${voiceConfig.pitch || '+0Hz'}`;

  const hash = crypto
    .createHash('sha1')
    .update(`${providerKey}|${ssmlDoc}`)
    .digest('hex')
    .slice(0, 12);

  const outFile = path.join(cacheDir, `${scene.id}_${hash}.mp3`);
  if (!fs.existsSync(outFile) || fs.statSync(outFile).size < 1024) {
    let lastErr = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        if (useEleven) {
          await synthesizeWithElevenLabs({ voiceText, outFile, voiceConfig });
        } else {
          await synthesizeWithEdgeTts({ voiceText, outFile, voiceConfig });
        }
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
    if (lastErr) throw lastErr;
  }

  const durationMs = await probeDurationMs(outFile);
  return {
    sceneId: scene.id,
    text: subtitleText,
    subtitleText,
    voiceText,
    ssml: ssmlDoc,
    audioPath: outFile,
    durationMs,
    provider: useEleven ? 'elevenlabs' : 'msedge-ssml',
  };
}

/**
 * Divide una frase en cues legibles para subtítulos (máx. 2 líneas de ~44 chars)
 * distribuyendo tiempos proporcionalmente por longitud de texto.
 */
function splitTextIntoSubtitleCues(text, startMs, endMs) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const words = clean.split(' ');
  const chunks = [];
  let current = [];
  let charCount = 0;

  for (const w of words) {
    const nextLen = charCount + (current.length ? 1 : 0) + w.length;
    const endsSentence = /[.!?;:]$/.test(w);
    if (nextLen > 78 && current.length >= 4) {
      chunks.push(current.join(' '));
      current = [w];
      charCount = w.length;
    } else {
      current.push(w);
      charCount = nextLen;
      if (endsSentence && charCount >= 42) {
        chunks.push(current.join(' '));
        current = [];
        charCount = 0;
      }
    }
  }
  if (current.length > 0) chunks.push(current.join(' '));

  const totalChars = chunks.reduce((acc, c) => acc + c.length, 0) || 1;
  const totalDur = Math.max(800, endMs - startMs);
  let cursor = startMs;

  return chunks.map((chunk, idx) => {
    const sliceMs =
      idx === chunks.length - 1
        ? endMs - cursor
        : Math.max(900, Math.round((chunk.length / totalChars) * totalDur));
    const cueStart = cursor;
    const cueEnd = idx === chunks.length - 1 ? endMs : Math.min(endMs, cursor + sliceMs);
    cursor = cueEnd;
    return {
      startMs: cueStart,
      endMs: Math.max(cueStart + 400, cueEnd),
      text: wrapTwoLines(chunk, 44),
    };
  });
}

function wrapTwoLines(str, maxLineLen = 44) {
  if (str.length <= maxLineLen) return str;
  const words = str.split(' ');
  const half = Math.ceil(str.length / 2);
  let line1 = '';
  let i = 0;
  while (i < words.length) {
    const cand = line1 ? `${line1} ${words[i]}` : words[i];
    if (cand.length > maxLineLen && line1.length >= 16) break;
    line1 = cand;
    i++;
    if (line1.length >= half) break;
  }
  const line2 = words.slice(i).join(' ').trim();
  return line2 ? `${line1}\n${line2}` : line1;
}

export function formatSrtTime(ms) {
  const safe = Math.max(0, Math.round(ms));
  const hours = Math.floor(safe / 3600000);
  const mins = Math.floor((safe % 3600000) / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

export function buildSrtFromTimeline(timelineEntries) {
  const allCues = [];
  for (const entry of timelineEntries) {
    const cues = splitTextIntoSubtitleCues(entry.subtitleText || entry.text, entry.startMs, entry.endMs);
    allCues.push(...cues);
  }
  return (
    allCues
      .map(
        (cue, idx) =>
          `${idx + 1}\n${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}\n${cue.text}`
      )
      .join('\n\n') + '\n'
  );
}
