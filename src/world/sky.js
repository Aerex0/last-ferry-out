import * as THREE from 'three';
import { createSkylineTexture } from './skylineTexture.js';

const RADIUS = 860;

const VERTEX = `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uFog;
uniform vec3 uSunColor;
uniform vec3 uSunDirection;
uniform float uCity;
uniform float uClear;
uniform float uTime;
uniform sampler2D uNoise;
uniform sampler2D uSkyline;
varying vec3 vDirection;

void main() {
  vec3 ray = normalize(vDirection);
  float up = max(ray.y, 0.0);
  vec3 colour = mix(uHorizon, uTop, pow(smoothstep(0.0, 0.65, up), 0.7));

  vec2 plane = ray.xz / (up + 0.12);
  float low = texture2D(uNoise, plane * 0.09 + vec2(uTime * 0.006, uTime * 0.002)).r;
  float high = texture2D(uNoise, plane * 0.23 - vec2(uTime * 0.011, 0.0)).g;
  float cloud = smoothstep(0.42, 0.75, low * 0.7 + high * 0.45);
  float facing = max(dot(ray, uSunDirection), 0.0);
  vec3 lining = mix(uTop * 0.55, uHorizon * 1.25 + uSunColor * pow(facing, 6.0) * 0.7, high);
  colour = mix(colour, lining, cloud * smoothstep(0.02, 0.2, up) * 0.85);
  colour += uSunColor * (pow(facing, 350.0) * 7.0 + pow(facing, 24.0) * 0.55 + pow(facing, 4.0) * 0.14) * (1.0 - cloud * 0.6);

  float angle = atan(ray.x, -ray.z) / 6.28318;
  float rise = up / 0.3;
  if (rise < 1.0) {
    vec2 at = vec2(angle * 2.0, rise);
    vec3 far = textureLod(uSkyline, at, 0.0).rgb;
    vec3 near = textureLod(uSkyline, vec2(angle * 2.0 + 0.41, rise * 1.35), 0.0).rgb;
    float haze = smoothstep(0.55, 0.0, rise);
    vec3 glow = uSunColor * pow(facing, 5.0) * 0.18;
    colour = mix(colour, mix(uTop * 0.9, uFog, 0.55 + haze * 0.35) + glow, far.r * uCity * uClear * 0.85);
    colour = mix(colour, mix(uTop * 0.35, uFog * 0.6, 0.45), far.b * uCity * 0.7 * smoothstep(1.0, 0.55, rise));
    colour = mix(colour, mix(uTop * 0.45, uFog, 0.5 + haze * 0.4) + glow * 0.4, near.g * step(rise, 0.74) * uCity * uClear);
  }

  colour = mix(uFog, colour, smoothstep(-0.02, 0.09, ray.y));
  gl_FragColor = vec4(colour, 1.0);
}`;

export function createSky({ scene, camera, track }, shared) {
  const uniforms = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uFog: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() },
    uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
    uCity: { value: 1 },
    uClear: { value: 1 },
    uTime: shared.uTime,
    uNoise: shared.uNoise,
    uSkyline: { value: createSkylineTexture() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 32, 16), material);
  dome.renderOrder = 1;
  dome.frustumCulled = false;
  dome.layers.enable(1);
  scene.add(dome);

  const update = (player, atmosphere, sunDirection) => {
    track.toWorld(player.s, 0, 0, dome.position);
    dome.position.x = camera.position.x;
    dome.position.z = camera.position.z;
    uniforms.uTop.value.fromArray(atmosphere.skyTop);
    uniforms.uHorizon.value.fromArray(atmosphere.skyHorizon);
    uniforms.uFog.value.fromArray(atmosphere.fogColor);
    uniforms.uSunColor.value.fromArray(atmosphere.sunColor).multiplyScalar(1 - atmosphere.enclosed);
    uniforms.uSunDirection.value.copy(sunDirection);
    uniforms.uCity.value = 1 - atmosphere.enclosed;
    uniforms.uClear.value = 1 - atmosphere.rain * 0.65;
  };

  return { update };
}
