// Rockets and bangs are recordings (tools/record-sounds.js), chimes and the quiet music are
// synthesised in the browser.

const rand = (a, b) => a + Math.random() * (b - a);
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

const EIGHTH = 0.42; // seconds
const CHORDS = [[48, 55, 64, 71], [45, 52, 60, 67], [41, 48, 57, 64], [43, 50, 59, 62]]; // Cmaj7 Am7 Fmaj7 G
const FIGURE = [0, 2, 1, 3, 2, 1, 3, 2];
const CHIME = [72, 76, 79, 83, 88];

// Recorded variants per kind and how loud they play next to each other.
export const SOUNDS = {
  launch: { count: 4, volume: 0.25 },
  whistle: { count: 4, volume: 0.3 },
  ball: { count: 5, volume: 0.5 },
  ring: { count: 3, volume: 0.5 },
  willow: { count: 4, volume: 0.55 },
  picture: { count: 4, volume: 1 },
};

// A random index below count that differs from the last one.
export function pickOther(count, last) {
  if (last === undefined) return Math.floor(Math.random() * count);
  return (last + 1 + Math.floor(Math.random() * (count - 1))) % count;
}

export class Sound {
  constructor(ctx) {
    this.ctx = ctx;
    this.master = new GainNode(ctx, { gain: 0.9 });
    this.speech = new GainNode(ctx); // past the master, so ducking does not touch the voice
    this.speech.connect(ctx.destination);
    this.master
      .connect(new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 8, attack: 0.003, release: 0.25 }))
      .connect(new GainNode(ctx, { gain: 0.7 })) // headroom, so the finale does not clip
      .connect(ctx.destination);

    this.samples = {};
    this.last = {};
    this.effects = new GainNode(ctx);
    this.effects.connect(this.master);
    this.musicVolume = new GainNode(ctx);
    this.musicVolume.connect(this.master);
    this.musicBus = new GainNode(ctx, { gain: 0 }); // fades the music in and out
    this.musicBus.connect(this.musicVolume);

    // Echo of an open field: two seconds of decaying noise.
    const field = this.makeNoise(2.2, (t) => (1 - t / 2.2) ** 4);
    const echoInto = (bus) => {
      const echo = new ConvolverNode(ctx, { buffer: field });
      echo.connect(new GainNode(ctx, { gain: 0.5 })).connect(bus);
      return echo;
    };
    this.echo = echoInto(this.effects);
    this.musicBus.connect(new GainNode(ctx, { gain: 0.6 })).connect(echoInto(this.musicVolume));
    this.step = 0;
  }

  makeNoise(seconds, envelope) {
    const { sampleRate } = this.ctx;
    const buffer = new AudioBuffer({ length: seconds * sampleRate, sampleRate });
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = rand(-1, 1) * envelope(i / sampleRate);
    return buffer;
  }

  async load() {
    await Promise.all(Object.entries(SOUNDS).map(async ([kind, { count }]) => {
      this.samples[kind] = await Promise.all(Array.from({ length: count }, async (_, i) => {
        const response = await fetch(`sounds/${kind}-${i + 1}.mp3`);
        return this.ctx.decodeAudioData(await response.arrayBuffer());
      }));
    }));
  }

  tone(at, seconds, frequency, target, type = 'sine') {
    const osc = new OscillatorNode(this.ctx, { type, frequency });
    osc.connect(target);
    osc.start(at);
    osc.stop(at + seconds);
    return osc;
  }

  // Plays a variant at a slightly different pitch and strength each time; x from -1 to 1.
  play(kind, x) {
    const { count, volume } = SOUNDS[kind];
    this.last[kind] = pickOther(count, this.last[kind]);
    const buffer = this.samples[kind][this.last[kind]];
    const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rand(0.86, 1.14) });
    const pan = new StereoPannerNode(this.ctx, { pan: x * 0.8 });
    source.connect(new GainNode(this.ctx, { gain: volume * rand(0.7, 1) })).connect(pan).connect(this.effects);
    pan.connect(new GainNode(this.ctx, { gain: 0.25 })).connect(this.echo);
    source.start();
  }

  launch({ x, picture }) {
    this.play(picture ? 'whistle' : 'launch', x);
  }

  burst({ x, kind }) {
    this.play(kind, x);
  }

  pluck(at, note, level, target) {
    for (const [ratio, share, decay] of [[1, 1, 1.6], [4, 0.14, 0.35]]) {
      const gain = new GainNode(this.ctx, { gain: 0 });
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(level * share, at + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      gain.connect(target);
      this.tone(at, decay, hz(note) * ratio, gain);
    }
  }

  // Rises step by step while the constellation lights up (step 0..4).
  chime(step) {
    this.pluck(this.ctx.currentTime, CHIME[step], 0.2, this.effects);
  }

  // Quiet music box over soft chords, composed as it goes.
  compose(until) {
    while (this.nextNote < until) {
      const at = this.nextNote;
      const beat = this.step % 8;
      const chord = CHORDS[Math.floor(this.step / 8) % CHORDS.length];
      if (beat === 0) {
        const length = EIGHTH * 8;
        const soft = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 750 });
        const pad = new GainNode(this.ctx, { gain: 0 });
        pad.gain.setValueAtTime(0, at);
        pad.gain.linearRampToValueAtTime(0.07, at + length * 0.4);
        pad.gain.linearRampToValueAtTime(0, at + length * 1.3);
        soft.connect(pad).connect(this.musicBus);
        for (const note of chord) this.tone(at, length * 1.3, hz(note), soft, 'triangle').detune.value = rand(-5, 5);
      }
      if (beat % 2 === 0 || Math.random() < 0.55) {
        this.pluck(at, chord[FIGURE[beat]] + (Math.random() < 0.2 ? 24 : 12), beat === 0 ? 0.13 : rand(0.06, 0.1), this.musicBus);
      }
      this.nextNote += EIGHTH;
      this.step++;
    }
  }

  fade(gain, value, seconds) {
    gain.cancelScheduledValues(this.ctx.currentTime);
    gain.setTargetAtTime(value, this.ctx.currentTime, seconds / 3);
  }

  music(on) {
    clearInterval(this.timer);
    this.fade(this.musicBus.gain, on ? 1 : 0, on ? 2 : 0.6);
    if (!on) return;
    this.nextNote = this.ctx.currentTime + 0.1;
    const ahead = () => this.compose(this.ctx.currentTime + 1.5); // background tabs only tick once a second
    ahead();
    this.timer = setInterval(ahead, 300);
  }

  // music and effects from 0 to 1.
  volume({ music, effects }) {
    this.fade(this.musicVolume.gain, music * 1.4, 0.2);
    this.fade(this.effects.gain, effects, 0.2);
  }

  // Plays a recorded line (encoded audio) and keeps everything else down meanwhile.
  async say(audio, volume) {
    const buffer = await this.ctx.decodeAudioData(audio);
    this.hush();
    this.speech.gain.value = volume;
    this.line = new AudioBufferSourceNode(this.ctx, { buffer });
    this.line.connect(this.speech);
    this.line.onended = () => this.duck(false);
    this.line.start();
    this.duck(true);
  }

  hush() {
    if (!this.line) return;
    this.line.onended = null;
    this.line.stop();
    this.line = null;
    this.duck(false);
  }

  // Turns everything down while the oracle speaks.
  duck(speaking) {
    this.fade(this.master.gain, speaking ? 0.3 : 0.9, 0.5);
  }
}
