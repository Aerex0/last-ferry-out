import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createShuffle, createVoicePool } from '../src/audio/voices.js';

test('free voices are used before any is cut off', () => {
  const pool = createVoicePool(3);
  const claims = [0, 0.1, 0.2].map((now) => pool.claim(now, 1, 1));
  assert.deepEqual(claims.map(({ index }) => index).sort(), [0, 1, 2]);
  assert.ok(claims.every(({ busy }) => !busy));
  assert.deepEqual(pool.claim(1.05, 1, 1), { index: claims[0].index, busy: false });
});

test('a full pool gives up its least important voice, the one closest to its end first', () => {
  const pool = createVoicePool(3);
  const long = pool.claim(0, 5, 1).index;
  const short = pool.claim(0, 2, 1).index;
  const important = pool.claim(0, 1, 3).index;
  assert.deepEqual(pool.claim(0.5, 4, 2), { index: short, busy: true });
  assert.deepEqual(pool.claim(0.5, 4, 2), { index: long, busy: true });
  assert.notEqual(pool.claim(0.5, 1, 2).index, important);
});

test('a sound that matters less than everything playing is left out', () => {
  const pool = createVoicePool(2);
  pool.claim(0, 1, 3);
  pool.claim(0, 1, 3);
  assert.equal(pool.claim(0.5, 1, 1).index, -1);
  assert.notEqual(pool.claim(1.5, 1, 1).index, -1);
});

test('takes are never repeated back to back', () => {
  const pick = createShuffle();
  const takes = ['a', 'b', 'c'];
  const heard = new Set();
  let previous = null;
  for (let i = 0; i < 100; i++) {
    const take = pick(takes);
    assert.notEqual(take, previous);
    heard.add(take);
    previous = take;
  }
  assert.equal(heard.size, takes.length);
  assert.equal(pick(['only']), 'only');
});
