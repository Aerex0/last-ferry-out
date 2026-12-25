import * as THREE from 'three';
import { lerp } from '../../core/math.js';
import { vaultAt } from '../tunnelSection.js';
import { FIRE } from './course.js';
import { bend, createSite } from './site.js';

/** Metres before and behind the fire that the smoke reaches. */
const SPAN = { before: 16, behind: 78 };
const SKINS = 4;
const STEPS = { along: 38, across: 14 };
const HALF_WIDTH = 8.7;
const ORIGIN = FIRE.at + (SPAN.behind - SPAN.before) / 2;

/** Skins of smoke below the vault, one below the other. aSmoke: metres past the fire, metres across, number of the skin. */
function skins() {
  const position = [];
  const smoke = [];
  const index = [];
  for (let skin = 0; skin < SKINS; skin++) {
    for (let row = 0; row <= STEPS.along; row++) {
      const past = lerp(-SPAN.before, SPAN.behind, row / STEPS.along);
      const thickness = lerp(0.62, 0.3, Math.max(0, past) / SPAN.behind);
      for (let column = 0; column <= STEPS.across; column++) {
        const x = lerp(-HALF_WIDTH, HALF_WIDTH, column / STEPS.across);
        const sag = 0.25 * Math.sin(x * 0.9 + skin * 2.1 + past * 0.21);
        position.push(x, vaultAt(x).y - 0.3 - skin * thickness - sag * 0.5, ORIGIN - FIRE.at - past);
        smoke.push(past, x, skin);
        if (!row || !column) continue;
        const corner = skin * (STEPS.along + 1) * (STEPS.across + 1) + row * (STEPS.across + 1) + column;
        index.push(corner, corner - 1, corner - STEPS.across - 2, corner, corner - STEPS.across - 2, corner - STEPS.across - 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aSmoke', new THREE.Float32BufferAttribute(smoke, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const createMaterial = ({ uTime, uNoise }) =>
  new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime, uNoise },
    vertexShader: `
      attribute vec3 aSmoke;
      varying vec3 vSmoke;
      #include <fog_pars_vertex>
      void main() {
        vSmoke = aSmoke;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uNoise;
      varying vec3 vSmoke;
      #include <fog_pars_fragment>
      void main() {
        float past = vSmoke.x;
        float drift = past - uTime * (2.4 - vSmoke.z * 0.35);
        float rolls = texture2D(uNoise, vec2(vSmoke.y / 13.0 + vSmoke.z * 0.37, drift / 29.0)).r;
        float curls = texture2D(uNoise, vec2(vSmoke.y / 4.1 - vSmoke.z * 0.23, drift / 9.0 + rolls * 0.4)).g;
        float thick = 0.24 * exp(-max(past, 0.0) / 34.0) - 0.05 * vSmoke.z - 0.012 * abs(vSmoke.y + 3.0);
        float ends = smoothstep(-${SPAN.before}.0, -4.0, past) * smoothstep(${SPAN.behind}.0, 46.0, past);
        float alpha = smoothstep(0.36, 0.78, rolls * 0.6 + curls * 0.42 + thick) * ends * 0.72;
        vec3 lit = vec3(0.95, 0.3, 0.06) * (0.17 * exp(-past * past / 70.0) * curls * (0.4 + 0.2 * vSmoke.z));
        gl_FragColor = vec4(vec3(0.02, 0.019, 0.018) * (0.6 + curls) + lit, alpha);
        #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });

/** Smoke of the burning lorry that rolls along under the vault. */
export function createSmokeLayer(ctx, uniforms) {
  const mesh = new THREE.Mesh(bend(ctx.track, ORIGIN, skins()), createMaterial(uniforms));
  mesh.renderOrder = 3;
  return createSite(ctx, mesh, { from: FIRE.at - SPAN.before, to: FIRE.at + SPAN.behind });
}
