import * as THREE from 'three';
import { HANDLING } from '../config.js';

const CAPACITY = 220;
const BOUNCE = 0.22;
const FRICTION = 0.6;
const FADE_TIME = 0.4;
const WHITE = new THREE.Color(1, 1, 1);

/** Loose stones and shards with simple ballistic motion, drawn until they fade. */
export function createFragments({ particles }, parts) {
  const pool = Array.from({ length: CAPACITY }, () => ({
    life: 0,
    mesh: 'stone0',
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    scale: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    axis: new THREE.Vector3(),
    spin: 0,
    radius: 0,
    puff: false,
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
    piece.puff = false;
    particles.emit('dust', piece.position, still, puffOptions);
  };

  const step = (piece, dt) => {
    piece.velocity.y -= HANDLING.gravity * dt;
    piece.position.addScaledVector(piece.velocity, dt);
    piece.quaternion.premultiply(turn.setFromAxisAngle(piece.axis, piece.spin * dt));
    if (piece.position.y < piece.radius && piece.velocity.y < 0) touchDown(piece);
  };

  return {
    /** Claims a tumbling piece about `length` metres long; the caller then sets its position and velocity. */
    spawn(mesh, length, life) {
      cursor = (cursor + 1) % CAPACITY;
      const piece = pool[cursor];
      piece.mesh = mesh;
      piece.scale.set(length, length * (0.7 + Math.random() * 0.3), length * (0.6 + Math.random() * 0.5));
      piece.quaternion.random();
      piece.axis.randomDirection();
      piece.spin = (1 + Math.random() * 2) / Math.max(0.25, length);
      piece.radius = length * 0.25;
      piece.life = life;
      piece.puff = false;
      return piece;
    },

    update(dt) {
      for (const piece of pool) {
        if (piece.life <= 0) continue;
        piece.life -= dt;
        step(piece, dt);
        size.copy(piece.scale).multiplyScalar(Math.min(1, Math.max(0, piece.life) / FADE_TIME));
        parts.add(piece.mesh, matrix.compose(piece.position, piece.quaternion, size), WHITE);
      }
    },

    clear() {
      for (const piece of pool) piece.life = 0;
    },
  };
}
