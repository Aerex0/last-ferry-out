import * as THREE from 'three';
import { createRandom } from '../core/math.js';
import { useCheapReflections } from './cheapReflections.js';
import { patchMaterial } from './patchMaterial.js';

const SHEET = 1024;
/** Where each print lies on the sheet, in pixels from its top left corner. */
const PRINTS = {
  hoarding: { left: 0, top: 0, width: 1024, height: 532 },
  shelter: { left: 0, top: 540, width: 312, height: 484 },
  tunnelSign: { left: 320, top: 540, width: 704, height: 236 },
  ferrySign: { left: 320, top: 784, width: 704, height: 236 },
};

/** Lays a print over a geometry whose uv runs from 0 to 1. */
export function printed(geometry, name) {
  const { left, top, width, height } = PRINTS[name];
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (left + uv.getX(i) * width) / SHEET, 1 - (top + (1 - uv.getY(i)) * height) / SHEET);
  return geometry;
}

const fade = (context, from, to, ...stops) => {
  const gradient = context.createLinearGradient(0, from, 0, to);
  stops.forEach((colour, i) => gradient.addColorStop(i / (stops.length - 1), colour));
  return gradient;
};

const shape = (context, colour, points) => {
  context.fillStyle = colour;
  context.beginPath();
  points.forEach(([x, y]) => context.lineTo(x, y));
  context.fill();
};

function paintSeascape(context, width, height, random) {
  const horizon = height * 0.63;
  context.fillStyle = fade(context, 0, horizon, '#2f7484', '#8fb0a4', '#f0cf98', '#e8944e');
  context.fillRect(0, 0, width, horizon);
  const [sunX, sunY] = [width * 0.72, horizon - height * 0.13];
  const glow = context.createRadialGradient(sunX, sunY, height * 0.06, sunX, sunY, height * 0.4);
  glow.addColorStop(0, 'rgba(255, 240, 205, 0.95)');
  glow.addColorStop(0.16, 'rgba(255, 224, 160, 0.5)');
  glow.addColorStop(1, 'rgba(255, 214, 150, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, horizon);
  for (const [colour, rise, phase] of [['#b27a63', 0.13, 0.4], ['#74555a', 0.08, 2.1]]) {
    const ridge = Array.from({ length: 41 }, (_, i) => {
      const t = i / 40;
      return [t * width, horizon - height * rise * Math.max(0, Math.sin(t * 5 + phase) + 0.35 * Math.sin(t * 17 + phase))];
    });
    shape(context, colour, [[0, horizon], ...ridge, [width, horizon]]);
  }
  context.fillStyle = fade(context, horizon, height, '#3f8288', '#1d5561', '#123b47');
  context.fillRect(0, horizon, width, height - horizon);
  for (let i = 0; i < 260; i++) {
    const depth = random() ** 1.6;
    const y = horizon + depth * (height - horizon);
    const inGlitter = random() < 0.5;
    const spread = width * (inGlitter ? 0.05 + depth * 0.12 : 0.6);
    context.fillStyle = inGlitter ? 'rgba(255, 220, 160, 0.55)' : 'rgba(200, 226, 220, 0.16)';
    context.fillRect((inGlitter ? sunX : width * 0.5) + (random() - 0.5) * 2 * spread, y, width * (0.01 + depth * 0.05), 1 + depth * 3);
  }
}

/** A car ferry under way to the right; `length` in pixels, `y` is the waterline. */
function paintFerry(context, x, y, length) {
  const at = (points) => points.map(([along, up]) => [x + along * length, y - up * length]);
  shape(context, 'rgba(240, 246, 240, 0.75)', at([[-0.3, 0], [0, 0.022], [1.03, 0.016], [1.1, -0.004], [0.2, -0.02]]));
  shape(context, '#1d3a50', at([[0, 0.004], [-0.015, 0.1], [1.06, 0.115], [0.98, 0]]));
  shape(context, '#a8372a', at([[0, 0.004], [-0.003, 0.02], [0.99, 0.02], [0.98, 0]]));
  shape(context, '#f4efe2', at([[0.0, 0.1], [0.02, 0.17], [0.9, 0.17], [0.97, 0.113]]));
  shape(context, '#e9e3d3', at([[0.06, 0.17], [0.07, 0.225], [0.8, 0.225], [0.85, 0.17]]));
  shape(context, '#f4efe2', at([[0.58, 0.225], [0.59, 0.275], [0.77, 0.275], [0.8, 0.225]]));
  shape(context, '#a8372a', at([[0.24, 0.225], [0.22, 0.33], [0.32, 0.33], [0.35, 0.225]]));
  shape(context, '#1d3a50', at([[0.222, 0.315], [0.22, 0.33], [0.32, 0.33], [0.325, 0.315]]));
  context.fillStyle = '#2b4654';
  for (const [from, to, up, size] of [[0.05, 0.86, 0.135, 0.02], [0.1, 0.78, 0.19, 0.018], [0.605, 0.765, 0.243, 0.018]]) {
    for (let along = from; along < to; along += size * 1.7) context.fillRect(x + along * length, y - (up + size) * length, size * length, size * length);
  }
}

function paintWords(context, width, height) {
  const isWide = width > height;
  const large = isWide ? height * 0.2 : width * 0.225;
  context.textBaseline = 'alphabetic';
  context.fillStyle = '#fdf4de';
  context.shadowColor = 'rgba(20, 50, 60, 0.55)';
  context.shadowBlur = large * 0.12;
  context.font = `700 ${large}px Georgia, 'Times New Roman', serif`;
  const lines = isWide ? ['HARROW FERRIES'] : ['HARROW', 'FERRIES'];
  lines.forEach((words, i) => context.fillText(words, width * 0.05, large * (1.12 + i * 0.95), width * 0.9));
  context.font = `italic 400 ${large * 0.42}px Georgia, 'Times New Roman', serif`;
  context.fillText('To the islands, every hour', width * 0.055, large * (1.2 + lines.length * 0.5 + (isWide ? 0 : 0.42)), width * 0.88);
  context.shadowBlur = 0;
  context.fillStyle = '#efe4c8';
  context.fillRect(0, height * 0.875, width, height * 0.125);
  context.fillStyle = '#a8372a';
  context.font = `700 ${height * (isWide ? 0.085 : 0.05)}px 'Arial Narrow', Arial, sans-serif`;
  context.fillText(isWide ? 'FERRY TERMINAL   3 KM STRAIGHT ON' : 'TERMINAL: HARBOUR ROAD', width * 0.05, height * (isWide ? 0.965 : 0.955), width * 0.9);
}

/** A ragged line from one point to another. */
const raggedLine = (random, [x0, y0], [x1, y1], roughness) => {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 7);
  return Array.from({ length: steps }, (_, i) => [x0 + ((x1 - x0) * i) / steps + (random() - 0.5) * roughness, y0 + ((y1 - y0) * i) / steps + (random() - 0.5) * roughness]);
};

/** Tears a piece out: first down to pale paper, then through to the boards behind. */
function tear(context, random, corners, middle) {
  const ragged = (share) => corners.flatMap((corner, i) => {
    const inwards = ([x, y]) => [middle[0] + (x - middle[0]) * share, middle[1] + (y - middle[1]) * share];
    return raggedLine(random, inwards(corner), inwards(corners[(i + 1) % corners.length]), 13);
  });
  shape(context, '#d5c8ab', ragged(1));
  context.globalCompositeOperation = 'destination-out';
  shape(context, '#000', ragged(0.9));
  context.globalCompositeOperation = 'source-over';
}

/** Years of sun, rain and sand: bleached sheets with seams, streaks and missing pieces. */
function age(context, width, height, random, tears) {
  context.fillStyle = 'rgba(206, 184, 142, 0.3)';
  context.fillRect(0, 0, width, height);
  const sheets = Math.round(width / 170);
  for (let i = 0; i < sheets; i++) {
    context.fillStyle = `rgba(${random() < 0.5 ? '255, 244, 220' : '70, 50, 30'}, ${0.03 + random() * 0.07})`;
    context.fillRect((i / sheets) * width, 0, width / sheets, height);
    context.fillStyle = 'rgba(60, 42, 26, 0.35)';
    context.fillRect((i / sheets) * width, 0, 1.5, height);
  }
  for (let i = 0; i < width / 9; i++) {
    const [x, y, long] = [random() * width, random() ** 2 * height, height * (0.1 + random() * 0.5)];
    context.fillStyle = fade(context, y, y + long, 'rgba(72, 50, 30, 0.22)', 'rgba(72, 50, 30, 0)');
    context.fillRect(x, y, 1 + random() * 5, long);
  }
  for (let i = 0; i < width / 14; i++) {
    context.fillStyle = `rgba(222, 210, 182, ${0.3 + random() * 0.5})`;
    context.fillRect(random() * width, random() * height, 1 + random() * 9, 1 + random() * 4);
  }
  for (const corners of tears) {
    const points = corners.map(([x, y]) => [x * width, y * height]);
    const middle = [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
    tear(context, random, points, middle);
  }
}

/** What the signs above the road say: a big and a small line, with an arrow in front of each. */
const ROAD_SIGNS = {
  tunnelSign: [{ words: 'HARROW TUNNEL', turn: 0 }, { words: 'Ferry terminal', turn: 0, isFerry: true }],
  ferrySign: [{ words: 'FERRY TERMINAL', turn: 0, isFerry: true }, { words: 'Old town', turn: Math.PI / 2 }],
};

function paintArrow(context, x, y, size, turn) {
  context.save();
  context.translate(x, y);
  context.rotate(turn);
  shape(context, '#f2efe2', [[0, -0.5], [0.42, 0], [0.15, -0.04], [0.15, 0.5], [-0.15, 0.5], [-0.15, -0.04], [-0.42, 0]].map(([right, down]) => [right * size, down * size]));
  context.restore();
}

function paintRoadSign(context, width, height, lines) {
  context.fillStyle = fade(context, 0, height, '#12566d', '#0e4558');
  context.fillRect(0, 0, width, height);
  context.strokeStyle = '#f2efe2';
  context.lineWidth = 6;
  context.strokeRect(11, 11, width - 22, height - 22);
  context.fillStyle = '#d98a1f';
  context.fillRect(14, height - 24, width - 28, 10);
  context.textBaseline = 'middle';
  lines.forEach(({ words, turn, isFerry }, i) => {
    const [y, size] = i ? [height * 0.71, height * 0.21] : [height * 0.34, height * 0.33];
    paintArrow(context, 66, y, size * 1.15, turn);
    context.fillStyle = '#f2efe2';
    context.font = `${i ? 400 : 700} ${size}px Arial, Helvetica, sans-serif`;
    context.fillText(words, 124, y, width - (isFerry ? 290 : 170));
    if (isFerry) paintFerry(context, width - 148, y + size * 0.3, 104);
  });
}

const TEARS = {
  hoarding: [
    [[0.68, -0.06], [0.76, 0.12], [0.8, 0.1], [0.88, 0.33], [0.93, 0.3], [1.06, 0.62], [1.1, -0.1]],
    [[0.36, 0.3], [0.45, 0.24], [0.49, 0.5], [0.455, 0.86], [0.42, 0.62], [0.385, 0.58]],
    [[-0.06, 0.72], [0.07, 0.78], [0.13, 1.08], [-0.06, 1.1]],
  ],
  shelter: [[[0.55, 0.72], [1.1, 0.5], [1.1, 1.1], [0.42, 1.08]], [[-0.06, 0.2], [0.12, 0.28], [0.06, 0.42], [-0.06, 0.4]]],
};

function paintAdvertisement(context, name, width, height, random) {
  paintSeascape(context, width, height, random);
  if (width > height) paintFerry(context, width * 0.1, height * 0.8, width * 0.5);
  else paintFerry(context, width * 0.1, height * 0.78, width * 0.78);
  paintWords(context, width, height);
  age(context, width, height, random, TEARS[name]);
}

function createPosterTexture(anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = SHEET;
  canvas.height = SHEET;
  const context = canvas.getContext('2d');
  const random = createRandom(47);
  for (const [name, { left, top, width, height }] of Object.entries(PRINTS)) {
    context.save();
    context.beginPath();
    context.rect(left, top, width, height);
    context.clip();
    context.translate(left, top);
    if (ROAD_SIGNS[name]) paintRoadSign(context, width, height, ROAD_SIGNS[name]);
    else paintAdvertisement(context, name, width, height, random);
    context.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** Printed advertisements for the ferry line, bleached and torn, and the signs above the road. */
export const createPosterMaterial = (uniforms, { anisotropy }) =>
  patchMaterial(new THREE.MeshStandardMaterial({ map: createPosterTexture(anisotropy), roughness: 0.75, alphaTest: 0.5 }), 'poster', uniforms, (shader) => useCheapReflections(shader, 0.5));
