import { BLUEPRINTS } from './carBlueprints.js';
import { addDetails } from './carDetails.js';
import { WINDOW, finishesOf } from './carFinishes.js';
import { createMesh, cut, plus, recess, unit } from './carMesh.js';
import { addWheels } from './carWheels.js';
import { HOUSE_PLACES, LEDGE_PLACES, PLACES, WALL_PLACES, createNets } from './carNets.js';
import { AXLES, WHEEL_RADIUS } from './wreckShell.js';

const drawings = new Map();
/** The nets of a body, worked out once. */
function drawn(name) {
  if (!drawings.has(name)) drawings.set(name, createNets(BLUEPRINTS[name]));
  return drawings.get(name);
}

/** What is drawn on every body is laid out for the saloon: `at` of a vertex is its place there. */
const STANDARD = 'saloon';

/** A net with the vertices of one level of detail. `rows` and `columns` tell which lines of the full net are left. */
function thinned(name, net, level, atOf) {
  const { points, normals, rowLevels, columnLevels } = drawn(name).nets[net];
  const standard = drawn(STANDARD).nets[net].points;
  const [rows, columns] = [rowLevels, columnLevels].map((levels) => levels.flatMap((own, i) => (own >= level ? [i] : [])));
  return { rows, columns, net: rows.map((r) => columns.map((c) => ({ p: points[r][c], n: normals[r][c], at: atOf(standard[r][c], c) }))) };
}

const onSide = (places) => ([, y], column) => [places[column], y];
const onDeck = ([x, , z]) => [z, x];

/** The part of a thinned net that lies at one of the PLACES. */
const partAt = ({ rows, columns, net }, place) => cut(net, place.rows.map((r) => rows.indexOf(r)), place.columns.map((c) => columns.indexOf(c)));
const isWithin = (value, [from, to]) => value >= from && value < to;
/** Tells which cells of a thinned net lie at any of `places`. */
const covers = ({ rows, columns }, places) => (r, c) => places.some((place) => isWithin(rows[r], place.rows) && isWithin(columns[c], place.columns));

const distance = ({ p: a }, { p: b }) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const lengthOf = (line) => line.slice(1).reduce((sum, vertex, i) => sum + distance(line[i], vertex), 0);
const middleOf = (list) => list[Math.floor(list.length / 2)];
const PANE = { side: 0, windscreen: 1, rearScreen: 2 };

/** A pane laid out from 0 to 1 both ways; its colour carries its size in metres and which one it is. Of a screen the net holds the right half. */
function glazed(net, kind) {
  const isScreen = kind !== PANE.side;
  const isTowardsMiddle = net[0].at(-1).p[0] < net[0][0].p[0];
  const [width, height] = [lengthOf(middleOf(net)), lengthOf(net.map(middleOf))];
  const color = [isScreen ? width * 2 : width, height, kind];
  return net.map((row, r) => {
    let gone = 0;
    const whole = lengthOf(row);
    return row.map((vertex, c) => {
      gone += c ? distance(row[c - 1], vertex) : 0;
      const share = isTowardsMiddle ? 1 - gone / whole : gone / whole;
      return { ...vertex, at: [isScreen ? 0.5 + share / 2 : share, r / (net.length - 1)], color };
    });
  });
}

/** A lamp laid out in metres from its middle, outwards and up; its colour carries half its size and how deep it is there. */
function lensed(net) {
  const all = net.flat().map(({ p }) => p);
  const range = (axis) => [Math.min(...all.map((p) => p[axis])), Math.max(...all.map((p) => p[axis]))];
  const [[left, right], [low, high], [front, back]] = [0, 1, 2].map(range);
  const isFront = front < 0;
  const depthAt = (z) => Math.max(0.03, isFront ? front + 0.15 - z : z - back + 0.12);
  return net.map((row) => row.map((vertex) => ({
    ...vertex,
    at: [vertex.p[0] - (left + right) / 2, vertex.p[1] - (low + high) / 2],
    color: [(right - left) / 2, (high - low) / 2, depthAt(vertex.p[2])],
  })));
}

const measured = (net) => net.map((row) => row.map((vertex) => ({ ...vertex, at: [vertex.p[0], vertex.p[1]] })));

function addLet(mesh, net, size, edge, finish) {
  const { floor, rim } = recess(net, size);
  mesh.sheet(rim, edge);
  mesh.sheet(floor, finish);
}

/** The lining of the wheel openings: a painted lip, a dark tube over the wheel and the wall behind it. */
function addWheelWells(mesh, wall, { side, cavity }) {
  for (const axle of AXLES) {
    const edge = wall.net[0].filter(({ p }) => Math.abs(p[2] - axle) < 0.39 && p[0] > 0.6);
    const inwards = ([, y, z]) => unit([0, WHEEL_RADIUS - y, axle - z]);
    const ring = (x, grow, towards) => edge.map((vertex) => {
      const n = inwards(vertex.p);
      return { ...vertex, p: plus([x ?? vertex.p[0], vertex.p[1], vertex.p[2]], n, -grow), n: towards ?? n };
    });
    const lip = ring(null, 0).map((vertex) => ({ ...vertex, p: plus(vertex.p, [-0.022, 0, 0]) }));
    mesh.sheet([ring(null, 0), lip], side);
    mesh.sheet([lip, ring(0.5, 0.02)], cavity);
    const hub = edge.map((vertex) => ({ ...vertex, p: [0.5, WHEEL_RADIUS - 0.1, axle], n: [1, 0, 0] }));
    mesh.sheet([ring(0.5, 0.02, [1, 0, 0]), hub], cavity);
  }
}

const WHOLE = { windscreen: WINDOW.whole, frontWindow: WINDOW.whole, rearWindow: WINDOW.whole, rearScreen: WINDOW.whole };

function addCabin(mesh, name, level, finishes, windows) {
  const house = thinned(name, 'house', level, onSide(HOUSE_PLACES));
  const belt = { rows: [0, 1], columns: [0, HOUSE_PLACES.length - 1] };
  mesh.sheet(house.net, finishes.side, covers(house, [...Object.keys(WHOLE).map((pane) => PLACES[pane]), PLACES.pillar, belt]));
  mesh.sheet(partAt(house, belt), finishes.trim);
  mesh.sheet(partAt(house, PLACES.pillar), finishes.blackGloss);
  for (const [pane, state] of Object.entries({ ...WHOLE, ...windows })) {
    const net = glazed(partAt(house, PLACES[pane]), PANE[pane] ?? PANE.side);
    if (level < 2) addLet(mesh, net, { rim: 0.012, depth: 0.006 }, finishes.rubber, finishes.window(state));
    else mesh.sheet(net, finishes.window(state));
  }
}

const pushedIn = (net, depth) => net.map((row) => row.map((vertex) => ({ ...vertex, p: plus(vertex.p, vertex.n, -depth) })));

/** What shows where the front bumper has come off: the dark front of the engine bay behind its beam. */
function addTornFront(mesh, wall, { cavity, grille, steel }) {
  const net = partAt(wall, PLACES.frontBumper);
  mesh.sheet(pushedIn(net, 0.12), cavity);
  mesh.sheet([net[0], pushedIn(net, 0.12)[0]], cavity);
  mesh.sheet([net.map((row) => row.at(-1)), pushedIn(net, 0.12).map((row) => row.at(-1))], cavity);
  const beam = partAt(wall, { rows: [3, 4], columns: PLACES.frontBumper.columns });
  mesh.sheet(pushedIn(beam, 0.05), steel);
  mesh.sheet(measured(pushedIn(partAt(wall, { rows: [4, 6], columns: PLACES.intake.columns }), 0.105)), grille);
}

function addLowerBody(mesh, name, level, finishes, { hasBumper }) {
  const { grille, intake, headlamp, tailLamp, frontBumper } = PLACES;
  const wall = thinned(name, 'wall', level, onSide(WALL_PLACES));
  const isFine = level < 2;
  const isTorn = isFine && !hasBumper;
  const lips = { rows: [0, 1], columns: [isTorn ? frontBumper.columns[1] : 0, WALL_PLACES.length - 1] };
  const front = [...(isFine ? [grille] : []), ...(isTorn ? [frontBumper] : isFine ? [intake] : [])];
  mesh.sheet(wall.net, finishes.side, covers(wall, [headlamp, tailLamp, ...front, ...(level === 0 ? [lips] : [])]));
  if (level === 0) mesh.sheet(partAt(wall, lips), finishes.trim);
  if (isTorn) addTornFront(mesh, wall, finishes);
  for (const [place, look, bezel] of [[headlamp, finishes.headlamp, 0.008], [tailLamp, finishes.tailLamp, 0.026]]) {
    const { floor, rim } = recess(partAt(wall, place), { rim: bezel, depth: 0.004 });
    mesh.sheet(rim, finishes.side);
    if (isFine) addLet(mesh, lensed(floor), { rim: 0.004, depth: 0.003 }, finishes.cavity, look);
    else mesh.sheet(lensed(floor), look);
  }
  if (isFine) {
    addLet(mesh, measured(partAt(wall, grille)), { rim: 0.011, depth: 0.028 }, finishes.chrome, finishes.grille);
    if (hasBumper) addLet(mesh, measured(partAt(wall, intake)), { rim: 0.02, depth: 0.045 }, finishes.trim, finishes.grille);
  }
  addWheelWells(mesh, wall, finishes);
}

/**
 * One level of detail of a car, 0 the finest. `state` holds what finishesOf takes, the `windows` that
 * are not whole, `hasBumper`, a `move` that bends the finished body, and `steer`, how far its front wheels are turned.
 */
export function buildCar(name, level, { windows = {}, hasBumper = true, move, steer = 0, ...state } = {}) {
  const blueprint = BLUEPRINTS[name];
  const finishes = finishesOf({ ...state, lift: blueprint.lift });
  const mesh = createMesh();
  addLowerBody(mesh, name, level, finishes, { hasBumper });
  mesh.sheet(thinned(name, 'ledge', level, onSide(LEDGE_PLACES)).net, finishes.side);
  for (const panel of ['bonnet', 'boot', 'roof']) mesh.sheet(thinned(name, panel, level, onDeck).net, finishes.deck);
  addCabin(mesh, name, level, finishes, windows);
  addDetails(mesh, drawn(name).shell, blueprint, level, finishes, { hasBumper });
  if (move) mesh.bend(move);
  addWheels(mesh, level, finishes, { hasTyre: !(state.worn > 1), spokeWidth: blueprint.spokeWidth, steer });
  return mesh.build();
}
