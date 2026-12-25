import * as THREE from 'three';
import { createRandom, lerp } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { pipe } from '../organic.js';
import { streetLamp } from '../scenery/kitGeometry.js';
import { bentBar, brokenFaces } from './brokenConcrete.js';
import { CUT } from './course.js';
import { brinkAt, groundAt, surfaceAt } from './cutShape.js';

const TARMAC = { hex: '#4a4b4b', photo: 'roofing' };
const GRAVEL = { hex: '#6a6154', photo: 'rubble' };
const KERB = { hex: '#8d8a82', photo: 'concrete' };
const PAINT = { hex: '#c9c5b8', photo: 'concrete' };
const RAIL = { hex: '#8d9391', photo: 'metal' };
const ROOT = { hex: '#3f3124', photo: 'bark' };
const ROOTS = 150;
/** Metres into the tunnel at which the street has folded down and at which the crash barrier hangs. */
const STREET = 940;
const RAILING = 893;

/** An outline of [x, z] points with broken edges between the corners. */
function ragged(corners, random) {
  return corners.flatMap(([x, z], i) => {
    const [toX, toZ] = corners[(i + 1) % corners.length];
    const steps = Math.round(Math.hypot(toX - x, toZ - z) / 0.6);
    return Array.from({ length: steps }, (_, k) => [x + ((toX - x) * k) / steps + (random() - 0.5) * 0.32, z + ((toZ - z) * k) / steps + (random() - 0.5) * 0.32]);
  });
}

/** A piece of a street, seen from above as an outline of [x, z] corners: tarmac on gravel, with its broken sides. */
function piece(corners, random) {
  const outline = ragged(corners, random);
  const flat = THREE.ShapeUtils.triangulateShape(outline.map(([x, z]) => new THREE.Vector2(x, z)), []);
  const cover = (y, look, isTop) => {
    const face = new THREE.BufferGeometry();
    const order = (triangle) => {
      const [[ax, az], [bx, bz], [cx, cz]] = triangle.map((corner) => outline[corner]);
      return ((bx - ax) * (cz - az) - (bz - az) * (cx - ax) < 0) === isTop ? triangle : [...triangle].reverse();
    };
    face.setAttribute('position', new THREE.Float32BufferAttribute(flat.flatMap((triangle) => order(triangle).flatMap((corner) => [outline[corner][0], y, outline[corner][1]])), 3));
    face.computeVertexNormals();
    return paint(face, look);
  };
  const isClockwise = THREE.ShapeUtils.area(outline.map(([x, z]) => new THREE.Vector2(x, z))) < 0;
  const side = (top, foot, look) => brokenFaces(outline.map(([x, z], i) => {
    const [toX, toZ] = outline[(i + 1) % outline.length];
    const quad = [[x, top, z], [toX, top, toZ], [toX, foot, toZ], [x, foot, z]];
    return isClockwise ? quad.reverse() : quad;
  }), look);
  return [cover(0, TARMAC, true), side(0, -0.16, TARMAC), side(-0.16, -0.5, GRAVEL), cover(-0.5, GRAVEL, false)];
}

/** An iron water main as thick as a man that sticks out of the slope on the right. */
const waterMain = () => [
  pipe([[-0.2, 0, 0], [1.6, 0.25, 0.1], [4, 0.4, 0.2]], 0.42, { hex: '#3f3a35', photo: 'rust' }, { sides: 16, steps: 6 }),
  paint(new THREE.TorusGeometry(0.46, 0.09, 8, 18).rotateY(Math.PI / 2).translate(-0.1, 0, 0), { hex: '#4a423a', photo: 'rust' }),
  paint(new THREE.CircleGeometry(0.4, 16).rotateY(-Math.PI / 2).translate(-0.12, 0, 0), '#070808'),
];

/** Roots that hang out of the torn edge of the turf. */
function roots(origin, random) {
  return Array.from({ length: ROOTS }, () => {
    const side = random() < 0.5 ? -1 : 1;
    const metres = lerp(CUT.from + 2, CUT.to - 2, random());
    const x = side * (brinkAt(metres, side) - 0.15);
    const [y, z, length] = [surfaceAt(x, metres) - 0.2, origin - metres, 0.5 + random() ** 2 * 2.2];
    const out = 0.25 + random() * 0.5;
    const points = [[x, y, z], [x - side * out, y - length * 0.35, z + (random() - 0.5) * 0.4], [x - side * (out + random() * 0.4), y - length, z + (random() - 0.5) * 0.9]];
    return pipe(points, 0.014 + random() * 0.03, ROOT, { sides: 3, steps: 5 });
  });
}

/**
 * What hangs over the edges of the open cut: a piece of the street that ran along the brink on the left has folded down,
 * another lies at its foot, a lamp and a crash barrier lean out into the air, and a water main sticks out on the right.
 */
export function overhang(origin) {
  const random = createRandom(37);
  const at = (parts, { metres, x, y, falls = 0, tilt = 0, yaw = 0 }) =>
    merge(parts).rotateY(yaw).rotateX(tilt).rotateZ(falls).translate(x, y, origin - metres);
  const dashes = (x, from, count) => Array.from({ length: count }, (_, i) => box(0.16, 0.02, 1.5, x, 0.005, from + i * 3, PAINT));

  const edge = brinkAt(STREET, -1);
  const level = surfaceAt(-edge, STREET);
  const folded = [
    ...piece([[-1.6, -7.5], [5.8, -6], [6.6, 1.5], [5, 7], [-1.6, 7.8]], random), ...dashes(2.1, -5.4, 4),
    box(0.3, 0.2, 9, 5.2, 0.06, 0.2, KERB),
    ...Array.from({ length: 18 }, (_, i) => bentBar(random, [5.5, -0.3, -5.4 + i * 0.68], [1, 0, 0], 0.4 + random())),
  ];
  const fallen = [...piece([[-3.4, -3.2], [2.8, -3.8], [3.6, 1.6], [0.6, 3.8], [-3.6, 2.6]], random), ...dashes(0.2, -2, 2), box(0.3, 0.2, 4.4, -2.7, 0.06, -0.4, KERB)];
  const post = (z) => box(0.12, 0.9, 0.12, 0, 0.35, z, RAIL);
  const rail = pipe([[0, 0.62, 7], [0, 0.62, 2.5], [0.5, 0.35, 0], [1.8, -0.6, -2], [3.2, -2.6, -3.4], [3.6, -4.6, -3.8]], 0.075, RAIL, { sides: 6, steps: 24 });
  const railEdge = brinkAt(RAILING, -1);
  const [toeX, toe] = [-12.4, 921];
  return merge([
    at(folded, { metres: STREET, x: -edge - 0.6, y: level - 0.1, falls: -0.5, tilt: 0.06 }),
    at(fallen, { metres: toe, x: toeX, y: groundAt(toeX, toe) + 0.9, falls: -0.5, tilt: 0.42, yaw: 0.35 }),
    at([streetLamp()], { metres: STREET - 4.5, x: -edge + 1.6, y: level - 1.5, falls: -0.95, yaw: Math.PI }),
    at([rail, post(6.6), post(4.4), post(2.3)], { metres: RAILING, x: -railEdge, y: surfaceAt(-railEdge, RAILING) }),
    at(waterMain(), { metres: 886, x: 12.1, y: 9 }),
    ...roots(origin, random),
  ]);
}
