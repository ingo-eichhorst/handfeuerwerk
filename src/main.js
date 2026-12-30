import { FilesetResolver, HandLandmarker } from '../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs';
import { toHands } from './features.js';
import { Fireworks } from './fireworks.js';
import { setupHelp } from './help.js';
import { Hold } from './hold.js';
import { OPEN_HAND, TIPS, drawConstellation, drawSky, litSteps } from './sky.js';
import { Sound } from './sound.js';
import { NEXT, SAMPLE, announcement, speak } from './speech.js';
import { Store } from './store.js';

const REVEAL_SECONDS = 1; // name and saying appear when the first picture bursts
const SPEAK_SECONDS = 2; // the voice waits until the first bang has faded
const NEXT_SECONDS = 3;

const $ = (id) => document.getElementById(id);
const [video, sky, handsCanvas, main] = [$('camera'), $('sky'), $('hands'), document.querySelector('main')];
const handsCtx = handsCanvas.getContext('2d');
const fireworks = new Fireworks($('fireworks'), {
  launch: (rocket) => sound.launch(rocket),
  burst: (shell) => sound.burst(shell),
});
const hold = new Hold();
const store = new Store(localStorage);
const talk = (text) => speak(text, store.settings.voice, sound);
const help = setupHelp(store, (setting) => {
  prepareSound();
  if (setting === 'effects') sound.chime(2);
  if (setting === 'voice') talk(SAMPLE);
});

let landmarker;
let sound;
let phase = 'start';
let symbol = null;
let showSeconds = 0;
let spoken = false;
let chimed = 0;
let lastFrame = 0;
let lastVideoTime = -1;

// Browsers only allow sound after a click, so this must not run any earlier.
function prepareSound() {
  sound ??= new Sound(new AudioContext());
  sound.volume(store.settings);
}

function write(title, text) {
  if ($('title').textContent === title && $('text').textContent === text) return;
  const newTitle = $('title').textContent !== title;
  $('title').textContent = title;
  $('text').textContent = text;
  if (newTitle) {
    main.classList.remove('enter');
    void main.offsetWidth; // restart the entrance animation
    main.classList.add('enter');
  }
}

function enter(next) {
  phase = next;
  document.body.dataset.phase = next;
}

function resize() {
  const scale = Math.min(devicePixelRatio, 1.5);
  for (const canvas of [sky, handsCanvas, fireworks.canvas]) {
    canvas.width = innerWidth * scale;
    canvas.height = innerHeight * scale;
  }
  drawSky(sky);
  if (phase === 'start') {
    const { width: w, height: h } = handsCanvas;
    const size = Math.min(h * 0.2, w * 0.2);
    drawConstellation(handsCtx, OPEN_HAND.map(([x, y]) => ({ x: w * 0.7 + x * size, y: h * 0.38 + y * size })), 0.8);
  }
}

// Mirrored picture coordinates (x: 0..aspect, y: 0..1) -> canvas, matching object-fit: cover.
function toScreen(p) {
  const { width: w, height: h } = handsCanvas;
  const aspect = video.videoWidth / video.videoHeight;
  const scale = Math.max(h, w / aspect);
  return { x: w / 2 + (p.x - aspect / 2) * scale, y: h / 2 + (p.y - 0.5) * scale };
}

function scan() {
  if (video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  // Not the animation frame's time: that can lie before the warm-up run, and MediaPipe
  // gives up for good when time runs backwards.
  const now = performance.now();
  const hands = toHands(landmarker.detectForVideo(video, now), video.videoWidth / video.videoHeight);
  const held = hold.update(hands, now);

  handsCtx.clearRect(0, 0, handsCanvas.width, handsCanvas.height);
  for (const h of hands) drawConstellation(handsCtx, h.points.map(toScreen), held.progress);
  write('Zeig dem Himmel ein Zeichen.', held.progress > 0.15
    ? 'Stillhalten …'
    : 'Eine Hand oder beide. Kurz stillhalten, dann steigt dein Symbol auf.');

  const steps = litSteps(held.progress);
  if (steps > chimed) sound.chime(steps - 1);
  chimed = steps;

  if (held.symbol) {
    symbol = held.symbol;
    store.find(symbol.name);
    showSeconds = store.settings.seconds;
    spoken = false;
    chimed = 0;
    sound.music(false);
    hold.reset();
    main.classList.add('hidden');
    fireworks.show(symbol.emoji, hands.flatMap((h) => TIPS.map((i) => toScreen(h.points[i]))), showSeconds);
    enter('show');
  }
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (help.open && phase === 'scan') hold.reset(); // nobody poses while reading
  else if (phase === 'scan') scan();
  else {
    // The show runs on the fireworks' own clock, so text and rockets stay in step on slow machines.
    fireworks.frame(dt);
    const t = fireworks.time;
    if (phase === 'show' && t > REVEAL_SECONDS && main.classList.contains('hidden')) {
      main.classList.remove('hidden');
      write(symbol.name, symbol.spruch);
    }
    if (phase === 'show' && t > SPEAK_SECONDS && !spoken) {
      spoken = true;
      talk(announcement(symbol));
    }
    if (phase === 'show' && t > showSeconds) {
      write(NEXT, '');
      talk(NEXT);
      sound.music(true);
      enter('next');
    }
    if (phase === 'next' && t > showSeconds + NEXT_SECONDS) {
      fireworks.clear();
      enter('scan');
    }
  }
  requestAnimationFrame(tick);
}

async function loadModel() {
  const files = await FilesetResolver.forVisionTasks('node_modules/@mediapipe/tasks-vision/wasm');
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: 'models/hand_landmarker.task', delegate },
    runningMode: 'VIDEO',
    numHands: 2,
  });
  try {
    return await HandLandmarker.createFromOptions(files, options('GPU'));
  } catch {
    return HandLandmarker.createFromOptions(files, options('CPU'));
  }
}

const CAMERA_ERRORS = {
  NotAllowedError: 'Der Browser darf nicht auf die Kamera zugreifen. Erlaube den Zugriff über das Symbol in der Adressleiste und versuch es noch einmal.',
  NotFoundError: 'Es ist keine Kamera angeschlossen. Schließ eine an und versuch es noch einmal.',
  NotReadableError: 'Die Kamera wird gerade von einem anderen Programm benutzt. Schließ es und versuch es noch einmal.',
};

$('start').addEventListener('click', async () => {
  const button = $('start');
  button.disabled = true;
  button.textContent = 'Der Himmel wird dunkel …';
  prepareSound();
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, facingMode: 'user' } });
    await video.play();
    const [model] = await Promise.all([landmarker ?? loadModel(), sound.load()]);
    landmarker = model;
    landmarker.detectForVideo(video, performance.now()); // the first run compiles shaders and may take seconds
    sound.music(true);
    enter('scan');
    requestAnimationFrame(tick);
  } catch (error) {
    console.error(error);
    $('text').textContent = CAMERA_ERRORS[error.name]
      ?? 'Das Feuerwerk konnte nicht vollständig geladen werden. Prüfe die Verbindung und lade die Seite neu.';
    button.disabled = false;
    button.textContent = 'Kamera einschalten';
  }
});

addEventListener('resize', resize);
resize();
