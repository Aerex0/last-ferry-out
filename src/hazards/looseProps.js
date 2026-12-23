import { Body, Box, Vec3, World } from 'cannon-es';
import * as THREE from 'three';
import { CAR, HANDLING, HITS } from '../config.js';
import { lerp } from '../core/math.js';
import { createGround } from '../vehicle/vehicleBody.js';
import { LOOSE_PIECES, OBSTACLES } from './catalog.js';

const { loose: LOOSE } = HITS;
const GROUND = 1;
const SOLID = 2;
const PIECE = 4;
const BUMPER = 8;
const STEP = 1 / 60;
const MAX_STEPS = 3;
const SOLID_RANGE = 50;
const SOLID_BEHIND = 15;
const PARKED_Y = -50;

const between = ([from, to]) => lerp(from, to, Math.random());

/** A rigid piece of a model: its parts relative to the piece's centre, and where that centre sits in the model. */
function createPiece(pieceParts, bounds, mass) {
  const frame = new THREE.Matrix4();
  const box = new THREE.Box3();
  const centre = new THREE.Vector3();
  const size = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  if (pieceParts.length === 1) pieceParts[0].matrix.decompose(centre, quaternion, size);
  frame.makeRotationFromQuaternion(quaternion);
  const toFrame = frame.clone().invert();
  for (const part of pieceParts) {
    const placed = toFrame.clone().multiply(part.matrix);
    box.union(bounds(part.mesh).clone().applyMatrix4(placed));
  }
  box.getCenter(centre);
  box.getSize(size).multiplyScalar(0.5).clampScalar(0.04, 10);
  toFrame.premultiply(new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z));
  return {
    mass,
    halfExtents: size.clone(),
    centre: centre.applyMatrix4(frame).clone(),
    quaternion,
    parts: pieceParts.map(({ mesh, color, matrix }) => ({ mesh, color, matrix: toFrame.clone().multiply(matrix) })),
    spare: [],
  };
}

function createPieces(models, bounds) {
  const pieces = {};
  for (const [type, { partsPerPiece, mass }] of Object.entries(LOOSE_PIECES)) {
    pieces[type] = models[type].map((model) => {
      const count = Math.min(partsPerPiece, model.length);
      return Array.from({ length: Math.ceil(model.length / count) }, (_, i) =>
        createPiece(model.slice(i * count, (i + 1) * count), bounds, mass),
      );
    });
  }
  return pieces;
}

const createWorld = () => {
  const world = new World({ gravity: new Vec3(0, -HANDLING.gravity, 0) });
  world.defaultContactMaterial.friction = 0.35;
  world.defaultContactMaterial.restitution = 0.35;
  const ground = createGround();
  ground.collisionFilterGroup = GROUND;
  world.addBody(ground);
  return world;
};

/**
 * The physics world of knocked-over props: soft obstacles become pooled rigid pieces that bounce off the road,
 * the hard obstacles near the car and the car itself. It never pushes back on the car.
 */
export function createLooseProps(track, parts, models) {
  const world = createWorld();
  const pieces = createPieces(models, parts.bounds);
  const live = [];
  const solids = [];
  const spareSolids = {};
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const partMatrix = new THREE.Matrix4();
  const axisY = new Vec3(0, 1, 0);

  const bumper = new Body({
    type: Body.KINEMATIC,
    shape: new Box(new Vec3(CAR.width / 2, 0.4, CAR.length / 2)),
    position: new Vec3(0, PARKED_Y, 0),
    collisionFilterGroup: BUMPER,
    collisionFilterMask: PIECE,
  });
  world.addBody(bumper);

  const createLoosePiece = (piece) => ({
    piece,
    life: 0,
    body: new Body({
      mass: piece.mass,
      shape: new Box(new Vec3(piece.halfExtents.x, piece.halfExtents.y, piece.halfExtents.z)),
      linearDamping: 0.2,
      angularDamping: 0.3,
      collisionFilterGroup: PIECE,
      collisionFilterMask: GROUND | SOLID | BUMPER,
    }),
  });

  const retire = (index) => {
    const [loose] = live.splice(index, 1);
    world.removeBody(loose.body);
    loose.piece.spare.push(loose);
  };

  const release = (piece, obstacle) => {
    if (live.length === LOOSE.capacity) retire(0);
    const loose = piece.spare.pop() ?? createLoosePiece(piece);
    loose.life = LOOSE.life * lerp(0.8, 1, Math.random());
    position.copy(piece.centre).applyMatrix4(obstacle.matrix);
    quaternion.setFromRotationMatrix(obstacle.matrix).multiply(piece.quaternion);
    loose.body.position.set(position.x, position.y + 0.05, position.z);
    loose.body.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    loose.body.previousPosition.copy(loose.body.position);
    loose.body.previousQuaternion.copy(loose.body.quaternion);
    loose.body.aabbNeedsUpdate = true;
    world.addBody(loose.body);
    live.push(loose);
    return loose.body;
  };

  const knock = (body, player, yaw) => {
    const forward = player.speed * between(LOOSE.forward);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const offset = (body.position.x - player.position.x) * rightX + (body.position.z - player.position.z) * rightZ;
    const sideways = offset * LOOSE.spread + (Math.random() - 0.5) * 2 * LOOSE.spread;
    body.velocity.set(rightZ * forward + rightX * sideways, between(LOOSE.up), -rightX * forward + rightZ * sideways);
    body.angularVelocity.set(
      (Math.random() - 0.5) * LOOSE.spin,
      (Math.random() - 0.5) * LOOSE.spin,
      (Math.random() - 0.5) * LOOSE.spin,
    );
  };

  const createSolid = (type) => {
    const { halfWidth, halfLength, height } = OBSTACLES[type];
    return new Body({
      type: Body.STATIC,
      shape: new Box(new Vec3(halfWidth, height / 2, halfLength)),
      collisionFilterGroup: SOLID,
      collisionFilterMask: PIECE,
    });
  };

  const poseSolid = (body, obstacle) => {
    position.setFromMatrixPosition(obstacle.matrix);
    body.position.set(position.x, obstacle.height / 2, position.z);
    body.quaternion.setFromAxisAngle(axisY, track.yaw(obstacle.s) + obstacle.angle);
    body.aabbNeedsUpdate = true;
  };

  const clearSolids = () => {
    for (const { type, body } of solids) {
      world.removeBody(body);
      spareSolids[type].push(body);
    }
    solids.length = 0;
  };

  const placeSolids = (player, obstacles) => {
    clearSolids();
    for (const obstacle of obstacles) {
      const ahead = obstacle.s - player.s;
      if (!obstacle.heavy || ahead < -SOLID_BEHIND || ahead > SOLID_RANGE) continue;
      const spare = (spareSolids[obstacle.type] ??= []);
      const body = spare.pop() ?? createSolid(obstacle.type);
      poseSolid(body, obstacle);
      world.addBody(body);
      solids.push({ type: obstacle.type, body });
    }
  };

  const moveBumper = (player) => {
    const { x, y, z } = player.position;
    const { orientation } = player;
    bumper.position.set(x, y + 0.65, z);
    bumper.quaternion.set(orientation.x, orientation.y, orientation.z, orientation.w);
    const yaw = track.yaw(player.s) + player.yaw;
    bumper.velocity.set(-Math.sin(yaw) * player.speed, 0, -Math.cos(yaw) * player.speed);
    bumper.aabbNeedsUpdate = true;
  };

  const draw = ({ piece, body, life }) => {
    scale.setScalar(Math.min(1, life / LOOSE.shrink));
    matrix.compose(
      position.copy(body.interpolatedPosition),
      quaternion.copy(body.interpolatedQuaternion),
      scale,
    );
    for (const part of piece.parts) {
      parts.add(part.mesh, partMatrix.multiplyMatrices(matrix, part.matrix), part.color);
    }
  };

  return {
    /** Turns a soft obstacle into loose pieces thrown ahead of the car; false when it has no rigid pieces. */
    scatter(obstacle, player) {
      const variants = pieces[obstacle.type];
      if (!variants) return false;
      const yaw = track.yaw(obstacle.s);
      for (const piece of variants[obstacle.variant % variants.length]) {
        knock(release(piece, obstacle), player, yaw);
      }
      return true;
    },

    update(dt, player, obstacles) {
      for (let i = live.length - 1; i >= 0; i--) {
        live[i].life -= dt;
        if (live[i].life <= 0) retire(i);
      }
      if (live.length === 0) return;
      placeSolids(player, obstacles);
      moveBumper(player);
      world.step(STEP, dt, MAX_STEPS);
      for (const loose of live) draw(loose);
    },

    clear() {
      while (live.length > 0) retire(live.length - 1);
      clearSolids();
    },
  };
}
