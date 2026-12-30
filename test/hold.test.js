import test from 'node:test';
import assert from 'node:assert/strict';
import { Hold } from '../src/hold.js';
import { SYMBOLS } from '../src/symbols.js';
import { poseHands } from '../src/pose.js';

const pose = (name) => poseHands(SYMBOLS.find((s) => s.name === name).geste);
const moved = (hands, dx) => hands.map((h) => ({ ...h, points: h.points.map((p) => ({ ...p, x: p.x + dx })) }));

// Feeds frames at 25 fps and returns the first symbol with its time.
function run(frameAt, until = 4000) {
  const hold = new Hold();
  for (let t = 0; t <= until; t += 40) {
    const { symbol } = hold.update(frameAt(t), t);
    if (symbol) return { name: symbol.name, t };
  }
  return null;
}

test('a gesture held still is recognised after about 1.4 seconds', () => {
  const got = run(() => pose('Friedenstaube'));
  assert.equal(got.name, 'Friedenstaube');
  assert.ok(got.t >= 1300 && got.t <= 1600, `${got.t} ms`);
});

test('progress climbs from 0 to 1 while holding', () => {
  const hold = new Hold();
  assert.equal(hold.update(pose('Fels'), 0).progress, 0);
  let mid;
  for (let t = 40; t <= 700; t += 40) mid = hold.update(pose('Fels'), t).progress;
  assert.ok(mid > 0.4 && mid < 0.6);
});

test('a waving hand is never recognised', () => {
  assert.equal(run((t) => moved(pose('Sonne'), Math.sin(t / 150))), null);
});

test('no hand, no symbol', () => {
  assert.equal(run(() => []), null);
});

test('the detector may lose the hand for a moment', () => {
  const got = run((t) => (t > 600 && t < 800 ? [] : pose('Fuchs')));
  assert.ok(got.t < 1700, `${got.t} ms`);
});

test('adding the second hand starts over', () => {
  const got = run((t) => (t < 1000 ? pose('Herz').slice(0, 1) : pose('Herz')));
  assert.equal(got.name, 'Herz');
  assert.ok(got.t >= 2300);
});

test('stacked hands may swap order between frames', () => {
  const hands = pose('Sanduhr');
  const got = run((t) => (t % 80 ? hands : [...hands].reverse()));
  assert.equal(got.name, 'Sanduhr');
  assert.ok(got.t < 1700);
});

test('a stalled frame does not count as holding still', () => {
  const hold = new Hold();
  hold.update(pose('Fels'), 0);
  assert.equal(hold.update(pose('Fels'), 8000).symbol, null);
});

test('a slow computer does not have to be held still for longer', () => {
  const hold = new Hold();
  let t = 0;
  while (!hold.update(pose('Fuchs'), t).symbol) t += 250; // only 4 frames per second
  assert.ok(t <= 1700, `${t} ms`);
});
