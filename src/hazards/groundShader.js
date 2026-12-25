import { PART } from './groundGeometry.js';
import { INNER_EDGE, PATTERN } from './groundPlates.js';

/** The ground is looked after in stretches as long as the pattern of plates, each with one clock for every lane. */
export const LANES = ['left', 'road', 'right', 'cracks'];
export const STRETCHES = 16;
/** Seconds by which plates that lie side by side come loose apart from each other. */
export const SCATTER = 0.24;
export const NEVER = -1000;
/** The share of the blocks in the lanes that stay whole where the others crack. */
const WHOLE = 0.2;
/** Nothing beyond this many metres from the middle of the road sinks. */
export const OUTER_EDGE = 12.4;

/**
 * GLSL: when the ground gives way, for every material that has the uniforms of createBrokenGround. A clock holds the
 * seconds since the break entered its stretch, the seconds it takes for a metre, how violent it is, and the number of the
 * stretch.
 */
export const SUNK_PARS = `
uniform vec4 uGround[${STRETCHES * LANES.length}];
const float STRETCH = ${PATTERN.length}.0;

vec4 groundClock(float s, int lane) {
  float stretch = floor(s / STRETCH);
  vec4 clock = uGround[int(mod(stretch, ${STRETCHES}.0)) * ${LANES.length} + lane];
  return clock.w == stretch ? clock : vec4(${NEVER}.0, 0.0, 0.0, 0.0);
}
int laneAt(float x) { return x < -${INNER_EDGE} ? 0 : x > ${INNER_EDGE} ? 2 : 1; }
// Seconds since a plate has come loose; below zero it is still in its place.
float looseFor(vec4 clock, float middle, float number) {
  return clock.x - middle * clock.y - fract(number * 0.618) * ${SCATTER};
}
// How far the ground has sunk at a place beside the road, in metres.
float groundSunk(float s, float x) {
  if (abs(x) < ${INNER_EDGE} || abs(x) > ${OUTER_EDGE}) return 0.0;
  vec4 clock = groundClock(s, laneAt(x));
  float t = max(0.0, looseFor(clock, mod(s, STRETCH), 0.0) - ${SCATTER});
  return min(4.9 * t * t, 1.2);
}`;

/** GLSL: which plates of the ground have come loose. */
export const GROUND_PARS = `${SUNK_PARS}
uniform sampler2D uPlates;
// Beyond this place along the road the cracks in the lanes are too fine to be seen.
uniform float uCracksTo;
// A number for every block in the lanes, different in every stretch, so that no two of them crack alike.
float luckOf(float block, float stretch) { return block + 5.0 * mod(stretch, 97.0); }
// The same for the plates in the lanes, of which some blocks stay whole.
float crackedFor(vec4 clock, float middle, float number, float luck) {
  return fract(luck * 0.7139) < ${WHOLE} ? -1.0 : looseFor(clock, middle, number);
}
bool isGone(float x, float s) {
  if (abs(x) > ${PATTERN.half}) return false;
  vec2 at = fract(vec2(x / ${2 * PATTERN.half} + 0.5, s / STRETCH));
  vec4 plate = texelFetch(uPlates, ivec2(at * vec2(textureSize(uPlates, 0))), 0) * 255.0;
  if (plate.a < 1.0) return false;
  float middle = (plate.g + 0.5) / 255.0;
  // A plate across the border of two stretches goes with the one that holds its middle.
  float home = s + (fract(middle - at.y + 0.5) - 0.5) * STRETCH;
  int lane = laneAt(x);
  if (looseFor(groundClock(home, lane), middle * STRETCH, plate.r) > 0.0) return true;
  if (lane != 1 || home > uCracksTo) return false;
  float beyond = plate.a > 254.5 ? 0.0 : plate.a > 253.5 ? 1.0 : -1.0;
  return crackedFor(groundClock(home, 3), middle * STRETCH, plate.r, luckOf(plate.b, floor(home / STRETCH) + beyond)) > 0.0;
}`;

/** GLSL: puts something that belongs to a stretch of the road into the world. */
export const STRETCH_PARS = `
// Where the stretch begins: x, z, its heading, and how far the road turns up to its end.
attribute vec4 aStretch;
// The same place along the road, and the lane.
attribute vec2 aHome;
// The road turns evenly over so short a way.
vec3 alongRoad(vec3 place, float middle, out float heading) {
  float turned = aStretch.w * middle / STRETCH;
  heading = aStretch.z + turned;
  float chord = aStretch.z + turned * 0.5;
  vec2 centre = aStretch.xy - vec2(sin(chord), cos(chord)) * middle;
  vec2 arm = vec2(place.x, place.z + middle);
  return vec3(centre.x + cos(heading) * arm.x + sin(heading) * arm.y, place.y, centre.y - sin(heading) * arm.x + cos(heading) * arm.y);
}`;

/** vPlate: the cut, see PART, how much light gets there, how much water runs over it (2 in a pool), and the height before anything moved. */
const PLATE_VARYINGS = 'varying vec4 vPlate;\nvarying vec3 vPlateUp;';

/** Moves the corners of the ground. Plates leap or stand up on an edge and fall into the hole; in lanes that only crack they settle a little. */
const PLATE_VERTEX = `
// The surface of the road and how deep it is flooded at the beginning and at the end of the stretch, see roadMaterial.js.
attribute vec4 aLook;
attribute vec4 aPlate;
attribute vec4 aMove;
attribute vec2 aCut;
attribute vec3 aBlock;
${PLATE_VARYINGS}
vec3 plateFacing;
vec2 plateLook;

// Seconds since the ground is open here; on the border of two stretches the one that broke first counts, so that no gap is left.
float openFor(float s, int lane) {
  vec2 sides = s + vec2(-0.01, 0.01);
  return max(looseFor(groundClock(sides.x, lane), mod(sides.x, STRETCH), 0.0), looseFor(groundClock(sides.y, lane), mod(sides.y, STRETCH), 0.0));
}
vec3 turnAbout(vec3 axis, float angle, vec3 arm) {
  return arm * cos(angle) + cross(axis, arm) * sin(angle) + axis * dot(axis, arm) * (1.0 - cos(angle));
}
// How far a loose plate has come up and how far it has turned after this many seconds.
vec2 leaping(float age, float violence) {
  float leap = aMove.x * violence;
  float flight = (leap + sqrt(leap * leap - 19.6 * min(aMove.y, 0.0))) / 9.8;
  float t = min(age, flight);
  float since = age - t;
  float up = leap * t - 4.9 * t * t + max(aMove.y, 0.0) * t / max(flight, 0.01);
  return vec2(up, aMove.z * (1.0 - exp(-3.6 * t)) + 0.05 * exp(-7.0 * since) * sin(since * 26.0));
}
vec2 rearing(float age, float violence) {
  float risen = 1.0 - pow(1.0 - min(age / 0.55, 1.0), 2.4);
  float slid = max(0.0, age - 0.62 - fract(aPlate.z * 0.37) * 0.45);
  return vec2(-min(3.4 * slid * slid, -aMove.y), aMove.z * mix(0.45, 1.0, violence) * risen + 0.18 * min(slid, 1.0));
}
// Where the lanes only crack, whole blocks jolt, sink a little and lean, and near a hole beside the road they slide towards it.
vec3 settled(vec3 place, vec3 middle, float age, float torn, float luck) {
  vec3 heart = vec3(aBlock.x, 0.0, -aBlock.y);
  float own = fract(luck * 0.377);
  float open = min(1.0, age * 4.0);
  float jolt = exp(-5.0 * age) * sin(min(age * 12.0, 9.42));
  float edge = smoothstep(2.0, 6.5, abs(aBlock.x)) * torn;
  float towards = luck * 2.4;
  vec3 axis = normalize(vec3(cos(towards) * (1.0 - edge), 0.0, sin(towards) * (1.0 - edge) - sign(aBlock.x) * edge));
  float lean = (0.003 + 0.009 * fract(luck * 0.729) + 0.012 * edge) * open + 0.02 * jolt;
  float low = 0.005 + 0.075 * own * own * own + 0.03 * edge;
  place = middle + (place - middle) * vec2(1.0 - 0.004 * fract(aPlate.z * 0.533) * open, 1.0).xyx;
  vec3 arm = turnAbout(axis, lean, (place - heart) * vec2(1.0 - (0.007 + 0.008 * fract(luck * 0.533)) * open, 1.0).xyx);
  vPlateUp = turnAbout(axis, lean, vPlateUp);
  return heart + arm + vec3(sign(aBlock.x) * edge * 0.13 * open, (0.05 + 0.12 * own) * jolt - low * open - lean * 2.6, 0.0);
}
vec3 platePlace() {
  float s = aHome.x + 1.0;
  int lane = int(aHome.y);
  vec4 clock = groundClock(s, lane);
  float age = looseFor(clock, aPlate.y, aPlate.z);
  float luck = luckOf(aBlock.z, floor((s + aBlock.y - 1.0) / STRETCH));
  float cracked = lane == 1 ? crackedFor(groundClock(s, 3), aPlate.y, aPlate.z, luck) : -1.0;
  vec3 place = position;
  float shade = 1.0;
  float pour = 0.0;
  plateLook = mix(aLook.xy, aLook.zw, clamp(-position.z / STRETCH, 0.0, 1.0));
  plateFacing = normal;
  vPlateUp = vec3(0.0, 1.0, 0.0);
  if (aPlate.w < 0.5) {
    float open = openFor(aHome.x - position.z, lane);
    bool isFloor = aPlate.z == 0.0 && aCut.y == 0.0 && aCut.x < ${PART.steel - 0.5};
    if (plateLook.y > 0.03) pour = isFloor ? 2.0 : smoothstep(0.1, 0.8, open);
    if (isFloor && lane == 1 && open < 0.0) {
      // Between plates that have only cracked lies gravel, not a hole.
      place.y = -0.17 - 0.04 * fract(aCut.x * 7.0);
      shade = 0.4;
    } else if (isFloor && pour > 0.0) {
      // A flood fills the hole little by little.
      place.y = max(place.y, mix(-2.2, -0.8, clamp(open * 0.35, 0.0, 1.0)));
    }
    // The side of the road goes together with the road.
    if (aCut.y < 0.0 && looseFor(groundClock(s, 1), -position.z, 0.0) > 0.0) place.y = -60.0;
  } else if (max(age, cracked) <= 0.0) {
    // As long as it is whole, the ground is drawn by the road, and its plates only show their sides to a hole beside them.
    if (aCut.x < 0.0) return vec3(0.0, -60.0, 0.0);
    place.y -= 0.004;
  } else if (age <= 0.0) {
    float torn = smoothstep(0.0, 0.8, looseFor(groundClock(s, aBlock.x < 0.0 ? 0 : 2), aPlate.y, aPlate.z));
    place = settled(place, vec3(aPlate.x, 0.0, -aPlate.y), cracked, torn, luck);
  } else {
    vec2 moved = aCut.y > 0.0 ? rearing(age, clock.z) : leaping(age, clock.z);
    vec3 middle = vec3(aPlate.x, 0.0, -aPlate.y);
    vec3 rising = vec3(cos(aMove.w), 0.0, -sin(aMove.w));
    vec3 axis = vec3(-rising.z, 0.0, rising.x);
    place = middle + turnAbout(axis, moved.y, (place - middle) * vec3(0.985, 1.0, 0.985));
    place += rising * aCut.y * (cos(moved.y) - 1.0) + vec3(0.0, moved.x + aCut.y * sin(moved.y), 0.0);
    if (lane != 1) place.x = lane == 0 ? min(place.x, -${INNER_EDGE}) : max(place.x, ${INNER_EDGE});
    plateLook.y = 0.0;
    plateFacing = turnAbout(axis, moved.y, normal);
    vPlateUp = turnAbout(axis, moved.y, vPlateUp);
  }
  vPlate = vec4(aCut.x, shade * exp(1.15 * min(0.0, place.y)), pour, position.y);
  // Sand slides off a slab that stands up.
  if (plateLook.x > 0.0) plateLook.x *= smoothstep(0.86, 0.99, vPlateUp.y);
  float heading;
  place = alongRoad(place, aPlate.w > 0.5 ? aPlate.y : -position.z, heading);
  mat3 turn = mat3(cos(heading), 0.0, -sin(heading), 0.0, 1.0, 0.0, sin(heading), 0.0, cos(heading));
  plateFacing = turn * plateFacing;
  vPlateUp = turn * vPlateUp;
  return place;
}`;

/** Where the edge of a plate has crumbled lies bare stone, and water runs off a slab that stands up. */
const PLATE_RIM = `
float holds = smoothstep(0.93, 0.998, vPlateUp.y);
roadRough = mix(roadRough, 0.42, uWetness * (1.0 - holds));
if (vPlate.x > -0.12) {
  float crumb = texture2D(uNoise, vRoad.xy / 0.9).g * 0.6 + texture2D(uNoise, vRoad.yx / 0.31).r * 0.4;
  float rim = 0.02 + 0.07 * smoothstep(0.35, 0.7, crumb);
  float bare = smoothstep(rim, rim * 0.6, -vPlate.x) * smoothstep(0.16, 0.05, fwidth(vRoad.y));
  float paving = step(${INNER_EDGE}, abs(vRoad.x));
  Surface stones = surfacePhoto(RUBBLE, vRoad.xy * 1.9);
  diffuseColor.rgb = mix(diffuseColor.rgb, stones.colour * stones.shade * mix(0.4, 0.8, paving) * mix(1.0, 0.55, uWetness), bare);
  roadLean = mix(roadLean, stones.slope, bare);
  roadRough = mix(roadRough, 0.9, bare);
  holds *= 1.0 - bare;
}
roadGloss *= holds;
roadWater *= holds;`;

/** Everything that was not the surface of the road before: layers of paving or tar, concrete, stones and earth, and what lay in them. */
const PLATE_CUT = `
{
  float x = vRoad.x;
  float s = vRoad.y;
  float cut = vPlate.x;
  float pour = vPlate.z;
  roadLean = roadRipple = vec2(0.0);
  roadGloss = roadWater = roadSea = 0.0;
  roadGlow = vec3(0.0);
  roadRough = 0.92;
  if (pour > 1.5) {
    float churned = texture2D(uNoise, vec2(x, s) / 2.9 + uTime * vec2(0.03, 0.05)).r * 0.6 + texture2D(uNoise, vec2(s, x) / 0.9 - uTime * vec2(0.07, 0.04)).g * 0.4;
    float foam = smoothstep(0.5, 0.68, churned);
    diffuseColor.rgb = mix(vec3(0.012, 0.018, 0.018), vec3(0.3, 0.32, 0.31), foam);
    roadRough = 0.3 + 0.5 * foam;
    roadGloss = roadWater = 1.0 - foam;
    roadRipple = ripple(vec2(x, s), 2.6, 0.09) * 0.12;
  } else if (cut > ${PART.steel - 0.5}) {
    float worn = texture2D(uNoise, vec2(s, x * 3.0) / 1.9).r * 0.6 + texture2D(uNoise, vec2(s, x * 3.0) / 0.4).g * 0.4;
    vec3 rusty = vec3(0.09, 0.047, 0.03) * (0.4 + worn);
    vec3 painted = mix(vec3(0.055, 0.075, 0.08), rusty, smoothstep(0.42, 0.62, worn));
    diffuseColor.rgb = cut < ${PART.pipe - 0.5} ? rusty : cut < ${PART.cable - 0.5} ? painted : vec3(0.012);
    roadRough = 0.6;
  } else {
    vec3 from = vec3(x, vPlate.w, s);
    bool isEarth = cut > ${PART.earth - 0.5};
    bool lies = isEarth || abs(normalize(cross(dFdx(from), dFdy(from))).y) > 0.75;
    float along = 0.75 * (fwidth(x + s) > fwidth(x - s) ? x + s : x - s);
    vec2 at = lies ? vRoad.xy : vec2(along, vPlate.w);
    vec2 clods = texture2D(uNoise, at / vec2(1.3, 0.9)).rg - 0.5;
    float deep = isEarth ? 1.0 : cut + clods.x * 0.09 + clods.y * 0.05;
    Surface stones = surfacePhoto(RUBBLE, at * 1.7);
    vec3 colour = vec3(0.0);
    roadLean = stones.slope;
    if (deep < 0.32) {
      vec3 solid = surfacePhoto(CONCRETE_CRACKED, at * 0.9).colour;
      vec3 crust = abs(x) > ${INNER_EDGE - 0.02} ? solid * 0.7 : stones.colour * 0.2;
      vec3 base = mix(solid, stones.colour, 0.45) * mix(0.55, 1.1, stones.height);
      colour = mix(crust, base, smoothstep(0.06, 0.085, deep)) * (1.0 - 0.5 * smoothstep(0.03, 0.0, abs(deep - 0.075)));
    }
    if (deep > 0.18) {
      Surface soil = surfacePhoto(EARTH, at * 1.1);
      vec3 earth = mix(soil.colour * vec3(1.55, 1.25, 1.0), stones.colour * vec3(0.6, 0.5, 0.4), smoothstep(0.5, 0.8, stones.height + clods.y * 0.6));
      colour = mix(colour, earth, smoothstep(0.2, 0.3, deep));
      roadLean = soil.slope;
    }
    diffuseColor.rgb = colour * mix(0.5, 1.0, stones.shade) * mix(1.0, 0.72, uWetness);
    // Little light gets under a slab but what the street throws back.
    if (isEarth) diffuseColor.rgb *= mix(0.9, 1.7, smoothstep(-0.25, 0.25, texture2D(uNoise, at / 4.3).b - 0.5 + clods.y * 0.4));
    if (pour > 0.0) {
      float strands = texture2D(uNoise, vec2(along / 1.7, vPlate.w * 0.4 + uTime * 0.8)).r * 0.55 + texture2D(uNoise, vec2(along / 0.5, vPlate.w * 0.7 + uTime * 1.5)).g * 0.45;
      float running = pour * smoothstep(0.4, 0.6, strands);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.44, 0.44), running * 0.85);
      roadRough = mix(roadRough, 0.3, pour);
    }
  }
}`;

/** On flooded ground: how much of the water at this place is foam because it runs into a hole beside the road. */
export const POURING = `
if (vRoad.w > 0.03 && abs(vRoad.x) < 15.0) {
  vec4 clock = groundClock(vRoad.y, vRoad.x < 0.0 ? 0 : 2);
  float since = looseFor(clock, mod(vRoad.y, STRETCH), 0.0);
  if (since > 0.0) {
    float ax = abs(vRoad.x);
    bool isRoad = ax < ${INNER_EDGE};
    float near = isRoad ? smoothstep(2.6, 0.0, ${INNER_EDGE} - ax) : smoothstep(15.0, 11.8, ax);
    float towards = isRoad ? ax : -ax;
    float strands = texture2D(uNoise, vec2(vRoad.y / 1.7, towards / 6.0 - uTime * 0.35)).r * 0.6 + texture2D(uNoise, vec2(vRoad.y / 0.6, towards / 2.6 - uTime * 0.8)).g * 0.4;
    float foam = near * smoothstep(0.62 - 0.22 * near, 0.72, strands) * min(since * 2.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.44, 0.44), foam * 0.8);
    roadGloss *= 1.0 - foam;
    roadWater *= 1.0 - foam;
  }
}`;

/** The shader parts that turn the material of the road into that of its loose plates, see roadMaterial.js. */
export const LOOSE_PLATES = {
  vertexPars: `${GROUND_PARS}${STRETCH_PARS}${PLATE_VERTEX}`,
  normal: 'vec3 platePosition = platePlace();\nvec3 objectNormal = plateFacing;',
  place: 'vec3 transformed = platePosition;\nvRoad = vec4(position.x, aHome.x - position.z, plateLook);\nvRoadWorld = platePosition;',
  fragmentPars: PLATE_VARYINGS,
  /** `surface` is the code that paints the unbroken road. */
  paint: (surface) => `
    if (vPlate.x < 0.0) {
      ${surface}
      ${PLATE_RIM}
    } else ${PLATE_CUT}
    diffuseColor.rgb *= vPlate.y;
    roadGloss *= vPlate.y;
    // The mirror image breaks where blocks lean, but not if water stands on them.
    vec3 leaning = mat3(viewMatrix) * (vPlateUp - vec3(0.0, 1.0, 0.0)) * smoothstep(0.05, 0.01, vRoad.w);
    roadRipple += vec2(leaning.x, -leaning.z);`,
};
