import * as THREE from 'three';
import { HANDLING } from '../config.js';

const CAPACITY = 220;
const BOUNCE = 0.22;
const FRICTION = 0.6;
const FADE_TIME = 0.4;
const DUSTY = new THREE.Color(0.72, 0.69, 0.63);
/** Scanned lumps that masonry breaks into. */
export const LUMPS = ['chunkConcrete', 'chunkMortar', 'chunkStone', 'chunkBrick'];

/** Loose stones and shards with simple ballistic motion, drawn until they fade. */
export function createFragments({ particles }, parts) {
  const pool = Array.from({ length: CAPACITY }, () => ({
    life: 0,
    mesh: LUMPS[0],
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    scale: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    axis: new THREE.Vector3(),
    spin: 0,
    radius: 0,
    puff: null,
  }));
  const turn = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  const still = new THREE.Vector3(0, 0.6, 0);
  const size = new THREE.Vector3();
  const puffOptions = { count: 3, size: 1, spread: 1.6, life: 1.6 };
  let cursor = 0;

  const touchDown = (piece) => {
    piece.position.y = piece.radius;
    piece.velocity.y *= -BOUNCE;
    piece.velocity.x *= FRICTION;
    piece.velocity.z *= FRICTION;
    piece.spin *= FRICTION;
    if (!piece.puff) return;
    particles.emit(piece.puff, piece.position, still, puffOptions);
    piece.puff = null;
  };

  const step = (piece, dt) => {
    piece.velocity.y -= HANDLING.gravity * dt;
    piece.position.addScaledVector(piece.velocity, dt);
    piece.quaternion.premultiply(turn.setFromAxisAngle(piece.axis, piece.spin * dt));
    if (piece.position.y < piece.radius && piece.velocity.y < 0) touchDown(piece);
  };

  return {
    /**
     * Claims a tumbling piece about `length` metres long; the caller then sets its position and velocity, and with `puff` the
     * particles it throws up when it hits the ground.
     */
    spawn(mesh, length, life) {
      cursor = (cursor + 1) % CAPACITY;
      const piece = pool[cursor];
      piece.mesh = mesh;
      const { x, y, z } = parts.bounds(mesh).getSize(size);
      const unit = length / Math.max(x, y, z);
      piece.scale.set(unit, unit * (0.8 + Math.random() * 0.4), unit * (0.8 + Math.random() * 0.4));
      piece.quaternion.random();
      piece.axis.randomDirection();
      piece.spin = (1 + Math.random() * 2) / Math.max(0.25, length);
      piece.radius = length * 0.25;
      piece.life = life;
      piece.puff = null;
      return piece;
    },

    update(dt) {
      for (const piece of pool) {
        if (piece.life <= 0) continue;
        piece.life -= dt;
        step(piece, dt);
        size.copy(piece.scale).multiplyScalar(Math.min(1, Math.max(0, piece.life) / FADE_TIME));
        parts.addFlying(piece.mesh, matrix.compose(piece.position, piece.quaternion, size), DUSTY);
      }
    },

    clear() {
      for (const piece of pool) piece.life = 0;
    },
  };
}
