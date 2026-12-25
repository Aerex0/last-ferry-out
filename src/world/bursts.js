import * as THREE from 'three';
import { burstSlot, UNTOUCHED, WARNING } from './buildings/burstMotion.js';

/** A front gives its first warning when the player is this many metres away, plus some seconds of driving. */
const NEAREST = 45;
const SECONDS_AWAY = 3.5;
const PUFFS_PER_SECOND = 26;
/** Grains and sparks keep falling out of the opening between these ages. */
const TRICKLE = [1.5, 13];
const TRICKLES_PER_SECOND = 7;
const PLASTER = 0x82786a;
/** Every how many pieces one raises dust when it leaves, when it lands, and when its landing is felt and heard. */
const DUSTY = 3;
const HEAVY = 14;

/** Plays the planned bursting fronts: writes the age of every building that has kept its front into `ages`, and raises the dust. */
export function createBursts({ track, particles, events }, buildings, ages) {
  const position = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const street = new THREE.Vector3();
  const middle = new THREE.Vector3();
  const seep = { size: 2.6, life: 1.3, count: 2, spread: 1.4, color: PLASTER };
  const trail = { size: 4, life: 1.3, count: 2, spread: 2, color: PLASTER };
  const roll = { size: 6.5, life: 1.6, count: 3, spread: 5, color: PLASTER };
  const grains = { size: 0.35, life: 1.6, count: 3, spread: 3 };
  const panes = { size: 0.09, life: 1.6, count: 5, spread: 3 };
  const wisp = { size: 1.1, life: 1.5, count: 1, spread: 0.6, color: PLASTER };
  const crackle = { count: 12, spread: 2.5 };
  let owed = 0;

  /** Puts `position` at a spot of the building, `out` metres nearer to the street, and points `street` across the road. */
  const goTo = ({ s, side, middleX }, x, y, z) => {
    track.toWorld(s - side * z, middleX + side * x, y, position);
    track.toWorld(s - side * z, 0, y, middle);
    street.subVectors(middle, position).normalize();
  };
  const emit = (kind, speed, up, options) => particles.emit(kind, position, velocity.copy(street).multiplyScalar(speed).setY(up), options);

  /** Calls `puff` so many times, with `position` where one of the pieces was, among the first to leave if `share` is below 1. */
  const allOver = (building, times, share, puff) => {
    for (owed += times; owed >= 1; owed--) {
      const { x, y, z } = building.pieces[Math.floor(Math.random() * building.pieces.length * share)];
      goTo(building, x - 0.4, y * building.stretch, z);
      puff();
    }
  };
  const warn = () => {
    emit('dust', 1.6, -0.5, seep);
    emit('chunk', 1.5, 0, grains);
    emit('glass', 2.5, 0, panes);
  };
  const trickle = () => {
    emit('dust', 0.3, -2, wisp);
    emit('chunk', 0.5, 0, grains);
    if (Math.random() < 0.2) emit('sparks', 1.5, 1, crackle);
  };

  const land = (building, { x, y, z, out }, i, playerS) => {
    goTo(building, x - out, 0.8, z);
    emit('dust', 9, 1.2, roll);
    emit('chunk', 4, 3, grains);
    if (i % HEAVY === 0) events.emit('debrisLand', { s: building.s, x: building.middleX + building.side * (x - out), size: 1 + y / 12, distance: Math.abs(building.s - playerS) });
  };

  const comeDown = (building, before, playerS) => {
    building.pieces.forEach((piece, i) => {
      if (i % DUSTY && i % HEAVY) return;
      const passes = (moment) => moment > before && moment <= building.age;
      if (passes(piece.leaves)) {
        goTo(building, piece.x - 0.6, piece.y * building.stretch, piece.z);
        emit('dust', 2, -4, trail);
      }
      if (passes(piece.leaves + piece.falls)) land(building, piece, i, playerS);
    });
  };

  const isDue = ({ s }, player) => s > player.s && s < player.s + NEAREST + player.speed * SECONDS_AWAY;

  const play = (building, dt, player) => {
    if (building.age === UNTOUCHED && isDue(building, player)) building.age = -WARNING;
    if (building.age === UNTOUCHED) return;
    const before = building.age;
    building.age += dt;
    if (building.age < 0) allOver(building, dt * PUFFS_PER_SECOND, 1, warn);
    if (building.age > TRICKLE[0] && building.age < TRICKLE[1]) allOver(building, dt * TRICKLES_PER_SECOND, 0.5, trickle);
    comeDown(building, before, player.s);
  };

  const update = (dt, player, run) => {
    for (const list of buildings) {
      for (const building of list) {
        if (!building.isKept) continue;
        if (building.bursts && run.phase === 'running') play(building, dt, player);
        const slot = burstSlot(building.s, building.side);
        ages[slot >> 2].setComponent(slot & 3, building.age);
      }
    }
  };

  return { update };
}
