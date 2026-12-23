import { CAR, HANDLING } from '../config.js';
import { clamp, damp, lerp } from '../core/math.js';

const { drive: DRIVE, boost: BOOST, shift: SHIFT, gearTops: GEAR_TOPS } = HANDLING;
const DOWNSHIFT_MARGIN = 3;

/** Acceleration the engine asks for, in m/s²; fades to zero at the top speed and dips during a gear change. */
export function engineAcceleration(player) {
  const share = (player.drifting ? DRIVE.slideShare : 1) * (player.sim.shiftTime > 0 ? SHIFT.power : 1);
  if (player.boosting) return DRIVE.boostAccel * share * fadeOut(player.speed / CAR.boostSpeed, DRIVE.boostFalloff);
  return DRIVE.accel * player.throttle * share * fadeOut(player.speed / CAR.cruiseSpeed, DRIVE.falloff);
}

const fadeOut = (fraction, exponent) => 1 - Math.min(1, fraction) ** exponent;

/** Drag in m/s² while off the throttle or above the top speed. */
export function coastDeceleration(player) {
  const top = player.boosting ? CAR.boostSpeed : CAR.cruiseSpeed;
  const share = player.boosting ? 0 : 1 - player.throttle;
  const over = clamp((player.speed - top) / 2, 0, 1);
  return Math.max(share, over) * (DRIVE.coast + DRIVE.drag * player.speed ** 2) * Math.min(1, player.speed);
}

export function updateBoost(player, controls, locked, dt, events) {
  const threshold = player.boosting ? 0 : BOOST.minToStart;
  setBoosting(player, !locked && Boolean(controls.boost) && player.boost > threshold, events);
  let change = 0;
  if (player.boosting) change = -BOOST.drain;
  else if (player.drifting) change = BOOST.slideFill;
  else if (!locked && player.speed > BOOST.cleanSpeed) change = BOOST.cleanFill;
  player.boost = clamp(player.boost + change * dt, 0, 1);
}

function setBoosting(player, boosting, events) {
  if (boosting === player.boosting) return;
  player.boosting = boosting;
  events.emit('boost', { active: boosting });
}

export function updateGearbox(player, dt, events) {
  let { gear } = player;
  player.sim.shiftTime = Math.max(0, player.sim.shiftTime - dt);
  if (gear < CAR.gears && player.speed > GEAR_TOPS[gear - 1]) gear++;
  else if (gear > 1 && player.speed < GEAR_TOPS[gear - 2] - DOWNSHIFT_MARGIN) gear--;
  if (gear !== player.gear) {
    if (gear > player.gear) player.sim.shiftTime = SHIFT.seconds;
    player.gear = gear;
    events.emit('gear', { gear });
  }
  const low = gear === 1 ? 0 : GEAR_TOPS[gear - 2];
  const through = clamp((player.speed - low) / (GEAR_TOPS[gear - 1] - low), 0, 1);
  player.rpm = damp(player.rpm, lerp(gear === 1 ? 0.15 : 0.55, 0.98, through), 18, dt);
}
