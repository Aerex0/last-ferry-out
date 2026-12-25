import * as THREE from 'three';
import { box, merge, paint } from '../geometry.js';
import { pipe } from '../organic.js';
import { printed } from '../posters.js';

const STEEL = { hex: '#59605f', gloss: 0.2 };
const POST = 13;
/** The lowest edge of a panel: nothing over the road may hang into the camera's path. */
const CLEAR = 9.15;
const PANEL = { width: 7.7, height: 2.58 };
const CHORDS = [[12.5, -0.35], [12.5, 0.35], [11.7, 0]];

/** Steel bridge over the whole road that carries the signs. */
export function signBridge() {
  const chords = CHORDS.map(([y, z]) => pipe([[-POST, y, z], [POST, y, z]], 0.07, STEEL, { sides: 6, steps: 1 }));
  const web = Array.from({ length: 20 }, (_, i) => {
    const [from, to] = [-POST + i * 1.3, -POST + (i + 1) * 1.3];
    const [low, high] = [CHORDS[2], CHORDS[i % 2]];
    return pipe(i % 2 ? [[from, low[0], low[1]], [to, high[0], high[1]]] : [[from, high[0], high[1]], [to, low[0], low[1]]], 0.035, STEEL, { sides: 5, steps: 1 });
  });
  const posts = [-1, 1].flatMap((side) => [
    paint(new THREE.CylinderGeometry(0.17, 0.24, 12.6, 10).translate(side * POST, 6.3, 0), STEEL),
    box(0.9, 0.5, 0.9, side * POST, 0.25, 0, { hex: '#6f6e69', photo: 'concrete' }),
    pipe([[side * POST, 10.6, 0], [side * (POST - 1.5), 11.75, 0]], 0.06, STEEL, { sides: 6, steps: 1 }),
  ]);
  const { width, height } = PANEL;
  const middle = CLEAR + height / 2;
  const back = [
    box(width + 0.16, height + 0.16, 0.06, 0, middle, 0.44, { hex: '#6d7476', photo: 'metal' }),
    ...[-0.8, 0, 0.8].map((y) => box(width, 0.09, 0.09, 0, middle + y, 0.37, STEEL)),
    ...[-3, -1, 1, 3].map((x) => box(0.09, 3, 0.09, x, middle + 0.5, 0.28, STEEL)),
  ];
  return merge([...chords, ...web, ...posts, ...back]);
}

/** What the bridge's panel says to the traffic that comes towards it. */
export const signPanel = (print) =>
  printed(new THREE.PlaneGeometry(PANEL.width, PANEL.height), print).translate(0, CLEAR + PANEL.height / 2, 0.48);
