import * as THREE from 'three';
import { createRandom, lerp } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { LEAF_PRINTS } from '../leaves.js';

const BARK = { hex: '#6d6153', photo: 'bark' };
const STONE = { hex: '#77756f', photo: 'concrete' };
/** Around this height the crown is lit as one body. */
const CROWN = 5.4;
/** Cards of leaves per bunch, their size in metres, the sides of a branch and whether twigs are drawn, from fine to coarse. */
const LEVELS = [{ cards: 6, size: 0.95, sides: 8, twigs: true }, { cards: 3, size: 1.3, sides: 5, twigs: true }, { cards: 1, size: 2.1, sides: 4, twigs: false }];
const GUTTER = -5.07;

const along = ([x, y, z], heading, distance, rise) => [x + Math.cos(heading) * distance, y + rise, z + Math.sin(heading) * distance];
const between = (a, b, t) => a.map((value, i) => lerp(value, b[i], t));

/** Trunk, limbs and twigs as { points, foot, tip, isTwig }, and the places where leaves grow in bunches. */
function growTree() {
  const random = createRandom(31);
  const limbs = [{ points: [[0, 0, 0], [0.07, 1.3, 0.05], [0.02, 2.6, -0.04], [0.13, 4.3, 0.07], [0.02, 6.2, 0.02]], foot: 0.19, tip: 0.03 }];
  const bunches = [[0, 6.7, 0], [0.55, 5.9, -0.35]];
  for (let i = 0; i < 5; i++) {
    const heading = i * 2.4 + random() * 0.5;
    const start = [0.04, 2.3 + i * 0.45, 0.02];
    const reach = 2 - i * 0.18 + random() * 0.5;
    const end = along(start, heading, reach, 1.5 + random() * 0.9);
    const knee = along(start, heading + 0.15, reach * 0.5, 0.55);
    limbs.push({ points: [start, knee, end], foot: 0.1, tip: 0.035 });
    for (const turn of [-0.95, 0.05, 0.9]) {
      const from = between(knee, end, turn === 0.05 ? 1 : 0.45 + random() * 0.4);
      const tip = along(from, heading + turn + (random() - 0.5) * 0.5, 0.85 + random() * 0.55, random() * 0.9 - 0.15);
      limbs.push({ points: [from, along(between(from, tip, 0.5), 0, 0, 0.16), tip], foot: 0.034, tip: 0.008, isTwig: true });
      bunches.push(tip, between(from, tip, 0.45 + random() * 0.2));
    }
    bunches.push(between(knee, end, 0.35));
  }
  return { limbs, bunches };
}

const TREE = growTree();

/** A branch along `points` that gets thinner from its foot to its tip. */
function limb({ points, foot, tip, isTwig }, sides) {
  const steps = isTwig ? 3 : 6;
  const round = isTwig ? 3 : sides;
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  const geometry = new THREE.TubeGeometry(curve, steps, 1, round);
  const { position } = geometry.attributes;
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const share = Math.floor(i / (round + 1)) / steps;
    const centre = curve.getPointAt(share);
    vertex.fromBufferAttribute(position, i).sub(centre).multiplyScalar(lerp(foot, tip, share ** 0.7)).add(centre);
    position.setXYZ(i, ...vertex.toArray());
  }
  return paint(geometry, BARK);
}

function wood({ sides, twigs }) {
  const border = [[0, 0.62, 1.36, 0.12], [0, -0.62, 1.36, 0.12], [0.62, 0, 0.12, 1.12], [-0.62, 0, 0.12, 1.12]];
  return merge([
    ...TREE.limbs.filter(({ isTwig }) => twigs || !isTwig).map((branch) => limb(branch, sides)),
    ...border.map(([x, z, width, depth]) => box(width, 0.24, depth, x, 0.12, z, STONE)),
    box(1.12, 0.04, 1.12, 0, 0.13, 0, { hex: '#2e241a', photo: 'earth' }),
  ]);
}

/** Gives a flat piece of leaves what its shader asks for: `shade` and `tone` for its colour, and the bunch it hangs on, if any. */
function leafy(geometry, { left, width }, shadeAt, tone, bunch) {
  const { position, uv } = geometry.attributes;
  const colour = new Float32Array(position.count * 3);
  const owner = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    uv.setX(i, left + uv.getX(i) * width);
    colour.set([shadeAt(i), tone, bunch ? 1 : 0], i * 3);
    owner.set(bunch ?? [0, 0, 0, 0], i * 4);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  geometry.setAttribute('aBunch', new THREE.BufferAttribute(owner, 4));
  return geometry;
}

/** Loose bunches of leaves around the ends of the branches, each lit from its own side and darker towards the trunk. */
function foliage({ cards, size }) {
  const random = createRandom(57);
  const outward = new THREE.Vector3();
  const parts = TREE.bunches.flatMap(([x, y, z], index) => Array.from({ length: cards }, () => {
    const middle = [x, y, z].map((value) => value + (random() - 0.5) * 1.05);
    const span = size * (0.75 + random() * 0.5);
    const tone = random();
    const card = new THREE.PlaneGeometry(span, span).rotateZ(random() * 6).rotateX(random() * 3).rotateY(random() * 6).translate(...middle);
    const { position, normal } = card.attributes;
    for (let i = 0; i < position.count; i++) {
      outward.set(position.getX(i) * 0.4 + (position.getX(i) - x), (position.getY(i) - CROWN) * 0.4 + (position.getY(i) - y) + 0.6, position.getZ(i) * 0.4 + (position.getZ(i) - z));
      normal.setXYZ(i, ...outward.normalize().toArray());
    }
    const depth = Math.min(1, Math.hypot(middle[0], (middle[1] - CROWN) * 1.1, middle[2]) / 2.7);
    return leafy(card, LEAF_PRINTS.bunch, (i) => 0.34 + depth * 0.42 + Math.max(-0.16, (position.getY(i) - y) * 0.3), tone, [x, y, z, (index * 0.618) % 1]);
  }));
  return merge(parts);
}

/** A plane tree in its stone border, about 7 m high, in two kinds of material: each a list of three levels of detail. */
export const streetTree = () => ({ wood: LEVELS.map(wood), leaves: LEVELS.map(foliage) });

/** Leaves the storm has brought down: scattered around a tree beside the road at -x, and washed together along the gutter. */
export function leafLitter() {
  const flat = (width, length, x, y, turn) => new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2).rotateY(turn).translate(x, y, 0);
  const strip = flat(0.95, 6.4, GUTTER, -0.12, 0);
  const { uv } = strip.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.38 + uv.getX(i) * 0.22, uv.getY(i));
  return merge([leafy(flat(5.4, 5.4, -1.2, 0, 0.4), LEAF_PRINTS.litter, () => 0.5, 0.3), leafy(strip, LEAF_PRINTS.litter, () => 0.42, 0.2)]);
}
