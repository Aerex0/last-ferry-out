import { bothSides, loft, merge, prism, reshape } from './geometry.js';
import { painted } from './livery.js';

const HALF_SPAN = 0.86;
const REST_HEIGHT = 0.935;

/** Upper then lower surface as [chord position, height], leading edge at -0.5. */
const AEROFOIL = [
  [0.5, 0.05], [0.3, 0.052], [0, 0.05], [-0.3, 0.036], [-0.46, 0.014], [-0.5, 0],
  [-0.46, -0.012], [-0.25, -0.02], [0, -0.012], [0.3, 0.014], [0.5, 0.036], [0.5, 0.05],
];

const sweep = (x) => 2.06 + 0.1 * (Math.abs(x) / HALF_SPAN) ** 1.5;
const droop = (x) => -0.03 * (Math.abs(x) / HALF_SPAN) ** 3;

function blade(from, to, colour) {
  const stations = 10;
  const rings = Array.from({ length: stations + 1 }, (_, i) => {
    const x = from + ((to - from) * i) / stations;
    const chord = 0.32 - 0.07 * (Math.abs(x) / HALF_SPAN);
    return AEROFOIL.map(([along, up]) => [-(sweep(x) + along * chord), REST_HEIGHT + droop(x) + up * 0.75, x]).reverse();
  });
  return painted(loft(rings).rotateY(Math.PI / 2), colour);
}

function endPlate() {
  const outline = [[1.98, 0.93], [2.02, 0.865], [2.27, 0.885], [2.33, 0.985], [2.12, 0.975]];
  return reshape(prism(outline, 0.022, HALF_SPAN, 0.004), (vertex) => {
    vertex.x += (vertex.y - 0.93) * 0.25;
  });
}

const pylon = () => prism([[1.98, 0.7], [2.1, 0.7], [2.14, 0.935], [2.02, 0.935]], 0.02, 0.36, 0.003);

/** Swept blade on two pylons; the whole part slides up out of the deck. */
export function createWingGeometry() {
  return merge(
    [
      blade(-0.6, 0.6, 'graphite'),
      blade(0.6, HALF_SPAN, 'yellow'),
      blade(-HALF_SPAN, -0.6, 'yellow'),
      ...bothSides(endPlate()).map((part) => painted(part, 'yellow')),
      ...bothSides(pylon()).map((part) => painted(part, 'black')),
    ],
    ['uv'],
  );
}
