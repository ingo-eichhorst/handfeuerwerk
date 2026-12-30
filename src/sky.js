// The still parts of the sky: star atlas background and hands drawn as constellations.

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12],
  [13, 14], [14, 15], [15, 16], [0, 17], [17, 18], [18, 19], [19, 20], [5, 9], [9, 13], [13, 17],
];
export const TIPS = [4, 8, 12, 16, 20];
const DEPTH = [0, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4]; // steps from the wrist
// A real open hand for the start screen, in palm lengths around the palm.
export const OPEN_HAND = [
  [-0.11, 0.67], [0.33, 0.57], [0.63, 0.28], [0.83, -0.04], [1.04, -0.24],
  [0.4, -0.15], [0.52, -0.62], [0.58, -0.92], [0.62, -1.17],
  [0.13, -0.21], [0.17, -0.74], [0.19, -1.09], [0.21, -1.36],
  [-0.11, -0.19], [-0.14, -0.67], [-0.17, -1], [-0.18, -1.24],
  [-0.32, -0.11], [-0.42, -0.49], [-0.48, -0.73], [-0.53, -0.93],
];

export function drawSky(canvas) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(244, 234, 211, .07)';
  ctx.lineWidth = h / 900;
  const pole = { x: w * 0.68, y: -h * 0.25 };
  for (let r = 0.45; r < 2.4; r += 0.24) {
    ctx.beginPath();
    ctx.arc(pole.x, pole.y, r * h, 0, Math.PI);
    ctx.stroke();
  }
  for (let a = 0.08; a < 1; a += 0.09) {
    ctx.beginPath();
    ctx.moveTo(pole.x + Math.cos(a * Math.PI) * h * 0.45, pole.y + Math.sin(a * Math.PI) * h * 0.45);
    ctx.lineTo(pole.x + Math.cos(a * Math.PI) * h * 2.6, pole.y + Math.sin(a * Math.PI) * h * 2.6);
    ctx.stroke();
  }
  ctx.fillStyle = '#f4ead3';
  for (let i = 0; i < 420; i++) {
    const size = (Math.random() ** 6 * 2.4 + 0.5) * (h / 900);
    ctx.globalAlpha = 0.2 + Math.random() * 0.6;
    ctx.beginPath();
    ctx.arc(Math.random() * w, Math.random() ** 1.4 * h, size, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function star(ctx, { x, y }, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const d = i % 2 ? r * 0.28 : r;
    ctx.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d);
  }
  ctx.fill();
}

// How many joints per finger are lit (0..5) at this progress.
export const litSteps = (progress) => Math.max(0, Math.ceil(progress * 4.6 - 0.3));

// points: 21 screen positions. progress 0..1 lights the constellation from the wrist outwards.
export function drawConstellation(ctx, points, progress) {
  const unit = ctx.canvas.height / 900;
  const lit = (i) => litSteps(progress) > DEPTH[i];
  ctx.lineCap = 'round';
  for (const [a, b] of BONES) {
    const on = lit(b);
    ctx.strokeStyle = on ? '#ffae4a' : 'rgba(244, 234, 211, .5)';
    ctx.lineWidth = (on ? 2.6 : 1.2) * unit;
    ctx.beginPath();
    ctx.moveTo(points[a].x, points[a].y);
    ctx.lineTo(points[b].x, points[b].y);
    ctx.stroke();
  }
  points.forEach((p, i) => {
    ctx.fillStyle = lit(i) ? '#fff1cf' : '#f4ead3';
    star(ctx, p, (TIPS.includes(i) ? 15 : 7) * unit * (lit(i) ? 1.4 : 1));
  });
}
