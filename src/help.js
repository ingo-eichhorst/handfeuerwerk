// The help menu: settings and the collection of all symbols. How to make a gesture
// stays a secret until its symbol has been found once.
import { poseHands } from './pose.js';
import { pickVoice } from './speech.js';
import { SYMBOLS } from './symbols.js';

const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const PALM = [0, 1, 5, 9, 13, 17];

function drawGesture(canvas, gesture) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  const hands = poseHands(gesture).map((hand) => hand.points);
  const [xs, ys] = ['x', 'y'].map((axis) => hands.flat().map((p) => p[axis]));
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(w / (right - left + 0.5), h / (bottom - top + 0.5), h / 2.6);
  const at = (p) => [w / 2 + (p.x - (left + right) / 2) * scale, h / 2 + (p.y - (top + bottom) / 2) * scale];

  // Paint back to front, each part with a dark rim, so bent and crossed fingers stay readable.
  const parts = hands.flatMap((points) => [
    { ids: PALM, closed: true, width: 0.16 },
    ...FINGERS.map((ids) => ({ ids, width: 0.2 })),
  ].map((part) => ({ ...part, points, z: part.ids.reduce((s, i) => s + points[i].z, 0) / part.ids.length })));
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const { ids, closed, width, points } of parts.sort((a, b) => b.z - a.z)) {
    ctx.beginPath();
    for (const i of ids) ctx.lineTo(...at(points[i]));
    if (closed) ctx.closePath();
    for (const [color, extra] of [['#0b1226', 0.09], ['#f4ead3', 0]]) {
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = (width + extra) * scale;
      ctx.stroke();
      if (closed) ctx.fill();
    }
  }
}

function drawSecret(canvas) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.font = `italic ${h * 0.6}px "IM Fell Double Pica", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f4ead3';
  ctx.fillText('?', w / 2, h / 2);
}

function tile({ emoji, name }) {
  const item = document.createElement('li');
  const gesture = document.createElement('canvas');
  gesture.width = 220;
  gesture.height = 170;
  const [picture, label, state] = ['span', 'b', 'small'].map((tag) => document.createElement(tag));
  picture.textContent = emoji;
  label.textContent = name;
  item.append(gesture, picture, label, state);
  return item;
}

const LABELS = {
  music: (v) => (v ? `${Math.round(v * 100)} %` : 'aus'),
  effects: (v) => (v ? `${Math.round(v * 100)} %` : 'aus'),
  voice: (v) => (v ? `${Math.round(v * 100)} %` : 'aus'),
  seconds: (v) => `${v} Sekunden`,
};

// onSetting(key) runs whenever a slider has been moved.
export function setupHelp(store, onSetting) {
  const dialog = document.getElementById('help');
  const list = dialog.querySelector('ul');
  const count = dialog.querySelector('#count');
  const reset = dialog.querySelector('#reset');
  let tiles;

  function refresh() {
    tiles ??= SYMBOLS.map((symbol) => {
      const item = tile(symbol);
      list.append(item);
      return [symbol, item];
    });
    let found = 0;
    for (const [{ name, geste }, item] of tiles) {
      const known = store.found.has(name);
      const canvas = item.querySelector('canvas');
      if (known) drawGesture(canvas, geste);
      else drawSecret(canvas);
      item.classList.toggle('found', known);
      item.querySelector('small').textContent = known ? '✦ gefunden' : 'noch offen';
      if (known) found++;
    }
    count.textContent = `${found} von ${SYMBOLS.length} gefunden`;
    reset.disabled = found === 0;
    reset.textContent = 'Sammlung zurücksetzen';
    reset.classList.remove('sure');
  }

  // Browsers load their voices late: ask once now, look again when they have arrived.
  const checkVoice = () => {
    dialog.querySelector('#no-voice').hidden = Boolean(pickVoice(speechSynthesis.getVoices()));
  };
  checkVoice();
  speechSynthesis.addEventListener('voiceschanged', checkVoice);

  for (const input of dialog.querySelectorAll('input')) {
    const show = () => { input.nextElementSibling.textContent = LABELS[input.name](input.valueAsNumber); };
    input.value = store.settings[input.name];
    show();
    input.addEventListener('input', show);
    input.addEventListener('change', () => {
      store.set(input.name, input.valueAsNumber);
      onSetting(input.name);
    });
  }

  reset.addEventListener('click', () => {
    if (reset.classList.contains('sure')) {
      store.resetFound();
      refresh();
    } else {
      reset.classList.add('sure');
      reset.textContent = 'Wirklich alles vergessen?';
    }
  });

  document.getElementById('open-help').addEventListener('click', () => {
    refresh();
    dialog.showModal();
  });
  return dialog;
}
