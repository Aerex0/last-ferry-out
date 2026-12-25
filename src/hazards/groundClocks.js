import { PATTERN } from './groundPlates.js';
import { LANES, NEVER, SCATTER, STRETCHES } from './groundShader.js';

const { length } = PATTERN;
const FIELDS = 4;

export const stretchAt = (s) => Math.floor(s / length);
const slotOf = (stretch) => ((stretch % STRETCHES) + STRETCHES) % STRETCHES;

/** Keeps the time at which each stretch of ground gives way, in the layout that the shaders read. */
export function createGroundClocks() {
  const values = new Float32Array(STRETCHES * LANES.length * FIELDS);
  const placeOf = (stretch, lane) => (slotOf(stretch) * LANES.length + LANES.indexOf(lane)) * FIELDS;
  const holds = (stretch, lane) => values[placeOf(stretch, lane) + 3] === stretch;

  const clear = () => {
    for (let i = 0; i < values.length; i += FIELDS) values.set([NEVER, 0, 0, NEVER], i);
  };
  clear();

  return {
    values,
    clear,
    isBreaking: holds,

    /**
     * A break that has just reached s runs through the rest of its stretch at `speed` metres per second, backwards if that
     * is negative. A stretch breaks only once.
     */
    enter(lane, s, stretch, speed, violence) {
      if (holds(stretch, lane)) return;
      values.set([(s - stretch * length) / speed, 1 / speed, violence, stretch], placeOf(stretch, lane));
    },

    advance(dt) {
      for (let i = 0; i < values.length; i += FIELDS) if (values[i + 3] !== NEVER) values[i] += dt;
    },

    /** Seconds since a plate has come loose, like looseFor in the shader; below zero it is still in its place. */
    ageOf(stretch, lane, { s, number }) {
      if (!holds(stretch, lane)) return NEVER;
      const at = placeOf(stretch, lane);
      return values[at] - s * values[at + 1] - ((number * 0.618) % 1) * SCATTER;
    },
  };
}

/** A break that runs along one lane, forwards or backwards. Its speed changes only where it enters a new stretch. */
export function createFront(clocks, lane) {
  const front = { s: 0, speed: 0, isRunning: false };

  const enter = (speed, violence) => {
    front.speed = speed;
    // Running backwards from the border between two stretches, it enters the one behind.
    clocks.enter(lane, front.s, speed < 0 ? Math.ceil(front.s / length) - 1 : stretchAt(front.s), speed, violence);
  };

  return Object.assign(front, {
    start(s, speed, violence) {
      front.s = s;
      front.isRunning = true;
      enter(speed, violence);
    },
    /** `speedAhead` counts from the next stretch on. */
    advance(metres, speedAhead, violence) {
      const before = stretchAt(front.s);
      front.s += metres;
      if (stretchAt(front.s) !== before) enter(speedAhead, violence);
    },
    stop() {
      front.isRunning = false;
    },
  });
}
