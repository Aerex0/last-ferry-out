import * as THREE from 'three';
import { VIEW } from '../config.js';
import { lerp } from '../core/math.js';
import { SLOT_COUNT } from './streaming.js';

/**
 * A strip mesh that follows the track: one block of rows per chunk slot in a single buffer.
 * `profile` lists cross-section points { x, y, u, seaY?, around? }; consecutive pairs form faces.
 * `around`, if given, replaces the row's z in the extra attribute.
 */
export function createRibbon(track, profile, segments, material, extraName) {
  const faces = profile.slice(1).map((_, i) => i);

  const rows = segments + 1;
  const perSlot = rows * faces.length * 2;
  const vertexCount = perSlot * SLOT_COUNT;
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3);
  const normal = new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3);
  const extra = new THREE.BufferAttribute(new Float32Array(vertexCount * 4), 4);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute(extraName, extra);

  const index = [];
  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    for (let row = 0; row < segments; row++) {
      for (let face = 0; face < faces.length; face++) {
        const a = slot * perSlot + (row * faces.length + face) * 2;
        const b = a + 1;
        const c = a + faces.length * 2;
        index.push(a, b, c, b, c + 1, c);
      }
    }
  }
  geometry.setIndex(index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 600);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;

  const faceNormals = faces.map((i) => {
    const dx = profile[i + 1].x - profile[i].x;
    const dy = profile[i + 1].y - profile[i].y;
    const length = Math.hypot(dx, dy);
    return { x: -dy / length, y: dx / length };
  });

  const point = new THREE.Vector3();

  /** `rowAt(row)` returns { s, z, w, sea? } for each row; a null s collapses the row and `sea` 0..1 lowers it to seaY. */
  const write = (slot, rowAt) => {
    let vertex = slot * perSlot;
    for (let row = 0; row < rows; row++) {
      const { s, z, w, sea = 0 } = rowAt(row);
      const yaw = s === null ? 0 : track.yaw(s);
      for (let face = 0; face < faces.length; face++) {
        const flat = faceNormals[face];
        for (let end = 0; end < 2; end++) {
          const corner = profile[faces[face] + end];
          if (s === null) point.set(0, -50, 0);
          else track.toWorld(s, corner.x, lerp(corner.y, corner.seaY ?? corner.y, sea), point);
          position.setXYZ(vertex, point.x, point.y, point.z);
          normal.setXYZ(vertex, flat.x * Math.cos(yaw), flat.y, -flat.x * Math.sin(yaw));
          extra.setXYZW(vertex, corner.u, s ?? 0, corner.around ?? z, w);
          vertex++;
        }
      }
    }
    for (const attribute of [position, normal, extra]) {
      attribute.addUpdateRange(slot * perSlot * attribute.itemSize, perSlot * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  };

  const follow = (s) => {
    track.toWorld(s + (VIEW.ahead - VIEW.behind) / 2, 0, 0, geometry.boundingSphere.center);
  };

  return { mesh, write, follow };
}
