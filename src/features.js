// Turns MediaPipe hand landmarks into the few numbers a gesture is described by.
// Landmarks: 0 wrist, 1-4 thumb, 5-8 index, 9-12 middle, 13-16 ring, 17-20 pinky.

const clamp = (v) => Math.min(1, Math.max(0, v));
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a) => Math.hypot(a.x, a.y, a.z);
const dist = (a, b) => len(sub(a, b));
const flat = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, b) => (Math.acos(Math.min(1, Math.max(-1, dot(a, b) / (len(a) * len(b) || 1)))) * 180) / Math.PI;
const unit = (from, to) => {
  const l = flat(from, to) || 1;
  return { x: (to.x - from.x) / l, y: (from.y - to.y) / l }; // y points up
};

export function center(points) {
  const ids = [0, 5, 9, 13, 17];
  return {
    x: ids.reduce((s, i) => s + points[i].x, 0) / 5,
    y: ids.reduce((s, i) => s + points[i].y, 0) / 5,
  };
}

// Palm length on screen; the palm's width stands in when the hand is foreshortened.
export const palmSize = (points) => Math.max(flat(points[0], points[9]), 1.4 * flat(points[5], points[17]), 1e-6);

// MediaPipe result -> hands as seen in a mirror, sorted from screen-left to screen-right.
export function toHands(result, aspect) {
  const hands = result.landmarks.map((lm, i) => ({
    points: lm.map((p) => ({ x: (1 - p.x) * aspect, y: p.y, z: p.z * aspect })),
    right: result.handedness[i][0].categoryName === 'Right',
  }));
  if (hands.length === 2) {
    const [a, b] = hands;
    const apart = a.points.reduce((s, p, i) => s + flat(p, b.points[i]), 0) / 21;
    if (apart < 0.25 * palmSize(a.points)) hands.pop();
  }
  return hands.sort((a, b) => center(a.points).x - center(b.points).x);
}

// Uses the picture landmarks throughout: MediaPipe's world landmarks report clearly
// straight fingers as bent by up to 170 degrees.
function handFeatures({ points, right }) {
  const size = palmSize(points);

  // Finger extension: total bend along the finger, 1 = straight, 0 = curled in.
  const fingers = [5, 9, 13, 17].map((m) => {
    const chain = [0, m, m + 1, m + 2, m + 3].map((i) => points[i]);
    let bend = 0;
    for (let j = 0; j < 3; j++) bend += angle(sub(chain[j + 1], chain[j]), sub(chain[j + 2], chain[j + 1]));
    return clamp((185 - bend) / 150);
  });
  const reach = dist(points[4], points[17]) / (dist(points[5], points[17]) || 1e-6);
  const thumb = clamp((reach - 0.9) / 0.9);

  const ray = [5, 9, 13, 17].map((m) => sub(points[m + 3], points[m]));
  const spread = [0, 1, 2].map((i) =>
    Math.min(fingers[i], fingers[i + 1]) < 0.35 ? null : clamp((angle(ray[i], ray[i + 1]) - 2) / 8));

  const across = sub(points[17], points[5]);
  const order = dot(sub(points[12], points[8]), across) / (dot(across, across) || 1e-6);
  const cross = fingers[0] > 0.6 && fingers[1] > 0.6 ? clamp((0.1 - order) / 0.2) : 0;

  const pinch = [8, 12, 16, 20].map((t, i) =>
    clamp((0.55 - dist(points[4], points[t]) / size) / 0.3) * clamp(fingers[i] * 4));

  const u = sub(points[5], points[0]);
  const v = sub(points[17], points[0]);
  const turn = (u.x * v.y - u.y * v.x) / (palmSize(points) ** 2 * 0.4);
  const palm = Math.max(-1, Math.min(1, right ? turn : -turn)); // 1 = palm to camera, -1 = back

  const knuckles = { x: 0, y: 0 };
  for (const m of [5, 9, 13, 17]) {
    knuckles.x += points[m].x / 4;
    knuckles.y += points[m].y / 4;
  }
  return {
    fingers: [thumb, ...fingers],
    dir: unit(points[0], knuckles),
    thumbDir: unit(points[2], points[4]),
    spread, cross, pinch, palm,
  };
}

function intersects(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
}

function relation(a, b) {
  const [p, q] = [a.points, b.points];
  const size = (palmSize(p) + palmSize(q)) / 2;
  const [ca, cb] = [center(p), center(q)];
  const swapped = a.right && !b.right && cb.x - ca.x > 0.5 * size;
  const near = (i, j) => clamp((0.9 - flat(p[i], q[j]) / size) / 0.5);
  return {
    gap: Math.min(3.5, flat(ca, cb) / size),
    above: Math.max(-1, Math.min(1, (cb.y - ca.y) / size)), // 1 = a above b
    touch: {
      thumb: near(4, 4), index: near(8, 8), middle: near(12, 12), pinky: near(20, 20), wrist: near(0, 0),
      frame: (near(4, 8) + near(8, 4)) / 2,
    },
    // Crossed: either the index fingers form an X or left and right hand swapped sides.
    cross: intersects(p[5], p[8], q[5], q[8]) || swapped ? 1 : 0,
  };
}

export function describeHands(hands) {
  return {
    hands: hands.map(handFeatures),
    relation: hands.length === 2 ? relation(hands[0], hands[1]) : null,
  };
}
