import assert from 'node:assert/strict';
import { test } from 'node:test';
import { focusStep, nextIndex } from '../src/ui/menuFocus.js';

test('focus goes round the controls of a menu', () => {
  assert.equal(nextIndex(2, 1, 3), 0);
  assert.equal(nextIndex(0, -1, 3), 2);
  assert.equal(nextIndex(-1, 1, 3), 0);
  assert.equal(nextIndex(-1, -1, 3), 2);
});

test('left and right move a slider, not the focus', () => {
  assert.equal(focusStep({ code: 'ArrowRight' }, true), 0);
  assert.equal(focusStep({ code: 'ArrowRight' }, false), 1);
  assert.equal(focusStep({ code: 'ArrowDown' }, true), 1);
  assert.equal(focusStep({ code: 'Tab', shiftKey: true }, true), -1);
});

test('a steering key still held when a run ends does not move the focus', () => {
  assert.equal(focusStep({ code: 'ArrowLeft', repeat: true }, false), 0);
});
