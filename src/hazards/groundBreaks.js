import { clamp, lerp } from '../core/math.js';
import { burstBetween } from '../world/buildings/burstPlan.js';
import { nearestOccurrence } from '../world/landmarks/landmarkPlan.js';
import { MOMENTS } from '../world/moments/momentPlan.js';
import { pastArrival } from '../world/route.js';
import { createFront, stretchAt } from './groundClocks.js';
import { PATTERN } from './groundPlates.js';

const { length } = PATTERN;
const SIDES = { left: -1, right: 1 };
/** Nothing gives way before this many metres of a run. */
const FIRST = 130;
const PLAN = {
  /** Seconds of calm between two breaks, with the collapse far away and right behind. */
  pause: [[2.6, 5], [1.4, 2.8]],
  /** Where the ground tears open, in metres ahead of the car, and how far the tear runs on from there. */
  opens: [66, 96],
  runs: [100, 220],
  /** The share of breaks that start beside the car and overtake it instead, and of those that take both sides. */
  overtakes: 0.35,
  bothSides: 0.4,
};
/** In m/s: how much faster than the car a front may be to keep its distance, how slow it gets, and how fast it comes towards the car. */
const PACE = { eager: 1.1, faster: 48, slowest: 26, back: 46 };
/** Cracks run through the lanes this many metres ahead of the tear beside them. */
const CRACKS_AHEAD = 24;
/** A front ends this far behind the car, or ahead of it. */
const BEHIND = 14;
const FURTHEST = 140;
/** Metres around a bursting building or a great moment that stay whole, so that each of them stands for itself. */
const CLEAR = { burst: [-34, 44], moment: [-60, 150] };
/** Bursts, by where they are planned, that are meant to come together with the ground on both sides. */
const GREAT = [1171, 4591];

const between = ([from, to], random) => lerp(from, to, random());

function isTaken(from, to, side) {
  const burst = burstBetween(from - CLEAR.burst[1], to - CLEAR.burst[0], side);
  if (burst && !GREAT.some((at) => nearestOccurrence(at, burst.s) === burst.s)) return true;
  return MOMENTS.some(({ at }) => {
    const moment = nearestOccurrence(at, from);
    return from < moment + CLEAR.moment[1] && to > moment + CLEAR.moment[0];
  });
}

/** A tear that opens somewhere and runs away from there, forwards and, if it opened ahead of the car, towards it. */
function createTear(clocks, lane, lead) {
  const ahead = createFront(clocks, lane);
  const back = createFront(clocks, lane);
  const tear = { lane, side: SIDES[lane] ?? 0, fronts: [ahead, back], to: 0, distance: 0 };

  const pace = (player) => clamp(player.speed + (tear.distance - (ahead.s - player.s)) * PACE.eager, PACE.slowest, player.speed + PACE.faster);

  return Object.assign(tear, {
    open(player, { from, to, distance, opensAhead }, violence) {
      tear.to = to + lead;
      tear.distance = distance + lead;
      ahead.start(from, pace(player), violence);
      if (opensAhead) back.start(from - 0.01, -PACE.back, violence);
    },
    advance(dt, player, violence) {
      if (ahead.isRunning) ahead.advance(ahead.speed * dt, pace(player), violence);
      if (back.isRunning) back.advance(back.speed * dt, -PACE.back, violence);
      if (ahead.s > tear.to || ahead.s > player.s + FURTHEST) ahead.stop();
      if (back.s < player.s - BEHIND) back.stop();
    },
    stop() {
      ahead.stop();
      back.stop();
    },
  });
}

/**
 * Lets the ground give way beside the car every few seconds, one side after the other or both, while cracks race through
 * the lanes. Every break is an event with calm before and after it.
 */
export function createGroundBreaks(clocks, random = () => Math.random()) {
  const tears = [createTear(clocks, 'left', 0), createTear(clocks, 'right', 0), createTear(clocks, 'cracks', CRACKS_AHEAD)];
  const [left, right, cracks] = tears;
  let wait = 0;

  const isRunning = () => tears.some(({ fronts }) => fronts.some((front) => front.isRunning));

  const chooseSides = (from, to) => {
    const free = [left, right].filter(({ side }) => !isTaken(from, to, side));
    if (free.length < 2 || random() < PLAN.bothSides) return free;
    return [free[random() < 0.5 ? 0 : 1]];
  };

  const open = (player) => {
    const opensAhead = random() > PLAN.overtakes;
    const distance = between(PLAN.opens, random);
    const from = (stretchAt(player.s + (opensAhead ? distance : 0)) + 1) * length;
    const to = from + between(PLAN.runs, random);
    if ([from, to].some((s) => pastArrival(s) !== s)) return;
    const sides = chooseSides(opensAhead ? player.s : from, to);
    if (!sides.length) return;
    const event = { from, to, distance, opensAhead };
    const violence = lerp(0.75, 1, random());
    for (const tear of [...sides, cracks]) tear.open(player, event, violence);
  };

  return {
    tears,

    update(dt, player, proximity) {
      if (isRunning()) {
        for (const tear of tears) tear.advance(dt, player, 1);
        if (!isRunning()) wait = lerp(between(PLAN.pause[0], random), between(PLAN.pause[1], random), proximity);
        return;
      }
      wait -= dt;
      if (wait <= 0 && player.s > FIRST) open(player);
    },

    reset() {
      for (const tear of tears) tear.stop();
      wait = 0;
    },
  };
}
