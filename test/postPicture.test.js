import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { installEmissiveMask } from '../src/post/emissiveMask.js';
import { float } from '../src/post/glslNumber.js';
import { pictureSize } from '../src/post/resolution.js';

const FULL_HD = [1920, 1080];

test('the canvas matches the screen pixel for pixel at native resolution', () => {
  assert.deepEqual(pictureSize(...FULL_HD, { pixelRatio: 1, supersampling: 1, deviceRatio: 1 }), {
    width: 1920, height: 1080, canvasWidth: 1920, canvasHeight: 1080,
  });
});

test('supersampling draws a larger picture without growing the canvas', () => {
  assert.deepEqual(pictureSize(...FULL_HD, { pixelRatio: 1, supersampling: 1.25, deviceRatio: 1 }), {
    width: 2400, height: 1350, canvasWidth: 1920, canvasHeight: 1080,
  });
});

test('supersampling gives way on large screens but never goes below them', () => {
  const large = pictureSize(2560, 1440, { pixelRatio: 1, supersampling: 1.25, deviceRatio: 1 });
  assert.ok(large.width * large.height <= 2880 * 1620 * 1.001);
  const huge = pictureSize(3840, 2160, { pixelRatio: 1, supersampling: 1.25, deviceRatio: 1 });
  assert.deepEqual([huge.width, huge.height], [3840, 2160]);
});

test('a low pixel ratio shrinks picture and canvas together', () => {
  const { width, canvasWidth } = pictureSize(...FULL_HD, { pixelRatio: 2 / 3, supersampling: 1, deviceRatio: 1 });
  assert.equal(width, 1280);
  assert.equal(canvasWidth, 1280);
});

test('the emissive mask is added to the materials once', () => {
  installEmissiveMask();
  const once = THREE.ShaderChunk.dithering_fragment;
  installEmissiveMask();
  assert.equal(THREE.ShaderChunk.dithering_fragment, once);
  assert.ok(once.includes('gl_FragColor.a = 2.0'));
});

test('shader numbers always read as floats', () => {
  assert.equal(float(35), '35.0');
  assert.equal(float(0), '0.0');
  assert.equal(float(0.25), '0.25');
  assert.equal(float(1e-7), '1e-7');
});
