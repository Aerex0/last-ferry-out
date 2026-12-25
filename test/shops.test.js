import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRandom } from '../src/core/math.js';
import { BOARD_COUNT, BOARD_PARS, goodsOutside } from '../src/world/buildings/shopfronts.js';
import { paintPicture, PICTURE_COUNT, pictureNumber } from '../src/world/buildings/shopInteriors.js';

const picturesOf = (part) => BOARD_PARS.match(new RegExp(`${part}_OF\\[\\d+\\] = float\\[\\]\\((.*)\\)`))[1].split(', ').map(Number);

/** Counts what is drawn and notices numbers that a canvas would silently ignore. */
function createCanvasStub() {
  const drawn = { shapes: 0 };
  const gradient = { addColorStop() {} };
  const known = { createLinearGradient: () => gradient, createRadialGradient: () => gradient };
  const context = new Proxy({}, {
    get: (_, name) => known[name] ?? ((...values) => {
      assert.ok(values.every((value) => typeof value !== 'number' || Number.isFinite(value)), `${String(name)}(${values})`);
      if (['fill', 'stroke', 'fillRect'].includes(name)) drawn.shapes++;
    }),
    set: () => true,
  });
  return { context, drawn };
}

test('every named shop has something on its walls', () => {
  const walls = picturesOf('WALL');
  assert.equal(walls.length, BOARD_COUNT);
  assert.ok(walls.every((picture) => picture >= 0));
  assert.ok(new Set(walls).size >= 10);
  assert.equal(picturesOf('DISPLAY').length, BOARD_COUNT);
});

test('only shops that sell books or paper are lined with bookshelves', () => {
  assert.equal(picturesOf('WALL').filter((picture) => picture === pictureNumber('books')).length, 2);
});

test('what stands outside suits the trade', () => {
  const walls = picturesOf('WALL');
  const outside = (wall) => walls.flatMap((picture, board) => (picture === pictureNumber(wall) ? [goodsOutside(board)] : []));
  assert.ok([...outside('kitchen'), ...outside('bakery')].every((kind) => kind === 'cafeTable'));
  assert.ok([...outside('clothes'), ...outside('tools'), ...outside('books')].every((kind) => kind === 'crates'));
  assert.ok(outside('plants').every((kind) => kind === null));
  assert.equal(Array.from({ length: BOARD_COUNT }, (_, board) => goodsOutside(board)).filter((kind) => kind === 'fruit').length, 1);
});

test('every picture of a shop can be painted', () => {
  for (let number = 0; number < PICTURE_COUNT; number++) {
    const { context, drawn } = createCanvasStub();
    paintPicture(context, number, { x: 0, y: 0, width: 1024, height: 216 }, createRandom(3));
    assert.ok(drawn.shapes > 10, `picture ${number} is empty`);
  }
});
