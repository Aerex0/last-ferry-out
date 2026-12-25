import * as THREE from 'three';
import { HANDLING } from '../config.js';
import { createRandom, lerp } from '../core/math.js';
import { createHazardMaterial } from './materials.js';
import { createPartPool } from './partPool.js';
import { PHOTOS } from './photos.js';
import { scanned } from './scans.js';

const COUNT = 54;
/** Scans that fly, and how much larger than life so that they read as pieces of buildings. */
const BLOCKS = { boulderA: 0.8, boulderB: 0.85, slabWide: 1.1, slabSmall: 1.3, chunkWall: 2, rubbleSmall: 0.7 };
const BURIED = -7;
/** Share of a piece's cycle spent in the air; it then lies on the road until the wave rolls over it. */
const AIRBORNE = 0.78;
const DUSTED = new THREE.Color(0.66, 0.56, 0.46);
/** Blocks that would fly between the camera and the car stay this far behind the car while it can still escape. */
const CLEAR_BEHIND_CAR = 11;
const CORRIDOR = 8;

function createPieces() {
  const random = createRandom(77);
  const names = Object.keys(BLOCKS);
  return Array.from({ length: COUNT }, (_, i) => {
    const mesh = names[i % names.length];
    const size = (0.35 + random() ** 2.2 * 1.5) * BLOCKS[mesh];
    const height = 1 + random() ** 1.5 * 9;
    return {
      mesh,
      size,
      height,
      x: (random() - 0.5) * 32,
      reach: 2 + random() * 9,
      seconds: (2 * Math.sqrt((2 * height) / HANDLING.gravity)) / AIRBORNE,
      phase: random(),
      spin: (random() < 0.5 ? -1 : 1) * (0.8 + random() * 1.4) / size,
      axis: new THREE.Vector3(1, random() - 0.5, random() - 0.5).normalize(),
    };
  });
}

/** Blocks the collapse throws out ahead of its dust and then swallows again. */
export function createWaveRubble(ctx) {
  const { track, particles, assets } = ctx;
  const uniforms = { uNoise: { value: particles.noise }, uWetness: { value: 0 }, uTime: { value: 0 } };
  const meshes = Object.fromEntries(Object.keys(BLOCKS).map((name) => [name, scanned(assets, name)]));
  const parts = createPartPool(ctx, meshes, createHazardMaterial(assets.mapArrays(PHOTOS), uniforms), COUNT);
  const pieces = createPieces();
  const position = new THREE.Vector3();
  const size = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();

  const throwPiece = (piece, waveS, time, narrow, clearReach) => {
    const cycle = (time / piece.seconds + piece.phase) % 1;
    const flight = Math.min(1, cycle / AIRBORNE);
    const swallowed = Math.max(0, (cycle - AIRBORNE) / (1 - AIRBORNE));
    const x = piece.x * narrow;
    const reach = Math.abs(x) < CORRIDOR ? Math.min(piece.reach, clearReach) : piece.reach;
    const ahead = lerp(lerp(BURIED, reach, flight), BURIED, swallowed);
    const y = 4 * piece.height * narrow * flight * (1 - flight) + piece.size * 0.3;
    track.toWorld(waveS + ahead, x, y, position);
    const airTime = flight * AIRBORNE * piece.seconds;
    rotation.setFromAxisAngle(piece.axis, piece.phase * 6.3 + piece.spin * airTime);
    size.setScalar(piece.size * lerp(0.6, 1, narrow));
    parts.addFlying(piece.mesh, matrix.compose(position, rotation, size), DUSTED);
  };

  return {
    update(player, run, time, { enclosed, wetness }, visible) {
      const waveS = run.wave.s;
      const clearReach = run.phase === 'running' ? player.s - waveS - CLEAR_BEHIND_CAR : Infinity;
      uniforms.uWetness.value = wetness * 0.4;
      parts.begin();
      if (visible) for (const piece of pieces) throwPiece(piece, waveS, time, 1 - 0.6 * enclosed, clearReach);
      parts.end();
    },
  };
}
