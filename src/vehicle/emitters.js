import * as THREE from 'three';
import { lerp } from '../core/math.js';
import { WHEELS } from './wheels.js';

const REAR_WHEELS = WHEELS.filter((wheel) => !wheel.front);
const FULL_PACE = 60;
const TREAD = 0.24;
const MOST_PER_FRAME = 60;
const CENTRE_HEIGHT = 0.6;
const TAIL_LIGHTS = { y: 0.7, z: 2.35, running: 0.8, braking: 2.4 };
const SCRAPE = { force: 3, y: 0.05, z: 1.9, halfWidth: 0.6 };

/**
 * rate: per wheel and second at full pace. carried: share of the car's speed a particle keeps, so the wide range lets
 * some hang in the wake while others whip past the camera. up and out: m/s away from the road and the car.
 */
const TRAILS = {
  spray: { kind: 'droplet', wheels: REAR_WHEELS, rate: 900, carried: [0.2, 0.94], up: [0.1, 2.6], out: [-0.5, 1.5] },
  mist: { kind: 'mist', wheels: REAR_WHEELS, rate: 90, carried: [0.45, 0.94], up: [0.1, 0.9], out: [-0.2, 1.4] },
  bowWave: { kind: 'droplet', wheels: WHEELS, rate: 900, carried: [0.3, 0.94], up: [0.6, 4.6], out: [1, 5], size: 0.009, life: 0.7 },
  bowMist: { kind: 'mist', wheels: WHEELS, rate: 110, carried: [0.45, 0.94], up: [0.2, 2.6], out: [0.6, 4], size: 0.45, life: 0.6 },
  dust: { kind: 'dust', wheels: REAR_WHEELS, rate: 40, carried: [0.4, 0.9], up: [0.1, 0.7], out: [0, 1], size: 0.35, life: 0.7 },
  grit: { kind: 'grit', wheels: REAR_WHEELS, rate: 40, carried: [0.2, 0.8], up: [0.5, 3], out: [-0.5, 1], size: 0.012, life: 0.6 },
  smoke: { kind: 'smoke', wheels: REAR_WHEELS, rate: 130, carried: [0.2, 0.85], up: [0.1, 0.8], out: [-0.2, 0.7], size: 0.45, life: 0.8 },
};

const between = ([from, to]) => lerp(from, to, Math.random());

/** Turns the state of the car into spray, smoke and sparks: emit(dt, view, atmosphere) after it has been posed. */
export function createEmitters({ particles, events }, carObject) {
  const position = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const lamps = new THREE.Vector3();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const options = { count: 1, spread: 0.8, size: undefined, life: undefined };
  const owed = Object.fromEntries(Object.keys(TRAILS).map((name) => [name, 0]));
  let landingForce = 0;
  events.on('land', ({ force }) => {
    landingForce = force;
  });

  const place = (x, y, z) => carObject.localToWorld(position.set(x, y, z));

  const faceTravel = (view) => {
    const drift = view.yaw + Math.atan2(view.lateralSpeed, Math.max(view.speed, 1));
    forward.set(0, 0, -1).applyAxisAngle(upAxis, carObject.rotation.y - drift);
    right.set(-forward.z, 0, forward.x);
  };

  const emitAt = ({ kind, size, life }, count, spread) => {
    options.count = count;
    options.spread = spread;
    options.size = size;
    options.life = life;
    particles.emit(kind, position, velocity, options);
  };

  /** Each particle has already fallen behind for its own part of the frame, so a trail never shows separate puffs. */
  const leaveBehind = (effect, wheel, dt, speed) => {
    const carried = between(effect.carried);
    const side = Math.sign(wheel.x);
    place(wheel.x + (Math.random() - 0.5) * TREAD, 0.04, wheel.z + 0.15);
    position.addScaledVector(forward, -Math.random() * dt * speed * (1 - carried));
    velocity.copy(forward).multiplyScalar(speed * carried).addScaledVector(right, side * between(effect.out));
    velocity.y = between(effect.up);
    emitAt(effect, 1, 0.8);
  };

  const trail = (name, strength, dt, speed) => {
    const effect = TRAILS[name];
    owed[name] = Math.min(owed[name] + effect.rate * strength * dt, MOST_PER_FRAME);
    for (; owed[name] >= 1; owed[name]--) {
      for (const wheel of effect.wheels) leaveBehind(effect, wheel, dt, speed);
    }
  };

  const tyreEffects = (dt, { speed, slip, waterDepth }, { wetness, dust }) => {
    const pace = Math.min(1, speed / FULL_PACE);
    const flooded = waterDepth > 0.02;
    if (flooded) {
      trail('bowWave', pace, dt, speed);
      trail('bowMist', pace, dt, speed);
    } else {
      trail('spray', pace * wetness, dt, speed);
      trail('mist', pace * wetness, dt, speed);
      trail('dust', pace * dust * (1 - wetness), dt, speed);
      trail('grit', pace * (0.3 + dust), dt, speed);
    }
    if (slip > 0.2 && !flooded) trail('smoke', slip, dt, speed);
  };

  const touchDown = ({ speed }, { wetness }) => {
    const cloud = wetness > 0.4 ? TRAILS.bowMist : TRAILS.dust;
    velocity.copy(forward).multiplyScalar(speed * 0.75);
    velocity.y = 1.2;
    for (const wheel of WHEELS) {
      place(wheel.x, 0.05, wheel.z);
      emitAt(cloud, Math.round(landingForce * 3), 6);
      emitAt(TRAILS.grit, Math.round(landingForce * 4), 6);
    }
    if (landingForce < SCRAPE.force) return;
    for (let i = 0; i < landingForce * 8; i++) {
      place((Math.random() - 0.5) * 2 * SCRAPE.halfWidth, SCRAPE.y, SCRAPE.z);
      velocity.copy(forward).multiplyScalar(speed * (0.45 + Math.random() * 0.5));
      velocity.y = 0.6;
      options.count = 1;
      options.spread = 2.2;
      options.size = options.life = undefined;
      particles.emit('sparks', position, velocity, options);
    }
  };

  const lightWake = ({ brake }) => {
    place(0, TAIL_LIGHTS.y, TAIL_LIGHTS.z);
    lamps.copy(position);
    particles.setCar(place(0, CENTRE_HEIGHT, 0), lamps, lerp(TAIL_LIGHTS.running, TAIL_LIGHTS.braking, brake));
  };

  return function emit(dt, view, atmosphere) {
    carObject.updateMatrixWorld();
    faceTravel(view);
    lightWake(view);
    if (landingForce > 0) touchDown(view, atmosphere);
    landingForce = 0;
    if (view.grounded && view.speed > 1) tyreEffects(dt, view, atmosphere);
  };
}
