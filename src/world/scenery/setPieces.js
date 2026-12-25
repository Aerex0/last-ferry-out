import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { printed } from '../posters.js';
import { helicopter } from './helicopter.js';
import { addContact, scanned } from './kit.js';
import { HARBOR_SHAPES, SEASIDE_SHAPES, STREET_SHAPES } from './scannedShapes.js';
import * as seaside from './seasideGeometry.js';
import { PIECE_LINE, PIECES, PLACEMENTS } from './setPieceData.js';
import { signBridge, signPanel } from './roadSigns.js';
import * as street from './streetGeometry.js';
import { tram } from './tram.js';
import { vehicleKinds } from './vehicles.js';

const WHITE = '#ffffff';
/** Half width and half length of the ground shading under a prop. */
const CONTACT = {
  car: [1.35, 2.7], wreckedCar: [1.5, 2.7], burntCar: [1.4, 2.7], bus: [2, 6.4], coveredCar: [1.4, 2.7], helicopter: [2, 3.4], boat: [1.9, 4.8], container: [1.8, 3.6],
  stallRed: [1.1, 1.6], stallBlue: [1.1, 1.6], crates: [0.9, 0.9], fruit: [0.7, 0.8], table: [0.8, 1.5], shelter: [1.2, 2.6], barrier: [0.7, 2.1], playground: [2.6, 3.6],
  bench: [0.7, 1.4], cabinet: [0.8, 0.9], bins: [0.9, 1.6], bags: [0.8, 1.1], cartons: [0.7, 0.9], luggage: [1.1, 1.1], sunbeds: [1.7, 1.6], surfRack: [1.7, 1], tram: [2, 6.6],
};
const colour = new THREE.Color();

/** The two faces of the poster case at the end of a bus shelter. */
function shelterPoster() {
  const front = new THREE.PlaneGeometry(1.16, 1.8).translate(0, 1.4, 2.115);
  const back = new THREE.PlaneGeometry(1.16, 1.8).rotateY(Math.PI).translate(0, 1.4, 1.985);
  return mergeGeometries([front, back].map((face) => printed(face, 'shelter')));
}

export function setPieceKinds({ materials, models, uniforms }) {
  const prop = (shape, perChunk, options) => ({
    ...(Array.isArray(shape) ? { levels: shape } : { geometry: shape }),
    perChunk,
    material: materials.prop,
    attributes: { aPower: 1 },
    castShadow: true,
    receiveShadow: true,
    ...options,
  });
  return {
    ...vehicleKinds({ materials, uniforms }),
    tram: prop(tram(), 1, { reflected: true }),
    signBridge: prop(signBridge(), 1),
    tunnelSign: { geometry: signPanel('tunnelSign'), material: materials.poster, perChunk: 1, castShadow: true },
    ferrySign: { geometry: signPanel('ferrySign'), material: materials.poster, perChunk: 1, castShadow: true },
    helicopter: prop(helicopter(), 1),
    shelter: prop(street.busShelter(), 2, { nearOnly: true }),
    shelterPoster: { geometry: shelterPoster(), material: materials.poster, perChunk: 2, nearOnly: true, receiveShadow: true },
    scaffold: prop(street.scaffold(), 2),
    luggage: prop(street.luggage(), 4, { nearOnly: true }),
    boat: prop(seaside.boat(), 3),
    beachHut: prop(seaside.beachHut(), 1),
    playground: prop(seaside.playground(), 1),
    sunbeds: prop(seaside.sunbeds(), 6, { nearOnly: true }),
    surfRack: prop(seaside.surfRack(), 2, { nearOnly: true }),
    container: scanned(models, HARBOR_SHAPES.container, 26, { castShadow: true, reflected: true }),
    barrier: scanned(models, STREET_SHAPES.barrier, 6, { castShadow: true }),
    coveredCar: scanned(models, STREET_SHAPES.coveredCar, 4, { castShadow: true, reflected: true }),
    bench: scanned(models, STREET_SHAPES.bench, 4, { nearOnly: true }),
    cabinet: scanned(models, STREET_SHAPES.cabinet, 4, { nearOnly: true }),
    bins: scanned(models, STREET_SHAPES.bins, 4, { nearOnly: true }),
    bags: scanned(models, STREET_SHAPES.bags, 6, { nearOnly: true }),
    cartons: scanned(models, STREET_SHAPES.cartons, 6, { nearOnly: true }),
    stallRed: scanned(models, SEASIDE_SHAPES.stallRed, 3, { castShadow: true }),
    stallBlue: scanned(models, SEASIDE_SHAPES.stallBlue, 3, { castShadow: true }),
    crates: scanned(models, SEASIDE_SHAPES.crates, 8, { nearOnly: true }),
    fruit: scanned(models, SEASIDE_SHAPES.fruit, 8, { nearOnly: true }),
    table: scanned(models, SEASIDE_SHAPES.table, 2, { nearOnly: true }),
    tableFallen: scanned(models, SEASIDE_SHAPES.tableFallen, 2, { nearOnly: true }),
    tape: { geometry: street.tape(), material: materials.cloth, perChunk: 6, nearOnly: true },
  };
}

function addPart(chunk, s, side, line, [kind, along, outward, options]) {
  const { x = line + outward, y = 0, yaw = 0, pitch = 0, roll = 0, size = 1, tall = 1, power = 0, hex = WHITE } = options;
  const place = { s: s + along, x: side * x, y: y + 0.1, yaw: side * yaw, pitch, roll: -side * roll, sx: size, sy: size * tall, sz: size };
  chunk.add(kind, place, colour.set(hex), [power]);
  if (kind === 'shelter') chunk.add('shelterPoster', place);
  const footprint = CONTACT[kind];
  if (footprint) addContact(chunk, place.s, place.x, footprint[0] * size, footprint[1] * size, place.yaw);
}

/** Whether an authored scene takes up the ground within `reach` metres of s on this side of the road. */
export const isTaken = (chunk, s, side, reach) =>
  PLACEMENTS[chunk.zone].some(([at, , takenSide]) => takenSide === side && Math.abs(chunk.legStart + at + 3 - s) < reach);

/** Adds every scene authored for this stretch of the leg. */
export function addSetPieces(chunk) {
  const line = PIECE_LINE[chunk.zone];
  for (const [at, name, side] of PLACEMENTS[chunk.zone]) {
    const s = chunk.legStart + at;
    if (s < chunk.from || s >= chunk.to) continue;
    for (const part of PIECES[name]) addPart(chunk, s, side, line, part);
  }
}
