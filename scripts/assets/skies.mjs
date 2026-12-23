import { FloatType } from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { encode } from './ktx2.mjs';
import { readOriginal } from './originals.mjs';
import { writeAsset } from './output.mjs';

const LUMINANCE = [0.2126, 0.7152, 0.0722];
const SUN_COLUMN = 0.25;
const round = (value) => Number(value.toFixed(3));
const luminanceAt = (data, i) => data[i] * LUMINANCE[0] + data[i + 1] * LUMINANCE[1] + data[i + 2] * LUMINANCE[2];

async function openRadiance(key) {
  const bytes = await readOriginal(key);
  const { data, width, height } = new HDRLoader().setDataType(FloatType).parse(new Uint8Array(bytes).buffer);
  return { data, width, height };
}

/** Box filter by a whole number, which is all that halving a 2:1 panorama needs. */
function shrink({ data, width, height }, factor) {
  const small = { width: width / factor, height: height / factor, data: new Float32Array((width * height * 4) / factor ** 2) };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const to = (Math.floor(y / factor) * small.width + Math.floor(x / factor)) * 4;
      for (let c = 0; c < 4; c++) small.data[to + c] += data[(y * width + x) * 4 + c] / factor ** 2;
    }
  }
  return small;
}

/** Brightest spot of a panorama, looked for on a small copy so that a single hot pixel does not win. */
function findSun(image) {
  const small = shrink(image, 8);
  let brightest = 0;
  for (let i = 0; i < small.data.length; i += 4) if (luminanceAt(small.data, i) > luminanceAt(small.data, brightest)) brightest = i;
  const pixel = brightest / 4;
  return { column: ((pixel % small.width) + 0.5) / small.width, row: (Math.floor(pixel / small.width) + 0.5) / small.height };
}

function roll({ data, width, height }, columns) {
  const rolled = new Float32Array(data.length);
  for (let y = 0; y < height; y++) {
    const row = data.subarray(y * width * 4, (y + 1) * width * 4);
    const shift = ((columns % width) + width) % width;
    rolled.set(row.subarray(0, (width - shift) * 4), (y * width + shift) * 4);
    rolled.set(row.subarray((width - shift) * 4), y * width * 4);
  }
  return { data: rolled, width, height };
}

/** Colours the picture, scales it to an average brightness of one and keeps every pixel below `limit` without changing its hue. */
function expose({ data, width, height }, { tint = [1, 1, 1], saturation = 1, limit }) {
  let sum = 0;
  let weight = 0;
  for (let y = 0; y < height; y++) {
    const area = Math.sin(((y + 0.5) / height) * Math.PI);
    for (let x = 0; x < width; x++) {
      sum += Math.min(luminanceAt(data, (y * width + x) * 4), 8) * area;
      weight += area;
    }
  }
  const result = new Float32Array(data.length);
  const scale = weight / sum;
  for (let i = 0; i < data.length; i += 4) {
    const grey = luminanceAt(data, i);
    for (let c = 0; c < 3; c++) result[i + c] = Math.max(0, grey + (data[i + c] - grey) * saturation) * scale * tint[c];
    const peak = Math.max(result[i], result[i + 1], result[i + 2]);
    if (peak > limit) for (let c = 0; c < 3; c++) result[i + c] *= limit / peak;
    result[i + 3] = 1;
  }
  return { data: result, width, height };
}

export async function buildSky(name, { from, resolution = '2k', ...colour }) {
  const original = await openRadiance(`${from}/${resolution}/hdr`);
  const sun = findSun(original);
  const turned = roll(original, Math.round((SUN_COLUMN - sun.column) * original.width));
  const elevation = (0.5 - sun.row) * Math.PI;
  const save = async (suffix, image) =>
    writeAsset(`skies/${name}-${suffix}.ktx2`, await encode(image, { kind: 'radiance' }));
  const [background, lighting] = await Promise.all([
    save('background', expose(turned, { ...colour, limit: 400 })),
    save('lighting', expose(shrink(turned, 2), { ...colour, limit: 12 })),
  ]);
  return { background, lighting, sunDirection: [0, round(Math.sin(elevation)), round(-Math.cos(elevation))] };
}
