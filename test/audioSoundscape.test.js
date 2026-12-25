import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from '../src/audio/effects.js';
import { createMixer } from '../src/audio/mixer.js';
import { SOUNDS } from '../src/audio/render/catalog.js';
import { createSoundscape } from '../src/audio/soundscape.js';
import { sampleAtmosphere } from '../src/world/route.js';

const PARAMS = ['gain', 'offset', 'frequency', 'Q', 'pan', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release'];
const EVENTS = [
  ['gear', { gear: 3 }],
  ['boost', { active: true }],
  ['boost', { active: false }],
  ['impact', { heavy: true, s: 3, x: 1, y: 0, strength: 0.8 }],
  ['impact', { heavy: false, s: 3, x: -2, y: 0, strength: 0.4 }],
  ['debrisLand', { s: 60, x: 4, size: 1.3, distance: 60 }],
  ['nearMiss', { side: -1 }],
  ['land', { force: 7 }],
  ['splash', { depth: 0.1, speed: 50 }],
  ['checkpoint', { name: 'Pier', bonus: 20 }],
  ['arrive', undefined],
];

/** Stands in for an AudioContext: refuses what a real one would refuse and counts what is started. */
function createFakeAudio() {
  const started = [];
  const schedule = (value, time) => assert.ok(Number.isFinite(value) && Number.isFinite(time) && time >= 0, `${value} at ${time}`);
  const createParam = () => {
    const param = { value: 1, target: 1, highest: 0, cancelScheduledValues: (time) => schedule(0, time) };
    param.setValueAtTime = param.setTargetAtTime = (value, time) => {
      schedule(value, time);
      param.target = value;
      param.highest = Math.max(param.highest, value);
    };
    return param;
  };
  const createNode = () => ({
    ...Object.fromEntries(PARAMS.map((name) => [name, createParam()])),
    connect: (target) => assert.ok(target),
    start(time = 0) {
      assert.ok(!('buffer' in this) || this.buffer, 'a source without a sound');
      schedule(0, time);
      started.push({ buffer: this.buffer, time, looped: this.loop === true });
    },
    stop: (time) => schedule(0, time),
  });
  const createSource = () => ({ ...createNode(), buffer: null });
  const audio = { currentTime: 0, destination: createNode(), started, createBufferSource: createSource };
  for (const kind of ['Gain', 'BiquadFilter', 'StereoPanner', 'Convolver', 'DynamicsCompressor', 'WaveShaper']) {
    audio[`create${kind}`] = createNode;
  }
  audio.createConstantSource = () => (audio.crankshaft = createNode());
  audio.gains = [];
  audio.createGain = () => audio.gains[audio.gains.push(createNode()) - 1];
  return audio;
}

const fakeBuffers = (sounds) =>
  Object.fromEntries(Object.entries(sounds).map(([name, takes]) => [name, takes.map(() => ({ name, duration: 1 }))]));
const fullBank = Object.fromEntries(Object.entries(SOUNDS).map(([group, sounds]) => [group, fakeBuffers(sounds)]));

const createPlayer = () => ({
  s: 0, x: 0, speed: 69, gear: 6, rpm: 0.85, throttle: 1, steer: 0, slip: 0.3, waterDepth: 0.1,
  drifting: false, boosting: false, grounded: true,
});
const createRun = () => ({
  phase: 'title', outcome: null, time: 0, timer: 60, progress: 0, difficulty: 0.3, wave: { proximity: 0.5 },
});

/** Plays `seconds` of the game at 60 frames a second. */
function play(soundscape, state, seconds, eachFrame = () => {}) {
  for (let frame = 0; frame < seconds * 60; frame++) {
    state.now += 1 / 60;
    if (state.run.phase === 'running') state.run.time += 1 / 60;
    eachFrame(state);
    soundscape.update(state.now, state.player, state.run, sampleAtmosphere(state.player.s));
  }
}

test('a run through all zones with every event only plays what exists and only schedules real numbers', () => {
  const audio = createFakeAudio();
  const soundscape = createSoundscape(audio, fullBank);
  const state = { now: 0, player: createPlayer(), run: createRun() };
  soundscape.applySettings(0, { engine: 0.8, effects: 0.8, music: 0.6, muted: false });
  play(soundscape, state, 1);
  state.run.phase = 'running';
  let next = 0;
  play(soundscape, state, 60, ({ now, player, run }) => {
    player.s += 6600 / 60 / 60;
    player.throttle = now % 3 < 2 ? 1 : 0;
    run.progress = Math.min(1, player.s / 6600);
    run.timer -= 1 / 60;
    if (Math.floor(now * 4) === next) return;
    next = Math.floor(now * 4);
    const [name, payload] = EVENTS[next % EVENTS.length];
    soundscape.handle(name, now, { ...payload, s: player.s + 5 });
  });
  for (const outcome of ['escaped', 'caught', 'timeout']) {
    Object.assign(state.run, { phase: 'over', outcome });
    play(soundscape, state, 5);
    Object.assign(state.run, { phase: 'running', outcome: null, time: 0 });
    play(soundscape, state, 1);
  }
  const heard = new Set(audio.started.map(({ buffer }) => buffer?.name));
  for (const sounds of Object.values(fullBank)) {
    for (const name of Object.keys(sounds)) {
      if (!['street', 'tunnelSpace'].includes(name)) assert.ok(heard.has(name), `${name} is never played`);
    }
  }
});

test('sounds that are not ready yet are simply missing', () => {
  const bank = { car: null, world: null, music: null };
  const audio = createFakeAudio();
  const soundscape = createSoundscape(audio, bank);
  const state = { now: 0, player: createPlayer(), run: { ...createRun(), phase: 'running' } };
  for (const [name, payload] of EVENTS) soundscape.handle(name, 0, payload);
  play(soundscape, state, 1);
  assert.equal(audio.started.length, 0);
  for (const group of ['music', 'world', 'car']) {
    bank[group] = fullBank[group];
    const before = audio.started.length;
    play(soundscape, state, 1);
    for (const [name, payload] of EVENTS) soundscape.handle(name, state.now, payload);
    assert.ok(audio.started.length > before, `${group} joins in`);
  }
});

test('the music goes on through a pause and starts over with a new run', () => {
  const audio = createFakeAudio();
  const soundscape = createSoundscape(audio, { car: null, world: null, music: fullBank.music });
  const state = { now: 0, player: createPlayer(), run: createRun() };
  const crashes = () => audio.started.filter(({ buffer }) => buffer.name === 'crash').length;
  state.run.phase = 'running';
  play(soundscape, state, 4);
  assert.equal(crashes(), 1);
  state.run.phase = 'paused';
  play(soundscape, state, 1);
  state.run.phase = 'running';
  play(soundscape, state, 2);
  assert.equal(crashes(), 1);
  Object.assign(state.run, { phase: 'paused' });
  play(soundscape, state, 1);
  Object.assign(state.run, { phase: 'running', time: 0 });
  play(soundscape, state, 2);
  assert.equal(crashes(), 2);
});

test('mute beats everything, a pause is nearly silent and a slider moved during it is heard', () => {
  const mixer = createMixer(createFakeAudio());
  const { gain } = mixer.output;
  const settings = { engine: 1, effects: 1, music: 1, muted: false };
  mixer.applySettings(0, settings);
  const playing = gain.target;
  mixer.setPaused(1, true);
  assert.ok(gain.target < playing / 20);
  gain.highest = 0;
  mixer.applySettings(2, { ...settings, music: 0.5 });
  assert.equal(gain.highest, playing);
  assert.ok(gain.target < playing / 20);
  mixer.applySettings(3, { ...settings, muted: true });
  assert.equal(gain.target, 0);
  mixer.setPaused(4, false);
  assert.equal(gain.target, 0);
  mixer.applySettings(5, settings);
  assert.equal(gain.target, playing);
});

test('a hidden tab falls silent and is back with the next frame', () => {
  const audio = createFakeAudio();
  const soundscape = createSoundscape(audio, { car: null, world: null, music: null });
  const [output] = audio.gains;
  const state = { now: 0, player: createPlayer(), run: createRun() };
  soundscape.applySettings(0, { engine: 1, effects: 1, music: 1, muted: false });
  const playing = output.gain.target;
  soundscape.hush(1);
  assert.ok(output.gain.target < playing / 20);
  state.now = 1;
  play(soundscape, state, 0.1);
  assert.equal(output.gain.target, playing);
});

test('only a downshift blips the revs, and the first shift of a new run is an upshift again', () => {
  const audio = createFakeAudio();
  const soundscape = createSoundscape(audio, { car: fullBank.car, world: null, music: null });
  const state = { now: 0, player: createPlayer(), run: { ...createRun(), phase: 'running' } };
  const highestRevs = (gear) => {
    audio.crankshaft.offset.highest = 0;
    soundscape.handle('gear', state.now, { gear });
    state.player.gear = gear;
    play(soundscape, state, 1);
    return audio.crankshaft.offset.highest;
  };
  play(soundscape, state, 1);
  assert.ok(highestRevs(5) > state.player.rpm);
  state.player.gear = 1;
  play(soundscape, state, 1);
  assert.ok(highestRevs(2) <= state.player.rpm);
});

test('things further away are quieter and duller and come from their side', () => {
  const player = { s: 100, x: 1 };
  const near = hear(player, 105, 3);
  const far = hear(player, 180, -4);
  assert.ok(far.level < near.level && far.cutoff < near.cutoff);
  assert.ok(near.pan > 0 && far.pan < 0);
  assert.equal(hear(player, 120, 1).pan, 0);
  assert.deepEqual([hear(player).pan, hear(player).level], [0, 1]);
});
