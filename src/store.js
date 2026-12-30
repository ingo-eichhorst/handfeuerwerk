// Remembers found symbols and settings in the browser's local storage.

const KEY = 'handfeuerwerk';
export const DEFAULTS = { music: 0.5, effects: 1, voice: 1, seconds: 14 };

export class Store {
  constructor(storage) {
    this.storage = storage;
    const saved = JSON.parse(storage.getItem(KEY) ?? '{}');
    this.found = new Set(saved.found);
    this.settings = { ...DEFAULTS, ...saved.settings };
  }

  save() {
    this.storage.setItem(KEY, JSON.stringify({ found: [...this.found], settings: this.settings }));
  }

  find(name) {
    this.found.add(name);
    this.save();
  }

  resetFound() {
    this.found.clear();
    this.save();
  }

  set(key, value) {
    this.settings[key] = value;
    this.save();
  }
}
