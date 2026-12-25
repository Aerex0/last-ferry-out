import { buildBus } from './busModel.js';
import { buildCar } from './carBody.js';
import { crashed, crushed, sagged } from './carDamage.js';
import { WINDOW } from './carFinishes.js';

const LEVELS = [0, 1, 2];
const { cracked, gone, burnt } = WINDOW;
/** Light of the lamps of a car left with its engine running. */
const LAMPS = 3.2;

/** What can have happened to a car, as buildCar takes it. Pairs stand for its right and its left. */
const STATES = {
  left: { glow: LAMPS },
  crashed: { worn: 0.2, hasBumper: false, broken: [true, false], windows: { windscreen: cracked, frontWindow: [gone, 0], rearWindow: [gone, 0] }, move: crashed, steer: -0.24 },
  crushed: { worn: 0.15, windows: { windscreen: cracked, frontWindow: gone, rearWindow: [gone, cracked], rearScreen: gone }, move: crushed, steer: 0.3 },
  burnt: { worn: 2, windows: { windscreen: burnt, frontWindow: burnt, rearWindow: burnt, rearScreen: burnt }, move: sagged },
};

const levels = (body, state) => LEVELS.map((level) => buildCar(body, level, STATES[state]));

let wrecks;

/** Vehicles as obstacles, made once: a car is a list of levels of detail from fine to coarse, the bus still needs its wheels. */
export function createWrecks() {
  wrecks ??= {
    car: levels('saloon', 'left'),
    hatchback: levels('hatchback', 'left'),
    van: levels('van', 'left'),
    carCrashed: levels('saloon', 'crashed'),
    hatchbackCrashed: levels('hatchback', 'crashed'),
    carCrushed: levels('saloon', 'crushed'),
    carBurnt: levels('saloon', 'burnt'),
    bus: buildBus({ seed: 4 }),
  };
  return wrecks;
}
