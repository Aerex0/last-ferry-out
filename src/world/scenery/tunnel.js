import * as THREE from 'three';
import { ROAD } from '../../config.js';
import { box, merge } from '../geometry.js';
import { LAP_LENGTH, waterDepthAt } from '../route.js';
import { GAP_SPACING, gapX } from '../roadLayout.js';
import { archAt, BAY_WALL, bayAt, emergencyAt, FIRE, hasHole, isOpen, metresOf, ruinAt, tubeAt } from '../tunnel/course.js';
import { groundAt, slidAt } from '../tunnel/cutShape.js';
import { lorry } from '../tunnel/lorry.js';
import { cascade, mainBurst } from '../tunnel/water.js';
import { LAMP_HEIGHT, TUBES, vaultAt } from '../tunnelSection.js';
import { addContact, addFire, addGlow, addMound, addRubblePile, scanned } from './kit.js';
import { TUNNEL_SHAPES } from './scannedShapes.js';
import * as shapes from './tunnelGeometry.js';

const RUBBLE = '#a8b0ac';
const RIB_SPACING = 11;
const LANES = [-5.4, -1.8, 1.8, 5.4];
/** Where a water main sticks out of the slope in the open cut. */
const BURST_MAIN = { metres: 886, x: 12.1, y: 9 };
const WHITE = new THREE.Color(1, 1, 1);
/** Brighter than white, for steel and stone that the daylight or the tubes strike from close by. */
const SUNLIT = new THREE.Color(2, 2, 2);

/** Daylight that falls through a hole: as dense as the way through its column is long. */
const createShaftMaterial = ({ uTime, uNoise }) =>
  new THREE.ShaderMaterial({
    uniforms: { uTime, uNoise },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vOut;
      varying vec3 vToEye;
      varying float vAway;
      void main() {
        vUv = uv;
        vec4 at = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vOut = mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0], instanceMatrix[0]), 1.0, dot(instanceMatrix[2], instanceMatrix[2])));
        vToEye = cameraPosition - at.xyz;
        vAway = distance(cameraPosition, at.xyz);
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uNoise;
      varying vec2 vUv;
      varying vec3 vOut;
      varying vec3 vToEye;
      varying float vAway;
      void main() {
        float through = abs(dot(normalize(vOut.xz), normalize(vToEye.xz)));
        float motes = texture2D(uNoise, vec2(vUv.x * 2.0 + uTime * 0.01, vUv.y * 0.5 + uTime * 0.03)).r;
        float rays = smoothstep(0.3, 0.7, texture2D(uNoise, vec2(vUv.x * 4.0 + uTime * 0.004, 0.3)).g);
        float reach = smoothstep(170.0, 40.0, vAway) * smoothstep(3.0, 16.0, vAway);
        float alpha = through * through * through * mix(0.3, 1.0, vUv.y * vUv.y) * smoothstep(0.0, 0.2, vUv.y) * (0.35 + motes * 0.8) * (0.35 + rays * 0.8);
        gl_FragColor = vec4(vec3(0.9, 0.95, 0.94), alpha * reach * 0.62);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  });

export function tunnelKinds({ materials, uniforms, models }) {
  const prop = (geometry, perChunk, options) => ({
    geometry,
    perChunk,
    material: materials.prop,
    receiveShadow: true,
    attributes: { aPower: 1 },
    ...options,
  });
  return {
    shaft: {
      geometry: new THREE.CylinderGeometry(2.5, 3.9, 9.4, 22, 1, true).translate(0, 4.6, 0),
      material: createShaftMaterial(uniforms),
      perChunk: 3,
      renderOrder: 6,
    },
    ...Object.fromEntries(Object.entries(shapes.steelArches()).map(([name, shape]) => [name, prop(shape, 6, { castShadow: true })])),
    exitSign: prop(shapes.exitSign(), 6, { reflected: true }),
    serviceDoor: prop(shapes.serviceDoor(), 2, { reflected: true }),
    jetFans: prop(shapes.jetFans(), 1),
    laneOpen: prop(shapes.laneSignal(true), 4, { reflected: true }),
    laneClosed: prop(shapes.laneSignal(false), 4, { reflected: true }),
    tubes: prop(shapes.tubeLight(TUBES.length), 20, { material: materials.tubes, reflected: true }),
    emergencyLamp: prop(shapes.emergencyLamp(), 8, { reflected: true }),
    conduits: prop(merge([box(0.05, 0.05, 1, 0, 3.02, 0, '#9aa09c'), box(0.05, 0.05, 1, 0, 2.94, 0, '#4c5152'), box(0.16, 0.03, 1, -0.04, 2.88, 0, '#7b817e')]), 10),
    cables: prop(shapes.saggingCables(), 8, { nearOnly: true }),
    lorry: prop(lorry(), 1, { castShadow: true, reflected: true }),
    mainBurst: { geometry: mainBurst(), material: materials.water, perChunk: 1, renderOrder: 2 },
    cascade: { geometry: cascade(), material: materials.water, perChunk: 1, renderOrder: 2 },
    pipes: scanned(models, TUNNEL_SHAPES.pipes, 10),
    fallenPipes: scanned(models, TUNNEL_SHAPES.fallenPipes, 4, { nearOnly: true }),
    brokenPipes: scanned(models, TUNNEL_SHAPES.brokenPipes, 3, { nearOnly: true }),
    valve: scanned(models, TUNNEL_SHAPES.valve, 8, { nearOnly: true }),
    barrels: scanned(models, TUNNEL_SHAPES.barrels, 6, { nearOnly: true }),
    jersey: scanned(models, TUNNEL_SHAPES.jersey, 4, { castShadow: true }),
    tyres: scanned(models, TUNNEL_SHAPES.tyres, 3, { nearOnly: true }),
    portal: prop(shapes.portal(), 1, { castShadow: true, reflected: true }),
  };
}

/** How far from the middle of the road the wall stands here, or null where it runs at an angle or has broken down. */
function wallAt(s, side) {
  if (isOpen(s)) return null;
  if (bayAt(s, side, -5)) return BAY_WALL;
  return bayAt(s, side, 1) ? null : ROAD.tunnelWall;
}

/** Whether the walkway on this side is neither a lay-by nor buried. */
const isWalkway = (s, side) => !bayAt(s, side, 4) && !(isOpen(s) && slidAt(metresOf(s), side) > 0.02);

function addLights(chunk) {
  chunk.every(TUBES.spacing, (s) => {
    if (isOpen(s)) return;
    const cell = Math.round(s / TUBES.spacing);
    for (const side of [-1, 1]) {
      const power = tubeAt(s, side);
      chunk.add('tubes', { s, x: side * TUBES.x, y: TUBES.y, roll: -side * 0.24 }, WHITE, [2 * cell + (side > 0 ? 1 : 0)]);
      if (power) addGlow(chunk, { s, x: side * TUBES.x, y: TUBES.y - 0.15 }, 1.6, '#cfeedd', 0.3, power < 0 ? 5 : 0);
    }
    const strength = emergencyAt(s);
    const side = Math.round((s % LAP_LENGTH) / TUBES.spacing) % 2 ? 1 : -1;
    const wall = wallAt(s, side);
    if (strength < 0.1 || !wall) return;
    chunk.add('emergencyLamp', { s, x: side * (wall - 0.02), y: LAMP_HEIGHT, yaw: side > 0 ? 0 : Math.PI }, WHITE, [strength]);
    addGlow(chunk, { s, x: side * (wall - 0.3), y: LAMP_HEIGHT }, 1.3, '#ff2a14', 0.5 * strength);
  });
}

/** The middle of the stretch of GAP_SPACING metres that lies here, for each one in the chunk: visit(index, s). */
function everyGap(chunk, visit) {
  for (let index = Math.ceil(chunk.from / GAP_SPACING - 0.5); (index + 0.5) * GAP_SPACING < chunk.to; index++) visit(index, (index + 0.5) * GAP_SPACING);
}

/** The light that falls through the holes in the vault, and the water that runs in where the road is flooded. */
function addShafts(chunk) {
  everyGap(chunk, (index, s) => {
    if (!hasHole(index)) return;
    const x = gapX(index);
    chunk.add('shaft', { s, x: x * 1.1, sz: 1.5, roll: 0.16 });
    if (waterDepthAt(s) > 0) chunk.add('cascade', { s, x, y: vaultAt(x).y, yaw: index % 2 ? Math.PI : 0 });
  });
}

/** Rubble along the walls: some under every stretch of vault, more the worse it looks. */
function addRubble(chunk) {
  const { random } = chunk;
  const pile = (s, side, x, radius) => isWalkway(s, side) && !isOpen(s) && addRubblePile(chunk, s, side * x, radius, '#7c8480');
  const mound = (s, side, x, size) => isWalkway(s, side) && addMound(chunk, s, side * x, size, RUBBLE);
  everyGap(chunk, (index, s) => {
    const side = gapX(index) < 0 ? -1 : 1;
    mound(s + 2, side, ROAD.tunnelWall + 1.4, 0.6 + random() * 0.2);
    mound(s - 4, side, ROAD.tunnelWall + 1, 0.5);
    pile(s - 7, -side, ROAD.tunnelWall - 0.7, 0.6);
  });
  const ruin = ruinAt((chunk.from + chunk.to) / 2);
  for (let i = 0; i < 3 + ruin * 5; i++) pile(chunk.from + random() * chunk.length, random() < 0.5 ? -1 : 1, 8.4 + random() * 0.5, 0.45 + random() * 0.25);
}

/** The middle between two steel arches, where the walls have room. */
const betweenArches = (s) => (Math.floor(s / RIB_SPACING) + 0.5) * RIB_SPACING;

function addArch(chunk, s) {
  const fromGap = Math.abs((s % GAP_SPACING) - GAP_SPACING / 2);
  if (fromGap < 7 && hasHole(Math.floor(s / GAP_SPACING))) return;
  const kept = archAt(s);
  if (kept === 0) return;
  const openSide = [-1, 1].find((side) => bayAt(s, side));
  const flipped = { s, x: 0, yaw: Math.PI };
  if (kept) chunk.add('brokenRib', kept < 0 ? { s, x: 0 } : flipped, WHITE, [1]);
  else if (openSide) chunk.add('bayRib', openSide > 0 ? { s, x: 0 } : flipped, WHITE, [1]);
  else chunk.add(chunk.random() < ruinAt(s) * 0.25 && !isOpen(s) ? 'buckledRib' : 'rib', chunk.random() < 0.5 ? { s, x: 0 } : flipped, WHITE, [1]);
}

function addSteelAndSigns(chunk) {
  chunk.every(RIB_SPACING, (s) => addArch(chunk, s));
  chunk.every(26, (at) => {
    for (const side of [-1, 1]) {
      const s = betweenArches(at + (side > 0 ? 8 : 0));
      const wall = wallAt(s, side);
      if (!wall) continue;
      const place = { s, yaw: side > 0 ? 0 : Math.PI };
      const power = chunk.random() < 0.15 + ruinAt(s) * 0.3 ? -chunk.random() : 1;
      const isDoor = (at / 26) % 4 === (side > 0 ? 1 : 3);
      const y = isDoor ? 2.66 : 2.2;
      if (isDoor) chunk.add('serviceDoor', { ...place, x: side * wall, y: 0.14 }, WHITE, [power]);
      else chunk.add('exitSign', { ...place, x: side * (wall - 0.28), y, roll: chunk.random() < 0.2 ? 0.2 : 0 }, WHITE, [power]);
      addGlow(chunk, { s, x: side * (wall - 0.7), y }, 1.5, '#1fae66', 0.24, power < 0 ? 5 : 0);
    }
  });
}

function addOverhead(chunk) {
  chunk.every(GAP_SPACING * 2, (s) => {
    if (!isOpen(s)) chunk.add('jetFans', { s, x: 0, y: 6.58 }, WHITE, [1]);
    const at = s + TUBES.spacing * 1.5;
    if (at > chunk.to || isOpen(at)) return;
    const isClosed = (lane) => ruinAt(at) > 0.5 || (s / GAP_SPACING / 2 + lane) % 3 === 0;
    LANES.forEach((x, lane) => {
      chunk.add(isClosed(lane) ? 'laneClosed' : 'laneOpen', { s: at, x, y: vaultAt(x).y - 0.95, roll: chunk.random() < ruinAt(at) * 0.3 ? 0.35 : 0 }, WHITE, [chunk.random() < 0.2 ? 0 : 1]);
    });
  });
}

/** Pipes and cables along the walls; the worse the tunnel looks, the more of them have come down. */
function addServices(chunk) {
  chunk.every(15, (start) => {
    for (const side of [-1, 1]) {
      const s = Math.min(start + 7.5, chunk.to - 1);
      if (isOpen(s) || bayAt(s, side, 1)) continue;
      const place = { s, x: side * (ROAD.tunnelWall - 0.18), yaw: side > 0 ? 0 : Math.PI };
      const damage = ruinAt(s);
      const pipesFell = chunk.random() < (damage - 0.3) * 0.5;
      chunk.add(pipesFell ? 'fallenPipes' : 'pipes', { ...place, y: 3.2 }, SUNLIT);
      if (chunk.random() < damage * 0.7) chunk.add('cables', place, WHITE, [1]);
      else chunk.add('conduits', { ...place, sz: 15.2 }, WHITE, [1]);
      if (!pipesFell && chunk.random() < 0.4) chunk.add('valve', { ...place, s: betweenArches(start), y: 3.2 }, SUNLIT);
    }
  });
}

/** Things left on the narrow walkway: [kind, half width, half length]. */
const LEFT_BEHIND = [['barrels', 0.45, 1.3], ['jersey', 0.5, 1.8], ['tyres', 0.5, 1.2], ['brokenPipes', 0.6, 2.2], ['bags', 0.6, 0.9], ['cartons', 0.6, 0.9]];

function addLeftBehind(chunk) {
  const { random } = chunk;
  for (let i = 0; i < 5; i++) {
    const side = random() < 0.5 ? -1 : 1;
    const [kind, halfWidth, halfLength] = LEFT_BEHIND[Math.floor(random() * LEFT_BEHIND.length)];
    const place = { s: chunk.from + random() * chunk.length, x: side * 8.55, y: 0.14, yaw: (side > 0 ? 0 : Math.PI) + (random() - 0.5) * 0.12 };
    if (!isWalkway(place.s, side) || (kind === 'bags' && isOpen(place.s))) continue;
    chunk.add(kind, place);
    addContact(chunk, place.s, place.x, halfWidth, halfLength, place.yaw);
  }
}

/** The lorry: where the middle of its box stands and which way it is turned. */
const LORRY = { metres: FIRE.at, x: -9.84, y: 0.12, yaw: 0.113 };
/** Its fires: [to its right, up, towards its doors, size]. */
const LORRY_FIRES = [[0, 1.5, 5, 1.05], [0.7, 2.5, 1.1, 1.6], [-0.2, 3.1, -1.4, 1.25], [0.3, 2.5, -7.3, 0.95], [2, 0, 4.4, 0.75]];
function addLorry(chunk) {
  const s = chunk.legStart + LORRY.metres;
  if (s < chunk.from || s >= chunk.to) return;
  const { x, y, yaw } = LORRY;
  chunk.add('lorry', { s, x, y, yaw }, WHITE, [1]);
  addContact(chunk, s, x, 1.9, 8.4, yaw);
  for (const [right, up, back, size] of LORRY_FIRES) {
    const place = { s: s + right * Math.sin(yaw) - back * Math.cos(yaw), x: x + right * Math.cos(yaw) + back * Math.sin(yaw), y: y + up };
    addFire(chunk, { ...place, reach: 26 }, size);
  }
}

/** What lies in the open cut: rubble at the foot of the walls and all over the slides. */
function addFallenGround(chunk) {
  const { random } = chunk;
  if (!isOpen(chunk.from) && !isOpen(chunk.to)) return;
  for (let i = 0; i < 20; i++) {
    const s = chunk.from + random() * chunk.length;
    const side = random() < 0.5 ? -1 : 1;
    const metres = metresOf(s);
    if (!isOpen(s) || !isOpen(s + 6) || !isOpen(s - 6)) continue;
    const slid = slidAt(metres, side) > 0.6;
    const x = side * (slid ? 9 + random() * 6 : 8.5 + random() * 0.3);
    const y = slid ? groundAt(x, metres) - 0.1 : 0.1;
    const size = 0.4 + random() * (slid ? 0.7 : 0.25);
    const place = { s, x, y, yaw: random() * 6, roll: slid ? -side * 0.6 : 0, sx: size, sy: size, sz: size };
    if (slid && random() < 0.4) chunk.add('slab', { ...place, pitch: random() - 0.5 }, SUNLIT);
    else chunk.add(random() < 0.35 ? 'pile' : 'chunks', place, SUNLIT);
  }
}

function addBurstMain(chunk) {
  const s = chunk.legStart + BURST_MAIN.metres;
  if (s >= chunk.from && s < chunk.to) chunk.add('mainBurst', { s, x: BURST_MAIN.x, y: BURST_MAIN.y });
}

export function buildTunnel(chunk) {
  addLights(chunk);
  addShafts(chunk);
  addRubble(chunk);
  addSteelAndSigns(chunk);
  addOverhead(chunk);
  addServices(chunk);
  addLeftBehind(chunk);
  addLorry(chunk);
  addFallenGround(chunk);
  addBurstMain(chunk);
  chunk.add('litter', { s: chunk.from + chunk.length / 2, x: 0 });
}
