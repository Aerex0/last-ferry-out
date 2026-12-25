import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { createDamageField } from './damage.js';
import { planBays, planCorners } from './footprints.js';
import { paintPicture, PICTURE_COUNT, pictureNumber } from './shopInteriors.js';
import { BAY } from './surface.js';

/** Window bays that make up one shop. */
export const SHOP_BAYS = 3;
const MOST_SHOPS = 5;
const SHEET = 1024;
const COLUMNS = 2;
/** Keeps the whole sheet below 4096, the largest texture of some phones. */
const PICTURE_HEIGHT = 216;
const PICTURE_ROWS = Math.ceil(PICTURE_COUNT / COLUMNS);
/** The boards fill the top of the sheet, the pictures of the shops' insides the rest. */
const SHEET_HEIGHT = SHEET + PICTURE_ROWS * PICTURE_HEIGHT;
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Arial Narrow', Arial, sans-serif";
const HEAVY = "Impact, 'Arial Black', sans-serif";

/** Name boards: words, a smaller second part, paint, lettering, font. The paint also covers the shop's pillars and frames. `wall` and `display` name what is inside, see shopInteriors.js. */
const BOARDS = [
  { words: 'Marlowe & Sons', extra: 'HARDWARE', paint: '#1f4a38', ink: '#e8c56a', font: SERIF, wall: 'tools', display: 'stock' },
  { words: 'NOODLE HOUSE', extra: 'open late', paint: '#a32a22', ink: '#fbe9c9', font: HEAVY, wall: 'kitchen', display: 'tables' },
  { words: 'Corner Bakery', extra: 'since 1931', paint: '#cdb67c', ink: '#572512', font: SERIF, wall: 'bakery', display: 'cakes' },
  { words: 'CITY LAUNDRETTE', extra: 'wash  dry  fold', paint: '#2f7fa3', ink: '#ffffff', font: SANS, wall: 'washers', display: 'benches' },
  { words: 'HARROW BOOKS', extra: 'old & new', paint: '#22304f', ink: '#e6cf94', font: SERIF, wall: 'books', display: 'bookTable' },
  { words: 'ISLAND GROCER', extra: 'fruit  veg  spices', paint: '#5f7f2c', ink: '#fff6d8', font: HEAVY, wall: 'groceries', display: 'crates' },
  { words: 'Café Luma', extra: 'coffee & cake', paint: '#b2562f', ink: '#fff1dc', font: SERIF, wall: 'kitchen', display: 'tables' },
  { words: 'RADIO REPAIR', extra: 'aerials  parts', paint: '#23262b', ink: '#f29a38', font: SANS, wall: 'tools', display: 'radios' },
  { words: 'EAST SIDE CHEMIST', extra: '+', paint: '#b9c7bd', ink: '#0d4a2e', font: SANS, wall: 'bottles', display: 'stock' },
  { words: 'The Flower Room', extra: '', paint: '#2d6a68', ink: '#f6b8b4', font: SERIF, wall: 'plants', display: 'flowers' },
  { words: 'KINGFISHER TRAVEL', extra: 'ferries  rail  air', paint: '#d9a11e', ink: '#1c3550', font: SANS, wall: 'posters' },
  { words: 'TAILOR', extra: 'repairs while you wait', paint: '#6a2440', ink: '#f0dcc4', font: HEAVY, wall: 'clothes', display: 'mannequins' },
  { words: 'Harbour Light', extra: 'ales & pies', paint: '#1d2f2b', ink: '#f0b64a', font: SERIF, wall: 'bottles', display: 'tables' },
  { words: 'QUILL & PAPER', extra: 'stationers', paint: '#b3a480', ink: '#22262e', font: SANS, wall: 'books', display: 'bookTable' },
  { words: 'BLUE LANTERN', extra: 'dim sum', paint: '#1f4d8a', ink: '#ffe7b0', font: HEAVY, wall: 'kitchen', display: 'tables' },
  { words: 'Otter Street Records', extra: 'vinyl  tapes', paint: '#d2622a', ink: '#23180f', font: SERIF, wall: 'posters', display: 'records' },
  { words: 'SPOKE & CHAIN', extra: 'cycles', paint: '#8fb0a4', ink: '#1c2c2a', font: SANS, wall: 'tools', display: 'bicycles' },
  { words: 'Mrs Penrose', extra: 'cakes to order', paint: '#d99aa0', ink: '#5a1f2c', font: SERIF, wall: 'bakery', display: 'cakes' },
  { words: 'TANAKA OPTICAL', extra: 'eyes tested', paint: '#b4c0c9', ink: '#152c52', font: SANS, wall: 'spectacles' },
  { words: 'THE COPPER POT', extra: 'kitchenware', paint: '#7d3b1c', ink: '#f6d9a8', font: HEAVY, wall: 'tools', display: 'stock' },
  { words: 'Golden Thread', extra: 'fabrics & wool', paint: '#4c2a5a', ink: '#efc75e', font: SERIF, wall: 'clothes', display: 'mannequins' },
  { words: 'VELO BARBER', extra: 'hot shaves', paint: '#b3252b', ink: '#ffffff', font: SANS, wall: 'mirrors', display: 'barberChairs' },
  { words: 'PIER 9 FISH BAR', extra: 'fried fresh', paint: '#2f9aa0', ink: '#fff7df', font: HEAVY, wall: 'kitchen', display: 'tables' },
  { words: 'Atlas Maps', extra: 'charts  globes', paint: '#3a4a2a', ink: '#e9dcae', font: SERIF, wall: 'posters', display: 'bookTable' },
  { words: 'MOTHER MAYA', extra: 'tortilla kitchen', paint: '#e0a526', ink: '#7a1f1a', font: HEAVY, wall: 'kitchen', display: 'tables' },
  { words: 'Lamp & Shade', extra: 'lighting', paint: '#33363d', ink: '#ffd98a', font: SERIF, wall: 'lamps', display: 'hangingLamps' },
  { words: 'CORNER PRESS', extra: 'papers  sweets', paint: '#c8402c', ink: '#fff3e0', font: SANS, wall: 'groceries', display: 'stock' },
  { words: 'Juniper & Rue', extra: 'herbs  teas', paint: '#6f8f63', ink: '#fbf6e4', font: SERIF, wall: 'bottles', display: 'flowers' },
  { words: 'WESTWIND TOYS', extra: '', paint: '#f0c93a', ink: '#24489a', font: HEAVY, wall: 'groceries', display: 'toys' },
  { words: "Rosa's Trattoria", extra: 'wood oven', paint: '#235c3a', ink: '#f7ead2', font: SERIF, wall: 'bottles', display: 'tables' },
  { words: 'NIGHT OWL', extra: '24 hours', paint: '#191b2c', ink: '#7de0d2', font: HEAVY, wall: 'groceries', display: 'stock' },
  { words: 'Fern & Moss', extra: 'house plants', paint: '#b9b392', ink: '#1c4023', font: SERIF, wall: 'plants', display: 'flowers' },
];
export const BOARD_COUNT = BOARDS.length;

/** The kind of prop that suits the pavement in front of the shop with this name board, or null. */
export function goodsOutside(board) {
  const { wall, display } = BOARDS[board % BOARD_COUNT];
  if (display === 'tables' || wall === 'bakery') return 'cafeTable';
  if (display === 'crates') return 'fruit';
  return wall === 'plants' ? null : 'crates';
}

const ROWS = BOARD_COUNT / COLUMNS;

const numbersOf = (part) => `float[](${BOARDS.map((board) => pictureNumber(board[part]).toFixed(1)).join(', ')})`;

/** GLSL: the lower left corner of a board or a picture on the sheet, its size there, and the pictures that belong to a board. */
export const BOARD_PARS = `
const vec2 BOARD_SIZE = vec2(${1 / COLUMNS}, ${SHEET / ROWS / SHEET_HEIGHT});
const vec2 PICTURE_SIZE = vec2(${1 / COLUMNS}, ${PICTURE_HEIGHT / SHEET_HEIGHT});
const float WALL_OF[${BOARD_COUNT}] = ${numbersOf('wall')};
const float DISPLAY_OF[${BOARD_COUNT}] = ${numbersOf('display')};
vec2 boardCorner(float board) { return vec2(mod(board, ${COLUMNS}.0) * BOARD_SIZE.x, 1.0 - (floor(board / ${COLUMNS}.0) + 1.0) * BOARD_SIZE.y); }
vec2 pictureCorner(float picture) { return vec2(mod(picture, ${COLUMNS}.0), ${PICTURE_ROWS - 1}.0 - floor(picture / ${COLUMNS}.0)) * PICTURE_SIZE; }`;

function paintBoard(context, { words, extra, paint, ink, font }, height, random) {
  context.fillStyle = paint;
  context.fillRect(0, 0, SHEET, height);
  context.strokeStyle = ink;
  context.globalAlpha = 0.55;
  context.lineWidth = 2;
  context.strokeRect(12, 8, SHEET - 24, height - 16);
  context.globalAlpha = 1;
  context.fillStyle = ink;
  context.textBaseline = 'middle';
  context.font = `700 ${height * 0.62}px ${font}`;
  const room = extra ? 640 : 900;
  context.textAlign = extra ? 'left' : 'center';
  context.fillText(words, extra ? 44 : SHEET / 2, height * 0.53, room);
  context.textAlign = 'right';
  context.font = `italic 400 ${height * 0.36}px ${SERIF}`;
  context.fillText(extra, SHEET - 44, height * 0.55, 290);
  for (let i = 0; i < 26; i++) {
    context.fillStyle = `rgba(20, 16, 12, ${0.05 + random() * 0.2})`;
    context.fillRect(random() * SHEET, 0, 1 + random() * 3, height * (0.2 + random() * 0.8));
  }
}

/** All painted name boards and the insides of the shops on one sheet. */
export function createBoardTexture(anisotropy) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [SHEET * COLUMNS, SHEET_HEIGHT];
  const context = canvas.getContext('2d');
  const random = createRandom(12);
  const height = SHEET / ROWS;
  BOARDS.forEach((board, i) => {
    context.setTransform(1, 0, 0, 1, (i % COLUMNS) * SHEET, Math.floor(i / COLUMNS) * height);
    paintBoard(context, board, height, random);
  });
  context.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < PICTURE_COUNT; i++) {
    paintPicture(context, i, { x: (i % COLUMNS) * SHEET, y: SHEET + Math.floor(i / COLUMNS) * PICTURE_HEIGHT, width: SHEET, height: PICTURE_HEIGHT }, random);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.premultiplyAlpha = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** Shops along a building's street front, in its own space: { index, x, z, width } of the middle of each front. */
export function shopUnits(spec) {
  if (!spec.shops) return [];
  const field = createDamageField(spec);
  const bays = new Map(planBays(planCorners(spec.tiers[0])).map((bay) => [Math.round(bay.u / BAY), bay]));
  const units = [];
  for (let index = 0; index < MOST_SHOPS; index++) {
    const own = Array.from({ length: SHOP_BAYS }, (_, i) => bays.get(index * SHOP_BAYS + i));
    if (!own.every((bay) => bay?.isFront && field(bay.a[0], 1.5, bay.a[1]) > 0.5)) continue;
    const [{ a }, middle, { b }] = own;
    units.push({ index, x: Math.min(middle.a[0], middle.b[0]), z: (a[1] + b[1]) / 2, width: Math.abs(b[1] - a[1]) });
  }
  return units;
}

/** What the facade shader needs to know about a row of shops, one digit to the base of 3 each: 0 no shop, 1 closed, 2 still lit. */
export const shopCode = (units, isLit) => 1 + units.reduce((code, { index }) => code + 3 ** index * (isLit(index) ? 2 : 1), 0);
