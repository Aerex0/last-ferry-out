import { clamp } from '../core/math.js';
import { createGain, playNoise, playTone } from './synth.js';

const DEBRIS_RANGE = 180;
const DEBRIS_INTERVAL = 0.07;

/** One-shot sounds, keyed by the event that triggers them. */
export function createEffects(audio, mixer) {
  const pan = [-0.7, 0.7].map((value) => {
    const node = audio.createStereoPanner();
    node.pan.value = value;
    node.connect(mixer.sfx);
    return node;
  });
  const near = createGain(audio, 1, mixer.sfx);
  let lastDebris = -1;

  const noise = (shape, destination = near) =>
    playNoise(audio, destination, mixer.noise, { time: audio.currentTime, ...shape });
  const tone = (shape) => playTone(audio, near, { time: audio.currentTime, ...shape });

  return {
    impact({ heavy, strength = 1 }) {
      const force = clamp(strength, 0.3, 1);
      if (heavy) {
        tone({ type: 'sine', from: 120, to: 32, peak: force, decay: 0.55 });
        noise({ filter: 'lowpass', from: 2600, to: 120, peak: force, decay: 0.7 });
        noise({ filter: 'bandpass', from: 3400, q: 6, peak: force * 0.3, decay: 0.3 });
      } else {
        tone({ type: 'triangle', from: 260, to: 90, peak: force * 0.4, decay: 0.14 });
        noise({ filter: 'bandpass', from: 1900, to: 700, q: 1.5, peak: force * 0.6, decay: 0.22 });
      }
    },
    debrisLand({ size = 1, distance = 0 }) {
      const closeness = 1 - clamp(distance / DEBRIS_RANGE, 0, 1);
      if (closeness <= 0 || audio.currentTime - lastDebris < DEBRIS_INTERVAL) return;
      lastDebris = audio.currentTime;
      const peak = closeness * closeness * clamp(0.3 + size * 0.25, 0, 0.9);
      tone({ type: 'sine', from: 80, to: 30, peak, decay: 0.4 });
      noise({ filter: 'lowpass', from: 300 + closeness * 1200, to: 80, peak, decay: 0.8 });
    },
    nearMiss({ side }) {
      noise(
        { filter: 'bandpass', from: 500, to: 2600, q: 2, peak: 0.55, attack: 0.09, decay: 0.2 },
        pan[side > 0 ? 1 : 0],
      );
    },
    land({ force = 0.5 }) {
      const peak = clamp(force, 0.2, 0.8);
      tone({ type: 'sine', from: 95, to: 40, peak, decay: 0.25 });
      noise({ filter: 'lowpass', from: 900, to: 150, peak: peak * 0.6, decay: 0.2 });
    },
    boost({ active }) {
      if (!active) return;
      noise({ filter: 'bandpass', from: 350, to: 3800, q: 1.2, peak: 0.6, attack: 0.18, decay: 0.55 });
      tone({ type: 'sawtooth', from: 90, to: 320, peak: 0.12, attack: 0.1, decay: 0.45 });
    },
    checkpoint() {
      [587.33, 880, 1174.66].forEach((pitch, i) =>
        tone({ time: audio.currentTime + i * 0.09, type: 'triangle', from: pitch, peak: 0.28, decay: 0.35 }),
      );
    },
    splash({ speed = 40 }) {
      const peak = clamp(speed / 80, 0.25, 0.8);
      noise({ filter: 'bandpass', from: 3200, to: 500, q: 0.7, peak, attack: 0.03, decay: 0.6 });
    },
  };
}
