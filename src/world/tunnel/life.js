import * as THREE from 'three';
import { GAP_SPACING, gapX } from '../roadLayout.js';
import { LAP_LENGTH } from '../route.js';
import { TUNNEL } from './course.js';

const SEEN = { from: 6, to: 95 };
const flooded = Math.floor((TUNNEL.start + 522) / GAP_SPACING);

/**
 * What moves in the tunnel while nobody drives there: spray where water lands, sparks from torn cables. `rate` is how often
 * a second it happens, `pulse` how many seconds pass between bursts, if it comes in bursts.
 */
const SOURCES = [
  { metres: 886, x: 8.3, y: 0.3, rate: 26, kind: 'mist', rise: 1.4, look: { size: 0.8, life: 0.9, count: 1, spread: 1.6 } },
  { metres: 886, x: 8.3, y: 0.25, rate: 22, kind: 'droplet', rise: 3.2, look: { size: 0.02, life: 0.6, count: 3, spread: 2.4 } },
  { metres: 522, x: gapX(flooded), y: 0.3, rate: 24, kind: 'mist', rise: 1.1, look: { size: 0.9, life: 0.8, count: 1, spread: 2.6 } },
  { metres: 522, x: gapX(flooded), y: 0.25, rate: 26, kind: 'droplet', rise: 3, look: { size: 0.02, life: 0.6, count: 3, spread: 3.2 } },
  ...[[352, -9, 2.7], [428, -5.4, 6.7], [500, 5.4, 6.7], [748, -5.4, 6.7], [812, 9, 2.6]].map(([metres, x, y], i) => ({
    metres, x, y, rate: 14, pulse: 1.3 + i * 0.37, kind: 'sparks', rise: -0.6, look: { size: 0.012, life: 0.9, count: 5, spread: 2.2 },
  })),
];
const BURST = 0.28;

export function createTunnelLife({ track, particles }) {
  const position = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const due = SOURCES.map(() => 0);
  let time = 0;

  return {
    update(dt, playerS) {
      time += dt;
      const lapStart = Math.floor(playerS / LAP_LENGTH) * LAP_LENGTH + TUNNEL.start;
      SOURCES.forEach(({ metres, x, y, rate, pulse, kind, rise, look }, i) => {
        const ahead = lapStart + metres - playerS;
        if (ahead < -SEEN.from || ahead > SEEN.to || (pulse && time % pulse > BURST)) return;
        due[i] += dt * rate;
        if (due[i] < 1) return;
        due[i] %= 1;
        particles.emit(kind, track.toWorld(lapStart + metres, x, y, position), velocity.set(0, rise, 0), look);
      });
    },
  };
}
