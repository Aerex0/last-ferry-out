import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const attribute = (values) => new THREE.InstancedBufferAttribute(new Float32Array(values), values.length);

/** One huge object. It is a single-instance InstancedMesh because the shared materials expect instance data. */
export function createGiant(geometry, material, { style = null, castShadow = false } = {}) {
  const own = geometry.index ? geometry : mergeVertices(geometry);
  if (style === null) {
    own.setAttribute('aPower', attribute([1]));
  } else {
    own.setAttribute('aFall', attribute([0, 0, 0, 1e7]));
    own.setAttribute('aInfo', attribute([style, 3.7, 0, 0]));
  }
  const mesh = new THREE.InstancedMesh(own, material, 1);
  mesh.setMatrixAt(0, new THREE.Matrix4());
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = castShadow;
  mesh.layers.enable(1);
  return mesh;
}

const position = new THREE.Vector3();
const scaling = new THREE.Vector3();
const rotation = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');
const matrix = new THREE.Matrix4();

/** Poses a giant in track space; angles follow the road direction at s. */
export function poseGiant(mesh, track, { s, x, y = 0, yaw = 0, pitch = 0, roll = 0, scale = 1 }) {
  track.toWorld(s, x, y, position);
  rotation.setFromEuler(euler.set(pitch, track.yaw(s) + yaw, roll));
  mesh.setMatrixAt(0, matrix.compose(position, rotation, scaling.setScalar(scale)));
  mesh.instanceMatrix.needsUpdate = true;
}
