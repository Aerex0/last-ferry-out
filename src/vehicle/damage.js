import * as THREE from 'three';
import { clamp } from '../core/math.js';

const MAX_STAGE = 3;
const ENGINE_VENT = new THREE.Vector3(0.55, 0.92, 1.1);
const WHEEL_WELL = new THREE.Vector3(0.98, 0.12, 1.82);
const BROKEN_HEADLIGHT = 1;

/** One entry per stage: steam, then smoke; wisps per second, metres, seconds. */
const FUMES = [
  null,
  { rate: 40, size: 0.12, life: 0.35, color: 0x9a9da1 },
  { rate: 70, size: 0.17, life: 0.5, color: 0x4a4847 },
  { rate: 100, size: 0.22, life: 0.65, color: 0x1d1b1a },
];
const FUMES_CARRIED = 0.82;
const SPARKS_PER_SECOND = 160;
const SPARK_BURST = 0.35;

/** Visual wear from heavy hits: update(dt, view) after the car has been posed. */
export function createDamage({ events, particles }, model) {
  const position = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const wisp = { count: 1, spread: 0.5, size: 0, life: 0, color: 0 };
  const spark = { count: 1, spread: 1.8 };
  let stage = 0;
  let phase = 'title';
  let time = 0;
  let fumesOwed = 0;
  let sparksOwed = 0;

  const setStage = (next) => {
    stage = next;
    model.setDamage(stage);
    if (stage < 2) model.setHeadlight(BROKEN_HEADLIGHT, 1);
  };
  events.on('impact', ({ heavy }) => {
    if (heavy && phase === 'running' && stage < MAX_STAGE) setStage(stage + 1);
  });
  events.on('phase', ({ phase: next }) => {
    if (next === 'running' && phase !== 'paused') setStage(0);
    phase = next;
  });

  /** carried is the share of the car's speed a particle keeps; it has already fallen behind for part of the frame. */
  const emit = (kind, from, carried, up, speed, dt, options) => {
    position.copy(from);
    position.z += Math.random() * dt * speed * (1 - carried);
    model.body.localToWorld(position);
    velocity.set(0, 0, -speed * carried).applyQuaternion(rotation);
    velocity.y += up;
    particles.emit(kind, position, velocity, options);
  };

  const fumes = (dt, { speed }) => {
    const { rate, size, life, color } = FUMES[stage];
    Object.assign(wisp, { size, life, color });
    for (fumesOwed += rate * dt; fumesOwed >= 1; fumesOwed--) emit('fumes', ENGINE_VENT, FUMES_CARRIED, 2.4, speed, dt, wisp);
  };

  const sparks = (dt, { speed }) => {
    const bursting = Math.sin(time * 5.3) + Math.sin(time * 8.9) > SPARK_BURST;
    sparksOwed += bursting ? SPARKS_PER_SECOND * clamp(speed / 30, 0, 1) * dt : 0;
    for (; sparksOwed >= 1; sparksOwed--) emit('sparks', WHEEL_WELL, 0.45 + Math.random() * 0.45, 1, speed, dt, spark);
  };

  const flicker = () => {
    const noise = Math.sin(time * 31) + Math.sin(time * 47.3) + Math.sin(time * 7.1);
    model.setHeadlight(BROKEN_HEADLIGHT, noise > 0.4 ? 1 : 0.06);
  };

  const update = (dt, view) => {
    if (stage === 0 || dt === 0) return;
    time += dt;
    model.body.updateWorldMatrix(true, false);
    model.body.getWorldQuaternion(rotation);
    fumes(dt, view);
    if (stage >= 2) flicker();
    if (stage >= 3) sparks(dt, view);
  };

  return { update };
}
