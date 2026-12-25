import { LAP_LENGTH } from '../world/route.js';
import { CUT, TUNNEL } from '../world/tunnel/course.js';

/** Metres from the beginning of the tunnel; negative before it and beyond its length after it. */
export const metresInside = (s) => (s % LAP_LENGTH) - TUNNEL.start;

/** Whether there is a vault over this place of the tunnel and over `around` metres before and after it. */
export function hasVault(s, around = 0) {
  const metres = metresInside(s);
  const isInside = metres > around && metres < TUNNEL.length - around;
  return isInside && (metres < CUT.from - around || metres > CUT.to + around);
}
