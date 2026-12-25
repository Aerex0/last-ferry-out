import { HANDLING, ROAD } from '../config.js';
import { clamp } from '../core/math.js';
import { coastDeceleration } from './powertrain.js';

/** Braking in m/s² that brings the car in briskly. */
const FIRM = 17;
const LEAST_BRAKE = 0.05;
const LANE_CHANGE = 0.8;

/** Takes over the car to stop it at `s`. Returns a function that gives the controls for the next step, heading for the lane at `x`. */
export function createParking(s) {
  const controls = { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false, lookBack: false };

  return (player, x) => {
    const left = s - player.s;
    const needed = left > 0 ? player.speed ** 2 / (2 * left) : Infinity;
    const braking = controls.brake > 0 || needed > FIRM;
    const aside = x - player.x;
    controls.brake = braking ? clamp((needed - coastDeceleration(player)) / HANDLING.brakes.decel, LEAST_BRAKE, 1) : 0;
    controls.throttle = braking ? 0 : 1;
    controls.steer = Math.abs(aside) > ROAD.laneWidth / 2 ? Math.sign(aside) * LANE_CHANGE : 0;
    return controls;
  };
}
