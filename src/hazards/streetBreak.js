import { createFront, stretchAt } from './groundClocks.js';
import { PATTERN } from './groundPlates.js';

/** The street gives way this far in front of the collapse, but only in stretches that end behind the camera, this far behind the car; slowest in m/s. */
const STREET = { lanes: ['left', 'road', 'right'], ahead: 24, behindCar: 11, slowest: 18, jump: 60, violence: 0.85 };

/** Lets the whole width of the street give way in front of the collapse. */
export function createStreetBreak(clocks) {
  const fronts = STREET.lanes.map((lane) => createFront(clocks, lane));

  return {
    update({ s, speed }, waveS) {
      const lastBorder = stretchAt(s - STREET.behindCar) * PATTERN.length;
      const target = Math.min(waveS + STREET.ahead, lastBorder - 0.01);
      const pace = Math.max(speed, STREET.slowest);
      for (const front of fronts) {
        const metres = target - front.s;
        if (!front.isRunning || Math.abs(metres) > STREET.jump) front.start(target, pace, STREET.violence);
        else if (metres > 0) front.advance(metres, pace, STREET.violence);
      }
    },

    reset() {
      for (const front of fronts) front.stop();
    },
  };
}
