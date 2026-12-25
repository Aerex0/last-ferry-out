import * as THREE from 'three';
import { HANDLING } from '../config.js';
import { lerp } from '../core/math.js';
import { LAP_LENGTH, waterDepthAt } from '../world/route.js';
import { CUT, TUNNEL } from '../world/tunnel/course.js';
import { vaultAt } from '../world/tunnelSection.js';
import { LUMPS } from './fragments.js';
import { createWaterJets } from './waterJets.js';

const { gravity: GRAVITY } = HANDLING;
/**
 * Where the vault comes down and where pipes burst, in metres from the beginning of the tunnel, clear of the open roof, of
 * the lay-bys and of the great cave-in at 560 m; chance moves each place by up to `STRAY` metres and picks the side.
 */
export const COURSE = { fall: [110, 325, 490, 1055, 1230], burst: [215, 400, 690, 1150] };
export const STRAY = 10;
/** Here the vault comes down on both sides at once, right before the open roof. */
export const GREAT = CUT.from - 10;
/** Seconds the car still needs to the place when something begins there, planned with at least this speed in m/s. */
const LEAD = { fall: 1.7, burst: 1.3 };
const SLOWEST = 28;
/** A car that gets this many metres further from one step to the next has been put there. */
const TELEPORT = 40;
/** What has happened is forgotten this many metres behind the car. */
const BEHIND = 25;

/**
 * The vault comes down beside the lanes. `across`: where its pieces come loose and where they land, in metres from the
 * middle of the road; `when`: seconds; `sparks` spray from a torn cable, and `thuds` are heard and felt.
 */
const FALL = {
  length: 11,
  across: { from: [4.6, 8.3], to: [8.15, 8.95] },
  slabs: { count: 6, when: [0.2, 1.05], size: [1, 1.8], meshes: ['slabWide', 'slabSmall', 'chunkWall'] },
  lumps: { count: 18, when: [0, 1.3], size: [0.2, 0.7], meshes: LUMPS },
  dust: { rate: 46, seconds: 1.2, from: [7, 8.6] },
  sparks: { x: 5.4, times: [0.05, 0.16, 0.42, 0.55, 0.95], count: 45 },
  thuds: [1.3, 1.75],
};
/** One slab of the vault stays on its steel: where that is, its length and width, and how soon it comes loose and to rest. */
const HANGING = { x: 6.4, length: 2.1, width: 1.7, from: 0.25, friction: 1.1 };
/** A pipe on the wall: where it is, how long its water flies over the lanes, and how high it hits the wall across. */
const PIPE = { x: 8.9, y: 3.32, seconds: [1.25, 1.45], hits: [2.9, 3.8] };
/** Drops that fall on the car as it passes under the water begin this high. */
const DRIPS_FROM = 2.4;

const between = ([from, to]) => lerp(from, to, Math.random());
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const planCourse = () => [
  ...Object.entries(COURSE).flatMap(([kind, places]) => places.map((at) => ({ kind, at: at + between([-STRAY, STRAY]), side: pick([-1, 1]) }))),
  ...[-1, 1].map((side) => ({ kind: 'fall', at: GREAT, side })),
];

/** Pieces in the order in which they come loose. */
const planPieces = () =>
  [FALL.slabs, FALL.lumps]
    .flatMap(({ count, when, size, meshes }) => Array.from({ length: count }, () => ({ at: between(when), length: between(size), mesh: pick(meshes) })))
    .sort((a, b) => a.at - b.at);

/** What happens in the tunnel ahead of the car: parts of its vault come down or hang over the lanes, and pipes burst. */
export function createTunnelEvents(ctx, { parts, fragments }) {
  const { track, events, particles } = ctx;
  const jets = createWaterJets(ctx);
  const falls = [];
  const bursts = [];
  const place = new THREE.Vector3();
  const target = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const step = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const grey = new THREE.Color(0.8, 0.8, 0.78);
  const dust = { count: 1, size: 1.2, spread: 1.5, life: 1.7 };
  const sparks = { count: FALL.sparks.count, size: 0.013, spread: 5.5, life: 1.25 };
  const steam = { count: 14, size: 0.9, spread: 5, life: 0.9 };
  const soaking = { count: 90, size: 0.012, spread: 7, life: 0.6 };
  const reached = { fall: 0, burst: 0 };
  let course = planCourse();

  const startFall = (s, side) => {
    const hanging = { angle: Math.PI + vaultAt(HANGING.x).lean, speed: 0 };
    falls.push({ s, side, age: 0, pieces: planPieces(), hanging, owed: 0, sparked: 0, thudded: 0 });
  };

  const startBurst = (s, side, playerS) => {
    const seconds = between(PIPE.seconds);
    track.toWorld(s, side * PIPE.x, PIPE.y, place);
    track.toWorld(s + (Math.random() - 0.5) * 4, -side * PIPE.x, between(PIPE.hits), target);
    velocity.subVectors(target, place).divideScalar(seconds);
    velocity.y += (GRAVITY / 2) * seconds;
    const jet = jets.start(place, velocity, seconds);
    if (!jet) return;
    bursts.push({ s, side, jet, isPassed: false });
    particles.emit('mist', place, velocity, steam);
    events.emit('debrisLand', { s, x: side * PIPE.x, size: 0.7, distance: s - playerS });
  };

  const release = ({ s, side }, { mesh, length }) => {
    const at = s + (Math.random() - 0.5) * FALL.length;
    const x = between(FALL.across.from);
    const { y } = vaultAt(x);
    const piece = fragments.spawn(mesh, length, 5);
    track.toWorld(at, side * x, y - 0.1, piece.position);
    track.toWorld(at, side * between(FALL.across.to), y - 0.1, target);
    piece.velocity.subVectors(target, piece.position).divideScalar(Math.sqrt((2 * y) / GRAVITY));
    piece.puff = waterDepthAt(at) > 0.02 ? 'mist' : 'dust';
  };

  const shed = ({ s, side }) => {
    const x = between(FALL.dust.from);
    track.toWorld(s + (Math.random() - 0.5) * FALL.length, side * x, vaultAt(x).y - 0.2, place);
    particles.emit('dust', place, velocity.set(0, -3, 0), dust);
  };

  const spark = ({ s, side }) => {
    const { x } = FALL.sparks;
    track.toWorld(s, side * x, vaultAt(x).y - 0.3, place);
    particles.emit('sparks', place, velocity.set(0, -1.5, 0), sparks);
  };

  const thud = ({ s, side }, playerS) =>
    events.emit('debrisLand', { s, x: side * between(FALL.across.to), size: 1.5, distance: Math.abs(s - playerS) });

  const swing = (hanging, dt) => {
    hanging.speed += (-1.5 * GRAVITY / HANGING.length * Math.cos(hanging.angle) - HANGING.friction * hanging.speed) * dt;
    hanging.angle += hanging.speed * dt;
  };

  /** Puts a mesh with its longer side along `angle`, seen in the direction of the road, and one end at x. */
  const drawAt = (mesh, { s, side }, x, y, angle, [length, height, width]) => {
    const box = parts.bounds(mesh);
    box.getSize(size);
    track.toWorld(s, side * x, y, place);
    matrix.makeRotationY(track.yaw(s)).setPosition(place);
    matrix.multiply(step.makeRotationZ(side > 0 ? angle : Math.PI - angle));
    matrix.multiply(step.makeScale(length / size.x, height / size.y, width / size.z));
    matrix.multiply(step.makeTranslation(-box.min.x, -(box.min.y + box.max.y) / 2, -(box.min.z + box.max.z) / 2));
    parts.add(mesh, matrix, grey);
  };

  const drawHanging = (fall) => {
    if (fall.age < HANGING.from) return;
    const { y, lean } = vaultAt(HANGING.x);
    drawAt('scar', fall, HANGING.x, y - 0.05, Math.PI + lean, [HANGING.length * 1.1, 0.04, HANGING.width * 1.2]);
    drawAt('slabWide', fall, HANGING.x, y - 0.12, fall.hanging.angle, [HANGING.length, 0.26, HANGING.width]);
  };

  const runFall = (fall, dt, playerS) => {
    fall.age += dt;
    while (fall.pieces.length && fall.pieces[0].at < fall.age) release(fall, fall.pieces.shift());
    if (fall.age < FALL.dust.seconds) for (fall.owed += FALL.dust.rate * dt; fall.owed >= 1; fall.owed--) shed(fall);
    for (; FALL.sparks.times[fall.sparked] < fall.age; fall.sparked++) spark(fall);
    for (; FALL.thuds[fall.thudded] < fall.age; fall.thudded++) thud(fall, playerS);
    if (fall.age > HANGING.from) swing(fall.hanging, dt);
    drawHanging(fall);
  };

  const runBurst = (burst, player) => {
    drawAt('tube', burst, PIPE.x + 0.12, PIPE.y, Math.PI, [0.3, 0.2, 0.2]);
    if (burst.isPassed || player.s < burst.s) return;
    burst.isPassed = true;
    track.toWorld(player.s, player.x, DRIPS_FROM, place);
    particles.emit('droplet', place, velocity.set(0, -4, 0), soaking);
    events.emit('splash', { depth: 0.1, speed: player.speed });
  };

  const forget = (playerS) => {
    while (falls.length && falls[0].s < playerS - BEHIND) falls.shift();
    while (bursts.length && bursts[0].s < playerS - BEHIND) jets.stop(bursts.shift().jet);
  };

  const begin = { fall: ({ side }, s) => startFall(s, side), burst: ({ side }, s, player) => startBurst(s, side, player.s) };

  /** Starts what the car will soon come to. */
  const meet = (player) => {
    const tunnel = Math.floor(player.s / LAP_LENGTH) * LAP_LENGTH + TUNNEL.start;
    for (const kind in reached) {
      const from = reached[kind];
      const to = Math.max(from, player.s + Math.max(player.speed, SLOWEST) * LEAD[kind]);
      reached[kind] = to;
      if (to - from > TELEPORT) continue;
      for (const event of course) if (event.kind === kind && tunnel + event.at > from && tunnel + event.at <= to) begin[kind](event, tunnel + event.at, player);
    }
  };

  return {
    falls,
    bursts,

    update(dt, player, run) {
      if (run.phase === 'running') meet(player);
      forget(player.s);
      for (const fall of falls) runFall(fall, dt, player.s);
      for (const burst of bursts) runBurst(burst, player);
      jets.update(dt);
    },

    reset() {
      falls.length = 0;
      for (const { jet } of bursts) jets.stop(jet);
      bursts.length = 0;
      reached.fall = reached.burst = 0;
      course = planCourse();
    },
  };
}
