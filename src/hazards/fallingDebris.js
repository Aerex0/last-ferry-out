import * as THREE from 'three';
import { HANDLING, ROAD, laneCenter } from '../config.js';
import { clamp, lerp } from '../core/math.js';
import { pastArrival, waterDepthAt, zoneAt } from '../world/route.js';
import { OBSTACLES } from './catalog.js';
import { LUMPS } from './fragments.js';
import { FIRST_ROW, keepClearMask } from './spawnPlan.js';
import { poseLeaning } from './toppling.js';
import { hasVault } from './tunnelRoof.js';
import { createWarnings } from './warnings.js';

const GRAVITY = HANDLING.gravity;
/** Where pieces come loose: how high, how far out to the side, and how long they crumble before letting go. */
const OPEN = { height: [26, 33], side: 15, crumble: 0.45, types: ['chunk', 'slab', 'girder', 'glassPile', 'rubble'] };
const TUNNEL = { height: [6.6, 6.6], side: 0, crumble: 1.3, types: ['chunk', 'rock', 'girder', 'rubble'] };
/** Seconds the car still needs to the landing place when a piece hits the road. */
const HEAD_START = [0.55, 1.05];
const SLOWEST_PLANNING_SPEED = 30;
const LANDING_TILT = [0.18, 0.4];
const TURN_RATE = [0.5, 1.3];
const SHED_INTERVAL = 0.045;
const INTERVAL = [4.2, 1.6];
const SIDE_INTERVAL = [0.5, 0.2];
const SIDE_LIFE = 4;
/** The sides on which something stands that can crumble. */
const FRONTS = { downtown: [-1, 1], tunnel: [-1, 1], boulevard: [1], harbor: [1] };

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = ([from, to]) => lerp(from, to, Math.random());

/**
 * Pieces breaking off buildings or the tunnel ceiling. They land ahead of the player, never on the lanes that keep the
 * planned path open, and then stay on the road as obstacles.
 */
export function createFallingDebris(ctx, { models, parts, fragments, effects, rows, land }) {
  const { track, events, scene } = ctx;
  const warnings = createWarnings(scene);
  const pool = Array.from({ length: 10 }, () => ({
    active: false,
    ground: new THREE.Vector3(),
    source: new THREE.Vector3(),
    axis: new THREE.Vector3(),
  }));
  const position = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const pose = new THREE.Matrix4();
  let wait = 2;
  let sideWait = 0;

  const chooseLane = (s, playerX) => {
    const mask = keepClearMask(rows, s);
    let chosen = -1;
    let options = 0;
    for (let lane = 0; lane < ROAD.laneCount; lane++) {
      if (mask & (1 << lane)) continue;
      if (Math.abs(laneCenter(lane) - playerX) < ROAD.laneWidth / 2 && Math.random() < 0.6) return lane;
      options += 1;
      if (Math.random() * options < 1) chosen = lane;
    }
    return chosen;
  };

  const drop = (player) => {
    const piece = pool.find((candidate) => !candidate.active);
    const from = zoneAt(player.s) === 'tunnel' ? TUNNEL : OPEN;
    const height = between(from.height);
    const fallTime = Math.sqrt((2 * height) / GRAVITY);
    const speed = Math.max(player.speed, SLOWEST_PLANNING_SPEED);
    const s = player.s + speed * (from.crumble + fallTime + between(HEAD_START));
    if (!piece || s < FIRST_ROW || pastArrival(s) > s || (from === OPEN) === (zoneAt(s) === 'tunnel')) return;
    if (from === TUNNEL && !hasVault(s, 3)) return;
    const lane = chooseLane(s, player.x);
    if (lane < 0) return;
    const type = pick(from.types);
    const x = laneCenter(lane);
    const fronts = FRONTS[zoneAt(s)];
    const side = fronts.includes(Math.sign(x)) ? Math.sign(x) : fronts[0];
    const yaw = track.yaw(s);
    Object.assign(piece, {
      active: true,
      type,
      s,
      x,
      yaw,
      angle: (Math.random() - 0.5) * 2 * OBSTACLES[type].angleJitter,
      variant: Math.floor(Math.random() * 1000),
      height,
      fallTime,
      age: -from.crumble,
      crumble: from.crumble,
      tilt: between(LANDING_TILT),
      turnRate: between(TURN_RATE),
      shedWait: 0,
    });
    track.toWorld(s, x, waterDepthAt(s) + 0.05, piece.ground);
    track.toWorld(s, from.side * side || x, height, piece.source);
    const facing = Math.random() * Math.PI * 2;
    piece.axis.set(Math.cos(facing), 0, Math.sin(facing));
  };

  const hitRoad = (piece, player) => {
    const { halfWidth, madeOf } = OBSTACLES[piece.type];
    piece.active = false;
    effects.groundHit(piece.ground, halfWidth, madeOf);
    land(piece);
    events.emit('debrisLand', { s: piece.s, x: piece.x, size: halfWidth, distance: Math.abs(piece.s - player.s) });
  };

  const fall = (piece, player, dt) => {
    piece.age += dt;
    const time = Math.max(0, piece.age);
    position.lerpVectors(piece.source, piece.ground, time / piece.fallTime);
    position.y = piece.height - 0.5 * GRAVITY * time * time;
    piece.shedWait -= dt;
    if (piece.shedWait <= 0) {
      piece.shedWait = SHED_INTERVAL;
      effects.shed(position, OBSTACLES[piece.type].halfWidth);
    }
    if (piece.age >= piece.fallTime) hitRoad(piece, player);
  };

  const draw = (piece) => {
    const { type, variant, axis, yaw, angle, age, crumble, fallTime } = piece;
    const progress = clamp((age + crumble) / (fallTime + crumble), 0, 1);
    warnings.add(piece.ground, yaw, OBSTACLES[type].halfWidth * 1.5, progress);
    if (age <= 0) return;
    const tilt = piece.tilt + piece.turnRate * (fallTime - age);
    poseLeaning(pose, position, yaw + angle, axis, tilt, OBSTACLES[type]);
    for (const part of models[type][variant % models[type].length]) {
      parts.add(part.mesh, matrix.multiplyMatrices(pose, part.matrix), part.color);
    }
  };

  /** Smaller stones raining down beside the road. */
  const crumbleSides = (player) => {
    const s = player.s + 30 + Math.random() * 170;
    if (pastArrival(s) > s) return;
    const zone = zoneAt(s);
    const tunnel = zone === 'tunnel';
    if (tunnel && !hasVault(s, 3)) return;
    const x = pick(FRONTS[zone]) * (tunnel ? 7.8 + Math.random() : 9.5 + Math.random() * 5);
    const height = tunnel ? TUNNEL.height[0] : 12 + Math.random() * 18;
    const glassy = Math.random() < 0.2;
    const length = 0.25 + Math.random() ** 2 * (tunnel ? 0.6 : 1.3);
    const fragment = fragments.spawn(glassy ? 'shard' : pick(LUMPS), length, SIDE_LIFE);
    track.toWorld(s, x, height, fragment.position);
    fragment.velocity.set((Math.random() - 0.5) * 2, -1, (Math.random() - 0.5) * 2);
    fragment.puff = glassy ? null : 'dust';
  };

  return {
    /** Everything that can fall; an active piece is on its way down to { s, x }. */
    pieces: pool,

    update(dt, player, run) {
      if (run.phase === 'running') {
        wait -= dt;
        if (wait <= 0) {
          drop(player);
          wait = lerp(INTERVAL[0], INTERVAL[1], run.difficulty) * (0.7 + Math.random() * 0.6);
        }
      }
      sideWait -= dt;
      if (sideWait <= 0) {
        crumbleSides(player);
        sideWait = lerp(SIDE_INTERVAL[0], SIDE_INTERVAL[1], run.difficulty);
      }
      warnings.begin();
      for (const piece of pool) {
        if (piece.active) fall(piece, player, dt);
        if (piece.active) draw(piece);
      }
      warnings.end();
    },

    reset() {
      wait = 2;
      for (const piece of pool) piece.active = false;
    },
  };
}
