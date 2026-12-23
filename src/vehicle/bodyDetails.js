import * as THREE from 'three';
import { crestAt, crestXAt, deckAt, NOSE_Z, ringAt, TAIL_Z } from './bodyShell.js';
import { box, curve, indexedGeometry, loft, prism } from './geometry.js';

const CANOPY = { from: -0.9, to: 1.55, stations: 36, points: 28 };
const canopyTop = curve([
  [-0.9, 0.64], [-0.45, 0.92], [0, 1.11], [0.35, 1.145], [0.75, 1.07], [1.15, 0.9], [CANOPY.to, 0.73],
]);
const canopyHalfWidth = curve([
  [-0.9, 0.44], [-0.45, 0.6], [0.1, 0.62], [0.65, 0.52], [1.15, 0.3], [CANOPY.to, 0.06],
]);

function canopyRing(z) {
  const base = deckAt(z) - 0.07;
  const height = Math.max(0.02, canopyTop(z) - base);
  const width = canopyHalfWidth(z);
  return Array.from({ length: CANOPY.points + 1 }, (_, j) => {
    const angle = (Math.PI * j) / CANOPY.points;
    const cos = Math.cos(angle);
    return [width * Math.sign(cos) * Math.abs(cos) ** 0.75, base + height * Math.sin(angle) ** 0.8, z];
  });
}

export function createCanopy() {
  const stations = Array.from(
    { length: CANOPY.stations + 1 },
    (_, i) => CANOPY.from + ((CANOPY.to - CANOPY.from) * i) / CANOPY.stations,
  );
  const roofAt = (i, j) => {
    const fromTop = Math.abs(j + 0.5 - CANOPY.points / 2);
    return stations[i] > -0.02 && fromTop < 6 ? 'paint' : 'glass';
  };
  const parts = loft(stations.map(canopyRing), roofAt);
  return { glass: [parts.glass], paint: [parts.paint] };
}

/** Ribbon following the upper outline of the tail, hooking down around the haunches. */
function tailStrip(drop, thickness, z, fromSegment) {
  const ring = ringAt(TAIL_Z).slice(fromSegment, -fromSegment);
  const positions = [];
  const indices = [];
  for (const [x, y] of ring) {
    positions.push(x * 0.975, y - drop, z, x * 0.975, y - drop - thickness, z);
  }
  for (let i = 0; i < ring.length - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  return indexedGeometry(positions, indices);
}

function wrapStrip(side) {
  const positions = [];
  const indices = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const z = TAIL_Z + 0.012 - (i / steps) * 0.42;
    const ring = ringAt(Math.min(z, TAIL_Z));
    const [x, y] = ring[12];
    const thickness = 0.034 * (1 - (i / steps) * 0.85);
    positions.push(side * (x + 0.006), y, z, side * (x + 0.006), y - thickness, z);
  }
  for (let i = 0; i < steps; i++) {
    const a = i * 2;
    const quad = [a, a + 2, a + 1, a + 1, a + 2, a + 3];
    indices.push(...(side > 0 ? quad : [a, a + 1, a + 2, a + 1, a + 3, a + 2]));
  }
  return indexedGeometry(positions, indices);
}

export function createTailLights() {
  return {
    tail: [
      tailStrip(0.04, 0.034, TAIL_Z + 0.014, 11),
      wrapStrip(1),
      wrapStrip(-1),
      box(0.16, 0.035, 0.03, 0, 0.36, TAIL_Z + 0.09),
    ],
    carbon: [tailStrip(0.022, 0.07, TAIL_Z + 0.008, 10)],
  };
}

function exhaust(x) {
  const y = 0.555;
  const radius = 0.078;
  return {
    metal: [
      new THREE.CylinderGeometry(radius, radius, 0.1, 24, 1, true).rotateX(Math.PI / 2).translate(x, y, TAIL_Z + 0.02),
      new THREE.TorusGeometry(radius, 0.014, 8, 24).translate(x, y, TAIL_Z + 0.07),
    ],
    carbon: [new THREE.CircleGeometry(radius, 24).translate(x, y, TAIL_Z + 0.015)],
  };
}

export function createRearEnd() {
  const pipes = [exhaust(-0.11), exhaust(0.11)];
  const carbon = pipes.flatMap((pipe) => pipe.carbon);

  for (const y of [0.49, 0.54, 0.59, 0.64]) {
    for (const side of [-1, 1]) carbon.push(box(0.6, 0.014, 0.035, side * 0.53, y, TAIL_Z + 0.012));
  }
  const floor = [[1.55, 0.14], [2.0, 0.21], [2.34, 0.34], [2.33, 0.38], [1.55, 0.3]];
  carbon.push(prism(floor, 1.22));
  const fin = [[1.7, 0.14], [2.3, 0.15], [2.37, 0.34], [2.3, 0.35], [1.95, 0.22]];
  for (const x of [-0.61, -0.37, -0.13, 0.13, 0.37, 0.61]) carbon.push(prism(fin, 0.024, x));

  for (let i = 0; i < 5; i++) {
    const z = 1.5 + i * 0.13;
    const slat = box(0.66 - i * 0.02, 0.012, 0.075, 0, 0, 0).rotateX(0.2);
    carbon.push(slat.translate(0, deckAt(z) + 0.022, z));
  }
  return { metal: pipes.flatMap((pipe) => pipe.metal), carbon };
}

/** The active wing is returned apart from the static meshes so it can move. */
export function createWing() {
  const aerofoil = [
    [-0.17, -0.004], [-0.14, 0.022], [-0.05, 0.034], [0.07, 0.028], [0.17, 0.018],
    [0.17, 0.006], [0.05, -0.002], [-0.1, -0.014],
  ];
  const at = (z, y) => aerofoil.map(([dz, dy]) => [z + dz, y + dy]);
  const parts = [prism(at(2.08, 1.015), 1.66)];
  for (const side of [-1, 1]) {
    const endPlate = [[1.9, 0.975], [2.24, 0.97], [2.29, 1.07], [2.02, 1.06]];
    parts.push(prism(endPlate, 0.022, side * 0.84));
    const pylon = [[1.93, 0.66], [2.04, 0.66], [2.12, 1.01], [2.04, 1.01]];
    parts.push(prism(pylon, 0.03, side * 0.42));
  }
  return parts;
}

function headlight(side) {
  const positions = [];
  const indices = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const z = NOSE_Z + 0.08 + (i / steps) * 0.42;
    const x = side * crestXAt(z);
    const y = crestAt(z) + 0.012;
    const half = 0.055 * Math.sin((Math.PI * (i + 1)) / (steps + 2));
    positions.push(x - half, y, z, x + half, y, z);
  }
  for (let i = 0; i < steps; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  return indexedGeometry(positions, indices);
}

function mirror(side) {
  const shell = new THREE.SphereGeometry(1, 20, 12).scale(0.11, 0.045, 0.085).translate(side * 0.91, 0.86, -0.5);
  const stalk = box(0.3, 0.035, 0.07, 0, 0, 0).rotateZ(side * 0.22).translate(side * 0.72, 0.82, -0.5);
  return { paint: [shell], carbon: [stalk] };
}

export function createFrontAndSides() {
  const mirrors = [mirror(-1), mirror(1)];
  const splitter = [[NOSE_Z - 0.02, 0.1], [-1.9, 0.1], [-1.9, 0.14], [NOSE_Z, 0.14]];
  const tubOutline = [[-2.1, 0.13], [1.75, 0.13], [1.9, 0.3], [1.9, 0.66], [-1.0, 0.62], [-2.1, 0.26]];
  return {
    head: [headlight(-1), headlight(1)],
    paint: mirrors.flatMap((m) => m.paint),
    carbon: [...mirrors.flatMap((m) => m.carbon), prism(splitter, 1.5), prism(tubOutline, 1.2)],
  };
}
