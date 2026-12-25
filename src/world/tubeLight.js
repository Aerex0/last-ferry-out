import { GAP_SPACING } from './roadLayout.js';
import { LAP_LENGTH } from './route.js';
import { LAMP_HEIGHT, TUBE_LIGHT, TUBES } from './tunnelSection.js';

/** GLSL: the light in the tunnel, from the picture that tunnel/course.js draws of it. */
export const TUNNEL_PARS = `
uniform sampler2D uTunnel;
uniform float uWaveS;
uniform float uAmbient;
const float CELL = ${TUBES.spacing}.0;
const vec3 TUBE_LIGHT = vec3(${TUBE_LIGHT.map((value) => value.toFixed(2))});

vec4 tunnelCell(float cell, int row) { return texelFetch(uTunnel, ivec2(int(mod(cell, ${LAP_LENGTH / TUBES.spacing}.0)), row), 0); }

// Light at s that comes from all sides. \`tubes\` is how much of it a stretch with all its tubes has.
vec3 tunnelGlow(float s, float tubes) {
  float at = s / CELL;
  float cell = floor(at);
  float burning = mix(tunnelCell(cell, 0).b, tunnelCell(cell + 1.0, 0).b, at - cell) * smoothstep(18.0, 60.0, s - uWaveS);
  return mix(tunnelCell(cell, 1).rgb, tunnelCell(cell + 1.0, 1).rgb, at - cell) + TUBE_LIGHT * burning * tubes;
}

// The scene is lit for the place where the player is. Every place in the tunnel keeps a light of its own: this is its share.
float ownAmbient(float s) {
  float at = s / CELL;
  float cell = floor(at);
  vec2 own = mix(tunnelCell(cell, 3).rg, tunnelCell(cell + 1.0, 3).rg, at - cell);
  return own.g > 0.0 ? mix(1.0, own.r / (own.g * uAmbient), own.g) : 1.0;
}`;

/** GLSL for shaders with uTime: single tubes. */
export const TUBE_PARS = `
// Tubes stutter where the tunnel fails, and go out one after the other when the collapse comes close.
float tubePower(float power, float cell) {
  float left = cell * CELL - uWaveS - 24.0 - 26.0 * fract(cell * 0.618);
  if (left < 0.0) return 0.0;
  if (power < 0.0 || left < 9.0) return abs(power) * step(0.1, sin(uTime * 21.0 + cell * 5.3) + sin(uTime * 6.7 + cell * 11.9));
  return power;
}
// The tubes before and behind s on one side of the road, from 0 for the left to 1.
vec2 tubesBeside(float s, float side) {
  float cell = floor(s / CELL);
  vec4 before = tunnelCell(cell, 0);
  vec4 behind = tunnelCell(cell + 1.0, 0);
  return vec2(tubePower(mix(before.r, before.g, side), cell), tubePower(mix(behind.r, behind.g, side), cell + 1.0));
}
// The red emergency lamps on the walls: how strongly the nearest one on this side lights a spot, given as metres along and up the wall.
vec3 lampOn(vec2 at, float side) {
  float cell = floor((at.x / CELL - side) * 0.5 + 0.5) * 2.0 + side;
  vec2 from = at - vec2(cell * CELL, ${LAMP_HEIGHT});
  return vec3(1.0, 0.08, 0.04) * tunnelCell(cell, 1).a * 0.5 / (0.16 + dot(from, from));
}
bool hasHole(float s) { return tunnelCell(mod(floor(s / ${GAP_SPACING}.0), ${LAP_LENGTH / GAP_SPACING}.0), 2).r > 0.5; }`;

/**
 * Lights a material by the tunnel around it: from above, thrown back by the walls, and stronger near the vault. The road
 * bends so little that the way from the camera tells how far along it something stands.
 */
export function useTubeLight(shader, height) {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform float uEyeS;\n${TUNNEL_PARS}`)
    .replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      float fromAbove = 0.75 + 0.45 * dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      reflectedLight.indirectDiffuse *= ownAmbient(uEyeS + length(vViewPosition));
      reflectedLight.indirectDiffuse += tunnelGlow(uEyeS + length(vViewPosition), 0.6) * diffuseColor.rgb * fromAbove * mix(0.5, 1.5, smoothstep(0.5, 5.0, ${height}));`,
    );
}
