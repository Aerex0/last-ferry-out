import * as THREE from 'three';
import { surfaceAt } from '../world/road.js';
import { createRoadMaterial } from '../world/roadMaterial.js';
import { waterDepthAt, zoneAt } from '../world/route.js';
import { createCrackJolts } from './crackJolts.js';
import { createDustLight } from './dustLight.js';
import { createGroundBreaks } from './groundBreaks.js';
import { createGroundClocks, stretchAt } from './groundClocks.js';
import { createDustGeometry, createDustMaterial } from './groundDust.js';
import { createGroundGeometry } from './groundGeometry.js';
import { createPlatePicture } from './groundPicture.js';
import { createPlates, PATTERN } from './groundPlates.js';
import { LANES, LOOSE_PLATES, STRETCHES } from './groundShader.js';
import { createStreetBreak } from './streetBreak.js';

const { length } = PATTERN;
/** Cracks in the lanes show up to this many stretches ahead of the car. */
const CRACKS_AHEAD = 4;
/** The camera looks ahead if its direction and that of the road have at least this much in common. */
const LOOKS_AHEAD = 0.6;
/** Dust that has only just come out of the ground is paler than the rest. */
const FRESH_DUST = { downtown: 0xb8a48a, tunnel: 0xa39d92, boulevard: 0x9a8b74, harbor: 0xa08c7d };

/** Stretches around that of the car: first those that the driving camera can see, then the rest behind it. */
const IN_SIGHT = [0, -1, ...Array.from({ length: STRETCHES / 2 - 1 }, (_, i) => i + 1)];
const OUT_OF_SIGHT = Array.from({ length: STRETCHES / 2 - 1 }, (_, i) => -2 - i);

const instanced = (size) => new THREE.InstancedBufferAttribute(new Float32Array(STRETCHES * size), size).setUsage(THREE.DynamicDrawUsage);

/** Meshes of one lane that are drawn once for every stretch in which it is loose. `drawn` counts these: those in sight, and all. */
function createLane(lane, shapes, looksAhead) {
  const drawn = { inSight: 0, all: 0 };
  const places = { aStretch: instanced(4), aHome: instanced(2), aLook: instanced(4) };
  const meshes = shapes.map(({ geometry, material, renderOrder }) => {
    const copies = new THREE.InstancedBufferGeometry().setIndex(geometry.index);
    for (const [name, attribute] of Object.entries({ ...geometry.attributes, ...places })) copies.setAttribute(name, attribute);
    const mesh = new THREE.Mesh(copies, material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = renderOrder;
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      copies.instanceCount = looksAhead(camera) ? drawn.inSight : drawn.all;
    };
    return mesh;
  });
  return { lane, places, meshes, drawn };
}

/**
 * The ground that gives way: plates beside the road ahead of the car, cracks through its lanes, and the whole street in
 * front of the collapse. Adds the uniforms of GROUND_PARS to `uniforms`.
 */
export function createBrokenGround({ scene, track, events, particles }, uniforms) {
  const plates = createPlates();
  const clocks = createGroundClocks();
  Object.assign(uniforms, { uPlates: { value: createPlatePicture(plates) }, uGround: { value: clocks.values }, uCracksTo: { value: 0 } });
  const dustLight = createDustLight(FRESH_DUST, 0.35);
  const ground = createRoadMaterial(uniforms, LOOSE_PLATES);
  const dust = createDustMaterial({ ...dustLight.uniforms, ...particles.air, uGround: uniforms.uGround, uNoise: uniforms.uNoise });
  const ahead = new THREE.Vector3();
  const looksAhead = ({ matrixWorld: { elements } }) => -(elements[8] * ahead.x + elements[10] * ahead.z) > LOOKS_AHEAD;
  const lanes = Object.entries(createGroundGeometry(plates)).map(([lane, geometry]) =>
    createLane(lane, [{ geometry, material: ground, renderOrder: 1 }, { geometry: createDustGeometry(lane), material: dust, renderOrder: 3 }], looksAhead));
  scene.add(...lanes.flatMap(({ meshes }) => meshes));

  const breaks = createGroundBreaks(clocks);
  const jolt = createCrackJolts(events, { clocks, plates });
  const street = createStreetBreak(clocks);
  const position = new THREE.Vector3();

  const isLoose = (stretch, lane) =>
    clocks.isBreaking(stretch, lane) || (lane === 'road' && stretch * length < uniforms.uCracksTo.value && clocks.isBreaking(stretch, 'cracks'));

  const placeAll = ({ places: { aStretch, aHome, aLook }, lane }, here, around, count) => {
    for (const away of around) {
      const stretch = here + away;
      // Plates beside a hole show their sides to it.
      if (!isLoose(stretch, lane) && !isLoose(stretch - 1, lane) && !isLoose(stretch + 1, lane)) continue;
      const s = stretch * length;
      const yaw = track.yaw(s);
      track.toWorld(s, 0, 0, position);
      aStretch.setXYZW(count, position.x, position.z, yaw, track.yaw(s + length) - yaw);
      aHome.setXY(count, s, LANES.indexOf(lane));
      aLook.setXYZW(count, surfaceAt(s), waterDepthAt(s), surfaceAt(s + length), waterDepthAt(s + length));
      count += 1;
    }
    return count;
  };

  const place = (lane, playerS) => {
    const here = stretchAt(playerS);
    lane.drawn.inSight = placeAll(lane, here, IN_SIGHT, 0);
    lane.drawn.all = placeAll(lane, here, OUT_OF_SIGHT, lane.drawn.inSight);
    for (const mesh of lane.meshes) mesh.visible = lane.drawn.all > 0;
    for (const attribute of Object.values(lane.places)) attribute.needsUpdate = true;
  };

  return {
    clocks,
    plates,

    update(dt, player, run, atmosphere) {
      clocks.advance(dt);
      if (run.phase === 'running' && dt > 0) {
        breaks.update(dt, player, run.wave.proximity);
        street.update(player, run.wave.s);
        jolt(player);
      }
      dustLight.update(dt, zoneAt(player.s), atmosphere);
      ahead.set(-Math.sin(track.yaw(player.s)), 0, -Math.cos(track.yaw(player.s)));
      uniforms.uCracksTo.value = (stretchAt(player.s) + CRACKS_AHEAD) * length;
      for (const lane of lanes) place(lane, player.s);
    },

    reset() {
      clocks.clear();
      breaks.reset();
      street.reset();
    },
  };
}
