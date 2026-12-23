import { sampleRate, apply, createDrift, saturate, toSamples } from './dsp.js';
import { blend, colouredNoise, createPhase, createSway, mono, patter, wide } from './loops.js';
import { MATERIALS, burst, createModes, finish, mix, ring, struck, thump } from './strikes.js';

/** D and E flat with their fifths, an octave below the bass: the semitones grind against each other. */
const DRONE_PITCHES = [36.71, 38.89, 55, 58.27];
const BOULDERS = { count: 12, frequency: [45, 420], decay: [0.02, 0.09], tilt: 8 };
const GRAVEL = { count: 30, frequency: [700, 6500], decay: [0.0005, 0.0025], tilt: 4 };
const STRUCTURE = { count: 12, frequency: [62, 850], decay: [0.03, 0.16], tilt: 14 };

/** Felt more than heard: the ground failing under the city. */
export function renderDrone(random) {
  const length = toSamples(8);
  const tones = DRONE_PITCHES.map((pitch, i) => {
    const phase = createPhase(length, pitch, createDrift(length, 0.8, random).map((value) => value * 0.012));
    return [Float32Array.from(phase, Math.sin), i < 2 ? 0.8 : 0.35, createSway(length, 1.1, 0.25, random)];
  });
  const rumble = [colouredNoise(length, [['lowpass', 72]], random), 0.8, createSway(length, 3, 0.3, random)];
  return mono(apply(blend(length, [...tones, rumble]), (x) => saturate(x, 0.8)));
}

/** Masonry grinding and tumbling in the front of the collapse. */
export function renderRoar(random) {
  const length = toSamples(6);
  const boulders = createModes(random, BOULDERS);
  const blocks = createModes(random, MATERIALS.concrete);
  return wide(() =>
    blend(length, [
      [colouredNoise(length, [['bandpass', 150, 0.6]], random), 0.8, createSway(length, 6, 0.3, random)],
      [colouredNoise(length, [['bandpass', 480, 0.7]], random), 0.4, createSway(length, 9, 0.2, random)],
      [patter(length, 9, boulders, random), 0.7],
      [patter(length, 60, blocks, random), 0.6],
    ]),
  );
}

/** Gravel, glass and dust once the front is almost on the car. */
export function renderRubble(random) {
  const length = toSamples(4);
  const gravel = createModes(random, GRAVEL);
  const blocks = createModes(random, MATERIALS.concrete);
  return wide(() =>
    blend(length, [
      [patter(length, 260, gravel, random), 0.8],
      [patter(length, 30, blocks, random), 0.5],
      [colouredNoise(length, [['bandpass', 1500, 0.5]], random), 0.45, createSway(length, 14, 0.3, random)],
    ]),
  );
}

/** Concrete splitting somewhere behind: a crack like a shot, then rubble. */
export function renderCrack(random) {
  const seconds = 1.5;
  const low = 60 + 40 * random();
  return finish(
    mix(seconds, [
      [burst({ from: 9000, to: 900, attack: 0.0006, decay: 0.012 }, random), 1],
      [thump({ from: low * 2.6, to: low, glide: 0.03, decay: 0.12 }), 0.8, 0.002],
      [struck('concrete', seconds, { count: 40, fade: 0.05 }, random), 0.7],
      [struck('concrete', seconds, { count: 60, from: 0.15, fade: 0.35 }, random), 0.3],
    ]),
    2.4,
  );
}

/** Steel and concrete giving way slowly: they stick and slip, and the whole structure rings with every slip. */
export function renderGroan(random) {
  const length = toSamples(2.8);
  const slips = new Float32Array(length);
  const strain = createDrift(length, 2.2, random);
  const pace = 34 + 26 * random();
  let due = 0;
  while (due < length) {
    const at = Math.floor(due);
    const swell = Math.sin((Math.PI * at) / length) ** 1.5;
    slips[at] = swell * (0.5 + 0.5 * random());
    due += sampleRate / (pace * (1 + 0.45 * strain[at]) * (0.93 + 0.14 * random()));
  }
  return finish(ring(slips, createModes(random, STRUCTURE)), 2);
}
