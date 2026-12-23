import * as THREE from 'three';
import { clamp } from '../core/math.js';

const MAX_STAGE = 3;
const HOOD = new THREE.Vector3(0.1, 0.66, -1.3);
const WHEEL_WELL = new THREE.Vector3(0.98, 0.2, 1.82);
const BROKEN_HEADLIGHT = 1;

/** One entry per stage: puffs per second, metres, seconds. */
const SMOKE = [
  null,
  { rate: 26, size: 0.2, life: 0.55, colour: 0x8f9296 },
  { rate: 48, size: 0.28, life: 0.8, colour: 0x5c5a59 },
  { rate: 75, size: 0.36, life: 1.3, colour: 0x2b2928 },
];
const SPARKS_PER_SECOND = 130;
const SPARK_BURST = 0.35;

/** Visual wear from heavy hits: update(dt, view) after the car has been posed. */
export function createDamage({ events, particles }, model) {
  const position = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const options = { count: 1, spread: 0, size: 0, life: 0, color: undefined };
  let stage = 0;
  let phase = 'title';
  let time = 0;
  let smokeOwed = 0;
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

  /** carried is the share of the car's speed a particle keeps; gap strings particles out over one frame's travel. */
  const emit = (kind, from, carried, up, view, gap) => {
    position.copy(from);
    position.z += Math.random() * gap;
    model.body.localToWorld(position);
    velocity.set(0, 0, -view.speed * carried).applyQuaternion(rotation);
    velocity.y += up;
    particles.emit(kind, position, velocity, options);
  };

  const smoke = (dt, view) => {
    const { rate, size, life, colour } = SMOKE[stage];
    smokeOwed += rate * dt;
    options.size = size;
    options.life = life;
    options.color = colour;
    options.spread = 0.35;
    for (; smokeOwed >= 1; smokeOwed--) emit('smoke', HOOD, 1.1, 3.4, view, view.speed * dt);
  };

  const sparks = (dt, view) => {
    const bursting = Math.sin(time * 5.3) + Math.sin(time * 8.9) > SPARK_BURST;
    sparksOwed += bursting ? SPARKS_PER_SECOND * clamp(view.speed / 30, 0, 1) * dt : 0;
    options.size = undefined;
    options.life = undefined;
    options.color = undefined;
    options.spread = 2.4;
    for (; sparksOwed >= 1; sparksOwed--) emit('sparks', WHEEL_WELL, 0.8, 2.2, view, view.speed * dt);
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
    smoke(dt, view);
    if (stage >= 2) flicker();
    if (stage >= 3) sparks(dt, view);
  };

  return { update };
}
