import * as THREE from 'three';
import { FIRST_PART } from '../../hazards/bodywork.js';
import { createWrecks } from '../../hazards/vehicleModels.js';
import { busLevels } from './vehicleBus.js';
import { createVehicleMaterial, createVehicleShadow, stackBodies } from './vehicleMaterial.js';

/** What ordinary cars are painted: most of them grey, white or dark. */
const PAINTS = ['#a3a5a2', '#8f9aa2', '#6c7276', '#3a3e42', '#1f2326', '#c4c1b6', '#d0cdc4', '#2b3947', '#4a6687', '#6d211d', '#7c3a2c', '#3f5b4c', '#5b6152', '#8b7d66', '#47302a', '#a87a2a'];

/** The paint of a parked car for a number from 0 to 1. Each is a shade of its own, which also decides on its body and its wear. */
export function carPaint(roll) {
  const place = roll * PAINTS.length;
  return new THREE.Color(PAINTS[Math.floor(place)]).multiplyScalar(0.72 + 0.4 * (place % 1));
}

/** An obstacle as scenery: its `photo` and `skin`, see bodywork.js, become `aCar`, the place on the finish, the part and its wear, and `aLight`, its glow and whether it takes the tint. */
function asScenery(geometry) {
  const { position, normal, color, photo, skin } = geometry.attributes;
  const { count } = position;
  const parts = new Float32Array(count * 4);
  const light = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    parts.set([photo.getX(i), photo.getY(i), photo.getZ(i) - FIRST_PART, skin.getX(i)], i * 4);
    light.set([skin.getW(i), skin.getZ(i)], i * 2);
  }
  const scenery = new THREE.BufferGeometry().setIndex(geometry.index);
  const attributes = { position, normal, color, aCar: new THREE.BufferAttribute(parts, 4), aLight: new THREE.BufferAttribute(light, 2) };
  for (const [name, attribute] of Object.entries(attributes)) scenery.setAttribute(name, attribute);
  return scenery;
}

/** Cars beside the road change from their finest straight to their coarsest shape, which also casts all shadows. */
function asSceneryLevels([fine, , coarse]) {
  const far = asScenery(coarse);
  return [asScenery(fine), far, far];
}

/** The vehicles that also block the road, as kinds of scenery for beside it, see instancePool.js. */
export function vehicleKinds({ uniforms, materials }) {
  const { car, hatchback, van, carCrashed, carBurnt } = createWrecks();
  const bodies = [car, hatchback, van].map(asSceneryLevels);
  const wreck = createVehicleMaterial(uniforms, false);
  const kind = (levels, perChunk, options) => ({ levels, perChunk, attributes: { aPower: 1 }, castShadow: true, receiveShadow: true, material: wreck, ...options });
  return {
    car: kind(car.map((_, level) => stackBodies(bodies.map((body) => body[level]))), 14, { reflected: true, material: createVehicleMaterial(uniforms, true), depthMaterial: createVehicleShadow() }),
    wreckedCar: kind(asSceneryLevels(carCrashed), 5, { reflected: true }),
    burntCar: kind(asSceneryLevels(carBurnt), 2),
    bus: kind(busLevels(), 1, { material: materials.prop }),
  };
}
