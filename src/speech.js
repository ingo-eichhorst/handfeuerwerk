// Reads the oracle aloud: with the recordings made by record-voice.js if there are any,
// otherwise with a German voice the browser finds on this computer.
import { SYMBOLS } from './symbols.js';

export const NEXT = 'Wer ist als Nächstes dran?';
export const SAMPLE = 'So klingt das Orakel.';
export const announcement = ({ name, spoken = name, spruch }) => `${spoken}. ${spruch}`;
export const allPhrases = () => [NEXT, SAMPLE, ...SYMBOLS.map(announcement)];

const GOOD = /premium|enhanced|erweitert/i;
const NATURAL = /^(anna|petra|viktor|markus|yannick|helena|microsoft)/i;

// Only local voices: Chrome's "Google Deutsch" would send the text to a server.
export function pickVoice(voices) {
  const score = (v) => (GOOD.test(v.name) ? 2 : 0) + (NATURAL.test(v.name) ? 1 : 0);
  return voices
    .filter((v) => v.localService && v.lang.toLowerCase().startsWith('de'))
    .sort((a, b) => score(b) - score(a))[0] ?? null;
}

async function recording(text) {
  try {
    const index = await (await fetch('voice/index.json', { cache: 'no-store' })).json();
    return index[text] && await (await fetch(`voice/${index[text]}`)).arrayBuffer();
  } catch {
    return null; // nothing recorded yet
  }
}

let utterance; // kept, because Chrome drops the end event of a collected utterance

function browserVoice(text, volume, sound) {
  const voice = pickVoice(speechSynthesis.getVoices());
  if (!voice) return;
  utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.95;
  utterance.volume = volume;
  utterance.onstart = () => sound.duck(true);
  utterance.onend = utterance.onerror = () => sound.duck(false);
  speechSynthesis.speak(utterance);
}

let latest;

export async function speak(text, volume, sound) {
  latest = text;
  speechSynthesis.cancel();
  sound.hush();
  if (!volume) return;
  const audio = await recording(text);
  if (latest !== text) return; // something newer is being said by now
  if (audio) await sound.say(audio, volume);
  else browserVoice(text, volume, sound);
}
