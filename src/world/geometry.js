import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const colour = new THREE.Color();

/** Bakes a flat colour and glow amount into a geometry so props can be merged into one draw call. */
export function paint(geometry, hex, glow = 0) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  const count = flat.attributes.position.count;
  colour.set(hex);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colour.toArray(colors, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  flat.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(count).fill(glow), 1));
  return flat;
}

export const box = (width, height, depth, x, y, z, hex, glow) =>
  paint(new THREE.BoxGeometry(width, height, depth).translate(x, y, z), hex, glow);

export const merge = (parts) => mergeGeometries(parts);
