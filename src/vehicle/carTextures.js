import * as THREE from 'three';
import { createRandom } from '../core/math.js';

export function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

export function toTexture(context, { colour = true, repeat = false } = {}) {
  const texture = new THREE.CanvasTexture(context.canvas);
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** 2x2 twill; one tile covers an 6 cm square when sampled with coordinates in metres. */
export function createCarbonTexture() {
  const size = 256;
  const tows = 8;
  const cell = size / tows;
  const context = createCanvas(size, size);
  for (let row = 0; row < tows; row++) {
    for (let column = 0; column < tows; column++) {
      const warp = (((column - row) % 4) + 4) % 4 < 2;
      const x = column * cell;
      const y = row * cell;
      const sheen = warp ? context.createLinearGradient(x, 0, x + cell, 0) : context.createLinearGradient(0, y, 0, y + cell);
      const [edge, middle] = warp ? ['#1c1e22', '#41454c'] : ['#0c0d0f', '#1b1d21'];
      sheen.addColorStop(0, edge);
      sheen.addColorStop(0.5, middle);
      sheen.addColorStop(1, edge);
      context.fillStyle = sheen;
      context.fillRect(x, y, cell, cell);
    }
  }
  const texture = toTexture(context, { repeat: true });
  texture.repeat.set(16, 16);
  return texture;
}

function strokePath(context, points, width, style) {
  context.lineWidth = width;
  context.strokeStyle = style;
  context.beginPath();
  points.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.stroke();
}

function crackRay(random, x, y, angle, reach) {
  const points = [[x, y]];
  let heading = angle;
  for (let travelled = 0; travelled < reach; travelled += 14) {
    heading += (random() - 0.5) * 0.5;
    x += Math.cos(heading) * 14;
    y += Math.sin(heading) * 14;
    points.push([x, y]);
  }
  return points;
}

function impactStar(context, random, x, y, reach) {
  const rays = Array.from({ length: 13 }, (_, i) =>
    crackRay(random, x, y, ((i + random() * 0.7) / 13) * Math.PI * 2, reach * (0.45 + random() * 0.55)),
  );
  for (const ray of rays) strokePath(context, ray, 1.2 + random() * 1.6, 'rgba(225,238,245,0.85)');
  for (const ring of [2, 4, 7]) {
    for (let i = 0; i < rays.length; i++) {
      const from = rays[i][ring];
      const to = rays[(i + 1) % rays.length][ring];
      if (from && to && random() > 0.25) strokePath(context, [from, to], 1.2, 'rgba(215,230,240,0.6)');
    }
  }
  const frost = context.createRadialGradient(x, y, 0, x, y, reach * 0.22);
  frost.addColorStop(0, 'rgba(235,243,248,0.8)');
  frost.addColorStop(1, 'rgba(235,243,248,0)');
  context.fillStyle = frost;
  context.fillRect(x - reach, y - reach, reach * 2, reach * 2);
}

/** Cracks wrapped over the whole canopy: windscreen, both side windows and the engine cover. */
export function createCrackTexture() {
  const context = createCanvas(1024, 512);
  const random = createRandom(11);
  for (const [x, y, reach] of [[150, 215, 190], [400, 420, 120], [430, 105, 120], [690, 170, 130]]) {
    impactStar(context, random, x, y, reach);
  }
  return toTexture(context);
}

/** Soot patch: dense in the middle, broken up towards the edges, with blistered paint flecks. */
export function createScorchTexture() {
  const size = 256;
  const context = createCanvas(size, size);
  const random = createRandom(5);
  for (let i = 0; i < 320; i++) {
    const angle = random() * Math.PI * 2;
    const distance = random() ** 0.8 * size * 0.36;
    const radius = 8 + random() * 26 * (1 - distance / (size * 0.45));
    const x = size / 2 + Math.cos(angle) * distance;
    const y = size / 2 + Math.sin(angle) * distance;
    const soot = context.createRadialGradient(x, y, 0, x, y, radius);
    soot.addColorStop(0, `rgba(${random() > 0.8 ? '52,34,22' : '14,12,11'},0.5)`);
    soot.addColorStop(1, 'rgba(14,12,11,0)');
    context.fillStyle = soot;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  for (let i = 0; i < 46; i++) {
    const x = size * (0.2 + random() * 0.6);
    const y = size * (0.2 + random() * 0.6);
    const length = 6 + random() * 34;
    strokePath(context, [[x, y], [x + length, y + (random() - 0.5) * 8]], 0.8 + random() * 1.4, 'rgba(150,150,146,0.55)');
  }
  return toTexture(context);
}
