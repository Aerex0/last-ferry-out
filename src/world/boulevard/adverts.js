import { lettering } from './lettering.js';
import { board, bothSides, repeat } from './parts.js';

/** Every coat of paint lies this much before the last one. */
const COAT = 0.035;
const painted = (hex) => ({ hex, photo: 'plasterPeeling' });
const NIGHT = painted('#1f3648');
const SEA = painted('#2f6273');
const CREAM = painted('#eadcb8');
const RED = painted('#a83c2a');
const GOLD = painted('#dca548');
const CORAL = painted('#c2603c');
const SAND = painted('#ecca86');
const TEAL = painted('#33756e');
const ROSE = painted('#c98672');
const SILVER = painted('#a9b8b8');

export const patch = (points, look, coat) => board(points, 0.01, look).translate(0, 0, coat * COAT);
const block = (x, y, width, height, look, coat) => patch([[x, y], [x + width, y], [x + width, y + height], [x, y + height]], look, coat);
const words = (text, x, y, height, look, coat) => lettering(text, height, look, { weight: 0.2, gap: 0.26 }).map((letter) => letter.translate(x, y, coat * COAT));

function disc(x, y, radius, look, coat, { from = 0, to = Math.PI * 2, flat = 1 } = {}) {
  const at = (angle) => [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * flat];
  return patch(repeat(29, (i) => [at(from + ((to - from) * i) / 28)]), look, coat);
}
const dome = (x, y, radius, look, coat, flat = 1.15) => disc(x, y, radius, look, coat, { to: Math.PI, flat });

const border = (width, low, high, look) => [
  ...[low, high - 0.2].map((y) => block(-width / 2, y, width, 0.2, look, 1)),
  ...bothSides((side) => block(side * (width / 2 - 0.1) - 0.1, low, 0.2, high - low, look, 1)),
];

/** Sunbeams that spread from [0, y] to the edges of a field `width` wide that ends at `high`. */
function sunbeams(y, width, high, looks) {
  const count = 15;
  const reach = (angle) => Math.min(width / 2 / Math.abs(Math.cos(angle)), (high - y) / Math.max(1e-6, Math.sin(angle)));
  return repeat(count, (i) => {
    const rim = repeat(5, (k) => { const angle = ((i + k / 4) / count) * Math.PI; return [[Math.cos(angle) * reach(angle), y + Math.sin(angle) * reach(angle)]]; });
    return patch([[0, y], ...rim], looks[i % looks.length], 1);
  });
}

/** The pier in the evening sun, and the way to it. */
const pier = () => [
  block(-5.2, 1.2, 10.4, 11.2, NIGHT, 0), ...sunbeams(5.2, 9.8, 9.9, [SAND, CORAL]), dome(0, 5.2, 1.7, CREAM, 2, 1), block(-4.9, 4, 9.8, 1.2, SEA, 1),
  ...repeat(9, (i) => block(-4.5 + ((i * 3.7) % 8.2), 4.2 + (i % 3) * 0.3, 0.9, 0.09, CREAM, 2)),
  block(-4.9, 5.6, 7.4, 0.24, NIGHT, 3), ...repeat(10, (i) => block(-4.7 + i * 0.77, 4.5, 0.12, 1.2, NIGHT, 3)),
  block(-3.4, 5.8, 3, 1, NIGHT, 3), dome(-1.9, 6.8, 1.05, NIGHT, 3), block(-1.96, 7.9, 0.12, 0.7, NIGHT, 3), ...[-3.3, -0.5].flatMap((x) => [block(x - 0.3, 5.8, 0.6, 1.5, NIGHT, 3), dome(x, 7.3, 0.4, NIGHT, 3, 1.4)]),
  ...words('HALCYON', 0, 10.35, 1.55, CREAM, 2), ...words('PIER', 1.7, 1.8, 1.7, CREAM, 2), patch([[-4.6, 2.65], [-3.2, 3.7], [-3.2, 3], [-1, 3], [-1, 2.3], [-3.2, 2.3], [-3.2, 1.6]], GOLD, 2),
];

/** The hotel on the seafront. */
const hotel = () => [
  block(-5.2, 1.2, 10.4, 11.2, ROSE, 0), ...border(10, 1.4, 12.2, CREAM), ...words('HOTEL', 0, 10.35, 1.3, CREAM, 2), ...words('AURELIA', 0, 8.6, 1.3, CREAM, 2),
  disc(0, 4.9, 3.1, CREAM, 1), block(-3.6, 2.4, 7.2, 2.6, RED, 2), ...repeat(7, (i) => block(-3.2 + i * 0.98, 3.1, 0.52, 1.3, CREAM, 3)), dome(0, 5, 1.3, TEAL, 2), block(-0.07, 6.4, 0.14, 0.8, TEAL, 2),
  ...bothSides((side) => [block(side * 3.1 - 0.5, 2.4, 1, 3, RED, 2), dome(side * 3.1, 5.4, 0.62, TEAL, 2, 1.25)]),
];

/** Tinned fish with the name of the ship that brought it, all over the side of the cannery. */
const sardines = () => [
  block(-9.2, 1, 18.4, 15.9, TEAL, 0), ...border(17.8, 1.3, 16.6, CREAM), disc(0, 8.7, 6.6, CREAM, 1, { flat: 0.55 }), disc(0, 8.7, 6.2, CORAL, 2, { flat: 0.53 }),
  disc(-0.9, 8.7, 5.6, SILVER, 3, { flat: 0.33 }), patch([[3.6, 8.7], [7.7, 11.2], [6.7, 8.7], [7.7, 6.2]], SILVER, 3), patch([[-2, 10.3], [1.4, 11.7], [1, 10]], SILVER, 3), patch([[-1.6, 7.2], [0.6, 6.1], [0.8, 7.4]], SILVER, 3),
  patch([[-6.3, 8.9], [-4.4, 9.9], [-1, 10.2], [2.4, 9.8], [4.6, 8.9], [2, 9.2], [-1, 9.4], [-4, 9.2]], NIGHT, 4), disc(-4.9, 8.9, 0.42, CREAM, 5), disc(-4.9, 8.9, 0.22, NIGHT, 6),
  patch([[-3.7, 10.1], [-3.2, 8.7], [-3.7, 7.3], [-3.45, 7.3], [-2.9, 8.7], [-3.45, 10.1]], CREAM, 5), ...repeat(12, (i) => disc(-1.9 + Math.floor(i / 2) * 0.95, 8.55 - (i % 2) * 0.7, 0.26, NIGHT, 4, { from: Math.PI / 2, to: Math.PI * 1.5 })),
  ...words('MARENA', 0, 13.2, 2.7, CREAM, 2), ...words('SARDINES', 0, 1.9, 2.2, GOLD, 2),
];

/** What is painted on a wall: it faces +z, stands on y 0 and is centred on x 0. */
export const ADVERTS = { pier, hotel, sardines };
