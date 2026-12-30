import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileName } from '../tools/record-voice.js';
import { NEXT, SAMPLE, allPhrases, announcement, pickVoice } from '../src/speech.js';
import { SYMBOLS } from '../src/symbols.js';

const voice = (name, lang = 'de-DE', localService = true) => ({ name, lang, localService });

test('prefers the high-quality German voice', () => {
  const voices = [voice('Samantha', 'en-US'), voice('Eddy (Deutsch (Deutschland))'), voice('Anna'), voice('Anna (Premium)')];
  assert.equal(pickVoice(voices).name, 'Anna (Premium)');
});

test('prefers a natural voice over the novelty voices of macOS', () => {
  assert.equal(pickVoice([voice('Eddy (Deutsch (Deutschland))'), voice('Grandma (Deutsch (Deutschland))'), voice('Anna')]).name, 'Anna');
});

test('never uses a voice that sends the text to a server', () => {
  assert.equal(pickVoice([voice('Google Deutsch', 'de-DE', false)]), null);
});

test('no German voice, no speech', () => {
  assert.equal(pickVoice([voice('Samantha', 'en-US')]), null);
});

test('everything the oracle can say is on the recording list, once', () => {
  const phrases = allPhrases();
  for (const text of [NEXT, SAMPLE, ...SYMBOLS.map(announcement)]) assert.ok(phrases.includes(text), text);
  assert.equal(new Set(phrases).size, phrases.length);
});

test('every line has its own readable file name', () => {
  const files = allPhrases().map(fileName);
  assert.equal(new Set(files).size, files.length);
  assert.ok(files.every((f) => /^[a-z-]+\.mp3$/.test(f)), files.find((f) => !/^[a-z-]+\.mp3$/.test(f)));
  assert.equal(fileName(announcement(SYMBOLS.find((s) => s.name === 'Glücksschwein'))), 'gluecksschwein.mp3');
});

test('every line has been recorded in its current wording', () => {
  const index = JSON.parse(readFileSync(new URL('../voice/index.json', import.meta.url), 'utf8'));
  const missing = allPhrases().filter((text) => !index[text] || !existsSync(new URL(`../voice/${index[text]}`, import.meta.url)));
  assert.deepEqual(missing, [], 'run tools/record-voice.js, see README');
});
