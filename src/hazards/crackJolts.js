import { CAR } from '../config.js';
import { lerp } from '../core/math.js';
import { PATTERN, plateAt } from './groundPlates.js';

/** Tells the camera and the suspension when the car rolls from one loose block in the lanes onto the next; only for show. */
export function createCrackJolts(events, { clocks, plates }) {
  let last = 0;

  return ({ s, x, speed, grounded }) => {
    const plate = plateAt(plates.road, x, s);
    const stretch = Math.round((s - plate.s) / PATTERN.length);
    const isOpen = grounded && clocks.ageOf(stretch, 'cracks', plate) > 0;
    const block = isOpen ? plate.block.number : 0;
    if (block && last && block !== last) {
      events.emit('jolt', { strength: Math.min(1, speed / CAR.cruiseSpeed) * lerp(0.3, 1, Math.random()), side: Math.sign(plate.block.x - x) || 1 });
    }
    last = block;
  };
}
