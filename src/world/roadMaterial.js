import * as THREE from 'three';
import { GROUND_PARS, POURING } from '../hazards/groundShader.js';
import { useCheapReflections } from './cheapReflections.js';
import { patchMaterial } from './patchMaterial.js';
import { CROSSING, FAULT_SPACING, GAP_SPACING, LAMP_PARS, RAILS } from './roadLayout.js';
import { DECAL_PARS, ROAD_PARS, SURFACE_PARS } from './surfaces.js';
import { TUBE_PARS, TUNNEL_PARS } from './tubeLight.js';
import { LAMP_HEIGHT, TUBES } from './tunnelSection.js';

const PARS = `
varying vec4 vRoad;
varying vec3 vRoadWorld;
uniform sampler2D uRipple;
uniform sampler2D uReflection;
uniform mat4 uReflectionMatrix;
uniform float uHasReflection;
uniform float uWetness;
uniform float uRain;
uniform float uTime;
float roadGloss;
float roadWater;
float roadSea;
float roadRough;
vec3 roadGlow;
vec2 roadRipple;
vec2 roadLean;
${LAMP_PARS}
${TUNNEL_PARS}
${TUBE_PARS}
${SURFACE_PARS}
${ROAD_PARS}
${DECAL_PARS}

float line(float value, float centre, float width) {
  float blur = fwidth(value) + 0.001;
  return 1.0 - smoothstep(width - blur, width + blur, abs(value - centre));
}

float bounce(float value) { return abs(fract(value * 0.5) * 2.0 - 1.0); }

vec2 ripple(vec2 at, float scale, float speed) {
  vec2 a = texture2D(uRipple, at / scale + vec2(uTime * speed, uTime * speed * 0.6)).rg;
  vec2 b = texture2D(uRipple, at.yx / (scale * 1.7) - vec2(uTime * speed * 0.5, uTime * speed * 0.8)).gr;
  return a + b - 1.0;
}

// Slope of the rings that raindrops draw on standing water; every cell of 0.45 m gets a drop at a time of its own.
vec2 rainRings(vec2 at) {
  vec2 cell = floor(at / 0.45);
  float seed = hash(cell);
  float age = fract(uTime * (0.8 + seed * 0.5) + seed * 17.0);
  vec2 from = fract(at / 0.45) - 0.5 - (vec2(fract(seed * 31.0), fract(seed * 57.0)) - 0.5) * 0.4;
  float away = length(from);
  float ring = smoothstep(0.06, 0.0, abs(away - age * 0.42));
  return from / max(away, 0.01) * ring * (1.0 - age);
}

// Swell and chop of the open sea, turned against each other so that no pattern lines up towards the horizon.
vec2 seaRipple(vec2 at, float away) {
  vec2 swell = mat2(0.8, 0.6, -0.6, 0.8) * at;
  vec2 chop = mat2(0.36, -0.93, 0.93, 0.36) * at;
  float gusts = texture2D(uNoise, swell / 187.0 + uTime * 0.003).r + texture2D(uNoise, chop / 71.0 - uTime * 0.004).g * 0.6;
  float close = 1.0 / (1.0 + away * away / 16000.0);
  return (ripple(swell, 53.0, 0.008) * 0.2 + (ripple(chop, 19.0, 0.02) * 0.3 + ripple(at, 7.0, 0.05) * 0.2) * close) * (0.25 + gusts);
}

void lay(inout Surface ground, vec4 mark, vec2 slope) {
  ground.colour = mix(ground.colour, mark.rgb, mark.a);
  ground.slope = mix(ground.slope, slope, mark.a);
}

// The tar has crumbled away over gravel, with a dark ragged edge.
vec4 potholeAt(vec2 at, float inside) {
  if (inside < 0.02) return vec4(0.0);
  float hole = smoothstep(0.5, 0.72, inside + (texture2D(uNoise, at / 0.9).r - 0.5) * 0.9);
  Surface gravel = surfacePhoto(RUBBLE, at / 0.7);
  return vec4(gravel.colour * 0.5 * gravel.shade * mix(0.3, 1.0, smoothstep(0.3, 1.0, hole)), hole);
}

// A pothole, a smeared repair or a manhole somewhere inside every cell of 3.6 by 7 metres. Returns how deep a hole is here.
float layMark(inout Surface ground, vec2 at, vec2 dx, vec2 dy, float seed, float share) {
  const vec2 CELL = vec2(3.6, 7.0);
  vec2 slot = floor(at / CELL);
  float key = hash(slot + seed);
  if (key > share) return 0.0;
  float draw = fract(key * 91.0);
  int layer = draw < 0.42 ? POTHOLES : draw < 0.88 ? ROAD_PATCHES : MANHOLE;
  float size = layer == MANHOLE ? 0.8 : DECAL_METRES[layer] * mix(0.8, 1.3, fract(key * 137.0));
  vec2 from = at - (slot + vec2(0.5, 0.5 + (fract(key * 313.0) - 0.5) * 0.45)) * CELL;
  float angle = layer == ROAD_PATCHES ? 1.57 + (fract(key * 57.0) - 0.5) * 0.7 : key * 200.0;
  mat2 turn = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) / size;
  vec2 uv = turn * from + 0.5;
  if (max(abs(uv.x - 0.5), abs(uv.y - 0.5)) > 0.495) return 0.0;
  vec3 spot = vec3(uv, float(layer));
  vec4 mark = textureGrad(uDecalColour, spot, turn * dx, turn * dy);
  if (layer == POTHOLES) mark = potholeAt(at, mark.a);
  else mark.rgb *= layer == MANHOLE ? 0.32 : 0.5 + key;
  vec2 slope = vec2(0.0);
  if (uSharp > 0.5 && mark.a > 0.02) slope = slopeOf(textureGrad(uDecalNormal, spot, turn * dx, turn * dy).xyz) * mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
  lay(ground, mark, slope);
  return layer == POTHOLES ? mark.a : 0.0;
}

// Tar with younger repairs cut into it, wheel tracks, and cracks where the ground has moved.
Surface tarAt(int layer, vec2 at, float damage, float wheel) {
  Surface tar = roadSpread(layer, at);
  tar.colour *= 1.2 + texture2D(uNoise, at / vec2(11.0, 67.0)).g * 0.6;

  vec2 slot = vec2(floor(at.x / 3.6), floor(at.y / 19.0));
  float key = hash(slot + 11.0);
  vec2 from = abs(at - (slot + 0.5) * vec2(3.6, 19.0));
  vec2 reach = vec2(1.0 + fract(key * 7.0) * 0.85, 1.2 + fract(key * 23.0) * 6.0);
  float outside = max(from.x - reach.x, from.y - reach.y) + (texture2D(uNoise, at / 3.1).r - 0.5) * 0.09;
  float repaired = step(key, 0.42) * smoothstep(0.02, -0.02, outside);
  float sealed = step(key, 0.42) * smoothstep(0.07, 0.02, abs(outside));
  tar.colour *= mix(1.0, mix(0.58, 1.3, fract(key * 41.0)), repaired) * (1.0 - sealed * 0.55);
  tar.colour *= 1.0 - wheel * 0.14;
  tar.rough = mix(tar.rough, 0.6, sealed * 0.7);
  return tar;
}

// Worn paint: photos of single strokes repeated along the road.
void paintLanes(inout Surface ground, float x, float s, vec2 at, vec2 dx, vec2 dy, float worn) {
  float ax = abs(x);
  float middle = ax < 5.4 ? 3.6 : 7.2;
  float across = (ax - middle) / 0.25 + 0.5;
  vec4 paint = vec4(0.0);
  if (abs(across - 0.5) < 0.5) {
    float dash = ax < 5.4 ? step(fract(s / 9.0), 0.5) : 1.0;
    vec2 scale = vec2(1.0, 0.5);
    paint = textureGrad(uDecalColour, vec3(0.5 + across * 0.25, bounce(s / 2.0), float(LINE_WHITE)), dx * scale, dy * scale);
    paint.a *= dash;
  } else if (ax < 0.25) {
    paint = textureGrad(uDecalColour, vec3(bounce(s / 2.0), 0.5 + (x + 0.25) * 0.5, float(LINES_YELLOW)), dx.yx * 0.5, dy.yx * 0.5);
    paint.rgb *= vec3(1.0, 0.92, 0.6);
  }
  float stretch = mod(s, 190.0) - 60.0;
  float lane = abs(ax - 3.6);
  if (stretch > 0.0 && stretch < 6.0 && abs(lane - 1.8) < 0.75) {
    float ahead = x > 0.0 ? stretch / 6.0 : 1.0 - stretch / 6.0;
    float side = (lane - 1.8) / 1.5 + 0.5;
    vec4 arrow = textureGrad(uDecalColour, vec3(side * 0.5, ahead, float(ARROW)), dx * vec2(0.333, 0.167), dy * vec2(0.333, 0.167));
    if (arrow.a > paint.a) paint = arrow;
  }
  paint.a *= worn;
  paint.rgb *= 0.92;
  lay(ground, paint, ground.slope);
  ground.rough = mix(ground.rough, 0.7, paint.a);
}

// How far s lies past the middle of the nearest zebra crossing.
float pastCrossing(float s) {
  return mod(s - ${CROSSING.at}.0 + ${CROSSING.spacing / 2}.0, ${CROSSING.spacing}.0) - ${CROSSING.spacing / 2}.0;
}

// Tram rails set into the tar, zebra crossings and their stop lines. Returns how much of this spot is rail.
float layStreet(inout Surface ground, float x, float s, float worn, float wheel) {
  float ax = abs(x);
  float past = pastCrossing(s);
  float bars = line(abs(fract(x / 1.2) - 0.5) * 1.2, 0.0, 0.29) * line(past, 0.0, 2.0) * step(ax, 7.2);
  float stop = line(past * sign(x), -3.9, 0.21) * step(abs(ax - 3.6), 3.3);
  float paint = max(bars, stop) * worn;
  ground.colour = mix(ground.colour, vec3(0.47, 0.46, 0.42) * (1.0 - 0.45 * wheel) * (0.75 + 0.4 * worn), paint);
  ground.rough = mix(ground.rough, 0.7, paint);
  float fromRail = abs(abs(ax - ${RAILS.track}) - ${RAILS.half});
  float bed = line(fromRail, 0.0, 0.16);
  float blur = fwidth(fromRail) + 0.001;
  float rail = line(fromRail, 0.0, 0.034) * min(1.0, 0.07 / blur);
  ground.colour *= mix(1.0, 0.62 + 0.3 * paint, bed) * (1.0 - 0.6 * line(fromRail, 0.16, 0.012) * min(1.0, 0.02 / blur));
  ground.colour = mix(ground.colour, vec3(0.17, 0.165, 0.16), rail);
  ground.rough = mix(ground.rough, 0.3, rail);
  return rail;
}`;

// vRoad: x across the road, s along it, surface (1 coast, 0 city, -1 harbor quay, -3 tunnel), flood depth.
const SURFACE = `
{
  float x = vRoad.x;
  float s = vRoad.y;
  float coast = clamp(vRoad.z, 0.0, 1.0);
  float tunnel = step(vRoad.z, -2.0);
  float quay = clamp(-vRoad.z, 0.0, 1.0) * (1.0 - tunnel);

  float jag = texture2D(uNoise, vec2(x / 21.0, floor(s / ${FAULT_SPACING}.0) * 0.37)).r - 0.5;
  float fault = mod(s, ${FAULT_SPACING}.0) - ${FAULT_SPACING / 2}.0 - jag * 11.0;
  float torn = smoothstep(0.62, 0.3, texture2D(uNoise, vec2(floor(s / ${FAULT_SPACING}.0) * 0.23, 0.4)).g);
  x += 0.16 * torn * step(0.0, fault) * step(abs(fault), 7.0);
  float ax = abs(x);
  vec2 at = vec2(x, s);
  vec2 dx = dFdx(vRoad.xy);
  vec2 dy = dFdy(vRoad.xy);

  vec4 broad = texture2D(uNoise, at / 41.0);
  vec4 fine = texture2D(uNoise, vec2(x + s * 0.13, s) / 9.0);
  vec4 grain = texture2D(uNoise, vec2(x, s * 0.97 + x * 0.21) / 2.3);
  float onRoad = 1.0 - step(7.66, ax);
  float onWalk = step(7.66, ax) * (1.0 - step(12.0, ax));
  float damage = smoothstep(0.4, 0.62, broad.g);
  float crack = 0.0;
  float wheel = 1.0 - smoothstep(0.2, 0.75, abs(abs(mod(x, 3.6) - 1.8) - 0.85));
  float hole = 0.0;
  float rail = 0.0;
  float city = step(abs(vRoad.z), 0.001);

  // The ranges overlap a little so that mip levels stay right along the kerb.
  Surface ground = Surface(vec3(0.0), vec2(0.0), 0.95, 1.0, 0.5);
  if (ax < 7.9) {
    ground = tarAt(coast > 0.02 ? ASPHALT_CRACKED : tunnel + quay > 0.02 ? ASPHALT_WORN : ASPHALT, at, damage, wheel);
    paintLanes(ground, x, s, at, dx, dy, clamp(0.55 + fine.g * 0.7 + ground.height * 0.5 - damage * 0.4 - wheel * 0.1, 0.0, 1.0));
    // Traffic has rubbed the paint off the tops of the stones, most of all in its tracks.
    float rubbed = fine.g * 0.55 + grain.r * 0.4 - (ground.height - 0.5) * 0.5 - damage * 0.12 - wheel * 0.13;
    if (city > 0.5) rail = layStreet(ground, x, s, smoothstep(0.13, 0.36, rubbed) * 0.95, wheel);
    hole = layMark(ground, at, dx, dy, 1.0, 0.5);
    if (uSharp > 0.5) hole = max(hole, layMark(ground, at + vec2(1.8, 3.1), dx, dy, 27.0, 0.35));
    vec4 split = texture(uDecalColour, vec3(at / 2.7, float(CRACKS)));
    crack = max(crack, split.a * smoothstep(0.3, 0.5, broad.g));
    ground.colour *= 1.0 - crack * 0.85;
  }
  if (ax > 7.4 && ax < 12.2) {
    Surface slabs = roadPhoto(PAVEMENT, at);
    float trodden = smoothstep(0.3, 0.7, fine.r * 0.6 + broad.g * 0.5);
    float gutter = smoothstep(8.7, 8.0, ax) + smoothstep(10.6, 12.0, ax);
    slabs.colour *= mix(1.15, 0.62, trodden) * mix(vec3(1.0), vec3(0.55, 0.5, 0.43), gutter * smoothstep(0.35, 0.6, fine.g));
    float seam = min(abs(fract(s / 2.44) - 0.5) * 2.44, abs(ax - 9.85));
    slabs.colour *= mix(0.4, 1.0, smoothstep(0.008, 0.03 + fine.g * 0.02, seam));
    slabs.colour *= mix(0.86, 1.1, hash(vec2(floor(s / 2.44 + 0.5), step(9.85, ax) + sign(x) * 3.0)));
    slabs.colour *= 1.0 - max(crack, texture(uDecalColour, vec3(at / 3.3 + 0.4, float(CRACKS))).a * smoothstep(0.4, 0.5, broad.g)) * 0.75;
    float kerb = 1.0 - step(8.0, ax);
    float joint = smoothstep(0.012, 0.03, abs(fract(s / 1.1) - 0.5) * 1.1);
    if (kerb > 0.0) {
      slabs = surfacePhoto(CONCRETE, at);
      slabs.colour *= 0.7 * mix(0.35, 1.0, joint);
      float chipped = smoothstep(0.4, 0.56, fine.g * 0.55 + grain.r * 0.45 + joint * 0.06);
      float yellow = city * step(abs(pastCrossing(s)), 13.0) * smoothstep(7.9, 7.86, ax + (grain.g - 0.5) * 0.06) * chipped;
      slabs.colour = mix(slabs.colour, vec3(0.36, 0.22, 0.03) * mix(0.45, 1.1, fine.r), yellow * 0.85);
    } else if (city > 0.5 && ax < 8.7 && abs(pastCrossing(s)) < 2.1) {
      vec2 stud = abs(fract(at / 0.15) - 0.5);
      float blunt = smoothstep(0.02, 0.08, fwidth(s));
      float tile = min(abs(fract(s / 0.6) - 0.5) * 0.6, abs(ax - 8.02));
      slabs.colour = mix(slabs.colour, vec3(0.3, 0.215, 0.07), 0.8) * mix(0.75 + 0.5 * smoothstep(0.34, 0.24, length(stud)), 1.0, blunt) * mix(0.45, 1.15, trodden * 0.4 + fine.g * 0.6) * mix(0.4, 1.0, smoothstep(0.006, 0.02, tile));
    }
    if (ax > 7.66) ground = slabs;
  }
  if (ax > 11.7) {
    Surface lot = surfaceSpread(RUBBLE, at);
    lot.colour *= 0.3 + broad.r * 0.45;
    Surface yard = roadPhoto(quay > 0.5 ? ASPHALT_WORN : PAVEMENT, at);
    yard.colour *= 0.75;
    if (ax > 12.0) ground = mixed(lot, yard, max(quay, smoothstep(0.52, 0.6, fine.r)) * 0.9);
  }
  vec3 colour = ground.colour * mix(1.0, ground.shade, 0.6);
  colour = mix(colour, vec3(0.55, 0.36, 0.03), line(x, -24.6, 0.28) * step(0.3, fract((s + x) / 1.6)) * quay * 0.7);
  roadLean = ground.slope;

  // Grit and dust that settles along the kerbs, and crumbled tar where the road has torn.
  float stripKey = hash(vec2(floor(s / 2.0), sign(x)));
  float fromKerb = (7.62 - ax) / 0.9;
  if (uSharp > 0.5 && fromKerb > 0.0 && fromKerb < 1.0 && stripKey < 0.4) {
    vec4 strip = textureGrad(uDecalColour, vec3(fract(s / 2.0), fromKerb * 0.5, float(RUBBLE_STRIP)), dx.yx * 0.5, dy.yx * 0.5);
    colour = mix(colour, strip.rgb * 0.45, strip.a);
  }
  float scar = torn * step(ax, 12.0);
  float ragged = abs(fault) + (grain.r - 0.5) * 0.9 + (fine.g - 0.5) * 0.7;
  float crumbled = scar * smoothstep(0.75, 0.45, ragged);
  if (crumbled > 0.0) {
    Surface broken = surfacePhoto(RUBBLE, at * 1.4);
    colour = mix(colour, broken.colour * 0.32 * broken.shade, crumbled);
    roadLean = mix(roadLean, broken.slope, crumbled);
  }
  float gap = scar * (1.0 - smoothstep(0.04, 0.2 + jag * 0.2, abs(fault)));
  colour *= 1.0 - gap * 0.95;
  roadLean.y += scar * smoothstep(1.6, 0.0, abs(fault)) * sign(fault) * -0.3;

  roadSea = 0.0;
  float loose = 0.0;
  float damp = 0.0;
  if (coast + quay > 0.0) {
    float drift = smoothstep(0.46, 0.72, texture2D(uNoise, vec2(x / 17.0, s / 53.0)).r + smoothstep(4.0, 9.0, ax) * 0.22);
    Surface sand = surfaceSpread(SAND, at);
    loose = max(drift, 1.0 - onRoad - onWalk) * smoothstep(0.15, 0.8, coast + (fine.g - 0.5) * 0.5 * step(0.01, coast) * step(coast, 0.99));
    loose = smoothstep(0.25, 0.75, loose + (0.5 - ground.height) * 0.5 * step(0.02, loose) * step(loose, 0.98));
    colour = mix(colour, sand.colour * vec3(0.84, 0.98, 1.16) * (0.75 + broad.g * 0.4), loose);
    roadLean = mix(roadLean, sand.slope, loose);

    float beachEdge = mix(-95.0, -32.0, coast) + (broad.r - 0.5) * 9.0 * coast;
    float quayEdge = mix(-95.0, -26.4, quay);
    float shoreLine = coast > 0.0 ? beachEdge : quayEdge;
    roadSea = smoothstep(0.6, -0.6, x - shoreLine);
    float swash = sin(uTime * 0.8 + s * 0.09 + broad.g * 5.0);
    float surf = coast * smoothstep(1.7, 0.0, abs(x - shoreLine + 1.5 + swash * 1.4)) * smoothstep(0.35, 0.65, fine.g + grain.r * 0.25);
    damp = coast * smoothstep(5.0, 1.0, x - shoreLine) * (1.0 - roadSea);
    colour *= 1.0 - damp * 0.55;
    colour = mix(colour, mix(vec3(0.02, 0.05, 0.055), vec3(0.012, 0.022, 0.028), quay), roadSea);
    colour += surf * vec3(0.6, 0.52, 0.42);
  }

  float wet = uWetness * (1.0 - coast);
  float hollow = broad.r * 0.62 + fine.g * 0.3 + wheel * 0.05 + gap * 0.3 + smoothstep(5.8, 7.4, ax) * onRoad * 0.12 + (0.5 - ground.height) * 0.05;
  float puddle = max(smoothstep(0.52, 0.56, hollow) * (1.0 - step(12.0, ax) * 0.5), smoothstep(0.35, 0.7, hole) * 0.9) * wet;
  // Rain leaves a film on all tar, thinner on worn crowns and where coarse stones stick out of it.
  float film = wet * clamp(0.66 + (hollow - 0.46) * 1.7 - (ground.height - 0.5) * 0.3 - (1.0 - onRoad) * 0.14, 0.3, 0.9);
  float depth = smoothstep(0.004, 0.035, vRoad.w + (fine.r - 0.5) * 0.03 * step(0.0001, vRoad.w)) * step(ax, 16.0);
  roadWater = max(max(puddle, depth), roadSea);
  roadGloss = max(max(roadWater, film), rail * wet * 0.85);
  roadRough = ground.rough;
  colour *= (1.0 - film * 0.62) * mix(vec3(1.0), vec3(0.42, 0.4, 0.37), wet * (1.0 - onRoad));
  colour = mix(colour, colour * vec3(0.5, 0.58, 0.58), puddle);
  float deep = smoothstep(0.02, 0.14, vRoad.w) * step(ax, 16.0);
  colour = mix(colour, vec3(0.018, 0.028, 0.028), deep * 0.72);
  float lap = vRoad.w + (fine.r - 0.5) * 0.03 + 0.004 * sin(uTime * 1.6 + s * 0.7);
  float foam = smoothstep(0.012, 0.015, lap) * smoothstep(0.022, 0.016, lap) * step(0.0005, vRoad.w) * smoothstep(0.55, 0.72, grain.r + fine.g * 0.25);
  colour = mix(colour, vec3(0.34, 0.36, 0.35), foam * 0.2);
  roadLean *= 1.0 - roadWater;
  diffuseColor.rgb = colour;

  float calm = max(puddle * 0.12, depth * (0.35 + deep * 0.5));
  roadRipple = vec2(0.0);
  if (calm > 0.004) roadRipple = ripple(vec2(x, s), 5.5, 0.05) * calm * 0.075;
  if (uSharp * uRain * roadWater > 0.1 && vRoadWorld.y > -0.5) roadRipple += rainRings(at) * uRain * roadWater * 0.05;
  if (roadSea > 0.0) roadRipple += roadSea * seaRipple(at, length(cameraPosition - vRoadWorld));

  vec2 pool = lampPool(x, s);
  roadGlow = colour * vec3(1.0, 0.6, 0.26) * pool.x * (3.0 * quay + 3.4 * city * pool.y);
  if (tunnel > 0.5) {
    float side = step(0.0, x);
    vec2 below = smoothstep(5.0, 0.0, vec2(mod(s, CELL), CELL - mod(s, CELL))) * tubesBeside(s, side);
    roadGlow += (colour + 0.004) * (tunnelGlow(s, 0.12) + TUBE_LIGHT * 1.1 * (below.x + below.y) * smoothstep(5.5, 0.0, abs(ax - ${TUBES.x})));
    roadGlow += (colour + 0.004) * lampOn(vec2(s, ${LAMP_HEIGHT} + 0.5 + max(0.0, 9.2 - ax)), side);
    if (hasHole(s)) {
      vec2 sunlit = vec2(x - sin(floor(s / ${GAP_SPACING}.0) * 2.4) * 3.9, (mod(s, ${GAP_SPACING}.0) - ${GAP_SPACING / 2}.0) * 0.62);
      roadGlow += (colour + 0.01) * vec3(0.95, 1.0, 1.0) * smoothstep(4.6, 1.2, length(sunlit) + (broad.r - 0.5) * 2.0) * 5.5;
    }
  }
}`;

// What the mirror pass has seen, drawn out towards the horizon the rougher the water film is.
const REFLECT = `
{
  vec3 toEye = normalize(cameraPosition - vRoadWorld);
  vec3 waveNormal = normalize(vec3(roadRipple.x, 1.0, roadRipple.y));
  float facing = 1.0 - clamp(dot(toEye, waveNormal), 0.0, 1.0);
  float fresnel = 0.05 + 0.95 * pow(facing, 3.8);
  vec3 reflected = vec3(0.0);
  #ifdef USE_FOG
    reflected = fogColor;
  #endif
  if (uHasReflection > 0.5) {
    vec4 projected = uReflectionMatrix * vec4(vRoadWorld, 1.0);
    vec2 uv = projected.xy / projected.w + roadRipple * vec2(0.35, 0.9) + roadLean * vec2(0.05, -0.08) * (1.0 - roadWater);
    float blur = mix(4.0, 0.0, smoothstep(0.25, 0.95, roadGloss));
    reflected = textureLod(uReflection, uv, blur * 0.75).rgb;
    if (roadWater < 0.95) {
      float reach = (0.02 + blur * 0.022) * (1.0 - roadWater);
      reflected = reflected * 0.44 + textureLod(uReflection, uv + vec2(0.0, reach), blur).rgb * 0.33 + textureLod(uReflection, uv + vec2(0.0, reach * 2.6), blur + 1.0).rgb * 0.23;
    }
  }
  // Water on asphalt stays dark: bright sky is compressed so it never bleaches the road, while neon keeps its colour.
  float glare = max(reflected.r, max(reflected.g, reflected.b));
  float sky = glare / (1.0 + glare * 0.6);
  reflected *= mix(sky / max(glare, 0.001), 0.85, roadSea);
  float mirror = min(fresnel, 0.78) * smoothstep(0.1, 1.0, roadGloss);
  outgoingLight = outgoingLight * (1.0 - mirror) + reflected * mirror * mix(1.0, 0.7, roadSea);
  outgoingLight += roadGlow;
}`;

// Stones and paint throw the flat light of the car's lamps back to it, much more than a smooth surface would. Around the
// beam some of it spills over a wide angle.
const HEADLIGHTS = `
#if NUM_SPOT_LIGHTS > 0
  IncidentLight lamps;
  SpotLight beam = spotLights[0];
  getSpotLightInfo(beam, geometryPosition, lamps);
  float away = distance(beam.position, geometryPosition);
  float spill = smoothstep(0.2, 0.92, dot((beam.position - geometryPosition) / away, beam.direction));
  lamps.color += beam.color * getDistanceAttenuation(max(away, 7.0), beam.distance, beam.decay) * spill * spill * 0.22;
  reflectedLight.directDiffuse += lamps.color * BRDF_Lambert(material.diffuseColor) * mix(0.3, 1.3, step(vRoad.z, -2.0)) * (1.0 - roadWater);
#endif`;

/** `loose` holds the shader parts for plates that have come out of the road, see src/hazards/groundShader.js. */
const roadShader = (shader, loose) => {
  useCheapReflections(shader, 0);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec4 vRoad;\nvarying vec3 vRoadWorld;\n${loose ? loose.vertexPars : 'attribute vec4 aRoad;'}`)
    .replace('#include <beginnormal_vertex>', loose ? loose.normal : '#include <beginnormal_vertex>')
    .replace('#include <begin_vertex>', loose ? loose.place : '#include <begin_vertex>\nvRoad = aRoad;\nvRoadWorld = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${PARS}\n${loose ? loose.fragmentPars : GROUND_PARS}`)
    .replace('#include <map_fragment>', loose ? loose.paint(SURFACE) : `if (isGone(vRoad.x, vRoad.y)) discard;\n${SURFACE}\n${POURING}`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roadRough, 0.2, roadGloss), 0.3, roadSea);')
    .replace(
      '#include <normal_fragment_maps>',
      'normal = normalize(normal + mat3(viewMatrix) * vec3(roadRipple.x + roadLean.x, 0.0, roadRipple.y - roadLean.y));',
    )
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.directSpecular *= mix(0.25, 0.4, step(abs(vRoad.x), 7.66));\nif (vRoad.z < -2.0) reflectedLight.indirectDiffuse *= ownAmbient(vRoad.y);\n${HEADLIGHTS}`)
    .replace('#include <opaque_fragment>', `${REFLECT}\n#include <opaque_fragment>`);
};

export const createRoadMaterial = (uniforms, loose) =>
  patchMaterial(new THREE.MeshStandardMaterial({ envMapIntensity: 0.9, flatShading: Boolean(loose) }), loose ? 'loosePlates' : 'road', uniforms, (shader) => roadShader(shader, loose));
