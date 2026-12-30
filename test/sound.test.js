import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { SOUNDS, pickOther } from '../src/sound.js';

test('every firework sound the app expects is there, and no other', () => {
  const expected = Object.entries(SOUNDS).flatMap(([kind, { count }]) =>
    Array.from({ length: count }, (_, i) => `${kind}-${i + 1}.mp3`));
  assert.deepEqual(readdirSync(new URL('../sounds', import.meta.url)).sort(), expected.sort());
});

test('the same variant never plays twice in a row, and all of them get their turn', () => {
  const seen = new Set();
  let last;
  for (let i = 0; i < 200; i++) {
    const next = pickOther(4, last);
    assert.notEqual(next, last);
    seen.add(next);
    last = next;
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3]);
});
