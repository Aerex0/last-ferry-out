import { burst, finish, mix, struck, thump } from './strikes.js';

export function renderHeavyImpact(random) {
  const seconds = 1.7;
  return finish(
    mix(seconds, [
      [thump({ from: 150 + 30 * random(), to: 40, decay: 0.2 }), 1],
      [burst({ from: 6500, to: 300, decay: 0.12 }, random), 0.8],
      [struck('sheetMetal', seconds, { count: 240, fade: 0.12 }, random), 0.95],
      [struck('girder', seconds, { count: 5, fade: 0.03 }, random), 0.35],
      [struck('glass', seconds, { count: 110, from: 0.03, fade: 0.2 }, random), 0.22],
      [struck('sheetMetal', seconds, { count: 16, from: 0.28, fade: 0.3 }, random), 0.22],
    ]),
    2.6,
  );
}

const LIGHT_MATERIALS = ['plastic', 'wood', 'sheetMetal'];

export function renderLightImpact(random, variation) {
  const seconds = 0.75;
  const material = LIGHT_MATERIALS[variation % LIGHT_MATERIALS.length];
  return finish(
    mix(seconds, [
      [thump({ from: 190, to: 80, decay: 0.05 }), 0.7],
      [burst({ from: 4500, to: 700, decay: 0.03 }, random), 0.55],
      [struck(material, seconds, { count: 22, fade: 0.025 }, random), 0.9],
      [struck(material, seconds, { count: 9, from: 0.1, fade: 0.16 }, random), 0.3],
    ]),
    1.6,
  );
}

/** Concrete hitting the road, then breaking up and scattering. */
export function renderDebrisLanding(random) {
  const seconds = 1.6;
  return finish(
    mix(seconds, [
      [thump({ from: 95, to: 34, glide: 0.06, decay: 0.24 }), 1],
      [burst({ from: 2600, to: 180, decay: 0.1 }, random), 0.75],
      [struck('concrete', seconds, { count: 90, fade: 0.09 }, random), 0.8],
      [struck('concrete', seconds, { count: 70, from: 0.12, fade: 0.3 }, random), 0.4],
      [struck('glass', seconds, { count: 26, from: 0.08, fade: 0.25 }, random), 0.05],
    ]),
    2.2,
  );
}

export function renderLanding(random) {
  const seconds = 0.8;
  return finish(
    mix(seconds, [
      [thump({ from: 88 + 10 * random(), to: 36, glide: 0.05, decay: 0.13 }), 1],
      [burst({ from: 1500, to: 160, decay: 0.05 }, random), 0.5],
      [struck('sheetMetal', seconds, { count: 26, from: 0.01, fade: 0.05 }, random), 0.24],
      [burst({ type: 'bandpass', from: 1900, to: 700, q: 1.4, attack: 0.01, decay: 0.1 }, random), 0.22, 0.03],
    ]),
    1.8,
  );
}

export function renderSplash(random) {
  const seconds = 1.2;
  return finish(
    mix(seconds, [
      [thump({ from: 110, to: 50, decay: 0.08 }), 0.6],
      [burst({ type: 'bandpass', from: 2600, to: 900, q: 0.5, attack: 0.018, decay: 0.24 }, random), 1],
      [burst({ type: 'highpass', from: 5000, to: 3500, attack: 0.05, decay: 0.32 }, random), 0.35],
      [struck('glass', seconds, { count: 160, from: 0.1, fade: 0.28, softness: 0.001 }, random), 0.1],
    ]),
    1.3,
  );
}

/** Air punched aside by something the car only just missed. */
export function renderNearMiss(random) {
  const seconds = 0.6;
  const from = 1900 + 700 * random();
  return finish(
    mix(seconds, [
      [burst({ type: 'bandpass', from, to: 380, q: 1.1, attack: 0.045, decay: 0.085 }, random), 1],
      [burst({ from: 420, to: 90, attack: 0.05, decay: 0.11 }, random), 0.9],
    ]),
    1.2,
  );
}
