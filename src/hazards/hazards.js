import * as THREE from 'three';
import { CAR, VIEW } from '../config.js';
import { clamp, damp } from '../core/math.js';
import { applyImpact, launch } from '../vehicle/physics.js';
import { OBSTACLES, footprint } from './catalog.js';
import { sweptHit } from './collision.js';
import { createFallingDebris } from './fallingDebris.js';
import { createFragments } from './fragments.js';
import { createModels } from './obstacleModels.js';
import { createPartPool } from './partPool.js';
import { createSpawnPlan } from './spawnPlan.js';

const HEAVY_GRACE = 1;
const RAMP_LAUNCH = 7.5;
const NEAR_MISS_CLEARANCE = 1.3;
const NEAR_MISS_SPEED = 20;
const BLIP_COUNT = 40;
const BLIP_AHEAD = 220;
const BLIP_BEHIND = 30;
const FIRE_INTERVAL = 0.09;
const FIRE_RANGE = 180;
const BLINK_RATE = 2.6;

/** Obstacles on the road: spawning, collisions and drawing. */
export function createHazards(ctx) {
  const { scene, track, events, particles } = ctx;
  const parts = createPartPool(scene);
  const models = createModels();
  const fragments = createFragments(ctx, parts);
  const obstacles = [];
  const spare = [];
  const rows = [];
  const blips = Array.from({ length: BLIP_COUNT }, () => ({ s: 0, x: 0, heavy: false, active: false }));
  const previous = { s: 0, x: 0, y: 0 };
  const extent = {};
  const position = new THREE.Vector3();
  const rise = new THREE.Vector3(0, 2.5, 0);
  const matrix = new THREE.Matrix4();
  const off = new THREE.Color(0.12, 0.05, 0.01);
  const fireOptions = { count: 2, size: 0.9, spread: 0.5, life: 0.5 };
  const smokeOptions = { count: 1, size: 1.8, spread: 0.6, life: 2 };
  const sparkOptions = { count: 24, spread: 1.5, size: 0.35, life: 0.6 };
  const burstOptions = { count: 8, size: 1.6, spread: 1.5, life: 0.9 };
  const impact = { heavy: false, side: 1 };
  let plan;
  let seed = 0;
  let grace = 0;
  let time = 0;
  let fireWait = 0;

  const place = (obstacle) => {
    track.toWorld(obstacle.s, obstacle.x, 0, position);
    obstacle.matrix.makeRotationY(track.yaw(obstacle.s) + obstacle.angle).setPosition(position);
  };

  const add = (type, s, x, angle, variant) => {
    const obstacle = spare.pop() ?? { matrix: new THREE.Matrix4() };
    const { halfWidth, halfLength, height, heavy } = OBSTACLES[type];
    Object.assign(obstacle, {
      type,
      s,
      x,
      angle,
      variant,
      halfWidth,
      halfLength,
      height,
      heavy,
      model: models[type][variant % models[type].length],
      burning: type === 'car' && variant % 5 === 0,
      hit: false,
      passed: false,
      gone: false,
      drift: 0,
      spin: 0,
    });
    place(obstacle);
    obstacles.push(obstacle);
  };

  const debris = createFallingDebris(ctx, { models, parts, fragments, rows, land: add });

  const reset = () => {
    seed += 1;
    plan = createSpawnPlan(seed);
    rows.length = 0;
    spare.push(...obstacles);
    obstacles.length = 0;
    fragments.clear();
    debris.reset();
    grace = 0;
    Object.assign(previous, { s: 0, x: 0, y: 0 });
  };

  const extend = (player, difficulty) => {
    while (plan.nextS < player.s + VIEW.ahead) {
      const row = plan.next(difficulty);
      rows.push(row);
      for (const { type, s, x, angle, variant } of row.obstacles) add(type, s, x, angle, variant);
    }
    while (rows.length > 1 && rows[1].s < player.s - VIEW.behind) rows.shift();
  };

  const prune = (player) => {
    let kept = 0;
    for (const obstacle of obstacles) {
      if (obstacle.gone || obstacle.s < player.s - VIEW.behind) spare.push(obstacle);
      else obstacles[kept++] = obstacle;
    }
    obstacles.length = kept;
  };

  const scatter = (obstacle, player) => {
    const yaw = track.yaw(obstacle.s);
    const away = Math.sign(obstacle.x - player.x) || 1;
    for (const part of obstacle.model) {
      const fragment = fragments.claim();
      matrix.multiplyMatrices(obstacle.matrix, part.matrix);
      matrix.decompose(fragment.position, fragment.quaternion, fragment.scale);
      const forward = player.speed * (0.45 + Math.random() * 0.6);
      const sideways = away * Math.random() * 9 + (Math.random() - 0.5) * 8;
      fragment.velocity.set(
        -Math.sin(yaw) * forward + Math.cos(yaw) * sideways,
        3 + Math.random() * 8,
        -Math.cos(yaw) * forward - Math.sin(yaw) * sideways,
      );
      fragment.mesh = part.mesh;
      fragment.color.copy(part.color);
      fragment.axis.randomDirection();
      fragment.spin = 4 + Math.random() * 10;
      fragment.radius = 0.1;
      fragment.life = 1.4 + Math.random();
      fragment.puff = false;
    }
    obstacle.gone = true;
  };

  const strike = (obstacle, player) => {
    const side = Math.sign(obstacle.x - player.x) || 1;
    obstacle.hit = true;
    if (obstacle.heavy) {
      if (grace > 0) return;
      grace = HEAVY_GRACE;
      obstacle.drift = side * 7;
      obstacle.spin = side * 2.2;
    }
    track.toWorld(player.s + CAR.length / 2, player.x, player.y + 0.6, position);
    particles.emit(obstacle.heavy ? 'sparks' : 'chunk', position, rise, sparkOptions);
    particles.emit('dust', position, rise, burstOptions);
    impact.heavy = obstacle.heavy;
    impact.side = side;
    applyImpact(player, impact);
    events.emit('impact', {
      heavy: obstacle.heavy,
      s: obstacle.s,
      x: obstacle.x,
      y: player.y,
      strength: clamp(player.speed / CAR.boostSpeed, 0, 1),
    });
    if (!obstacle.heavy) scatter(obstacle, player);
  };

  const checkNearMiss = (obstacle, player) => {
    if (obstacle.passed || obstacle.s >= player.s) return;
    obstacle.passed = true;
    if (obstacle.hit || !obstacle.heavy || player.speed < NEAR_MISS_SPEED) return;
    const { halfX } = footprint(obstacle.type, obstacle.angle, extent);
    const clearance = Math.abs(obstacle.x - player.x) - halfX - CAR.width / 2;
    if (clearance < NEAR_MISS_CLEARANCE) {
      events.emit('nearMiss', { side: Math.sign(obstacle.x - player.x) || 1 });
    }
  };

  const collide = (player) => {
    for (const obstacle of obstacles) {
      if (obstacle.hit || Math.abs(obstacle.s - player.s) > 20) continue;
      if (sweptHit(obstacle, previous.s, previous.x, previous.y, player.s, player.x, player.y)) {
        if (obstacle.type !== 'ramp') strike(obstacle, player);
        else if (player.grounded) {
          obstacle.hit = true;
          launch(player, RAMP_LAUNCH);
        }
      }
      checkNearMiss(obstacle, player);
    }
    previous.s = player.s;
    previous.x = player.x;
    previous.y = player.y;
  };

  const shove = (obstacle, dt) => {
    if (Math.abs(obstacle.drift) < 0.05) return;
    obstacle.x += obstacle.drift * dt;
    obstacle.angle += obstacle.spin * dt;
    obstacle.drift = damp(obstacle.drift, 0, 4, dt);
    obstacle.spin = damp(obstacle.spin, 0, 4, dt);
    place(obstacle);
  };

  const burn = (obstacle) => {
    track.toWorld(obstacle.s, obstacle.x, 1.1, position);
    particles.emit('fire', position, rise, fireOptions);
    if (Math.random() < 0.35) particles.emit('smoke', position, rise, smokeOptions);
  };

  const draw = (player, dt) => {
    fireWait -= dt;
    const flare = fireWait <= 0;
    if (flare) fireWait = FIRE_INTERVAL;
    const lit = (time * BLINK_RATE) % 1 < 0.55;
    for (const obstacle of obstacles) {
      shove(obstacle, dt);
      const ahead = obstacle.s - player.s;
      if (ahead > VIEW.ahead) continue;
      for (const part of obstacle.model) {
        matrix.multiplyMatrices(obstacle.matrix, part.matrix);
        parts.add(part.mesh, matrix, part.blink && !lit ? off : part.color);
      }
      if (flare && obstacle.burning && ahead > -10 && ahead < FIRE_RANGE) burn(obstacle);
    }
  };

  const updateBlips = (player) => {
    let count = 0;
    for (const obstacle of obstacles) {
      const ahead = obstacle.s - player.s;
      if (count === BLIP_COUNT || ahead > BLIP_AHEAD || ahead < -BLIP_BEHIND) continue;
      const blip = blips[count++];
      blip.s = obstacle.s;
      blip.x = obstacle.x;
      blip.heavy = obstacle.heavy;
      blip.active = obstacle.type !== 'ramp';
    }
    while (count < BLIP_COUNT) blips[count++].active = false;
  };

  reset();

  return {
    blips,
    reset,

    update(dt, player, run) {
      time += dt;
      grace = Math.max(0, grace - dt);
      extend(player, run.difficulty);
      collide(player);
      prune(player);
      parts.begin();
      draw(player, dt);
      fragments.update(dt);
      debris.update(dt, player, run);
      parts.end();
      updateBlips(player);
    },
  };
}
