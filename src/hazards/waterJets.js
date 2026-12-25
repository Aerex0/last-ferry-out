import * as THREE from 'three';
import { AIR_LIGHT } from '../fx/particleShader.js';

const JETS = 3;
const DROPS = 340;
/** Seconds that water is seen after it has left the pipe. */
const FLIGHT = 2.3;
const GRAVITY = 9.81;
/** This share of the drops is torn off on the way and falls short. */
const TORN = 0.12;

const vertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  // When the water leaves the pipe, how far it strays to both sides, and a seed.
  attribute vec4 aDrop;
  attribute float aJet;
  // Where a pipe has burst, and the seconds since then.
  uniform vec4 uFrom[${JETS}];
  // How fast the water comes out of it, and the seconds until it hits the wall.
  uniform vec4 uAlong[${JETS}];
  uniform float uTime;
  varying vec2 vUv;
  varying vec2 vGrain;
  varying float vAlpha;
  varying vec3 vLight;
  ${AIR_LIGHT}

  void main() {
    vec4 from = uFrom[int(aJet)];
    vec4 along = uAlong[int(aJet)];
    float t = fract(aDrop.x + uTime / ${FLIGHT.toFixed(2)}) * ${FLIGHT.toFixed(2)};
    if (t > from.w) {
      gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
      return;
    }
    bool isTorn = aDrop.w < ${TORN.toFixed(2)};
    float pace = isTorn ? 0.3 + 5.0 * aDrop.w : 0.96 + 0.08 * aDrop.w;
    vec3 aside = normalize(vec3(along.z, 0.0, -along.x));
    vec3 start = along.xyz * pace + (aside * aDrop.y + vec3(0.0, aDrop.z, 0.0)) * length(along.xyz) * 0.055;
    float hits = along.w / pace;
    float flown = min(t, hits);
    float since = t - flown;
    vec3 motion = start - vec3(0.0, ${GRAVITY} * flown, 0.0);
    vec3 place = from.xyz + start * flown - vec3(0.0, ${(GRAVITY / 2).toFixed(3)} * flown * flown, 0.0);
    float wide = isTorn ? 0.05 : mix(0.08, 0.42, flown / hits) * (0.6 + 0.8 * aDrop.w);
    float tall = 0.3 + length(motion) * (isTorn ? 0.03 : 0.12);
    float alpha = isTorn ? 0.4 : 0.55;
    vec2 grain = vec2(0.4, 0.06);
    if (since > 0.0) {
      // On the wall it bursts into spray that falls down along it.
      vec2 fan = vec2(cos(aDrop.w * 40.0), sin(aDrop.w * 57.0));
      motion = aside * fan.x * 4.0 - normalize(along.xyz) * (0.4 + 1.1 * aDrop.w) + vec3(0.0, 1.5 + 2.5 * fan.y, 0.0);
      place += motion * since - vec3(0.0, ${(GRAVITY / 2).toFixed(3)} * since * since, 0.0);
      wide = tall = 0.6 + 2.2 * since;
      alpha = 0.32 * smoothstep(0.0, 0.05, since) * (1.0 - smoothstep(0.2, 0.9, since));
      grain = vec2(0.22);
    }
    if (place.y < 0.0) alpha = 0.0;
    vec4 mvPosition = viewMatrix * vec4(place, 1.0);
    vec2 seen = (viewMatrix * vec4(motion, 0.0)).xy;
    vec2 up = since > 0.0 ? vec2(0.0, 1.0) : normalize(seen + vec2(0.0, 1e-3));
    mvPosition.xy += up * position.y * tall + vec2(up.y, -up.x) * position.x * wide;
    vUv = position.xy * 2.0;
    vGrain = vUv * vec2(wide, tall) * grain + aDrop.w * vec2(7.3, 3.1);
    vAlpha = alpha * smoothstep(0.6, 3.0, -mvPosition.z);
    vLight = airLight(place);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D uNoise;
  varying vec2 vUv;
  varying vec2 vGrain;
  varying float vAlpha;
  varying vec3 vLight;

  void main() {
    float body = (1.0 - vUv.x * vUv.x) * (1.0 - vUv.y * vUv.y);
    vec3 strands = texture2D(uNoise, vGrain).rgb;
    float alpha = smoothstep(0.0, 0.8, body - (0.6 - strands.r) * 1.6) * vAlpha;
    if (alpha < 0.01) discard;
    float glint = smoothstep(0.52, 0.8, strands.r + 0.4 * strands.g - 0.2);
    gl_FragColor = vec4(vLight * mix(0.34, 1.0, glint), alpha);
    #include <fog_fragment>
  }
`;

function createDrops() {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry().setIndex(quad.index).setAttribute('position', quad.attributes.position);
  const count = JETS * DROPS;
  const drops = Float32Array.from({ length: count * 4 }, (_, i) => (i % 4 === 1 || i % 4 === 2 ? Math.random() + Math.random() - 1 : Math.random()));
  geometry.setAttribute('aDrop', new THREE.InstancedBufferAttribute(drops, 4));
  geometry.setAttribute('aJet', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i % JETS), 1));
  geometry.instanceCount = count;
  return geometry;
}

/** Water that shoots out of burst pipes in an arch over the road and breaks on the wall across from them, drawn in one call. */
export function createWaterJets({ scene, particles }) {
  const jets = Array.from({ length: JETS }, () => ({ isRunning: false, from: new THREE.Vector4(), along: new THREE.Vector4() }));
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    ...particles.air,
    uNoise: { value: particles.noise },
    uTime: { value: 0 },
    uFrom: { value: jets.map(({ from }) => from) },
    uAlong: { value: jets.map(({ along }) => along) },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true });
  const mesh = new THREE.Mesh(createDrops(), material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 2;
  scene.add(mesh);

  const stop = (jet) => {
    jet.isRunning = false;
    jet.from.w = -1;
  };
  jets.forEach(stop);

  return {
    /** Water comes out at `from` with the speed `along` and flies for `seconds`; returns what stop() needs, or null when all jets are taken. */
    start(from, along, seconds) {
      const jet = jets.find(({ isRunning }) => !isRunning);
      if (!jet) return null;
      jet.isRunning = true;
      jet.from.set(from.x, from.y, from.z, 0);
      jet.along.set(along.x, along.y, along.z, seconds);
      return jet;
    },
    stop,

    update(dt) {
      uniforms.uTime.value += dt;
      mesh.visible = false;
      for (const jet of jets) {
        if (!jet.isRunning) continue;
        jet.from.w += dt;
        mesh.visible = true;
      }
    },
  };
}
