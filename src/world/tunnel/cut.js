import * as THREE from 'three';
import { createRandom, lerp } from '../../core/math.js';
import { createBuilding } from '../buildings/buildingMesh.js';
import { BACK_HOUSES } from '../buildings/buildingPlans.js';
import { createCopies } from '../copies.js';
import { merge } from '../geometry.js';
import { createGiant } from '../landmarks/giant.js';
import { LAP_LENGTH } from '../route.js';
import { streetTree } from '../scenery/streetTree.js';
import { grassyBrink } from './brink.js';
import { CUT, TUNNEL } from './course.js';
import { createCutMaterial, cutGround } from './cutGround.js';
import { cutLining } from './cutLining.js';
import { brinkAt, groundAt, surfaceAt } from './cutShape.js';
import { overhang } from './overhang.js';
import { bend, createSite } from './site.js';

const ORIGIN = (CUT.from + CUT.to) / 2;
const TREES = 30;
const BUSHES = 90;
/** Trees that have gone down with the slopes: [metres into the tunnel, side, size]. */
const FALLEN = [[864, -1, 1.2], [879, 1, 1.35], [911, -1, 1.1], [949, 1, 1.3], [976, -1, 1.15]];
/** A bush is the crown of a tree, sunk into the ground by so much of its size in metres. */
const SUNK = 3.6;
const LEAF_TINTS = ['#a8541c', '#c07a22', '#8a3a18', '#7c7a2a', '#5f6e2c', '#b06a20'].map((hex) => new THREE.Color(hex));
const WHITE = new THREE.Color(1, 1, 1);
/** The house at the far end that has lost the ground under its front, and how far it leans, in radians. */
const HOUSE = { metres: 1003.5, x: -14, sunk: 1.4, lean: 0.15, turn: 0.22, wounds: [{ at: [-6, 10.5, 4.5], size: [5, 7.5, 4.4] }, { at: [-6.5, 2, -1], size: [3.4, 3.6, 6.5] }] };

/** Turns a place in road space into a matrix in the world of the first lap. `falls` leans it that way: [to the left, to the player], in radians. */
function createPlacer(track) {
  const position = new THREE.Vector3();
  const turn = new THREE.Matrix4();
  return ({ metres, x, y, yaw = 0, size = 1, falls = [0, 0] }) => {
    const s = TUNNEL.start + metres;
    track.toWorld(s, x, y, position);
    return new THREE.Matrix4().makeRotationY(track.yaw(s))
      .multiply(turn.makeRotationZ(falls[0])).multiply(turn.makeRotationX(falls[1])).multiply(turn.makeRotationY(yaw))
      .scale(new THREE.Vector3(size, size, size)).setPosition(position);
  };
}

function plantSites() {
  const random = createRandom(53);
  const onSide = (away) => {
    const side = random() < 0.5 ? -1 : 1;
    const metres = lerp(CUT.from - 4, CUT.to + 14, random());
    const x = side * (brinkAt(metres, side) + away);
    return { metres, x, y: surfaceAt(x, metres), side, draw: random(), yaw: random() * 6.28 };
  };
  const beyondEnd = (away) => {
    const [x, metres] = [(random() - 0.5) * 52, CUT.to + 6 + away];
    return { metres, x, y: groundAt(x, metres), side: 0, draw: random(), yaw: random() * 6.28 };
  };
  const freeOfHouse = ({ metres, x }) => Math.abs(x - HOUSE.x) > 8 || Math.abs(metres - HOUSE.metres) > 12;
  const trees = Array.from({ length: TREES }, (_, i) => {
    const away = 0.4 + random() ** 1.5 * 9;
    const site = i % 4 === 0 ? beyondEnd(away) : onSide(away);
    const lean = Math.max(0, 0.55 - away * 0.2) * (0.4 + random() * 0.6);
    return { ...site, size: 1.05 + random() * 0.55, falls: site.side ? [site.side * lean, 0] : [0, lean] };
  }).filter(freeOfHouse);
  const fallen = FALLEN.map(([metres, side, size]) => {
    const x = side * (brinkAt(metres, side) - 1.5);
    return { metres, x, y: groundAt(x, metres) - 0.5, side, draw: random(), yaw: random() * 6.28, size, falls: [side * (2.15 + random() * 0.25), random() - 0.5] };
  });
  const bushes = Array.from({ length: BUSHES }, (_, i) => {
    const away = i % 3 ? random() * 1.6 - 0.7 : random() * 12;
    const site = i % 5 === 0 ? beyondEnd(away) : onSide(away);
    return { ...site, size: 0.24 + random() * 0.36, y: groundAt(site.x, site.metres) };
  }).filter(freeOfHouse);
  return { trees: [...trees, ...fallen], bushes };
}

function createPlants(place, { prop, leaves, leafShadow }) {
  const { wood, leaves: foliage } = streetTree();
  const { trees, bushes } = plantSites();
  const toCopy = (site, depth) => ({ ...site, tint: LEAF_TINTS[Math.floor(site.draw * 97) % LEAF_TINTS.length], matrix: place({ ...site, y: site.y - depth * site.size }) });
  const aBare = (share) => ({ aBare: ({ draw }) => [(draw * 31) % share] });
  const [standing, low] = [trees.map((site) => toCopy(site, 0.25)), bushes.map((site) => toCopy(site, SUNK))];
  const crowns = createCopies(foliage[0], leaves, standing, aBare(0.45)).mesh;
  const trunks = createCopies(wood[1], prop, standing.map((tree) => ({ ...tree, tint: WHITE })), { aPower: () => [0] }).mesh;
  crowns.customDepthMaterial = leafShadow;
  crowns.castShadow = true;
  trunks.castShadow = true;
  return [crowns, trunks, createCopies(foliage[2], leaves, low, aBare(0.2)).mesh];
}

/** Buildings know no pose but that of each copy, so the house is moved to every lap by itself. */
function createHouse(place, { facadeNear, facadeDepth }) {
  const { house } = BACK_HOUSES;
  const mesh = createGiant(createBuilding({ ...house, wounds: HOUSE.wounds, shears: [] }, 'near'), facadeNear, { style: 1, castShadow: true });
  mesh.customDepthMaterial = facadeDepth;
  const stands = place({ ...HOUSE, y: surfaceAt(HOUSE.x, HOUSE.metres) - HOUSE.sunk, yaw: Math.PI / 2 + HOUSE.turn, falls: [0, HOUSE.lean] });
  const moved = new THREE.Matrix4();
  const lap = new THREE.Matrix4();
  return {
    mesh,
    standAt(position) {
      mesh.setMatrixAt(0, moved.multiplyMatrices(lap.setPosition(position), stands));
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** The stretch where the hill has fallen into the tunnel: slopes of earth and rock, stumps of the vault, and what hangs over the edge. */
export function createCut(ctx, uniforms, materials) {
  const { track } = ctx;
  const place = createPlacer(track);
  const { inside, breaks } = cutLining(ORIGIN);
  const walls = new THREE.Mesh(bend(track, ORIGIN, inside), materials.shell);
  const ground = new THREE.Mesh(bend(track, ORIGIN, cutGround(ORIGIN)), createCutMaterial(uniforms));
  for (const mesh of [walls, ground]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.layers.enable(1);
  }
  const debris = createGiant(bend(track, ORIGIN, breaks), materials.prop, { castShadow: true });
  const hanging = createGiant(bend(track, ORIGIN, merge([overhang(ORIGIN), grassyBrink(ORIGIN)])), materials.prop, { castShadow: true });
  const house = createHouse(place, materials);
  const object = new THREE.Group().add(walls, ground, debris, hanging, ...createPlants(place, materials), house.mesh);
  const site = createSite(ctx, object, CUT);
  let lap = null;
  return {
    update(playerS) {
      site.update(playerS);
      const now = Math.floor(playerS / LAP_LENGTH);
      if (now === lap) return;
      lap = now;
      house.standAt(object.position);
    },
  };
}
