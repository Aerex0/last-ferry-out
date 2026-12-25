import * as THREE from 'three';
import { chance } from './sections.js';
import { PART } from './surface.js';

/** What things are made of, see GOODS in the facade material; the fraction is their own shade of it. */
const [WOOD, DARK_WOOD, WHITE, CLOTH, BLACK, STEEL] = [0, 1, 2, 3, 4, 5];
const shadeOf = (draw) => 0.05 + 0.9 * draw;

/** Boxes of each kind of room: [material, metres from the left wall, behind the front, above the floor, width, depth, height]. */
const ROOMS = {
  bedroom: [
    [DARK_WOOD, 1, 1.7, 0, 1.7, 2.1, 0.3], [WHITE, 1.05, 1.7, 0.3, 1.6, 2.05, 0.2], [CLOTH, 0.98, 1.65, 0.36, 1.74, 1.4, 0.2], [WHITE, 1.2, 3.3, 0.5, 1.3, 0.4, 0.14],
    [DARK_WOOD, 0.95, 3.8, 0, 1.8, 0.08, 1.1], [WOOD, 2.9, 3.4, 0, 0.5, 0.45, 0.55], [WOOD, 4.3, 3.3, 0, 1.6, 0.65, 2.2],
  ],
  livingRoom: [
    [CLOTH, 1.2, 2.9, 0, 2.1, 0.9, 0.44], [CLOTH, 1.2, 3.6, 0.44, 2.1, 0.25, 0.46], [CLOTH, 1, 2.9, 0, 0.22, 0.95, 0.62], [CLOTH, 3.3, 2.9, 0, 0.22, 0.95, 0.62],
    [WOOD, 1.7, 1.6, 0.36, 1.1, 0.6, 0.06], [DARK_WOOD, 1.8, 1.7, 0, 0.9, 0.4, 0.36], [DARK_WOOD, 4.5, 3.6, 0, 1.3, 0.36, 2], [CLOTH, 4.55, 3.55, 1.5, 0.8, 0.1, 0.26], [WHITE, 4.6, 3.55, 1.05, 1.05, 0.1, 0.24],
  ],
  kitchen: [
    [WHITE, 0.9, 3.4, 0, 2.7, 0.6, 0.86], [BLACK, 0.88, 3.36, 0.86, 2.74, 0.66, 0.05], [WHITE, 0.9, 3.6, 1.5, 2.7, 0.36, 0.72], [WHITE, 3.75, 3.35, 0, 0.72, 0.68, 1.85],
    [WOOD, 2.4, 1.3, 0.72, 1.4, 0.85, 0.05], [WOOD, 2.5, 1.4, 0, 0.08, 0.65, 0.72], [WOOD, 3.62, 1.4, 0, 0.08, 0.65, 0.72], [DARK_WOOD, 1.7, 1.5, 0, 0.44, 0.44, 0.46], [DARK_WOOD, 1.7, 1.5, 0.46, 0.05, 0.44, 0.5],
  ],
  bathroom: [
    [WHITE, 1, 3, 0, 1.75, 0.8, 0.58], [WHITE, 3.6, 3.5, 0.72, 0.6, 0.46, 0.16], [WHITE, 3.8, 3.7, 0, 0.18, 0.2, 0.72], [STEEL, 3.55, 3.92, 1.2, 0.7, 0.04, 0.8], [CLOTH, 0.95, 2.95, 0.6, 0.05, 0.9, 1.5], [WHITE, 5, 3.4, 0, 0.42, 0.6, 0.42],
  ],
  office: [
    [WHITE, 0.9, 1.3, 0.7, 1.7, 0.8, 0.05], [STEEL, 0.95, 1.35, 0, 0.06, 0.7, 0.7], [STEEL, 2.48, 1.35, 0, 0.06, 0.7, 0.7], [BLACK, 1.4, 1.75, 0.8, 0.62, 0.05, 0.4], [BLACK, 1.45, 2.3, 0.42, 0.52, 0.5, 0.1], [BLACK, 1.45, 2.75, 0.5, 0.52, 0.08, 0.6],
    [WHITE, 3.7, 1.6, 0.7, 1.7, 0.8, 0.05], [STEEL, 3.75, 1.65, 0, 0.06, 0.7, 0.7], [STEEL, 5.28, 1.65, 0, 0.06, 0.7, 0.7], [BLACK, 4.2, 2.05, 0.8, 0.62, 0.05, 0.4], [STEEL, 2.6, 3.7, 0, 1, 0.45, 1.35], [STEEL, 3.7, 3.7, 0, 1, 0.45, 1.35],
  ],
  store: [
    [STEEL, 1, 3.3, 0, 2.6, 0.5, 0.08], [STEEL, 1, 3.3, 1, 2.6, 0.5, 0.06], [STEEL, 1, 3.3, 2, 2.6, 0.5, 0.06], [WOOD, 1.1, 3.3, 0.08, 0.8, 0.45, 0.6], [WOOD, 2.2, 3.3, 1.06, 0.9, 0.45, 0.5], [WOOD, 1.3, 3.3, 2.06, 0.7, 0.45, 0.5],
    [WOOD, 4, 2.4, 0, 1.1, 1.1, 0.9], [WOOD, 4.1, 2.5, 0.9, 0.8, 0.8, 0.7],
  ],
};
const HOMES = ['bedroom', 'livingRoom', 'kitchen', 'bathroom'];
const BY_STYLE = { glass: ['office'], ribbon: ['office'], stone: HOMES, brick: HOMES, warehouse: ['store'] };
const LAMP = { radius: 0.26, drop: 0.95 };
const WITHOUT_BACK = [...new THREE.BoxGeometry().index.array].slice(0, 30);

/**
 * Furnishes a room and hangs a lamp from its ceiling. `frame` leads from the room's own space, x along the front, y up and -z into the building,
 * to that of the building. Only what `holds(x, y, z)` still has a floor under it.
 */
export function furnish(surface, { frame, width, ceiling, isLit, style, draw }, holds) {
  const spot = new THREE.Vector3();
  const isHeld = (x, y, depth) => holds(...spot.set(x, y, -depth).applyMatrix4(frame).toArray());
  const add = (geometry, part, uv) => surface.addGeometry(geometry.applyMatrix4(frame), part, 0.85, uv);
  const box = (wide, tall, deep) => new THREE.BoxGeometry(wide, tall, deep).setIndex(WITHOUT_BACK);
  const kinds = BY_STYLE[style];

  ROOMS[kinds[Math.floor(draw * kinds.length)]].forEach(([material, x, depth, y, wide, deep, tall], i) => {
    if (x + wide > width || !isHeld(x + wide / 2, 0, depth)) return;
    add(box(wide, tall, deep).translate(x + wide / 2, y + tall / 2, -depth - deep / 2), PART.goods, [material + shadeOf(chance(draw * 97, material === CLOTH ? 0 : i)), 0]);
  });

  const middle = Math.min(width / 2, 3.2);
  if (!isHeld(middle, ceiling, 2.2)) return;
  add(new THREE.CylinderGeometry(0.012, 0.012, LAMP.drop, 3).translate(middle, ceiling - LAMP.drop / 2, -2.2), PART.goods, [BLACK + shadeOf(0), 0]);
  add(new THREE.SphereGeometry(LAMP.radius, 7, 4).translate(middle, ceiling - LAMP.drop, -2.2), isLit ? PART.lamp : PART.goods, [WHITE + shadeOf(0), 0]);
}
