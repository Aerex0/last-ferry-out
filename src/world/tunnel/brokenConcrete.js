import * as THREE from 'three';
import { natural, paint } from '../geometry.js';
import { pipe } from '../organic.js';

export const BROKEN = { hex: '#a49c8f', photo: 'rubble' };
const STEEL = natural('rust', 1.1);

/** Rough broken faces from quads of [x, y, z] corners, each in its own plane. */
export function brokenFaces(quads, look = BROKEN) {
  const faces = new THREE.BufferGeometry();
  faces.setAttribute('position', new THREE.Float32BufferAttribute(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flat()), 3));
  faces.computeVertexNormals();
  return paint(faces, look);
}

/** A bar of reinforcement that sticks out of broken concrete along `direction` and has been bent down on its way. */
export function bentBar(random, start, direction, length) {
  const droop = length * (0.15 + random() * 0.75);
  const aside = () => (random() - 0.5) * length * 0.5;
  const middle = start.map((value, i) => value + direction[i] * length * 0.55 - (i === 1 ? droop * 0.2 : 0));
  const tip = start.map((value, i) => value + direction[i] * length * (0.95 - 0.3 * random()) + (i === 1 ? -droop : aside()));
  return pipe([start, middle, tip], 0.014, STEEL, { sides: 3, steps: 4 });
}
