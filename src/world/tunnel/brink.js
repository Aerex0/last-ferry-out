import * as THREE from 'three';
import { createRandom, lerp } from '../../core/math.js';
import { cover, paint } from '../geometry.js';
import { noise } from '../noise.js';
import { CUT } from './course.js';
import { brinkAt, farBrinkAt, surfaceAt } from './cutShape.js';

const GRASSES = ['#5c4f2c', '#6a5a35', '#454326', '#3b3220'].map((hex) => ({ hex, photo: 'earth' }));
const SPACING = 0.055;
const HALF_WIDTH = 24;

/** Points a metre apart along the brink: on both sides from the player onwards, and across the far end. */
function lines() {
  const side = (sign) => Array.from({ length: CUT.to - CUT.from + 6 }, (_, i) => {
    const metres = CUT.from - 1 + i;
    const x = sign * brinkAt(metres, sign);
    return { x, metres, y: surfaceAt(x, metres) };
  });
  const across = Array.from({ length: HALF_WIDTH * 2 + 1 }, (_, i) => {
    const [x, metres] = [i - HALF_WIDTH, farBrinkAt(i - HALF_WIDTH)];
    return { x, metres, y: surfaceAt(x, metres) };
  });
  return [{ points: side(-1), inward: [1, 0] }, { points: side(1), inward: [-1, 0] }, { points: across, inward: [0, 1] }];
}

/** A tuft as one triangle: `foot` is the middle of its base, `along` half of that base, `tip` where it ends, seen from `inward`. */
function tuft(foot, along, tip, inward) {
  const [a, b] = [foot.map((value, i) => value - along[i]), foot.map((value, i) => value + along[i])];
  const facing = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a)).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...tip), new THREE.Vector3(...a)));
  return facing.x * inward[0] + facing.z * inward[1] > 0 ? [a, b, tip] : [b, a, tip];
}

/** Turf that hangs over the edges of the open cut, and dry grass that stands on them against the sky. */
export function grassyBrink(origin) {
  const random = createRandom(61);
  const triangles = [];
  for (const { points, inward } of lines()) {
    for (let i = 1; i < points.length; i++) {
      const [from, to] = [points[i - 1], points[i]];
      const length = Math.hypot(to.x - from.x, to.metres - from.metres);
      for (let away = random() * SPACING; away < length; away += SPACING) {
        const share = away / length;
        const metres = lerp(from.metres, to.metres, share);
        const foot = [lerp(from.x, to.x, share), lerp(from.y, to.y, share) + 0.05, origin - metres];
        const dense = noise(foot[0] / 1.9 + 7, metres / 1.9);
        if (random() > dense * 1.7 - 0.2) continue;
        const half = 0.02 + random() * 0.05;
        const along = [((to.x - from.x) / length) * half, 0, (-(to.metres - from.metres) / length) * half];
        const reach = (out, up) => [foot[0] + inward[0] * out + (random() - 0.5) * 0.35, foot[1] + up, foot[2] + inward[1] * out + (random() - 0.5) * 0.35];
        triangles.push(tuft(foot, along, reach(0.1 + random() * 0.4, (-0.2 - random() ** 2 * 0.9) * (0.4 + dense)), inward));
        triangles.push(tuft(foot, along, reach(random() * 0.4 - 0.15, (0.1 + random() ** 2 * 0.6) * (0.3 + dense)), inward));
      }
    }
  }
  const grass = new THREE.BufferGeometry();
  grass.setAttribute('position', new THREE.Float32BufferAttribute(triangles.flat(2), 3));
  grass.computeVertexNormals();
  const painted = paint(grass, GRASSES[0]);
  triangles.forEach((_, i) => cover(painted.attributes, i * 3, i * 3 + 3, GRASSES[Math.floor(random() * GRASSES.length)]));
  return painted;
}
