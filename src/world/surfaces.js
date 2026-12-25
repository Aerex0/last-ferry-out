import { DECALS, SURFACES } from '../assets/manifest.js';
import { STACKS } from './photos/photoLayers.js';

const constantName = (name) => name.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase();

const layerConstants = (stack) => stack.places.map(({ name, layer }) => `const int ${constantName(name)} = ${layer};`).join('\n');

const metresTable = (name, stack) => {
  const metres = stack.places.map((place) => SURFACES[place.name].metres[0].toFixed(3));
  return `const float ${name}[${metres.length}] = float[](${metres.join(', ')});`;
};

/** Reads one photographed surface from a stack; positions are metres along the surface. */
const reader = (stack, names) => `
uniform mediump sampler2DArray u${stack}Colour;
uniform mediump sampler2DArray u${stack}Normal;
uniform mediump sampler2DArray u${stack}Orm;
uniform vec4 u${stack}Mean[${names}];

Surface ${stack.toLowerCase()}Photo(int layer, vec2 at) {
  vec3 uv = vec3(at / ${stack.toUpperCase()}_METRES[layer], float(layer));
  vec4 mean = u${stack}Mean[layer];
  vec3 colour = mix(mean.rgb, texture(u${stack}Colour, uv).rgb, mean.a);
  if (uSharp < 0.5) return Surface(colour, vec2(0.0), 0.88, 1.0, 0.5);
  vec4 pack = mix(vec4(1.0, 0.88, 0.0, 0.5), texture(u${stack}Orm, uv), mean.a);
  return Surface(colour, slopeOf(texture(u${stack}Normal, uv).xyz) * mean.a, pack.g, pack.r, pack.a);
}

// The same photo a second time, turned and enlarged, takes over in slow patches, so that its repeat never lines up.
Surface ${stack.toLowerCase()}Spread(int layer, vec2 at) {
  Surface first = ${stack.toLowerCase()}Photo(layer, at);
  if (uSharp < 0.5) return first;
  Surface second = ${stack.toLowerCase()}Photo(layer, SPREAD_TURN * at * 0.83 + 0.37);
  second.slope = second.slope * SPREAD_TURN;
  float share = smoothstep(0.42, 0.58, texture2D(uNoise, at / 17.0).r + (second.height - first.height) * 0.12);
  return mixed(first, second, share);
}`;

/**
 * Photographed surfaces for the world's shaders. A photo is named by its constant, for example CONCRETE_BROKEN or
 * ASPHALT_WORN. Callers add paint, grime, damage and wetness on top. While uSharp is 0 only colours are read.
 */
export const SURFACE_PARS = `
uniform sampler2D uNoise;
uniform float uSharp;

// slope: how the surface leans along its two axes. shade: darkness of creases. height: 0 in the deepest, 1 on the highest parts.
struct Surface { vec3 colour; vec2 slope; float rough; float shade; float height; };

const mat2 SPREAD_TURN = mat2(0.788, 0.616, -0.616, 0.788);

${layerConstants(STACKS.Surface)}
${metresTable('SURFACE_METRES', STACKS.Surface)}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec2 slopeOf(vec3 texel) {
  vec3 leaning = texel * 2.0 - 1.0;
  return leaning.xy / max(leaning.z, 0.3);
}

Surface mixed(Surface a, Surface b, float share) {
  return Surface(mix(a.colour, b.colour, share), mix(a.slope, b.slope, share), mix(a.rough, b.rough, share), mix(a.shade, b.shade, share), mix(a.height, b.height, share));
}
${reader('Surface', STACKS.Surface.places.length)}`;

export const ROAD_PARS = `
${layerConstants(STACKS.Road)}
${metresTable('ROAD_METRES', STACKS.Road)}
${reader('Road', STACKS.Road.places.length)}`;

const decalMetres = STACKS.Decal.places.filter(({ layer }) => layer < 7).map(({ name }) => DECALS[name].metres[0].toFixed(2));

/** Marks with an outline in alpha. The slope of a mark is read apart, so that weak GPUs can leave it out. */
export const DECAL_PARS = `
uniform mediump sampler2DArray uDecalColour;
uniform mediump sampler2DArray uDecalNormal;
${layerConstants(STACKS.Decal)}
const float DECAL_METRES[${decalMetres.length}] = float[](${decalMetres.join(', ')});`;
