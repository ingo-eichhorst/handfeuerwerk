// Records every line of the oracle with ElevenLabs as voice/*.mp3. Only new or changed
// lines are sent, so it is cheap to run again:
//   ELEVENLABS_API_KEY=... node tools/record-voice.js      (needs ffmpeg)
// To try another voice, set VOICE to its id and delete voice/index.json first.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NEXT, SAMPLE, allPhrases } from '../src/speech.js';
import { forEachParallel, generate } from './elevenlabs.js';

const VOICE = process.env.VOICE ?? 'JBFqnCBsd6RMkjVDRZzb'; // George, a warm storyteller
const DIRECTION = '[warm fortune teller, amused, with a wink] ';
const LOUDNESS = -16; // LUFS
const DIR = join(import.meta.dirname, '../voice');
const INDEX = join(DIR, 'index.json');

export function fileName(text) {
  const title = { [NEXT]: 'als-naechstes', [SAMPLE]: 'probe' }[text] ?? text.split('. ')[0];
  const plain = title.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  return `${plain.replace(/[^a-z]+/g, '-')}.mp3`;
}

const synthesise = (text) => generate('text-to-dialogue', {
  model_id: 'eleven_v4',
  language_code: 'de',
  inputs: [{ voice_id: VOICE, text: DIRECTION + text }],
  settings: { stability: 0.35, similarity: 0.85 },
});

// Trims silence at both ends and brings every line to the same loudness.
function master(raw, target) {
  const trim = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05';
  const clean = `${trim},areverse,${trim},areverse`;
  const { stderr } = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-i', raw, '-af', `${clean},ebur128`, '-f', 'null', '-'], { encoding: 'utf8' });
  const measured = Number(stderr.match(/I:\s+(-[\d.]+) LUFS(?![\s\S]*I:)/)[1]);
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', raw,
    '-af', `${clean},volume=${(LOUDNESS - measured).toFixed(1)}dB,alimiter=limit=0.84:level=false`,
    '-ac', '1', '-b:a', '96k', target]);
}

async function record() {
  mkdirSync(DIR, { recursive: true });
  const old = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')) : {};
  const phrases = allPhrases();
  const index = Object.fromEntries(phrases.filter((text) => old[text]).map((text) => [text, old[text]]));
  const todo = phrases.filter((text) => !index[text]);

  await forEachParallel(todo, async (text) => {
    const file = fileName(text);
    const raw = join(DIR, `${file}.raw`);
    writeFileSync(raw, await synthesise(text));
    master(raw, join(DIR, file));
    rmSync(raw);
    index[text] = file;
    writeFileSync(INDEX, `${JSON.stringify(index, null, 1)}\n`);
  });
  console.log(`${todo.length} Sprüche aufgenommen, ${phrases.length} insgesamt`);
}

if (import.meta.main) await record();
