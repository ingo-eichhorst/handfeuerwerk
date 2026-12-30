import test from 'node:test';
import assert from 'node:assert/strict';
import { SYMBOLS } from '../src/symbols.js';
import { describeHands, toHands } from '../src/features.js';
import { gestureCosts, bestSymbol } from '../src/match.js';
import { poseHands } from '../src/pose.js';

const recognise = (hands) => bestSymbol(gestureCosts(describeHands(hands)));

function noise(seed, amount) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 2 ** 32 - 0.5) * 2 * amount;
  };
}

test('knows more than 100 symbols, each complete and unique', () => {
  assert.ok(SYMBOLS.length > 100, `only ${SYMBOLS.length}`);
  for (const key of ['name', 'emoji', 'spruch']) {
    assert.equal(new Set(SYMBOLS.map((s) => s[key])).size, SYMBOLS.length, `duplicate or missing ${key}`);
    assert.ok(SYMBOLS.every((s) => s[key]?.length > 0), `empty ${key}`);
  }
});

test('covers one-handed and two-handed gestures', () => {
  for (const n of [1, 2]) assert.ok(SYMBOLS.filter((s) => s.geste.hands.length === n).length > 30);
});

test('every symbol is reachable: its own gesture is recognised as that symbol', () => {
  const wrong = SYMBOLS.map((s) => [s.name, recognise(poseHands(s.geste)).name]).filter(([a, b]) => a !== b);
  assert.deepEqual(wrong, []);
});

test('recognition survives shaky landmarks', () => {
  let hits = 0;
  let total = 0;
  const misses = {};
  for (const s of SYMBOLS) {
    for (let seed = 1; seed <= 20; seed++) {
      const got = recognise(poseHands(s.geste, noise(seed * 7919, 0.05))).name;
      total++;
      if (got === s.name) hits++;
      else (misses[s.name] ??= new Set()).add(got);
    }
  }
  assert.ok(hits / total > 0.93, `${((100 * hits) / total).toFixed(1)} % ${JSON.stringify(misses, (k, v) => (v instanceof Set ? [...v] : v))}`);
});

test('one-handed gestures work with the left hand too', () => {
  const mirror = (h) => ({ points: h.points.map((p) => ({ ...p, x: -p.x })), right: !h.right });
  for (const s of SYMBOLS.filter((x) => x.geste.hands.length === 1)) {
    assert.equal(recognise(poseHands(s.geste).map(mirror)).name, s.name);
  }
});

test('position and size in the picture do not matter', () => {
  for (const s of SYMBOLS) {
    const moved = poseHands(s.geste).map((h) => ({
      ...h,
      points: h.points.map((p) => ({ x: 0.4 + p.x * 0.08, y: 0.6 + p.y * 0.08, z: p.z * 0.08 })),
    }));
    assert.equal(recognise(moved).name, s.name);
  }
});

const raw = (x, y) => Array.from({ length: 21 }, (_, i) => ({ x: x + i * 0.005, y: y - i * 0.01, z: 0 }));
const result = (...hands) => ({
  landmarks: hands.map(([pts]) => pts),
  handedness: hands.map(([, name]) => [{ categoryName: name }]),
});

test('toHands mirrors the picture, corrects the aspect ratio and sorts left to right', () => {
  const hands = toHands(result([raw(0.2, 0.5), 'Right'], [raw(0.7, 0.5), 'Left']), 2);
  assert.deepEqual(hands.map((h) => h.right), [false, true]);
  assert.ok(Math.abs(hands[1].points[0].x - 1.6) < 1e-9);
  assert.equal(hands[1].points[0].y, 0.5);
});

test('toHands drops a hand that was detected twice', () => {
  assert.equal(toHands(result([raw(0.4, 0.5), 'Right'], [raw(0.401, 0.501), 'Left']), 1).length, 1);
});

test('stacked hands are not mistaken for crossed ones', () => {
  for (const s of SYMBOLS.filter((x) => x.geste.above)) {
    const [a, b] = poseHands(s.geste);
    assert.equal(describeHands([{ ...a, right: true }, { ...b, right: false }]).relation.cross, 0, s.name);
  }
});
