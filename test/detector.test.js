import test from 'node:test';
import assert from 'node:assert/strict';
import { Detector } from '../src/detector.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Runs the watch loop with a stand-in for the worker that needs `ms` per picture.
async function watchFor(duration, ms, hands, wanted = () => true) {
  let busy = 0;
  const stats = { pictures: 0, overlap: false };
  const stop = new Error('stop');
  const end = performance.now() + duration;
  const asked = () => {
    if (performance.now() > end) throw stop; // the loop never ends on its own
    return wanted();
  };
  const detect = async () => {
    stats.overlap ||= busy++ > 0;
    await wait(ms);
    busy--;
    stats.pictures++;
    return { landmarks: hands };
  };
  await assert.rejects(Detector.prototype.watch.call({ detect }, null, asked, () => {}), stop);
  return stats;
}

test('looks more often while a hand is up than when nobody is there', async () => {
  const [hand, nobody] = await Promise.all([watchFor(900, 5, [[]]), watchFor(900, 5, [])]);
  assert.ok(hand.pictures > nobody.pictures * 1.5, `${hand.pictures} / ${nobody.pictures}`);
  assert.ok(hand.pictures <= 17);
});

test('a slow detection gets a rest and is never asked twice at once', async () => {
  const slow = await watchFor(900, 100, [[]]);
  assert.equal(slow.overlap, false);
  assert.ok(slow.pictures <= 7, `${slow.pictures}`);
});

test('takes no pictures while nobody wants them', async () => {
  assert.equal((await watchFor(400, 5, [[]], () => false)).pictures, 0);
});
