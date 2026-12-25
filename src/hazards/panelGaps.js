import * as THREE from 'three';
import { END, beside } from './carNets.js';

/** Metres that a texel covers, and the height at which the picture of the sides begins. */
const TEXEL = 0.0117;
const LOWEST = 0.1;
/** Size of the picture in texels: the sides unrolled from nose to tail in `SIDE_ROWS`, bonnet, roof and boot above them. */
const SIZE = [Math.ceil(END / TEXEL), 204];
const SIDE_ROWS = 122;
const NOSE = -2.3;
/** Steps of the distance per metre, and the farthest one that a byte holds. */
const STEPS = 2000;
const FARTHEST = 0.0635;

const beyond = 0.4;
const door = (points) => points.map(([z, y]) => [beside(z), y]);
const FRONT_DOOR = door([[-0.7, 1.367], [-0.72, 1.04], [-0.81, 0.985], [-0.86, 0.86], [-0.875, 0.68], [-0.86, 0.45], [-0.835, 0.33], [-0.78, 0.285], [0.24, 0.275], [0.285, 0.288], [0.3, 0.33], [0.3, 1.367]]);
const REAR_DOOR = door([[0.3, 1.367], [0.3, 0.33], [0.315, 0.288], [0.36, 0.275], [0.88, 0.285], [0.925, 0.31], [0.94, 0.4], [0.98, 0.53], [1.06, 0.65], [1.15, 0.74], [1.205, 0.84], [1.222, 0.96], [1.205, 1.05], [1.205, 1.367]]);
const FRONT_BUMPER = [[-beyond, 0.586], [0.44, 0.582], [0.97, 0.626], [1.16, 0.605], [1.3, 0.555], [1.34, 0.48], [1.34, -beyond], [-beyond, -beyond]];
const REAR_BUMPER = [[END + beyond, 0.66], [5.46, 0.66], [5, 0.655], [4.84, 0.64], [4.71, 0.595], [4.67, 0.52], [4.66, -beyond], [END + beyond, -beyond]];
const BONNET_EDGE = [[-beyond, 0.752], [0.4, 0.756], [0.5, 0.774], [0.97, 0.829], [1.02, 2], [-beyond, 2]];
const BOOT_FACE = [[END + beyond, 0.66], [5.455, 0.66], [5.445, 0.93], [5.42, 2], [END + beyond, 2]];
const FUEL_FLAP = door([[1.53, 0.785], [1.67, 0.785], [1.685, 0.8], [1.685, 0.92], [1.67, 0.935], [1.53, 0.935], [1.515, 0.92], [1.515, 0.8]]);
const BONNET = [[-3, -beyond], [-3, 0.8], [-1.95, 0.79], [-1.5, 0.765], [-1.05, 0.735], [-0.945, 0.71], [-0.955, 0.55], [-1.005, 0.3], [-1.045, 0], [-1.045, -beyond]];
const BOOT_LID = [[1.79, -beyond], [1.78, 0.2], [1.735, 0.5], [1.725, 0.6], [1.77, 0.63], [2.2, 0.585], [3, 0.55], [3, -beyond]];
const ROOF_PANEL = [[-0.6, -beyond], [-0.6, 0.468], [1.4, 0.468], [1.4, -beyond]];

/** Outlines of the panels by channel: those of one channel lie apart, so that the gap between two panels is never drawn half. */
const SIDE_PANELS = [[FRONT_DOOR], [REAR_DOOR], [FRONT_BUMPER, REAR_BUMPER], [BONNET_EDGE, BOOT_FACE, FUEL_FLAP]];
const DECK_PANELS = [[BONNET], [BOOT_LID], [ROOF_PANEL], []];

/** Metres from a point into a closed outline, negative outside of it. */
function depthIn(outline, x, y) {
  let nearest = Infinity;
  let isInside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const from = outline[j];
    const to = outline[i];
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const share = Math.max(0, Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy)));
    const offX = from[0] + dx * share - x;
    const offY = from[1] + dy * share - y;
    nearest = Math.min(nearest, offX * offX + offY * offY);
    if (from[1] > y !== to[1] > y && x < from[0] + ((y - from[1]) / dy) * dx) isInside = !isInside;
  }
  return isInside ? Math.sqrt(nearest) : -Math.sqrt(nearest);
}

/** Texels that an outline and its surroundings take up along one axis of a picture that starts at `start`. */
function reach(outline, axis, start, count) {
  const texels = outline.map((point) => (point[axis] - start) / TEXEL);
  return [Math.max(0, Math.floor(Math.min(...texels) - 7)), Math.min(count - 1, Math.ceil(Math.max(...texels) + 7))];
}

function draw(data, outline, channel, { firstRow, rows, left, bottom }) {
  const [fromX, toX] = reach(outline, 0, left, SIZE[0]);
  const [fromY, toY] = reach(outline, 1, bottom, rows);
  for (let y = fromY; y <= toY; y++) {
    for (let x = fromX; x <= toX; x++) {
      const depth = depthIn(outline, left + (x + 0.5) * TEXEL, bottom + (y + 0.5) * TEXEL);
      const at = ((firstRow + y) * SIZE[0] + x) * 4 + channel;
      data[at] = Math.max(data[at], Math.round(128 + Math.max(-FARTHEST, Math.min(FARTHEST, depth)) * STEPS));
    }
  }
}

let picture;

/** The gaps between the panels of a car as distances to them, one picture for every body. */
export function panelGaps() {
  if (picture) return picture;
  const data = new Uint8Array(SIZE[0] * SIZE[1] * 4);
  SIDE_PANELS.forEach((outlines, channel) => outlines.forEach((outline) => draw(data, outline, channel, { firstRow: 0, rows: SIDE_ROWS, left: 0, bottom: LOWEST })));
  DECK_PANELS.forEach((outlines, channel) => outlines.forEach((outline) => draw(data, outline, channel, { firstRow: SIDE_ROWS, rows: SIZE[1] - SIDE_ROWS, left: NOSE, bottom: 0 })));
  picture = new THREE.DataTexture(data, ...SIZE);
  picture.magFilter = picture.minFilter = THREE.LinearFilter;
  picture.needsUpdate = true;
  return picture;
}

/** GLSL: metres from the nearest gap, for a place round the side of the car or, on top of it, [z, x]. */
export const GAP_PARS = /* glsl */ `
  uniform sampler2D uPanelGaps;
  float gapAt(vec2 at, bool isDeck, bool isRight) {
    vec2 spot = isDeck ? vec2(at.x - ${NOSE.toFixed(1)}, clamp(abs(at.y), 0.006, 0.94)) : vec2(at.x, clamp(at.y - ${LOWEST.toFixed(1)}, 0.006, ${(SIDE_ROWS * TEXEL - 0.006).toFixed(3)}));
    if (isDeck) spot.y += ${(SIDE_ROWS * TEXEL).toFixed(4)};
    vec4 depths = abs(texture2D(uPanelGaps, spot / vec2(${(SIZE[0] * TEXEL).toFixed(4)}, ${(SIZE[1] * TEXEL).toFixed(4)})) * 255.0 - 128.0) / ${STEPS.toFixed(1)};
    bool hasFlap = isDeck || isRight || at.x < 4.45 || at.x > 4.75;
    return min(min(depths.x, depths.y), hasFlap ? min(depths.z, depths.w) : depths.z);
  }`;
