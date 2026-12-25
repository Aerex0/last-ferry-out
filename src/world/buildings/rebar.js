import { LOOSE, PART } from './surface.js';

const push = (point, direction, distance) => point.map((value, i) => value + direction[i] * distance);
const WIDTH = 0.05;
const UVS = [[0, 0], [1, 0], [1, 1], [0, 1]];

/** Returns bar(point, direction): a steel bar that sticks out of broken concrete and bends down. */
export function createRebar(surface, random) {
  return (point, direction) => {
    const length = 0.6 + random() * 1.5;
    const bend = push(point, [direction[0], -0.15 - random() * 0.5, direction[2]], length * 0.55);
    const tip = push(bend, [direction[0] * 0.4 + random() - 0.5, random() * 1.4 - 1, direction[2] * 0.4 + random() - 0.5], length * 0.6);
    for (const [from, to] of [[point, bend], [bend, tip]]) {
      const lifted = [push(from, [0, 1, 0], WIDTH), push(to, [0, 1, 0], WIDTH)];
      surface.polygon([from, to, lifted[1], lifted[0]], UVS, PART.rebar + LOOSE);
      surface.polygon([to, from, lifted[0], lifted[1]], UVS, PART.rebar + LOOSE);
    }
  };
}
