import * as THREE from 'three';
import { FOG_LIGHT } from './heightFog.js';
import { SKY_PHOTO_PARS } from './photos/skyPhotos.js';
import { createStormTexture } from './boulevard/stormTexture.js';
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
uniform vec3 uPhotoTint;
uniform float uContrast;
uniform vec3 uGlow;
uniform float uDust;
uniform float uStorm;
uniform sampler2D uStormCloud;
uniform float uTime;
uniform sampler2D uPhoto;
uniform sampler2D uNextPhoto;
uniform vec4 uPhotoSun;
uniform vec3 uPhotoShare;
uniform sampler2D uSkyline;
varying vec3 vDirection;
${FOG_LIGHT}
${SKY_PHOTO_PARS}

const float MIDDLE_GREY = 1.35;
const float RIDGE_RISE = 0.55;
// Where the wall of sand begins and how far it spreads, as angles to the right of -z, and how high it reaches.
const vec3 STORM = vec3(-0.12, 2.5, 0.56);

float brightness(vec3 colour) { return dot(colour, vec3(0.2126, 0.7152, 0.0722)); }

vec3 graded(vec3 photo) {
  return photo * uPhotoTint * pow(clamp(brightness(photo) / MIDDLE_GREY, 0.01, 2.0), uContrast - 1.0);
}

// Towards the sun the cloud cover ends above the horizon, in a ragged edge that is lit from below.
vec3 underClouds(vec3 clouds, vec3 ray) {
  float sunSide = 0.5 + 0.5 * dot(normalize(ray.xz + 1e-4), normalize(uSunDirection.xz));
  float above = ray.y - 0.2 * pow(sunSide, 6.0) + brightness(clouds) * 0.16;
  float open = smoothstep(0.05, -0.05, above) * pow(sunSide, 5.0);
  vec3 lit = clouds + uGlow * brightness(clouds) * exp(-max(above, 0.0) * 8.0) * pow(sunSide, 4.0);
  return mix(lit, uGlow, open);
}

// A shape far away behind a veil of haze (0 to 1): never as pale as the sky it stands against.
vec3 silhouette(vec3 behind, vec3 haze, float veil) {
  vec3 shape = haze * mix(0.5, 0.95, veil);
  return shape * min(1.0, 0.78 * brightness(behind) / brightness(shape));
}

vec3 stormWall(vec3 sky, vec3 haze, vec3 ray) {
  vec2 at = vec2((atan(ray.x, -ray.z) - STORM.x) / STORM.y, ray.y / STORM.z);
  if (at.x < 0.0 || at.x > 1.0 || at.y > 1.0) return sky;
  // Small billows roll slowly over the large ones and tear the edge of the wall.
  float small = texture2D(uStormCloud, at * vec2(3.1, 2.3) + vec2(-0.0013, 0.0027) * uTime).r - 0.4;
  vec4 cloud = texture2D(uStormCloud, at + small * vec2(0.008, 0.04));
  cloud.r *= 1.0 + small * 0.5;
  cloud.a = smoothstep(0.08, 0.7, cloud.a + small * 0.7 * (1.0 - cloud.a));
  vec3 sand = haze * mix(vec3(0.2, 0.17, 0.155), vec3(1.0, 0.9, 0.78), cloud.r);
  return mix(sky, sand, cloud.a * uStorm * smoothstep(1.0, 0.85, at.x));
}

void main() {
  vec3 ray = normalize(vDirection);
  float up = max(ray.y, 0.0);
  vec3 plain = mix(uHorizon, uTop, pow(smoothstep(0.0, 0.65, up), 0.7));
  vec3 colour = mix(plain, graded(skyPhoto(uPhoto, ray, uPhotoSun.xy)), uPhotoShare.x);
  if (uPhotoShare.z > 0.0) colour = mix(colour, mix(plain, graded(skyPhoto(uNextPhoto, ray, uPhotoSun.zw)), uPhotoShare.y), uPhotoShare.z);

  float facing = max(dot(ray, uSunDirection), 0.0);
  if (uGlow.r > 0.0) colour = underClouds(colour, ray);
  colour += uSunColor * (pow(facing, 1500.0) * 9.0 + pow(facing, 60.0) * 0.35);
  vec3 haze = uFog + fogLight(facing);

  if (uStorm > 0.0) colour = stormWall(colour, haze, ray);
  float rise = up / 0.3;
  if (rise < 1.0) {
    float angle = atan(ray.x, -ray.z) / 6.28318;
    vec2 at = vec2(angle * 2.0, rise);
    vec3 far = textureLod(uSkyline, at, 0.0).rgb;
    vec3 near = textureLod(uSkyline, vec2(angle * 2.0 + 0.41, rise * 1.35), 0.0).rgb;
    float depth = smoothstep(0.55, 0.0, rise);
    vec3 behind = colour;
    vec2 ridge = vec2(textureLod(uSkyline, vec2(angle + 0.37, 0.5), 0.0).a * 1.2, textureLod(uSkyline, vec2(angle, 0.5), 0.0).a) * RIDGE_RISE;
    vec2 hills = smoothstep(ridge + 0.004, ridge - 0.004, vec2(rise)) * uCity;
    colour = mix(colour, silhouette(behind, haze, 0.75 * (1.0 - rise)), hills.x);
    colour = mix(colour, silhouette(colour, haze, 0.8 * (1.0 - smoothstep(0.0, 0.7, rise))), hills.y);
    behind = mix(behind, colour, uStorm);
    colour = mix(colour, silhouette(behind, haze, 0.6 + depth * 0.3), far.r * uCity * uClear * 0.8);
    colour = mix(colour, silhouette(behind, haze, 0.0), far.b * uCity * 0.6 * smoothstep(1.0, 0.55, rise));
    colour = mix(colour, silhouette(behind, haze, 0.3 + depth * 0.5), near.g * step(rise, 0.74) * uCity * uClear);
  }

  colour = mix(haze, colour, smoothstep(-0.02, 0.05 + 0.45 * uDust, ray.y));
  gl_FragColor = vec4(colour, 1.0);
}`;

export function createSky({ scene, camera, track }, photos) {
  const uniforms = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uFog: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() },
    uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
    uCity: { value: 1 },
    uClear: { value: 1 },
    uPhotoTint: { value: new THREE.Color() },
    uContrast: { value: 1 },
    uGlow: { value: new THREE.Color() },
    uDust: { value: 0 },
    uStorm: { value: 0 },
    uStormCloud: { value: createStormTexture() },
    uTime: { value: 0 },
    uPhoto: { value: null },
    uNextPhoto: { value: null },
    uPhotoSun: { value: new THREE.Vector4() },
    uPhotoShare: { value: new THREE.Vector3() },
    uSkyline: { value: createSkylineTexture() },
    fogSun: THREE.UniformsLib.fog.fogSun,
    fogSunColor: THREE.UniformsLib.fog.fogSunColor,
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

  const hangPhotos = ({ sky, nextSky, skyBlend, skyExposure, skyTint, skyContrast, sunAzimuth, sunElevation }) => {
    const [now, next] = [photos[sky], photos[nextSky]];
    uniforms.uPhoto.value = now.background;
    uniforms.uNextPhoto.value = next.background;
    uniforms.uPhotoSun.value.set(sunAzimuth, now.liftTo(sunElevation), sunAzimuth, next.liftTo(sunElevation));
    uniforms.uPhotoShare.value.set(now.share, next.share, skyBlend);
    uniforms.uPhotoTint.value.fromArray(skyTint).multiplyScalar(skyExposure);
    uniforms.uContrast.value = skyContrast;
  };

  const clock = new THREE.Clock();
  const update = (player, atmosphere, sunDirection) => {
    track.toWorld(player.s, 0, 0, dome.position);
    dome.position.x = camera.position.x;
    dome.position.z = camera.position.z;
    hangPhotos(atmosphere);
    uniforms.uTop.value.fromArray(atmosphere.skyTop);
    uniforms.uHorizon.value.fromArray(atmosphere.skyHorizon);
    uniforms.uFog.value.fromArray(atmosphere.fogColor);
    uniforms.uSunColor.value.fromArray(atmosphere.sunColor).multiplyScalar((1 - atmosphere.enclosed) * (1 - atmosphere.rain));
    uniforms.uSunDirection.value.copy(sunDirection);
    uniforms.uGlow.value.fromArray(atmosphere.skyGlow);
    uniforms.uCity.value = 1 - atmosphere.enclosed;
    uniforms.uClear.value = 1 - atmosphere.rain * 0.65;
    // The air before the storm is clear.
    uniforms.uDust.value = atmosphere.dust * (1 - 0.82 * atmosphere.storm);
    uniforms.uStorm.value = atmosphere.storm;
    uniforms.uTime.value = clock.getElapsedTime();
  };

  return { update };
}
