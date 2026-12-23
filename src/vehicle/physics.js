import { CAR, ROAD, laneCenter } from '../config.js';
import { clamp, damp, lerp } from '../core/math.js';
import { waterDepthAt } from '../world/route.js';

const SUBSTEP = 1 / 120;
const MAX_X = 6.6;
const GEAR_TOPS = [14, 25, 37, 49, 61, 72, CAR.boostSpeed];
const DOWNSHIFT_MARGIN = 3;

const DRIVE = { rate: 1.2, maxAccel: 32 };
const BOOST = { rate: 2, maxAccel: 30, drain: 1 / 3, minToStart: 0.08, idleRefill: 0.02, driftRefill: 0.28 };
const BRAKE_DECEL = 38;
const LATERAL = { max: 14, driftMax: 15, grip: 18, driftGrip: 5, fullGripSpeed: 30 };
const SETTLE = { rate: 3.5, maxSpeed: 3, lookAhead: 0.09 };
const GRAVITY = 22;
const SPRING = { stiffness: 220, damping: 16, airTarget: -0.5 };
const WATER_DRAG = 0.6;
const SPLASH_DEPTH = 0.02;
const STUN_TIME = 0.9;

export function createPlayer() {
  return {
    s: 0,
    x: laneCenter(1),
    y: 0,
    yaw: 0,
    speed: 0,
    lateralSpeed: 0,
    verticalSpeed: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    rpm: 0.15,
    gear: 1,
    boost: 0.5,
    boosting: false,
    drifting: false,
    slip: 0,
    grounded: true,
    compression: 0,
    compressionSpeed: 0,
    waterDepth: 0,
    stun: 0,
  };
}

export const resetPlayer = (player) => Object.assign(player, createPlayer());

export function stepPlayer(player, controls, dt, { events }) {
  if (dt <= 0) return;
  const steps = Math.ceil(dt / SUBSTEP - 1e-6);
  const h = dt / steps;
  for (let i = 0; i < steps; i++) integrate(player, controls, h, events);
}

/** side is the side of the car that was hit: -1 left, 1 right. */
export function applyImpact(player, { heavy, side }) {
  const away = -(side || Math.sign(player.x) || 1);
  if (heavy) {
    player.speed *= 0.25;
    player.stun = STUN_TIME;
    player.lateralSpeed = away * 9;
    player.compressionSpeed += 6;
  } else {
    player.speed *= 0.88;
    player.lateralSpeed += away * 3;
    player.compressionSpeed += 2;
  }
}

export function launch(player, verticalSpeed) {
  player.grounded = false;
  player.verticalSpeed = verticalSpeed;
}

function integrate(player, controls, h, events) {
  player.stun = Math.max(0, player.stun - h);
  const inControl = player.stun === 0;
  smoothInputs(player, controls, inControl, h);
  updateBoost(player, controls, inControl, h, events);
  updateSpeed(player, inControl, h);
  updateLateral(player, controls, inControl, h);
  updateAttitude(player, controls, h);
  updateVertical(player, h, events);
  updateWater(player, h, events);
  updateGearbox(player, h, events);
  player.s += player.speed * h;
}

function smoothInputs(player, controls, inControl, h) {
  player.steer = damp(player.steer, inControl ? controls.steer : 0, 20, h);
  player.throttle = damp(player.throttle, controls.throttle, 8, h);
  player.brake = damp(player.brake, controls.brake, 10, h);
  player.drifting =
    inControl && player.grounded && controls.drift && Math.abs(controls.steer) > 0.3 && player.speed > 25;
}

function updateBoost(player, controls, inControl, h, events) {
  const threshold = player.boosting ? 0 : BOOST.minToStart;
  const boosting = inControl && controls.boost && player.boost > threshold;
  if (boosting !== player.boosting) {
    player.boosting = boosting;
    events.emit('boost', { active: boosting });
  }
  let change = BOOST.idleRefill;
  if (player.drifting) change = BOOST.driftRefill;
  if (boosting) change = -BOOST.drain;
  player.boost = clamp(player.boost + change * h, 0, 1);
}

function updateSpeed(player, inControl, h) {
  const { speed } = player;
  const cruise = player.throttle * CAR.cruiseSpeed * (player.drifting ? 0.93 : 1);
  const target = player.boosting ? CAR.boostSpeed : cruise;
  const gear = player.boosting ? BOOST : DRIVE;

  if (player.brake > 0.05) {
    player.speed -= BRAKE_DECEL * player.brake * h;
  } else if (speed > target) {
    player.speed = Math.max(target, speed - (4 + 0.0012 * speed * speed) * h);
  } else if (inControl && player.grounded) {
    player.speed += Math.min(gear.maxAccel, (target - speed) * gear.rate) * h;
  }
  player.speed = Math.max(0, player.speed);
}

function updateLateral(player, controls, inControl, h) {
  if (!inControl) {
    player.lateralSpeed = damp(player.lateralSpeed, 0, 3, h);
  } else if (player.grounded) {
    const grip = player.drifting ? LATERAL.driftGrip : LATERAL.grip;
    player.lateralSpeed = damp(player.lateralSpeed, targetLateralSpeed(player, controls), grip, h);
  }
  player.x += player.lateralSpeed * h;
  scrubEdge(player, h);
}

function targetLateralSpeed(player, controls) {
  const authority = clamp(player.speed / LATERAL.fullGripSpeed, 0, 1);
  if (Math.abs(controls.steer) > 0.1) {
    return player.steer * (player.drifting ? LATERAL.driftMax : LATERAL.max) * authority;
  }
  const predicted = player.x + player.lateralSpeed * SETTLE.lookAhead;
  const lane = clamp(Math.round(predicted / ROAD.laneWidth + (ROAD.laneCount - 1) / 2), 0, ROAD.laneCount - 1);
  const pull = clamp((laneCenter(lane) - player.x) * SETTLE.rate, -SETTLE.maxSpeed, SETTLE.maxSpeed);
  return pull * authority;
}

function scrubEdge(player, h) {
  if (Math.abs(player.x) <= MAX_X) return;
  const side = Math.sign(player.x);
  player.x = side * MAX_X;
  if (player.lateralSpeed * side > 0) player.lateralSpeed = 0;
  player.speed *= 1 - 0.12 * h;
}

function updateAttitude(player, controls, h) {
  const heading = -Math.atan2(player.lateralSpeed, Math.max(player.speed, 20));
  let yaw = heading;
  if (player.drifting) yaw = heading * 2.2 - player.steer * 0.12;
  if (player.stun > 0) yaw = Math.sin(player.stun * 11) * player.stun * 0.45;
  player.yaw = damp(player.yaw, yaw, 12, h);

  let slip = 0;
  if (player.grounded) {
    const scrub = Math.abs(controls.steer * LATERAL.max - player.lateralSpeed);
    slip = clamp((scrub - 16) / 10, 0, 0.6);
    if (player.brake > 0.5 && player.speed > 30) slip = Math.max(slip, 0.45);
    if (player.drifting) slip = 1;
    if (player.stun > 0) slip = Math.max(slip, player.stun);
  }
  player.slip = damp(player.slip, slip, 10, h);
}

function updateVertical(player, h, events) {
  if (!player.grounded) {
    player.verticalSpeed -= GRAVITY * h;
    player.y += player.verticalSpeed * h;
    if (player.y <= 0 && player.verticalSpeed <= 0) land(player, events);
  }
  const bumps = 0.035 * (Math.sin(player.s * 0.9) + Math.sin(player.s * 0.31 + 2));
  const target = player.grounded ? bumps * clamp(player.speed / 40, 0, 1) : SPRING.airTarget;
  player.compressionSpeed +=
    ((target - player.compression) * SPRING.stiffness - player.compressionSpeed * SPRING.damping) * h;
  player.compression = clamp(player.compression + player.compressionSpeed * h, -1, 1);
}

function land(player, events) {
  const force = -player.verticalSpeed;
  player.y = 0;
  player.verticalSpeed = 0;
  player.grounded = true;
  player.compressionSpeed += force * 3;
  events.emit('land', { force });
}

function updateWater(player, h, events) {
  const depth = waterDepthAt(player.s);
  const wading = player.grounded && depth > SPLASH_DEPTH;
  if (wading && player.waterDepth <= SPLASH_DEPTH) events.emit('splash', { depth, speed: player.speed });
  player.waterDepth = player.grounded ? depth : 0;
  player.speed *= 1 - player.waterDepth * WATER_DRAG * h;
}

function updateGearbox(player, h, events) {
  let gear = player.gear;
  if (gear < CAR.gears && player.speed > GEAR_TOPS[gear - 1]) gear++;
  else if (gear > 1 && player.speed < GEAR_TOPS[gear - 2] - DOWNSHIFT_MARGIN) gear--;
  if (gear !== player.gear) {
    player.gear = gear;
    events.emit('gear', { gear });
  }
  const low = gear === 1 ? 0 : GEAR_TOPS[gear - 2];
  const through = clamp((player.speed - low) / (GEAR_TOPS[gear - 1] - low), 0, 1);
  player.rpm = damp(player.rpm, lerp(gear === 1 ? 0.15 : 0.55, 0.98, through), 18, h);
}
