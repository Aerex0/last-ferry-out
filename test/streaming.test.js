import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VIEW } from '../src/config.js';
import { firstChunk, lastChunk, nextMissingChunk, SLOT_COUNT, slotOf } from '../src/world/streaming.js';

const fill = (held, s) => {
  const built = [];
  for (let index = nextMissingChunk(held, s); index !== null; index = nextMissingChunk(held, s)) {
    held[slotOf(index)] = index;
    built.push(index);
  }
  return built;
};

test('every visible range fits in the slots', () => {
  for (let s = 0; s < 500; s += 0.5) assert.ok(lastChunk(s) - firstChunk(s) < SLOT_COUNT);
});

test('filling ends right next to a chunk boundary', () => {
  for (const s of [-1e-14, VIEW.chunkLength - 1e-14, VIEW.chunkLength + 1e-14]) {
    assert.ok(lastChunk(s) - firstChunk(s) < SLOT_COUNT);
    assert.equal(fill([], s).length, SLOT_COUNT);
  }
});

test('initial fill covers the view, nearest chunk first', () => {
  const built = fill([], 0);
  assert.equal(built[0], 0);
  assert.equal(Math.min(...built), firstChunk(0));
  assert.equal(Math.max(...built), lastChunk(0));
});

test('advancing only builds the newly visible chunks', () => {
  const held = [];
  fill(held, 0);
  assert.deepEqual(fill(held, VIEW.chunkLength), [lastChunk(VIEW.chunkLength)]);
});
