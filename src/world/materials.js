import * as THREE from 'three';
import { projectFallen } from './buildings/fallShader.js';
import { useCheapReflections } from './cheapReflections.js';
import { patchMaterial } from './patchMaterial.js';
import { DECAL_PARS, SURFACE_PARS } from './surfaces.js';
import { TUBE_PARS, TUNNEL_PARS, useTubeLight } from './tubeLight.js';
import { WEATHERING_PARS } from './weathering.js';

/** Where the power of the lamps of an instance comes from: GLSL for its vertex shader. */
const POWER = {
  // A negative power marks a faulty lamp that stutters; zero is dead.
  own: { pars: '', value: '(aPower < 0.0 ? step(0.1, sin(uTime * 21.0 + aPower * 40.0) + sin(uTime * 6.7 + aPower * 90.0)) : aPower)' },
  // For the tubes of the tunnel aPower is twice the number of their cell, and one more on the right.
  tunnel: {
    pars: `${TUNNEL_PARS}\n${TUBE_PARS}`,
    value: 'tubePower(mod(aPower, 2.0) < 0.5 ? tunnelCell(floor(aPower / 2.0), 0).r : tunnelCell(floor(aPower / 2.0), 0).g, floor(aPower / 2.0))',
  },
};

/**
 * The photo of each part, projected in metres from its dominant side, under dirt, rust and the shade near the ground.
 * Rain has washed dirt down stone walls from a cornice twelve metres up.
 */
const WEAR = `
{
  int layer = int(vSkin.x + 0.5);
  float gloss = vSkin.y;
  bool isSand = layer == SAND;
  vec3 facing = abs(vPropNormal);
  bool upward = facing.y > max(facing.x, facing.z);
  bool sideways = facing.x > facing.z;
  vec2 at = upward ? vPropPosition.xz : sideways ? vPropPosition.zy : vPropPosition.xy;
  vec4 broad = texture2D(uNoise, at / 7.0 + vPropPosition.w);
  vec4 fine = texture2D(uNoise, at / 1.1 + vPropPosition.w);
  Surface skin = surfacePhoto(layer, at + vPropPosition.w * 9.0);
  float grime = isSand ? 0.0 : smoothstep(0.3, 0.8, broad.r * 0.65 + fine.g * 0.4) * (1.0 - 0.75 * smoothstep(0.75, 0.95, gloss));
  diffuseColor.rgb *= skin.colour / uSurfaceMean[layer].rgb * mix(0.4, 1.0, skin.shade) * mix(1.12, 0.55, grime);
  if (layer == METAL) {
    float rusty = smoothstep(0.62, 0.74, broad.g * 0.65 + fine.r * 0.4) * (1.0 - gloss);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.052, 0.03), rusty * 0.6);
  }
  if (layer == STONE) {
    float below = clamp((12.0 - vPropHeight) / 7.0, 0.0, 0.99);
    diffuseColor.rgb *= 1.0 - 0.7 * texture(uDecalColour, vec3((vPropPosition.x + vPropPosition.z) / 5.3, 1.0 - below, float(LEAKS))).a;
  }
  if (!isSand) diffuseColor.rgb *= mix(0.36, 1.0, smoothstep(-0.05, 0.8, vPropHeight));
  propRough = mix(mix(skin.rough, 0.07, gloss), 0.95, grime * (1.0 - gloss * 0.6));
  weather(diffuseColor.rgb, propRough, dot(vPropTurn * vPropNormal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), isSand ? 0.0 : 0.6 + skin.shade * 0.2 - gloss * 0.3);
  propLean = vPropTurn * (upward ? vec3(skin.slope.x, 0.0, skin.slope.y) : sideways ? vec3(0.0, skin.slope.yx) : vec3(skin.slope, 0.0)) * (1.0 - gloss);
}`;

const propShader = (power, isInTunnel) => (shader) => {
  useCheapReflections(shader, 0.6);
  if (isInTunnel) useTubeLight(shader, 'vPropHeight');
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      attribute float aGlow;
      attribute float aPower;
      attribute vec2 aSkin;
      uniform float uTime;
      varying float vGlow;
      varying float vPropHeight;
      varying vec3 vPropNormal;
      varying vec4 vPropPosition;
      flat varying vec2 vSkin;
      flat varying mat3 vPropTurn;
      ${power.pars}`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vGlow = aGlow * ${power.value};
      vSkin = aSkin;
      vPropNormal = normal;
      vPropPosition = vec4(position * length(instanceMatrix[0].xyz), fract(instanceMatrix[3].x * 0.137));
      vPropHeight = (instanceMatrix * vec4(position, 1.0)).y;
      vPropTurn = mat3(viewMatrix) * mat3(normalize(instanceMatrix[0].xyz), normalize(instanceMatrix[1].xyz), normalize(instanceMatrix[2].xyz));`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying float vGlow;
      varying float vPropHeight;
      varying vec3 vPropNormal;
      varying vec4 vPropPosition;
      flat varying vec2 vSkin;
      flat varying mat3 vPropTurn;
      float propRough;
      vec3 propLean;
      ${SURFACE_PARS}
      ${DECAL_PARS}
      ${WEATHERING_PARS}`,
    )
    .replace('#include <color_fragment>', `#include <color_fragment>\n${WEAR}`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = propRough;')
    .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + propLean);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor * vGlow * 5.0;');
};

const createPainted = (uniforms, key, power, isInTunnel) =>
  patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1 }), key, uniforms, propShader(power, isInTunnel));

/** Everything built from painted shapes, see geometry.js. Huge things far away stand outside the tunnel even where they seem to be in it. */
export const createPropMaterial = (uniforms, isGiant = false) => createPainted(uniforms, isGiant ? 'giant' : 'prop', POWER.own, !isGiant);

export const createTubesMaterial = (uniforms) => createPainted(uniforms, 'tubes', POWER.tunnel, true);

/** Soft dark blot laid on the ground under anything heavy. */
export const createContactMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: `
      varying vec2 vAt;
      void main() {
        vAt = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vAt;
      void main() {
        float shade = smoothstep(1.0, 0.25, length(vAt)) * 0.72;
        gl_FragColor = vec4(vec3(0.0), shade);
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

/** Light that falls out of a shop onto the paving: from the front (uv.y 1), which is as wide as the shop, to the kerb. */
export const createSpillMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: `
      varying vec2 vAt;
      varying vec3 vLight;
      void main() {
        vAt = vec2(uv.x * 2.0 - 1.0, uv.y);
        vLight = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vAt;
      varying vec3 vLight;
      void main() {
        float across = smoothstep(1.0, 0.45, abs(vAt.x) * mix(1.0, 1.25, vAt.y));
        gl_FragColor = vec4(vLight * across * vAt.y * vAt.y, 0.0);
      }`,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

const flutter = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aGlow;\nuniform float uTime;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float gust = instanceMatrix[3].x + instanceMatrix[3].z * 0.7;
      float ripple = sin(uTime * 9.0 + position.x * 3.1 + gust) + 0.5 * sin(uTime * 15.7 + position.x * 5.3 + position.y * 2.0);
      transformed.z += ripple * aGlow * 0.16;
      transformed.y += ripple * aGlow * 0.05;`,
    );
};

/** Tape, awnings and flags: aGlow doubles as looseness, so tied edges (0) stay put. */
export function createClothMaterials(uniforms) {
  const create = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const flutterOnFacade = (shader) => {
    flutter(shader);
    projectFallen(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', 'vColor = mix(instanceColor, vec3(0.42, 0.39, 0.31), color.r) * 0.8;');
  };
  return {
    cloth: patchMaterial(create(), 'cloth', uniforms, flutter),
    awning: patchMaterial(create(), 'awning', uniforms, flutterOnFacade),
  };
}

/** Additive neon lettering; aInfo.x picks the atlas row and aInfo.z leans it with its building. */
export function createSignMaterial(uniforms, atlas, rows) {
  const material = new THREE.MeshBasicMaterial({
    map: atlas,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const atlasRow = (shader) => {
    projectFallen(shader);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vMapUv = vec2(uv.x, (uv.y + ${rows - 1}.0 - aInfo.x) / ${rows}.0);`,
    );
  };
  return patchMaterial(material, 'sign', uniforms, atlasRow);
}
