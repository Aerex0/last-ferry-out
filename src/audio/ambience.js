import { CAR } from '../config.js';
import { clamp, smoothstep } from '../core/math.js';
import { createLoop } from './nodes.js';

const LEVEL = { wind: 0.26, road: 0.21, screech: 0.42, skid: 0.3, rain: 0.17, water: 0.37, tunnel: 0.23, sand: 0.15 };
const FULL_WATER = 0.16;

/** Continuous sounds of the car meeting air, road and weather. */
export function createAmbience(audio, mixer, sounds) {
  const beds = Object.fromEntries(
    Object.keys(LEVEL).map((name) => [name, createLoop(audio, sounds[name][0], mixer.effects, 0.09)]),
  );
  const set = (name, now, level, rate) => {
    beds[name].level(now, LEVEL[name] * level);
    beds[name].rate(now, rate);
  };

  return {
    update(now, player, atmosphere, level, pace) {
      const speed = clamp(player.speed / CAR.boostSpeed, 0, 1);
      const open = 1 - atmosphere.enclosed;
      const contact = player.grounded ? level : 0;
      const skid = contact * smoothstep(0.12, 0.75, player.slip) * smoothstep(0.02, 0.25, speed);
      const dry = 1 - 0.6 * clamp(atmosphere.wetness, 0, 1);
      const turn = Math.abs(player.steer);
      const water = contact * clamp(player.waterDepth / FULL_WATER, 0, 1) * smoothstep(0, 0.4, speed);

      set('wind', now, level * speed ** 2 * (0.7 + 0.3 * open), (0.7 + 0.45 * speed) * pace);
      set('road', now, contact * speed ** 1.3, (0.5 + 0.6 * speed) * pace);
      set('screech', now, skid * dry * (player.drifting ? 1 : 0.7), (0.86 + 0.14 * turn + 0.12 * speed) * pace);
      set('skid', now, skid, (0.75 + 0.35 * speed) * pace);
      set('rain', now, level * atmosphere.rain * (0.65 + 0.35 * speed), pace);
      set('water', now, water, (0.8 + 0.3 * speed) * pace);
      set('tunnel', now, level * atmosphere.enclosed, pace);
      set('sand', now, level * open * smoothstep(0.3, 1, atmosphere.dust), (0.85 + 0.25 * speed) * pace);
    },
  };
}
