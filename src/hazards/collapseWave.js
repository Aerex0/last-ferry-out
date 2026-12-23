import * as THREE from 'three';
import { ROAD } from '../config.js';
import { createRandom, smoothstep } from '../core/math.js';
import { createNoiseTexture } from './noiseTexture.js';
import { createWavePuffs } from './wavePuffs.js';
import {
  crackFragment,
  crackVertex,
  sheetFragment,
  sheetVertex,
  veilFragment,
  veilVertex,
} from './waveShaders.js';

const SHEET_WIDTH = 120;
const SHEET_HEIGHT = 75;
const SHEET_SETBACK = 8;
const CHUNKS = 60;
const CRACK_SEGMENTS = 24;
const CRACK_LENGTH = 46;
const CRACK_WIDTH = 2.6;
const DUST_DARK = new THREE.Color(0.035, 0.024, 0.018);
const DUST_LIGHT = new THREE.Color(0.34, 0.24, 0.15);

const shader = (uniforms, vertexShader, fragmentShader, extra) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    ...extra,
  });

const createSheet = (uniforms) => {
  const geometry = new THREE.PlaneGeometry(SHEET_WIDTH, SHEET_HEIGHT, 24, 1);
  geometry.translate(0, SHEET_HEIGHT / 2 - 2, 0);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const across = position.getX(i) / (SHEET_WIDTH / 2);
    position.setZ(i, -across * across * 14);
  }
  const material = shader(uniforms, sheetVertex, sheetFragment, {
    side: THREE.DoubleSide,
    depthWrite: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 2;
  return mesh;
};

const createChunks = () => {
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.6, 0),
    new THREE.MeshStandardMaterial({ color: 0x5c5044, roughness: 0.95, flatShading: true }),
    CHUNKS,
  );
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  return mesh;
};

const createCracks = (uniforms) => {
  const vertices = (CRACK_SEGMENTS + 1) * 2 * 2;
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  const uv = [];
  const index = [];
  for (let side = 0; side < 2; side++) {
    const first = side * (CRACK_SEGMENTS + 1) * 2;
    for (let i = 0; i <= CRACK_SEGMENTS; i++) {
      const along = (i / CRACK_SEGMENTS) * CRACK_LENGTH;
      uv.push(along, 0, along, 1);
      if (i === CRACK_SEGMENTS) continue;
      const at = first + i * 2;
      index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
    }
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(
    geometry,
    shader(uniforms, crackVertex, crackFragment, {
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
};

/** The dust and debris front chasing the player, drawn at run.wave.s. */
export function createCollapseWave(ctx) {
  const { scene, track, camera } = ctx;
  const uniforms = {
    noise: { value: createNoiseTexture() },
    time: { value: 0 },
    dustDark: { value: new THREE.Color() },
    dustLight: { value: new THREE.Color() },
    fogColor: { value: new THREE.Color() },
    fogDensity: { value: 0 },
  };
  const crackUniforms = { ...uniforms, strength: { value: 0 }, travel: { value: 0 } };
  const veilUniforms = { ...uniforms, strength: { value: 0 } };

  const sheet = createSheet(uniforms);
  const puffs = createWavePuffs(ctx, uniforms);
  const chunks = createChunks();
  const cracks = createCracks(crackUniforms);
  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    shader(veilUniforms, veilVertex, veilFragment, { depthTest: false }),
  );
  veil.frustumCulled = false;
  veil.renderOrder = 20;
  scene.add(sheet, puffs.mesh, chunks, cracks, veil);

  const random = createRandom(77);
  const rubble = Array.from({ length: CHUNKS }, () => ({
    x: (random() - 0.5) * 34,
    ahead: random() * 9 - 1,
    size: 0.4 + random() ** 3 * 2.6,
    hop: 1 + random() * 6,
    rate: 1.5 + random() * 2.5,
    phase: random() * Math.PI,
    axis: new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(),
  }));
  const position = new THREE.Vector3();
  const size = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();
  let time = 0;

  const tint = (atmosphere) => {
    const [r, g, b] = atmosphere.fogColor;
    uniforms.fogColor.value.setRGB(r, g, b);
    uniforms.fogDensity.value = atmosphere.fogDensity;
    uniforms.dustDark.value.setRGB(r, g, b).multiplyScalar(0.2).lerp(DUST_DARK, 0.6);
    uniforms.dustLight.value.setRGB(r, g, b).lerp(DUST_LIGHT, 0.55);
  };

  const inView = (waveS) => {
    track.toWorld(waveS, 0, 6, position).sub(camera.position);
    camera.getWorldDirection(forward);
    return position.length() < 25 || forward.dot(position.normalize()) > -0.15;
  };

  const tumble = (waveS, enclosed) => {
    const narrow = 1 - 0.6 * enclosed;
    rubble.forEach((piece, i) => {
      const bounce = Math.abs(Math.sin(time * piece.rate + piece.phase));
      track.toWorld(
        waveS + piece.ahead + bounce * 2,
        piece.x * narrow,
        piece.size * 0.3 + bounce * piece.hop * narrow,
        position,
      );
      rotation.setFromAxisAngle(piece.axis, time * piece.rate * 1.7 + piece.phase);
      size.set(1, 0.6, 0.85).multiplyScalar(piece.size * narrow);
      chunks.setMatrixAt(i, matrix.compose(position, rotation, size));
    });
    chunks.instanceMatrix.needsUpdate = true;
  };

  const spreadCracks = (waveS) => {
    const attribute = cracks.geometry.attributes.position;
    let vertex = 0;
    for (const edge of [-ROAD.halfWidth + 0.6, ROAD.halfWidth - 0.6]) {
      for (let i = 0; i <= CRACK_SEGMENTS; i++) {
        const s = waveS + (i / CRACK_SEGMENTS) * CRACK_LENGTH;
        for (const offset of [-CRACK_WIDTH / 2, CRACK_WIDTH / 2]) {
          track.toWorld(s, edge + offset, 0.04, position);
          attribute.setXYZ(vertex++, position.x, position.y, position.z);
        }
      }
    }
    attribute.needsUpdate = true;
    crackUniforms.travel.value = waveS;
  };

  return {
    update(dt, player, run, atmosphere) {
      time += dt;
      const { wave } = run;
      uniforms.time.value = time;
      tint(atmosphere);

      const visible = inView(wave.s);
      sheet.visible = chunks.visible = visible;
      if (visible) {
        track.toWorld(wave.s - SHEET_SETBACK, 0, 0, sheet.position);
        sheet.rotation.y = track.yaw(wave.s);
        tumble(wave.s, atmosphere.enclosed);
      }
      puffs.update(player, wave, time, atmosphere.enclosed, visible);

      crackUniforms.strength.value = smoothstep(0.35, 0.8, wave.proximity);
      cracks.visible = crackUniforms.strength.value > 0;
      if (cracks.visible) spreadCracks(wave.s);

      veilUniforms.strength.value = run.phase === 'running' ? smoothstep(0.4, 1, wave.proximity) : 0;
      veil.visible = veilUniforms.strength.value > 0;
    },
  };
}
