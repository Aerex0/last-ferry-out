import { CAR, HANDLING, ROAD, laneCenter } from '../config.js';
import { clamp, lerp } from '../core/math.js';
import { WHEELBASE } from './vehicleBody.js';

const { steering: STEERING, laneAssist: LANE, slide: SLIDE, edge: EDGE } = HANDLING;
const MIN_HEADING_SPEED = 6;

const bySpeed = ([slow, fast], speed) => lerp(slow, fast, clamp(speed / CAR.cruiseSpeed, 0, 1));

/** Sideways speed the driver wants: from the stick, or back to the nearest lane centre when it is released. */
export function targetLateralSpeed(player, controls) {
  if (Math.abs(controls.steer) <= STEERING.deadzone) return laneAssistSpeed(player);
  const side = Math.sign(player.steer);
  const reach = player.drifting
    ? SLIDE.lateralSpeed
    : Math.min(STEERING.lateralSpeed, player.speed * Math.sin(STEERING.maxHeading));
  const room = Math.max(0, EDGE - side * player.x);
  return side * Math.min(Math.abs(player.steer) * reach, stoppingSpeed(room));
}

function laneAssistSpeed(player) {
  const predicted = player.x + player.lateralSpeed * LANE.lookAhead;
  const lane = clamp(Math.round(predicted / ROAD.laneWidth + (ROAD.laneCount - 1) / 2), 0, ROAD.laneCount - 1);
  const offset = laneCenter(lane) - player.x;
  return Math.sign(offset) * Math.min(stoppingSpeed(Math.abs(offset)), LANE.maxSpeed, player.speed * 0.3);
}

/** Fastest sideways speed the tyres can still take off within `distance` metres. */
const stoppingSpeed = (distance) => Math.min(distance * LANE.gain, Math.sqrt(2 * LANE.braking * distance));

/** Yaw rate (rad/s) that turns the car to the wanted heading while following the road's own bend. */
export function targetYawRate(player, lateralSpeed, curvature) {
  const heading = player.drifting
    ? -player.steer * SLIDE.angle
    : -Math.asin(clamp(lateralSpeed / Math.max(player.speed, MIN_HEADING_SPEED), -0.6, 0.6));
  const limit = (player.speed * Math.tan(maxSteerAngle(player.speed))) / WHEELBASE;
  return clamp((heading - player.yaw) * STEERING.headingGain, -limit, limit) + curvature * player.speed;
}

/** Front wheel angle for a yaw rate; in a slide the wheels point where the car is going. */
export function targetSteerAngle(player, yawRate) {
  const limit = maxSteerAngle(player.speed);
  if (player.drifting) {
    const travel = -Math.atan2(player.lateralSpeed, Math.max(player.speed, 1));
    return clamp(travel - player.yaw, -limit * 2, limit * 2);
  }
  return clamp(Math.atan((yawRate * WHEELBASE) / Math.max(player.speed, 1)), -limit, limit);
}

const maxSteerAngle = (speed) => bySpeed(STEERING.maxAngle, speed);
