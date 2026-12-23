import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { fracturedStone, heap, loft, pipe } from '../organic.js';

export function streetLamp() {
  const metal = '#3c434a';
  return merge([
    pipe([[0, 0, 0], [0, 4, 0], [0, 6.9, 0], [-0.35, 7.75, 0], [-1.1, 8, 0], [-1.7, 7.98, 0]], 0.1, metal, { steps: 14 }),
    paint(new THREE.CylinderGeometry(0.17, 0.27, 1.1, 10).translate(0, 0.55, 0), metal),
    paint(new THREE.CylinderGeometry(0.3, 0.34, 0.14, 10).translate(0, 0.07, 0), '#2c3136'),
    paint(new THREE.SphereGeometry(0.34, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.35, 0.55, 0.8).translate(-1.6, 7.92, 0), metal),
    paint(new THREE.SphereGeometry(0.27, 8, 4).scale(1.3, 0.35, 0.75).translate(-1.6, 7.9, 0), '#ffd9a0', 1),
  ]);
}

export function trafficLight() {
  const metal = '#2f3438';
  const lamp = (x, y, hex, glow) => paint(new THREE.SphereGeometry(0.13, 8, 6).scale(1, 1, 0.5).translate(x, y, 0.17), hex, glow);
  const hood = (x, y) => paint(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 8, 1, true, -1.7, 3.4).rotateX(Math.PI / 2).translate(x, y, 0.26), '#0d0f11');
  const lamps = (x) => [
    paint(new THREE.CapsuleGeometry(0.2, 0.9, 3, 8).scale(1, 1, 0.8).translate(x, 7.5, 0), '#15181b'),
    lamp(x, 7.9, '#ff2410', 1), lamp(x, 7.5, '#3a2a08', 0), lamp(x, 7.1, '#0a3018', 0),
    hood(x, 7.9), hood(x, 7.5), hood(x, 7.1),
  ];
  return merge([
    pipe([[0, 0, 0], [0, 4.4, 0], [0, 7.8, 0], [-0.4, 8.35, 0], [-1.4, 8.45, 0], [-2.5, 8.4, 0]], 0.09, metal),
    paint(new THREE.CylinderGeometry(0.16, 0.24, 0.9, 9).translate(0, 0.45, 0), metal),
    ...lamps(-1.9),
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
  const deckY = (x) => 10.8 + 1.5 * (1 - (x / 14) ** 2);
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
  parts.push(paint(fracturedStone(random, [3.2, 0.6, 3], 18).rotateZ(-1.0).translate(3.9, 10.1, 0), concrete));
  return merge(parts);
}

/** Tunnel mouth: voussoir arch and buttresses in a battered wall, broken along the top, under a rocky slope. */
export function portal() {
  const random = createRandom(43);
  const wall = new THREE.Shape([[-31, 0], [31, 0], [28.6, 6], [27, 9], [21, 11.4], [19.4, 13.6], [15, 14.5], [12.2, 13.1], [8, 15.2], [5.4, 14.1], [3, 13.2], [0.4, 14.8], [-4, 15.6], [-9, 14.2], [-13, 15], [-18, 13.4], [-25, 10.5], [-28, 7]].map(([x, y]) => new THREE.Vector2(x, y)));
  const mouth = new THREE.Path();
  mouth.moveTo(9.25, 0).lineTo(9.25, 4.3);
  mouth.absellipse(0, 4.3, 9.25, 3.3, 0, Math.PI, false).lineTo(-9.25, 0);
  wall.holes.push(mouth);
  const parts = [paint(new THREE.ExtrudeGeometry(wall, { depth: 2, bevelEnabled: false, curveSegments: 18 }).translate(0, 0, -1.4), '#77756c')];
  for (let i = 0; i <= 16; i++) {
    const angle = (i / 16) * Math.PI;
    const stone = fracturedStone(random, [2.1, 2.3, 1.5], 22).rotateZ(angle).translate(Math.cos(angle) * 10.2, 4.3 + Math.sin(angle) * 4.2, 0.9);
    parts.push(paint(stone, i % 2 ? '#938f84' : '#77736a'));
  }
  for (let course = 0; course < 9; course++) {
    const y = 0.7 + course * 1.42;
    for (let x = -28; x < 28; x += 2.6 + random() * 1.6) {
      if (Math.abs(x) < 12.4 && y < 9.6) continue;
      if (y > 13.4 - Math.abs(x) * 0.24 || random() < 0.13) continue;
      const depth = 0.55 + random() * 0.5;
      parts.push(paint(fracturedStone(random, [3.5, 1.65, depth * 2], 16).translate(x, y, 0.6), ['#87847a', '#7a776d', '#908b7f', '#6c6a62'][Math.floor(random() * 4)]));
    }
  }
  for (const x of [-22, -13.6, 13.6, 22]) {
    const height = 12.6 - Math.abs(x) * 0.22;
    parts.push(paint(new THREE.CylinderGeometry(0.75, 1.5, height, 6).scale(1, 1, 1.25).translate(x, height / 2, 1.1), '#827f75'));
  }
  for (let i = 0; i < 40; i++) {
    const x = (random() - 0.5) * 64;
    const size = 2.4 + random() * 5.4;
    parts.push(paint(fracturedStone(random, [size, size * 0.8, size], 13).translate(x, Math.max(2, 15 - Math.abs(x) * 0.3 + random() * 3), -3 - random() * 7), i % 3 ? '#66645a' : '#545a48'));
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 22; i++) {
      const size = 0.4 + random() ** 2 * 1.8;
      parts.push(paint(fracturedStone(random, [size, size * 0.7, size], 10).translate(side * (11.6 + random() * 10), size * 0.3, 1.8 + random() * 3.4), '#7d7a70'));
    }
  }
  parts.push(paint(new THREE.CapsuleGeometry(0.6, 7, 4, 10).rotateZ(Math.PI / 2).scale(1, 1, 0.3).translate(0, 9.9, 2.1), '#0d3a2a'));
  parts.push(box(6.2, 0.2, 0.1, 0, 10.05, 2.32, '#bfe8d8', 0.35), box(4.4, 0.18, 0.1, -0.8, 9.6, 2.32, '#bfe8d8', 0.35));
  for (let x = -7; x <= 7; x += 3.5) parts.push(paint(new THREE.SphereGeometry(0.26, 8, 5).translate(x, 8.95 - Math.abs(x) * 0.12, 2), '#ffb030', 1));
  return merge(parts);
}

const FROND_LENGTH = 4.2;

/** A drooping rib with two rows of separate leaflets. */
function frond(random, hex) {
  const curve = (t) => [t * FROND_LENGTH * (1 - 0.12 * t), 1.25 * t - 2.7 * t * t];
  const leaflets = 13;
  const position = [];
  const triangle = (...points) => position.push(...points.flat());
  for (let i = 1; i <= leaflets; i++) {
    const t = i / leaflets;
    const [x, y] = curve(t);
    const [x0, y0] = curve(t - 1 / leaflets);
    triangle([x0, y0, -0.04], [x, y, 0], [x0, y0, 0.04]);
    const reach = Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) * 0.85 + 0.22;
    for (const side of [-1, 1]) {
      if (random() < 0.08) continue;
      const tip = [x + reach * 0.65, y - reach * (0.45 + random() * 0.35), side * reach];
      triangle([x0, y0, 0], [x + 0.09, y, 0], tip);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  return paint(geometry, hex);
}

export function palm() {
  const random = createRandom(23);
  const parts = [];
  const height = 8.8;
  const rings = 17;
  const lean = (t) => t * t * 1.5;
  for (let i = 0; i < rings; i++) {
    const t = i / rings;
    const radius = 0.17 + 0.2 * (1 - t) ** 3;
    const ring = new THREE.CylinderGeometry(radius + 0.035, radius, height / rings, 6, 1, true);
    const shift = lean((i + 1) / rings) - lean(t);
    ring.rotateZ(-Math.atan2(shift, height / rings)).translate(lean(t + 0.5 / rings), (t + 0.5 / rings) * height, 0);
    parts.push(paint(ring, i % 2 ? '#66503a' : '#705840'));
  }
  const crown = (count, tilt, scale, hexes) => {
    for (let i = 0; i < count; i++) {
      const leaf = frond(random, hexes[i % hexes.length]).scale(scale, scale, scale);
      leaf.rotateZ(tilt + (random() - 0.5) * 0.25).rotateY((i / count) * Math.PI * 2 + random() * 0.4);
      parts.push(leaf.translate(lean(1), height, 0));
    }
  };
  crown(9, 0.4, 0.95, ['#4c6a2c', '#3c5a26', '#5a7033']);
  crown(10, -0.1, 1.05, ['#3a5624', '#47602a']);
  crown(7, -0.75, 0.75, ['#7a6236', '#6a5a30']);
  return merge(parts);
}

/**
 * Collapsed masonry about 6 m wide: a low grit core buried under fragments of every size, snapped
 * slabs and bent rebar. `fragments` sets the cost.
 */
export function debrisMound(seed, fragments) {
  const random = createRandom(seed);
  const parts = [heap(2.6, 0.95, 3.5, seed, '#57524a')];
  const liftAt = (across, along) => 1.15 * Math.max(0, 1 - Math.hypot(across / 2.8, along / 3.8));
  const tones = ['#7f796d', '#928b7e', '#69635a', '#7a4c3c', '#8a8378', '#5c5750'];
  for (let i = 0; i < fragments; i++) {
    const reach = Math.sqrt(random());
    const angle = random() * Math.PI * 2;
    const [across, along] = [Math.cos(angle) * reach * 3, Math.sin(angle) * reach * 4];
    const slab = i < 7;
    const size = slab ? 1 + random() * 0.8 : 0.16 + random() ** 2.6 * 0.95;
    const stone = fracturedStone(random, slab ? [size * 1.9, 0.34, size * 1.3] : [size * (0.8 + random() * 0.6), size * 0.75, size], slab ? 13 : 8);
    stone.rotateX((random() - 0.5) * (slab ? 1.3 : 3)).rotateZ((random() - 0.5) * (slab ? 1.3 : 3)).rotateY(random() * 6);
    parts.push(paint(stone.translate(across, liftAt(across, along) + size * 0.14, along), tones[i % tones.length]));
  }
  for (let i = 0; i < Math.min(9, fragments / 5); i++) {
    const [x, z] = [(random() - 0.5) * 3, (random() - 0.5) * 4];
    parts.push(pipe([[x, 0.4, z], [x + random() * 0.6 - 0.3, 1.3, z + random() * 0.6 - 0.3], [x + random() * 2 - 1, 1.6 + random() * 0.8, z + random() * 2 - 1]], 0.026, '#5a3020', { sides: 4, steps: 5 }));
  }
  return merge(parts);
}

/** Bricks and grit low enough to drive over, scattered on a 14 x 20 m patch. */
export function litter() {
  const random = createRandom(101);
  const parts = [];
  for (let i = 0; i < 70; i++) {
    const size = 0.05 + random() ** 4 * 0.3;
    const piece = fracturedStone(random, [size * 1.6, size * 0.7, size], 7).rotateY(random() * 6);
    parts.push(paint(piece.translate((random() - 0.5) * 14, size * 0.16, (random() - 0.5) * 20), ['#4d4a45', '#5f5b53', '#3c3a37', '#5e3e32'][i % 4]));
  }
  return merge(parts);
}

/** Steel arch lining the tunnel; `section` is the shell outline from floor to crown. */
export function tunnelRib(section) {
  const parts = [];
  for (let i = 0; i < section.length - 1; i++) {
    const [x0, y0] = section[i];
    const [x1, y1] = section[i + 1];
    const length = Math.hypot(x1 - x0, y1 - y0);
    const beam = new THREE.BoxGeometry(length + 0.12, 0.3, 0.42).rotateZ(Math.atan2(y1 - y0, x1 - x0));
    parts.push(paint(beam.translate(((x0 + x1) / 2) * 0.985, (y0 + y1) / 2 - 0.08, 0), i % 2 ? '#4a3a30' : '#54463a'));
  }
  return merge(parts);
}

/** What surrounds a hole in the tunnel roof: a rock chimney lit from above, broken slabs and hanging bars. */
export function breach() {
  const random = createRandom(59);
  const chimney = new THREE.CylinderGeometry(4.4, 4.8, 9, 14, 5, true).toNonIndexed();
  const { position } = chimney.attributes;
  const index = chimney.attributes.position.array;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [index[i * 3], index[i * 3 + 1], index[i * 3 + 2]];
    const lump = 0.86 + 0.22 * Math.sin(x * 2.1 + y * 1.3) * Math.cos(z * 1.9 - y * 0.8);
    position.setXYZ(i, x * lump * 0.86, y + 4.5, z * lump * 1.25);
  }
  const rock = [];
  for (let i = 0; i < position.count; i += 3) for (const v of [i, i + 2, i + 1]) rock.push(position.getX(v), position.getY(v), position.getZ(v));
  const inner = new THREE.BufferGeometry();
  inner.setAttribute('position', new THREE.Float32BufferAttribute(rock, 3));
  inner.computeVertexNormals();
  const walls = paint(inner, '#8b8f8a');
  for (let i = 0; i < walls.attributes.aGlow.count; i++) walls.attributes.aGlow.setX(i, 0.015 + 0.2 * (rock[i * 3 + 1] / 9) ** 1.6);
  const parts = [walls, paint(new THREE.CircleGeometry(6, 14).rotateX(Math.PI / 2).translate(0, 8.8, 0), '#e6f1f2', 0.42)];
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + random() * 0.3;
    const x = Math.cos(angle) * 3.1;
    const z = Math.sin(angle) * 4.9;
    const slab = fracturedStone(random, [1.3 + random() * 1.9, 0.6, 1.3 + random() * 1.6], 13);
    slab.rotateZ((random() - 0.4) * 0.9).rotateX((random() - 0.5) * 0.9).rotateY(-angle).translate(x, 0.05 + random() * 0.3, z);
    parts.push(paint(slab, i % 3 ? '#6e716e' : '#585b59'));
    const drop = 0.7 + random() * 1.9;
    const [endX, endZ] = [x * 0.88 + (random() - 0.5) * drop, z * 0.88 + (random() - 0.5) * drop];
    parts.push(pipe([[x * 0.95, 0.1, z * 0.95], [x * 0.84, -drop * 0.35, z * 0.84], [endX, -drop, endZ]], 0.028, '#5a3020', { sides: 4, steps: 5 }));
  }
  return merge(parts);
}
