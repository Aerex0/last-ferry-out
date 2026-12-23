import * as THREE from 'three';

const origin = new THREE.Vector3();
const yawAxis = new THREE.Vector3(0, 1, 0);
const one = new THREE.Vector3(1, 1, 1);
const tilted = new THREE.Quaternion();
const heading = new THREE.Quaternion();
const pivot = new THREE.Matrix4();

/** Pose of a model standing at `ground` and leaning by `tilt` around a level axis, kept clear of the road. */
export function poseLeaning(matrix, ground, yaw, axis, tilt, { height, halfWidth }) {
  const centre = Math.min(height, halfWidth) / 2;
  tilted.setFromAxisAngle(axis, tilt).multiply(heading.setFromAxisAngle(yawAxis, yaw));
  origin.set(ground.x, ground.y + centre + Math.abs(Math.sin(tilt)) * halfWidth * 0.6, ground.z);
  return matrix.compose(origin, tilted, one).multiply(pivot.makeTranslation(0, -centre, 0));
}

const RATE = 5.5;
const FADE = 4.5;
export const ROCKING_SECONDS = 1;

/** Something heavy dropping flat: over quickly, then a rock or two that dies away. */
export const rockToRest = (tilt, seconds) => tilt * Math.exp(-FADE * seconds) * Math.abs(Math.cos(RATE * seconds));
