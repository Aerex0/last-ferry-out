import { clamp } from '../core/math.js';

const FULL_LOCK_DEGREES = 22;
const DEAD_DEGREES = 2;

export function tiltToSteer({ beta, gamma }, screenAngle) {
  const roll = screenAngle === 90 ? beta : screenAngle === 270 || screenAngle === -90 ? -beta : gamma;
  const degrees = Math.sign(roll) * Math.max(0, Math.abs(roll) - DEAD_DEGREES);
  return clamp(degrees / (FULL_LOCK_DEGREES - DEAD_DEGREES), -1, 1);
}

async function requestPermission() {
  const Orientation = window.DeviceOrientationEvent;
  if (!Orientation) return false;
  if (!Orientation.requestPermission) return true;
  try {
    return (await Orientation.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/** enable() must be called from a tap, or iOS refuses the permission prompt. */
export function createTilt() {
  let steer = null;
  const read = (event) => {
    if (event.gamma === null) return;
    steer = tiltToSteer(event, window.screen.orientation?.angle ?? window.orientation ?? 0);
  };

  return {
    enabled: false,
    /** null until the sensor reports, so drag keeps working on devices without one. */
    get steer() {
      return this.enabled ? steer : null;
    },
    async enable() {
      this.enabled = await requestPermission();
      if (this.enabled) window.addEventListener('deviceorientation', read);
      return this.enabled;
    },
    disable() {
      this.enabled = false;
      steer = null;
      window.removeEventListener('deviceorientation', read);
    },
  };
}
