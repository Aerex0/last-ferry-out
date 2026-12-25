import * as THREE from 'three';
import { TUNNEL } from './course.js';

const attribute = (values, size) => new THREE.Float32BufferAttribute(values, size);

/**
 * A piece of the tunnel's lining for the material of the shell, in road space with its origin so many metres into the tunnel.
 * It comes as quads of corners { at: [x, y, metres], normal, around, along, fromBreak }: `around` and `along` place the tiles,
 * `fromBreak` is how many metres are left to the edge where the lining has broken off, if there is one.
 */
export function liningGeometry(quads, origin) {
  const corners = quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', attribute(corners.flatMap(({ at: [x, y, metres] }) => [x, y, origin - metres]), 3));
  geometry.setAttribute('normal', attribute(corners.flatMap(({ normal }) => normal), 3));
  geometry.setAttribute('aShell', attribute(corners.flatMap(({ at: [x, , metres], along = metres, around, fromBreak = 9 }) => [x, TUNNEL.start + along, around, 1 + fromBreak]), 4));
  return geometry;
}
