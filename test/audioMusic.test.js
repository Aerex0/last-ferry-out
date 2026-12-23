import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOOKAHEAD, createStepClock } from '../src/audio/music/clock.js';
import { LAYERS, barAt, chooseMovement, easeIntensity, layerLevels, targetIntensity } from '../src/audio/music/director.js';
import {
  FILL,
  FINAL_STRETCH,
  MOVEMENTS,
  STEPS_PER_BAR,
  chordNote,
  parseChord,
  parseMelody,
} from '../src/audio/music/score.js';

const run = (changes = {}) => ({ progress: 0.3, difficulty: 0.2, wave: { proximity: 0 }, ...changes });
const intensityAt = (proximity, progress = 0.3) => targetIntensity(run({ progress, wave: { proximity } }));

test('music grows with the wave, the way made and the last stretch', () => {
  assert.ok(intensityAt(0.2) < intensityAt(0.5) && intensityAt(0.5) < intensityAt(0.9));
  assert.ok(intensityAt(0, 0.1) < intensityAt(0, 0.7));
  assert.ok(intensityAt(0, 0.95) - intensityAt(0, 0.8) > 0.25);
  assert.ok(intensityAt(1, 1) <= 1);
});

test('intensity rises faster than it falls', () => {
  assert.ok(easeIntensity(0, 1, 0.5) > 1 - easeIntensity(1, 0, 0.5));
});

test('layers come in one after the other and stay within 0..1', () => {
  const levels = [0, 0.4, 0.7, 1].map((intensity) => layerLevels(false, intensity));
  for (const level of levels) for (const name of LAYERS) assert.ok(level[name] >= 0 && level[name] <= 1);
  assert.equal(levels[0].melody, 0);
  assert.ok(levels[1].melody > 0 && levels[1].drive === 0);
  assert.equal(levels[3].drive, 1);
  assert.deepEqual(layerLevels(true, 1), { percussion: 0, ostinato: 0, melody: 0, drive: 0, pad: 1 });
});

test('each zone has its movement until the finale takes over', () => {
  const running = { phase: 'running', outcome: null, progress: 0.2 };
  for (const zone of ['downtown', 'tunnel', 'boulevard', 'harbor']) assert.equal(chooseMovement(running, zone), zone);
  assert.equal(chooseMovement({ ...running, progress: FINAL_STRETCH }, 'harbor'), 'finale');
  assert.equal(chooseMovement({ ...running, phase: 'title' }, 'harbor'), 'title');
  assert.equal(chooseMovement({ phase: 'over', outcome: 'escaped', progress: 1 }, 'harbor'), 'escaped');
  assert.equal(chooseMovement({ phase: 'over', outcome: 'timeout', progress: 0.5 }, 'harbor'), 'lost');
});

test('a movement repeats from its loop point', () => {
  const { bars, loopFrom } = MOVEMENTS.finale;
  assert.ok(loopFrom > 0);
  assert.equal(barAt(MOVEMENTS.finale, 0), 0);
  assert.equal(barAt(MOVEMENTS.finale, bars.length), loopFrom);
  assert.equal(barAt(MOVEMENTS.finale, bars.length + 1), loopFrom + 1);
});

test('the score is complete', () => {
  for (const [name, { bars, figure, bass, stabs, drums, drive }] of Object.entries(MOVEMENTS)) {
    assert.equal(figure.length, STEPS_PER_BAR, name);
    for (const rhythm of [bass, stabs].filter(({ length }) => length > 0)) assert.equal(rhythm.length, STEPS_PER_BAR, name);
    for (const { rhythm } of [...drums, ...drive, ...FILL]) assert.equal(rhythm.length, STEPS_PER_BAR, name);
    for (const { melody } of bars) {
      const steps = melody.reduce((sum, note) => sum + note.steps, 0);
      assert.ok(steps === 0 || steps === STEPS_PER_BAR, `${name}: a bar of ${steps} steps`);
    }
    assert.equal(bars.reduce((sum, { length }) => sum + length, 0), bars.length, name);
  }
});

test('chords and melodies are read as written', () => {
  assert.deepEqual(parseChord('F#m/A'), { bass: 9, tones: [6, 9, 1] });
  assert.deepEqual(parseMelody('A4:3 Bb4:1'), [
    { step: 0, note: 69, steps: 12 },
    { step: 12, note: 70, steps: 4 },
  ]);
  assert.deepEqual([0, 1, 2, 3].map((index) => chordNote(parseChord('Dm'), 57, index)), [57, 62, 65, 69]);
});

const collect = (clock, times) => {
  const played = [];
  for (const now of times) clock.advance(now, (step, time) => played.push({ step, time, now }));
  return played;
};

test('every step is played once, in time and ahead of time', () => {
  const played = collect(createStepClock(0.1, 1), Array.from({ length: 300 }, (_, i) => 1 + i / 60));
  played.forEach(({ step, time, now }, i) => {
    assert.equal(step, i);
    assert.ok(Math.abs(time - (1 + i * 0.1)) < 1e-9);
    assert.ok(time >= now && time < now + LOOKAHEAD);
  });
});

test('a tab throttled to one update a second misses nothing', () => {
  const played = collect(createStepClock(0.1, 0), [0, 1, 2, 3, 4]);
  assert.deepEqual(played.map(({ step }) => step), played.map((_, i) => i));
});

test('after a long stall the beat carries on without a pile-up', () => {
  const played = collect(createStepClock(0.1, 0), [0, 10.05]);
  const resumed = played.filter(({ now }) => now > 10);
  assert.equal(resumed[0].step, 101);
  assert.ok(resumed.length <= Math.ceil(LOOKAHEAD / 0.1));
  for (const { step, time } of played) assert.ok(Math.abs(time - step * 0.1) < 1e-9);
});

test('changes wait for the next beat', () => {
  const clock = createStepClock(0.1, 1);
  assert.ok(Math.abs(clock.next(1.05, 4) - 1.4) < 1e-9);
  assert.ok(Math.abs(clock.next(1.4, 4) - 1.4) < 1e-9);
  assert.equal(clock.next(0.2, 4), 1);
});
