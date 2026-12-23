import * as THREE from 'three';

const RADIUS = 760;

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
uniform float uTime;
uniform sampler2D uNoise;
varying vec3 vDirection;

float skyline(float angle, float columns, float floorHeight, float rise) {
  float column = floor(angle * columns);
  float random = fract(sin(column * 91.7 + columns) * 43758.5453);
  float notch = step(0.5, fract(angle * columns * 3.0)) * fract(random * 7.0) * 0.012;
  return floorHeight + random * random * rise + notch;
}

void main() {
  vec3 ray = normalize(vDirection);
  float up = max(ray.y, 0.0);
  vec3 colour = mix(uHorizon, uTop, pow(smoothstep(0.0, 0.65, up), 0.7));

  vec2 plane = ray.xz / (up + 0.12);
  float low = texture2D(uNoise, plane * 0.09 + vec2(uTime * 0.006, uTime * 0.002)).r;
  float high = texture2D(uNoise, plane * 0.23 - vec2(uTime * 0.011, 0.0)).g;
  float cloud = smoothstep(0.42, 0.75, low * 0.7 + high * 0.45);
  float facing = max(dot(ray, uSunDirection), 0.0);
  vec3 lining = mix(uTop * 0.45, uHorizon * 1.25 + uSunColor * pow(facing, 6.0) * 0.7, high);
  colour = mix(colour, lining, cloud * smoothstep(0.02, 0.2, up) * 0.85);
  colour += uSunColor * (pow(facing, 350.0) * 7.0 + pow(facing, 24.0) * 0.55 + pow(facing, 4.0) * 0.14) * (1.0 - cloud * 0.6);

  float angle = atan(ray.x, -ray.z) / 6.28318;
  float far = step(ray.y, skyline(angle, 90.0, 0.02, 0.16));
  float near = step(ray.y, skyline(angle + 0.37, 56.0, 0.0, 0.12));
  colour = mix(colour, mix(colour, uFog, 0.55) * 0.9, far * uCity);
  colour = mix(colour, uFog * 0.72, near * uCity);

  colour = mix(uFog, colour, smoothstep(-0.01, 0.13, ray.y));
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
    uTime: shared.uTime,
    uNoise: shared.uNoise,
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
  };

  return { update };
}
