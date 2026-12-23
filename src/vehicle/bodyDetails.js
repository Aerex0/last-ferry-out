import * as THREE from 'three';
import { AXLES, endRing, noseZ, onFlank, onTop, TAIL_Z } from './bodyShell.js';
import { onCanopy } from './canopy.js';
import { bothSides, box, cap, densify, facePlate, indexedGeometry, loft, plate, prism, reshape, withBoxUv, withColor } from './geometry.js';
import { FASCIA_INSET, onFascia } from './lamps.js';
import { ARCH, archOutline, asNameplate, painted } from './livery.js';

const TRIM = { black: 0x08090a, dark: 0x15171a, steel: 0x8d9299, burnt: 0x5a5b5f };
export const EXHAUSTS = [-0.13, 0.13].map((x) => ({ x, y: 0.5, z: TAIL_Z + 0.08 }));

const trim = (geometry, colour = 'dark') => withColor(geometry, TRIM[colour]);
const carbon = (geometry) => withBoxUv(geometry);

const shrinkRing = (ring, amount, dz) => ring.map(([x, y, z]) => [x * (1 - amount), 0.6 + (y - 0.6) * (1 - amount * 2.2), z + dz]);

/** Folded edge around the open end of the shell, leading to the recessed panel behind it. */
function recess(atTail) {
  const inwards = atTail ? -1 : 1;
  const outer = endRing(atTail);
  const lip = shrinkRing(outer, 0.018, 0);
  const inner = shrinkRing(outer, 0.024, inwards * FASCIA_INSET);
  const strip = (from, to) => loft(atTail ? [to, from] : [from, to]);
  return {
    paint: [painted(turned(strip(outer, lip)), 'yellow')],
    trim: [trim(turned(strip(lip, inner)), 'black')],
    panel: cap(inner, !atTail),
  };
}

/** Flips the winding: these strips are seen from inside the opening. */
function turned(geometry) {
  const { array } = geometry.index;
  for (let i = 0; i < array.length; i += 3) [array[i + 1], array[i + 2]] = [array[i + 2], array[i + 1]];
  geometry.computeVertexNormals();
  return geometry;
}

function exhaust({ x, y }) {
  const hexagon = (radius) =>
    Array.from({ length: 6 }, (_, i) => [x + Math.cos((i * Math.PI) / 3) * radius * 1.12, y + Math.sin((i * Math.PI) / 3) * radius]);
  const frame = (outer, inner, front, back) =>
    loft([[...hexagon(inner), hexagon(inner)[0]].map(([px, py]) => [px, py, back]),
      [...hexagon(inner), hexagon(inner)[0]].map(([px, py]) => [px, py, front]),
      [...hexagon(outer), hexagon(outer)[0]].map(([px, py]) => [px, py, front]),
      [...hexagon(outer), hexagon(outer)[0]].map(([px, py]) => [px, py, back])]);
  return {
    trim: [trim(frame(0.082, 0.07, TAIL_Z + 0.03, TAIL_Z - FASCIA_INSET), 'burnt')],
    glow: [facePlate(hexagon(0.06), 0.01, TAIL_Z - FASCIA_INSET + 0.03)],
  };
}

function grilleChevrons() {
  return [0.62, 0.66, 0.7].map((y) => {
    const half = 0.4 - (0.7 - y) * 0.9;
    return trim(onFascia(facePlate([[-half, y + 0.03], [0, y], [half, y + 0.03], [half, y + 0.044], [0, y + 0.014], [-half, y + 0.044]], 0.05), 0), 'dark');
  });
}

function nameplate() {
  const plane = new THREE.PlaneGeometry(0.36, 0.052, 8, 1).translate(0, 0.772, 0.03);
  return asNameplate(onFascia(plane, 0));
}

function diffuser() {
  const ramp = [[1.5, 0.12], [1.8, 0.15], [2.04, 0.27], [2.13, 0.34], [2.08, 0.385], [1.5, 0.3]];
  const fin = [[1.6, 0.11], [2.12, 0.12], [2.24, 0.19], [2.2, 0.36], [2.06, 0.31], [1.82, 0.18]];
  const fins = [0.16, 0.34, 0.52].flatMap((x) => bothSides(prism(fin, 0.018, x)));
  const strake = [[1.86, 0.1], [2.08, 0.1], [2.25, 0.2], [2.2, 0.43], [2.0, 0.42]];
  return {
    carbon: [prism(ramp, 1.5), ...fins].map(carbon),
    paint: bothSides(prism(strake, 0.026, 0.72)).map((part) => painted(part, 'graphite')),
  };
}

export function createRearEnd() {
  const { paint, trim: walls, panel } = recess(true);
  const pipes = EXHAUSTS.map(exhaust);
  const under = diffuser();
  return {
    paint: [...paint, ...under.paint, nameplate()],
    carbon: [carbon(panel), ...under.carbon],
    trim: [...walls, ...grilleChevrons(), ...pipes.flatMap((pipe) => pipe.trim)],
    exhaustGlow: pipes.flatMap((pipe) => pipe.glow),
  };
}

const onNose = (geometry, offset) =>
  reshape(geometry, (vertex) => {
    vertex.z += noseZ(vertex.x) + offset;
  });

export function createFrontEnd() {
  const { paint, trim: walls, panel } = recess(false);
  const splitterEdge = [[0, -2.36], [0.45, -2.3], [0.84, -2.1], [0.97, -1.9], [0.93, -1.86], [0, -1.86]];
  const splitterPlan = [...splitterEdge, ...splitterEdge.slice(1, -1).reverse().map(([x, z]) => [-x, z])];
  const winglet = [[-2.12, 0.1], [-1.88, 0.1], [-1.84, 0.27], [-1.98, 0.25]];
  const fang = [[0.4, 0.15], [0.45, 0.15], [0.56, 0.34], [0.5, 0.34]];
  const vane = (y) => [[-0.42, y], [0.42, y], [0.45, y + 0.014], [-0.45, y + 0.014]];
  return {
    paint: [...paint, ...bothSides(onNose(facePlate(fang, 0.08), 0)).map((part) => painted(part, 'yellow'))],
    carbon: [plate(splitterPlan, 0.024, 0.095), ...bothSides(prism(winglet, 0.02, 0.95))].map(carbon),
    trim: [trim(panel, 'black'), ...walls, ...[0.2, 0.25, 0.3].map((y) => trim(onNose(facePlate(vane(y), 0.03), 0.02)))],
  };
}

/** Carbon lip standing proud of the bodywork along an arch cut-out. */
function archLip(centre) {
  const reach = (radius) => densify(archOutline(centre, radius)).map(([z, y]) => [z, Math.max(y, 0.2)]);
  const inner = reach(ARCH.radius - 0.012);
  const outer = reach(ARCH.radius + 0.022);
  const surface = (points, lift) =>
    points.map(([z, y]) => {
      const { position, normal } = onFlank(z, y);
      return [position[0] + normal[0] * lift, position[1] + normal[1] * lift, z];
    });
  const rows = [surface(outer, 0.001), surface(outer, 0.014), surface(inner, 0.014), surface(inner, -0.07)];
  const positions = [];
  const indices = [];
  for (let r = 0; r < rows.length - 1; r++) {
    for (let i = 0; i < inner.length - 1; i++) {
      const first = positions.length / 3;
      positions.push(...rows[r][i], ...rows[r][i + 1], ...rows[r + 1][i], ...rows[r + 1][i + 1]);
      indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
    }
  }
  return indexedGeometry(positions, indices);
}

const wheelWell = (centre) =>
  new THREE.CylinderGeometry(0.39, 0.39, 0.28, 14, 1, true, 0, Math.PI)
    .rotateZ(Math.PI / 2)
    .translate(0.8, ARCH.height, centre);

function mirror() {
  const outline = [[-0.09, -0.012], [-0.05, -0.045], [0.07, -0.032], [0.1, 0.012], [0.055, 0.038], [-0.07, 0.03]];
  const scaled = (z, scale) => [...outline, outline[0]].map(([x, y]) => [x * scale, y * scale, z]);
  const rings = [scaled(-0.11, 0.35), scaled(-0.07, 0.8), scaled(0.0, 1.05), scaled(0.045, 1)];
  const at = (geometry) => geometry.translate(0.9, 0.83, -0.42);
  const stalk = [[0.6, 0.71], [0.86, 0.79], [0.86, 0.825], [0.6, 0.76]];
  return {
    carbon: [at(loft(rings)), facePlate(stalk, 0.07, -0.45)],
    trim: [at(cap(scaled(0.045, 1)))],
  };
}

/** Flying blade from the roof hoop to the tail: the glasshouse narrows inside it. */
function buttress() {
  const stations = [
    [0.42, 0.57, 0.9, 0.7], [0.62, 0.575, 0.985, 0.7], [0.9, 0.565, 0.98, 0.72], [1.3, 0.55, 0.94, 0.74], [1.7, 0.54, 0.895, 0.77], [2.02, 0.53, 0.855, 0.8],
  ];
  const rings = stations.map(([z, x, high, low]) => [
    [x + 0.045, low, z], [x + 0.022, (low + high) / 2, z], [x - 0.012, high - 0.008, z], [x - 0.028, high, z],
    [x - 0.042, high - 0.01, z], [x - 0.026, (low + high) / 2, z], [x - 0.02, low, z],
  ]);
  return loft(rings);
}

function engineLouvres() {
  return [0, 1, 2, 3, 4].map((i) => {
    const z = 0.94 + i * 0.15;
    const positions = [];
    const indices = [];
    const steps = 14;
    for (let k = 0; k <= steps; k++) {
      const around = 0.26 + (k / steps) * 0.48;
      const sweep = Math.abs(around - 0.5) * 0.42;
      positions.push(...onCanopy(z + sweep, around, 0.004), ...onCanopy(z + sweep + 0.1, around, 0.03));
      if (k < steps) indices.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
    }
    return trim(indexedGeometry(positions, indices));
  });
}

export function createSides() {
  const skirtTop = [[-1.0, 0.13], [0.93, 0.13], [0.99, 0.26], [0.86, 0.17], [-0.92, 0.165]];
  const { carbon: mirrorShell, trim: mirrorGlass } = mirror();
  const intakeVanes = [0, 1, 2].map((i) => {
    const z = 0.42 + i * 0.15;
    return prism([[z, 0.34], [z + 0.03, 0.34], [z + 0.14, 0.64], [z + 0.11, 0.64]], 0.13, 0.84);
  });
  const sideCarbon = [prism(skirtTop, 0.13, 0.9), ...mirrorShell, ...[AXLES.front, AXLES.rear].map(archLip)];
  const tub = [[-2.0, 0.13], [1.8, 0.13], [1.95, 0.3], [1.95, 0.68], [0.2, 0.58], [-1.0, 0.54], [-2.0, 0.33]];
  return {
    paint: bothSides(buttress()).map((part) => painted(part, 'yellow')),
    carbon: sideCarbon.flatMap(bothSides).map(carbon),
    trim: [
      trim(prism(tub, 1.16), 'black'),
      ...intakeVanes.flatMap(bothSides).map((part) => trim(part, 'black')),
      ...bothSides(box(0.04, 0.4, 0.8, 0.74, 0.48, 0.56)).map((part) => trim(part, 'black')),
      ...[AXLES.front, AXLES.rear].flatMap((centre) => bothSides(wheelWell(centre))).map((part) => trim(part, 'black')),
      ...mirrorGlass.flatMap(bothSides).map((part) => trim(part, 'black')),
      ...engineLouvres(),
    ],
  };
}

/** Patch of the upper bodywork lifted slightly off it; uv spans the patch. */
export function drapeTop({ x, z, width, length, lift }) {
  const steps = 14;
  const plane = new THREE.PlaneGeometry(width, length, steps, steps).rotateX(-Math.PI / 2).translate(x, 0, z);
  return reshape(plane, (vertex) => {
    const { position, normal } = onTop(vertex.z, vertex.x);
    vertex.set(position[0] + normal[0] * lift, position[1] + normal[1] * lift, vertex.z);
  });
}
