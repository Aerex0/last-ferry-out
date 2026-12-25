import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { createBuilding } from '../buildings/buildingMesh.js';
import { BACK_HOUSES } from '../buildings/buildingPlans.js';
import { createCopies } from '../copies.js';
import { createGiant } from '../landmarks/giant.js';
import { legAt, zoneAt } from '../route.js';
import { streetTree } from '../scenery/streetTree.js';
import { createHillMaterial } from './hillMaterial.js';
import { createHillGeometry, groundAt, houseSites, plantSites } from './hillShape.js';
import { beamGeometry, createBeamMaterial, LAMP_HEIGHT, lighthouse } from './lighthouse.js';

/** Metres before and behind the ends of the tunnel from which the hill is seen. */
const SEEN = { ahead: 880, behind: 460 };
const TREES = 300;
const BUSHES = 900;
/** Trunks are drawn up to so many metres behind the wall of the portal; further up the crowns hide them. */
const TRUNKS = 80;
/** A bush is the crown of a tree, sunk into the ground by so much of its size in metres. */
const SUNK = 3.6;
const LEAF_TINTS = ['#a8541c', '#c07a22', '#8a3a18', '#7c7a2a', '#5f6e2c', '#b06a20'].map((hex) => new THREE.Color(hex));
const WALL_TINTS = ['#c9b89a', '#a8896a', '#b8a58c', '#96705a', '#8f9a94', '#d0c2a4'].map((hex) => new THREE.Color(hex));
/** The photo that covers each kind of house, by its layer in the facade stack. */
const HOUSE_STYLES = { house: 1, gableHouse: 3, brickHouse: 3, stoneGable: 1, ribbonHouse: 2 };
const LIGHTHOUSE = { x: 40, d: 112 };
const TURN_SECONDS = 9;
/** How closely a beam must point at the camera to dazzle, and how bright the lamp is then. */
const FLASH = { sharpness: 60, power: 9 };

const UP = new THREE.Vector3(0, 1, 0);
const WHITE = new THREE.Color(1, 1, 1);
const place = ({ x, y, d }, yaw, scale) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, -d), new THREE.Quaternion().setFromAxisAngle(UP, yaw), scale);
const pick = (random, list) => list[Math.floor(random() * list.length)];

/** The end of the tunnel that the hill belongs over for a player at s: { s, isExit }, or null far away from both. */
function mouthNear(s) {
  const { leg, start, end } = legAt(s);
  if (leg.zone === 'tunnel') return s - start < end - s ? { s: start, isExit: false } : { s: end, isExit: true };
  if (zoneAt(end) === 'tunnel') return { s: end, isExit: false };
  return start > 0 && zoneAt(start - 1) === 'tunnel' ? { s: start, isExit: true } : null;
}

function createHouses(sites, material) {
  const random = createRandom(71);
  const houses = sites.map((site) => ({
    name: pick(random, Object.keys(BACK_HOUSES)), tint: pick(random, WALL_TINTS), seed: Math.floor(random() * 900) / 10,
    matrix: place(site, Math.PI / 2 + (random() - 0.5) * 0.5, new THREE.Vector3(1, 0.9 + random() * 0.3, 1)),
  }));
  return Object.entries(BACK_HOUSES).map(([name, plan]) =>
    createCopies(createBuilding({ ...plan, wounds: [], shears: [] }, 'far'), material, houses.filter((house) => house.name === name), {
      aFall: () => [0, 0, 0, 1e7],
      aInfo: ({ seed }) => [HOUSE_STYLES[name], seed, 0, 0],
    }));
}

function createPlants(houses, { prop, leaves }) {
  const { wood, leaves: foliage } = streetTree();
  const sites = plantSites(TREES, BUSHES, houses);
  const toPlant = (depth) => (site) => ({
    ...site, tint: LEAF_TINTS[Math.floor(site.draw * 97) % LEAF_TINTS.length],
    matrix: place({ ...site, y: site.y - depth * site.size }, site.draw * 6.28, new THREE.Vector3().setScalar(site.size)),
  });
  const [trees, bushes] = [sites.trees.map(toPlant(0.5)), sites.bushes.map(toPlant(SUNK))];
  return [
    createCopies(wood[2], prop, trees.filter(({ d }) => d < TRUNKS).map((tree) => ({ ...tree, tint: WHITE })), { aPower: () => [0] }),
    createCopies(foliage[1], leaves, trees, { aBare: ({ draw }) => [(draw * 31) % 0.3] }),
    createCopies(foliage[2], leaves, bushes, { aBare: ({ draw }) => [(draw * 31) % 0.2] }),
  ];
}

/**
 * The hill that the tunnel goes through, with old houses, woods and a lighthouse. One set of meshes stands over the way
 * in while the player comes near, and over the way out behind him afterwards.
 */
export function createHill({ scene, camera, track }, uniforms, { leaves }, giants) {
  const houses = houseSites();
  const ground = new THREE.Mesh(createHillGeometry(), createHillMaterial(uniforms));
  const light = createGiant(lighthouse(), giants.prop);
  const beam = new THREE.Mesh(beamGeometry(), createBeamMaterial(uniforms));
  const copies = [...createHouses(houses, giants.facade), ...createPlants(houses, { prop: giants.prop, leaves }), { mesh: light, items: [{ matrix: place({ ...LIGHTHOUSE, y: groundAt(LIGHTHOUSE.x, LIGHTHOUSE.d) }, 0, new THREE.Vector3(1, 1, 1)) }] }];
  const hill = new THREE.Group().add(ground, beam, ...copies.map(({ mesh }) => mesh));
  hill.traverse((object) => {
    object.frustumCulled = false;
  });
  ground.layers.enable(1);
  beam.renderOrder = 5;
  hill.visible = false;
  scene.add(hill);

  const pose = new THREE.Matrix4();
  const matrix = new THREE.Matrix4();
  const toCamera = new THREE.Vector3();
  let standsAt = null;

  // The materials of the copies know no pose but that of each copy.
  const standAt = ({ s, isExit }) => {
    standsAt = s;
    ground.rotation.y = track.yaw(s) + (isExit ? Math.PI : 0);
    track.toWorld(s, 0, 0, ground.position);
    ground.updateMatrix();
    pose.copy(ground.matrix);
    for (const { mesh, items } of copies) {
      items.forEach((item, i) => mesh.setMatrixAt(i, matrix.multiplyMatrices(pose, item.matrix)));
      mesh.instanceMatrix.needsUpdate = true;
    }
    light.getMatrixAt(0, matrix);
    beam.position.setFromMatrixPosition(matrix);
    beam.position.y += LAMP_HEIGHT;
  };

  const shine = (time) => {
    beam.rotation.y = (time / TURN_SECONDS) * Math.PI * 2;
    toCamera.subVectors(camera.position, beam.position).setY(0).normalize();
    const aim = Math.abs(toCamera.x * Math.cos(beam.rotation.y) - toCamera.z * Math.sin(beam.rotation.y));
    const { aPower } = light.geometry.attributes;
    aPower.setX(0, 1 + FLASH.power * aim ** FLASH.sharpness);
    aPower.needsUpdate = true;
  };

  return {
    update(playerS) {
      const mouth = mouthNear(playerS);
      const away = mouth ? (mouth.s - playerS) * (mouth.isExit ? -1 : 1) : Infinity;
      hill.visible = away > -20 && away < (mouth?.isExit ? SEEN.behind : SEEN.ahead);
      if (!hill.visible) return;
      if (mouth.s !== standsAt) standAt(mouth);
      shine(uniforms.uTime.value);
    },
  };
}
