import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { merge, natural, paint } from '../geometry.js';
import { fracturedStone, ironPost, loft, pipe } from '../organic.js';

const IRON = '#34362f';

export function streetLamp() {
  return merge([
    paint(ironPost([[0.33, 0], [0.33, 0.12], [0.24, 0.2], [0.21, 1], [0.25, 1.05], [0.25, 1.13], [0.14, 1.22], [0.12, 3.6], [0.16, 3.64], [0.16, 3.72], [0.11, 3.78], [0.095, 6.6]]), IRON),
    pipe([[0, 6.5, 0], [0, 6.95, 0], [-0.32, 7.72, 0], [-1.05, 8, 0], [-1.45, 8, 0]], 0.07, IRON, { steps: 12 }),
    pipe([[0, 6.75, 0], [-0.5, 7.05, 0], [-0.72, 7.6, 0], [-0.62, 7.86, 0]], 0.028, IRON, { sides: 5, steps: 8 }),
    paint(new THREE.SphereGeometry(0.34, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.3, 0.75, 0.85).translate(-1.6, 7.86, 0), IRON),
    paint(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 14).scale(1, 1, 0.68).translate(-1.6, 7.86, 0), IRON),
    paint(new THREE.SphereGeometry(0.27, 10, 5).scale(1.3, 0.5, 0.75).translate(-1.6, 7.84, 0), '#ffd9a0', 1),
  ]);
}

export function trafficLight() {
  const lamp = (x, y, hex, glow) => paint(new THREE.SphereGeometry(0.13, 8, 6).scale(1, 1, 0.5).translate(x, y, 0.17), hex, glow);
  const hood = (x, y) => paint(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 8, 1, true, -1.7, 3.4).rotateX(Math.PI / 2).translate(x, y, 0.26), '#0d0f11');
  const lamps = (x) => [
    paint(new THREE.CapsuleGeometry(0.2, 0.9, 3, 8).scale(1, 1, 0.8).translate(x, 7.5, 0), '#15181b'),
    lamp(x, 7.9, '#ff2410', 1), lamp(x, 7.5, '#3a2a08', 0), lamp(x, 7.1, '#0a3018', 0),
    hood(x, 7.9), hood(x, 7.5), hood(x, 7.1),
  ];
  return merge([
    paint(ironPost([[0.3, 0], [0.3, 0.1], [0.2, 0.18], [0.18, 0.9], [0.22, 0.94], [0.22, 1.02], [0.12, 1.1], [0.09, 7.6]]), IRON),
    pipe([[0, 7.5, 0], [0, 7.85, 0], [-0.4, 8.35, 0], [-1, 8.45, 0], [-1.9, 8.4, 0]], 0.075, IRON),
    ...lamps(-1.3),
    ...lamps(0.05),
  ]);
}

/** A cable sagging from x = -0.5 to 0.5; scale x to the span. */
export function cable() {
  const segments = 12;
  const parts = [];
  const sag = (t) => -3 * (1 - (2 * t - 1) ** 2);
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const rise = sag(t1) - sag(t0);
    const segment = new THREE.PlaneGeometry(1 / segments, 0.07);
    const position = segment.attributes.position;
    for (let v = 0; v < position.count; v++) {
      position.setY(v, position.getY(v) + (position.getX(v) > 0 ? rise / 2 : -rise / 2));
    }
    parts.push(paint(segment.translate(t0 - 0.5 + 0.5 / segments, (sag(t0) + sag(t1)) / 2, 0), '#050607'));
  }
  return merge(parts);
}

/** Torn pedestrian bridge: arched deck with truss rails, snapped on the right and hanging by its bars. */
export function skywalk() {
  const random = createRandom(19);
  const concrete = '#7b7d7b';
  const steel = '#4a4038';
  const deckY = (x) => 13 + 1.5 * (1 - (x / 14) ** 2);
  const deck = (from, to, droop) => {
    const rings = Array.from({ length: 11 }, (_, i) => {
      const x = from + ((to - from) * i) / 10;
      const ragged = i === 10 ? 0.7 : 0;
      const y = deckY(x) - droop * (i / 10) ** 2;
      return [[x + random() * ragged, y - 0.32, 1.7], [x - random() * ragged, y - 0.32, -1.7], [x + random() * ragged, y + 0.06, -1.75], [x + random() * ragged, y + 0.06, 1.75]];
    });
    return loft(rings, () => concrete);
  };
  const rail = (from, to, droop, z) => {
    const parts = [];
    const steps = Math.round(Math.abs(to - from) / 1.5);
    const at = (i, lift) => {
      const x = from + ((to - from) * i) / steps;
      return [x, deckY(x) - droop * (i / steps) ** 2 + lift, z];
    };
    parts.push(pipe(Array.from({ length: steps + 1 }, (_, i) => at(i, 1.35)), 0.06, steel, { sides: 5, steps: steps * 2 }));
    for (let i = 0; i < steps; i++) {
      parts.push(pipe([at(i, 0), at(i + 1, 1.35)], 0.035, steel, { sides: 4, steps: 1 }), pipe([at(i, 0), at(i, 1.35)], 0.035, steel, { sides: 4, steps: 1 }));
    }
    return parts;
  };
  const pier = (x) => paint(new THREE.CylinderGeometry(0.75, 1.05, deckY(x) - 0.2, 12).scale(1, 1, 1.5).translate(x, deckY(x) / 2 - 0.1, 0), concrete);
  const parts = [pier(-12.6), pier(12.6), deck(-14, 2.5, 0.7), deck(14, 7, 2)];
  for (const z of [-1.65, 1.65]) parts.push(...rail(-14, 2.5, 0.7, z), ...rail(14, 7, 2, z));
  for (let i = 0; i < 12; i++) {
    const inward = i < 7 ? 1 : -1;
    const x = i < 7 ? 2.3 : 7.2;
    const z = random() * 3 - 1.5;
    const y = deckY(x) - (i < 7 ? 0.9 : 2.2);
    parts.push(pipe([[x, y, z], [x + 0.7 * inward, y - 0.4, z], [x + (random() - 0.2) * 1.4 * inward, y - 1.2 - random() * 0.6, z + random() - 0.5]], 0.03, '#5a2f1c', { sides: 4, steps: 4 }));
  }
  parts.push(paint(fracturedStone(random, [3.2, 0.6, 3], 18).rotateZ(-1.0).translate(3.9, 12.3, 0), concrete));
  return merge(parts);
}

/** Reinforcing bars that stick out of a mound in bundles, the way they lay in the concrete, each bent a little by the fall. */
export function bentRods() {
  const random = createRandom(5);
  const bundles = Array.from({ length: 5 }, () => {
    const [x, z] = [(random() - 0.5) * 2.6, (random() - 0.5) * 6];
    const heading = random() * Math.PI * 2;
    const [aheadX, aheadZ] = [Math.cos(heading), Math.sin(heading)];
    const rise = 0.25 + random() * 0.9;
    return Array.from({ length: 4 }, (_, i) => {
      const [footX, footZ] = [x - aheadZ * (i - 1.5) * 0.16, z + aheadX * (i - 1.5) * 0.16];
      const length = 0.7 + random() * 0.9;
      const at = (share, stray) => [
        footX + aheadX * length * share + (random() - 0.5) * stray, 0.35 + rise * length * share * (1 - share * 0.35), footZ + aheadZ * length * share + (random() - 0.5) * stray,
      ];
      return pipe([at(0, 0), at(0.5, 0.06), at(1, 0.32)], 0.012, natural('rust', 0.7), { sides: 4, steps: 4 });
    });
  });
  return merge(bundles.flat());
}
