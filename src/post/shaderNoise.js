/** Interleaved gradient noise: neighbouring pixels get evenly spread values, so a few dithered taps look smooth. */
export const SPREAD_NOISE = /* glsl */ `
  float spreadNoise(vec2 pixel) {
    return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
  }
`;

export const HASH = /* glsl */ `
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
`;
