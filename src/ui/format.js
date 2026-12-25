import { CHECKPOINTS, FINISH_LINE } from '../world/route.js';

export const toKmh = (metresPerSecond) => Math.round(Math.max(0, metresPerSecond) * 3.6);

export const formatDistance = (metres) => Math.max(0, Math.round(metres)).toLocaleString('en-US');

export function formatClock(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.-';
  const tenths = Math.max(0, Math.round(seconds * 10));
  const minutes = Math.floor(tenths / 600);
  const rest = ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
  return `${minutes}:${rest}`;
}

/** Countdown in tenths below ten seconds, whole seconds (rounded up) above. */
export function formatCountdown(seconds) {
  const left = Math.max(0, seconds);
  if (left < 10) return (Math.ceil(left * 10) / 10).toFixed(1);
  const whole = Math.ceil(left);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Where the waypoints sit on a line that is as long as the escape, 0..1. */
export const waypointStops = () => CHECKPOINTS.map((at) => at / FINISH_LINE);

export const litTicks = (rpm, count) => Math.round(Math.min(1, Math.max(0, rpm)) * count);
