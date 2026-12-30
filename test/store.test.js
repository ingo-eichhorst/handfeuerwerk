import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, Store } from '../src/store.js';

function fakeStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
}

test('starts empty with the default settings', () => {
  const store = new Store(fakeStorage());
  assert.equal(store.found.size, 0);
  assert.deepEqual(store.settings, DEFAULTS);
});

test('found symbols and settings survive a reload', () => {
  const storage = fakeStorage();
  const store = new Store(storage);
  store.find('Fuchs');
  store.find('Fuchs');
  store.set('music', 0.2);
  const reloaded = new Store(storage);
  assert.deepEqual([...reloaded.found], ['Fuchs']);
  assert.equal(reloaded.settings.music, 0.2);
  assert.equal(reloaded.settings.seconds, DEFAULTS.seconds);
});

test('resetting forgets the found symbols but keeps the settings', () => {
  const storage = fakeStorage();
  const store = new Store(storage);
  store.find('Fuchs');
  store.set('voice', 0);
  store.resetFound();
  const reloaded = new Store(storage);
  assert.equal(reloaded.found.size, 0);
  assert.equal(reloaded.settings.voice, 0);
});
