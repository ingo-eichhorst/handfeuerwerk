import test from 'node:test';
import assert from 'node:assert/strict';
import { fly, pictureSparks, pickPoints } from '../src/fireworks.js';

// A filled red square with a blue half inside a transparent 40x40 picture.
function picture(size = 40) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 10; y < 30; y++) {
    for (let x = 10; x < 30; x++) data.set(x < 20 ? [230, 30, 30, 255] : [30, 60, 230, 255], (y * size + x) * 4);
  }
  return data;
}

test('points are taken from inside the picture and keep its colours', () => {
  const points = pickPoints(picture(), 40);
  assert.ok(points.length > 40);
  for (const p of points) {
    assert.ok(Math.abs(p.x) <= 0.27 && Math.abs(p.y) <= 0.27, `${p.x}, ${p.y}`);
    const [r, , b] = p.color.match(/\d+/g).map(Number);
    assert.equal(r > b, p.x < 0);
  }
});

test('points are scattered, not a pixel grid', () => {
  const points = pickPoints(picture(), 40);
  assert.ok(new Set(points.map((p) => p.x.toFixed(4))).size > points.length * 0.8);
  assert.ok(points.length < 400, 'far fewer sparks than the 400 pixels');
});

test('all sparks of a picture start in one single explosion point', () => {
  const sparks = pictureSparks(pickPoints(picture(), 40), { x: 300, y: 200 }, 500, 1);
  assert.ok(sparks.every((s) => s.x === 300 && s.y === 200));
});

test('the flying sparks form the picture and then sink together', () => {
  const points = pickPoints(picture(), 40);
  const sparks = pictureSparks(points, { x: 0, y: 0 }, 500, 1);
  for (let t = 0; t < 1.5; t += 1 / 60) sparks.forEach((s) => fly(s, 1 / 60));
  const sink = sparks.map((s, i) => s.y - points[i].y * 500);
  assert.ok(sparks.every((s, i) => Math.abs(s.x - points[i].x * 500) < 6));
  assert.ok(Math.max(...sink) - Math.min(...sink) < 12, 'shape is kept');
  assert.ok(Math.min(...sink) > 5, 'gravity pulls it down');
});

test('flight does not depend on the frame rate', () => {
  const run = (fps) => {
    const s = { x: 0, y: 0, vx: 400, vy: -300, drag: 2, fall: 170, age: 0 };
    for (let i = 0; i < fps; i++) fly(s, 1 / fps);
    return s;
  };
  assert.ok(Math.abs(run(20).y - run(120).y) < 0.01);
});
