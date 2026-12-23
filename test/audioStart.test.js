import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createAudio } from '../src/audio/audio.js';
import { createEvents } from '../src/core/events.js';

const SETTINGS = { engine: 1, effects: 1, music: 1, muted: false };
let errors = [];
const realConsoleError = console.error;

beforeEach(() => {
  errors = [];
  console.error = (...details) => errors.push(details);
  globalThis.window = { addEventListener() {} };
  globalThis.document = { hidden: false, addEventListener() {} };
  globalThis.Worker = class {
    postMessage() {}
  };
});

afterEach(() => {
  console.error = realConsoleError;
  for (const name of ['window', 'document', 'Worker', 'AudioContext']) delete globalThis[name];
});

const playGame = () => {
  const events = createEvents();
  const audio = createAudio({ events });
  events.emit('settings', SETTINGS);
  audio.update(0.016, {}, {}, {});
  audio.unlock();
  for (let frame = 0; frame < 3; frame++) audio.update(0.016, {}, {}, {});
  events.emit('impact', { heavy: true, s: 0, x: 0, y: 0, strength: 1 });
  events.emit('settings', SETTINGS);
};

test('the game goes on without sound where sounds cannot be rendered', () => {
  delete globalThis.Worker;
  assert.doesNotThrow(playGame);
  assert.equal(errors.length, 1);
});

test('the game goes on without sound where no context can be opened', () => {
  globalThis.AudioContext = class {
    constructor() {
      throw new Error('no audio device');
    }
  };
  assert.doesNotThrow(playGame);
  assert.equal(errors.length, 1);
});

test('an error in the middle of the game silences it once and for all', () => {
  let closed = 0;
  globalThis.AudioContext = class {
    state = 'running';
    currentTime = 0;
    sampleRate = 48000;
    createGain() {
      throw new Error('the buffer sample rate does not match');
    }
    close() {
      closed += 1;
    }
  };
  assert.doesNotThrow(playGame);
  assert.equal(errors.length, 1);
  assert.equal(closed, 1);
});

test('sounds are rendered again for a context that runs at its own rate', () => {
  const rates = [];
  globalThis.Worker = class {
    postMessage({ sampleRate }) {
      rates.push(sampleRate);
    }
  };
  globalThis.AudioContext = class {
    state = 'suspended';
    sampleRate = 44100;
    createGain() {
      throw new Error('far enough for this test');
    }
    close() {}
  };
  playGame();
  assert.deepEqual(new Set(rates), new Set([48000, 44100]));
  assert.equal(rates.at(-1), 44100);
});
