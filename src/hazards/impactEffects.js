import * as THREE from 'three';
import { CAR } from '../config.js';
import { clamp, lerp } from '../core/math.js';
import { LUMPS } from './fragments.js';

/**
 * What bursts out when the car hits a material: particle kind, how many at full strength, throw to the sides and up in
 * m/s, and overrides.
 */
const BURSTS = {
  metal: [
    { kind: 'sparks', count: 130, spread: 9 },
    { kind: 'glass', count: 90, spread: 8 },
    { kind: 'grit', count: 40, spread: 7 },
    { kind: 'smoke', count: 8, spread: 4, size: 0.7, life: 0.8 },
  ],
  stone: [
    { kind: 'dust', count: 26, spread: 7, size: 1, life: 1.1 },
    { kind: 'grit', count: 150, spread: 9, size: 0.035 },
    { kind: 'chunk', count: 26, spread: 7, size: 0.1 },
    { kind: 'sparks', count: 40, spread: 7 },
  ],
  wood: [
    { kind: 'grit', count: 110, spread: 8, size: 0.05, color: 0x9a7748 },
    { kind: 'dust', count: 6, spread: 5, size: 0.7, life: 0.8 },
  ],
  plastic: [
    { kind: 'grit', count: 40, spread: 7, size: 0.03, color: 0xc4501f },
    { kind: 'grit', count: 24, spread: 7, size: 0.02 },
  ],
  glass: [
    { kind: 'glass', count: 130, spread: 8, size: 0.028 },
    { kind: 'sparks', count: 14, spread: 6 },
  ],
};
/** Share of the car's speed that debris takes along; the car drives into what is slower than itself. */
const CARRIED = [0.12, 0.7];
const LIGHT_SHARE = 0.55;
const CONTACT = { height: 0.45, reach: 0.9 };
const THROWN = { stone: LUMPS, glass: ['shard'], wood: ['splinter'] };
const RING = { puffs: 16, chunks: 12, stones: 9 };
/** Slower than this many m/s nothing flies off; `sparks`, `grit` and `dust` are particles per second. */
const SCRAPE = { speed: 4, sparks: 180, grit: 120, dust: 18 };
/** Darker than the haze behind it, so a falling piece can be spotted from far away. */
const TRAIL_DUST = 0x4b443c;

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (from, to) => lerp(from, to, Math.random());
/** Whole particles due in this frame at `rate` per second, right on average. */
const due = (rate, dt) => Math.floor(rate * dt + Math.random());

/** Debris of collisions and of heavy pieces hitting the road. */
export function createImpactEffects({ track, particles }, fragments) {
  const position = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const options = { count: 1, spread: 1, size: undefined, life: undefined, color: undefined };

  const emit = (kind, count, spread, size, life, color) => {
    options.count = count;
    options.spread = spread;
    options.size = size;
    options.life = life;
    options.color = color;
    particles.emit(kind, position, velocity, options);
  };

  const burst = ({ kind, count, spread, size, life, color }, amount, speed) => {
    for (let i = Math.round(count * amount); i > 0; i--) {
      velocity.copy(forward).multiplyScalar(speed * between(...CARRIED));
      velocity.y = between(0, spread * 0.8);
      emit(kind, 1, spread, size, life, color);
    }
  };

  const throwPieces = (names, count, speed) => {
    for (let i = 0; i < count; i++) {
      const piece = fragments.spawn(pick(names), between(0.1, 0.34), between(1.4, 2.4));
      piece.position.copy(position).setY(between(0.3, 0.8));
      piece.velocity.copy(forward).multiplyScalar(speed * between(0.3, 0.9));
      piece.velocity.x += between(-5, 5);
      piece.velocity.y = between(1, 5.5);
      piece.velocity.z += between(-5, 5);
    }
  };

  const outwards = (angle, speed, up) => velocity.set(Math.cos(angle) * speed, up, Math.sin(angle) * speed);

  return {
    /** The car running into an obstacle; strength 0..1. */
    crash({ x, madeOf, heavy }, player, strength) {
      const contactX = clamp(x, player.x - CONTACT.reach, player.x + CONTACT.reach);
      track.toWorld(player.s + CAR.length / 2, contactX, player.y + CONTACT.height, position);
      const yaw = track.yaw(player.s);
      forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      const amount = lerp(0.35, 1, strength) * (heavy ? 1 : LIGHT_SHARE);
      for (const effect of BURSTS[madeOf]) burst(effect, amount, player.speed);
      if (THROWN[madeOf]) throwPieces(THROWN[madeOf], Math.round(14 * amount), player.speed);
    },

    /** A piece `size` metres across hitting the road: dust rolls outwards, a plume stands over it, stones scatter. */
    groundHit(ground, size, madeOf) {
      position.copy(ground).setY(0.3);
      for (let i = 0; i < RING.puffs; i++) {
        outwards((i / RING.puffs) * Math.PI * 2, between(4, 9), between(0.2, 1.4));
        emit('dust', 1, 1, size * between(0.7, 1.1), between(1.8, 3));
      }
      velocity.set(0, 3.2, 0);
      emit('dust', 5, 2.4, size * 1.5, 3.4);
      emit('grit', 50, 9, 0.04, 1.6);
      emit('chunk', RING.chunks, 7, 0.12, 1.8);
      for (let i = 0; i < RING.stones; i++) {
        const piece = fragments.spawn(pick(THROWN[madeOf] ?? THROWN.stone), between(0.12, 0.42), between(2, 3.2));
        piece.position.copy(position);
        piece.velocity.copy(outwards(Math.random() * Math.PI * 2, between(1.5, 5), between(1.5, 5)));
      }
    },

    /** A wreck or block sliding along the road at `speed`. */
    scrape(at, madeOf, speed, dt) {
      if (speed < SCRAPE.speed) return;
      position.set(at.x + between(-0.8, 0.8), 0.06, at.z + between(-0.8, 0.8));
      velocity.copy(forward).multiplyScalar(speed * between(0.3, 0.9));
      velocity.y = 0.6;
      if (madeOf === 'metal') emit('sparks', due(SCRAPE.sparks, dt), 2);
      else emit('grit', due(SCRAPE.grit, dt), 2, 0.03);
      emit('dust', due(SCRAPE.dust, dt), 1, 0.6, 1.2);
    },

    /** Dust and grit shed by a piece that is coming loose or falling. */
    shed(at, size) {
      position.copy(at);
      velocity.set(0, -2, 0);
      emit('dust', 2, 1.2, size * 0.9, 1.6, TRAIL_DUST);
      emit('grit', 4, 1.8, 0.06, 2.2);
    },
  };
}
