import * as THREE from 'three';
import { createRandom } from '../../core/math.js';

/** Everything is painted in these units and scaled up for sharper textures. */
const SIZE = 512;
const CELL = 128;
const SHOP_COLOURS = ['#7a2f2a', '#23505c', '#3d5a34', '#8a6a2c', '#54395f', '#30383f', '#8c4a22', '#2b4170'];
const SHOP_NAMES = ['BAKERY', 'CAFE LUNA', 'LAUNDRY', 'BOOKS', 'TAILOR', 'DELI', 'RECORDS', 'BARBER', 'HARDWARE', 'FLORIST', 'PAWN SHOP', 'OPTICIAN'];
const GOODS = ['#8a4a38', '#94783a', '#4f6a44', '#456070', '#9c9686'];

const createCanvas = (scale) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * scale;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.scale(scale, scale);
  return context;
};

/** Paints matching colour and glass-mask rectangles inside one cell. */
const createBrush = (colour, mask, x, y) => ({
  wall(style, left, top, width, height) {
    colour.fillStyle = style;
    colour.fillRect(x + left, y + top, width, height);
    mask.fillStyle = '#000';
    mask.fillRect(x + left, y + top, width, height);
  },
  shade(style, left, top, width, height) {
    colour.fillStyle = style;
    colour.fillRect(x + left, y + top, width, height);
  },
  text(style, words, left, middle, width) {
    colour.fillStyle = style;
    colour.font = 'bold 17px sans-serif';
    colour.textAlign = 'center';
    colour.textBaseline = 'middle';
    colour.fillText(words, x + left, y + middle, width);
  },
  glass(top, bottom, left, topEdge, width, height, amount = 1) {
    const fill = colour.createLinearGradient(0, y + topEdge, 0, y + topEdge + height);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    colour.fillStyle = fill;
    colour.fillRect(x + left, y + topEdge, width, height);
    mask.fillStyle = `rgb(${amount * 255},0,0)`;
    mask.fillRect(x + left, y + topEdge, width, height);
  },
});

const recess = (brush, left, top, width, height) => {
  brush.shade('rgba(0,0,0,0.6)', left, top, width, 7);
  brush.shade('rgba(0,0,0,0.35)', left, top, 4, height);
};

function curtainWall(brush, random) {
  brush.wall('#5d6871', 0, 0, CELL, CELL);
  for (const left of [4, 67]) {
    brush.glass('#4d6474', '#2c3f4c', left, 6, 57, 80);
    brush.shade(`rgba(205,220,230,${random() * 0.2})`, left, 6, 57, 12 + random() * 46);
    brush.glass('#33424d', '#2a363f', left, 92, 57, 30, 0.55);
    brush.shade('rgba(255,255,255,0.12)', left, 6, 57, 2);
  }
  brush.shade('rgba(190,200,208,0.5)', 0, 0, 2, CELL);
  brush.shade('rgba(20,24,28,0.6)', 62, 0, 4, CELL);
  brush.shade('rgba(15,18,22,0.75)', 0, 122, CELL, 6);
}

function stoneBay(brush, random) {
  brush.wall('#a69c8c', 0, 0, CELL, CELL);
  for (let row = 0; row < 8; row++) {
    brush.shade(`rgba(${random() < 0.5 ? '255,250,235' : '30,25,20'},${random() * 0.12})`, (row % 2) * 32, row * 16, 64, 15);
    brush.shade('rgba(40,34,28,0.28)', 0, row * 16 + 15, CELL, 1);
  }
  brush.wall('#c2b8a6', 28, 14, 72, 96);
  brush.glass('#39464f', '#171d23', 36, 24, 56, 78);
  recess(brush, 36, 24, 56, 78);
  brush.wall('#d0c8b8', 62, 24, 4, 78);
  brush.wall('#d0c8b8', 36, 56, 56, 4);
  brush.wall('#cfc4b0', 24, 104, 80, 7);
  brush.shade('rgba(0,0,0,0.4)', 24, 111, 80, 5);
  brush.wall('#8c8375', 0, 118, CELL, 10);
  brush.shade('rgba(0,0,0,0.4)', 0, 0, CELL, 6);
}

function ribbonConcrete(brush, random) {
  brush.wall('#8f8d86', 0, 0, CELL, CELL);
  for (let i = 0; i < 16; i++) brush.shade(`rgba(0,0,0,${0.03 + random() * 0.1})`, i * 8, 74, 7, 54);
  brush.glass('#40515a', '#1a2126', 0, 14, CELL, 56);
  recess(brush, 0, 14, CELL, 56);
  brush.shade('rgba(0,0,0,0.35)', 0, 14, CELL, 16);
  for (const left of [0, 42, 84]) brush.wall('#3a3e40', left, 14, 4, 56);
  if (random() < 0.4) brush.shade('rgba(215,210,195,0.35)', 46, 18, 38, 20 + random() * 28);
  brush.shade('rgba(255,255,255,0.14)', 0, 71, CELL, 3);
  brush.shade('rgba(0,0,0,0.5)', 0, 124, CELL, 4);
}

function brickBay(brush, random) {
  brush.wall('#7e5546', 0, 0, CELL, CELL);
  for (let row = 0; row < 16; row++) {
    for (let i = -1; i < 8; i++) {
      const tone = random();
      brush.shade(`rgba(${tone < 0.5 ? '35,15,10' : '215,150,120'},${random() * 0.22})`, i * 16 + (row % 2) * 8, row * 8, 15, 7);
    }
  }
  for (const left of [18, 74]) {
    brush.wall('#b7a893', left - 4, 18, 44, 6);
    brush.glass('#38444a', '#14181c', left, 24, 36, 72);
    recess(brush, left, 24, 36, 72);
    brush.wall('#c8bfae', left, 58, 36, 4);
    brush.wall('#c8bfae', left + 16, 24, 3, 72);
    if (random() < 0.5) brush.shade('rgba(200,186,150,0.5)', left + 2, 26, 14, 68);
    brush.wall('#b7a893', left - 4, 96, 44, 6);
  }
  brush.shade('rgba(0,0,0,0.3)', 0, 122, CELL, 6);
}

const FASCIA = 32;

function shopSign(brush, random) {
  brush.wall('#4c4a46', 0, 0, CELL, CELL);
  brush.wall(random() < 0.35 ? '#2a2a2a' : SHOP_COLOURS[Math.floor(random() * SHOP_COLOURS.length)], 6, 6, 116, 26);
  brush.shade('rgba(0,0,0,0.35)', 6, 6, 116, 26);
  if (random() < 0.85) brush.text('rgba(214,205,184,0.8)', SHOP_NAMES[Math.floor(random() * SHOP_NAMES.length)], 64, 20, 100);
  for (let i = 0; i < 7; i++) brush.shade('rgba(12,10,8,0.3)', 6 + random() * 112, 8, 1 + random() * 3, 10 + random() * 16);
}

function shutter(brush, random) {
  for (let y = 36; y < 118; y += 5) {
    brush.wall('#5b5e60', 8, y, 112, 4);
    brush.shade('rgba(0,0,0,0.45)', 8, y + 4, 112, 1);
  }
  for (let i = 0; i < 9; i++) {
    brush.shade(`rgba(${['150,60,40', '60,90,110', '20,20,22', '170,160,140'][i % 4]},${0.2 + random() * 0.3})`, 12 + random() * 80, 50 + random() * 50, 4 + random() * 26, 3 + random() * 9);
  }
}

function boards(brush, random) {
  brush.wall('#0d0d0d', 8, 36, 112, 82);
  for (let y = 38; y < 114; y += 15) {
    const tone = 70 + random() * 45;
    if (random() < 0.85) brush.wall(`rgb(${tone},${tone * 0.76},${tone * 0.52})`, 6 + random() * 6, y + random() * 3, 100 + random() * 14, 12);
  }
}

function darkWindow(brush, random) {
  brush.glass('#2b2925', '#0c0c0d', 8, 36, 112, 78, 0.6);
  for (let shelf = 0; shelf < 2; shelf++) {
    const y = 66 + shelf * 24;
    brush.shade('rgba(4,4,5,0.85)', 10, y, 108, 3);
    for (let x = 14; x < 110; x += 9 + random() * 16) {
      const height = 5 + random() * 14;
      brush.shade(random() < 0.16 ? GOODS[Math.floor(random() * GOODS.length)] : `rgba(${50 + random() * 40},${46 + random() * 34},${40 + random() * 26},0.6)`, x, y - height, 3 + random() * 7, height);
    }
  }
  brush.shade('rgba(8,9,11,0.45)', 8, 36, 112, 78);
  recess(brush, 8, 36, 112, 78);
  brush.wall('#24262a', 62, 36, 4, 80);
}

function shopBay(brush, random) {
  shopSign(brush, random);
  const fate = random();
  if (fate < 0.36) shutter(brush, random);
  else if (fate < 0.52) boards(brush, random);
  else darkWindow(brush, random);
  brush.shade('rgba(0,0,0,0.5)', 6, FASCIA, 116, 5);
  brush.wall('#35332f', 0, 114, CELL, 14);
}

const LAYERS = [curtainWall, stoneBay, ribbonConcrete, brickBay, shopBay, shopBay];
export const SHOP_LAYER = 4;

function paintLayer(paintCell, random, scale) {
  const colour = createCanvas(scale);
  const mask = createCanvas(scale);
  const pixels = SIZE * scale;
  for (let y = 0; y < SIZE; y += CELL) {
    for (let x = 0; x < SIZE; x += CELL) paintCell(createBrush(colour, mask, x, y), random);
  }
  // Row 0 of a data texture is its bottom edge, so flip while reading back.
  for (const context of [colour, mask]) {
    context.setTransform(1, 0, 0, -1, 0, pixels);
    context.drawImage(context.canvas, 0, 0);
  }
  return [colour, mask].map((context) => context.getImageData(0, 0, pixels, pixels).data);
}

/** Layered atlas of 4 x 4 bay variants: rgb = albedo, a = glass. Four facades, then shopfronts. */
export function createFacadeTexture({ textureScale, anisotropy }) {
  const pixels = SIZE * textureScale;
  const random = createRandom(17);
  const layerBytes = pixels * pixels * 4;
  const data = new Uint8Array(layerBytes * LAYERS.length);
  LAYERS.forEach((paintCell, layer) => {
    const [colour, mask] = paintLayer(paintCell, random, textureScale);
    const offset = layer * layerBytes;
    data.set(colour, offset);
    for (let i = 0; i < layerBytes; i += 4) data[offset + i + 3] = mask[i];
  });
  const texture = new THREE.DataArrayTexture(data, pixels, pixels, LAYERS.length);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}
