import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SURFACE_NAMES, SURFACE_PARS } from '../src/world/surfaces.js';

test('every named surface has a shader function in metres', () => {
  for (const name of SURFACE_NAMES) assert.ok(SURFACE_PARS.includes(`Surface ${name}Surface(vec2 at, float mottle)`), name);
});
