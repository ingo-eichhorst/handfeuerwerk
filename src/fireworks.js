// Canvas fireworks. Picture rockets are pattern shells: their sparks fly out of one
// explosion point, slow down where the emoji has a point, sink and burn out.

const GOLD = ['rgb(255,210,122)', 'rgb(255,174,74)', 'rgb(255,241,207)'];
const PICTURE = 96; // emoji sampling resolution
const RISE = 1; // seconds a rocket climbs
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Sparks can only shine, so every colour is raised to a glow; black becomes moonlit blue.
function glowing(r, g, b) {
  const max = Math.max(r, g, b);
  if (max < 70) return [92, 108, 178];
  const gain = Math.max(1, 190 / max);
  const grey = (r + g + b) / 3;
  return [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round((grey + (v - grey) * 1.5) * gain))));
}

// Scatters points over a picture (RGBA data): dense along contours, loose inside.
export function pickPoints(data, size) {
  const rgba = (x, y) => {
    const i = (y * size + x) * 4;
    return x < 0 || y < 0 || x >= size || y >= size ? [0, 0, 0, 0] : data.subarray(i, i + 4);
  };
  const candidates = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = rgba(x, y);
      if (c[3] < 200) continue;
      const contour = [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dy]) => {
        const n = rgba(x + dx, y + dy);
        return n[3] < 128 || Math.abs(n[0] - c[0]) + Math.abs(n[1] - c[1]) + Math.abs(n[2] - c[2]) > 170;
      });
      candidates.push({ x, y, contour, order: Math.random() + (contour ? 0 : 1) });
    }
  }
  candidates.sort((a, b) => a.order - b.order);

  const taken = new Uint8Array(size * size);
  const points = [];
  for (const { x, y, contour } of candidates) {
    const r = contour ? 1 : 2;
    let free = true;
    for (let j = Math.max(0, y - r); free && j <= Math.min(size - 1, y + r); j++) {
      for (let i = Math.max(0, x - r); i <= Math.min(size - 1, x + r); i++) if (taken[j * size + i]) { free = false; break; }
    }
    if (!free) continue;
    taken[y * size + x] = 1;
    const [r8, g8, b8] = rgba(x, y);
    points.push({
      x: (x + rand(0, 1)) / size - 0.5,
      y: (y + rand(0, 1)) / size - 0.5,
      color: `rgb(${glowing(r8, g8, b8).map((v) => Math.min(255, Math.round(v / 24) * 24))})`,
    });
  }
  return points;
}

// The emoji as spark points plus its most common strong colours for the other rockets.
export function readEmoji(emoji) {
  const canvas = new OffscreenCanvas(PICTURE, PICTURE);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.font = `${PICTURE * 0.78}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, PICTURE / 2, PICTURE * 0.55);
  const points = pickPoints(ctx.getImageData(0, 0, PICTURE, PICTURE).data, PICTURE);

  const strong = new Map();
  for (const { color } of points) {
    const rgb = color.match(/\d+/g).map(Number);
    if (Math.max(...rgb) - Math.min(...rgb) > 90) strong.set(color, (strong.get(color) ?? 0) + 1);
  }
  const palette = [...strong].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([color]) => color);
  return { points, palette: [...palette, ...GOLD] };
}

// With drag k a spark travels v/k in total, so v = k * distance stops it at its point.
export function pictureSparks(points, at, size, unit) {
  const drag = 3.6;
  return points.map((p) => ({
    x: at.x, y: at.y, vx: p.x * size * drag, vy: p.y * size * drag,
    age: 0, life: rand(2.6, 3.7), drag, fall: 16 * drag * unit, color: p.color, size: size / 190,
  }));
}

// Moves a spark: drag brakes it, gravity pulls it to a steady sinking speed.
export function fly(s, dt) {
  const slow = Math.exp(-s.drag * dt);
  const sink = s.fall / s.drag;
  s.x += (s.vx * (1 - slow)) / s.drag;
  s.y += sink * dt + ((s.vy - sink) * (1 - slow)) / s.drag;
  s.vx *= slow;
  s.vy = sink + (s.vy - sink) * slow;
  s.age += dt;
}

export class Fireworks {
  // on.launch({ x, picture }) and on.burst({ x, kind }) fire with x from -1 to 1.
  constructor(canvas, on) {
    this.canvas = canvas;
    this.on = on;
    this.ctx = canvas.getContext('2d');
    this.trails = document.createElement('canvas');
    this.trailCtx = this.trails.getContext('2d');
    this.clear();
  }

  clear() {
    this.time = 0;
    this.queue = [];
    this.rockets = [];
    this.sparks = [];
    this.flashes = [];
    this.glows = new Map();
    this.fitTrails();
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  fitTrails() {
    this.trails.width = this.canvas.width;
    this.trails.height = this.canvas.height;
  }

  // Plays one show of about `seconds`; the first rockets rise from `origins` (the fingertips).
  show(emoji, origins, seconds) {
    this.clear();
    const { width: w, height: h } = this.canvas;
    const { points, palette } = readEmoji(emoji);
    const big = Math.min(w * 0.85, h * 0.8);
    const ground = () => ({ x: rand(0.25, 0.75) * w, y: h + 10 });
    const rocket = (t, from, x, y, picture) =>
      this.queue.push({ t, from, to: { x: x * w, y: y * h }, palette, picture, bend: rand(-30, 30), age: 0 });
    const emojiShell = (t, x, y, size, from = ground()) => rocket(t, from, x, y, { points, size });
    const beside = () => (Math.random() < 0.5 ? rand(0.05, 0.24) : rand(0.76, 0.95));

    const middle = { x: 0, y: 0 };
    for (const o of origins) {
      middle.x += o.x / origins.length;
      middle.y += o.y / origins.length;
    }
    emojiShell(0, 0.5, 0.34, big, middle);
    origins.forEach((o, i) => rocket(0.12 + i * 0.09, o, beside(), rand(0.1, 0.45)));

    // Until the finale the picture returns every few seconds, by turns as a pair and alone.
    // Ordinary shells keep out of the way of whatever is up at the time.
    let pair = false;
    let next = 3.6;
    for (let t = 1.6; t < seconds - 4; t += 0.5) {
      if (t >= next && t < seconds - 6.3) {
        pair = !pair;
        next += 3.8;
        if (pair) {
          emojiShell(t, 0.22, 0.3, big * 0.62);
          emojiShell(t + 0.5, 0.78, 0.27, big * 0.62);
        } else emojiShell(t, 0.5, 0.34, big);
      }
      rocket(t, ground(), pair ? rand(0.42, 0.58) : beside(), rand(0.08, 0.42));
    }
    emojiShell(seconds - 4.2, 0.5, 0.33, big);
    emojiShell(seconds - 3.7, 0.15, 0.3, big * 0.5);
    emojiShell(seconds - 3.5, 0.85, 0.28, big * 0.5);
    for (let i = 0; i < 10; i++) rocket(seconds - 3.4 + i * 0.13, ground(), rand(0.06, 0.94), rand(0.06, 0.5));
  }

  side = (x) => (x / this.canvas.width) * 2 - 1;

  explode({ to, palette, picture }) {
    const unit = this.canvas.height / 1000;
    const kind = picture ? 'picture' : pick(['ball', 'ball', 'ring', 'willow']);
    this.flashes.push({ ...to, age: 0, color: palette[0], r: (picture ? 720 : 360) * unit });
    this.on.burst({ x: this.side(to.x), kind });
    if (picture) {
      this.sparks.push(...pictureSparks(picture.points, to, picture.size, unit));
      return;
    }
    const colors = kind === 'willow' ? GOLD : [pick(palette), pick(palette)];
    const drag = kind === 'willow' ? 1.6 : 2.2;
    const speed = rand(330, 500) * unit;
    const count = kind === 'ring' ? 60 : 120;
    const tilt = rand(0.35, 1);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const v = speed * (kind === 'ring' ? 1 : Math.sqrt(Math.random()));
      this.sparks.push({
        ...to, vx: Math.cos(a) * v, vy: Math.sin(a) * v * (kind === 'ring' ? tilt : 1),
        age: 0, life: rand(0.9, 1.4) * (kind === 'willow' ? 1.7 : 1),
        drag, fall: 170 * unit, color: pick(colors), size: 2.6 * unit,
      });
    }
  }

  climb(r, dt) {
    const unit = this.canvas.height / 1000;
    r.age += dt;
    const p = Math.min(1, r.age / RISE);
    const rise = 1 - (1 - p) ** 2;
    const x = r.from.x + (r.to.x - r.from.x) * rise + Math.sin(p * Math.PI) * r.bend * unit;
    const y = r.from.y + (r.to.y - r.from.y) * rise;
    this.streak(r.x ?? x, r.y ?? y, x, y, GOLD[0], (r.picture ? 5 : 3) * unit, 1);
    this.glow(x, y, (r.picture ? 26 : 15) * unit, GOLD[2], 1);
    r.x = x;
    r.y = y;
    for (let i = r.picture ? 4 : 1; i > 0; i--) {
      this.sparks.push({
        x, y, vx: rand(-45, 45) * unit, vy: rand(20, 130) * unit,
        age: 0, life: rand(0.25, 0.7), drag: 1, fall: 120 * unit, color: pick(GOLD), size: 1.8 * unit,
      });
    }
    if (p === 1) this.explode(r);
    return p < 1;
  }

  // The fading light trail behind anything that moves.
  streak(x0, y0, x1, y1, color, width, alpha) {
    const ctx = this.trailCtx;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  // A burning point: white-hot core with a coloured halo, prepared once per colour.
  glow(x, y, r, color, alpha) {
    let sprite = this.glows.get(color);
    if (!sprite) {
      sprite = new OffscreenCanvas(32, 32);
      const g = sprite.getContext('2d');
      const light = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      const rgb = color.slice(4, -1);
      light.addColorStop(0, `rgb(${rgb.split(',').map((v) => Math.round(+v * 0.45 + 140))})`);
      light.addColorStop(0.14, `rgba(${rgb}, 1)`);
      light.addColorStop(0.32, `rgba(${rgb}, .75)`);
      light.addColorStop(0.5, `rgba(${rgb}, .16)`);
      light.addColorStop(1, `rgba(${rgb}, 0)`);
      g.fillStyle = light;
      g.fillRect(0, 0, 32, 32);
      this.glows.set(color, sprite);
    }
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
  }

  frame(dt) {
    const { ctx, trailCtx, canvas } = this;
    if (this.trails.width !== canvas.width || this.trails.height !== canvas.height) this.fitTrails();
    this.time += dt;
    this.queue = this.queue.filter((r) => {
      if (r.t > this.time) return true;
      this.rockets.push(r);
      this.on.launch({ x: this.side(r.from.x), picture: Boolean(r.picture) });
      return false;
    });

    trailCtx.globalCompositeOperation = 'destination-out';
    trailCtx.globalAlpha = 1 - Math.exp(-dt * 7);
    trailCtx.fillRect(0, 0, canvas.width, canvas.height);
    trailCtx.globalCompositeOperation = 'source-over';
    trailCtx.lineCap = 'round';

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.trails, 0, 0);
    ctx.globalCompositeOperation = 'lighter';

    this.flashes = this.flashes.filter((f) => {
      f.age += dt;
      const strength = Math.max(0, 1 - f.age / 0.4);
      const light = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      light.addColorStop(0, f.color);
      light.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.22 * strength;
      ctx.fillStyle = light;
      ctx.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
      this.glow(f.x, f.y, f.r * 0.3 * strength, GOLD[2], strength);
      return f.age < 0.4;
    });

    this.rockets = this.rockets.filter((r) => this.climb(r, dt));

    this.sparks = this.sparks.filter((s) => {
      const { x, y } = s;
      fly(s, dt);
      const left = 1 - s.age / s.life;
      if (left <= 0) return false;
      const flicker = left < 0.3 ? rand(0.25, 1) : rand(0.85, 1); // sparks sputter before they die
      const alpha = Math.min(1, left * 3) * flicker;
      this.streak(x, y, s.x, s.y, s.color, s.size, alpha * 0.7);
      this.glow(s.x, s.y, s.size * 3.2, s.color, alpha);
      return true;
    });
  }
}
