import * as THREE from 'three';
import { EXHAUSTS } from './bodyDetails.js';
import { WHEELS } from './wheels.js';

const REAR_WHEELS = WHEELS.filter((wheel) => !wheel.front);
const MIN_SPEED = 8;

/** carried is the share of the car's speed a particle keeps; the rest is how fast it falls behind. */
const TRAILS = {
  spray: { kind: 'spray', rate: 220, carried: 0.86, up: 4.5, spread: 2.6, size: 0.6, life: 0.6 },
  mist: { kind: 'spray', rate: 80, carried: 0.8, up: 1.2, spread: 1.4, size: 0.34, life: 0.35, color: 0x59636d },
  dust: { kind: 'dust', rate: 60, carried: 0.75, up: 1, spread: 1.5, size: 0.4, life: 0.8 },
  smoke: { kind: 'smoke', rate: 60, carried: 0.6, up: 0.6, spread: 1, size: 0.26, life: 0.6 },
};

/** Turns player state into particle bursts at the rear tyres and exhausts. */
export function createEmitters({ particles, events }, carObject) {
  const position = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const options = { count: 1, spread: 1, size: undefined, life: undefined, color: undefined };
  const budget = new Map();
  let landingForce = 0;
  events.on('land', ({ force }) => {
    landingForce = force;
  });

  const place = (x, y, z) => carObject.localToWorld(position.set(x, y, z));

  const emitAt = (kind, count, spread, size, life, color) => {
    options.count = count;
    options.spread = spread;
    options.size = size;
    options.life = life;
    options.color = color;
    particles.emit(kind, position, velocity, options);
  };

  const take = (key, rate, dt) => {
    const owed = Math.min((budget.get(key) ?? 0) + rate * dt, 12);
    const count = Math.floor(owed);
    budget.set(key, owed - count);
    return count;
  };

  /** Particles are strung out behind the tyre so a fast car leaves a trail rather than separate puffs. */
  const trail = (dt, player, effect, strength) => {
    const count = take(effect, effect.rate * strength, dt);
    const gap = player.speed * dt;
    for (let i = 0; i < count; i++) {
      for (const wheel of REAR_WHEELS) {
        place(wheel.x, 0.15, wheel.z + 0.45 + Math.random() * gap);
        velocity.copy(forward).multiplyScalar(player.speed * effect.carried);
        velocity.y = effect.up;
        emitAt(effect.kind, 1, effect.spread, effect.size, effect.life, effect.color);
      }
    }
  };

  const tyreEffects = (dt, player, atmosphere) => {
    const pace = Math.min(1, player.speed / 60);
    if (player.waterDepth > 0) {
      trail(dt, player, TRAILS.spray, pace);
    } else if (atmosphere.wetness > 0.4) {
      trail(dt, player, TRAILS.mist, pace * atmosphere.wetness);
    }
    if (atmosphere.dust > 0.4 && player.waterDepth === 0) trail(dt, player, TRAILS.dust, pace * atmosphere.dust);
    if (player.slip > 0.25) trail(dt, player, TRAILS.smoke, player.slip);
  };

  const boostFlames = (dt, player) => {
    const count = take('boost', 130, dt);
    for (const pipe of EXHAUSTS) {
      for (let i = 0; i < count; i++) {
        place(pipe.x, pipe.y, pipe.z + Math.random() * 0.25);
        velocity.copy(forward).multiplyScalar(player.speed * 0.96);
        emitAt('boost', 1, 0.3, 0.19, 0.09);
      }
    }
  };

  const landingSparks = (player) => {
    if (landingForce > 4) {
      for (const wheel of REAR_WHEELS) {
        place(wheel.x * 0.8, 0.08, wheel.z);
        velocity.copy(forward).multiplyScalar(player.speed * 0.75);
        velocity.y = 3;
        emitAt('sparks', Math.min(24, Math.round(landingForce * 2)), 5, undefined, undefined);
      }
    }
    landingForce = 0;
  };

  return function update(dt, player, atmosphere) {
    carObject.updateMatrixWorld();
    forward.set(0, 0, -1).applyQuaternion(carObject.quaternion);
    landingSparks(player);
    if (player.boosting) boostFlames(dt, player);
    if (player.grounded && player.speed > MIN_SPEED) tyreEffects(dt, player, atmosphere);
  };
}
