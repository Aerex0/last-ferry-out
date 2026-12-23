import assert from 'node:assert/strict';
import test from 'node:test';
import { createEvents } from '../src/core/events.js';
import { createEffectLevels, heartbeat } from '../src/post/effectLevels.js';

const AIR = { bloom: 1, enclosed: 0, rain: 0, dust: 0, wetness: 0, sunElevation: 1, sunIntensity: 4 };

function bench() {
  const events = createEvents();
  const effects = createEffectLevels({ events });
  let now = 0;
  const draw = ({ kmh = 0, boosting = false, phase = 'running', outcome = null, proximity = 0, seconds = 2, air = {} } = {}) => {
    const run = { phase, outcome, wave: { proximity } };
    let levels;
    for (const end = now + seconds * 1000; now < end; ) {
      now += 20;
      levels = effects.update(now, { speed: kmh / 3.6, boosting }, run, { ...AIR, ...air });
    }
    return { ...levels };
  };
  return { events, draw };
}

test('nothing streaks in slow driving, and streaks grow with speed and boost', () => {
  const { draw } = bench();
  assert.equal(draw({ kmh: 80 }).travel, 0);
  const middling = draw({ kmh: 150 }).travel;
  const fast = draw({ kmh: 220 }).travel;
  assert.ok(middling > 0 && middling < fast);
  assert.ok(draw({ kmh: 220, boosting: true }).travel > fast * 1.3);
});

test('an impact spreads the colours for a moment', () => {
  const { events, draw } = bench();
  const calm = draw({ kmh: 100 }).fringe;
  events.emit('impact', { heavy: true, strength: 1 });
  assert.ok(draw({ kmh: 100, seconds: 0.02 }).fringe > calm + 0.01);
  assert.ok(draw({ kmh: 100, seconds: 3 }).fringe < calm + 0.0001);
});

test('the danger pulse follows the wave, and only in play', () => {
  const { draw } = bench();
  assert.equal(draw({ proximity: 0 }).danger, 0);
  assert.ok(draw({ proximity: 1 }).danger >= 0.55);
  assert.ok(draw({ proximity: 0.5 }).danger < draw({ proximity: 1 }).danger);
  assert.equal(draw({ proximity: 1, phase: 'paused' }).danger, 0);
});

test('the paused look glides in and out again', () => {
  const { draw } = bench();
  const playing = draw({ kmh: 200 });
  const entering = draw({ kmh: 200, phase: 'paused', seconds: 0.06 });
  const paused = draw({ kmh: 200, phase: 'paused' });
  assert.ok(entering.exposure < playing.exposure && entering.exposure > paused.exposure);
  assert.ok(paused.saturation < 0.5 && paused.exposure < 0.7);
  assert.ok(Math.abs(draw({ kmh: 200 }).exposure - playing.exposure) < 0.001);
});

test('being caught stops the streaks, drains colour and closes the dust in', () => {
  const { draw } = bench();
  draw({ kmh: 220 });
  const caught = draw({ kmh: 220, phase: 'over', outcome: 'caught' });
  assert.equal(caught.travel, 0);
  assert.ok(caught.dust > 0.9 && caught.saturation < 0.4);
  assert.ok(draw({ phase: 'title' }).dust < 0.05);
});

test('an outcome without a look of its own keeps the running look', () => {
  const { draw } = bench();
  const playing = draw();
  assert.ok(Math.abs(draw({ phase: 'over', outcome: 'elsewhere' }).exposure - playing.exposure) < 0.001);
});

test('weather on the lens, haze and open air stay out of the tunnel', () => {
  const { draw } = bench();
  const weather = { rain: 1, dust: 1, sunElevation: 0.1 };
  const outside = draw({ air: weather });
  const inside = draw({ air: { ...weather, enclosed: 1 }, seconds: 6 });
  for (const name of ['rain', 'haze', 'shafts', 'air']) assert.ok(outside[name] > 0 && inside[name] === 0, name);
});

test('sun shafts need a low sun that still shines', () => {
  const { draw } = bench();
  assert.equal(draw({ air: { sunElevation: 0.9 } }).shafts, 0);
  assert.ok(draw({ air: { sunElevation: 0.2 } }).shafts > 0.5);
  assert.equal(draw({ air: { sunElevation: 0.2, sunIntensity: 0.4 } }).shafts, 0);
});

test('eyes are dazzled on leaving the tunnel and settle', () => {
  const { draw } = bench();
  const inside = draw({ air: { enclosed: 1 }, seconds: 6 }).exposure;
  assert.ok(draw({ seconds: 0.1 }).exposure > inside + 0.2);
  assert.ok(Math.abs(draw({ seconds: 8 }).exposure - inside) < 0.01);
});

test('levels a quality level switches off come back on their own', () => {
  const effects = createEffectLevels({ events: createEvents() });
  const run = { phase: 'running', outcome: null, wave: { proximity: 0 } };
  const player = { speed: 60, boosting: false };
  const air = { ...AIR, rain: 1, dust: 1, sunElevation: 0.1 };
  const before = { ...effects.update(1000, player, run, air) };
  const off = { contact: 0, travel: 0, fringe: 0, shafts: 0, haze: 0, rain: 0, glow: 0 };
  Object.assign(effects.update(1000, player, run, air), off);
  const after = effects.update(1000, player, run, air);
  for (const name in off) assert.equal(after[name], before[name], name);
});

test('the heartbeat has two beats and a rest', () => {
  assert.ok(heartbeat(0.12) > 0.99);
  assert.ok(heartbeat(0.36) > 0.55 && heartbeat(0.36) < heartbeat(0.12));
  assert.ok(heartbeat(0.8) < 0.01);
  assert.ok(Math.abs(heartbeat(5.12) - heartbeat(0.12)) < 1e-9);
});
