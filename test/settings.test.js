import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadSettings, saveSettings } from '../src/ui/settings.js';

const fakeStorage = () => {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
};

test('volumes survive a reload and are kept within 0..1', () => {
  globalThis.localStorage = fakeStorage();
  saveSettings({ engine: 2, effects: 0.25, music: 0, muted: true });
  assert.deepEqual(loadSettings(), { engine: 1, effects: 0.25, music: 0, muted: true });
  delete globalThis.localStorage;
});

test('defaults apply without storage', () => {
  assert.equal(loadSettings().muted, false);
});
