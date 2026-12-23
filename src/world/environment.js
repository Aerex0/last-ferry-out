import * as THREE from 'three';
import { LEGS, legAt, sampleAtmosphere } from './route.js';

const FADE_DISTANCE = 70;

const ACCENTS = {
  downtown: ['#c8d8e4', '#8fa4b4', '#dfe8ee', '#ffd9a0'],
  harbor: ['#ff7030', '#ff9a50', '#ffb428', '#5a6a80'],
  tunnel: ['#bfffee', '#bfffee', '#bfffee', '#bfffee'],
  boulevard: ['#ffc070', '#ffb060', '#c08050', '#ffe0b0'],
};

function createProbeScene(zone, look) {
  const scene = new THREE.Scene();
  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color().fromArray(look.skyTop) },
      uHorizon: { value: new THREE.Color().fromArray(look.skyHorizon) },
      uGround: { value: new THREE.Color().fromArray(look.fogColor).multiplyScalar(0.25) },
    },
    vertexShader: 'varying vec3 vRay; void main() { vRay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGround; varying vec3 vRay;
      void main() {
        float y = normalize(vRay).y;
        vec3 colour = mix(uHorizon, uTop, smoothstep(0.0, 0.6, y));
        gl_FragColor = vec4(mix(uGround, colour, smoothstep(-0.15, 0.05, y)), 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), sky));
  const panel = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 14; i++) {
    const colour = new THREE.Color(ACCENTS[zone][i % 4]).multiplyScalar(2.5);
    const mesh = new THREE.Mesh(panel, new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide }));
    const angle = (i / 14) * Math.PI * 2;
    mesh.position.set(Math.cos(angle) * 30, 2 + ((i * 7) % 5) * 3, Math.sin(angle) * 30);
    mesh.scale.set(2 + (i % 3), 1 + (i % 2) * 3, 1);
    mesh.lookAt(0, mesh.position.y, 0);
    scene.add(mesh);
  }
  return scene;
}

/** One prefiltered sky per zone, built at load and swapped under a brief intensity dip. */
export function createEnvironment({ renderer, scene }) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const maps = {};
  let start = 0;
  for (const { zone, length } of LEGS) {
    maps[zone] = pmrem.fromScene(createProbeScene(zone, sampleAtmosphere(start + length / 2)), 0.04).texture;
    start += length;
  }
  pmrem.dispose();

  const update = (s, atmosphere) => {
    const { start, end } = legAt(s);
    const edge = Math.min(end - s, start ? s - start : FADE_DISTANCE);
    scene.environment = maps[atmosphere.zone];
    scene.environmentIntensity = (0.35 + 0.65 * Math.min(1, edge / FADE_DISTANCE)) * (0.35 + atmosphere.ambient * 0.8);
  };

  update(0, sampleAtmosphere(0));
  return { update };
}
