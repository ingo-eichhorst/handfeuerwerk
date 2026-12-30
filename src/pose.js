// Builds model hands (21 landmarks each) from a gesture spec. The help menu draws them,
// and the tests run them through the real path landmarks -> features -> match.
// Output is what toHands() produces: mirrored view, x right, y down, z away from camera.

const RAD = Math.PI / 180;
const EXT = { 0: 0, h: 0.5, 1: 1 };
const MCP = [[-0.3, 0.95], [-0.06, 1], [0.16, 0.94], [0.36, 0.82]];
const BONES = [[0.45, 0.27, 0.22], [0.5, 0.32, 0.23], [0.46, 0.3, 0.22], [0.36, 0.2, 0.2]];
const THUMB = {
  0: [[-0.22, 0.2, 0.08], [-0.36, 0.45, 0.2], [-0.2, 0.66, 0.36], [0.02, 0.72, 0.4]],
  h: [[-0.22, 0.2, 0.05], [-0.42, 0.45, 0.1], [-0.5, 0.72, 0.12], [-0.5, 0.96, 0.12]],
  1: [[-0.22, 0.2, 0.05], [-0.5, 0.4, 0.08], [-0.8, 0.56, 0.08], [-1.04, 0.7, 0.08]],
};
const LATERAL = { 0: [0, 0, 0, 0], 1: [-18, 0, 18, 36], vulkan: [-14, -14, 16, 16] };
const ANGLE = { up: 90, down: -90, in: 0, out: 180, side: 0, upin: 45, upout: 135, downin: -45, downout: -135 };

function localHand(spec, jitter) {
  const pts = [[0, 0, 0], ...THUMB[spec.fingers[0]].map((p) => [...p])];
  const lateral = LATERAL[spec.spread ?? 0];
  for (let f = 0; f < 4; f++) {
    const bend = 210 - 195 * EXT[spec.fingers[f + 1]];
    let lat = lateral[f];
    if (spec.cross && f === 0) lat = 16;
    if (spec.cross && f === 1) lat = -12;
    let p = [...MCP[f], 0];
    let a = 0;
    pts.push(p);
    BONES[f].forEach((len, j) => {
      a += bend * [0.3, 0.43, 0.27][j];
      p = [
        p[0] + len * Math.sin(lat * RAD) * Math.cos(a * RAD),
        p[1] + len * Math.cos(lat * RAD) * Math.cos(a * RAD),
        p[2] + len * Math.sin(a * RAD),
      ];
      pts.push(p);
    });
  }
  if (spec.pinch) {
    // Bring thumb tip and the pinching fingertips together.
    const tips = spec.pinch.map((k) => 4 + 4 * k);
    const meet = [0, 1, 2].map((c) => tips.reduce((s, t) => s + pts[t][c], 0) / tips.length);
    for (const t of [4, ...tips]) pts[t] = meet.map((v, c) => v + (pts[t][c] - v) * 0.12);
  }
  return pts.map((p) => p.map((v) => v + jitter()));
}

// inward: +1 when "in" means screen-right (hand on the left), -1 otherwise.
function placeHand(spec, right, inward, roll, jitter) {
  const local = localHand(spec, jitter);
  const candidates = [];
  for (const palm of spec.palm ? [spec.palm] : [1, -1]) {
    const angle = (ANGLE[spec.dir] + roll) * RAD;
    const dir = [Math.cos(angle) * inward, Math.sin(angle)];
    // Palm to camera: the right hand's thumb points screen-left.
    const flip = (right ? 1 : -1) * palm;
    const pts = local.map(([x, y, z]) => {
      const lx = x * flip;
      return { x: lx * dir[1] + y * dir[0], y: -(-lx * dir[0] + y * dir[1]), z: -z * palm };
    });
    candidates.push({ points: pts, right });
  }
  const want = { up: -1, down: 1 }[spec.thumb];
  if (!want) return candidates[0];
  const thumbY = (h) => (h.points[4].y - h.points[2].y) * want;
  return candidates.sort((a, b) => thumbY(b) - thumbY(a))[0];
}

const TIP = { thumb: 4, index: 8, middle: 12, pinky: 20, wrist: 0 };
const shift = (h, dx, dy) => {
  const points = h.points.map((p) => ({ x: p.x + dx, y: p.y + dy, z: p.z }));
  return { ...h, points };
};
const center = (h) => {
  const ids = [0, 5, 9, 13, 17];
  return { x: ids.reduce((s, i) => s + h.points[i].x, 0) / 5, y: ids.reduce((s, i) => s + h.points[i].y, 0) / 5 };
};

export function poseHands(gesture, jitter = () => 0) {
  if (gesture.hands.length === 1) return [placeHand(gesture.hands[0], true, -1, 0, jitter)];
  const [sa, sb] = gesture.hands;
  const swapped = Boolean(gesture.cross && !sa.dir.endsWith('in'));
  const build = (roll) => [
    placeHand(sa, swapped, 1, roll, jitter),
    placeHand(sb, !swapped, -1, roll, jitter),
  ];

  if (gesture.touch) {
    let best;
    for (let roll = -30; roll <= 30; roll += 5) {
      const [a, b] = build(roll);
      const pairs = gesture.touch.flatMap((t) => (t === 'frame' ? [[4, 8], [8, 4]] : [[TIP[t], TIP[t]]]));
      const off = (axis) => pairs.reduce((s, [i, j]) => s + a.points[i][axis] - b.points[j][axis], 0) / pairs.length;
      const moved = shift(b, off('x') + 0.05, off('y'));
      const miss = pairs.reduce((s, [i, j]) => s + Math.hypot(a.points[i].x - moved.points[j].x, a.points[i].y - moved.points[j].y), 0);
      const score = miss + Math.abs(roll) / 200;
      if (!best || score < best.score) best = { score, hands: [a, moved] };
    }
    return best.hands;
  }

  const [a, b] = build(0);
  if (gesture.cross && !swapped) {
    const mid = (h) => ({ x: (h.points[5].x + h.points[8].x) / 2, y: (h.points[5].y + h.points[8].y) / 2 });
    return [a, shift(b, mid(a).x - mid(b).x, mid(a).y - mid(b).y)];
  }
  const [ca, cb] = [center(a), center(b)];
  const gap = gesture.gap ?? 1.5;
  return gesture.above
    ? [a, shift(b, ca.x - cb.x + 0.05, ca.y - cb.y + gap)]
    : [a, shift(b, ca.x - cb.x + gap, ca.y - cb.y)];
}
