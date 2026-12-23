import * as THREE from 'three';

const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();
const position = new THREE.Vector3();
const scale = new THREE.Vector3();
const axisY = new THREE.Vector3(0, 1, 0);
const direction = new THREE.Vector3();

/** One instanced piece of a model, placed in the model's frame (forward -Z, ground at y = 0). */
export function part(mesh, color, at, size = [1, 1, 1], turn = [0, 0, 0]) {
  quaternion.setFromEuler(euler.set(...turn));
  const matrix = new THREE.Matrix4().compose(position.set(...at), quaternion, scale.set(...size));
  return { mesh, color: new THREE.Color(...color), matrix, blink: false };
}

export const blinking = (piece) => Object.assign(piece, { blink: true });

/** A tube between two points. */
export function tube(color, from, to, radius) {
  direction.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const length = direction.length();
  quaternion.setFromUnitVectors(axisY, direction.normalize());
  position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
  const matrix = new THREE.Matrix4().compose(position, quaternion, scale.set(radius * 2, length, radius * 2));
  return { mesh: 'pipe', color: new THREE.Color(...color), matrix, blink: false };
}

export function transform(parts, matrix) {
  for (const piece of parts) piece.matrix.premultiply(matrix);
  return parts;
}
