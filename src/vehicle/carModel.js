import * as THREE from 'three';
import { createCanopy, createFrontAndSides, createRearEnd, createTailLights, createWing } from './bodyDetails.js';
import { createBodyShell } from './bodyShell.js';
import { merge } from './geometry.js';
import { createWheels } from './wheels.js';

const TAIL_GLOW = 1.6;
const BRAKE_GLOW = 4.5;

const createMaterials = () => ({
  paint: new THREE.MeshPhysicalMaterial({
    color: 0xf5b400,
    metalness: 0.35,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  }),
  carbon: new THREE.MeshStandardMaterial({
    color: 0x0e0f12,
    metalness: 0.5,
    roughness: 0.38,
    envMapIntensity: 0.5,
    side: THREE.DoubleSide,
  }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x05080c,
    metalness: 0.7,
    roughness: 0.04,
    clearcoat: 1,
    envMapIntensity: 1.4,
  }),
  metal: new THREE.MeshStandardMaterial({ color: 0x777b84, metalness: 1, roughness: 0.25, side: THREE.DoubleSide }),
  tail: new THREE.MeshStandardMaterial({
    color: 0x220000,
    emissive: 0xff0004,
    emissiveIntensity: TAIL_GLOW,
    side: THREE.DoubleSide,
  }),
  head: new THREE.MeshStandardMaterial({
    color: 0x333a44,
    emissive: 0xcfe4ff,
    emissiveIntensity: 3,
    side: THREE.DoubleSide,
  }),
});

function mergeByMaterial(groups, materials) {
  const names = new Set(groups.flatMap(Object.keys));
  return [...names].map((name) => {
    const mesh = new THREE.Mesh(merge(groups.flatMap((group) => group[name] ?? [])), materials[name]);
    mesh.name = name;
    mesh.castShadow = true;
    return mesh;
  });
}

/** Origin at ground centre, forward -Z. `body` and `wing` ride on the suspension, `wheels` do not. */
export function createCarModel() {
  const materials = createMaterials();
  const body = new THREE.Group();
  body.add(
    ...mergeByMaterial(
      [createBodyShell(), createCanopy(), createTailLights(), createRearEnd(), createFrontAndSides()],
      materials,
    ),
  );
  const wing = new THREE.Mesh(merge(createWing()), materials.carbon);
  wing.castShadow = true;
  body.add(wing);

  const setBraking = (amount) => {
    materials.tail.emissiveIntensity = TAIL_GLOW + (BRAKE_GLOW - TAIL_GLOW) * amount;
  };

  return { body, wing, wheels: createWheels(), setBraking };
}
