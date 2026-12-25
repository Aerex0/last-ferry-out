import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { read as readTexture } from 'three/addons/libs/ktx-parse.module.js';
import { download, listFiles } from '../src/assets/download.js';
import { GROUPS } from '../src/assets/groups.js';
import { DECALS, FACADES, MODELS, SKIES, SURFACES } from '../src/assets/manifest.js';

const ROOT = fileURLToPath(new URL('../assets/', import.meta.url));
const SCRIPTS = fileURLToPath(new URL('../scripts/assets/', import.meta.url));
const MEGABYTE = 1e6;
const SECTIONS = { surfaces: SURFACES, decals: DECALS, facades: FACADES, skies: SKIES, models: MODELS };

const entries = Object.values(SECTIONS).flatMap(Object.values);
const files = listFiles(entries);
const credits = readFileSync(join(ROOT, 'CREDITS.md'), 'utf8');
const creditRows = credits.split('\n').filter((line) => line.startsWith('| ['));

const listFolder = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile())
    .map((item) => relative(folder, join(item.parentPath, item.name)).split(sep).join('/'));

test('the assets folder holds exactly the files of the manifest and their small versions, at the sizes it states', () => {
  const expected = files.flatMap(({ url, bytes, small }) => [[url, bytes], ...(small ? [[`small/${url}`, small]] : [])]);
  assert.deepEqual(listFolder(ROOT).filter((url) => url !== 'CREDITS.md').sort(), expected.map(([url]) => url).sort());
  for (const [url, bytes] of expected) assert.equal(statSync(join(ROOT, url)).size, bytes, url);
});

test('every texture with mip levels has a small version, which is the same without its finest level', () => {
  const open = (url) => readTexture(readFileSync(join(ROOT, url)));
  for (const { url, small } of files.filter((file) => file.url.endsWith('.ktx2'))) {
    const texture = open(url);
    assert.equal(Boolean(small), texture.levels.length > 1, url);
    if (!small) continue;
    const half = open(`small/${url}`);
    assert.deepEqual([half.pixelWidth, half.pixelHeight], [texture.pixelWidth / 2, texture.pixelHeight / 2], url);
    assert.deepEqual(half.levels.map(({ levelData }) => levelData.length), texture.levels.slice(1).map(({ levelData }) => levelData.length), url);
    assert.ok(Buffer.from(half.levels[0].levelData).equals(Buffer.from(texture.levels[1].levelData)), url);
  }
});

test('the assets stay small enough to publish', () => {
  for (const { url, bytes } of files) assert.ok(bytes < 20 * MEGABYTE, `${url} has ${bytes} bytes`);
  const total = files.reduce((sum, { bytes, small = 0 }) => sum + bytes + small, 0);
  assert.ok(total < 120 * MEGABYTE, `${total} bytes in all`);
});

test('surfaces, decals and facades know their real size', () => {
  for (const [name, { metres }] of Object.entries({ ...SURFACES, ...DECALS, ...FACADES })) {
    assert.ok(metres.length === 2 && metres.every((side) => side > 0), name);
  }
});

test('models have three levels of detail, each lighter than the one before', () => {
  for (const [name, { triangles, size }] of Object.entries(MODELS)) {
    assert.equal(triangles.length, 3, name);
    assert.ok(triangles[0] > triangles[1] && triangles[1] > triangles[2], `${name}: ${triangles}`);
    assert.ok(size.every((side) => side > 0), name);
  }
});

test('groups name existing assets, and every asset is in a group', () => {
  const grouped = Object.values(GROUPS).flatMap((group) =>
    Object.entries(group).flatMap(([section, names]) => names.map((name) => `${section}/${name}`)));
  const known = Object.entries(SECTIONS).flatMap(([section, group]) => Object.keys(group).map((name) => `${section}/${name}`));
  assert.deepEqual([...new Set(grouped)].sort(), known.sort());
});

test('every original that the scripts use is credited with its author, page and CC0 licence', () => {
  const sources = listFolder(SCRIPTS)
    .filter((name) => name.endsWith('.mjs'))
    .flatMap((name) => readFileSync(join(SCRIPTS, name), 'utf8').match(/'(polyhaven|ambientcg|pbrpx)\/[\w/]+'/g) ?? []);
  for (const source of new Set(sources)) assert.ok(credits.includes(source.slice(1, -1).split('/').at(-1)), `${source} has no credit`);
  for (const row of creditRows) assert.match(row, /^\| \[[^\]]+\]\(https:\/\/\S+\) \| [^|]+ \| \[CC0 1\.0\]\(https:\/\/\S+\) \| [^|]+ \|$/);
});

test('every asset is listed in the credits', () => {
  const used = new Set(creditRows.flatMap((row) => row.split('|')[4].trim().split(', ')));
  for (const [section, group] of Object.entries(SECTIONS)) {
    for (const name of Object.keys(group)) assert.ok(used.has(`${section}/${name}`), `${section}/${name}`);
  }
});

const answers = (context, ...responses) => context.mock.method(globalThis, 'fetch', async () => responses.length > 1 ? responses.shift()() : responses[0]());
const file = (bytes) => () => new Response(new Uint8Array(bytes));

test('a download reports its progress', async (context) => {
  answers(context, file(5000));
  let received = 0;
  const buffer = await download('assets/some.ktx2', 5000, (count) => { received += count; });
  assert.deepEqual([buffer.byteLength, received], [5000, 5000]);
});

test('a download is tried again and takes back what a broken attempt had reported', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  answers(context, () => { throw new TypeError('Failed to fetch'); }, file(2000), file(5000));
  let received = 0;
  const pending = download('assets/some.ktx2', 5000, (count) => { received += count; });
  for (let i = 0; i < 20; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    context.mock.timers.tick(1000);
  }
  assert.equal((await pending).byteLength, 5000);
  assert.equal(received, 5000);
});

test('a download gives up in the end and names the file and the reason', async (context) => {
  const aborted = AbortSignal.abort();
  answers(context, () => new Response('', { status: 404 }));
  await assert.rejects(download('assets/some.ktx2', 10, () => {}, aborted), /assets\/some\.ktx2: the server answered 404/);
  answers(context, file(4));
  await assert.rejects(download('assets/some.ktx2', 10, () => {}, aborted), /ended after 4 of 10 bytes/);
});
