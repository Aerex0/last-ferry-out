import * as THREE from 'three';
import * as props from './propGeometry.js';
import { addContact } from './kit.js';
import { PIECE_LINE, PIECES, PLACEMENTS } from './setPieceData.js';

const WHITE = '#ffffff';
/** Half width and half length of the ground shading under a prop. */
const CONTACT = { sedan: [1.35, 2.7], sedanOpen: [1.5, 2.7], van: [1.5, 3.1], bus: [2, 6.4], stall: [1.7, 2.3], shelter: [1.2, 2.6], helicopter: [2, 3.4], boat: [1.9, 4.8], container: [1.8, 3.6], barrier: [0.7, 1.7], playground: [2.6, 3.6], plate: [1.4, 1.5] };
const colour = new THREE.Color();

export function setPieceKinds({ materials }) {
  const prop = (geometry, perChunk, options) => ({
    geometry,
    perChunk,
    material: materials.prop,
    attributes: { aPower: 1 },
    castShadow: true,
    receiveShadow: true,
    ...options,
  });
  return {
    sedan: prop(props.sedan(), 4, { reflected: true }),
    sedanOpen: prop(props.sedan(true), 4),
    van: prop(props.van(), 2),
    bus: prop(props.bus(), 1),
    stall: prop(props.marketStall(), 6, { nearOnly: true }),
    produce: prop(props.produce(), 6, { nearOnly: true, castShadow: false }),
    barrier: prop(props.barrier(), 6, { nearOnly: true }),
    helicopter: prop(props.helicopter(), 1),
    shelter: prop(props.busShelter(), 2, { nearOnly: true }),
    playground: prop(props.playground(), 1),
    plate: prop(props.plate(), 16, { material: materials.rubble }),
    scaffold: prop(props.scaffold(), 2),
    boat: prop(props.boat(), 3),
    container: prop(props.container(), 26, { material: materials.container }),
    beachHut: prop(props.beachHut(), 1),
    tape: { geometry: props.tape(), material: materials.cloth, perChunk: 6, nearOnly: true },
  };
}

function addPart(chunk, s, side, line, [kind, along, outward, options]) {
  const { y = 0, yaw = 0, pitch = 0, roll = 0, size = 1, hex = WHITE } = options;
  const place = { s: s + along, x: side * (line + outward), y: y + 0.1, yaw: side * yaw, pitch, roll: -side * roll, sx: size, sy: size, sz: size };
  chunk.add(kind, place, colour.set(hex), kind === 'tape' ? null : [1]);
  const footprint = CONTACT[kind];
  if (footprint) addContact(chunk, place.s, place.x, footprint[0] * size, footprint[1] * size, place.yaw);
}

/** Adds every scene authored for this stretch of the leg. */
export function addSetPieces(chunk) {
  const line = PIECE_LINE[chunk.zone];
  for (const [at, name, side] of PLACEMENTS[chunk.zone]) {
    const s = chunk.legStart + at;
    if (s < chunk.from || s >= chunk.to) continue;
    for (const part of PIECES[name]) addPart(chunk, s, side, line, part);
  }
}
