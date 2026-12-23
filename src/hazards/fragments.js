import * as THREE from 'three';

const CAPACITY = 320;
const GRAVITY = 22;
const BOUNCE = 0.34;
const FRICTION = 0.7;
const FADE_TIME = 0.4;

/** Loose world-space pieces with simple ballistic motion: scattered props and rubble. */
export function createFragments({ particles }, parts) {
  const pool = Array.from({ length: CAPACITY }, () => ({
    life: 0,
    mesh: 'rock',
    color: new THREE.Color(),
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
  const still = new THREE.Vector3();
  const size = new THREE.Vector3();
  const puffOptions = { count: 3, size: 1.6, spread: 1.2, life: 1.1 };
  let cursor = 0;

  const claim = () => {
    cursor = (cursor + 1) % CAPACITY;
    return pool[cursor];
  };

  const step = (piece, dt) => {
    piece.velocity.y -= GRAVITY * dt;
    piece.position.addScaledVector(piece.velocity, dt);
    turn.setFromAxisAngle(piece.axis, piece.spin * dt);
    piece.quaternion.premultiply(turn);
    if (piece.position.y >= piece.radius || piece.velocity.y >= 0) return;
    piece.position.y = piece.radius;
    piece.velocity.y *= -BOUNCE;
    piece.velocity.x *= FRICTION;
    piece.velocity.z *= FRICTION;
    piece.spin *= FRICTION;
    if (piece.puff) {
      piece.puff = false;
      particles.emit('dust', piece.position, still, puffOptions);
    }
  };

  return {
    claim,

    /** Claims a tumbling piece; the caller then sets its position and velocity. */
    spawn(mesh, color, width, height, depth, life) {
      const piece = claim();
      piece.mesh = mesh;
      piece.color.setRGB(color[0], color[1], color[2]);
      piece.scale.set(width, height, depth);
      piece.quaternion.random();
      piece.axis.randomDirection();
      piece.spin = 3 + Math.random() * 8;
      piece.radius = Math.min(width, height, depth) * 0.4;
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
        parts.add(piece.mesh, matrix.compose(piece.position, piece.quaternion, size), piece.color);
      }
    },

    clear() {
      for (const piece of pool) piece.life = 0;
    },
  };
}
