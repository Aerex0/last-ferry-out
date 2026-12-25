import * as THREE from 'three';
import { merge } from './geometry.js';

/** Both lamps share one light, because every light costs time in every pixel of the city. */
const HEADLIGHTS = { intensity: 50, reach: 75, angle: 0.45, softness: 0.55, decay: 1.1, apart: 0.72 };
const CONE_LENGTH = 14;
const REFLECTION = { width: 2.8, length: 3.7, start: 1.8, shutter: 1 / 50 };
const ALL_LIT = [1, 1];

function radialTexture(shape) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const v = ((y + 0.5) / size) * 2 - 1;
      data.set([255, 255, 255, Math.round(255 * shape(u, v))], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function groundDecal(width, length, texture, options) {
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, ...options });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), material);
  mesh.renderOrder = 1;
  return mesh;
}

const softBox = (u, v) => Math.max(0, 1 - Math.hypot(Math.max(0, Math.abs(u) - 0.45) / 0.55, Math.max(0, Math.abs(v) - 0.6) / 0.4));

const REFLECTION_VERTEX = /* glsl */ `
  varying vec2 vPlace;
  varying vec2 vRoad;
  void main() {
    vPlace = vec2(position.x, 1.0 - uv.y);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vRoad = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
/** The two tail lamps in wet asphalt: a narrow streak each, drawn towards the eye. Puddles and cracks that rush past break them up. */
const REFLECTION_FRAGMENT = /* glsl */ `
  uniform sampler2D noise;
  uniform vec2 travel;
  uniform float strength;
  varying vec2 vPlace;
  varying vec2 vRoad;

  float film(vec2 at) {
    float height = texture2D(noise, at / 2.6).r + (texture2D(noise, at / 0.7).r - 0.5) * 0.35;
    return smoothstep(0.32, 0.52, height) * smoothstep(0.72, 0.52, height);
  }

  void main() {
    float away = vPlace.y;
    float closer = 1.0 - 0.75 * away;
    float off = (abs(vPlace.x) - 0.84 * closer) / (0.085 * closer + 0.015);
    float streak = exp(-off * off) + 0.14 * exp(-off * off * 0.09);
    float fade = min(1.0, away * 9.0) * (1.0 - away) * (1.0 - away);
    float grain = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
    float wet = 0.0;
    for (int i = 0; i < 6; i++) wet += film(vRoad + travel * (float(i) + grain) / 6.0) / 6.0;
    gl_FragColor = vec4(1.0, 0.03, 0.02, streak * fade * (0.16 + 0.85 * wet) * strength);
  }
`;

function lampReflections(noise) {
  const { width, length, start } = REFLECTION;
  const material = new THREE.ShaderMaterial({
    uniforms: { noise: { value: noise }, travel: { value: new THREE.Vector2() }, strength: { value: 0 } },
    vertexShader: REFLECTION_VERTEX,
    fragmentShader: REFLECTION_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), material);
  mesh.position.set(0, 0.025, start + length / 2);
  mesh.renderOrder = 1;
  return mesh;
}

const CONE_VERTEX = /* glsl */ `
  attribute float fade;
  varying float vFade;
  varying vec3 vNormal;
  varying vec3 vToEye;
  void main() {
    vec4 eye = modelViewMatrix * vec4(position, 1.0);
    vFade = fade;
    vNormal = normalMatrix * normal;
    vToEye = -eye.xyz;
    gl_Position = projectionMatrix * eye;
  }
`;
const CONE_FRAGMENT = /* glsl */ `
  uniform float strength;
  varying float vFade;
  varying vec3 vNormal;
  varying vec3 vToEye;
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(vToEye)));
    gl_FragColor = vec4(0.74, 0.84, 1.0, strength * vFade * vFade * facing * facing);
  }
`;

/** Two beams whose edges dissolve where the surface turns away from the eye. */
function lightCones() {
  const cone = (x) => {
    const geometry = new THREE.CylinderGeometry(0.06, 1.5, CONE_LENGTH, 20, 6, true);
    const { count } = geometry.getAttribute('position');
    const fade = Float32Array.from({ length: count }, (_, i) => geometry.getAttribute('uv').getY(i));
    geometry.setAttribute('fade', new THREE.BufferAttribute(fade, 1));
    geometry.translate(0, -CONE_LENGTH / 2, 0).rotateX(Math.PI / 2 - 0.02).scale(1, 0.35, 1);
    return geometry.rotateY(-Math.sign(x) * 0.04).translate(x, 0.6, -1.9);
  };
  const material = new THREE.ShaderMaterial({
    uniforms: { strength: { value: 0 } },
    vertexShader: CONE_VERTEX,
    fragmentShader: CONE_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(merge([cone(-0.72), cone(0.72)], ['fade']), material);
}

/** Headlights, tail light spill and contact shadow, all in car space. */
export function createCarLighting({ particles }) {
  const object = new THREE.Group();
  const { reach, angle, softness, decay } = HEADLIGHTS;
  const beam = new THREE.SpotLight(0xdbe9ff, 0, reach, angle, softness, decay);
  beam.position.set(0, 0.6, -2.15);
  beam.target.position.set(0, 0, -22);

  const cones = lightCones();
  const reflections = lampReflections(particles.noise);
  const { travel, strength } = reflections.material.uniforms;
  const shadow = groundDecal(2.5, 5.2, radialTexture(softBox), { color: 0x000000 });
  shadow.position.y = 0.015;
  object.add(beam, beam.target, cones, reflections, shadow);
  const lamps = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  /** The level of the left and right lamp is 0..1; the light moves over to the one that still works. */
  const update = (player, atmosphere, [left, right] = ALL_LIT) => {
    const { headlights, wetness, dust } = atmosphere;
    beam.intensity = HEADLIGHTS.intensity * headlights * (left + right) * 0.5;
    beam.distance = reach * Math.max(1, headlights);
    beam.position.x = HEADLIGHTS.apart * (right - left);
    particles.setBeam(object.localToWorld(lamps.copy(beam.position)), object.getWorldDirection(ahead).negate(), beam.intensity);
    const haze = headlights * (0.05 + dust * 0.14);
    cones.material.uniforms.strength.value = haze;
    cones.visible = haze > 0.02;

    const shine = (1 + player.brake * 1.8) * wetness * wetness;
    strength.value = 0.38 * shine * Math.max(0, 1 - player.y);
    const blur = player.speed * REFLECTION.shutter;
    travel.value.set(Math.sin(object.parent.rotation.y) * blur, Math.cos(object.parent.rotation.y) * blur);
    shadow.material.opacity = 0.75 * Math.max(0, 1 - player.y * 0.45);
  };

  return { object, update };
}
