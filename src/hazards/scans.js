import * as THREE from 'three';
import { MODELS } from '../assets/manifest.js';
import { layerOf } from './photos.js';

/** One level of a scanned model with the vertex attributes of the hazard material; `tint` brightens or darkens its photo. */
function covered(geometry, layer, { tint = 1, shine = 1 }) {
  const { position, normal, uv } = geometry.attributes;
  const { count } = position;
  const photos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) photos.set([uv.getX(i), uv.getY(i), layer], i * 3);
  const normals = Float32Array.from({ length: count * 3 }, (_, i) => normal.getComponent(Math.floor(i / 3), i % 3));
  const skins = Float32Array.from({ length: count * 4 }, (_, i) => [shine, 0, 1, 0][i % 4]);
  return new THREE.BufferGeometry()
    .setAttribute('position', position)
    .setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    .setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(tint), 3))
    .setAttribute('photo', new THREE.BufferAttribute(photos, 3))
    .setAttribute('skin', new THREE.BufferAttribute(skins, 4))
    .setIndex(geometry.index);
}

/** The levels of detail of a scanned model, fine to coarse, ready for the part pool. */
export const scanned = (assets, name, look = {}) =>
  assets.shapes(name).map(({ geometry }) => covered(geometry, layerOf(MODELS[name]), look));
