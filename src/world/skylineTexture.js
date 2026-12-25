import * as THREE from 'three';
import { createRandom } from '../core/math.js';

const WIDTH = 2048;
const HEIGHT = 256;

const createLayer = () => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#000';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = '#fff';
  return context;
};

const polygon = (context, points) => {
  context.beginPath();
  points.forEach(([x, y]) => context.lineTo(x, HEIGHT - y));
  context.fill();
};

const ragged = (random, x, width, height, loss, steps = 9) =>
  Array.from({ length: steps + 1 }, (_, i) => [x + (width * i) / steps, height * (1 - random() * loss * (0.3 + 0.7 * Math.sin((i / steps) * 3 + loss * 9) ** 2))]);

/** One ruined tower outline: stepped with a crown and spire, sheared off, domed, or leaning. */
function drawTower(context, random, x, width, height) {
  const shape = random();
  if (shape < 0.32) {
    const outline = [[x, 0]];
    const tiers = 3 + Math.floor(random() * 2);
    for (let i = 0; i < tiers; i++) {
      const inset = (width * 0.42 * i) / tiers;
      const top = height * (0.55 + (0.45 * (i + 1)) / tiers);
      outline.push([x + inset, outline.at(-1)[1]], [x + inset, top]);
    }
    const mirrored = outline.map(([px, y]) => [2 * x + width - px, y]).reverse();
    polygon(context, [...outline, [x + width / 2, height * 1.06], ...mirrored]);
    context.fillRect(x + width / 2 - 1, HEIGHT - height * 1.06 - 18, 2, 22);
  } else if (shape < 0.72) {
    polygon(context, [[x, 0], ...ragged(random, x, width, height, 0.25 + random() * 0.4), [x + width, 0]]);
  } else if (shape < 0.84) {
    const dome = Array.from({ length: 9 }, (_, i) => [x + (width * i) / 8, height * 0.88 + Math.sin((i / 8) * Math.PI) * width * 0.35]);
    polygon(context, [[x, 0], ...dome, [x + width, 0]]);
    context.fillRect(x + width / 2 - 1, HEIGHT - height * 0.88 - width * 0.35 - 9, 2, 10);
  } else {
    const slump = (random() < 0.5 ? -1 : 1) * height * (0.05 + random() * 0.09);
    const top = ragged(random, x + slump, width, height, 0.2, 5);
    polygon(context, [[x, 0], ...top, [x + width, 0]]);
  }
}

function drawSkyline(context, random, { low, high, narrow, wide, gap }) {
  let x = 0;
  while (x < WIDTH - wide) {
    const width = narrow + random() * (wide - narrow);
    const cluster = 0.45 + 0.55 * Math.sin((x / WIDTH) * Math.PI * 10 + 1) ** 2;
    drawTower(context, random, x, width, low + random() ** 2 * (high - low) * cluster);
    x += width + random() * gap;
  }
  context.fillRect(0, HEIGHT - low * 0.6, WIDTH, low);
}

function drawPlumes(context, random) {
  for (let plume = 0; plume < 9; plume++) {
    let x = ((plume + random()) / 9) * WIDTH;
    for (let y = 10; y < HEIGHT + 40; y += 9) {
      const radius = 7 + y * 0.17;
      const puff = context.createRadialGradient(x, HEIGHT - y, 0, x, HEIGHT - y, radius);
      const strength = 0.4 * (1 - y / (HEIGHT + 60));
      puff.addColorStop(0, `rgba(255,255,255,${strength})`);
      puff.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = puff;
      context.fillRect(x - radius, HEIGHT - y - radius, radius * 2, radius * 2);
      x += 1.5 + y * 0.03 + (random() - 0.5) * 9;
    }
  }
}

/** How high the hills behind the city rise at every column, 0 to 1: broad backs with a ragged line of trees. */
function hillRidge(random) {
  const waves = [[2, 0.2], [3, 0.16], [5, 0.12], [9, 0.05], [17, 0.025], [61, 0.008], [173, 0.006], [331, 0.005]].map(([cycles, height]) => ({ cycles, height, phase: random() * 6.28 }));
  return Array.from({ length: WIDTH }, (_, x) =>
    waves.reduce((sum, { cycles, height, phase }) => sum + height * Math.sin((x / WIDTH) * Math.PI * 2 * cycles + phase), 0.5));
}

/** Painted panorama: r = far towers, g = nearer ruins, b = smoke columns, a = height of the hills, the same in every row. */
export function createSkylineTexture() {
  const random = createRandom(29);
  const layers = [createLayer(), createLayer(), createLayer()];
  drawSkyline(layers[0], random, { low: 34, high: 235, narrow: 7, wide: 21, gap: 9 });
  drawSkyline(layers[1], random, { low: 14, high: 112, narrow: 9, wide: 27, gap: 22 });
  drawPlumes(layers[2], random);
  const ridge = hillRidge(random);
  const pixels = layers.map((context) => context.getImageData(0, 0, WIDTH, HEIGHT).data);
  const data = new Uint8Array(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const from = ((HEIGHT - 1 - y) * WIDTH + x) * 4;
      data.set([pixels[0][from], pixels[1][from], pixels[2][from], ridge[x] * 255], (y * WIDTH + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, WIDTH, HEIGHT);
  texture.wrapS = THREE.RepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
