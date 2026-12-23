import * as THREE from 'three';
import { SHAPES, particleFragment, particleVertex } from './particleShader.js';

const createParticle = () => ({
  age: 0, life: 0, fresh: false, cloud: false, size: 0, growth: 0, drag: 0, gravity: 0, bounce: 0, alpha: 0, exposure: 0,
  vx: 0, vy: 0, vz: 0,
});

const jitter = (amount) => (Math.random() - 0.5) * amount;
const vary = (value) => value * (0.7 + Math.random() * 0.6);

/** Fixed ring buffer of particles sharing one draw call. */
export function createParticlePool(capacity, sharedUniforms, glowing) {
  const geometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geometry.setIndex(quad.index);
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.instanceCount = capacity;
  const attribute = (name, size) => {
    const buffer = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
    geometry.setAttribute(name, buffer.setUsage(THREE.DynamicDrawUsage));
    return buffer;
  };
  const buffers = [attribute('place', 4), attribute('tint', 4), attribute('sweep', 4), attribute('look', 3)];
  const [place, tint, sweep, look] = buffers.map((buffer) => buffer.array);

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { ...sharedUniforms, glowing: { value: glowing ? 1 : 0 } },
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      blending: glowing ? THREE.AdditiveBlending : THREE.NormalBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  const particles = Array.from({ length: capacity }, createParticle);
  let cursor = 0;
  let alive = 0;

  const spawn = (kind, position, velocity, size, life, spread, color) => {
    const i = cursor;
    cursor = (cursor + 1) % capacity;
    const particle = particles[i];
    if (particle.age >= particle.life) alive++;
    particle.age = 0;
    particle.fresh = true;
    particle.cloud = kind.shape === SHAPES.cloud;
    particle.life = vary(life);
    particle.size = vary(size);
    particle.growth = kind.growth ?? 0;
    particle.drag = kind.drag;
    particle.gravity = kind.gravity;
    particle.bounce = kind.bounce ?? 0;
    particle.alpha = kind.alpha;
    particle.exposure = kind.exposure;
    particle.vx = velocity.x + jitter(spread * 2);
    particle.vy = velocity.y + jitter(spread);
    particle.vz = velocity.z + jitter(spread * 2);

    const at = i * 4;
    const scatter = size * 0.5;
    const brightness = kind.brightness ?? 1;
    place[at] = position.x + jitter(scatter);
    place[at + 1] = position.y + jitter(scatter);
    place[at + 2] = position.z + jitter(scatter);
    tint[at] = color.r * brightness;
    tint[at + 1] = color.g * brightness;
    tint[at + 2] = color.b * brightness;
    sweep[at + 3] = Math.random();
    look[i * 3] = kind.shape;
    look[i * 3 + 2] = kind.softness ?? 0;
  };

  const land = (particle, at, floor) => {
    place[at + 1] = floor;
    particle.vy = Math.abs(particle.vy) * particle.bounce;
    if (particle.bounce === 0) return;
    particle.vx *= 0.7;
    particle.vz *= 0.7;
  };

  const step = (particle, i, dt, cameraVelocity) => {
    const slow = Math.exp(-particle.drag * dt);
    particle.vx *= slow;
    particle.vy = particle.vy * slow - particle.gravity * dt;
    particle.vz *= slow;

    const at = i * 4;
    const width = particle.size * (1 + particle.growth * Math.sqrt(particle.age));
    place[at] += particle.vx * dt;
    place[at + 1] += particle.vy * dt;
    place[at + 2] += particle.vz * dt;
    place[at + 3] = width;
    const floor = width * (particle.cloud ? 0.2 : 0.5);
    if (place[at + 1] < floor) land(particle, at, floor);

    const t = Math.min(1, particle.age / particle.life);
    tint[at + 3] = particle.alpha * Math.min(1, t * 8 + 0.25) * (1 - t * t);
    look[i * 3 + 1] = t;
    sweep[at] = (particle.vx - cameraVelocity.x) * particle.exposure;
    sweep[at + 1] = (particle.vy - cameraVelocity.y) * particle.exposure;
    sweep[at + 2] = (particle.vz - cameraVelocity.z) * particle.exposure;
  };

  const update = (dt, cameraVelocity) => {
    if (alive === 0) return;
    for (let i = 0; i < capacity; i++) {
      const particle = particles[i];
      if (particle.age >= particle.life) continue;
      // A particle is drawn where it was emitted before it starts moving, or it would jump ahead of a fast car.
      const elapsed = particle.fresh ? 0 : dt;
      particle.fresh = false;
      particle.age += elapsed;
      if (particle.age >= particle.life) alive--;
      step(particle, i, elapsed, cameraVelocity);
    }
    for (const buffer of buffers) buffer.needsUpdate = true;
  };

  return { mesh, spawn, update };
}
