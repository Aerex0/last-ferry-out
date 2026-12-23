import * as THREE from 'three';
import { createFrontEnd, createRearEnd, createSides, drapeTop } from './bodyDetails.js';
import { createShell } from './bodyShell.js';
import { createCanopy } from './canopy.js';
import { createCarbonTexture, createCrackTexture, createScorchTexture } from './carTextures.js';
import { merge } from './geometry.js';
import { CHANNELS, createLamps } from './lamps.js';
import { asCanopy, asShell, createLiveryTextures } from './livery.js';
import { createWheels } from './wheels.js';
import { createWingGeometry } from './wing.js';

const TAIL_LIGHT = { running: 1.4, braking: 2.8 };
const BRAKE_LIGHT = { running: 0.2, braking: 3 };
const HEAD_LIGHT = 3.2;
const EXHAUST_LIGHT = 0.12;

function createMaterials() {
  const livery = createLiveryTextures();
  return {
    paint: new THREE.MeshPhysicalMaterial({
      map: livery.map,
      roughnessMap: livery.finish,
      metalnessMap: livery.finish,
      clearcoatMap: livery.finish,
      metalness: 1,
      roughness: 1,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.25,
      alphaTest: 0.5,
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      map: createCarbonTexture(),
      metalness: 0.35,
      roughness: 0.42,
      clearcoat: 0.6,
      clearcoatRoughness: 0.25,
      side: THREE.DoubleSide,
    }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.42, side: THREE.DoubleSide }),
  };
}

function damageDecal(geometry, map, order) {
  const material = new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = order;
  mesh.visible = false;
  return mesh;
}

const scorchGeometry = () =>
  merge(
    [
      drapeTop({ x: 0.08, z: -1.36, width: 1.15, length: 1.25, lift: 0.008 }),
      drapeTop({ x: 0.76, z: 1.82, width: 0.42, length: 0.6, lift: 0.008 }),
    ],
    ['uv'],
  );

/**
 * Origin at ground centre, forward -Z. `body` rides on the suspension and carries `wing`, `wheels` do not.
 * `headlights` holds the left and right headlamp level, 0..1.
 */
export function createCarModel() {
  const materials = createMaterials();
  const groups = [createRearEnd(), createFrontEnd(), createSides()];
  const collect = (name) => groups.flatMap((group) => group[name] ?? []);
  const paintedParts = collect('paint');
  const bodywork = (dented) => merge([...createShell(dented).map(asShell), asCanopy(createCanopy()), ...paintedParts], ['uv']);
  const intact = bodywork(false);
  const dented = bodywork(true);

  const shell = new THREE.Mesh(intact, materials.paint);
  const wing = new THREE.Mesh(createWingGeometry(), materials.paint);
  const lamps = createLamps(collect('exhaustGlow'));
  const cracks = damageDecal(createCanopy({ lift: 0.006, fullWrap: true }), createCrackTexture(), 1);
  const scorch = damageDecal(scorchGeometry(), createScorchTexture(), 1);
  const solid = [
    shell,
    wing,
    new THREE.Mesh(merge(collect('carbon'), ['uv']), materials.carbon),
    new THREE.Mesh(merge(collect('trim'), ['color']), materials.trim),
  ];
  for (const mesh of solid) mesh.castShadow = true;

  const body = new THREE.Group();
  body.add(...solid, lamps.mesh, cracks, scorch);

  const headlights = [1, 1];
  const setHeadlight = (index, level) => {
    headlights[index] = level;
    lamps.levels[index ? CHANNELS.headRight : CHANNELS.headLeft] = HEAD_LIGHT * level;
  };

  const setBraking = (amount) => {
    lamps.levels[CHANNELS.tail] = THREE.MathUtils.lerp(TAIL_LIGHT.running, TAIL_LIGHT.braking, amount);
    lamps.levels[CHANNELS.brake] = THREE.MathUtils.lerp(BRAKE_LIGHT.running, BRAKE_LIGHT.braking, amount);
  };

  const setDamage = (stage) => {
    cracks.visible = stage >= 1;
    scorch.visible = stage >= 2;
    scorch.material.opacity = stage === 2 ? 0.75 : 1;
    shell.geometry = stage >= 2 ? dented : intact;
  };

  lamps.levels[CHANNELS.ember] = EXHAUST_LIGHT;
  setHeadlight(0, 1);
  setHeadlight(1, 1);
  setBraking(0);
  return { body, wing, wheels: createWheels(), headlights, setBraking, setDamage, setHeadlight };
}
