import { ROAD } from '../../config.js';
import { clamp, lerp, smoothstep, valueNoise } from '../../core/math.js';
import { noise } from '../noise.js';
import { alongVault, SECTION, VAULT_LENGTH, vaultAt } from '../tunnelSection.js';
import { CUT } from './course.js';

const [[WALL], [, WALL_HEIGHT]] = [SECTION.at(-1), SECTION[1]];
/** How thick the lining is. */
export const LINING = 0.45;
/** Metres from the foot of a wall up the wall and along the vault to its middle. */
export const CROWN = WALL_HEIGHT + VAULT_LENGTH / 2;
/** Metres over which the vault breaks off at either end of the cut. */
const LIP = 9;
/** Where earth has slid over a wall onto the walkway: [metres into the tunnel, side, half the width]. */
const SLIDES = [[872, 1, 9], [917, -1, 11], [958, 1, 10]];
const TOE = ROAD.halfWidth + 0.1;
/** Height of the steep edge at the top of the slopes. */
const SCARP = 3.4;

/** How far the ground has slid here, from 0 to 1. */
export function slidAt(metres, side) {
  const wander = (noise(metres / 3.7, side * 5.3) - 0.5) * 3;
  return SLIDES.reduce((most, [at, on, half]) => (on === side ? Math.max(most, smoothstep(half, half * 0.35, Math.abs(metres - at) + wander)) : most), 0);
}

/** Concrete breaks off in blocks: its edge runs on for a while, then jumps. About one block per unit of `at`, from -1 to 1. */
function blocks(at, seed) {
  const warped = at + valueNoise(at * 0.45, seed + 1) * 0.8;
  const block = Math.floor(warped);
  return valueNoise(block + smoothstep(0.72, 1, warped - block), seed);
}

/** How far up the wall and vault on one side the lining still stands, in metres from its foot. */
export function reachAt(metres, side) {
  const fromEnd = Math.min(metres - CUT.from, CUT.to - metres);
  if (fromEnd <= 0) return CROWN;
  const ragged = blocks(metres / 2.1, side + 5) * 1.3 + blocks(metres / 0.9, side + 9) * 0.22 + (noise(metres / 0.6, side * 9.1) - 0.5) * 0.35;
  const standing = lerp(3.3, 7.4, noise(metres / 8 + side * 31, 2.2));
  const lip = lerp(CROWN, standing, smoothstep(0, LIP + side * 1.5, fromEnd)) + ragged * smoothstep(0, 1.5, fromEnd);
  return clamp(lerp(lip, 1 + ragged * 0.3, slidAt(metres, side)), 0.5, CROWN);
}

/** A place on the inside of the lining, so many metres up from the foot of the wall: { x, y, outward }. */
export function liningAt(reach, side) {
  if (reach < WALL_HEIGHT) return { x: side * WALL, y: reach, outward: [side, 0] };
  const { x, y, outward } = alongVault(reach - WALL_HEIGHT);
  return { x: -side * x, y, outward: [-side * outward[0], outward[1]] };
}

/** Height of the hill before the ground gave way. */
export function surfaceAt(x, metres) {
  return 15.5 + Math.abs(x) * 0.13 + noise(x / 21 + 3.1, metres / 26) * 3.4 + (noise(x / 5.5, metres / 6.1) - 0.5) * 0.7 + 0.12 * Math.max(0, metres - CUT.to);
}

/** Broken ground: ribs of rock and gullies that run down it, shoulders, lumps, and ledges where the rock is laid bare. */
function crags(x, metres, height) {
  const ribs = 0.5 - Math.abs(2 * noise(metres / 7.5 + x / 31, x / 23 + 3) - 1);
  const shoulders = noise(x / 9 + 11, metres / 8) - 0.5;
  const lumps = noise(x / 2.6, metres / 2.9 + 7) - 0.5;
  const stones = noise(x / 1.1, metres / 1.2 + 19) - 0.5;
  const step = height / 2.6 - Math.floor(height / 2.6);
  const ledges = (smoothstep(0.3, 0.85, step) - step) * smoothstep(12, 8, height);
  return ribs * 2.6 + shoulders * 2.6 + lumps * 1.5 + stones * 0.7 + ledges * 2.2;
}

/** Whether there is ground at all: not where the road runs, except where earth has slid over the wall. */
export function hasGround(x, metres) {
  const away = Math.abs(x);
  if (metres < CUT.from || metres > CUT.to || away > WALL) return true;
  return away > TOE && slidAt(metres, Math.sign(x)) > 0.04;
}

/** The slope breaks off steeply right under the old surface. */
function tornOff(surface, scar) {
  const drop = surface - scar;
  if (drop <= 0) return surface;
  return drop < SCARP ? surface - SCARP * (drop / SCARP) ** 0.45 : scar;
}

/** Height of the ground above the road. */
export function groundAt(x, metres) {
  const side = Math.sign(x) || 1;
  const away = Math.abs(x) - WALL - LINING;
  const slope = lerp(1.05, 1.9, noise(metres / 12 + side * 40, 3.1));
  const behindWall = away < -0.01 ? -1.5 : 4.05 + away * slope;
  const run = Math.abs(x) - TOE;
  const slide = 0.12 + run * 0.7 + run * run * 0.016;
  const banks = lerp(behindWall, slide, slidAt(metres, side));
  const beyond = Math.max(CUT.from - metres, metres - CUT.to);
  const overVault = beyond < 0 ? -Infinity : vaultAt(Math.min(WALL, Math.abs(x))).y + LINING + beyond * 2.3;
  const scar = Math.max(banks, overVault);
  const settled = smoothstep(0, 2.5, beyond < 0 ? Math.max(away, run - 3) : beyond);
  return tornOff(surfaceAt(x, metres), scar + crags(x, metres, scar) * settled);
}

const isWhole = (x, metres) => surfaceAt(x, metres) - groundAt(x, metres) < 0.05;

/** Distance from the middle of the road at which the old surface begins on this side. */
export function brinkAt(metres, side) {
  for (let away = WALL + 1; away < 45; away += 0.25) if (isWhole(side * away, metres)) return away;
  return 45;
}

/** Metres into the tunnel at which the old surface begins beyond the far end of the cut. */
export function farBrinkAt(x) {
  for (let metres = CUT.to + 1; metres < CUT.to + 28; metres += 0.25) if (isWhole(x, metres)) return metres;
  return CUT.to + 28;
}
