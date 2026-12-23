import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';

export function streetLamp() {
  const metal = '#343a40';
  return merge([
    box(0.22, 8, 0.22, 0, 4, 0, metal),
    box(0.5, 0.7, 0.5, 0, 0.35, 0, metal),
    box(1.5, 0.14, 0.14, -0.7, 7.95, 0, metal),
    box(0.75, 0.16, 0.36, -1.3, 7.85, 0, '#ffd9a0', 1),
  ]);
}

export function trafficLight() {
  const metal = '#2a2e31';
  const lamps = (x) => [
    box(0.42, 1.25, 0.35, x, 5.9, 0, '#14161a'),
    box(0.24, 0.24, 0.06, x, 6.3, 0.19, '#ff2410', 1),
    box(0.24, 0.24, 0.06, x, 5.9, 0.19, '#3a2a08'),
    box(0.24, 0.24, 0.06, x, 5.5, 0.19, '#0a3018'),
  ];
  return merge([box(0.25, 6.8, 0.25, 0, 3.4, 0, metal), box(2.4, 0.14, 0.14, -1.2, 6.6, 0, metal), ...lamps(-1.9), ...lamps(0)]);
}

export function parkedCar() {
  const wheel = (x, z) => box(0.35, 0.62, 0.62, x, 0.31, z, '#08090a');
  return merge([
    box(1.9, 0.62, 4.3, 0, 0.66, 0, '#ffffff'),
    box(1.72, 0.55, 2.1, 0, 1.22, 0.25, '#20262c'),
    box(1.6, 0.08, 1.6, 0, 1.53, 0.3, '#ffffff'),
    box(1.5, 0.12, 0.05, 0, 0.75, 2.16, '#5a0c08'),
    wheel(-0.86, -1.35),
    wheel(0.86, -1.35),
    wheel(-0.86, 1.35),
    wheel(0.86, 1.35),
  ]);
}

/** Jagged broken walls on a unit footprint, standing on y = 0 with height up to 1. */
export function tornCrown(seed) {
  const random = createRandom(seed);
  const positions = [];
  const pieces = 7;
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  let previous = random();
  for (let side = 0; side < 4; side++) {
    const [ax, az] = corners[side];
    const [bx, bz] = corners[(side + 1) % 4];
    for (let i = 0; i < pieces; i++) {
      const next = random() < 0.25 ? random() : random() * 0.45;
      const x0 = ax + ((bx - ax) * i) / pieces;
      const z0 = az + ((bz - az) * i) / pieces;
      const x1 = ax + ((bx - ax) * (i + 1)) / pieces;
      const z1 = az + ((bz - az) * (i + 1)) / pieces;
      positions.push(x0, 0, z0, x1, 0, z1, x0, previous, z0, x1, 0, z1, x1, next, z1, x0, previous, z0);
      previous = next;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return paint(geometry, '#4a4845');
}

export function rebar() {
  const random = createRandom(5);
  const parts = [];
  for (let i = 0; i < 9; i++) {
    const rod = new THREE.BoxGeometry(0.09, 1 + random() * 2.6, 0.09).translate(0, 1, 0);
    rod.rotateZ((random() - 0.5) * 1.5).rotateX((random() - 0.5) * 1.5);
    parts.push(paint(rod.translate((random() - 0.5) * 7, 0, (random() - 0.5) * 7), '#4a2c1e'));
  }
  return merge(parts);
}

/** A cable sagging from x = -0.5 to 0.5; scale x to the span. */
export function cable() {
  const segments = 12;
  const parts = [];
  const sag = (t) => -3 * (1 - (2 * t - 1) ** 2);
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const rise = sag(t1) - sag(t0);
    const segment = new THREE.PlaneGeometry(1 / segments, 0.07);
    const position = segment.attributes.position;
    for (let v = 0; v < position.count; v++) {
      position.setY(v, position.getY(v) + (position.getX(v) > 0 ? rise / 2 : -rise / 2));
    }
    parts.push(paint(segment.translate(t0 - 0.5 + 0.5 / segments, (sag(t0) + sag(t1)) / 2, 0), '#050607'));
  }
  return merge(parts);
}

/** Broken pedestrian bridge spanning the road, clear of the car and camera. */
export function skywalk() {
  const concrete = '#565a5e';
  const parts = [
    box(2, 10, 3, -13, 5, 0, concrete),
    box(2, 10, 3, 13, 5, 0, concrete),
    box(17, 0.6, 3.4, -5.5, 10.3, 0, concrete),
    box(6, 0.6, 3.4, 10, 10.3, 0, concrete),
    box(16, 0.12, 0.12, -6, 11.7, 1.6, '#2b2f33'),
    box(16, 0.12, 0.12, -6, 11.7, -1.6, '#2b2f33'),
    box(0.9, 0.18, 0.1, -9, 10, 1.75, '#8fe8ff', 0.7),
  ];
  for (let x = -13; x < 3; x += 1.6) parts.push(box(0.1, 1.4, 0.1, x, 11, 1.6, '#2b2f33'));
  const hanging = new THREE.BoxGeometry(5, 0.35, 3).rotateZ(-0.75).translate(4.6, 8.7, 0);
  parts.push(paint(hanging, concrete));
  return merge(parts);
}

export function crane() {
  const yellow = '#8a6a20';
  return merge([
    box(1.4, 48, 1.4, 0, 24, 0, yellow),
    box(30, 1, 1, -9, 48, 0, yellow),
    box(5, 3, 3, 7, 47, 0, '#3a3c40'),
    box(0.12, 16, 0.12, -22, 40, 0, '#111214'),
    box(0.5, 0.5, 0.5, 0, 49, 0, '#ff2010', 1),
  ]);
}

export function container() {
  const parts = [box(2.6, 2.6, 6.1, 0, 1.3, 0, '#ffffff')];
  for (let z = -2.6; z <= 2.6; z += 0.65) parts.push(box(2.68, 2.4, 0.16, 0, 1.3, z, '#b8b8b8'));
  return merge(parts);
}

export function portal() {
  const concrete = '#6b6d6a';
  const parts = [
    box(20, 16, 2.4, -19.3, 8, 0, concrete),
    box(20, 16, 2.4, 19.3, 8, 0, concrete),
    box(18.8, 7, 2.4, 0, 11, 0, concrete),
    box(20, 0.5, 2.8, 0, 7.55, 0, '#c8a21c'),
    box(8, 1.4, 0.2, 0, 9.4, 1.3, '#0d3a2a'),
    box(6.4, 0.2, 0.1, 0, 9.6, 1.45, '#bfe8d8', 0.35),
    box(4.6, 0.2, 0.1, -0.9, 9.1, 1.45, '#bfe8d8', 0.35),
  ];
  for (let x = -8; x <= 8; x += 4) parts.push(box(0.7, 0.35, 0.2, x, 8.3, 1.3, '#ffb030', 1));
  return merge(parts);
}

/** Glazed shop window, awning and piers; x points out of the building toward +1, z spans the frontage. */
export function shopFront() {
  const random = createRandom(31);
  const parts = [
    box(1.5, 0.22, 1.04, -0.4, 3.3, 0, '#202226'),
    box(0.5, 0.4, 1.04, 0, 0.2, 0, '#2a2826'),
    box(0.3, 0.7, 1.02, 0, 3, 0, '#15161a'),
  ];
  for (let z = -0.4; z <= 0.41; z += 0.2) {
    const power = random() < 0.2 ? 0.01 : 0.05 + random() * 0.14;
    parts.push(box(0.2, 1.7, 0.19, 0.1, 1.75, z, '#ffffff', power));
    parts.push(box(0.1, 0.35, 0.19, -0.02, 2.55, z, '#ffffff', power * 2.2));
    parts.push(box(0.12, 0.4 + random() * 0.7, 0.05 + random() * 0.09, -0.03, 0.8, z + random() * 0.06, '#101014'));
    parts.push(box(0.35, 2.8, 0.018, -0.05, 1.6, z + 0.1, '#15161a'));
  }
  return merge(parts);
}

/** Low ruined house: broken walls with window holes on a 12 by 10 m footprint. */
export function ruin(seed) {
  const random = createRandom(seed);
  const shades = ['#9c7450', '#8a6444', '#ad845c', '#765540'];
  const parts = [box(11, 0.3, 9, 0, 3.4, 0, '#5a4230')];
  const wall = (offsetX, offsetZ, length, turned) => {
    const hex = shades[Math.floor(random() * shades.length)];
    const place = (width, height, along, y) => {
      const x = turned ? offsetX : offsetX + along;
      const z = turned ? offsetZ + along : offsetZ;
      parts.push(box(turned ? 0.5 : width, height, turned ? width : 0.5, x, y, z, hex));
    };
    const floors = 1 + Math.floor(random() * 3);
    place(length, 1.1, 0, 0.55);
    let standing = floors;
    for (let along = -length / 2; along <= length / 2; along += 2) {
      if (random() < 0.45) standing = Math.max(0, Math.min(floors, standing + (random() < 0.6 ? -1 : 1)));
      for (let floor = 0; floor < standing; floor++) {
        place(1.15, 1.6, along, 1.9 + floor * 2.8);
        place(2.05, 1.25, along, 3.3 + floor * 2.8);
      }
      place(0.4 + random(), 0.2 + random() * 1.4, along, 1.1 + standing * 2.8);
    }
  };
  wall(0, 5, 12, false);
  wall(0, -5, 12, false);
  wall(-6, 0, 10, true);
  wall(6, 0, 10, true);
  for (let i = 0; i < 6; i++) {
    const beam = new THREE.BoxGeometry(0.2, 3 + random() * 4, 0.2).rotateZ(random() * 2 - 1).rotateX(random() - 0.5);
    parts.push(paint(beam.translate(random() * 10 - 5, 3 + random() * 2, random() * 8 - 4), '#3a2a1e'));
  }
  return merge(parts);
}

export function palm() {
  const random = createRandom(23);
  const parts = [];
  const trunkHeight = 8.6;
  const lean = (t) => t * t * 1.2;
  for (let i = 0; i < 7; i++) {
    const t = i / 7;
    const segment = new THREE.CylinderGeometry(0.19 - t * 0.06, 0.25 - t * 0.07, trunkHeight / 7 + 0.05, 6, 1, true);
    segment.rotateZ(-t * 0.28).translate(lean(t + 1 / 14), (t + 1 / 14) * trunkHeight, 0);
    parts.push(paint(segment, i % 2 ? '#5b4128' : '#6d5033'));
  }
  for (let leaf = 0; leaf < 11; leaf++) {
    const frond = new THREE.PlaneGeometry(4.4, 1.1, 6, 2).translate(2.2, 0, 0).rotateX(-Math.PI / 2);
    const position = frond.attributes.position;
    for (let v = 0; v < position.count; v++) {
      const t = position.getX(v) / 4.4;
      const ragged = v % 2 ? 1 : 0.55;
      position.setZ(v, position.getZ(v) * (1 - t * 0.9) * ragged);
      position.setY(v, 1.7 * t - 3.1 * t * t - Math.abs(position.getZ(v)) * 0.5);
    }
    frond.rotateY((leaf / 11) * Math.PI * 2 + random() * 0.3);
    frond.translate(lean(1), trunkHeight, 0);
    parts.push(paint(frond, leaf % 3 ? '#2f4a1f' : '#5a5424'));
  }
  return merge(parts);
}
