/** Hot air over far ground and small drops on the lens: both only bend where the picture is sampled. */
export const LENS = /* glsl */ `
  uniform float horizon;
  uniform float haze;
  uniform float rain;
  uniform float flow;

  vec2 shimmer(vec2 uv, float closeness) {
    float band = smoothstep(0.09, 0.0, abs(uv.y - horizon - 0.015));
    if (band <= 0.0) return vec2(0.0);
    float far = smoothstep(0.0125, 0.005, closeness);
    float ripple = sin(uv.y * 310.0 - time * 9.0 + sin(uv.x * 37.0 + time * 1.7) * 2.5);
    float sway = sin(uv.x * 90.0 + uv.y * 140.0 + time * 5.0);
    return vec2(ripple * 0.0008 + sway * 0.0004, ripple * 0.0005) * band * far * haze;
  }

  // Cells in (angle, log radius) around the picture centre, so that drops stream outwards and grow as they go.
  // Each is a small clear lens: it shows the picture around it upside down, with a glint on top.
  vec3 raindrops(vec2 uv) {
    vec2 fromCentre = (uv - 0.5) * vec2(aspect, 1.0);
    float radius = length(fromCentre);
    float amount = smoothstep(0.4, 0.9, radius) * rain;
    if (amount <= 0.0) return vec3(0.0);
    vec2 at = vec2(atan(fromCentre.x, fromCentre.y), log(radius)) * 26.0;
    at.y -= flow * (0.4 + hash(vec2(floor(at.x), 7.0)));
    vec2 cell = floor(at);
    float seed = hash(cell);
    if (seed > amount * 0.06) return vec3(0.0);
    float size = 0.08 + 0.12 * fract(seed * 713.0);
    vec2 centre = 0.3 + 0.4 * vec2(fract(seed * 97.0), fract(seed * 331.0));
    vec2 inside = (at - cell - centre) / size;
    float fill = dot(inside, inside);
    if (fill > 1.0) return vec3(0.0);
    vec2 outwards = fromCentre / radius;
    vec2 onLens = inside.y * outwards + inside.x * vec2(outwards.y, -outwards.x);
    float glint = smoothstep(0.35, 0.0, length(onLens - vec2(-0.3, 0.45)));
    float reach = size * radius / 26.0 * 3.5 * smoothstep(1.0, 0.6, fill);
    return vec3(-onLens * reach / vec2(aspect, 1.0), 0.06 + glint * 0.5);
  }
`;
