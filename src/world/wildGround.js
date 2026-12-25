import * as THREE from 'three';
import { patchMaterial } from './patchMaterial.js';
import { SURFACE_PARS } from './surfaces.js';
import { WEATHERING_PARS } from './weathering.js';

const PARS = `
varying float vGround;
varying vec3 vSpot;
varying vec3 vFace;
uniform mat3 normalMatrix;
${SURFACE_PARS}
${WEATHERING_PARS}
vec3 groundLean;

// Bare rock in blocks between deep cracks, stained by water and moss. \`wall\` is a place on its face in metres.
Surface rockFace(vec2 wall, vec4 fine, float upward) {
  vec2 joints = vec2(wall.x + wall.y * 0.25, wall.y * 0.6 - wall.x * 0.12) + (fine.rg - 0.5) * 3.0;
  float gap = min(texture2D(uNoise, joints / 41.0).a, texture2D(uNoise, joints / 17.0 + 0.4).a + 0.12);
  Surface rock = surfacePhoto(CONCRETE_BROKEN, wall / 2.3);
  rock.colour = mix(vec3(0.075, 0.07, 0.062), vec3(0.19, 0.17, 0.14), texture2D(uNoise, joints / 23.0).g) * (0.45 + 2.2 * dot(rock.colour, vec3(0.3333)));
  rock.colour *= mix(0.25, 1.0, smoothstep(0.02, 0.3, gap)) * mix(1.0, 0.55, smoothstep(0.5, 0.68, texture2D(uNoise, vec2(wall.x / 9.0, wall.y / 47.0)).r));
  rock.colour = mix(rock.colour, vec3(0.045, 0.055, 0.022), smoothstep(0.45, 0.62, fine.r + upward * 0.12) * 0.75);
  return rock;
}
// Dry grass and dead leaves over earth, with scrub in the hollows. \`at\` is a place on the map in metres.
Surface turf(vec2 at, vec4 broad, vec4 fine, vec4 grain) {
  Surface soil = surfaceSpread(EARTH, at);
  vec3 grass = mix(vec3(0.035, 0.045, 0.014), vec3(0.1, 0.07, 0.024), smoothstep(0.35, 0.65, broad.g * 0.6 + fine.r * 0.4)) * (0.2 + 3.2 * grain.g * grain.r);
  soil.colour = mix(soil.colour * 0.5, grass, smoothstep(0.3, 0.5, fine.g * 0.6 + grain.r * 0.4));
  float scrub = smoothstep(0.52, 0.58, texture2D(uNoise, at / 7.3 + 0.2).g * 0.6 + grain.g * 0.4);
  soil.colour = mix(soil.colour, mix(vec3(0.02, 0.026, 0.01), vec3(0.075, 0.03, 0.01), step(0.5, broad.r)) * (0.5 + grain.r), scrub);
  return soil;
}`;

/** Which way a slope leans on the map or on the wall it stands for. */
export const LEAN = {
  onWall: '(sideways ? vec3(0.0, ground.slope.y, ground.slope.x) : vec3(ground.slope.x, ground.slope.y, 0.0))',
  onMap: 'vec3(ground.slope.x, 0.0, ground.slope.y)',
};

/**
 * Earth, rock and grass by their place in the world. `body` is GLSL that writes diffuseColor and groundLean; it knows
 * vSpot, vFace, the functions above and vGround, which the geometry gives as aGround.
 */
export function createWildMaterial(uniforms, key, body) {
  return patchMaterial(new THREE.MeshLambertMaterial(), key, uniforms, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGround;\nvarying float vGround;\nvarying vec3 vSpot;\nvarying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = aGround;\nvSpot = position;\nvFace = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <map_fragment>', body)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + normalMatrix * groundLean);');
  });
}
