import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { pipe } from '../organic.js';
import { SECTION } from '../tunnelSection.js';

/** A flat bar from one [x, y] to another, facing z. */
function bar([x0, y0], [x1, y1], width, depth, hex, glow = 0) {
  const length = Math.hypot(x1 - x0, y1 - y0) + width * 0.5;
  const flat = new THREE.BoxGeometry(length, width, depth).rotateZ(Math.atan2(y1 - y0, x1 - x0));
  return paint(flat.translate((x0 + x1) / 2, (y0 + y1) / 2, 0), hex, glow);
}

const bars = (lines, width, depth, hex, glow) => lines.map(([from, to]) => bar(from, to, width, depth, hex, glow));

const moved = (geometry, x, y, z) => geometry.translate(x, y, z);

/** A dressed block: an outline of [x, y] points with its front edges taken off. */
function block(outline, front, depth, hex) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const bevel = 0.05;
  const solid = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1 });
  return paint(solid.translate(0, 0, front - depth), hex);
}

const slab = (x0, x1, y0, y1, front, depth, hex) => block([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], front, depth, hex);

/** Points along the vault with the direction that leads out of the tunnel. */
const VAULT = SECTION.slice(1, -1).map((point, i, line) => {
  const [before, after] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
  const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
  const length = Math.hypot(dx, dy);
  return { point, outward: [-dy / length, dx / length] };
});

const STONES = ['#817561', '#766b58', '#887c67', '#6d6352'].map((hex) => ({ hex, photo: 'stone' }));

function archStones(random) {
  const count = 25;
  return Array.from({ length: count }, (_, i) => {
    const reach = i === (count - 1) / 2 ? 1.75 : 1.3;
    const corner = (share, outward) => {
      const at = Math.min(VAULT.length - 1.001, Math.max(0, share * (VAULT.length - 1)));
      const [from, to] = [VAULT[Math.floor(at)], VAULT[Math.floor(at) + 1]];
      const mix = at % 1;
      return [0, 1].map((axis) => from.point[axis] + (to.point[axis] - from.point[axis]) * mix + (from.outward[axis] + (to.outward[axis] - from.outward[axis]) * mix) * outward);
    };
    const [a, b] = [(i + 0.03) / count, (i + 0.97) / count];
    const front = i === (count - 1) / 2 ? 1.25 : 1.05 + random() * 0.05;
    return block([corner(b, 0), corner(b, reach), corner(a, reach), corner(a, 0)], front, 1.2, STONES[Math.floor(random() * STONES.length)]);
  });
}

function jambStones(random) {
  const [wall, top] = VAULT[0].point;
  const courses = 5;
  return [-1, 1].flatMap((side) => Array.from({ length: courses }, (_, i) => {
    const width = i % 2 ? 1.05 : 1.45;
    const [x0, x1] = side < 0 ? [wall - width, wall] : [-wall, -wall + width];
    return slab(x0, x1, (top / courses) * i + 0.02, (top / courses) * (i + 1) - 0.02, 1.05 + random() * 0.05, 1.2, STONES[Math.floor(random() * STONES.length)]);
  }));
}

const GLYPHS = {
  A: [[[0, 0], [0, 1]], [[0, 1], [0.6, 1]], [[0.6, 1], [0.6, 0]], [[0, 0.45], [0.6, 0.45]]],
  E: [[[0, 0], [0, 1]], [[0, 1], [0.55, 1]], [[0, 0.5], [0.45, 0.5]], [[0, 0], [0.55, 0]]],
  H: [[[0, 0], [0, 1]], [[0.6, 0], [0.6, 1]], [[0, 0.5], [0.6, 0.5]]],
  L: [[[0, 0], [0, 1]], [[0, 0], [0.55, 0]]],
  N: [[[0, 0], [0, 1]], [[0, 1], [0.6, 0]], [[0.6, 0], [0.6, 1]]],
  O: [[[0, 0], [0, 1]], [[0, 1], [0.6, 1]], [[0.6, 1], [0.6, 0]], [[0.6, 0], [0, 0]]],
  R: [[[0, 0], [0, 1]], [[0, 1], [0.58, 1]], [[0.58, 1], [0.58, 0.48]], [[0.58, 0.48], [0, 0.48]], [[0.26, 0.48], [0.6, 0]]],
  T: [[[0, 1], [0.7, 1]], [[0.35, 0], [0.35, 1]]],
  U: [[[0, 0], [0, 1]], [[0, 0], [0.6, 0]], [[0.6, 0], [0.6, 1]]],
  W: [[[0, 1], [0.17, 0]], [[0.17, 0], [0.35, 0.62]], [[0.35, 0.62], [0.53, 0]], [[0.53, 0], [0.7, 1]]],
};

/** Letters of the portal whose tubes have died; the second one hangs by a corner. */
const DEAD = [5, 10];

/** Steel letters with light tubes in them. */
function lettering(text, height, centre, front) {
  const step = height * 1.02;
  const start = -((text.length - 1) * step) / 2 - height * 0.3;
  return [...text].flatMap((letter, i) => {
    if (letter === ' ') return [];
    const isDead = DEAD.includes(i);
    const scaled = GLYPHS[letter].map((line) => line.map(([x, y]) => [x * height, (y - 0.5) * height]));
    const parts = [...bars(scaled, height * 0.2, 0.16, '#4c5052'), ...bars(scaled, height * 0.09, 0.2, isDead ? '#8a8576' : '#ffe2b0', isDead ? 0.03 : 0.5)];
    const turn = i === DEAD[1] ? -0.34 : 0;
    return parts.map((part) => moved(part.rotateZ(turn), start + i * step, centre + (turn ? -height * 0.12 : 0), front));
  });
}

/** The masonry front around a tunnel mouth: ashlar wall with pilasters and a cornice that has lost a piece. */
export function portal() {
  const random = createRandom(43);
  const outline = [
    [-30, 0], [30, 0], [30, 4.6], [14.6, 9.9], [14.6, 12], [9.6, 12], [9.1, 11.3], [8.3, 11.4], [7.7, 10.6], [6.9, 10.2], [6.2, 10.5], [5.4, 11.2], [4.9, 11.1], [4.2, 12],
    [-14.6, 12], [-14.6, 9.9], [-30, 4.6],
  ];
  const wall = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  wall.holes.push(new THREE.Path([...SECTION].map(([x, y]) => new THREE.Vector2(x * 1.004, y ? y + 0.03 : 0))));
  const parts = [
    paint(new THREE.ExtrudeGeometry(wall, { depth: 2, bevelEnabled: false }).translate(0, 0, -1.4), { hex: '#716655', photo: 'stone' }),
    ...archStones(random),
    ...jambStones(random),
    ...lettering('HARROW TUNNEL', 0.8, 10.3, 0.78),
  ];
  // Closes the joints of the parapet, so that no light falls through them.
  parts.push(box(17.2, 1.1, 0.5, -6.3, 12.1, -0.1, '#4c463c'), box(5.4, 1.1, 0.5, 11.8, 12.1, -0.1, '#4c463c'));
  for (let x = -14.9; x < 14.5; x += 2.13) {
    if (x > 2.4 && x < 9) continue;
    parts.push(slab(x + 0.02, x + 2.11, 11.55, 12.05, 1.25, 1.6, STONES[Math.floor(random() * 4)]), slab(x + 0.02, x + 2.11, 12.07, 12.75, 0.95, 1.2, STONES[Math.floor(random() * 4)]));
  }
  for (const side of [-1, 1]) {
    for (let course = 0; course < 9; course++) {
      const y = course * 1.27;
      const wide = course === 0 ? 1.15 : 0.92;
      parts.push(slab(side * 13.1 - wide, side * 13.1 + wide, y + 0.02, y + 1.25, course === 0 ? 1.3 : 1.05, 1, STONES[Math.floor(random() * 4)]));
    }
    for (let i = 0; i < 8; i++) {
      const [from, to] = [14.7 + i * 1.92, 14.7 + (i + 1) * 1.92];
      const height = (x) => 9.9 - ((x - 14.6) * 5.3) / 15.4;
      if (side > 0 && i === 3) continue;
      const line = [[from + 0.02, height(from)], [to - 0.02, height(to)], [to - 0.02, height(to) + 0.42], [from + 0.02, height(from) + 0.42]].map(([x, y]) => [x * side, y]);
      parts.push(block(side > 0 ? line : line.reverse(), 0.95, 2.1, STONES[Math.floor(random() * 4)]));
    }
    for (const x of [side * 4.4, side * 10.9]) {
      const y = Math.abs(x) > 9 ? 8.7 : 9;
      parts.push(box(0.5, 0.26, 0.34, x, y, 1.28, '#3a3d3e'), paint(new THREE.BoxGeometry(0.42, 0.05, 0.26).translate(x, y - 0.14, 1.3), '#ffc478', 1), box(0.08, 0.08, 0.7, x, y + 0.1, 0.9, '#3a3d3e'));
    }
  }
  return merge(parts);
}

/** [off the wall, along the road]: half of an I-beam, whose back lies against the lining. */
const BEAM = [[0.02, 0.02], [0.24, 0.02], [0.24, 0.14], [0.27, 0.14], [0.27, -0.14], [0.24, -0.14], [0.24, -0.02], [0.02, -0.02]];
const STEEL = '#7f8781';

/** The beam bent along a line of [x, y] points that starts at the left-hand wall. */
function bentBeam(outline) {
  const line = outline.map((point, i) => {
    const [before, after] = [outline[Math.max(0, i - 1)], outline[Math.min(outline.length - 1, i + 1)]];
    const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(dx, dy);
    return { point, inward: [dy / length, -dx / length] };
  });
  const position = [];
  const normal = [];
  BEAM.slice(1).forEach(([off, along], i) => {
    const [offBefore, alongBefore] = BEAM[i];
    const [nOff, nAlong] = [along - alongBefore, offBefore - off].map((value) => value / Math.hypot(off - offBefore, along - alongBefore));
    const vertex = ({ point, inward }, [away, z]) => {
      position.push(point[0] + inward[0] * away, point[1] + inward[1] * away, z);
      normal.push(inward[0] * nOff, inward[1] * nOff, nAlong);
    };
    for (let k = 0; k < line.length - 1; k++) {
      for (const [at, edge] of [[k, BEAM[i]], [k + 1, BEAM[i]], [k, BEAM[i + 1]], [k, BEAM[i + 1]], [k + 1, BEAM[i]], [k + 1, BEAM[i + 1]]]) vertex(line[at], edge);
    }
  });
  const beam = new THREE.BufferGeometry();
  beam.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  beam.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  return paint(beam, STEEL);
}

/** A leg's foot plate and the bolted splice where the wall ends. */
function legFittings(side) {
  const [wall] = SECTION.at(-1);
  return [
    box(0.5, 0.05, 0.5, side * (wall - 0.2), 0.17, 0, STEEL),
    box(0.36, 0.62, 0.06, side * (wall - 0.17), 4.05, 0.05, STEEL), box(0.36, 0.62, 0.06, side * (wall - 0.17), 4.05, -0.05, STEEL),
    box(0.03, 0.62, 0.36, side * (wall - 0.285), 4.05, 0, STEEL),
    ...[3.86, 4.05, 4.24].flatMap((y) => [-0.1, 0.1].map((z) => box(0.05, 0.045, 0.045, side * (wall - 0.31), y, z, '#5d615e'))),
  ];
}

const LEFT_HAUNCH = SECTION.slice(0, 12);

/** Steel arches that prop the lining: whole, buckled under the weight above, broken off on the right, and beside a lay-by on the right. */
export function steelArches() {
  const both = [-1, 1].flatMap(legFittings);
  const hinge = SECTION.findIndex(([x, y]) => y > 5 && x > 1.6);
  const buckled = [...SECTION.slice(0, hinge - 2), [1.55, 6.3], ...SECTION.slice(hinge + 2)];
  return {
    rib: merge([bentBeam(SECTION), ...both]),
    buckledRib: merge([bentBeam(buckled), ...both]),
    brokenRib: merge([bentBeam([...LEFT_HAUNCH, [-2.95, 7], [-2.45, 6.5], [-2.3, 5.9]]), ...legFittings(-1)]),
    bayRib: merge([bentBeam(SECTION.slice(0, -1)), ...legFittings(-1), box(0.5, 0.3, 0.5, SECTION.at(-1)[0] - 0.14, 4.3, 0, STEEL)]),
  };
}

/** Cables on the right-hand wall that have come off most of their hooks, fifteen metres of them. */
export function saggingCables() {
  const cable = (points, radius, hex) => pipe(points.map(([z, y, off]) => [-off, y, z]), radius, hex, { sides: 5, steps: 26 });
  return merge([
    cable([[7.5, 3.02, 0], [4.6, 2.35, 0.2], [1.8, 3, 0.04], [-1.4, 1.5, 0.34], [-4.4, 2.96, 0.05], [-7.5, 3.02, 0]], 0.03, '#26292a'),
    cable([[7.5, 2.94, 0], [5, 2.6, 0.14], [1.8, 2.92, 0.04], [-1.1, 1.05, 0.42], [-4.4, 2.9, 0.05], [-7.5, 2.94, 0]], 0.024, '#4c4f4c'),
    cable([[7.5, 2.9, 0], [3.2, 2.5, 0.1], [-0.6, 2.86, 0.03], [-3.2, 1.9, 0.26], [-5.2, 0.7, 0.38], [-5.7, 0.18, 0.3]], 0.024, '#5e2f22'),
    ...[7.2, 1.8, -4.4, -7.2].map((z) => box(0.14, 0.05, 0.05, -0.03, 2.97, z, '#7b817e')),
  ]);
}

/** Fluorescent fitting: a steel tray with two tubes under it. */
export function tubeLight(length) {
  const tube = (x) => paint(new THREE.CylinderGeometry(0.045, 0.045, length - 0.1, 6).rotateX(Math.PI / 2).translate(x, -0.05, 0), '#eefff4', 1);
  const cap = (z) => box(0.4, 0.13, 0.05, 0, -0.02, z, '#5e6461');
  const hanger = (z) => box(0.03, 0.24, 0.03, 0, 0.16, z, '#5e6461');
  return merge([box(0.42, 0.06, length, 0, 0.03, 0, '#8a908c'), tube(-0.11), tube(0.11), cap(-length / 2), cap(length / 2), hanger(-length * 0.35), hanger(length * 0.35)]);
}

/** Red emergency lamp under a wire guard on the right-hand wall. */
export function emergencyLamp() {
  const guard = [-0.11, 0, 0.11].map((z) => paint(new THREE.TorusGeometry(0.13, 0.008, 4, 8, Math.PI).rotateZ(Math.PI / 2).translate(-0.08, 0, z), '#3b3e3d'));
  return merge([
    box(0.08, 0.4, 0.5, -0.04, 0, 0, '#4a4f4d'),
    paint(new THREE.CapsuleGeometry(0.085, 0.2, 3, 8).rotateX(Math.PI / 2).translate(-0.12, 0, 0), '#ff2410', 1),
    box(0.05, 0.05, 1.5, -0.03, 0.42, 0.6, '#3b3e3d'),
    ...guard,
  ]);
}

const disc = (radius, x, y, depth, hex, glow) => paint(new THREE.CylinderGeometry(radius, radius, depth, 12).rotateX(Math.PI / 2).translate(x, y, 0), hex, glow);

/** Lit emergency exit sign on the right-hand wall: a runner, a doorway and an arrow in a steel case. */
export function exitSign() {
  const white = '#d8ffe6';
  const runner = [[[-0.47, 0.06], [-0.4, -0.06]], [[-0.4, -0.06], [-0.3, -0.18]], [[-0.4, -0.06], [-0.52, -0.12]], [[-0.52, -0.12], [-0.6, -0.1]], [[-0.47, 0.06], [-0.36, 0.03]], [[-0.47, 0.06], [-0.57, 0]]];
  const doorway = [[[-0.22, -0.2], [-0.22, 0.19]], [[-0.22, 0.19], [-0.02, 0.19]], [[-0.02, 0.19], [-0.02, -0.2]]];
  const arrow = [[[0.14, 0], [0.62, 0]], [[0.62, 0], [0.45, 0.15]], [[0.62, 0], [0.45, -0.15]]];
  const face = [
    box(1.5, 0.52, 0.06, 0, 0, 0.05, '#0c8a4c', 0.2),
    ...[...bars(runner, 0.062, 0.02, white, 0.3), disc(0.045, -0.44, 0.13, 0.02, white, 0.3), ...bars(doorway, 0.035, 0.02, white, 0.3), ...bars(arrow, 0.07, 0.02, white, 0.3)].map((part) => moved(part, 0, 0, 0.09)),
  ];
  const housing = [box(1.6, 0.05, 0.14, 0, 0.285, 0.02, '#525956'), box(1.6, 0.05, 0.14, 0, -0.285, 0.02, '#525956'), box(0.05, 0.6, 0.14, -0.78, 0, 0.02, '#525956'), box(0.05, 0.6, 0.14, 0.78, 0, 0.02, '#525956')];
  const arms = [-0.5, 0.5].map((x) => box(0.05, 0.05, 0.3, x, 0.18, -0.14, '#525956'));
  return merge([...face, ...housing, ...arms].map((part) => part.rotateY(-Math.PI / 2)));
}

/** Two ventilation fans side by side under the crown. */
export function jetFans() {
  const profile = [[0.47, -1.78], [0.6, -1.84], [0.57, -1.66], [0.55, -0.62], [0.6, -0.58], [0.6, 0.58], [0.55, 0.62], [0.57, 1.66], [0.6, 1.84], [0.47, 1.78], [0.43, 1.6], [0.43, -1.6], [0.47, -1.78]];
  const fan = (x) => [
    paint(new THREE.LatheGeometry(profile.map(([radius, along]) => new THREE.Vector2(radius, along)), 22).rotateX(Math.PI / 2), '#8f9792'),
    paint(new THREE.SphereGeometry(0.16, 10, 6).scale(1, 1, 2.6).translate(0, 0, 0.9), '#3e4341'),
    ...Array.from({ length: 9 }, (_, i) => paint(new THREE.BoxGeometry(0.13, 0.42, 0.02).rotateY(0.6).translate(0, 0.24, 0.6).rotateZ((i / 9) * Math.PI * 2), '#2b2f2e')),
    paint(new THREE.CircleGeometry(0.44, 18).translate(0, 0, 0.3), '#050606'),
    ...[-1, 1].flatMap((end) => [box(0.05, 0.85, 0.09, -0.42, 0.62, end * 1.05, '#5d615e'), box(0.05, 0.85, 0.09, 0.42, 0.62, end * 1.05, '#5d615e'), paint(new THREE.TorusGeometry(0.61, 0.022, 4, 20).translate(0, 0, end * 1.05), '#5d615e')]),
  ].map((part) => moved(part, x, 0, 0));
  return merge([...fan(-1), ...fan(1)]);
}

/** Emergency exit in the right-hand wall, with a fire hose cabinet beside it. */
export function serviceDoor() {
  const [frame, leaf, trim] = ['#8d8f86', '#a0482a', '#c9c4b2'];
  const door = [
    box(1.72, 0.2, 0.3, 0, 2.36, 0.12, frame), box(0.2, 2.3, 0.3, -0.76, 1.15, 0.12, frame), box(0.2, 2.3, 0.3, 0.76, 1.15, 0.12, frame),
    box(1.34, 2.26, 0.06, 0, 1.13, 0.03, '#0b0c0c'),
    box(1.2, 2.14, 0.06, 0.04, 1.1, 0.09, leaf),
    box(0.34, 0.5, 0.02, 0.04, 1.62, 0.125, '#0d1213'), box(1.1, 0.3, 0.02, 0.04, 0.22, 0.125, '#6f7370'),
    box(0.9, 0.06, 0.07, 0.04, 1.02, 0.16, '#6f7370'), box(0.05, 0.05, 0.08, -0.36, 1.02, 0.13, '#6f7370'), box(0.05, 0.05, 0.08, 0.44, 1.02, 0.13, '#6f7370'),
    ...[0.4, 1.1, 1.8].map((y) => box(0.05, 0.16, 0.05, 0.66, y, 0.12, '#6f7370')),
    box(1, 0.3, 0.12, 0, 2.66, 0.1, '#0c8a4c', 0.4),
    ...bars([[[-0.3, 0], [0.3, 0]], [[0.3, 0], [0.16, 0.09]], [[0.3, 0], [0.16, -0.09]]], 0.05, 0.02, '#d8ffe6', 0.9).map((part) => moved(part, 0, 2.66, 0.17)),
  ];
  const hose = [
    box(0.82, 1.02, 0.26, 1.75, 1.34, 0.13, '#9c2418'), box(0.7, 0.9, 0.02, 1.75, 1.34, 0.265, '#b13020'), box(0.42, 0.42, 0.02, 1.75, 1.46, 0.28, '#101415'),
    box(0.1, 0.03, 0.05, 2.02, 1.08, 0.29, trim), box(0.46, 0.09, 0.012, 1.75, 1.76, 0.28, trim),
    paint(new THREE.CylinderGeometry(0.1, 0.1, 0.62, 10).translate(1.05, 0.98, 0.14), '#b02a1a'), paint(new THREE.CylinderGeometry(0.03, 0.05, 0.12, 6).translate(1.05, 1.34, 0.14), '#1a1b1b'),
  ];
  return merge([...door, ...hose].map((part) => part.rotateY(-Math.PI / 2)));
}

const CROSS = [[[-0.2, -0.2], [0.2, 0.2]], [[-0.2, 0.2], [0.2, -0.2]]];
const DOWNWARD = [[[0, 0.24], [0, -0.22]], [[0, -0.22], [-0.17, -0.03]], [[0, -0.22], [0.17, -0.03]]];

/** Signal above a lane that faces the traffic: open or closed. */
export function laneSignal(isOpen) {
  const signs = isOpen ? bars(DOWNWARD, 0.075, 0.02, '#39ff8c', 1) : bars(CROSS, 0.075, 0.02, '#ff2a14', 1);
  return merge([
    box(0.72, 0.72, 0.16, 0, 0, 0, '#1b1e1f'), box(0.78, 0.04, 0.34, 0, 0.38, 0.09, '#2b2f30'), box(0.04, 0.76, 0.3, -0.37, 0, 0.07, '#2b2f30'), box(0.04, 0.76, 0.3, 0.37, 0, 0.07, '#2b2f30'),
    ...signs.map((part) => moved(part, 0, 0, 0.1)),
    box(0.05, 0.75, 0.05, -0.22, 0.72, -0.02, '#5d615e'), box(0.05, 0.75, 0.05, 0.22, 0.72, -0.02, '#5d615e'),
  ]);
}
