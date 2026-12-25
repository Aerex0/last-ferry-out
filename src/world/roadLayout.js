/** Distances shared by the road shader, the tunnel shell and the scenery that dresses them. */
export const GAP_SPACING = 44;
export const gapX = (index) => Math.sin(index * 2.4) * 3.5;
export const FAULT_SPACING = 74;
/** Zebra crossings of the city's streets: how far apart, and where the first one lies. Its traffic light stands `light` before it. */
export const CROSSING = { spacing: 180, at: 26, light: 6 };
/** Middle of each tram track and half its gauge, measured from the middle of the road. */
export const RAILS = { track: 1.9, half: 0.72 };
/** Lamps stand this far apart on either side of the road, those on the left halfway between those on the right. */
export const LAMP_SPACING = 30;
const LAMPS_LIT = 0.62;

/** Downtown the road shader lights the paving under the same lamps that the scenery switches on. */
export function isLampLit(s, side) {
  const index = 2 * Math.round((s + (side > 0 ? 0 : LAMP_SPACING / 2)) / LAMP_SPACING) + (side > 0 ? 0 : 1);
  return (index * 0.618) % 1 < LAMPS_LIT;
}
export const LAMP_PARS = `
// Light on the ground below the nearest lamp: x how much, y whether that lamp is lit in the city.
vec2 lampPool(float x, float s) {
  float left = step(0.0, -x);
  float along = (s + left * ${LAMP_SPACING / 2}.0) / ${LAMP_SPACING}.0;
  float nearest = floor(along + 0.5);
  float pool = max(0.0, 1.0 - length(vec2((abs(x) - 7.6) / 5.5, (along - nearest) * ${LAMP_SPACING}.0 / 7.0)));
  return vec2(pool * pool, step(fract((nearest * 2.0 + left) * 0.618), ${LAMPS_LIT}));
}`;
