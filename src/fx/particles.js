import * as THREE from 'three';
import { createNoiseTexture } from './noiseTexture.js';
import { createParticlePool } from './particlePool.js';
import { SHAPES } from './particleShader.js';

const { line: LINE, shard: SHARD, cloud: CLOUD } = SHAPES;
const CAPACITY = { sharp: 1800, soft: 700, glow: 500 };
const TAIL_LIGHT = 0xff1408;
const CAMERA_CUT = 200;

/** Sizes are real widths in metres; exposure is the time a moving particle is smeared over, in seconds. */
const KINDS = {
  droplet: { pool: 'sharp', shape: LINE, color: 0xb4c0cb, alpha: 0.2, size: 0.006, life: 0.4, drag: 1.5, gravity: 9.8, exposure: 1 / 80 },
  grit: { pool: 'sharp', shape: SHARD, color: 0x57524b, alpha: 1, size: 0.03, life: 1.3, drag: 0.3, gravity: 9.8, bounce: 0.3, exposure: 1 / 160 },
  glass: { pool: 'sharp', shape: SHARD, color: 0xd9f2f6, alpha: 0.85, size: 0.02, life: 1.2, drag: 0.4, gravity: 9.8, bounce: 0.35, exposure: 1 / 160 },
  chunk: { pool: 'sharp', shape: SHARD, color: 0x4a443d, alpha: 1, size: 0.16, life: 1.6, drag: 0.15, gravity: 9.8, bounce: 0.2, exposure: 1 / 200 },
  mist: { pool: 'soft', shape: CLOUD, softness: 1.1, color: 0x98a4af, alpha: 0.24, size: 0.35, growth: 1.8, life: 0.5, drag: 2.5, gravity: 0.6, exposure: 1 / 60 },
  smoke: { pool: 'soft', shape: CLOUD, softness: 1.2, color: 0x8b8e92, alpha: 0.3, size: 0.4, growth: 2.4, life: 1, drag: 2, gravity: -0.6, exposure: 1 / 90 },
  fumes: { pool: 'soft', shape: CLOUD, softness: 0.7, color: 0x2b2928, alpha: 0.6, size: 0.2, growth: 2.2, life: 0.6, drag: 2, gravity: -0.8, exposure: 1 / 90 },
  dust: { pool: 'soft', shape: CLOUD, softness: 0.95, color: 0x857a6b, alpha: 0.5, size: 0.7, growth: 1.5, life: 1.4, drag: 1.7, gravity: 0.25, exposure: 1 / 120 },
  sparks: { pool: 'glow', shape: LINE, color: 0xffb050, brightness: 4, alpha: 1, size: 0.009, life: 0.6, drag: 0.8, gravity: 9.8, bounce: 0.45, exposure: 1 / 60 },
};

export function createParticles({ renderer, scene, camera, quality, events }) {
  const noise = createNoiseTexture();
  const uniforms = {
    noise: { value: noise },
    fogColor: { value: new THREE.Color() },
    fogDensity: { value: 0 },
    light: { value: new THREE.Color(1, 1, 1) },
    beam: { value: new THREE.Vector4() },
    beamAlong: { value: new THREE.Vector3(0, 0, -1) },
    lampColor: { value: new THREE.Color(TAIL_LIGHT) },
    lamp: { value: new THREE.Vector4() },
    car: { value: new THREE.Vector3() },
    pixel: { value: 0.001 },
  };
  const pools = {
    soft: createParticlePool(CAPACITY.soft, uniforms, false),
    sharp: createParticlePool(CAPACITY.sharp, uniforms, false),
    glow: createParticlePool(CAPACITY.glow, uniforms, true),
  };
  const colors = Object.fromEntries(Object.entries(KINDS).map(([name, kind]) => [name, new THREE.Color(kind.color)]));
  const custom = new THREE.Color();
  const cameraVelocity = new THREE.Vector3();
  const lastEye = new THREE.Vector3();
  let density = quality.settings.particleScale;
  events.on('quality', ({ settings }) => {
    density = settings.particleScale;
  });
  for (const { mesh } of Object.values(pools)) scene.add(mesh);

  const readColor = (value) => {
    if (typeof value === 'number') return custom.setHex(value);
    if (Array.isArray(value)) return custom.fromArray(value);
    return custom.copy(value);
  };

  const followCamera = (dt) => {
    if (dt > 0) cameraVelocity.subVectors(camera.position, lastEye).divideScalar(dt);
    if (cameraVelocity.length() > CAMERA_CUT) cameraVelocity.setScalar(0);
    lastEye.copy(camera.position);
    uniforms.pixel.value = 2 / (camera.projectionMatrix.elements[5] * renderer.domElement.height);
  };

  return {
    /** Tileable cloud noise, shared with everything else made of dust, water or worn stone. */
    noise,
    /** The uniforms of AIR_LIGHT in particleShader.js. */
    air: { light: uniforms.light, beam: uniforms.beam, beamAlong: uniforms.beamAlong },

    emit(name, position, velocity, options) {
      const kind = KINDS[name];
      const color = options?.color === undefined ? colors[name] : readColor(options.color);
      const count = options?.count ?? 1;
      const size = options?.size ?? kind.size;
      const life = options?.life ?? kind.life;
      const spread = options?.spread ?? 1;
      for (let i = 0; i < count; i++) {
        if (Math.random() < density) pools[kind.pool].spawn(kind, position, velocity, size, life, spread, color);
      }
    },

    /** Clouds thin out in front of the car at `position` and take on the glow of its tail lights at `lamps`. */
    setCar(position, lamps, brightness) {
      uniforms.car.value.copy(position);
      uniforms.lamp.value.set(lamps.x, lamps.y, lamps.z, brightness);
    },

    /** The headlights are at `position`, shine along `direction` and are as bright as the spotlight of the car. */
    setBeam(position, direction, intensity) {
      uniforms.beam.value.set(position.x, position.y, position.z, intensity / Math.PI);
      uniforms.beamAlong.value.copy(direction);
    },

    update(dt, atmosphere) {
      const fog = uniforms.fogColor.value.fromArray(atmosphere.fogColor);
      uniforms.fogDensity.value = atmosphere.fogDensity;
      uniforms.light.value.fromArray(atmosphere.sunColor).multiplyScalar(0.3 * atmosphere.sunIntensity * (1 - atmosphere.enclosed));
      uniforms.light.value.addScalar(0.02 + 0.48 * atmosphere.ambient).add(fog);
      followCamera(dt);
      for (const name in pools) pools[name].update(dt, cameraVelocity);
    },
  };
}
