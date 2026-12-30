// Creates the firework sounds with ElevenLabs as sounds/<kind>-<n>.mp3. Takes that miss
// the mark are generated again. Existing files are kept: delete the ones you do not like
// and run it once more.
//   ELEVENLABS_API_KEY=... node tools/record-sounds.js      (needs ffmpeg)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { forEachParallel, generate } from './elevenlabs.js';

const DIR = join(import.meta.dirname, '../sounds');
const RATE = 44100;

const TAKES = 6;

// seconds: length of the finished sound. audible: it must not die away before that.
// bang: the loudest hit must come right at the start, together with the flash.
const KINDS = {
  launch: { seconds: 1.2, audible: 0.5, prompts: [
    'Small firework rocket taking off, soft whoosh rising into the night sky, no explosion',
    'Firework shell leaving a mortar tube, dull thump then a fading airy hiss, no explosion',
    'Bottle rocket launching with a quick fizzing hiss, sparks, no explosion',
    'Firework comet rising with a sparkling sizzling tail, no explosion',
  ] },
  whistle: { seconds: 1.2, audible: 0.7, prompts: [
    'Firework rocket launching with a clear rising whistle, no explosion',
    'Screaming firework rocket shooting up, shrill whistle climbing in pitch, no explosion',
    'Large firework rocket lifting off, powerful whoosh with a thin wavering whistle, no explosion',
    'Firework rocket spiralling upwards, fluttering whistle and hiss, no explosion',
  ] },
  ball: { seconds: 2, audible: 0.5, bang: true, prompts: [
    'Loud firecracker explosion, one dry sharp bang with outdoor slapback echo',
    'Single distant firework burst, soft round pop echoing between houses',
    'Single firework explosion, deep muffled boom rolling away over a field',
    'Single small firework burst, bright snappy bang with a short sizzle',
    'Loud aerial firework bang, punchy and close, echo bouncing off buildings',
  ] },
  ring: { seconds: 2.2, audible: 0.6, bang: true, prompts: [
    'Single firework burst, tight crack followed by a short glittering fizz',
    'Firework burst with a hollow pop and airy shimmering tail',
    'Firework burst, crisp bang and a swirling whizzing hum fading out',
  ] },
  willow: { seconds: 3.4, audible: 1.8, bang: true, prompts: [
    'Firework burst, soft boom then a long shower of golden crackling sparks',
    'Dragon egg firework, bang followed by dense loud crackling pops',
    'Firework burst followed by slowly falling hissing and gently crackling embers',
    'Loud firework bang, then three seconds of many small popping crackles like popcorn and sparklers',
  ] },
  picture: { seconds: 4.5, audible: 1.4, bang: true, prompts: [
    'Huge professional firework shell exploding, chest-thumping deep boom, long rolling echo, then sizzling crackle',
    'Giant firework explosion right overhead, massive cracking bang with sub bass and long outdoor reverb, glittering sparks',
    'Enormous firework finale shell, thunderous boom echoing across a city, followed by a rain of crackling sparks',
    'Cannon-like firework explosion, deep loud boom, thunder rumbling and rolling on for four seconds',
  ] },
};

const decode = (mp3) => {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ac', '2', '-ar', String(RATE), 'pipe:1'],
    { input: mp3, maxBuffer: 1e9 });
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
};

// Loudness of consecutive 10 ms blocks.
function envelope(samples) {
  const block = (RATE / 100) * 2;
  return Array.from({ length: Math.floor(samples.length / block) }, (_, i) => {
    let sum = 0;
    for (let j = i * block; j < (i + 1) * block; j++) sum += samples[j] ** 2;
    return Math.sqrt(sum / block);
  });
}

function master(mp3, { seconds, bang }, target) {
  const samples = decode(mp3);
  const levels = envelope(samples);
  const peak = Math.max(...levels);
  const start = Math.max(0, levels.findIndex((level) => level > peak * (bang ? 0.4 : 0.05)) / 100 - 0.01);
  const gain = 0.32 / peak; // same strength for the loudest moment of every file
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-i', 'pipe:0',
    '-af', `atrim=start=${start.toFixed(3)}:duration=${seconds},asetpts=PTS-STARTPTS,volume=${gain.toFixed(3)},`
      + `alimiter=limit=0.9:level=false,afade=t=out:st=${seconds * 0.7}:d=${seconds * 0.3}`,
    '-b:a', '112k', target], { input: Buffer.from(samples.buffer) });
}

function fits(file, { audible, bang }) {
  const levels = envelope(decode(readFileSync(file)));
  const peak = Math.max(...levels);
  const lasts = levels.findLastIndex((level) => level > peak * 0.05) / 100;
  return lasts >= audible && (!bang || levels.indexOf(peak) <= 8);
}

mkdirSync(DIR, { recursive: true });
const jobs = Object.entries(KINDS).flatMap(([name, kind]) => kind.prompts.map((text, i) =>
  ({ text, kind, file: join(DIR, `${name}-${i + 1}.mp3`) }))).filter(({ file, kind }) => !existsSync(file) || !fits(file, kind));
await forEachParallel(jobs, async ({ text, kind, file }) => {
  for (let take = 1; take <= TAKES; take++) {
    master(await generate('sound-generation', {
      text, model_id: 'eleven_text_to_sound_v2', prompt_influence: 0.5, duration_seconds: kind.seconds + 1.2,
    }), kind, file);
    if (fits(file, kind)) return console.log(`${file.split('/').pop()}: Versuch ${take}`);
  }
  console.log(`${file.split('/').pop()}: nach ${TAKES} Versuchen nicht passend, bitte Beschreibung ändern`);
});
