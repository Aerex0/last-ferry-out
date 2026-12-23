import * as THREE from 'three';
import { useCheapReflections } from '../cheapReflections.js';
import { patchMaterial } from '../patchMaterial.js';
import { SURFACE_PARS } from '../surfaces.js';
import { SHOP_LAYER } from './facadeTexture.js';
import { projectFallen } from './fallShader.js';

const VERTEX_PARS = `
attribute vec4 aSurface;
varying vec4 vSurface;
flat varying vec3 vLook;
varying vec3 vWall;
varying vec3 vSight;
varying vec3 vPlace;`;

// vSurface: wall u, v in metres, part, baked occlusion. vLook: style, seed, 1 when the ground floor is shops.
const VERTEX = `
vSurface = aSurface;
vLook = vec3(mod(aInfo.x, 10.0), aInfo.y, step(9.5, aInfo.x));
vWall = mat3(instanceMatrix) * normal;
vPlace = position;`;

const FRAGMENT_PARS = `
uniform mediump sampler2DArray uFacades;
varying vec4 vSurface;
flat varying vec3 vLook;
varying vec3 vWall;
varying vec3 vSight;
varying vec3 vPlace;
varying float vBroken;
${SURFACE_PARS}
float facadeGlass;
float facadeRough;
vec3 facadeGlow;
vec3 facadeTilt;

// How far the render has come loose at a point: ragged at every scale.
float plasterLoss(vec2 at, float seed, float broad) {
  return texture2D(uNoise, at / 9.0 + seed).g * 0.62 + texture2D(uNoise, at / 2.6 + seed).r * 0.2 + texture2D(uNoise, at / 0.8).g * 0.09 + broad * 0.18;
}

// What shows once the render is gone: concrete on slab blocks, brick on everything else.
Surface bareWall(vec2 at, float mottle, float style) {
  if (style < 1.5 || style > 2.5) return brickSurface(at, mottle);
  Surface wall = concreteSurface(at, mottle);
  wall.colour *= 0.55;
  return wall;
}

// Ray through the window into a box room: what the eye would see behind the glass.
vec3 roomBehind(vec2 at, vec3 ray, float key, float depth) {
  vec3 size = vec3(3.2, 3.5, depth);
  vec3 origin = vec3(at * size.xy, 0.0);
  vec3 far = (step(0.0, ray) * size - origin) / (ray + sign(ray) * 1e-4);
  float reach = min(min(far.x, far.y), far.z);
  vec3 hit = origin + ray * reach;
  vec3 paint = mix(vec3(0.42, 0.36, 0.27), mix(vec3(0.24, 0.33, 0.35), vec3(0.4, 0.24, 0.18), step(0.5, fract(key * 5.0))), step(0.4, key));
  if (far.y < min(far.x, far.z)) paint = ray.y > 0.0 ? vec3(0.5, 0.49, 0.46) : vec3(0.13, 0.09, 0.06);
  float pile = textureLod(uNoise, vec2(hit.x + hit.z * 0.7, key * 9.0) / 5.0, 3.0).g * 3.4 - 0.5;
  float clutter = smoothstep(pile - 0.04, pile + 0.04, hit.y);
  paint *= mix(0.22, 1.0, clutter);
  return paint * exp(-hit.z * 0.42);
}`;

const FRAGMENT = `
{
  float style = vLook.x;
  float seed = vLook.y;
  float part = floor(vSurface.z + 0.5);
  vec2 wallUv = vSurface.xy;
  vec2 bays = wallUv / vec2(3.2, 3.5);
  vec2 cell = floor(bays);
  vec2 inCell = bays - cell;
  vec4 broad = texture2D(uNoise, wallUv / 43.0 + seed);
  vec3 tint = diffuseColor.rgb;
  vec3 facing = abs(vWall);
  // Mouldings and posts have no useful wall coordinates of their own.
  vec2 place = facing.y > max(facing.x, facing.z) ? vPlace.xz : vec2(vPlace.x + vPlace.z, vPlace.y);
  float footprint = fwidth(bays.x) + fwidth(bays.y);
  float far = smoothstep(0.3, 1.1, footprint);
  float drip = texture2D(uNoise, vec2(wallUv.x / 4.0 + seed, wallUv.y / 55.0)).g;
  float grime = smoothstep(0.36, 0.72, drip * 0.62 + broad.r * 0.5);
  facadeGlass = 0.0;
  facadeRough = 0.88;
  facadeGlow = vec3(0.0);
  facadeTilt = vec3(0.0);
  Surface skin = Surface(vec3(1.0), vec2(0.0), 0.88);

  if (part < 0.5) {
    float shop = vLook.z * (1.0 - step(1.0, bays.y));
    float layer = mix(style, ${SHOP_LAYER}.0 + step(0.5, hash(vec2(floor(cell.x / 3.0), seed))), shop);
    vec2 variant = floor(4.0 * vec2(hash(cell + seed), hash(cell.yx + seed * 1.7)));
    vec2 slopeX = dFdx(bays) / 4.0;
    vec2 slopeY = dFdy(bays) / 4.0;
    vec4 facade = textureGrad(uFacades, vec3((inCell + variant) / 4.0, layer), slopeX, slopeY);
    float chance = hash(cell * 1.37 + seed * 3.1);

    float hurt = smoothstep(0.4, 0.62, broad.g);
    float smashed = step(chance, mix(0.12, 0.7, hurt)) * (1.0 - far);
    float shards = step(0.4, texture2D(uNoise, inCell * 0.27 + chance * 7.0).g + abs(inCell.x - 0.5) * 0.3 + abs(inCell.y - 0.5) * 0.16);
    float hole = smashed * step(0.35, facade.a) * (1.0 - shards);
    facadeGlass = facade.a * (1.0 - hole);

    skin = plasterSurface(place, broad.r);
    vec3 colour = facade.rgb * mix(tint, vec3(1.0), shop * 0.6) * mix(skin.colour, vec3(1.0), facade.a);
    vec3 room = vec3(0.02);
    #ifdef FACADE_NEAR
      if (facade.a > 0.2 && far < 0.9) {
        vec3 wall = normalize(vWall);
        vec3 sight = normalize(vSight);
        vec3 ray = vec3(dot(sight, vec3(wall.z, 0.0, -wall.x)), sight.y, max(0.02, -dot(sight, wall)));
        room = roomBehind(inCell, ray, fract(chance * 13.0), mix(3.4, 5.0, fract(chance * 3.0))) * 0.55;
        if (shop > 0.5) {
          vec2 shifted = clamp(inCell + ray.xy / ray.z * vec2(0.22, 0.2), 0.08, 0.92);
          room = mix(room, textureGrad(uFacades, vec3((shifted + variant) / 4.0, layer), slopeX, slopeY).rgb, 0.45) * 0.5;
        }
      }
    #endif
    float blind = step(0.7, fract(chance * 17.0)) * (1.0 - shop) * step(1.0 - fract(chance * 5.0) * 0.8, inCell.y) * step(0.35, facade.a);
    float slats = mix(0.7 + 0.3 * step(0.35, fract(inCell.y * 26.0)), 0.9, smoothstep(0.25, 0.8, fwidth(bays.y) * 26.0));
    colour = mix(colour, room * 0.35, step(0.2, facade.a) * 0.75 * (1.0 - far));
    colour = mix(colour, vec3(0.34, 0.31, 0.26) * slats, blind * (1.0 - hole) * 0.8);
    colour = mix(colour, room * 0.5, hole);
    facadeGlass *= 1.0 - blind * 0.45;

    colour *= 1.0 + shop * 0.9;
    float solid = 1.0 - facade.a;
    colour *= mix(1.2, mix(0.4, 0.75, facade.a), grime);
    float soot = smashed * solid * smoothstep(0.55, 1.0, inCell.y) * step(0.4, fract(chance * 23.0));
    colour *= 1.0 - soot * 0.8;
    float crack = (1.0 - texture2D(uNoise, wallUv / 17.0 + seed * 0.7).a) * smoothstep(0.42, 0.6, broad.g);
    colour *= 1.0 - crack * 0.75 * solid;
    if (style > 0.5 && far < 1.0 && solid > 0.0 && broad.g > 0.36) {
      float flake = plasterLoss(wallUv, seed, broad.g);
      float lipAbove = plasterLoss(wallUv + vec2(0.05, 0.13), seed, broad.g);
      float bare = smoothstep(0.6, 0.632, flake) * solid * (1.0 - far);
      colour = mix(colour, bareWall(wallUv, broad.r, style).colour * tint, bare);
      colour *= 1.0 - bare * smoothstep(0.615, 0.59, lipAbove) * 0.75;
      colour *= 1.0 + (1.0 - bare) * smoothstep(0.57, 0.6, flake) * 0.22 * solid;
    }
    diffuseColor.rgb = colour;

    float powered = step(0.6, hash(vec2(seed, floor(cell.y / 5.0))));
    float lit = step(0.9, fract(chance * 11.0)) * powered * (1.0 - hole);
    vec3 lamp = mix(vec3(1.0, 0.62, 0.3), vec3(0.62, 0.85, 1.0), step(0.7, fract(chance * 41.0)));
    vec3 interior = mix(room * 2.6, vec3(0.16), far);
    facadeGlow = room * 0.3 * facadeGlass + lamp * interior * lit * facade.a * (1.0 - shop) * 1.3;
    float open = step(0.8, hash(vec2(floor(cell.x / 2.0), seed * 2.3)));
    facadeGlow += (room * 1.5 + facade.rgb * 0.2 * far) * vec3(1.0, 0.8, 0.55) * shop * open * step(0.2, facade.a);
    facadeTilt.xy = (vec2(chance, fract(chance * 7.0)) - 0.5) * 0.1 * facadeGlass;
    #ifndef FACADE_NEAR
      vec2 offset = vec2(0.02);
      float across = textureGrad(uFacades, vec3((inCell + vec2(offset.x, 0.0) + variant) / 4.0, layer), slopeX, slopeY).a - facade.a;
      float upward = textureGrad(uFacades, vec3((inCell + vec2(0.0, offset.y) + variant) / 4.0, layer), slopeX, slopeY).a - facade.a;
      vec3 along = vec3(vWall.z, 0.0, -vWall.x);
      facadeTilt += mat3(viewMatrix) * (along * across + vec3(0.0, upward, 0.0)) * 0.9 * (1.0 - far);
    #endif
    facadeRough = mix(0.9 - drip * 0.25, 0.07 + grime * 0.28, facadeGlass);
  } else if (part < 1.5) {
    if (vWall.y > 0.7) {
      skin = roofingSurface(place, broad.r);
      diffuseColor.rgb = skin.colour;
    } else {
      skin = concreteSurface(place, broad.r);
      diffuseColor.rgb = skin.colour * mix(vec3(1.0), tint, 0.4);
    }
  } else if (part < 2.5) {
    float key = hash(cell + seed);
    vec3 paper = mix(vec3(0.42, 0.37, 0.28), mix(vec3(0.24, 0.34, 0.35), vec3(0.45, 0.27, 0.2), step(0.5, fract(key * 5.0))), step(0.45, key));
    float door = step(abs(inCell.x - 0.35 - key * 0.3), 0.14) * step(inCell.y, 0.62);
    float corner = min(min(inCell.x, 1.0 - inCell.x) * 3.2, (1.0 - inCell.y) * 3.5);
    float torn = smoothstep(0.5, 0.54, texture2D(uNoise, wallUv / 6.0 + key).g);
    paper = mix(paper, concreteSurface(wallUv, broad.r).colour, torn * 0.8);
    diffuseColor.rgb = paper * (0.35 + broad.r * 0.45) * mix(1.0, 0.1, door) * smoothstep(-0.4, 1.7, corner);
  } else if (part < 3.5) {
    diffuseColor.rgb = vec3(0.13, 0.06, 0.032) * (0.6 + drip * 0.8);
  } else if (part < 4.5) {
    float frame = step(0.08, min(min(wallUv.x, 1.0 - wallUv.x), min(wallUv.y, 1.0 - wallUv.y)));
    diffuseColor.rgb = mix(vec3(0.22, 0.23, 0.23), vec3(0.06, 0.09, 0.1), frame);
    facadeGlass = 0.6 * frame;
    facadeRough = 0.2;
  } else if (part < 5.5) {
    skin = plasterSurface(place, broad.r);
    vec3 stone = style < 0.5 ? vec3(0.24, 0.27, 0.29) : style < 1.5 ? vec3(0.55, 0.5, 0.42) : style < 2.5 ? vec3(0.4, 0.39, 0.36) : vec3(0.46, 0.38, 0.31);
    diffuseColor.rgb = stone * tint * mix(1.15, 0.4, grime) * skin.colour;
  } else if (part > 6.5) {
    if (style > 2.5) skin = brickSurface(wallUv, broad.r);
    else skin = stoneSurface(wallUv, broad.r);
    diffuseColor.rgb = skin.colour * (style > 2.5 ? 1.25 : style < 1.5 ? 1.0 : 0.8) * tint * mix(1.15, 0.45, grime);
  } else {
    skin = metalSurface(place, broad.r);
    diffuseColor.rgb = skin.colour * mix(vec3(0.17, 0.18, 0.19), vec3(0.2, 0.1, 0.055), smoothstep(0.5, 0.66, drip * 0.6 + texture2D(uNoise, place / 2.0).g * 0.45));
    facadeRough = 0.55;
  }
  facadeTilt += mat3(viewMatrix) * (vec3(vWall.z, 0.0, -vWall.x) * skin.slope.x + vec3(0.0, skin.slope.y, 0.0)) * (1.0 - facadeGlass);
  diffuseColor.rgb *= vSurface.w;
}`;

const facadeShader = (near) => (shader) => {
  projectFallen(shader);
  useCheapReflections(shader, 0.5);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`)
    .replace('#include <fog_vertex>', '#include <fog_vertex>\nvSight = fallenPosition.xyz - cameraPosition;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${near ? '#define FACADE_NEAR\n' : ''}${FRAGMENT_PARS}`)
    .replace('#include <map_fragment>', FRAGMENT)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = facadeRough;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = facadeGlass * 0.6;')
    .replace('#include <normal_fragment_maps>', `// The stored normal no longer fits a piece that has tipped over.
      if (vBroken > 0.03) normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
      normal = normalize(normal + facadeTilt);`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += facadeGlow * vSurface.w;');
};

export function createFacadeMaterials(uniforms) {
  return {
    facadeNear: patchMaterial(new THREE.MeshStandardMaterial(), 'facadeNear', uniforms, facadeShader(true)),
    facadeFar: patchMaterial(new THREE.MeshStandardMaterial(), 'facadeFar', uniforms, facadeShader(false)),
    facadeDepth: patchMaterial(
      new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }),
      'fallDepth',
      uniforms,
      projectFallen,
    ),
  };
}
