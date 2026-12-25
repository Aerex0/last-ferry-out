import { CAR } from '../config.js';
import { clamp, lerp } from '../core/math.js';
import { createShuffle, createVoices } from './voices.js';

const LEVEL = { heavy: 1.15, light: 0.95, debris: 1.1, landing: 0.8, splash: 0.75, nearMiss: 0.6, horn: 0.5 };
const VOICES = 14;
const HARDEST_LANDING = 5.5;
const DEEP_WATER = 0.1;
const LIMITS = { debrisLand: 0.07, impact: 0.05, land: 0.15, splash: 0.25, nearMiss: 0.1, arrive: 1 };

const CAMERA_DISTANCE = 7;
const REFERENCE_DISTANCE = 26;
const AIR_ABSORPTION = 75;

/** How a sound at track position (s, x) reaches the camera behind the car. */
export function hear(player, s = player.s, x = player.x) {
  const ahead = s - player.s + CAMERA_DISTANCE;
  const aside = x - player.x;
  const distance = Math.hypot(ahead, aside);
  return {
    pan: clamp((1.3 * aside) / distance, -0.9, 0.9),
    level: REFERENCE_DISTANCE / (REFERENCE_DISTANCE + Math.max(0, distance - CAMERA_DISTANCE)),
    cutoff: 700 + 19000 * Math.exp(-distance / AIR_ABSORPTION),
  };
}

/** One-shot sounds by the name of the event that causes them. */
export function createEffects(audio, mixer, sounds) {
  const voices = createVoices(audio, mixer.effects, VOICES);
  const pick = createShuffle();
  const lastPlayed = {};
  const vary = (rate) => rate * (0.94 + 0.12 * Math.random());

  const reactions = {
    impact(now, { heavy, s, x, strength }, player) {
      const { pan } = hear(player, s, x);
      if (heavy) {
        mixer.duck(now, 0.45, { engine: 0.45, music: 0.6 });
        const level = LEVEL.heavy * lerp(0.55, 1, strength);
        voices.play(now, pick(sounds.heavyImpact), { level, pan, rate: vary(1.1 - 0.15 * strength), priority: 3 });
      } else {
        mixer.duck(now, 0.1, { engine: 0.3, music: 0.3 });
        const level = LEVEL.light * lerp(0.5, 1, strength);
        voices.play(now, pick(sounds.lightImpact), { level, pan, rate: vary(1), priority: 2 });
      }
    },
    debrisLand(now, { s, x, size }, player) {
      const { pan, level, cutoff } = hear(player, s, x);
      const rate = vary(1.25 - 0.2 * clamp(size, 0.5, 2));
      voices.play(now, pick(sounds.debrisLanding), { level: LEVEL.debris * level, pan, cutoff, rate });
    },
    nearMiss(now, { side }) {
      voices.play(now, pick(sounds.nearMiss), { level: LEVEL.nearMiss, pan: 0.75 * side, rate: vary(1), priority: 2 });
    },
    land(now, { force }) {
      const hardness = clamp(force / HARDEST_LANDING, 0, 1);
      if (hardness < 0.08) return;
      const level = LEVEL.landing * hardness ** 0.7;
      voices.play(now, pick(sounds.landing), { level, rate: vary(1.15 - 0.25 * hardness), priority: 2 });
    },
    splash(now, { depth, speed }) {
      const pace = clamp(speed / CAR.boostSpeed, 0.15, 1);
      const level = LEVEL.splash * pace * lerp(0.35, 1, clamp(depth / DEEP_WATER, 0, 1));
      voices.play(now, pick(sounds.splash), { level, rate: vary(1.2 - 0.25 * pace) });
    },
    /** The ferry lies ahead on the left. */
    arrive(now) {
      voices.play(now, sounds.ferryHorn[0], { level: LEVEL.horn, pan: -0.4, priority: 3 });
    },
  };

  return {
    play(name, now, payload, player) {
      if (now - (lastPlayed[name] ?? -1) < LIMITS[name]) return;
      lastPlayed[name] = now;
      reactions[name](now, payload, player);
    },
  };
}
