import * as THREE from 'three';
import { AXLES, WHEEL_RADIUS } from './wreckShell.js';

const TRACK = 0.785;
/** [radius, across] over a tyre, for a wheel of radius 1; its outer side comes last. */
const TYRE = [[0.6, -0.3], [0.66, -0.335], [0.86, -0.345], [0.955, -0.3], [0.99, -0.2], [1, 0], [0.99, 0.2], [0.955, 0.3], [0.86, 0.345], [0.66, 0.335], [0.615, 0.3]];
/** Over the edge of the rim into its dish, and to the brake behind the spokes. */
const RIM = [[0.63, 0.31], [0.6, 0.315], [0.575, 0.27], [0.56, 0.02]];
const HUB = [[0.17, 0.12], [0.165, 0.2], [0.13, 0.225], [0.001, 0.23]];
const SPOKES = 5;
/** What the wheels keep at each level of detail. */
const DETAIL = [
  { sides: 26, tyre: TYRE, hasSpokes: true },
  { sides: 14, tyre: [0, 2, 4, 6, 8, 10].map((i) => TYRE[i]), hasSpokes: true },
  { sides: 8, tyre: [TYRE[2], TYRE[4], TYRE[6], TYRE[8], [0.01, 0.2]], hasSpokes: false },
];

const lathe = (profile, sides) => new THREE.LatheGeometry(profile.map(([radius, across]) => new THREE.Vector2(radius, across)), sides).rotateZ(-Math.PI / 2);

/** One arm of the rim, `width` wide at the hub and wider towards the tyre, its face turned outwards. */
function spoke(width, turn) {
  const arm = new THREE.BoxGeometry(width, 0.44, 0.2);
  const { position } = arm.attributes;
  for (let i = 0; i < position.count; i++) {
    const share = position.getY(i) / 0.44 + 0.5;
    const isFace = position.getZ(i) > 0;
    position.setXYZ(i, position.getX(i) * (1 + 0.5 * share) * (isFace ? 0.8 : 1), 0.14 + share * 0.45, position.getZ(i) * 0.5 + 0.17 + 0.05 * share);
  }
  arm.computeVertexNormals();
  return arm.rotateY(Math.PI / 2).rotateX(turn);
}

const disc = (radius, across, sides) => new THREE.CircleGeometry(radius, sides).rotateY(Math.PI / 2).translate(across, 0, 0);

/** The parts of a wheel of radius 1 that faces along +X, each with its finish. */
function wheel({ sides, tyre, hasSpokes }, { rubber, alloy, steel, cavity }, { hasTyre, spokeWidth }) {
  const parts = hasTyre ? [[lathe(tyre, sides), rubber]] : [];
  if (!hasSpokes) return [...parts, [disc(0.6, 0.21, sides), alloy]];
  parts.push([lathe(RIM, sides), alloy], [lathe(HUB, 10), alloy], [disc(0.57, 0.02, sides), cavity], [disc(0.42, 0.05, sides), steel]);
  for (let i = 0; i < SPOKES; i++) parts.push([spoke(spokeWidth, (i / SPOKES) * Math.PI * 2), alloy]);
  return parts;
}

/** Puts the four wheels under a car at one level of detail; a fire leaves only their rims. `steer` turns the front ones. */
export function addWheels(mesh, level, finishes, { hasTyre, spokeWidth, steer }) {
  for (const z of AXLES) {
    for (const side of [1, -1]) {
      const pose = new THREE.Matrix4().makeRotationY((side < 0 ? Math.PI : 0) + (z < 0 ? steer : 0)).setPosition(side * TRACK, WHEEL_RADIUS, z).multiply(new THREE.Matrix4().makeRotationX(z * 7.3 + side));
      pose.scale(new THREE.Vector3(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_RADIUS));
      for (const [part, finish] of wheel(DETAIL[level], finishes, { hasTyre, spokeWidth })) mesh.solid(part.applyMatrix4(pose), finish);
    }
  }
}
