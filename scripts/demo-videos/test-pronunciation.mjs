import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateSceneAudio } from './lib/ttsGenerator.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sb = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'storyboard.json'), 'utf8'));

const sampleScene = {
  id: 'prueba_pronunciacion_10s',
  subtitleText:
    'Y aquí es donde cambia la historia: te presentamos ESD Control Suite en acción, diseñado para tu norma ANSI/ESD S20.20.',
  voiceText:
    'Y aquí es donde cambia la historia.<break time="300ms"/>A continuación te presentamos <emphasis level="moderate">i-es-di Control Suite</emphasis> en acción, diseñado para tu norma ANSI, i-es-di, ese veinte veinte.',
};

const res = await generateSceneAudio({
  scene: sampleScene,
  voiceConfig: sb.voice,
  cacheDir: path.join(__dirname, '.tmp', 'audio'),
});

const outDir = path.join(__dirname, 'output');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'prueba_pronunciacion_10s.mp3');
fs.copyFileSync(res.audioPath, outFile);

console.log(`TEST_10S_OK durSec=${(res.durationMs / 1000).toFixed(2)}s provider=${res.provider}`);
console.log(`SUBTITLE: ${res.subtitleText}`);
console.log(`SSML: ${res.ssml}`);
console.log(`FILE: ${outFile}`);
