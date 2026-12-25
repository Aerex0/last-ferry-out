import * as THREE from 'three';
import { CAR, HANDLING, HITS, ROAD, VIEW, laneCenter } from '../config.js';
import { clamp, damp } from '../core/math.js';
import { applyImpact, launch } from '../vehicle/physics.js';
import { sampleAtmosphere } from '../world/route.js';
import { withBodywork } from './bodywork.js';
import { OBSTACLES, footprint } from './catalog.js';
import { deflection, separation, sweptHit } from './collision.js';
import { createContactShadows } from './contactShadows.js';
import { createFallingDebris } from './fallingDebris.js';
import { createFragments } from './fragments.js';
import { createImpactEffects } from './impactEffects.js';
import { createLooseProps } from './looseProps.js';
import { createHazardMaterial } from './materials.js';
import { createModels } from './obstacleModels.js';
import { createPartPool } from './partPool.js';
import { PHOTOS } from './photos.js';
import { createSpawnPlan } from './spawnPlan.js';
import { ROCKING_SECONDS, poseLeaning, rockToRest } from './toppling.js';
import { createTunnelEvents } from './tunnelEvents.js';
import { createWreckFires } from './wreckFires.js';

const { shove: SHOVE, ramp: RAMP } = HITS;
const CAR_TONNES = HANDLING.chassis.mass / 1000;
const NEAR_MISS_CLEARANCE = 1.3;
const NEAR_MISS_SPEED = 20;
const BLIP_COUNT = 40;
const BLIP_AHEAD = 220;
const BLIP_BEHIND = 30;
const SMOKE_INTERVAL = 0.1;
const FIRE_RANGE = 180;
const BURNING_SHARE = 5;
const TELEPORT_DISTANCE = 20;

/** Obstacles on the road: spawning, collisions and drawing. */
export function createHazards(ctx) {
  const { scene, track, events, particles, assets } = ctx;
  const { meshes, models, wreckage } = createModels(ctx);
  const uniforms = { uNoise: { value: particles.noise }, uWetness: { value: 0 }, uTime: { value: 0 } };
  const parts = createPartPool(ctx, meshes, withBodywork(createHazardMaterial(assets.mapArrays(PHOTOS), uniforms)));
  const shadows = createContactShadows(scene);
  const fires = createWreckFires(ctx, uniforms);
  const fragments = createFragments(ctx, parts);
  const effects = createImpactEffects(ctx, fragments);
  const props = createLooseProps(track, parts, { ...models, ...wreckage });
  const obstacles = [];
  const spare = [];
  const rows = [];
  const blips = Array.from({ length: BLIP_COUNT }, () => ({ s: 0, x: 0, heavy: false, active: false }));
  const previous = { s: 0, x: 0, y: 0 };
  const extent = {};
  const atmosphere = {};
  const position = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const fumes = { rise: new THREE.Vector3(0.6, 3, 0), count: 1, size: 0.8, spread: 0.8, life: 2.4, color: 0x1d1b1a };
  const impact = { heavy: false, side: 1, bite: 1 };
  const escape = { away: 1, shift: 0, bite: 1 };
  const push = { s: 0, x: 0 };
  let plan;
  let seed = 0;
  let grace = 0;
  let smokeWait = 0;
  let blipCount = 0;

  const place = (obstacle) => {
    track.toWorld(obstacle.s, obstacle.x, 0, position);
    const yaw = track.yaw(obstacle.s) + obstacle.angle;
    if (obstacle.tilt === 0) obstacle.matrix.makeRotationY(yaw).setPosition(position);
    else poseLeaning(obstacle.matrix, position, yaw, obstacle.axis, rockToRest(obstacle.tilt, obstacle.landedFor), obstacle);
  };

  const add = ({ type, s, x, angle, variant }) => {
    const obstacle = spare.pop() ?? { matrix: new THREE.Matrix4(), axis: new THREE.Vector3() };
    const { madeOf, halfWidth, halfLength, height, heavy, tonnes } = OBSTACLES[type];
    const model = models[type][variant % models[type].length];
    const burning = type === 'car' && variant % BURNING_SHARE === 0;
    Object.assign(obstacle, { type, s, x, angle, variant, madeOf, halfWidth, halfLength, height, heavy, tonnes, model, burning });
    Object.assign(obstacle, { hit: false, passed: false, gone: false, forward: 0, drift: 0, spin: 0, tilt: 0, landedFor: 0 });
    place(obstacle);
    obstacles.push(obstacle);
    return obstacle;
  };

  /** A fallen piece has just hit the road and still has to come to rest. */
  const land = (piece) => {
    const obstacle = add(piece);
    obstacle.tilt = piece.tilt;
    obstacle.axis.copy(piece.axis);
  };

  const debris = createFallingDebris(ctx, { models, parts, fragments, effects, rows, land });
  const tunnel = createTunnelEvents(ctx, { parts, fragments });

  const reset = () => {
    seed += 1;
    plan = createSpawnPlan(seed);
    rows.length = 0;
    spare.push(...obstacles);
    obstacles.length = 0;
    fragments.clear();
    props.clear();
    debris.reset();
    tunnel.reset();
    grace = 0;
    Object.assign(previous, { s: 0, x: 0, y: 0 });
  };

  const extend = (player, difficulty) => {
    while (plan.nextS < player.s + VIEW.ahead) {
      const row = plan.next(difficulty);
      rows.push(row);
      for (const obstacle of row.obstacles) add(obstacle);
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

  /** Shares the blow by weight and sends the obstacle to the side the car is not leaving by. */
  const pushAside = (obstacle, player) => {
    const share = CAR_TONNES / (CAR_TONNES + obstacle.tonnes);
    obstacle.forward = player.speed * 2 * share;
    obstacle.drift = -escape.away * SHOVE.apart * (escape.shift * 0.5 + SHOVE.clearance) * 2 * share;
    obstacle.spin = -escape.away * SHOVE.spin * share;
  };

  /** Keeps an obstacle that was already hit in front of or beside the car instead of inside it. */
  const keepApart = (obstacle, player) => {
    if (!separation(obstacle, player.s, player.x, player.y, push)) return;
    obstacle.s += push.s;
    obstacle.x += push.x;
    if (push.s > Math.abs(push.x)) obstacle.forward = Math.max(obstacle.forward, player.speed);
    place(obstacle);
  };

  /** After the run the car has no driver, so whatever is still in its way gives way without a crash. */
  const strike = (obstacle, player, isOver) => {
    obstacle.hit = true;
    deflection(obstacle, player.x, escape);
    if (isOver || (obstacle.heavy && grace > 0)) {
      pushAside(obstacle, player);
      return;
    }
    const strength = clamp(player.speed / CAR.boostSpeed, 0, 1);
    effects.crash(obstacle, player, strength);
    impact.heavy = obstacle.heavy;
    impact.side = -escape.away;
    impact.bite = escape.bite;
    if (!obstacle.heavy) {
      props.scatter(obstacle, player);
      obstacle.gone = true;
    }
    applyImpact(player, impact);
    if (obstacle.heavy) {
      grace = HITS.grace;
      pushAside(obstacle, player);
    }
    events.emit('impact', { heavy: obstacle.heavy, s: obstacle.s, x: obstacle.x, y: player.y, strength });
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

  const rememberCar = (player) => {
    previous.s = player.s;
    previous.x = player.x;
    previous.y = player.y;
  };

  const collide = (player, isOver) => {
    if (Math.abs(player.s - previous.s) > TELEPORT_DISTANCE) rememberCar(player);
    for (const obstacle of obstacles) {
      if (obstacle.gone || Math.abs(obstacle.s - player.s) > 20) continue;
      if (!obstacle.hit && sweptHit(obstacle, previous.s, previous.x, previous.y, player.s, player.x, player.y)) {
        if (obstacle.type !== 'ramp') strike(obstacle, player, isOver);
        else if (player.grounded) {
          obstacle.hit = true;
          launch(player, Math.min(RAMP.fastest, player.speed * RAMP.slope));
        }
      }
      if (obstacle.hit && obstacle.heavy) keepApart(obstacle, player);
      if (!isOver) checkNearMiss(obstacle, player);
    }
    rememberCar(player);
  };

  const slide = (obstacle, dt) => {
    const speed = Math.hypot(obstacle.forward, obstacle.drift);
    if (speed < 0.05) return;
    const kept = Math.max(0, 1 - (SHOVE.friction * dt) / speed);
    obstacle.s += obstacle.forward * dt;
    obstacle.x = clamp(obstacle.x + obstacle.drift * dt, -ROAD.halfWidth, ROAD.halfWidth);
    obstacle.angle += obstacle.spin * dt;
    obstacle.forward *= kept;
    obstacle.drift *= kept;
    obstacle.spin = damp(obstacle.spin, 0, SHOVE.spinFade, dt);
    place(obstacle);
    effects.scrape(position, obstacle.madeOf, speed, dt);
  };

  const settle = (obstacle, dt) => {
    obstacle.landedFor += dt;
    if (obstacle.landedFor > ROCKING_SECONDS) obstacle.tilt = 0;
    place(obstacle);
  };

  const burn = (obstacle, smokes) => {
    fires.add(obstacle.matrix);
    if (!smokes) return;
    position.set((Math.random() - 0.5) * 0.9, 2, -1.2).applyMatrix4(obstacle.matrix);
    particles.emit('smoke', position, fumes.rise, fumes);
  };

  const drawObstacles = (player, dt) => {
    smokeWait -= dt;
    const smokes = smokeWait <= 0;
    if (smokes) smokeWait = SMOKE_INTERVAL;
    for (const obstacle of obstacles) {
      if (obstacle.tilt > 0) settle(obstacle, dt);
      slide(obstacle, dt);
      const ahead = obstacle.s - player.s;
      if (ahead > VIEW.ahead) continue;
      for (const part of obstacle.model) {
        parts.add(part.mesh, matrix.multiplyMatrices(obstacle.matrix, part.matrix), part.color);
      }
      shadows.add(obstacle.matrix, obstacle.halfWidth, obstacle.halfLength);
      if (obstacle.burning && ahead > -10 && ahead < FIRE_RANGE) burn(obstacle, smokes);
    }
  };

  const showBlip = ({ s, x, type }, player) => {
    const ahead = s - player.s;
    if (blipCount === BLIP_COUNT || type === 'ramp' || ahead > BLIP_AHEAD || ahead < -BLIP_BEHIND) return;
    const blip = blips[blipCount++];
    blip.s = s;
    blip.x = x;
    blip.heavy = OBSTACLES[type].heavy;
    blip.active = true;
  };

  const updateBlips = (player) => {
    blipCount = 0;
    for (const obstacle of obstacles) showBlip(obstacle, player);
    for (const piece of debris.pieces) if (piece.active) showBlip(piece, player);
    for (let i = blipCount; i < BLIP_COUNT; i++) blips[i].active = false;
  };

  reset();

  return {
    blips,
    reset,

    /** Middle of the lane that the next row leaves open. */
    get openX() {
      return laneCenter(rows.find(({ s }) => s > previous.s)?.gap ?? 1);
    },

    /** Fixed step: spawning and collisions. */
    update(dt, player, run) {
      grace = Math.max(0, grace - dt);
      extend(player, run.difficulty);
      collide(player, run.phase === 'over');
      prune(player);
      updateBlips(player);
    },

    /** Every frame: moving pieces and drawing. */
    draw(dt, view, run) {
      uniforms.uTime.value += dt;
      uniforms.uWetness.value = sampleAtmosphere(view.s, atmosphere).wetness;
      parts.begin();
      shadows.begin();
      fires.begin();
      drawObstacles(view, dt);
      fragments.update(dt);
      props.update(dt, view, obstacles);
      debris.update(dt, view, run);
      tunnel.update(dt, view, run);
      parts.end();
      shadows.end();
      fires.end();
    },
  };
}
