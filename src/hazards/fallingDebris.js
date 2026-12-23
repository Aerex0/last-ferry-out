import * as THREE from 'three';
import { ROAD, laneCenter } from '../config.js';
import { clamp, lerp } from '../core/math.js';
import { waterDepthAt, zoneAt } from '../world/route.js';
import { OBSTACLES } from './catalog.js';
import { COLORS } from './palette.js';
import { FIRST_ROW, keepClearMask } from './spawnPlan.js';
import { createWarnings } from './warnings.js';

const GRAVITY = 25;
const WARNING_LEAD = 1.15;
const REACTION_TIME = 0.35;
const SLOWEST_PLANNING_SPEED = 30;
const DROP_HEIGHT = 22;
const TUNNEL_HEIGHT = 7;
const BOUNCE = 0.16;
const INTERVAL = [3.2, 1.1];
const SIDE_INTERVAL = [0.45, 0.18];
const OPEN_TYPES = ['chunk', 'slab', 'girder', 'glassPile', 'rubble'];
const TUNNEL_TYPES = ['chunk', 'rock', 'girder', 'rubble'];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Pieces breaking off buildings or the tunnel ceiling. They land ahead of the player, never on the
 * lanes that keep the planned path open, and then stay on the road as obstacles.
 */
export function createFallingDebris(ctx, { models, parts, fragments, rows, land }) {
  const { track, particles, events, scene } = ctx;
  const warnings = createWarnings(scene);
  const pool = Array.from({ length: 10 }, () => ({
    active: false,
    ground: new THREE.Vector3(),
    spinAxis: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    rest: new THREE.Quaternion(),
  }));
  const axisY = new THREE.Vector3(0, 1, 0);
  const still = new THREE.Vector3();
  const position = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const matrix = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  const pivot = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const dustOptions = { count: 14, size: 2.8, spread: 2.6, life: 1.6 };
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
    const speed = Math.max(player.speed, SLOWEST_PLANNING_SPEED);
    const s = player.s + speed * (WARNING_LEAD + REACTION_TIME + Math.random() * 0.3);
    if (!piece || s < FIRST_ROW) return;
    const lane = chooseLane(s, player.x);
    if (lane < 0) return;
    const tunnel = zoneAt(s) === 'tunnel';
    const height = tunnel ? TUNNEL_HEIGHT : DROP_HEIGHT;
    const type = pick(tunnel ? TUNNEL_TYPES : OPEN_TYPES);
    const angle = (Math.random() - 0.5) * 2 * OBSTACLES[type].angleJitter;
    const speedDown = (height - 0.5 * GRAVITY * WARNING_LEAD ** 2) / WARNING_LEAD;
    Object.assign(piece, {
      active: true,
      type,
      s,
      x: laneCenter(lane),
      angle,
      variant: Math.floor(Math.random() * 1000),
      y: height,
      velocity: -Math.max(0, speedDown),
      delay: speedDown < 0 ? WARNING_LEAD - Math.sqrt((2 * height) / GRAVITY) : 0,
      age: 0,
      bounced: false,
      spin: 2 + Math.random() * 3,
    });
    track.toWorld(s, piece.x, waterDepthAt(s) + 0.05, piece.ground);
    piece.rest.setFromAxisAngle(axisY, track.yaw(s) + angle);
    piece.quaternion.random();
    piece.spinAxis.randomDirection();
  };

  const shatter = (piece, player) => {
    const glassy = piece.type === 'glassPile';
    for (let i = 0; i < 16; i++) {
      const size = 0.15 + Math.random() * 0.4;
      const color = glassy ? COLORS.shard : COLORS.concrete;
      const fragment = fragments.spawn(
        glassy ? 'glass' : 'rock',
        color,
        size,
        glassy ? 0.05 : size * 0.7,
        size,
        0.9 + Math.random() * 0.9,
      );
      fragment.position.copy(piece.ground).setY(0.4);
      fragment.velocity.set((Math.random() - 0.5) * 16, 2 + Math.random() * 9, (Math.random() - 0.5) * 16);
    }
    particles.emit('dust', piece.ground, still, dustOptions);
    events.emit('debrisLand', {
      s: piece.s,
      x: piece.x,
      size: OBSTACLES[piece.type].halfWidth,
      distance: Math.abs(piece.s - player.s),
    });
  };

  const settle = (piece) => {
    piece.active = false;
    land(piece.type, piece.s, piece.x, piece.angle, piece.variant);
  };

  const fall = (piece, player, dt) => {
    piece.age += dt;
    if (piece.delay > 0) {
      piece.delay -= dt;
      return;
    }
    piece.velocity -= GRAVITY * dt;
    piece.y += piece.velocity * dt;
    turn.setFromAxisAngle(piece.spinAxis, piece.spin * dt);
    piece.quaternion.premultiply(turn);
    if (piece.bounced) piece.quaternion.slerp(piece.rest, 1 - Math.exp(-18 * dt));
    if (piece.y > 0) return;
    piece.y = 0;
    if (piece.bounced) {
      settle(piece);
      return;
    }
    piece.bounced = true;
    piece.velocity *= -BOUNCE;
    piece.spin *= 0.3;
    shatter(piece, player);
  };

  const draw = (piece) => {
    const progress = clamp(piece.age / WARNING_LEAD, 0, 1);
    if (!piece.bounced) warnings.add(piece.ground, OBSTACLES[piece.type].halfWidth * 2, progress);
    if (piece.delay > 0) return;
    const { halfWidth, height } = OBSTACLES[piece.type];
    const centre = Math.min(height, halfWidth) / 2;
    position.copy(piece.ground).setY(piece.y + centre);
    world.compose(position, piece.quaternion, one).multiply(pivot.makeTranslation(0, -centre, 0));
    const variants = models[piece.type];
    for (const part of variants[piece.variant % variants.length]) {
      parts.add(part.mesh, matrix.multiplyMatrices(world, part.matrix), part.color);
    }
  };

  const crumbleSides = (player) => {
    const tunnel = zoneAt(player.s) === 'tunnel';
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * (tunnel ? 7.8 + Math.random() : 9 + Math.random() * 5);
    const s = player.s + 20 + Math.random() * 150;
    const height = tunnel ? TUNNEL_HEIGHT : 14 + Math.random() * 16;
    const size = 0.3 + Math.random() * (tunnel ? 0.5 : 1.1);
    const glassy = Math.random() < 0.2;
    const fragment = fragments.spawn(
      glassy ? 'glass' : 'rock',
      glassy ? COLORS.shard : COLORS.darkConcrete,
      size,
      glassy ? 0.06 : size * 0.8,
      size,
      3.2,
    );
    track.toWorld(s, x, height, fragment.position);
    fragment.velocity.set((Math.random() - 0.5) * 3, -2, (Math.random() - 0.5) * 3);
    fragment.puff = true;
  };

  return {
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
