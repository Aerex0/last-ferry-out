/**
 * Every named surface of the world, as GLSL. Each function takes a position in real metres (two axes along the
 * surface) plus `mottle`, a slow 0..1 variation, and returns linear colour, slope and roughness.
 *
 * Absolute colour: asphalt, pavement, earth, sand, concrete, brick, stone, roofing, lining.
 * Tinted, averaging about 1 and multiplied by the vertex or instance colour: plaster, metal, container, rubble.
 *
 * To use a scanned texture, replace the body of its function with fetches at `at / size`. Callers add lane paint,
 * cracks, grime, rust, damage and wetness on top, so none of those belong here.
 */
export const SURFACE_NAMES = [
  'asphalt', 'pavement', 'earth', 'sand', 'concrete', 'brick', 'stone', 'roofing', 'lining', 'plaster', 'metal', 'container', 'rubble',
];

export const SURFACE_PARS = `
uniform sampler2D uNoise;
uniform sampler2D uGrain;
uniform float uSharp;

struct Surface { vec3 colour; vec2 slope; float rough; };

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// Close-up relief: xy = slope, z = brightness around 1. Costs nothing while uSharp is 0.
vec3 grainAt(vec2 at) {
  if (uSharp < 0.5) return vec3(0.0, 0.0, 1.0);
  vec3 near = texture2D(uGrain, at / 1.7).rgb;
  vec3 wide = texture2D(uGrain, at.yx / 5.9 + 0.37).rgb;
  return vec3((near.rg - 0.5) + (wide.gr - 0.5) * 0.6, 0.62 + near.b * 0.5 + wide.b * 0.28);
}

float gritAt(vec2 at) { return texture2D(uNoise, vec2(at.x, at.y * 0.97 + at.x * 0.21) / 2.3).b; }

Surface asphaltSurface(vec2 at, float mottle) {
  vec3 grain = grainAt(at);
  vec3 colour = vec3(0.062, 0.064, 0.068) * (0.6 + gritAt(at) * 0.55 + mottle * 0.35) * mix(1.0, grain.z * grain.z, 0.9);
  return Surface(colour, grain.xy * 0.55, 0.93);
}

Surface pavementSurface(vec2 at, float mottle) {
  vec3 grain = grainAt(at);
  vec2 slab = at / vec2(1.45, 2.0);
  vec2 edge = 0.5 - abs(fract(slab) - 0.5);
  vec2 joint = smoothstep(vec2(0.0), fwidth(slab) + vec2(0.016, 0.012), edge);
  vec3 colour = vec3(0.1, 0.098, 0.094) * (0.45 + gritAt(at) * 0.4 + mottle * 0.55) * mix(0.45, 1.0, joint.x * joint.y);
  return Surface(colour * mix(1.0, grain.z, 0.6), grain.xy * 0.3, 0.93);
}

Surface earthSurface(vec2 at, float mottle) {
  vec3 grain = grainAt(at);
  vec3 colour = vec3(0.085, 0.08, 0.072) * (0.35 + texture2D(uNoise, at / 9.0).g * 0.8 + mottle * 0.4);
  return Surface(colour * mix(1.0, grain.z, 0.6), grain.xy * 0.3, 0.95);
}

Surface sandSurface(vec2 at, float mottle) {
  float fine = texture2D(uNoise, at / 9.0).r;
  float dunes = texture2D(uNoise, vec2(at.x / 6.0 + fine * 0.5, at.y / 1.9)).r;
  vec3 colour = vec3(0.5, 0.3, 0.14) * (0.55 + gritAt(at) * 0.25 + dunes * 0.4 + mottle * 0.3);
  return Surface(colour, vec2(fine - 0.5, dunes - 0.5) * 0.2, 0.95);
}

Surface concreteSurface(vec2 at, float mottle) {
  vec3 grain = grainAt(at);
  vec4 rough = texture2D(uNoise, at / 5.0);
  float grit = texture2D(uNoise, at / 1.3).b;
  vec3 colour = vec3(0.36, 0.34, 0.31) * (0.35 + rough.g * 0.55 + mottle * 0.35 + grit * 0.25) * (1.0 - (1.0 - rough.a) * 0.5);
  return Surface(colour * mix(1.0, grain.z, 0.75), grain.xy * 0.4, 0.88);
}

Surface brickSurface(vec2 at, float mottle) {
  vec3 grain = grainAt(at);
  vec2 course = at / vec2(0.44, 0.15);
  course.x += 0.5 * mod(floor(course.y), 2.0);
  vec2 inside = fract(course);
  float key = hash(floor(course));
  float blur = clamp(fwidth(course.y) * 1.5, 0.0, 1.0);
  float joint = smoothstep(0.02, 0.12, min(inside.x * 3.0, inside.y)) * step(0.06, key);
  vec3 clay = mix(vec3(0.2, 0.085, 0.055), vec3(0.32, 0.17, 0.12), key) * (0.6 + mottle * 0.6);
  vec3 colour = clay * mix(mix(0.3, 1.0, joint), 0.8, blur) * (0.75 + inside.y * 0.35);
  return Surface(colour * mix(1.0, grain.z, 0.75), grain.xy * 0.4, 0.9);
}

// Large dressed blocks in running bond.
Surface stoneSurface(vec2 at, float mottle) {
  vec3 grain = grainAt(at);
  vec2 block = at / vec2(1.6, 0.58);
  block.x += 0.5 * mod(floor(block.y), 2.0);
  vec2 inside = fract(block);
  float joint = smoothstep(0.0, 0.05 + fwidth(block.y), min(min(inside.x, 1.0 - inside.x) * 2.7, min(inside.y, 1.0 - inside.y)));
  vec3 colour = vec3(0.42, 0.38, 0.32) * mix(0.45, 0.8 + 0.4 * hash(floor(block)), joint) * (0.9 + mottle * 0.2);
  return Surface(colour * mix(1.0, grain.z, 0.75), grain.xy * 0.4, 0.88);
}

// Overlapping felt sheets with patches and puddle stains, for roof decks and bare floors.
Surface roofingSurface(vec2 at, float mottle) {
  vec3 grain = grainAt(at);
  vec2 sheet = at / vec2(1.1, 6.0);
  sheet.y += hash(vec2(floor(sheet.x), 3.0));
  vec2 inside = fract(sheet);
  float seam = smoothstep(0.0, 0.05 + fwidth(sheet.x), min(inside.x, 1.0 - inside.x)) * smoothstep(0.0, 0.01 + fwidth(sheet.y), inside.y);
  vec4 worn = texture2D(uNoise, at / 7.0);
  float bare = smoothstep(0.55, 0.6, worn.g * 0.7 + mottle * 0.35);
  vec3 felt = vec3(0.075, 0.074, 0.076) * (0.65 + 0.6 * hash(floor(sheet))) * mix(0.45, 1.0, seam);
  felt = mix(felt, vec3(0.16, 0.145, 0.125) * (0.6 + worn.b * 0.6), bare) * (0.55 + worn.r * 0.8) * (0.4 + 0.6 * worn.a);
  return Surface(felt * mix(1.0, grain.z, 0.75), grain.xy * 0.4, 0.92);
}

// Glazed tunnel tiles; the vault above them is concrete.
Surface liningSurface(vec2 at, float mottle) {
  vec2 tiles = at / vec2(0.6, 0.3);
  vec2 joint = smoothstep(vec2(0.0), fwidth(tiles) * 1.5 + 0.04, 0.5 - abs(fract(tiles) - 0.5));
  return Surface(vec3(0.2, 0.25, 0.23) * mix(0.45, 1.0, joint.x * joint.y) * (0.6 + mottle * 0.7), vec2(0.0), 0.55);
}

Surface plasterSurface(vec2 at, float mottle) {
  vec3 grain = grainAt(at);
  return Surface(vec3(0.78 + texture2D(uNoise, at / 1.7).b * 0.4) * mix(1.0, grain.z, 0.75), grain.xy * 0.4, 0.88);
}

Surface metalSurface(vec2 at, float mottle) {
  vec3 grain = grainAt(at);
  return Surface(vec3(0.72 + texture2D(uNoise, at / 1.1).b * 0.5) * mix(1.0, grain.z, 0.5), grain.xy * 0.25, 0.45);
}

Surface containerSurface(vec2 at, float mottle) { return metalSurface(at, mottle); }

Surface rubbleSurface(vec2 at, float mottle) {
  vec3 grain = grainAt(at);
  return Surface(vec3(0.72 + texture2D(uNoise, at / 1.1).b * 0.5) * mix(1.0, grain.z, 0.8), grain.xy * 0.4, 0.92);
}`;
