import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as manifest from '../src/assets/manifest.js';
import { depthOf, STACKS, zoneOf } from '../src/world/photos/photoLayers.js';
import { DECAL_PARS, ROAD_PARS, SURFACE_PARS } from '../src/world/surfaces.js';

const SECTIONS = { surface: 'surfaces', facade: 'facades', decal: 'decals' };
const constantOf = (name) => name.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase();

test('every photo in the stacks exists and some zone fetches it', () => {
  for (const { kind, places } of Object.values(STACKS)) {
    const section = SECTIONS[kind];
    for (const { name } of places) {
      assert.ok(manifest[section.toUpperCase()][name], `${section} have no ${name}`);
      assert.ok(zoneOf(section, name), `no zone fetches ${name}`);
    }
  }
});

test('what the first street shows is fetched before it is built', () => {
  for (const [section, names] of Object.entries({
    surfaces: ['asphalt', 'pavement', 'concrete', 'brick', 'rust'], facades: ['curtain', 'stone', 'brick', 'shopsA'], decals: ['potholes', 'arrow', 'linesYellow'], skies: ['downtown'],
  })) for (const name of names) assert.equal(zoneOf(section, name), 'downtown', name);
});

test('shaders know every photo by name, and no two photos cover each other', () => {
  for (const [pars, { places }] of [[SURFACE_PARS, STACKS.Surface], [ROAD_PARS, STACKS.Road], [DECAL_PARS, STACKS.Decal]]) {
    for (const { name, layer } of places) assert.ok(pars.includes(`const int ${constantOf(name)} = ${layer};`), name);
  }
  for (const stack of Object.values(STACKS)) {
    assert.equal(new Set(stack.places.map(({ layer, u, v }) => `${layer} ${u} ${v}`)).size, stack.places.length);
    assert.equal(new Set(stack.places.map(({ layer }) => layer)).size, depthOf(stack));
  }
});
