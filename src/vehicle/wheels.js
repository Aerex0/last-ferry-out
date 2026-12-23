import * as THREE from 'three';
import { CAR } from '../config.js';
import { AXLES } from './bodyShell.js';
import { indexedGeometry, merge, prism, withColor } from './geometry.js';

const R = CAR.wheelRadius;
const HALF_TYRE = 0.15;
const RADIAL = 40;
const BLADES = 11;
const COLOURS = {
  barrel: 0x24262a,
  blade: 0x34373d,
  edge: 0xc3c8ce,
  hub: 0x111214,
  accent: 0xffb200,
  disc: 0x6b6d70,
  bell: 0x1c1d20,
  caliper: 0xff3a12,
};

export const WHEELS = [
  { x: -0.84, z: AXLES.front, width: 1, front: true },
  { x: 0.84, z: AXLES.front, width: 1, front: true },
  { x: -0.825, z: AXLES.rear, width: 1.25, front: false },
  { x: 0.825, z: AXLES.rear, width: 1.25, front: false },
];

const lathe = (profile, radial = RADIAL) =>
  new THREE.LatheGeometry(profile.map(([radius, x]) => new THREE.Vector2(radius, x)), radial).rotateZ(-Math.PI / 2);

const tyreGeometry = () =>
  lathe([
    [R * 0.75, -HALF_TYRE * 0.85], [R * 0.88, -HALF_TYRE], [R * 0.97, -HALF_TYRE * 0.88], [R, -HALF_TYRE * 0.64],
    [R, -0.05], [R * 0.975, -0.045], [R * 0.975, -0.03], [R, -0.025], [R, 0.025], [R * 0.975, 0.03], [R * 0.975, 0.045], [R, 0.05],
    [R, HALF_TYRE * 0.64], [R * 0.97, HALF_TYRE * 0.88], [R * 0.88, HALF_TYRE], [R * 0.84, HALF_TYRE * 0.96], [R * 0.75, HALF_TYRE * 0.88],
  ]);

/** One swept turbine blade, hub to rim, dished towards the hub; edge colours its machined ridge. */
function turbineBlade(turn) {
  const rows = [
    { radius: 0.05, angle: 0, width: 0.017, face: 0.075 },
    { radius: 0.12, angle: 0.16, width: 0.016, face: 0.09 },
    { radius: 0.19, angle: 0.4, width: 0.02, face: 0.112 },
    { radius: 0.255, angle: 0.68, width: 0.034, face: 0.132 },
  ];
  const strip = (offsets) => {
    const positions = [];
    const indices = [];
    rows.forEach(({ radius, angle, width, face }) => {
      for (const [across, depth] of offsets) {
        const around = turn + angle + (across * width) / radius;
        positions.push(face - depth, Math.cos(around) * radius, Math.sin(around) * radius);
      }
    });
    for (let i = 0; i < rows.length - 1; i++) {
      for (let k = 0; k < offsets.length - 1; k++) {
        const a = i * offsets.length + k;
        const b = a + offsets.length;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    return indexedGeometry(positions, indices);
  };
  return [
    withColor(strip([[-1, 0], [-0.35, -0.004]]), COLOURS.edge),
    withColor(strip([[-0.35, -0.004], [1, 0.022]]), COLOURS.blade),
    withColor(strip([[1, 0.022], [0.8, 0.06]]), COLOURS.hub),
    withColor(strip([[-0.8, 0.05], [-1, 0]]), COLOURS.hub),
  ];
}

/** Outer face towards +x. */
function rimGeometry() {
  const parts = [
    withColor(lathe([[0.235, -0.12], [0.24, 0], [0.245, 0.09], [0.256, 0.118]]), COLOURS.barrel),
    withColor(lathe([[0.25, 0.128], [0.262, 0.138], [0.266, 0.134]]), COLOURS.accent),
    withColor(lathe([[0.266, 0.134], [0.27, 0.118]]), COLOURS.edge),
    withColor(lathe([[0.062, 0.05], [0.058, 0.092], [0.045, 0.1], [0, 0.102]], 18), COLOURS.hub),
    withColor(lathe([[0.032, 0.101], [0.028, 0.107], [0, 0.108]], 6), COLOURS.accent),
  ];
  for (let i = 0; i < BLADES; i++) parts.push(...turbineBlade((i / BLADES) * Math.PI * 2));
  return merge(parts, ['color']);
}

function caliperOutline() {
  const arc = (radius, angles) => angles.map((angle) => [Math.cos(angle) * radius, Math.sin(angle) * radius]);
  const angles = [0.35, 0.65, 0.95, 1.25, 1.55];
  return [...arc(0.222, angles), ...arc(0.135, [...angles].reverse())];
}

const brakeGeometry = () =>
  merge(
    [
      withColor(lathe([[0.1, 0.03], [0.205, 0.03], [0.207, 0.002], [0.1, 0.002]], 32), COLOURS.disc),
      withColor(lathe([[0.1, 0.034], [0.07, 0.05], [0, 0.05]], 20), COLOURS.bell),
      withColor(new THREE.CircleGeometry(0.24, 24).rotateY(Math.PI / 2).translate(-0.1, 0, 0), COLOURS.hub),
      withColor(prism(caliperOutline(), 0.075, 0.03, 0.008), COLOURS.caliper),
    ],
    ['color'],
  );

const instanced = (geometry, material) => new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial(material), 4);

/** Four wheels drawn as three instanced meshes; pose(index, height, steer, spin) then commit(). */
export function createWheels() {
  const spinning = [
    instanced(tyreGeometry(), { color: 0x0d0d0e, roughness: 0.78 }),
    instanced(rimGeometry(), { vertexColors: true, metalness: 0.85, roughness: 0.28, side: THREE.DoubleSide }),
  ];
  const brakes = instanced(brakeGeometry(), { vertexColors: true, metalness: 0.4, roughness: 0.4, side: THREE.DoubleSide });
  const meshes = [...spinning, brakes];
  const object = new THREE.Group();
  for (const mesh of meshes) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh !== brakes;
    mesh.frustumCulled = false;
    object.add(mesh);
  }

  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';

  const pose = (index, height, steer, spin) => {
    const wheel = WHEELS[index];
    const outward = Math.sign(wheel.x);
    dummy.position.set(wheel.x, height, wheel.z);
    dummy.rotation.set(0, (wheel.front ? steer : 0) + (outward < 0 ? Math.PI : 0), 0);
    dummy.scale.set(wheel.width, 1, 1);
    dummy.updateMatrix();
    brakes.setMatrixAt(index, dummy.matrix);
    dummy.rotation.x = spin * outward;
    dummy.updateMatrix();
    for (const mesh of spinning) mesh.setMatrixAt(index, dummy.matrix);
  };
  const commit = () => {
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  };

  WHEELS.forEach((_, i) => pose(i, R, 0, 0));
  commit();
  return { object, pose, commit };
}
