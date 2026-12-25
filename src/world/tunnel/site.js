import * as THREE from 'three';
import { VIEW } from '../../config.js';
import { LAP_LENGTH } from '../route.js';
import { TUNNEL } from './course.js';

const UP = new THREE.Vector3(0, 1, 0);
const vector = new THREE.Vector3();

/**
 * Bends a shape along the road. It comes in road space: x to the right of the middle, y up and z against the direction of
 * travel, with its origin so many metres into the tunnel.
 */
export function bend(track, metres, geometry) {
  const { position, normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const s = TUNNEL.start + metres - position.getZ(i);
    vector.fromBufferAttribute(normal, i).applyAxisAngle(UP, track.yaw(s));
    normal.setXYZ(i, vector.x, vector.y, vector.z);
    track.toWorld(s, position.getX(i), position.getY(i), vector);
    position.setXYZ(i, vector.x, vector.y, vector.z);
  }
  return geometry;
}

/** Shows something that stands once in every lap while the player is near. `object` is built where it stands in the first one. */
export function createSite({ scene, track }, object, { from, to }) {
  object.visible = false;
  scene.add(object);
  return {
    update(playerS) {
      const lapStart = Math.floor(playerS / LAP_LENGTH) * LAP_LENGTH;
      const metres = playerS - lapStart - TUNNEL.start;
      object.visible = metres > from - VIEW.ahead && metres < to + VIEW.behind;
      if (object.visible) track.toWorld(lapStart, 0, 0, object.position);
    },
  };
}
