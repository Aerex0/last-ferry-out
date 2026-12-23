import { sampleRate, apply, createDrift, createPipe, toSamples } from './dsp.js';
import { blend, colouredNoise, createPhase, createSway, mono } from './loops.js';
import { burst, finish, mix, struck, thump } from './strikes.js';

/** Unburnt fuel going off in the exhaust. */
export function renderExhaustPop(random) {
  const seconds = 0.26;
  const pops = 1 + Math.floor(random() * 3);
  const layers = Array.from({ length: pops }, (_, i) => {
    const delay = i * (0.018 + 0.03 * random());
    const peak = 1 - 0.25 * i;
    return [
      [thump({ from: 330, to: 95 + 40 * random(), glide: 0.008, attack: 0.0008, decay: 0.016 }), peak, delay],
      [burst({ from: 7000, to: 900, attack: 0.0004, decay: 0.009 }, random), 0.8 * peak, delay],
    ];
  });
  return finish(apply(mix(seconds, layers.flat()), createPipe(0.0046, -0.5, 2500)), 2);
}

export function renderGearShift(random) {
  const seconds = 0.4;
  return finish(
    mix(seconds, [
      [renderExhaustPop(random)[0], 0.9, 0.012],
      [thump({ from: 150, to: 58, decay: 0.05 }), 1],
      [struck('sheetMetal', seconds, { count: 9, fade: 0.014 }, random), 0.3],
    ]),
    1.6,
  );
}

export function renderBoostStart(random) {
  const seconds = 1.6;
  return finish(
    mix(seconds, [
      [burst({ type: 'bandpass', from: 330, to: 3600, q: 0.9, attack: 0.16, decay: 0.3 }, random), 0.9],
      [burst({ from: 1100, to: 260, attack: 0.05, decay: 0.38 }, random), 0.8],
      [thump({ from: 120, to: 36, glide: 0.09, attack: 0.006, decay: 0.2 }), 1],
      [renderExhaustPop(random)[0], 0.5],
    ]),
    1.8,
  );
}

/** Charge air let go through the blow-off valve, fluttering as it empties. */
export function renderBoostEnd(random) {
  const seconds = 0.9;
  const release = burst({ type: 'bandpass', from: 4800, to: 1500, q: 0.8, attack: 0.012, decay: 0.13 }, random);
  const pace = 26 + 8 * random();
  apply(release, (x, i) => x * (0.62 + 0.38 * Math.cos((2 * Math.PI * pace * i) / sampleRate)));
  return finish(mix(seconds, [[release, 1], [burst({ from: 700, to: 200, decay: 0.07 }, random), 0.35]]), 1.2);
}

/** Turbine whine in a rush of air, spooled up and down by playback rate. */
export function renderTurbine(random) {
  const length = toSamples(2.2);
  const bend = createDrift(length, 9, random).map((value) => value * 0.004);
  const whine = Float32Array.from(createPhase(length, 2300, bend), (angle) => Math.sin(angle) + 0.25 * Math.sin(2 * angle));
  const shaft = Float32Array.from(createPhase(length, 1430, bend), Math.sin);
  return mono(
    blend(length, [
      [whine, 0.4, createSway(length, 30, 0.5, random)],
      [shaft, 0.16],
      [colouredNoise(length, [['bandpass', 2300, 5]], random), 0.5],
      [colouredNoise(length, [['bandpass', 520, 0.8]], random), 0.75],
    ]),
  );
}
