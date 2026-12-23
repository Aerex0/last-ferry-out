import { CAR, HANDLING, laneCenter } from '../config.js';
import { clamp, damp, lerp } from '../core/math.js';
import { waterDepthAt } from '../world/route.js';
import { coastDeceleration, engineAcceleration, updateBoost, updateGearbox } from './powertrain.js';
import { roadHeight } from './roadSurface.js';
import { targetLateralSpeed, targetSteerAngle, targetYawRate } from './steering.js';
import { createTrackProjection, wrapAngle } from './trackProjection.js';
import { WHEEL_PLACES, createVehicleBody } from './vehicleBody.js';

const { chassis: CHASSIS, grip: GRIP, brakes: BRAKES, slide: SLIDE, air: AIR, impact: IMPACT } = HANDLING;
const { edge: EDGE, edgeScrub: SCRUB, steering: STEERING } = HANDLING;
const SPLASH_DEPTH = 0.02;
const RISING_SPEED = 2;
const MIN_AIR_TIME = 0.12;
const LATERAL_GAIN = 8;
const LAUNCH_PITCH = 0.5;
const HARD_INPUT_SLIP = 0.75;

const startState = () => ({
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
  waterDepth: 0,
  stun: 0,
});

/**
 * `position`, `orientation` and `wheels` are the car's world pose for drawing; `sim` is private to this module.
 */
export function createPlayer() {
  return {
    ...startState(),
    position: { x: laneCenter(1), y: 0, z: 0 },
    orientation: { x: 0, y: 0, z: 0, w: 1 },
    wheels: Array.from({ length: 4 }, () => ({ height: CAR.wheelRadius, steer: 0, spin: 0 })),
    sim: {
      body: createVehicleBody(),
      road: createTrackProjection(),
      placed: false,
      boostLock: 0,
      airTime: 0,
      shiftTime: 0,
      grip: 1,
      steerAngle: 0,
    },
  };
}

export const resetPlayer = (player, track) => placePlayer(player, track);

/** Puts the car on its wheels at any state, e.g. { s, x, speed }. */
export function placePlayer(player, track, state = {}) {
  Object.assign(player, startState(), state);
  Object.assign(player.sim, { boostLock: 0, airTime: 0, shiftTime: 0, grip: 1, steerAngle: 0 });
  enterWorld(player, track);
}

export function stepPlayer(player, controls, dt, { track, events }) {
  if (!player.sim.placed) enterWorld(player, track);
  if (dt <= 0) return;
  const steps = Math.max(1, Math.round(dt / HANDLING.substep));
  for (let i = 0; i < steps; i++) integrate(player, controls, dt / steps, track, events);
}

/** side: where the car was hit, -1 left or 1 right. bite: 0 for a glancing touch .. 1 for a head-on hit. */
export function applyImpact(player, { heavy, side, bite = 1 }) {
  const { sim } = player;
  const { velocity, angularVelocity } = sim.body;
  const away = -(side || Math.sign(player.x) || 1);
  const keep = heavy ? lerp(IMPACT.heavyKeep[0], IMPACT.heavyKeep[1], bite) : IMPACT.lightKeep;
  const forward = Math.max(player.speed * keep, Math.min(player.speed, IMPACT.minSpeed));
  if (heavy) {
    setRoadVelocity(sim, forward, away * lerp(IMPACT.heavyDeflection[0], IMPACT.heavyDeflection[1], bite));
    angularVelocity.y = away * -IMPACT.spin * bite;
    player.stun = IMPACT.stun;
    sim.grip = IMPACT.grip;
    sim.boostLock = IMPACT.boostLock;
  } else {
    setRoadVelocity(sim, forward, player.lateralSpeed + away * IMPACT.lightDeflection);
  }
  const weight = heavy ? 'heavy' : 'light';
  velocity.y = Math.max(0, velocity.y) + IMPACT.hop[weight];
  sim.body.tip(-IMPACT.tip[weight], away * IMPACT.tip[weight]);
  readMotion(player);
}

export function launch(player, verticalSpeed) {
  player.sim.body.velocity.y = verticalSpeed;
  player.sim.body.tip(LAUNCH_PITCH, 0);
  player.verticalSpeed = verticalSpeed;
  player.grounded = false;
}

function enterWorld(player, track) {
  const { sim } = player;
  const yaw = track.yaw(player.s);
  track.toWorld(player.s, player.x, 0, player.position);
  sim.body.place(player.position.x, player.position.z, yaw + player.yaw, player.speed);
  sim.placed = true;
  sim.road.project(track, player.position.x, player.position.z, player.s);
  followRoad(player);
  readPose(player, HANDLING.substep);
}

function integrate(player, controls, dt, track, events) {
  const { sim } = player;
  player.stun = Math.max(0, player.stun - dt);
  sim.boostLock = Math.max(0, sim.boostLock - dt);
  smoothInputs(player, controls, dt);
  updateGrip(player, controls, dt);
  updateBoost(player, controls, sim.boostLock > 0, dt, events);
  drive(player, controls, dt);
  steer(player, controls, dt);

  const fallSpeed = -sim.body.velocity.y;
  followRoad(player);
  sim.body.step(dt);
  sim.road.project(track, sim.body.position.x, sim.body.position.z, player.s);
  keepOnRoad(player, controls, dt);
  readMotion(player);
  readPose(player, dt);
  updateContact(player, fallSpeed, dt, events);
  updateWater(player, events);
  updateSlip(player, dt);
  updateGearbox(player, dt, events);
}

function smoothInputs(player, controls, dt) {
  player.steer = damp(player.steer, controls.steer, 20, dt);
  player.throttle = damp(player.throttle, controls.throttle, 8, dt);
  player.brake = damp(player.brake, controls.brake, 10, dt);
}

function updateGrip(player, controls, dt) {
  const { sim } = player;
  player.drifting =
    Boolean(controls.handbrake) &&
    player.grounded &&
    player.stun === 0 &&
    player.speed > SLIDE.minSpeed &&
    Math.abs(controls.steer) > STEERING.deadzone;
  const flicked = Math.abs(controls.steer - player.steer) > STEERING.flick && player.speed > SLIDE.minSpeed;
  if (player.drifting) sim.grip = 0;
  else if (player.stun === 0) sim.grip = damp(sim.grip, 1, GRIP.recovery, dt);
  if (flicked) sim.grip = Math.min(sim.grip, GRIP.hardInput);
  const banking = bendAcceleration(player) / HANDLING.gravity;
  sim.body.setGrip(
    lerp(GRIP.slideFront, GRIP.front, sim.grip) + banking,
    lerp(GRIP.slideRear, GRIP.rear, sim.grip) + banking,
  );
}

/** What the road's own bend asks of the tyres. It is granted on top, so dodging feels the same in every bend. */
const bendAcceleration = ({ speed, sim }) => Math.abs(sim.road.curvature) * speed ** 2;

function drive(player, controls, dt) {
  const { body, road } = player.sim;
  const { mass } = CHASSIS;
  const braking = player.brake * BRAKES.decel * mass;
  const handbrake = controls.handbrake ? BRAKES.handbrakeDecel * mass : 0;
  const power = 1 - Math.min(1, player.brake * 2);
  body.applyEngineForce(engineAcceleration(player) * mass * power);
  body.setBrakes(braking * BRAKES.frontShare, braking * (1 - BRAKES.frontShare) + handbrake, dt);

  const drag = (coastDeceleration(player) + player.waterDepth * HANDLING.waterDrag * player.speed) * mass;
  body.push(-road.forwardX * drag, -road.forwardZ * drag);
}

function steer(player, controls, dt) {
  const { sim } = player;
  const { body, road } = sim;
  if (player.stun > 0) return;
  const lateralSpeed = targetLateralSpeed(player, controls);
  const yawRate = targetYawRate(player, lateralSpeed, road.curvature);
  const turn = STEERING.angleRate * dt;
  sim.steerAngle += clamp(targetSteerAngle(player, yawRate) - sim.steerAngle, -turn, turn);
  body.setSteering(sim.steerAngle);

  const response = player.grounded ? STEERING.yawResponse : AIR.yawResponse;
  body.angularVelocity.y = damp(body.angularVelocity.y, yawRate, response, dt);
  if (player.drifting) pushSideways(player, lateralSpeed, SLIDE.force);
  else if (!player.grounded) pushSideways(player, lateralSpeed, AIR.force);
}

function followRoad({ s, speed, sim }) {
  for (let i = 0; i < WHEEL_PLACES.length; i++) {
    const { z, side } = WHEEL_PLACES[i];
    sim.body.setRoadHeight(i, roadHeight(s - z, side, speed));
  }
}

/** Holds a sideways speed with a limited force where the tyres cannot do it. */
function pushSideways(player, lateralSpeed, limit) {
  const { body, road } = player.sim;
  const bend = -road.curvature * player.speed ** 2;
  const correction = clamp((lateralSpeed - player.lateralSpeed) * LATERAL_GAIN, -limit, limit);
  const force = (bend + correction) * CHASSIS.mass;
  body.push(road.rightX * force, road.rightZ * force);
}

function keepOnRoad(player, controls, dt) {
  const { body, road } = player.sim;
  const side = Math.sign(road.x);
  const beyond = Math.abs(road.x) - EDGE;
  const rubbing = beyond > -0.15 && controls.steer * side > STEERING.deadzone;
  if (beyond <= 0 && !rubbing) return;

  const { forward, lateral } = roadVelocity(player.sim);
  const outward = Math.max(0, lateral * side);
  let kept = 1 - (rubbing ? SCRUB.rubbing * dt : 0);
  let sideways = lateral;
  if (beyond > 0) {
    body.position.x -= road.rightX * beyond * side;
    body.position.z -= road.rightZ * beyond * side;
    road.x = side * EDGE;
    kept -= Math.min(SCRUB.max, outward * SCRUB.perLateralSpeed);
    if (outward > 0) sideways = -side * outward * SCRUB.bounce;
  }
  setRoadVelocity(player.sim, forward * kept, sideways);
}

const flow = { forward: 0, lateral: 0 };

function roadVelocity({ body, road }) {
  const { x, z } = body.velocity;
  flow.forward = x * road.forwardX + z * road.forwardZ;
  flow.lateral = x * road.rightX + z * road.rightZ;
  return flow;
}

function setRoadVelocity({ body, road }, forward, lateral) {
  body.velocity.x = road.forwardX * forward + road.rightX * lateral;
  body.velocity.z = road.forwardZ * forward + road.rightZ * lateral;
}

function readMotion(player) {
  const { body, road } = player.sim;
  const { forward, lateral } = roadVelocity(player.sim);
  player.s = road.s;
  player.x = road.x;
  player.yaw = wrapAngle(body.heading() - road.yaw);
  player.speed = Math.hypot(forward, lateral);
  player.lateralSpeed = lateral;
  player.verticalSpeed = body.velocity.y;
}

function readPose(player, dt) {
  const { body } = player.sim;
  body.getChassisTransform(player.position, player.orientation);
  player.compression = body.compression;
  const forwardSpeed = player.speed * Math.cos(player.yaw);
  let lowest = Infinity;
  for (let i = 0; i < player.wheels.length; i++) {
    body.getWheel(i, dt, forwardSpeed, player.wheels[i]);
    lowest = Math.min(lowest, body.wheelLift(i));
  }
  player.y = lowest;
}

function updateContact(player, fallSpeed, dt, events) {
  const { sim } = player;
  player.grounded = sim.body.wheelsOnGround >= 2 && player.verticalSpeed < RISING_SPEED;
  if (!player.grounded) {
    sim.airTime += dt;
    return;
  }
  if (sim.airTime > MIN_AIR_TIME) events.emit('land', { force: Math.max(0, fallSpeed) });
  sim.airTime = 0;
}

function updateWater(player, events) {
  const depth = player.grounded ? waterDepthAt(player.s) : 0;
  if (depth > SPLASH_DEPTH && player.waterDepth <= SPLASH_DEPTH) {
    events.emit('splash', { depth, speed: player.speed });
  }
  player.waterDepth = depth;
}

function updateSlip(player, dt) {
  let slip = 0;
  if (player.grounded) {
    const travel = -Math.atan2(player.lateralSpeed, Math.max(player.speed, 5));
    slip = clamp((Math.abs(player.yaw - travel) - 0.14) * 4, 0, 1);
    slip = Math.max(slip, (1 - player.sim.grip) * HARD_INPUT_SLIP);
    if (player.brake > 0.5 && player.speed > 30) slip = Math.max(slip, 0.45);
    if (player.throttle > 0.5 && player.speed > 1 && player.speed < 14) slip = Math.max(slip, 0.5);
    if (player.drifting) slip = Math.max(slip, 0.7);
    slip = Math.max(slip, Math.min(1, player.stun * 2));
  }
  player.slip = damp(player.slip, slip, 10, dt);
}
