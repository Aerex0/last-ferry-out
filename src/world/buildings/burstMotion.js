import { SUNK_PARS } from '../../hazards/groundShader.js';

/** Seconds of dust, breaking windows and a sagging wall before a front lets go. */
export const WARNING = 1.6;
/** The age of a front that nothing has shaken yet. */
export const UNTOUCHED = -1000;
export const SLOT_COUNT = 128;
const SLOT_LENGTH = 8;

const HALF_GRAVITY = 4.9;
/** Everything stays this close to the building line, which keeps it off the road. */
const ROOM = 7.8;
/** How much wider a piece lies once it has broken up on the ground. */
export const SPILL = 1.4;
/** Seconds between the lowest and the highest piece letting go, and between two at the same height. */
const CLIMB = 0.8;
const SCATTER = 0.35;
/** Falls of pieces that do not fall but stay hanging from one corner. */
export const HANGS = -1;

/** Every building in view has an age of its own: which one, by its place along the route and its side of the road. */
export const burstSlot = (s, side) => (Math.floor(Math.max(1, s) / SLOT_LENGTH) * 2 + (side > 0 ? 1 : 0)) % SLOT_COUNT;

const leavesAt = (high, own) => high * CLIMB + own * SCATTER;

/**
 * How one piece of a front comes down: when it leaves after the front gave way, how long it falls, and how far it is thrown towards the street.
 * `beyond`: metres from its middle back to the building line, `radius`: from its middle to its furthest corner,
 * `high`: from 0 at the foot of the wound to 1 at its top, `own`: its own number from 0 to 1.
 */
export function fallOf({ y, beyond, radius, high, own }) {
  const falls = Math.sqrt(Math.max(0, y - 0.2 - radius * 0.35) / HALF_GRAVITY);
  const thrown = (0.5 + 2.2 * high + 1.7 * own) * falls;
  return { leaves: leavesAt(high, own), falls, out: Math.max(0, Math.min(ROOM + beyond - radius * SPILL, thrown)) };
}

/** Pieces that hang on swing until their middle is nearly below the corner that holds them: `turn` in radians. */
export const hangOf = ({ turn, high, own }) => ({ leaves: leavesAt(high, own), falls: HANGS, out: turn });

/** The ages of all fronts, for shaders that also have FALL_PARS. */
export const BURST_PARS = `
uniform vec4 uBursts[${SLOT_COUNT / 4}];
// Seconds since the front of the building at this signed distance gave way, below zero while it holds.
float burstAge(float at) {
  int slot = int(mod(floor(abs(at) / ${SLOT_LENGTH}.0) * 2.0 + step(0.0, at), ${SLOT_COUNT}.0));
  return uBursts[slot >> 2][slot & 3];
}
float strainAt(float age) { return smoothstep(-${WARNING}, 0.0, age); }`;

/**
 * Moves the pieces of a front, see plug.js: it bulges and trembles, comes down from the bottom to the top, and big pieces shatter on the ground.
 * aPiece = middle of the piece, own number, negative for a roof. aDrop = leaves, falls, out, high of fallOf or hangOf.
 * aShard = middle of the shard within the piece, or the corner that a hanging piece is held by, and the shard's own number.
 */
export const PIECE_PARS = `
attribute vec4 aPiece;
attribute vec4 aDrop;
attribute vec4 aShard;
uniform float uTime;
${SUNK_PARS}
// How far the ground has given way since under the place where the piece came to rest. Pieces across the edge of the hole hang into it.
float sunkUnder() {
  vec3 rest = (instanceMatrix * vec4(aPiece.x - aDrop.z, 0.0, aPiece.z, 1.0)).xyz - vec3(aFall.x, 0.0, aFall.y);
  float side = sign(aFall.w);
  float s = abs(aFall.w) - dot(rest, vec3(sin(aFall.z), 0.0, cos(aFall.z)));
  float x = floor(aInfo.z / 4.0) + side * dot(rest, vec3(cos(aFall.z), 0.0, -sin(aFall.z)));
  return groundSunk(s, side * clamp(x, 8.0, 12.3)) * smoothstep(14.4, 12.4, x);
}
vec3 loosened(vec3 place, float age) {
  float own = abs(aPiece.w);
  float strain = strainAt(age) * strainAt(age);
  vec3 bulge = -strain * vec3(0.08 + 0.24 * sin(aDrop.w * 3.0) + 0.02 * sin(uTime * 53.0 + own * 40.0), 0.16 * (0.3 + own), 0.0);
  float since = max(0.0, age - aDrop.x);
  vBroken = step(0.001, since);
  if (aDrop.y < 0.0) {
    float swing = 1.0 - exp(-1.3 * since) * cos(4.6 * since);
    vec3 arm = place - aShard.xyz;
    arm.zy = turn(aDrop.z * swing) * arm.zy;
    arm.xy = turn(-0.35 * own * swing) * arm.xy;
    return aShard.xyz + arm + bulge * exp(-3.0 * since);
  }

  float t = min(since, aDrop.y);
  float done = t / max(aDrop.y, 0.01);
  vec3 middle = aPiece.xyz + bulge * (1.0 - done);
  middle += vec3(-aDrop.z * done, -${HALF_GRAVITY} * t * t, (fract(own * 7.0) - 0.5) * 1.4 * t);
  // Walls end up flat on their faces; pieces of a roof already lie.
  mat2 tipping = turn((aPiece.w < 0.0 ? 0.5 * (own - 0.5) : 1.05 + 0.8 * fract(own * 13.0)) * done * done);
  mat2 turning = turn((own - 0.5) * done);
  vec3 toShard = (aShard.xyz - aPiece.xyz) * (1.0 - 0.04 * strain * own);
  vec3 arm = (place - aShard.xyz) * (1.0 - 0.04 * strain * own);
  toShard.xy = tipping * toShard.xy;
  toShard.xz = turning * toShard.xz;
  arm.xy = tipping * arm.xy;
  arm.xz = turning * arm.xz;

  float shattered = 1.0 - exp(-6.0 * (since - t));
  float shard = aShard.w;
  toShard.xz *= 1.0 + ${(SPILL - 1).toFixed(2)} * shattered * shard;
  toShard.y = mix(toShard.y, 0.1 + 0.4 * shard - middle.y - sunkUnder(), shattered);
  arm.xy = turn((fract(shard * 5.0) - 0.5) * 1.3 * shattered) * arm.xy;
  arm.zy = turn((fract(shard * 11.0) - 0.5) * 0.9 * shattered) * arm.zy;
  return middle + toShard + arm;
}`;
