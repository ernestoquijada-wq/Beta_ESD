/**
 * ============================================================================
 * ESD Control — Generador de Voz en Off Neuronal + Subtítulos .SRT
 * ============================================================================
 * Proveedor por defecto : Microsoft Edge Neural TTS (`es-MX-JorgeNeural`, costo $0)
 * Conector de estudio   : ElevenLabs (activar definiendo ELEVENLABS_API_KEY y ELEVENLABS_VOICE_ID)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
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

async function synthesizeWithElevenLabs({ text, outFile, voiceConfig }) {
  const apiKey = process.env[voiceConfig.elevenLabsApiKeyEnv || 'ELEVENLABS_API_KEY'];
  const voiceId = process.env[voiceConfig.elevenLabsVoiceIdEnv || 'ELEVENLABS_VOICE_ID'];
  if (!apiKey || !voiceId) {
    throw new Error('Faltan ELEVENLABS_API_KEY o ELEVENLABS_VOICE_ID en variables de entorno.');
  }
  const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text,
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

async function synthesizeWithEdgeTts({ text, outFile, voiceConfig }) {
  const voiceName = voiceConfig.edgeVoice || 'es-MX-JorgeNeural';
  const rate = voiceConfig.rate || '+4%';
  const pitch = voiceConfig.pitch || '+0Hz';

  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, { rate, pitch });

    await new Promise((resolve, reject) => {
      const chunks = [];
      audioStream.on('data', (chunk) => chunks.push(chunk));
      audioStream.on('end', () => {
        try {
          fs.writeFileSync(outFile, Buffer.concat(chunks));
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

export async function generateSceneAudio({ scene, voiceConfig, cacheDir }) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const useEleven =
    process.env.DEMO_TTS_PROVIDER === 'elevenlabs' ||
    Boolean(
      process.env[voiceConfig.elevenLabsApiKeyEnv || 'ELEVENLABS_API_KEY'] &&
      process.env[voiceConfig.elevenLabsVoiceIdEnv || 'ELEVENLABS_VOICE_ID']
    );

  const providerKey = useEleven
    ? `eleven:${process.env[voiceConfig.elevenLabsVoiceIdEnv || 'ELEVENLABS_VOICE_ID']}`
    : `edge:${voiceConfig.edgeVoice || 'es-MX-JorgeNeural'}:${voiceConfig.rate || '+4%'}`;

  const hash = crypto
    .createHash('sha1')
    .update(`${providerKey}|${scene.text}`)
    .digest('hex')
    .slice(0, 12);

  const outFile = path.join(cacheDir, `${scene.id}_${hash}.mp3`);
  if (!fs.existsSync(outFile) || fs.statSync(outFile).size < 1024) {
    let lastErr = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        if (useEleven) {
          await synthesizeWithElevenLabs({ text: scene.text, outFile, voiceConfig });
        } else {
          await synthesizeWithEdgeTts({ text: scene.text, outFile, voiceConfig });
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
    text: scene.text,
    audioPath: outFile,
    durationMs,
    provider: useEleven ? 'elevenlabs' : 'msedge',
  };
}

/**
 * Divide una frase en cues legibles para subtítulos (máx. 2 líneas de ~42 chars)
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
    const cues = splitTextIntoSubtitleCues(entry.text, entry.startMs, entry.endMs);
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
