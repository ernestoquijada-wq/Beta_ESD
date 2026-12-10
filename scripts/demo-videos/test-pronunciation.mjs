import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateSceneAudio } from './lib/ttsGenerator.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const voicesCatalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'voices.json'), 'utf8'));
const activeVoice = voicesCatalog.voices[process.env.DEMO_VOICE_ID || voicesCatalog.defaultVoiceId];

const sc = {
  id: 'chk_dalia_words_v51',
  subtitleText: 'Verificación de palabras clave v5.1',
  voiceText:
    'Primer escenario: Cumple Norma en i-es-di Control Suít bajo ANSI, i-es-di, ese veinte veinte.<break time="240ms"/>Al abrir el ticket ciento uno, genera etiquetas cú erre y código ciento veintiocho en tu línea ese eme te.<break time="240ms"/>Exporta en P-D-F, Excel, Páuer Point, Word y Hojas de Cálculo o Presentaciones de Google, totalmente auditáble en el Historial Dif.',
};

const res = await generateSceneAudio({
  scene: sc,
  voiceConfig: activeVoice,
  cacheDir: path.join(__dirname, '.tmp', 'audio'),
});
const outFile = path.join(__dirname, 'output', 'prueba_pronunciacion_10s.mp3');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.copyFileSync(res.audioPath, outFile);
console.log(`WORDS_CHECK_OK dur=${(res.durationMs / 1000).toFixed(2)}s -> ${outFile}`);
