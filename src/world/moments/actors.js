import * as THREE from 'three';
import { createRandom, smoothstep } from '../../core/math.js';
import { createBuilding } from '../buildings/buildingMesh.js';
import { TOWERS } from '../buildings/buildingPlans.js';
import { paint } from '../geometry.js';
import { createGiant, poseGiant } from '../landmarks/giant.js';
import { cargoShip, hoarding, siteCraneJib, siteCraneMast } from '../landmarks/structures.js';
import { fracturedStone } from '../organic.js';
import { container } from '../scenery/propGeometry.js';

/** Accelerating fall from 0 to 1 over `duration`, then a small rebound. */
const topple = (time, duration) => {
  if (time <= 0) return 0;
  if (time < duration) return (time / duration) ** 2.4;
  const after = time - duration;
  return 1 - 0.05 * Math.exp(-after * 3) * Math.abs(Math.sin(after * 9));
};

/**
 * One actor per entry of momentPlan.js: { meshes, pose(base, time, playerS) }.
 * Poses depend only on their arguments, so replays and resets need no extra state.
 */
export function createActors(track, materials) {
  const giant = (geometry, options) => createGiant(geometry, materials.prop, { castShadow: true, ...options });

  const craneCollapse = () => {
    const mast = giant(siteCraneMast());
    const jib = giant(siteCraneJib());
    return {
      meshes: [mast, jib],
      pose(base, time) {
        const s = base + 246;
        const shiver = Math.sin(time * 31) * 0.004 * smoothstep(0, 0.5, time) * smoothstep(5, 3, time);
        poseGiant(mast, track, { s, x: 14.2, roll: 0.03 * smoothstep(0.2, 2.4, time) + shiver });
        poseGiant(jib, track, { s, x: 14.2 - 0.03 * 44 * smoothstep(0.2, 2.4, time), y: 45, yaw: 0.25 * smoothstep(0, 2.4, time), roll: 0.05 + 0.66 * topple(time - 0.25, 2) + shiver });
      },
    };
  };

  const skyscraperFall = () => {
    const tower = createGiant(createBuilding(TOWERS.splitSlab, 'far'), materials.facade, { style: 2 });
    return {
      meshes: [tower],
      pose(base, time) {
        const fall = topple(time - 0.3, 5.1);
        // It comes to rest on the hill above the tunnel, clear of the tube below.
        poseGiant(tower, track, { s: base + 512, x: 82 + fall * 14, y: fall * 34, yaw: 0.25, pitch: fall * 0.12, roll: 0.1 + fall * 1.38, scale: 1.95 });
      },
    };
  };

  const billboardTopple = () => {
    const board = giant(hoarding());
    return {
      meshes: [board],
      pose(base, time) {
        poseGiant(board, track, { s: base + 224, x: 18.4, yaw: -0.12, pitch: 0.05 + 1.46 * topple(time - 0.35, 2), roll: 0.03 * Math.sin(time * 7) * smoothstep(0, 0.4, time) * smoothstep(3, 2, time) });
      },
    };
  };

  const shipBow = () => {
    const ship = giant(cargoShip());
    const loose = ['#8f3d24', '#2f5c74', '#9c7a24'].map((hex) => {
      const box = giant(container());
      box.setColorAt(0, new THREE.Color(hex));
      return box;
    });
    const drops = [{ start: 1.1, from: 217, ahead: 206, x: 13.6, spin: 1.3 }, { start: 1.7, from: 223, ahead: 232, x: 14.8, spin: -0.9 }, { start: 2.4, from: 221, ahead: 239, x: 13.8, spin: 0.7 }];
    return {
      meshes: [ship, ...loose],
      pose(base, time) {
        const heave = Math.sin(time * 1.7) * Math.exp(-time * 0.35) * smoothstep(0, 0.6, time);
        poseGiant(ship, track, { s: base + 220, x: 12.5, y: heave * 0.25, yaw: 0.06, roll: 0.012 * heave, pitch: 0.02 * heave });
        drops.forEach(({ start, from, ahead, x, spin }, i) => {
          const t = Math.max(0, time - start);
          const y = Math.max(0.1, 25 - 12 * t * t);
          const landed = y <= 0.1 ? 1 : (25 - y) / 25;
          poseGiant(loose[i], track, { s: base + from + (ahead - from) * landed, x: 1.5 + i + (x - 1.5 - i) * Math.sqrt(landed), y, yaw: spin * landed, roll: landed < 1 ? spin * landed * 0.6 : 0 });
        });
      },
    };
  };

  return { craneCollapse, skyscraperFall, billboardTopple, shipBow, tunnelCaveIn: () => createCaveIn(track, materials) };
}

const ROCKS = 34;
const ROCK_SPACING = 4.4;
const CEILING = 6.7;

/** Roof falling in just behind the car, one rock at a time as it passes. */
function createCaveIn(track, materials) {
  const random = createRandom(77);
  const geometry = paint(fracturedStone(random, [2, 1.6, 2.2], 24), '#6f7471');
  geometry.setAttribute('aPower', new THREE.InstancedBufferAttribute(new Float32Array(ROCKS).fill(1), 1));
  const mesh = new THREE.InstancedMesh(geometry, materials.prop, ROCKS);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  const rocks = Array.from({ length: ROCKS }, (_, i) => ({ ahead: 6 + i * ROCK_SPACING, x: (random() - 0.5) * 12, size: 0.6 + random() * 1.1, turn: random() * 6 }));
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < ROCKS; i++) mesh.setColorAt(i, new THREE.Color(1, 1, 1).multiplyScalar(0.7 + random() * 0.5));

  return {
    meshes: [mesh],
    rocks,
    pose(base, _time, playerS) {
      rocks.forEach(({ ahead, x, size, turn }, i) => {
        const passed = playerS - (base + ahead) - 9;
        const fall = Math.min(1, Math.max(0, passed / 26));
        track.toWorld(base + ahead, x, CEILING + size - fall * fall * (CEILING + size * 0.6), position);
        rotation.setFromEuler(euler.set(turn + fall * 3, turn * 2, fall * 2));
        mesh.setMatrixAt(i, matrix.compose(position, rotation, scale.setScalar(passed > 0 ? size : 0.001)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
