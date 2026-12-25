import * as THREE from 'three';
import { useCheapReflections } from '../cheapReflections.js';
import { patchMaterial } from '../patchMaterial.js';
import { depthOf, STACKS } from '../photos/photoLayers.js';
import { DECAL_PARS, SURFACE_PARS } from '../surfaces.js';
import { projectFallen } from './fallShader.js';
import { ROOM_STRIDE } from './rooms.js';
import { BREAK } from './surface.js';
import { BOARD_COUNT, BOARD_PARS, SHOP_BAYS } from './shopfronts.js';
import { SHOP_HEIGHT, SHOP_WIDTH } from './shopInteriors.js';

const VERTEX_PARS = `
attribute vec4 aSurface;
varying vec4 vSurface;
flat varying vec3 vLook;
varying vec3 vWall;
varying vec3 vSight;
varying vec3 vPlace;
flat varying float vWhole;`;

// vSurface: wall u, v in metres, part, baked occlusion. vLook: style, seed, the code of its shops or 0, see shopfronts.js.
// What hangs out of a wound stays hidden until the front has come down.
const VERTEX = `
vSurface = aSurface;
vLook = vec3(mod(aInfo.x, 10.0), aInfo.y, floor(aInfo.x / 10.0));
vWall = mat3(instanceMatrix) * normal;
vPlace = position;
vWhole = wholeness();
if (fract(aSurface.z) > 0.1 && vWhole > 0.0) transformed = vec3(0.0);`;

const FRAGMENT_PARS = `
#define ROOM_STRIDE ${ROOM_STRIDE.toFixed(1)}
#define BREAK_MOST ${BREAK.most.toFixed(2)}
uniform mediump sampler2DArray uFacadeColour;
uniform mediump sampler2DArray uFacadeNormal;
uniform mediump sampler2DArray uFacadeOrm;
uniform vec4 uFacadeMean[${depthOf(STACKS.Facade)}];
uniform sampler2D uBoards;
varying vec4 vSurface;
flat varying vec3 vLook;
varying vec3 vWall;
varying vec3 vSight;
varying vec3 vPlace;
flat varying float vWhole;
varying float vBroken;
${SURFACE_PARS}
${DECAL_PARS}
${BOARD_PARS}
const vec2 SHOP_FRONT = vec2(${SHOP_WIDTH.toFixed(1)}, ${SHOP_HEIGHT.toFixed(1)});
float facadeGlass;
float facadeRough;
vec3 facadeGlow;
vec2 facadeLean;

// How far the render has come loose at a point: ragged at every scale.
float plasterLoss(vec2 at, float seed, float broad) {
  return texture2D(uNoise, at / 9.0 + seed).g * 0.62 + texture2D(uNoise, at / 2.6 + seed).r * 0.2 + texture2D(uNoise, at / 0.8).g * 0.09 + broad * 0.18;
}

// Where a ray that enters through the window at the front leaves a box room, and on which side: 0 wall, 1 ceiling, -1 floor.
vec4 leaveRoom(vec3 origin, vec3 ray, vec3 size) {
  vec3 far = (step(0.0, ray) * size - origin) / (ray + sign(ray) * 1e-4);
  float reach = min(min(far.x, far.y), far.z);
  return vec4(origin + ray * reach, far.y <= reach ? sign(ray.y) : 0.0);
}

// What the eye sees behind a window: a painted room with a few plain pieces of furniture and pictures along its walls.
vec3 roomBehind(vec2 at, vec3 ray, float key, float depth) {
  vec4 hit = leaveRoom(vec3(at * vec2(3.2, 3.5), 0.0), ray, vec3(3.2, 3.5, depth));
  vec3 paint = mix(vec3(0.42, 0.36, 0.27), mix(vec3(0.24, 0.33, 0.35), vec3(0.4, 0.24, 0.18), step(0.5, fract(key * 5.0))), step(0.4, key));
  if (hit.w > 0.5) paint = vec3(0.5, 0.49, 0.46);
  else if (hit.w < -0.5) paint = vec3(0.13, 0.09, 0.06);
  else {
    float along = (hit.x + hit.z) / 1.1;
    float draw = hash(vec2(floor(along), key * 91.0));
    float tall = draw < 0.4 ? 0.0 : draw < 0.65 ? 0.8 : draw < 0.85 ? 1.3 : 2.1;
    float across = abs(fract(along) - 0.5);
    if (hit.y < tall && across < 0.46) paint = mix(vec3(0.17, 0.11, 0.07), vec3(0.1, 0.11, 0.12), step(0.5, fract(draw * 9.0))) * (0.75 + 0.5 * step(0.5, fract(hit.y * 1.6)));
    else if (draw < 0.3 && abs(hit.y - 1.7) < 0.36 && across < 0.3) paint = mix(paint, vec3(0.55, 0.5, 0.42), step(max(abs(hit.y - 1.7) - 0.06, across - 0.05), 0.25));
  }
  return paint * exp(-hit.z * 0.42);
}

// A painted picture of a shop's inside at a place in metres; places outside it are empty.
vec4 pictureAt(float picture, vec2 at, vec2 slopeX, vec2 slopeY) {
  vec2 on = at / SHOP_FRONT;
  if (picture < 0.0 || abs(on.x - 0.5) > 0.495 || abs(on.y - 0.5) > 0.49) return vec4(0.0);
  vec2 scale = PICTURE_SIZE / SHOP_FRONT;
  return textureGrad(uBoards, pictureCorner(picture) + on * PICTURE_SIZE, slopeX * scale, slopeY * scale);
}

vec3 covered(vec3 behind, vec4 front, float light) { return front.rgb * light + behind * (1.0 - front.a); }

// The wall and the display of a shop flat behind each other, for windows too far away to look into.
vec3 shopFlat(vec2 at, int board, vec2 slopeX, vec2 slopeY) {
  return covered(pictureAt(WALL_OF[board], at, slopeX, slopeY).rgb, pictureAt(DISPLAY_OF[board], at, slopeX, slopeY), 1.0);
}

// What the eye sees inside a shop: painted walls, a display in the window and once more further back, strip lights. key turns some shops round.
vec3 shopBehind(vec2 at, vec3 ray, float key, int board) {
  const float BACK_ROW = 2.9;
  const float FRONT_ROW = 0.9;
  if (fract(key * 37.0) > 0.5) { at.x = SHOP_FRONT.x - at.x; ray.x = -ray.x; }
  vec3 size = vec3(SHOP_FRONT, mix(4.4, 6.4, fract(key * 11.0)));
  vec2 lean = ray.xy / ray.z;
  vec2 atX = dFdx(at);
  vec2 atY = dFdy(at);
  vec2 leanX = dFdx(lean);
  vec2 leanY = dFdy(lean);
  vec4 hit = leaveRoom(vec3(at, 0.0), ray, size);
  vec2 slopeX = atX + hit.z * leanX;
  vec2 slopeY = atY + hit.z * leanY;
  vec3 colour;
  if (hit.w > 0.5) colour = mix(vec3(0.42), vec3(5.0), step(abs(fract(hit.z / 1.9) - 0.5), 0.05) * step(abs(fract(hit.x / 2.4) - 0.5), 0.36));
  else if (hit.w < -0.5) {
    vec2 tile = floor(hit.xz / 0.6);
    float close = 1.0 - smoothstep(0.1, 0.5, length(slopeX) + length(slopeY));
    float odd = step(0.5, fract((tile.x + tile.y) * 0.5)) - 0.5;
    colour = mix(vec3(0.2, 0.13, 0.08), vec3(0.24, 0.23, 0.2), step(0.5, fract(key * 19.0))) * (1.0 + 0.5 * odd * close);
  } else {
    vec2 on = hit.xy;
    if (hit.z < size.z - 0.01) {
      // A side wall: metres along it are metres into the shop.
      on.x = hit.z;
      slopeX = vec2(-slopeX.x, slopeX.y * lean.x - lean.y * slopeX.x) / lean.x;
      slopeY = vec2(-slopeY.x, slopeY.y * lean.x - lean.y * slopeY.x) / lean.x;
    }
    colour = pictureAt(WALL_OF[board], clamp(on, vec2(0.06), SHOP_FRONT - 0.06), slopeX, slopeY).rgb;
  }
  colour *= mix(1.1, 0.6, hit.z / size.z);
  if (hit.z > BACK_ROW) {
    vec2 place = at + lean * BACK_ROW;
    colour = covered(colour, pictureAt(DISPLAY_OF[board], vec2(SHOP_FRONT.x - 0.7 - place.x, place.y), atX + BACK_ROW * leanX, atY + BACK_ROW * leanY), 0.72);
  }
  if (hit.z > FRONT_ROW) colour = covered(colour, pictureAt(DISPLAY_OF[board], at + lean * FRONT_ROW, atX + FRONT_ROW * leanX, atY + FRONT_ROW * leanY), 1.1);
  // Muted by the wet evening outside, and lit unevenly by what lamps still work.
  colour = mix(vec3(dot(colour, vec3(0.3, 0.55, 0.15))), colour, 0.74);
  return colour * (0.45 + 1.1 * texture2D(uNoise, (at + lean * 2.0) / 11.0 + key).r) * mix(0.7, 1.05, clamp(hit.y / 2.0, 0.0, 1.0));
}

// Wood, dark wood, white enamel, cloth, black plastic, steel: see furniture.js.
const vec3 GOODS[6] = vec3[6](vec3(0.33, 0.2, 0.1), vec3(0.13, 0.075, 0.045), vec3(0.6, 0.58, 0.53), vec3(0.3), vec3(0.03), vec3(0.24, 0.25, 0.26));

// The walls and ceilings of open rooms, see rooms.js: every room has a paper of its own, a door and pictures. broken is 1 beside the break. The place is counted in metres from its corner.
Surface roomWall(vec2 at, vec2 room, bool isCeiling, float broad, float broken) {
  float key = hash(room);
  vec3 paper = key < 0.3 ? vec3(0.5, 0.43, 0.3) : key < 0.5 ? vec3(0.24, 0.36, 0.36) : key < 0.7 ? vec3(0.47, 0.25, 0.18) : key < 0.85 ? vec3(0.34, 0.38, 0.22) : vec3(0.52, 0.48, 0.4);
  Surface wall = surfacePhoto(PLASTER, at + key * 7.0);
  // Plaster has come off beside the break, under the ceiling and along cracks, and leaves a border of dirt.
  float crack = smoothstep(0.35, 0.0, texture2D(uNoise, at / 11.0 + key).a);
  float loss = texture2D(uNoise, at / 5.3 + key).g * 0.5 + texture2D(uNoise, at / 1.9 + key).r * 0.3 + texture2D(uNoise, at / 0.55).g * 0.2;
  loss += broken * 0.24 + crack * 0.06 + (isCeiling ? 0.0 : smoothstep(2.6, 3.5, at.y) * 0.07);
  float torn = smoothstep(0.7, 0.725, loss);
  float dirt = (1.0 - 0.5 * smoothstep(0.48, 0.72, loss)) * (1.0 - 0.55 * crack);
  if (isCeiling) {
    wall.colour *= 1.7 * dirt * mix(1.0, 0.5, torn);
    return wall;
  }
  float stripes = 0.94 + 0.12 * step(0.5, fract(at.x * 2.5)) * step(0.5, fract(key * 7.0));
  wall.colour *= paper * 2.1 * stripes;
  float door = abs(at.x - 1.6 - key * 2.2);
  if (door < 0.55 && at.y < 2.2) wall.colour = door > 0.45 || at.y > 2.1 ? vec3(0.42, 0.39, 0.33) : mix(vec3(0.02), vec3(0.24, 0.15, 0.09), step(0.4, fract(key * 3.0)));
  vec2 picture = abs(at - vec2(3.6 + key * 1.6, 1.75)) - vec2(0.3 + 0.3 * fract(key * 5.0), 0.36);
  if (max(picture.x, picture.y) < 0.0) wall.colour = max(picture.x, picture.y) > -0.05 ? vec3(0.07, 0.05, 0.03) : vec3(0.3, 0.27, 0.2) * (0.5 + broad);
  wall.colour *= dirt * mix(0.35, 1.0, smoothstep(0.02, 0.14, at.y));
  return mixed(wall, surfacePhoto(key < 0.5 ? BRICK : CONCRETE, at), torn);
}

// Frames of a glazed shopfront, in bays: posts, a transom and a door in the middle of the shop.
float shopFrame(vec2 inBay, float bay) {
  vec2 edge = min(inBay - vec2(0.0625, 0.11), vec2(0.9375, 0.72) - inBay);
  float posts = bay == 1.0 ? abs(abs(inBay.x - 0.5) - 0.17) : abs(inBay.x - 0.5);
  float handle = bay == 1.0 ? length((inBay - vec2(0.63, 0.37)) * vec2(1.0, 0.3)) - 0.004 : 1.0;
  return step(min(min(edge.x, posts) * 3.2, min(min(edge.y, abs(inBay.y - 0.6)) * 3.5, handle * 3.2)), 0.035);
}`;

const FRAGMENT = `
{
  float style = vLook.x;
  float seed = vLook.y;
  float part = floor(vSurface.z + 0.5);
  bool isLit = part == 10.0;
  if (isLit) part = 2.0;
  float broken = clamp((vSurface.z - floor(vSurface.z + 0.5)) / BREAK_MOST, 0.0, 1.0) * (1.0 - vWhole);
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
  float drip = texture2D(uNoise, vec2(wallUv.x / 4.0 + seed, wallUv.y / 19.0)).g;
  float grime = smoothstep(0.36, 0.72, drip * 0.35 + broad.r * 0.77) * (1.0 - 0.3 * vWhole);
  facadeGlass = 0.0;
  facadeGlow = vec3(0.0);
  Surface skin = Surface(vec3(1.0), vec2(0.0), 0.88, 1.0, 0.5);

  if (part < 0.5) {
    float shop = step(0.5, vLook.z) * (1.0 - step(1.0, bays.y));
    float unit = floor(cell.x / ${SHOP_BAYS}.0);
    float shopState = shop * step(0.0, unit) * step(unit, 4.0) * mod(floor((vLook.z - 1.0) / float[](1.0, 3.0, 9.0, 27.0, 81.0)[int(clamp(unit, 0.0, 4.0))]), 3.0);
    float shopKey = hash(vec2(unit, seed * 1.3));
    int shopBoard = int(mod(floor(seed) + unit, ${BOARD_COUNT}.0));
    float bay = mod(cell.x, ${SHOP_BAYS}.0);
    vec2 inShop = vec2((bay + inCell.x) * 3.2, inCell.y * 3.5);
    float layer = mix(style, 4.0 + step(0.5, hash(vec2(unit, seed))), shop);
    // Until its photo has arrived a front borrows the brick one.
    if (uFacadeMean[int(layer)].a < 1.0) layer = 3.0;
    vec2 variant = floor(4.0 * vec2(hash(cell + seed), hash(cell.yx + seed * 1.7)));
    vec2 slopeX = dFdx(bays) / 4.0;
    vec2 slopeY = dFdy(bays) / 4.0;
    vec3 spot = vec3((inCell + variant) / 4.0, layer);
    vec4 facade = textureGrad(uFacadeColour, spot, slopeX, slopeY);
    vec4 pack = vec4(1.0, mix(0.88, 0.1, facade.a), 0.0, 1.0 - facade.a);
    if (uSharp > 0.5) {
      pack = textureGrad(uFacadeOrm, spot, slopeX, slopeY);
      skin.slope = slopeOf(textureGrad(uFacadeNormal, spot, slopeX, slopeY).xyz);
    }
    float chance = hash(cell * 1.37 + seed * 3.1);
    float solid = 1.0 - facade.a;

    float hurt = smoothstep(0.4, 0.62, broad.g);
    float smashed = step(chance, mix(0.12, 0.7, hurt) * (1.0 - vWhole)) * (1.0 - far);
    float shards = step(0.4, texture2D(uNoise, inCell * 0.27 + chance * 7.0).g + abs(inCell.x - 0.5) * 0.3 + abs(inCell.y - 0.5) * 0.16);
    float hole = smashed * step(0.35, facade.a) * (1.0 - shards);
    facadeGlass = facade.a * (1.0 - hole);

    vec3 colour = facade.rgb * mix(0.35, 1.0, pack.r);
    if (style > 2.5 && style < 3.5) {
      // Some brick houses are painted over; the others keep the colour of their bricks.
      float painted = step(0.5, fract(seed * 0.73));
      colour = mix(colour, vec3(dot(colour, vec3(0.5, 0.35, 0.15)) * 2.3), painted * pack.a);
      tint = mix(mix(vec3(1.0), tint, 0.3), tint, painted);
    }
    colour = mix(colour, colour * tint, pack.a);
    vec3 room = vec3(0.02);
    #ifdef FACADE_NEAR
      if (facade.a > 0.2 && far < 0.9 && vBroken < 0.5) {
        vec3 wall = normalize(vWall);
        vec3 sight = normalize(vSight);
        vec3 ray = vec3(dot(sight, vec3(wall.z, 0.0, -wall.x)), sight.y, max(0.02, -dot(sight, wall)));
        if (shopState > 1.5) room = vec3(0.0);
        else if (shopState > 0.5) room = shopBehind(inShop, ray, shopKey, shopBoard) * 0.12;
        else room = roomBehind(inCell, ray, fract(chance * 13.0), mix(3.4, 5.0, fract(chance * 3.0))) * 0.55;
      }
    #endif
    float blind = step(0.7, fract(chance * 17.0)) * (1.0 - shop) * step(1.0 - fract(chance * 5.0) * 0.8, inCell.y) * step(0.35, facade.a);
    float slats = mix(0.7 + 0.3 * step(0.35, fract(inCell.y * 26.0)), 0.9, smoothstep(0.25, 0.8, fwidth(bays.y) * 26.0));
    colour = mix(colour, colour * 0.4 + room * 0.3, step(0.2, facade.a) * (1.0 - far));
    colour = mix(colour, vec3(0.34, 0.31, 0.26) * slats, blind * (1.0 - hole) * 0.8);
    colour = mix(colour, room * 0.5, hole);
    facadeGlass *= 1.0 - blind * 0.45;

    colour *= mix(1.15, mix(0.45, 0.8, facade.a), grime);
    float soot = smashed * solid * smoothstep(0.55, 1.0, inCell.y) * step(0.4, fract(chance * 23.0));
    colour *= 1.0 - soot * 0.8;
    float crack = (1.0 - texture2D(uNoise, wallUv / 17.0 + seed * 0.7).a) * smoothstep(0.42, 0.6, broad.g - 0.4 * vWhole + 0.3 * broken);
    colour *= 1.0 - crack * 0.75 * solid;
    bool rendered = style > 0.5 && style < 2.5;
    if (rendered && far < 1.0 && broad.g + broken > 0.36) {
      float weakness = 0.13 * broken - 0.07 * vWhole;
      float flake = plasterLoss(wallUv, seed, broad.g) + weakness;
      float lipAbove = plasterLoss(wallUv + vec2(0.05, 0.13), seed, broad.g) + weakness;
      float bare = smoothstep(0.6, 0.632, flake) * smoothstep(0.4, 0.8, pack.a) * (1.0 - far);
      if (bare > 0.0) {
        Surface under = surfacePhoto(style > 1.5 ? CONCRETE_BROKEN : BRICK, wallUv);
        colour = mix(colour, under.colour * mix(0.4, 1.0, under.shade) * tint, bare);
        skin.slope = mix(skin.slope, under.slope, bare);
        pack.g = mix(pack.g, under.rough, bare);
      }
      colour *= 1.0 - bare * smoothstep(0.615, 0.59, lipAbove) * 0.75;
      colour *= 1.0 + (1.0 - bare) * smoothstep(0.57, 0.6, flake) * 0.22 * solid;
    }
    if (uSharp > 0.5) {
      vec4 leak = texture(uDecalColour, vec3(wallUv / vec2(5.1, 7.0) + seed, float(LEAKS)));
      colour = mix(colour, leak.rgb * 0.6, leak.a * solid * smoothstep(0.35, 0.65, broad.r) * 0.8);
    }
    diffuseColor.rgb = colour;

    float powered = step(0.6, hash(vec2(seed, floor(cell.y / 5.0))));
    float lit = step(0.82, fract(chance * 11.0)) * powered * (1.0 - hole);
    vec3 lamp = mix(vec3(1.0, 0.62, 0.3), vec3(0.62, 0.85, 1.0), step(0.7, fract(chance * 41.0)));
    vec3 interior = mix(room * 2.6, vec3(0.16), far);
    facadeGlow = room * 0.3 * facadeGlass + lamp * interior * lit * facade.a * (1.0 - shop) * 1.3;
    skin.slope += (vec2(chance, fract(chance * 7.0)) - 0.5) * 0.06 * facadeGlass;
    skin.rough = mix(pack.g, 0.06 + grime * 0.25, facadeGlass);
    if (shopState > 0.5) {
      vec2 board = boardCorner(float(shopBoard));
      vec3 paint = textureLod(uBoards, board + BOARD_SIZE * vec2(0.008, 0.5), 0.0).rgb;
      float wear = mix(1.0, 0.5, grime) * (0.8 + 0.3 * drip);
      diffuseColor.rgb = mix(diffuseColor.rgb, paint * (0.35 + 1.5 * dot(facade.rgb, vec3(0.3333))) * wear, solid * 0.85);
      if (inCell.y > 0.74) {
        vec2 onBoard = vec2((bay + inCell.x) / ${SHOP_BAYS}.0, (inCell.y - 0.75) / 0.21);
        vec2 scale = vec2(4.0 / ${SHOP_BAYS}.0, 4.0 / 0.21) * BOARD_SIZE;
        diffuseColor.rgb = paint * wear;
        if (abs(onBoard.y - 0.5) < 0.48) diffuseColor.rgb = textureGrad(uBoards, board + onBoard * BOARD_SIZE, slopeX * scale, slopeY * scale).rgb * wear;
        facadeGlow = diffuseColor.rgb * step(1.5, shopState) * step(0.4, fract(shopKey * 7.0)) * mix(0.9, 0.15, dot(paint, vec3(0.3333)));
        facadeGlass = 0.0;
        skin = Surface(vec3(1.0), vec2(0.0), 0.5, 1.0, 0.5);
      } else if (shopState > 1.5 && max(abs(inCell.x - 0.5) - 0.4375, abs(inCell.y - 0.415) - 0.305) < 0.0) {
        float blurry = smoothstep(0.03, 0.12, footprint);
        float frame = shopFrame(inCell, bay) * (1.0 - blurry);
        #ifdef FACADE_NEAR
          vec3 outward = normalize(vWall);
          vec3 look = normalize(vSight);
          vec3 into = vec3(dot(look, vec3(outward.z, 0.0, -outward.x)), look.y, max(0.02, -dot(look, outward)));
          vec3 inside = shopBehind(inShop, into, shopKey, shopBoard);
        #else
          vec3 inside = shopFlat(inShop, shopBoard, dFdx(wallUv), dFdy(wallUv));
        #endif
        vec3 bulbs = mix(vec3(1.0, 0.74, 0.46), vec3(0.94, 1.0, 0.98), step(0.65, fract(shopKey * 23.0)));
        diffuseColor.rgb = mix(vec3(0.03), paint * 0.6, frame);
        float dust = smoothstep(0.35, 0.75, texture2D(uNoise, inShop / 2.3 + shopKey).g + 0.25 * smoothstep(0.9, 0.4, inShop.y)) * 0.45;
        inside = mix(inside, vec3(0.13, 0.12, 0.1), dust);
        facadeGlow = inside * bulbs * (1.0 - frame) * mix(1.5, 1.0, grime);
        facadeGlass = 0.8 * (1.0 - frame);
        skin = Surface(vec3(1.0), vec2(0.0), mix(0.08, 0.5, frame), 1.0, 0.5);
      }
    }
  } else if (part < 1.5) {
    bool upward = vWall.y > 0.7;
    skin = surfaceSpread(upward ? ROOFING : CONCRETE, place);
    diffuseColor.rgb = skin.colour * (upward ? vec3(0.75 + broad.r * 0.5) : mix(vec3(0.8), tint * 0.8, 0.4));
  } else if (part < 2.5) {
    bool isCeiling = vWall.y < -0.7;
    vec2 room = vec2(floor(wallUv.x / ROOM_STRIDE), cell.y);
    vec2 at = vec2(wallUv.x - room.x * ROOM_STRIDE, inCell.y * 3.5);
    skin = roomWall(at, room + seed, isCeiling, broad.r, broken);
    diffuseColor.rgb = skin.colour * (0.55 + broad.r * 0.5);
    float fromLamp = isCeiling ? length(vec2(at.x - 3.2, at.y / 0.7 - 2.2)) : length(at - vec2(2.7, 2.4));
    if (isLit) facadeGlow = diffuseColor.rgb * vec3(1.0, 0.66, 0.36) * 2.4 * exp(-fromLamp * 0.55);
  } else if (part < 3.5) {
    diffuseColor.rgb = surfacePhoto(RUST, place).colour * (0.6 + drip * 0.6);
  } else if (part < 4.5) {
    float frame = step(0.08, min(min(wallUv.x, 1.0 - wallUv.x), min(wallUv.y, 1.0 - wallUv.y)));
    diffuseColor.rgb = mix(vec3(0.22, 0.23, 0.23), vec3(0.06, 0.09, 0.1), frame);
    facadeGlass = 0.6 * frame;
    skin.rough = 0.2;
  } else if (part < 5.5) {
    skin = surfacePhoto(style < 1.5 ? STONE : CONCRETE, place);
    diffuseColor.rgb = skin.colour * tint * (style < 0.5 ? 0.55 : 1.0) * mix(1.12, 0.6, grime);
  } else if (part < 6.5) {
    skin = surfacePhoto(METAL, place);
    diffuseColor.rgb = skin.colour * 2.0 * mix(vec3(0.17, 0.18, 0.19), vec3(0.2, 0.1, 0.055), smoothstep(0.5, 0.66, drip * 0.6 + texture2D(uNoise, place / 2.0).g * 0.45));
  } else if (part < 7.5) {
    skin = surfaceSpread(style > 2.5 ? BRICK : style > 1.5 ? CONCRETE : STONE, wallUv);
    diffuseColor.rgb = skin.colour * tint * mix(1.1, 0.62, grime);
  } else if (part < 8.5) {
    skin = surfacePhoto(CONCRETE_BROKEN, place * 0.7);
    skin.shade = 0.6 + 0.4 * skin.shade;
    diffuseColor.rgb = skin.colour * mix(0.85, 1.25, skin.height);
  } else if (part > 11.5) {
    facadeGlow = vec3(1.0, 0.7, 0.42) * 3.5;
  } else if (part > 10.5) {
    float own = fract(wallUv.x);
    vec3 dye = own < 0.3 ? vec3(0.36, 0.07, 0.05) : own < 0.55 ? vec3(0.09, 0.17, 0.27) : own < 0.8 ? vec3(0.16, 0.22, 0.11) : vec3(0.4, 0.29, 0.12);
    skin = surfacePhoto(wallUv.x < 2.0 ? PLANKS : PLASTER, place);
    diffuseColor.rgb = (int(wallUv.x) == 3 ? dye : GOODS[int(wallUv.x)]) * (0.55 + 1.4 * dot(skin.colour, vec3(0.3333)));
    skin.rough = 0.6;
  } else {
    // Rows of clay tiles, each tile a little different and overlapping the next row.
    vec2 tile = wallUv / vec2(0.3, 0.34);
    tile.x += 0.5 * mod(floor(tile.y), 2.0);
    vec2 inTile = fract(tile);
    float own = hash(floor(tile) + seed);
    float close = 1.0 - smoothstep(0.25, 0.9, fwidth(tile.x) + fwidth(tile.y));
    skin = surfacePhoto(CONCRETE, wallUv + own);
    float lap = mix(1.0, smoothstep(0.0, 0.16, inTile.y) * (0.75 + 0.25 * sin(inTile.x * 3.14)), close);
    vec3 clay = mix(vec3(0.2, 0.075, 0.04), vec3(0.1, 0.085, 0.08), step(0.55, fract(seed * 0.37)));
    diffuseColor.rgb = clay * (0.6 + skin.colour * 1.5) * mix(1.0, 0.6 + 0.8 * own, close) * lap * mix(1.15, 0.6, grime);
    skin.slope += vec2(cos(inTile.x * 3.14) * 0.3, smoothstep(0.3, 0.0, inTile.y) * -0.5) * close;
    skin.rough = 0.7;
  }
  if (part > 0.5) diffuseColor.rgb *= mix(0.4, 1.0, skin.shade);
  facadeRough = skin.rough;
  facadeLean = skin.slope;
  diffuseColor.rgb *= vSurface.w;
}`;

const facadeShader = ({ near = false, inPieces = false }) => (shader) => {
  projectFallen(shader, { inPieces });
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
      normal = normalize(normal + mat3(viewMatrix) * (vec3(vWall.z, 0.0, -vWall.x) * facadeLean.x + vec3(0.0, facadeLean.y, 0.0)));`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += facadeGlow * vSurface.w;');
};

export function createFacadeMaterials(uniforms) {
  const facade = (key, options) => patchMaterial(new THREE.MeshStandardMaterial(), key, uniforms, facadeShader(options));
  const depth = (key, options) =>
    patchMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), key, uniforms, (shader) => projectFallen(shader, options));
  return {
    facadeNear: facade('facadeNear', { near: true }),
    facadeFar: facade('facadeFar', {}),
    facadeDepth: depth('fallDepth', {}),
    plug: facade('plug', { near: true, inPieces: true }),
    plugDepth: depth('plugDepth', { inPieces: true }),
  };
}
