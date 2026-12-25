import { clamp, lerp } from '../core/math.js';
import { ARCH_RADIUS, AXLES, archTop, createShell } from './wreckShell.js';

/** The box inside the lower body from which its walls are looked for: its half width and its ends. */
const CORE = { half: 0.5, nose: -1.78, tail: 1.8 };
/** Places round the car, in metres from the middle of the nose to the middle of the tail; a round corner takes `TURN` of them. */
const TURN = 0.7;
const SIDE = CORE.half + TURN;
const SIDE_END = SIDE + CORE.tail - CORE.nose;
const REAR = SIDE_END + TURN;
export const END = REAR + CORE.half;

export const beside = (z) => SIDE + z - CORE.nose;
const frontCorner = (degrees) => CORE.half + (degrees / 90) * TURN;

/** Where a wall is looked for at a place round the car: from [x, z] towards [dx, dz]. */
function outlook(place) {
  if (place <= CORE.half) return { x: place, z: CORE.nose, dx: 0, dz: -1 };
  if (place < SIDE) {
    const turn = ((place - CORE.half) / TURN) * (Math.PI / 2);
    return { x: CORE.half, z: CORE.nose, dx: Math.sin(turn), dz: -Math.cos(turn) };
  }
  if (place <= SIDE_END) return { x: CORE.half, z: place - SIDE + CORE.nose, dx: 1, dz: 0 };
  if (place < REAR) {
    const turn = ((place - SIDE_END) / TURN) * (Math.PI / 2);
    return { x: CORE.half, z: CORE.tail, dx: Math.cos(turn), dz: Math.sin(turn) };
  }
  return { x: END - place, z: CORE.tail, dx: 0, dz: 1 };
}

/** A line of a net: its place and the coarsest level of detail that still has it. */
const line = (at, level) => ({ at, level });

const ARCH_STEPS = 12;
const overArch = (axle) => [
  line(beside(axle - ARCH_RADIUS - 0.006), 2),
  ...Array.from({ length: ARCH_STEPS + 1 }, (_, i) => line(beside(axle - ARCH_RADIUS * Math.cos((i / ARCH_STEPS) * Math.PI)), i % 4 === 0 ? 2 : i % 2 === 0 ? 1 : 0)),
  line(beside(axle + ARCH_RADIUS + 0.006), 2),
];
/** They run on over the bonnet to the windscreen, whose edge is the seventh. */
const FRONT = [line(0, 2), line(0.13, 0), line(0.26, 1), line(0.38, 1), line(0.5, 2), line(frontCorner(15), 0), line(frontCorner(30), 2), line(frontCorner(45), 2), line(frontCorner(60), 2)];
const BACK = FRONT.map(({ at, level }) => line(END - at, level)).reverse();
const DOORS = [[-0.9, 0], [-0.78, 2], [-0.66, 2], [-0.5, 0], [-0.32, 1], [-0.12, 0], [0.07, 1], [0.24, 2], [0.36, 2], [0.52, 0], [0.7, 1], [0.84, 0]].map(([z, level]) => line(beside(z), level));
/** Every upright line of the lower body. */
const AROUND = [...FRONT, line(frontCorner(75), 1), line(SIDE, 0), ...overArch(AXLES[0]), ...DOORS, ...overArch(AXLES[1]), line(SIDE_END, 0), line(END - frontCorner(75), 1), ...BACK];

const indexAt = (place) => AROUND.findIndex(({ at }) => Math.abs(at - place) < 1e-6);
const NOSE_CORNER = FRONT.length - 1;
const TAIL_CORNER = AROUND.length - BACK.length;
const overRearWheel = (step) => AXLES[1] - ARCH_RADIUS * Math.cos((step / ARCH_STEPS) * Math.PI);
const CABIN_FRONT = indexAt(beside(-0.78));
const CABIN_REAR = indexAt(beside(overRearWheel(8)));

/** The level lines of the lower body and of the cabin, by the coarsest level of detail that has them. */
const WALL_LEVELS = [2, 0, 1, 1, 2, 1, 2, 0, 1, 2, 0, 2];
const HOUSE_LEVELS = [2, 2, 0, 1, 0, 2, 1, 2];
/** Where the heights of the level lines are given. */
const STATIONS = [0, 0.5, 1.15, 2, 4, 4.75, 5.4, END];

function heightsAt(rows, place) {
  let i = 0;
  while (i < STATIONS.length - 2 && place > STATIONS[i + 1]) i++;
  const share = clamp((place - STATIONS[i]) / (STATIONS[i + 1] - STATIONS[i]), 0, 1);
  const eased = share * share * (3 - 2 * share);
  return rows.map((row) => lerp(row[i], row[i + 1], eased));
}

/** Above a wheel the lower lines are squeezed into what the opening leaves of the wall. */
function clearOfWheel(heights, z) {
  const floor = archTop(z);
  if (!floor) return heights;
  const squeezed = heights.length - 2;
  const [low, high] = [heights[0], heights[squeezed]];
  return heights.map((y, row) => (row < squeezed ? lerp(floor, high, (y - low) / (high - low)) : y));
}

/** Height at which the skin, looked for from [x, z] towards [dx, dz], has turned up by `turned`: where a wall goes over into a deck. */
function edgeHeight(skin, { x, z, dx, dz }, turned, low, high) {
  for (let i = 0; i < 12; i++) {
    const y = (low + high) / 2;
    const [, up] = skin.normal(skin.reach([x, y, z], [dx, 0, dz]));
    if (up > turned) high = y;
    else low = y;
  }
  return (low + high) / 2;
}

function wallColumn({ lower, deckAt }, rows, place) {
  const look = outlook(place);
  const { x, z, dx, dz } = look;
  const heights = clearOfWheel(heightsAt(rows, place), place > SIDE && place < SIDE_END ? z : 0);
  const edge = edgeHeight(lower, look, 0.7, 0.6, deckAt(x + dx * 0.2, z + dz * 0.2));
  const below = heights.map((y) => Math.min(y, edge - 0.012));
  return [...below, lerp(below.at(-1), edge, 0.6), edge].map((y) => lower.reach([x, y, z], [dx, 0, dz]));
}

const transpose = (columns) => columns[0].map((_, row) => columns.map((column) => column[row]));
const plan = ([x, , z]) => [x, z];
const mixed = (a, b, t) => a.map((value, i) => lerp(value, b[i], t));

function shares(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return lengths.map((length) => length / lengths.at(-1));
}

/** Fills the plan between four edges, given from the middle of the car outwards and from front to rear, and lifts it onto the skin. */
function spread(skin, front, rear, outer, inside) {
  const [frontPlan, rearPlan, outerPlan] = [front, rear, outer].map((edge) => edge.map(plan));
  const [frontShares, rearShares, along] = [frontPlan, rearPlan, outerPlan].map(shares);
  return outer.map((_, row) => front.map((_, i) => {
    if (row === 0) return front[i];
    if (row === outer.length - 1) return rear[i];
    if (i === front.length - 1) return outer[row];
    const back = along[row];
    const out = lerp(frontShares[i], rearShares[i], back);
    const lengthwise = mixed(frontPlan[i], rearPlan[i], back);
    const across = mixed(mixed(frontPlan[0], rearPlan[0], back), outerPlan[row], out);
    const corners = mixed(mixed(frontPlan[0], frontPlan.at(-1), out), mixed(rearPlan[0], rearPlan.at(-1), out), back);
    const [x, z] = lengthwise.map((value, axis) => value + across[axis] - corners[axis]);
    return skin.reach([x, inside, z], [0, 1, 0]);
  }));
}

/** The lines of a screen from its middle to its pillar: how far out they stand, and how far round to the side they face. */
const SCREEN = [[0, 0], [0.13, 0], [0.27, 0], [0.4, 0], [0.53, 0.08], [0.65, 0.22], [0.735, 0.5], [0.775, 0.8]];
const PILLAR = SCREEN.at(-1)[0];

/** The upright lines of the cabin: { foot: [x, z], top: [x, z], turn, isRear }. */
function cabinLines({ sideLines }) {
  const alongside = (z) => {
    let i = 0;
    while (i < sideLines.length - 2 && z > sideLines[i + 1][0]) i++;
    const [[from, foot, top], [to, nextFoot, nextTop]] = [sideLines[i], sideLines[i + 1]];
    const share = clamp((z - from) / (to - from), 0, 1);
    return [lerp(foot, nextFoot, share), lerp(top, nextTop, share)];
  };
  const screen = (isRear) => ([x, turn]) => {
    const [, foot, top] = sideLines.at(isRear ? -1 : 0);
    const ahead = 1 - (x / PILLAR) ** 2;
    return { foot: [x, foot + (isRear ? 0.12 : -0.2) * ahead], top: [x * 0.735, top + (isRear ? 0.06 : -0.1) * ahead], turn, isRear };
  };
  const side = ({ at }) => {
    const z = at - SIDE + CORE.nose;
    const [foot, top] = alongside(z);
    const turn = z < -0.6 ? 1.2 : lerp(Math.PI / 2, 0.785, clamp((z - 1.2) / 0.35, 0, 1));
    return { foot: [0.79, foot], top: [0.58, top], turn, isRear: z > 1.2 };
  };
  return [...SCREEN.map(screen(false)), ...AROUND.slice(CABIN_FRONT + 1, CABIN_REAR).map(side), ...SCREEN.map(screen(true)).reverse()];
}

function cabinColumn({ cabin, deckAt, roofAt }, { windows }, { foot, top, turn, isRear }) {
  const [dx, dz] = [Math.sin(turn), isRear ? Math.cos(turn) : -Math.cos(turn)];
  const from = ([x, z]) => ({ x: x - dx * 0.35, z: z - dz * 0.35, dx, dz });
  const on = (y, share) => {
    const { x, z } = from(mixed(foot, top, share));
    return cabin.reach([x, y, z], [dx, 0, dz]);
  };
  let base = on(0.95, 0);
  for (let i = 0; i < 4; i++) base = on(deckAt(base[0], base[2]) + 0.004, 0);
  const [, steep] = cabin.normal(on(windows.eaves - 0.12, 0.8));
  const eaves = from(top);
  const end = edgeHeight(cabin, eaves, (steep + 1) / 2, windows.eaves - 0.12, roofAt(eaves.x, eaves.z) - 0.003);
  const [sill, head] = turn < 0.7 ? windows.screen : windows.side;
  const [low, high] = [base[1] + sill, end - head];
  const heights = [base[1], low, lerp(low, high, 0.28), lerp(low, high, 0.55), lerp(low, high, 0.8), high, lerp(high, end, 0.5), end];
  return heights.map((y) => on(y, (y - base[1]) / (end - base[1])));
}

/** Columns and rows at which parts of the bodywork begin and end, within the nets. */
const windowLine = (z) => SCREEN.length + indexAt(beside(z)) - CABIN_FRONT - 1;
const HOUSE_WIDTH = SCREEN.length * 2 + CABIN_REAR - CABIN_FRONT - 1;
const FACE_END = indexAt(0.5);
const LAST = AROUND.length - 1;
export const PLACES = {
  grille: { rows: [6, 8], columns: [0, indexAt(0.38)] },
  intake: { rows: [2, 3], columns: [0, FACE_END] },
  headlamp: { rows: [6, 9], columns: [FACE_END, NOSE_CORNER] },
  frontBumper: { rows: [0, 6], columns: [0, NOSE_CORNER] },
  tailLamp: { rows: [6, 9], columns: [TAIL_CORNER, LAST - FACE_END] },
  windscreen: { rows: [1, 5], columns: [0, SCREEN.length - 2] },
  frontWindow: { rows: [1, 5], columns: [windowLine(-0.66), windowLine(0.24)] },
  pillar: { rows: [1, 5], columns: [windowLine(0.24), windowLine(0.36)] },
  rearWindow: { rows: [1, 5], columns: [windowLine(0.36), windowLine(overRearWheel(4))] },
  rearScreen: { rows: [1, 5], columns: [HOUSE_WIDTH - SCREEN.length + 1, HOUSE_WIDTH - 1] },
};

const levels = (lines) => lines.map(({ level }) => level);

/** The skin of a car as nets { points, normals, rowLevels, columnLevels }, all alike for every blueprint. Rows and columns that a level lacks are left out by `thinned`. */
export function createNets(blueprint) {
  const shell = createShell(blueprint);
  const wall = AROUND.map(({ at }) => wallColumn(shell, blueprint.rows, at));
  const rim = wall.map((column) => column.at(-1));
  const house = cabinLines(blueprint).map((column) => cabinColumn(shell, blueprint, column));
  const feet = house.map((column) => column[0]);
  const gutter = house.map((column) => column.at(-1));
  const count = SCREEN.length;
  const { inside } = blueprint;
  const grids = {
    wall: transpose(wall),
    ledge: [rim.slice(CABIN_FRONT, CABIN_REAR + 1), feet.slice(count - 1, feet.length - count + 1)],
    house: transpose(house),
    bonnet: spread(shell.lower, rim.slice(0, NOSE_CORNER + 1), [...feet.slice(0, count), rim[CABIN_FRONT]], rim.slice(NOSE_CORNER, CABIN_FRONT + 1), inside.bonnet),
    boot: spread(shell.lower, [...feet.slice(-count).reverse(), rim[CABIN_REAR]], rim.slice(TAIL_CORNER).reverse(), rim.slice(CABIN_REAR, TAIL_CORNER + 1), inside.boot),
    roof: spread(shell.cabin, gutter.slice(0, count), gutter.slice(-count).reverse(), gutter.slice(count - 1, gutter.length - count + 1), inside.roof),
  };
  const across = levels(FRONT);
  const screens = across.slice(0, count);
  const beltLevels = levels(AROUND.slice(CABIN_FRONT, CABIN_REAR + 1));
  const lineLevels = {
    wall: [WALL_LEVELS, levels(AROUND)],
    ledge: [[2, 2], beltLevels],
    house: [HOUSE_LEVELS, [...screens, ...beltLevels.slice(1, -1), ...[...screens].reverse()]],
    bonnet: [levels(AROUND.slice(NOSE_CORNER, CABIN_FRONT + 1)), across],
    boot: [levels(AROUND.slice(CABIN_REAR, TAIL_CORNER + 1)), across],
    roof: [beltLevels, screens],
  };
  const nets = Object.entries(grids).map(([name, points]) => {
    const skin = name === 'house' || name === 'roof' ? shell.cabin : shell.lower;
    const [rowLevels, columnLevels] = lineLevels[name];
    return [name, { points, normals: points.map((row) => row.map(skin.normal)), rowLevels, columnLevels }];
  });
  return { shell, nets: Object.fromEntries(nets) };
}

/** Places round the car of the columns of the wall, the ledge and the cabin. */
export const WALL_PLACES = AROUND.map(({ at }) => at);
export const LEDGE_PLACES = WALL_PLACES.slice(CABIN_FRONT, CABIN_REAR + 1);
export const HOUSE_PLACES = [
  ...SCREEN.map(([x]) => beside(-0.78) - (PILLAR - x)),
  ...WALL_PLACES.slice(CABIN_FRONT + 1, CABIN_REAR),
  ...SCREEN.map(([x]) => WALL_PLACES[CABIN_REAR] + (PILLAR - x)).reverse(),
];
