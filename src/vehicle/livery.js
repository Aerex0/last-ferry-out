import { CANOPY } from './canopy.js';
import { createCanvas, toTexture } from './carTextures.js';
import { onFlank, onTop } from './bodyShell.js';
import { densify, withUv } from './geometry.js';

const SIZE = 2048;
const FINISH_SCALE = 0.5;

/** Slices of texture height; the finish channels are clearcoat, roughness and metalness. */
const SHELL = { from: 0.5, height: 0.5 };
const CANOPY_SLICE = { from: 0.08, height: 0.4 };

const FINISHES = {
  yellow: { colour: '#ffb200', finish: [255, 70, 12] },
  graphite: { colour: '#1d2024', finish: [0, 150, 90] },
  ember: { colour: '#ff3a12', finish: [255, 80, 0] },
  white: { colour: '#e9ecee', finish: [255, 80, 0] },
  black: { colour: '#08090b', finish: [255, 40, 30] },
  glass: { colour: '#27323a', finish: [255, 14, 235] },
  gap: { colour: '#0a0a0b', finish: [0, 210, 0] },
};
const SWATCHES = Object.keys(FINISHES);
const SWATCH_WIDTH = 1 / 16;
const NAMEPLATE = { u: 0.6, v: 0.004, width: 0.36, height: 0.052 };

/** Archways and vents cut right through the shell, in side view [z, y] and top view [z, x]. */
const slats = (from, step, make) => [0, 1, 2].map((i) => make(from + step * i));
export const ARCH = { radius: 0.4, height: 0.35 };
export const archOutline = (centre, radius = ARCH.radius) => {
  const facets = [-14, 14, 46, 76, 104, 134, 166, 194].map((degrees) => (degrees * Math.PI) / 180);
  return facets.map((angle) => [centre + Math.cos(angle) * radius, ARCH.height + Math.sin(angle) * radius]);
};
const SIDE_HOLES = [
  ...[-1.45, 1.42].map((centre) => [...archOutline(centre), [centre - 0.33, 0], [centre + 0.33, 0]]),
  [[0.22, 0.33], [0.84, 0.4], [0.93, 0.665], [0.62, 0.6]],
  ...slats(1.9, 0.075, (z) => [[z, 0.36 + (z - 1.9) * 0.4], [z + 0.036, 0.37 + (z - 1.9) * 0.4], [z + 0.082, 0.62], [z + 0.046, 0.62]]),
];
const TOP_HOLES = [
  ...slats(-1.56, 0.1, (z) => [[z, 0.66], [z + 0.045, 0.66], [z + 0.105, 0.86], [z + 0.06, 0.86]]),
  ...slats(1.36, 0.105, (z) => [[z, 0.72], [z + 0.048, 0.72], [z + 0.12, 0.9], [z + 0.072, 0.9]]),
  [[-1.36, 0.21], [-1.24, 0.25], [-1.04, 0.45], [-1.16, 0.41]],
];

const inSlice = ([u, v], slice) => [u, slice.from + v * slice.height];
const side = (points) => (closed) => densify(points, closed).map(([z, y]) => inSlice(onFlank(z, y).uv, SHELL));
const top = (points) => (closed) => densify(points, closed).map(([z, x]) => inSlice(onTop(z, x).uv, SHELL));
const roof = (points) => (closed) =>
  densify(points, closed).map(([z, v]) => inSlice([(z - CANOPY.from) / (CANOPY.to - CANOPY.from), v], CANOPY_SLICE));

function createPainter() {
  const colour = createCanvas(SIZE, SIZE);
  const finish = createCanvas(SIZE * FINISH_SCALE, SIZE * FINISH_SCALE);
  finish.scale(FINISH_SCALE, FINISH_SCALE);
  const layers = [colour, finish];

  const trace = (path) => {
    for (const layer of layers) {
      layer.beginPath();
      path.forEach(([u, v], i) => layer[i ? 'lineTo' : 'moveTo'](u * SIZE, (1 - v) * SIZE));
    }
  };
  const use = (name, property) => {
    colour[property] = FINISHES[name].colour;
    finish[property] = `rgb(${FINISHES[name].finish.join(',')})`;
  };

  return {
    colour,
    finish,
    area(shape, name) {
      use(name, 'fillStyle');
      trace(shape(true));
      for (const layer of layers) layer.fill();
    },
    line(shape, name, millimetres, closed = false) {
      use(name, 'strokeStyle');
      trace(shape(closed));
      for (const layer of layers) {
        layer.lineWidth = millimetres * 0.55;
        layer.lineJoin = 'round';
        layer.stroke();
      }
    },
    block(u, v, width, height, name) {
      use(name, 'fillStyle');
      for (const layer of layers) layer.fillRect(u * SIZE, (1 - v - height) * SIZE, width * SIZE, height * SIZE);
    },
    cut(shape) {
      trace(shape(true));
      colour.save();
      colour.globalCompositeOperation = 'destination-out';
      colour.fill();
      colour.restore();
    },
  };
}

const HOOD_WEDGE = [[-2.24, 0], [-2.24, 0.07], [-1.5, 0.12], [-0.74, 0.4], [-0.74, 0]];
const HEADLIGHT_POD = [[-2.03, 0.44], [-2.0, 0.4], [-1.7, 0.6], [-1.7, 0.76], [-1.79, 0.8], [-1.95, 0.76]];
const LOWER_FLANK = [[-1.05, 0.1], [-1.05, 0.235], [0.1, 0.3], [0.98, 0.52], [1.05, 0.1]];
const BELTLINE = [[-1.02, 0.655], [-0.4, 0.615], [0.3, 0.655], [0.98, 0.76]];

function paintShell(painter) {
  painter.block(0, SHELL.from, 1, SHELL.height, 'yellow');
  painter.area(side(LOWER_FLANK), 'graphite');
  painter.line(side([[-1.05, 0.255], [0.1, 0.32], [0.98, 0.54]]), 'ember', 14);
  painter.area(side([[1.8, 0.1], [1.8, 0.4], [2.2, 0.47], [2.2, 0.1]]), 'graphite');

  painter.area(top(HOOD_WEDGE), 'graphite');
  painter.line(top([[-2.24, 0.085], [-1.5, 0.137], [-0.74, 0.42]]), 'ember', 13);
  painter.area(top([[1.62, 0], [1.62, 0.3], [2.2, 0.46], [2.2, 0]]), 'graphite');
  painter.line(top([[1.62, 0.315], [2.2, 0.48]]), 'ember', 13);

  painter.line(side(BELTLINE), 'black', 24);
  painter.line(side(BELTLINE.map(([z, y]) => [z, y + 0.024])), 'white', 8);
  painter.area(top(HEADLIGHT_POD), 'black');
}

function panelLines(painter) {
  const seam = (shape) => painter.line(shape, 'gap', 11);
  seam(top([[-2.1, 0.3], [-1.9, 0.42], [-1.25, 0.52], [-0.86, 0.56], [-0.72, 0.62]]));
  seam(top([[-2.1, 0.3], [-2.13, 0]]));
  seam(side([[-0.62, 0.17], [-0.68, 0.45], [-0.56, 0.66]]));
  seam(top([[-0.56, 0.84], [-0.5, 0.6]]));
  seam(side([[0.16, 0.17], [0.13, 0.36], [0.36, 0.68]]));
  seam(top([[0.36, 0.84], [0.42, 0.58]]));
  seam(side([[1.85, 0.3], [1.86, 0.5], [1.8, 0.86]]));
  seam(top([[0.7, 0.58], [1.3, 0.62], [1.8, 0.66], [2.2, 0.62]]));
  painter.line(side([[-0.18, 0.5], [-0.02, 0.5], [0.0, 0.525], [-0.16, 0.525]]), 'gap', 8, true);
  painter.line(top([[1.0, 0.76], [1.1, 0.72], [1.16, 0.8], [1.06, 0.84]]), 'gap', 8, true);
}

function paintCanopy(painter) {
  const slice = CANOPY_SLICE;
  painter.block(0, slice.from - 0.01, 1, slice.height + 0.02, 'yellow');
  painter.area(roof([[-0.86, 0], [-0.86, 1.02], [0.02, 1.02], [0.12, 0.78], [0.42, 0.74], [0.66, 0.1], [0.66, 0]]), 'black');
  painter.area(roof([[-0.82, 0.12], [-0.82, 1.02], [-0.12, 1.02], [-0.02, 0.8], [-0.3, 0.1]]), 'glass');
  painter.area(roof([[-0.24, 0.1], [0.05, 0.72], [0.36, 0.69], [0.56, 0.1]]), 'glass');
  painter.area(roof([[0.02, 1], [0.12, 0.8], [1.6, 0.73], [1.72, -0.02], [1.86, -0.02], [1.86, 1.02], [0.02, 1.02]]), 'graphite');
  painter.line(roof([[0.12, 0.8], [1.6, 0.73], [1.72, -0.02]]), 'ember', 13);
  painter.area(roof([[0.84, 0.14], [0.72, 0.6], [1.3, 0.62], [1.66, 0.14]]), 'black');
  painter.line(roof([[0.7, 0], [0.6, 0.4], [0.52, 0.8]]), 'gap', 11);
}

function paintSwatches(painter) {
  SWATCHES.forEach((name, i) => painter.block(i * SWATCH_WIDTH, 0, SWATCH_WIDTH, 0.06, name));
  const { u, v, width, height } = NAMEPLATE;
  painter.block(u, 0, width, 0.06, 'black');
  painter.colour.fillStyle = '#d9dde0';
  painter.colour.font = `900 italic ${height * SIZE * 0.86}px "Arial Black", Arial, sans-serif`;
  painter.colour.textAlign = 'center';
  painter.colour.textBaseline = 'middle';
  painter.colour.fillText('T Y V E R N', (u + width / 2) * SIZE, (1 - v - height / 2) * SIZE, width * SIZE * 0.94);
}

function moveUv(geometry, convert) {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...convert(uv.getX(i), uv.getY(i)));
  return geometry;
}

export const asShell = (geometry) => moveUv(geometry, (u, v) => inSlice([u, v], SHELL));
export const asCanopy = (geometry) => moveUv(geometry, (u, v) => inSlice([u, v], CANOPY_SLICE));
export const asNameplate = (geometry) =>
  moveUv(geometry, (u, v) => [NAMEPLATE.u + u * NAMEPLATE.width, NAMEPLATE.v + v * NAMEPLATE.height]);
export const painted = (geometry, name) => withUv(geometry, [(SWATCHES.indexOf(name) + 0.5) * SWATCH_WIDTH, 0.03]);

/** One texture pair dresses the shell, canopy and painted parts, so they share a material. */
export function createLiveryTextures() {
  const painter = createPainter();
  paintShell(painter);
  panelLines(painter);
  paintCanopy(painter);
  paintSwatches(painter);
  for (const hole of SIDE_HOLES) painter.cut(side(hole));
  for (const hole of TOP_HOLES) painter.cut(top(hole));
  return { map: toTexture(painter.colour), finish: toTexture(painter.finish, { colour: false }) };
}
