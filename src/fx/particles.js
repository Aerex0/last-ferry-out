import * as THREE from 'three';

const CAPACITY = { alpha: 1150, additive: 350 };

const KINDS = {
  smoke: { blend: 'alpha', color: 0xaeb0b4, alpha: 0.3, size: 0.5, growth: 2.6, life: 0.9, drag: 1.6, gravity: -0.8 },
  spray: { blend: 'alpha', color: 0xdcecf8, alpha: 0.42, size: 0.4, growth: 2.4, life: 0.6, drag: 1.1, gravity: 9 },
  dust: { blend: 'alpha', color: 0xc19a6b, alpha: 0.26, size: 0.6, growth: 2.8, life: 1, drag: 1.8, gravity: 0.4 },
  chunk: { blend: 'alpha', color: 0x3a342f, alpha: 1, size: 0.16, growth: 0, life: 1.1, drag: 0.4, gravity: 18 },
  sparks: { blend: 'additive', color: 0xffa030, alpha: 1, size: 0.05, growth: 0, life: 0.45, drag: 1, gravity: 14, stretch: 0.014 },
  fire: { blend: 'additive', color: 0xff6a18, alpha: 0.7, size: 0.8, growth: 1.4, life: 0.8, drag: 0.9, gravity: -2.5 },
  boost: { blend: 'additive', color: 0x5aa8ff, alpha: 0.85, size: 0.2, growth: 0.5, life: 0.14, drag: 0.3, gravity: 0 },
};

const vertexShader = /* glsl */ `
  attribute vec4 offsetSize;
  attribute vec4 tint;
  attribute vec4 stretch;
  uniform float fogDensity;
  varying vec2 vUv;
  varying vec4 vTint;
  varying float vFog;

  void main() {
    vec4 centre = viewMatrix * vec4(offsetSize.xyz, 1.0);
    vec3 axis = mat3(viewMatrix) * stretch.xyz;
    float spin = stretch.w;
    vec2 corner = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy;
    float length2d = length(axis.xy);
    if (length2d > 0.001) {
      vec2 along = axis.xy / length2d;
      corner = along * position.x * (1.0 + length2d / offsetSize.w) + vec2(-along.y, along.x) * position.y;
    }
    centre.xy += corner * offsetSize.w;
    gl_Position = projectionMatrix * centre;

    float depth = -centre.z;
    vFog = 1.0 - exp(-fogDensity * fogDensity * depth * depth);
    vUv = position.xy + 0.5;
    vTint = vec4(tint.rgb, tint.a * smoothstep(0.8, 3.5, depth));
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D puff;
  uniform vec3 fogColor;
  uniform vec3 light;
  uniform float additive;
  varying vec2 vUv;
  varying vec4 vTint;
  varying float vFog;

  void main() {
    float alpha = texture2D(puff, vUv).a * vTint.a;
    if (alpha < 0.004) discard;
    vec3 color = vTint.rgb * mix(light, vec3(1.0), additive);
    color = mix(color, fogColor, vFog * (1.0 - additive));
    alpha *= 1.0 - vFog * additive;
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function puffTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const v = ((y + 0.5) / size) * 2 - 1;
      const lumps = 0.8 + 0.2 * Math.sin(u * 7 + Math.sin(v * 5)) * Math.sin(v * 8 + u * 3);
      const falloff = Math.max(0, 1 - Math.hypot(u, v)) ** 1.4;
      data.set([255, 255, 255, Math.round(255 * Math.min(1, falloff * lumps * 1.5))], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Fixed ring buffer of billboards sharing one draw call. */
function createPool(capacity, blending, uniforms) {
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.getAttribute('position'));
  const attribute = () =>
    new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const offsetSize = attribute();
  const tint = attribute();
  const stretch = attribute();
  geometry.setAttribute('offsetSize', offsetSize);
  geometry.setAttribute('tint', tint);
  geometry.setAttribute('stretch', stretch);

  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, additive: { value: blending === THREE.AdditiveBlending ? 1 : 0 } },
    vertexShader,
    fragmentShader,
    blending,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  const state = Array.from({ length: capacity }, () => ({
    age: 0, fresh: false, life: 0, size: 0, growth: 0, drag: 0, gravity: 0, alpha: 0, stretch: 0, vx: 0, vy: 0, vz: 0,
  }));
  let cursor = 0;
  let limit = capacity;
  let alive = 0;

  const setLimit = (scale) => {
    limit = Math.max(1, Math.min(capacity, Math.round(capacity * scale)));
    geometry.instanceCount = limit;
    cursor %= limit;
  };

  const spawn = (kind, position, velocity, size, life, spread, color) => {
    const i = cursor;
    cursor = (cursor + 1) % limit;
    const p = state[i];
    if (p.age >= p.life) alive++;
    p.age = 0;
    p.fresh = true;
    p.life = life * (0.7 + Math.random() * 0.6);
    p.size = size * (0.7 + Math.random() * 0.6);
    p.growth = kind.growth * size;
    p.drag = kind.drag;
    p.gravity = kind.gravity;
    p.alpha = kind.alpha;
    p.stretch = kind.stretch ?? 0;
    p.vx = velocity.x + (Math.random() - 0.5) * spread * 2;
    p.vy = velocity.y + (Math.random() - 0.5) * spread;
    p.vz = velocity.z + (Math.random() - 0.5) * spread * 2;
    const jitter = size * 0.5;
    offsetSize.setXYZW(
      i,
      position.x + (Math.random() - 0.5) * jitter,
      position.y + (Math.random() - 0.5) * jitter,
      position.z + (Math.random() - 0.5) * jitter,
      p.size,
    );
    tint.setXYZW(i, color.r, color.g, color.b, 0);
    stretch.setXYZW(i, 0, 0, 0, Math.random() * Math.PI * 2);
  };

  const step = (i, p, dt) => {
    const slow = Math.exp(-p.drag * dt);
    p.vx *= slow;
    p.vy = p.vy * slow - p.gravity * dt;
    p.vz *= slow;
    const o = i * 4;
    const data = offsetSize.array;
    data[o] += p.vx * dt;
    data[o + 3] = p.size + p.growth * p.age;
    data[o + 1] = Math.max(data[o + 3] * 0.4, data[o + 1] + p.vy * dt);
    data[o + 2] += p.vz * dt;
    const t = p.age / p.life;
    tint.array[o + 3] = t < 1 ? p.alpha * Math.min(1, t * 8 + 0.2) * (1 - t * t) : 0;
    stretch.array[o] = p.vx * p.stretch;
    stretch.array[o + 1] = p.vy * p.stretch;
    stretch.array[o + 2] = p.vz * p.stretch;
  };

  const update = (dt) => {
    if (alive === 0) return;
    for (let i = 0; i < capacity; i++) {
      const p = state[i];
      if (p.age >= p.life) continue;
      // A particle is drawn where it was emitted before it starts moving, or it would jump ahead of a fast car.
      const elapsed = p.fresh ? 0 : dt;
      p.fresh = false;
      p.age += elapsed;
      if (p.age >= p.life) alive--;
      step(i, p, elapsed);
    }
    offsetSize.needsUpdate = true;
    tint.needsUpdate = true;
    stretch.needsUpdate = true;
  };

  return { mesh, spawn, update, setLimit };
}

export function createParticles({ scene, quality, events }) {
  const uniforms = {
    puff: { value: puffTexture() },
    fogColor: { value: new THREE.Color() },
    fogDensity: { value: 0 },
    light: { value: new THREE.Color(1, 1, 1) },
  };
  const pools = {
    alpha: createPool(CAPACITY.alpha, THREE.NormalBlending, uniforms),
    additive: createPool(CAPACITY.additive, THREE.AdditiveBlending, uniforms),
  };
  const colors = Object.fromEntries(Object.entries(KINDS).map(([name, kind]) => [name, new THREE.Color(kind.color)]));
  const custom = new THREE.Color();

  const applyQuality = (settings) => {
    for (const pool of Object.values(pools)) pool.setLimit(settings.particleScale);
  };
  applyQuality(quality.settings);
  events.on('quality', ({ settings }) => applyQuality(settings));
  scene.add(pools.alpha.mesh, pools.additive.mesh);

  const readColor = (value) => {
    if (typeof value === 'number') return custom.setHex(value);
    if (Array.isArray(value)) return custom.fromArray(value);
    return custom.copy(value);
  };

  return {
    emit(name, position, velocity, options) {
      const kind = KINDS[name];
      const color = options?.color === undefined ? colors[name] : readColor(options.color);
      const count = options?.count ?? 1;
      for (let i = 0; i < count; i++) {
        pools[kind.blend].spawn(
          kind,
          position,
          velocity,
          options?.size ?? kind.size,
          options?.life ?? kind.life,
          options?.spread ?? 1,
          color,
        );
      }
    },

    update(dt, atmosphere) {
      const fog = uniforms.fogColor.value.fromArray(atmosphere.fogColor);
      uniforms.fogDensity.value = atmosphere.fogDensity;
      uniforms.light.value.fromArray(atmosphere.sunColor).multiplyScalar(0.3 * atmosphere.sunIntensity);
      uniforms.light.value.addScalar(0.15 + 0.35 * atmosphere.ambient).add(fog);
      pools.alpha.update(dt);
      pools.additive.update(dt);
    },
  };
}
