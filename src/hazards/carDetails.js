import * as THREE from 'three';
import { lerp, smoothstep } from '../core/math.js';
import { blob, plus } from './carMesh.js';

const at = (geometry, [x, y, z], [turnX = 0, turnY = 0, turnZ = 0] = []) =>
  geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turnX, turnY, turnZ)).setPosition(x, y, z));

/** Segments round and up the rounded details at each level of detail. */
const ROUND = [[12, 8], [8, 5], [5, 3]];

function addMirror(mesh, { cabin, deckAt }, { sideLines }, level, { fitting, trim, mirror }) {
  const z = sideLines[1][1] + 0.05;
  const y = deckAt(0.78, z) + 0.075;
  const [x] = cabin.reach([0.4, y, z], [1, 0, 0]);
  mesh.solid(at(blob([0.19, 0.12, 0.11], ROUND[level], 0.62), [x + 0.125, y, z], [0, 0.12, 0]), fitting);
  if (level === 2) return;
  mesh.solid(at(blob([0.12, 0.035, 0.06], ROUND[1], 0.7), [x + 0.035, y - 0.045, z]), trim);
  mesh.solid(at(blob([0.155, 0.095, 0.012], ROUND[level], 0.5), [x + 0.125, y, z + 0.052], [0, 0.12, 0]), mirror);
}

function addHandles(mesh, { lower }, { crease, sideLines }, level, { fitting }) {
  if (level === 2) return;
  for (const z of [0.13, sideLines[4][0] - 0.14]) {
    const y = 0.86 * crease.height[2][1] + 0.18;
    const [x] = lower.reach([0.4, y, z], [1, 0, 0]);
    mesh.solid(at(blob([0.032, 0.026, 0.17], ROUND[1], 0.7), [x + 0.008, y, z]), fitting);
  }
}

function addReflector(mesh, { lower }, { rows }, { reflector }) {
  const y = rows[3][7];
  const [near, far] = [0.5, 0.64].map((x) => lower.reach([x, y, 1.7], [0, 0, 1]));
  const middle = near.map((value, i) => (value + far[i]) / 2);
  mesh.solid(at(blob([0.15, 0.034, 0.014], ROUND[1], 0.5), middle, [0, Math.atan2(near[2] - far[2], far[0] - near[0]), 0]), reflector);
}

/** The floor between the wheels and behind the bumpers; it rises to the tail. */
function addFloor(mesh, { lower }, { underbody }) {
  const heightAt = (z) => 0.215 + 0.1 * smoothstep(1.2, 2.2, z);
  const vertex = (x, z) => ({ p: [x, heightAt(z) + 0.07 * Math.max(0, 1 - (x / 0.15) ** 2), z], n: [0, -1, 0], at: [0, 0] });
  const across = [0, 0.09, 0.16, 0.32, 0.5];
  const ends = across.map((x) => [-1, 1].map((end) => lower.reach([x, heightAt(end * 2.2), end * 1.7], [0, 0, end])[2]));
  const along = [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.8, 0.9, 1];
  mesh.sheet(along.map((share) => across.map((x, i) => vertex(x, lerp(...ends[i], share)))), underbody);
  for (const places of [[-2, -1.88, -1.765], [-0.955, 0, 0.955], [1.765, 1.88, 2]]) {
    mesh.sheet(places.map((z) => [vertex(0.5, z), vertex(lower.reach([0.3, heightAt(z), z], [1, 0, 0])[0], z)]), underbody);
  }
}

const PIPE = 0.03;
const PLATE = [0.43, 0.092];
/** What hangs under the floor: [finish, middle, size, roundness] of rounded boxes. */
const UNDER_FLOOR = [
  ['steel', [0.06, 0.25, -1.62], [0.62, 0.2, 0.42], 0.45], ['steel', [0, 0.235, -1.36], [1.08, 0.075, 0.2], 0.4],
  ['underbody', [0.02, 0.225, 0.98], [0.86, 0.15, 0.42], 0.35], ['pipe', [-0.36, 0.265, 1.83], [0.5, 0.16, 0.34], 0.55],
  ['pipe', [0, 0.235, -0.15], [0.17, 0.1, 0.5], 0.6],
];
const RIBS = [0.3, 0.52];

function addUnderside(mesh, { lower }, level, finishes) {
  const pipe = (length, place, turn, radius = PIPE) => at(new THREE.CylinderGeometry(radius, radius, length, 8 - 3 * level, 1, true), place, turn);
  for (const [finish, middle, size, roundness] of UNDER_FLOOR) mesh.solid(at(blob(size, ROUND[1], roundness), middle), finishes[finish]);
  mesh.solid(pipe(2.6, [0, 0.235, -0.2], [Math.PI / 2, 0, 0]), finishes.pipe);
  mesh.solid(pipe(0.8, [-0.18, 0.25, 1.44], [Math.PI / 2, 0, 0.5]), finishes.pipe);
  mesh.solid(pipe(1.24, [0, 0.29, 1.36], [0, 0, Math.PI / 2], 0.045), finishes.steel);
  const tail = lower.reach([0.5, 0.29, 1.7], [0, 0, 1])[2] + 0.02;
  mesh.solid(pipe(0.3, [-0.5, 0.275, tail - 0.15], [Math.PI / 2, 0, 0], 0.034), finishes.chrome);
  if (level > 0) return;
  for (const x of RIBS) for (const side of [-1, 1]) mesh.solid(at(new THREE.BoxGeometry(0.06, 0.03, 1.5), [x * side, 0.207, 0]), finishes.underbody);
}

/** Mirrors, handles, floor and, once both halves are there, the number plates and what hangs under the car. */
export function addDetails(mesh, shell, blueprint, level, finishes, { hasBumper }) {
  addMirror(mesh, shell, blueprint, level, finishes);
  addHandles(mesh, shell, blueprint, level, finishes);
  addFloor(mesh, shell, finishes);
  if (level === 0) addReflector(mesh, shell, blueprint, finishes);
  mesh.mirror();
  if (level === 2) return;
  addUnderside(mesh, shell, level, finishes);
  const plates = [[blueprint.rows[8][7] - 0.015, 1], ...(hasBumper ? [[blueprint.rows[4][0] + 0.02, -1]] : [])];
  for (const [y, end] of plates) {
    const spot = shell.lower.reach([0, y, end * 1.7], [0, 0, end]);
    const turn = [0, end < 0 ? Math.PI : 0, 0];
    mesh.solid(at(new THREE.BoxGeometry(PLATE[0] + 0.006, PLATE[1] + 0.006, 0.014), plus(spot, [0, 0, end * 0.003]), turn), finishes.trim);
    mesh.solid(at(new THREE.PlaneGeometry(...PLATE), plus(spot, [0, 0, end * 0.0112]), turn), finishes.plate);
  }
}
