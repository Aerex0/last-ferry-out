import * as THREE from 'three';
import { CAR } from '../config.js';
import { AXLES } from './bodyShell.js';
import { box, merge } from './geometry.js';

const R = CAR.wheelRadius;
const HALF_TYRE = 0.15;
const RADIAL = 32;

export const WHEELS = [
  { x: -0.86, z: AXLES.front, width: 1, front: true },
  { x: 0.86, z: AXLES.front, width: 1, front: true },
  { x: -0.85, z: AXLES.rear, width: 1.22, front: false },
  { x: 0.85, z: AXLES.rear, width: 1.22, front: false },
];

const lathe = (profile) =>
  new THREE.LatheGeometry(profile.map(([radius, x]) => new THREE.Vector2(radius, x)), RADIAL).rotateZ(-Math.PI / 2);

const tyreGeometry = () =>
  lathe([
    [R * 0.7, -HALF_TYRE * 0.85], [R * 0.86, -HALF_TYRE], [R * 0.97, -HALF_TYRE * 0.86], [R, -HALF_TYRE * 0.6],
    [R, -0.03], [R * 0.975, -0.02], [R * 0.975, 0.02], [R, 0.03],
    [R, HALF_TYRE * 0.6], [R * 0.97, HALF_TYRE * 0.86], [R * 0.86, HALF_TYRE], [R * 0.7, HALF_TYRE * 0.85],
  ]);

/** Outer face towards +x. */
function rimGeometry() {
  const parts = [
    lathe([
      [R * 0.62, -0.12], [R * 0.65, 0], [R * 0.66, 0.11], [R * 0.72, 0.135], [R * 0.72, 0.12], [R * 0.69, 0.1],
    ]),
    new THREE.CylinderGeometry(0.055, 0.065, 0.05, 16).rotateZ(-Math.PI / 2).translate(0.11, 0, 0),
  ];
  for (let i = 0; i < 5; i++) {
    for (const fork of [-0.17, 0.17]) {
      const spoke = box(0.028, R * 0.62, 0.026, 0.105, R * 0.36, 0).rotateX(fork);
      parts.push(spoke.rotateX((i / 5) * Math.PI * 2));
    }
  }
  return merge(parts);
}

const discGeometry = () =>
  merge([
    new THREE.CylinderGeometry(R * 0.55, R * 0.55, 0.025, RADIAL).rotateZ(-Math.PI / 2).translate(0.03, 0, 0),
    new THREE.CircleGeometry(R * 0.66, RADIAL).rotateY(Math.PI / 2).translate(-0.11, 0, 0),
    box(0.05, 0.09, 0.14, 0.04, R * 0.46, 0.03),
  ]);

/** Four wheels drawn as three instanced meshes; pose(index, height, steer, spin) then commit(). */
export function createWheels() {
  const meshes = [
    new THREE.InstancedMesh(tyreGeometry(), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.82 }), 4),
    new THREE.InstancedMesh(
      rimGeometry(),
      new THREE.MeshStandardMaterial({ color: 0x3c3e44, metalness: 1, roughness: 0.28, side: THREE.DoubleSide }),
      4,
    ),
    new THREE.InstancedMesh(
      discGeometry(),
      new THREE.MeshStandardMaterial({ color: 0x55504c, metalness: 0.8, roughness: 0.45 }),
      4,
    ),
  ];
  const object = new THREE.Group();
  for (const mesh of meshes) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    object.add(mesh);
  }

  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';

  const pose = (index, height, steer, spin) => {
    const wheel = WHEELS[index];
    const outward = Math.sign(wheel.x);
    dummy.position.set(wheel.x, height, wheel.z);
    dummy.rotation.set(spin * outward, (wheel.front ? steer : 0) + (outward < 0 ? Math.PI : 0), 0);
    dummy.scale.set(wheel.width, 1, 1);
    dummy.updateMatrix();
    for (const mesh of meshes) mesh.setMatrixAt(index, dummy.matrix);
  };
  const commit = () => {
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  };

  WHEELS.forEach((_, i) => pose(i, R, 0, 0));
  commit();
  return { object, pose, commit };
}
