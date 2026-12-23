import sharp from 'sharp';

export const toLinear = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
export const toSrgb = (value) => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);
const TO_LINEAR = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255));
const LUMINANCE = [0.2126, 0.7152, 0.0722];

/** RGBA bytes, top row first. */
export async function decode(bytes, [width, height]) {
  const { data } = await sharp(bytes, { limitInputPixels: 80_000_000 })
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width, height };
}

/** One channel of `sources` per output channel; a number fills the channel. */
export function pack(sources, [width, height]) {
  const data = Buffer.alloc(width * height * 4);
  sources.forEach((source, channel) => {
    for (let i = channel; i < data.length; i += 4) {
      data[i] = typeof source === 'number' ? source : source.image.data[i - channel + source.channel];
    }
  });
  return { data, width, height };
}

export const createImage = (width, height) => ({ data: Buffer.alloc(width * height * 4), width, height });

/** Copies `image` into `target` with its top left corner at the given pixel, as far as `rows` go. */
export function paste(target, image, [left, top], rows = image.height) {
  for (let y = 0; y < rows; y++) {
    image.data.copy(target.data, ((top + y) * target.width + left) * 4, y * image.width * 4, (y + 1) * image.width * 4);
  }
}

/** Stretches a channel to the full range, ignoring the most extreme one percent. */
export function stretch({ data }, channel) {
  const counts = new Uint32Array(256);
  for (let i = channel; i < data.length; i += 4) counts[data[i]]++;
  const edge = data.length / 400;
  let low = 0;
  let high = 255;
  for (let sum = counts[0]; sum < edge; sum += counts[++low]);
  for (let sum = counts[255]; sum < edge; sum += counts[--high]);
  const scale = 255 / Math.max(1, high - low);
  for (let i = channel; i < data.length; i += 4) data[i] = Math.min(255, Math.max(0, (data[i] - low) * scale));
}

export function meanColour({ data }) {
  const sum = [0, 0, 0];
  let weight = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] / 255;
    for (let c = 0; c < 3; c++) sum[c] += TO_LINEAR[data[i + c]] * alpha;
    weight += alpha;
  }
  return sum.map((value) => value / weight);
}

const GRID = 32;
const BLUR = Float32Array.from({ length: 13 }, (_, i) => Math.exp(-((i - 6) ** 2) / 18));

/** Average colour around each cell of a coarse grid that wraps like the texture does. */
function broadColour({ data, width, height }) {
  let grid = new Float32Array(GRID * GRID * 3);
  const cell = (width * height) / (GRID * GRID);
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y * GRID) / height) * GRID;
    for (let x = 0; x < width; x++) {
      const to = (row + Math.floor((x * GRID) / width)) * 3;
      const from = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) grid[to + c] += TO_LINEAR[data[from + c]] / cell;
    }
  }
  const total = BLUR.reduce((sum, weight) => sum + weight, 0);
  for (const [stepX, stepY] of [[1, 0], [0, 1]]) {
    const blurred = new Float32Array(grid.length);
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        BLUR.forEach((weight, i) => {
          const from = (((y + stepY * (i - 6) + GRID) % GRID) * GRID + ((x + stepX * (i - 6) + GRID) % GRID)) * 3;
          for (let c = 0; c < 3; c++) blurred[(y * GRID + x) * 3 + c] += (grid[from + c] * weight) / total;
        });
      }
    }
    grid = blurred;
  }
  return grid;
}

function sampleGrid(grid, u, v, c) {
  const x = u * GRID - 0.5 + GRID;
  const y = v * GRID - 0.5 + GRID;
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const at = (column, row) => grid[((row % GRID) * GRID + (column % GRID)) * 3 + c];
  const [fx, fy] = [x - x0, y - y0];
  const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
  const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}

/**
 * Colour correction in linear light.
 * even: 0..1, removes broad light and dark patches that would betray the repeat.
 * saturation: 0 is grey.
 * mean: average linear colour to end up with, or only its brightness.
 */
export function grade(image, { even = 0, saturation = 1, mean }) {
  const { data, width, height } = image;
  const before = meanColour(image);
  const broad = even > 0 ? broadColour(image) : null;
  const grey = LUMINANCE.reduce((sum, weight, c) => sum + weight * before[c], 0);
  const base = before.map((value) => grey + (value - grey) * saturation);
  const target = Array.isArray(mean) ? mean : base.map((value) => value * (mean ? mean / grey : 1));
  const colour = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        colour[c] = TO_LINEAR[data[i + c]];
        if (broad) colour[c] *= (before[c] / sampleGrid(broad, (x + 0.5) / width, (y + 0.5) / height, c)) ** even;
      }
      const luminance = colour[0] * LUMINANCE[0] + colour[1] * LUMINANCE[1] + colour[2] * LUMINANCE[2];
      for (let c = 0; c < 3; c++) {
        const relative = (luminance + (colour[c] - luminance) * saturation) / base[c];
        data[i + c] = 255 * toSrgb(Math.min(1, Math.max(0, target[c] * relative)));
      }
    }
  }
  return image;
}

/** Moves a grey mask into the alpha of `image`. With `below`, the mask is a height map and everything under that height stays. */
export function cutOut(image, mask, below) {
  for (let i = 0; i < image.data.length; i += 4) {
    const depth = below ? (below - mask.data[i] / 255) / 0.03 : mask.data[i] / 255;
    image.data[i + 3] = 255 * Math.min(1, Math.max(0, depth));
  }
}

/** Spreads the colours around an outline into the empty parts, so that smaller mipmaps do not pick up a fringe. */
export function bleed(image) {
  const levels = [Float32Array.from(image.data, (value, i) => (i % 4 === 3 ? value : value * image.data[i | 3] / 255))];
  let [width, height] = [image.width, image.height];
  while (width > 1 && height > 1) {
    const from = levels.at(-1);
    const half = new Float32Array((width / 2) * (height / 2) * 4);
    for (let i = 0; i < from.length; i++) {
      const x = (i >> 2) % width;
      const y = Math.floor((i >> 2) / width);
      half[((y >> 1) * (width / 2) + (x >> 1)) * 4 + (i & 3)] += from[i] / 4;
    }
    levels.push(half);
    [width, height] = [width / 2, height / 2];
  }
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3] > 127) continue;
    const x = (i / 4) % image.width;
    const y = Math.floor(i / 4 / image.width);
    const at = (level) => ((y >> level) * (image.width >> level) + (x >> level)) * 4;
    const level = levels.findIndex((texels, l) => l > 0 && texels[at(l) + 3] > 2);
    if (level < 0) continue;
    for (let c = 0; c < 3; c++) image.data[i + c] = (levels[level][at(level) + c] * 255) / levels[level][at(level) + 3];
  }
}
