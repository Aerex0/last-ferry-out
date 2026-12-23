import { BAY, FLOOR, PART } from './surface.js';

/** Openings match the panes painted by facadeTexture.js: [s0, s1, t0, t1] inside one bay. */
const OPENINGS = {
  stone: [[0.281, 0.719, 0.203, 0.8125]],
  ribbon: [[0.02, 0.98, 0.453, 0.891]],
  brick: [[0.14, 0.422, 0.25, 0.8125], [0.578, 0.86, 0.25, 0.8125]],
  shop: [[0.0625, 0.9375, 0.11, 0.72]],
};
const SEEN_FROM_ABOVE = 7;
const RECESS = { stone: 0.42, ribbon: 0.6, brick: 0.3, shop: 0.7 };

const contact = (y) => 0.62 + 0.38 * Math.min(1, y / 3);

/** Maps bay space (s along, t up, depth outward in metres) to the wall. */
function createWallMap({ a, b, normalA, normalB, u }, floor) {
  const point = (s, t, depth) => {
    const nx = normalA[0] + (normalB[0] - normalA[0]) * s;
    const nz = normalA[2] + (normalB[2] - normalA[2]) * s;
    return [a[0] + (b[0] - a[0]) * s + nx * depth, (floor + t) * FLOOR, a[1] + (b[1] - a[1]) * s + nz * depth];
  };
  const uv = (s, t) => [u + s * BAY, (floor + t) * FLOOR];
  return { point, uv, normals: [normalA, normalB, normalB, normalA] };
}

export function createReliefWriter(surface, random) {
  /** Rectangle facing outward at one depth. */
  const face = (wall, s0, s1, t0, t1, depth, part, shade) => {
    const corners = [[s0, t0], [s1, t0], [s1, t1], [s0, t1]];
    const low = shade * contact(wall.point(0, t0, 0)[1]);
    const high = shade * contact(wall.point(0, t1, 0)[1]);
    surface.polygon(corners.map(([s, t]) => wall.point(s, t, depth)), corners.map(([s, t]) => wall.uv(s, t)), part, [low, low, high, high], wall.normals);
  };

  const strip = (wall, from, to, near, far, part, shadeNear, shadeFar) => {
    surface.polygon(
      [wall.point(...from, near), wall.point(...to, near), wall.point(...to, far), wall.point(...from, far)],
      [wall.uv(...from), wall.uv(...to), wall.uv(...to), wall.uv(...from)],
      part,
      [shadeNear, shadeNear, shadeFar, shadeFar],
    );
  };

  const opening = (wall, [s0, s1, t0, t1], recess) => {
    strip(wall, [s0, t1], [s0, t0], 0, -recess, PART.trim, 0.8, 0.45);
    strip(wall, [s1, t0], [s1, t1], 0, -recess, PART.trim, 0.8, 0.45);
    strip(wall, [s1, t1], [s0, t1], 0, -recess, PART.trim, 0.45, 0.25);
    strip(wall, [s0, t0], [s1, t0], 0, -recess, PART.trim, 0.95, 0.6);
    face(wall, s0, s1, t0, t1, -recess, PART.facade, 0.9);
  };

  /** Upright standing off the wall between two depths; its ends are left open. */
  const post = (wall, [s0, s1, t0, t1], near, far, part, shade = 1) => {
    face(wall, s0, s1, t0, t1, far, part, shade);
    strip(wall, [s0, t0], [s0, t1], far, near, part, shade * 0.85, shade * 0.7);
    strip(wall, [s1, t1], [s1, t0], far, near, part, shade * 0.85, shade * 0.7);
  };

  /** Ledge standing off the wall; its ends are left open. */
  const ledge = (wall, [s0, s1, t0, t1], near, far, part, shade = 1) => {
    face(wall, s0, s1, t0, t1, far, part, shade);
    strip(wall, [s1, t0], [s0, t0], far, near, part, shade * 0.5, shade * 0.35);
    if (wall.point(0, t1, 0)[1] < SEEN_FROM_ABOVE) strip(wall, [s0, t1], [s1, t1], far, near, part, shade, shade * 0.9);
  };

  const block = (wall, [s0, s1, t0, t1], near, far, part, shade = 1) => {
    post(wall, [s0, s1, t0, t1], near, far, part, shade);
    strip(wall, [s0, t1], [s1, t1], far, near, part, shade, shade * 0.9);
    strip(wall, [s1, t0], [s0, t0], far, near, part, shade * 0.5, shade * 0.35);
  };

  const wallAround = (wall, openings) => {
    const { 2: low, 3: high } = openings[0];
    face(wall, 0, 1, 0, low, 0, PART.facade, 1);
    face(wall, 0, 1, high, 1, 0, PART.facade, 1);
    let cursor = 0;
    for (const [s0, s1] of openings) {
      face(wall, cursor, s0, low, high, 0, PART.facade, 1);
      cursor = s1;
    }
    face(wall, cursor, 1, low, high, 0, PART.facade, 1);
  };

  const dress = {
    glass(wall) {
      post(wall, [-0.028, 0.028, 0, 1], 0, 0.26, PART.metal);
      ledge(wall, [0.03, 0.97, -0.02, 0.035], 0, 0.14, PART.metal, 0.9);
    },
    stone(wall, bay, floor) {
      ledge(wall, [0.235, 0.765, 0.145, 0.2], 0, 0.3, PART.trim);
      if (floor < 6) ledge(wall, [0.24, 0.76, 0.815, 0.87], 0, 0.16, PART.trim);
      post(wall, [-0.09, 0.09, 0, 1], 0, 0.2, PART.trim, 0.95);
      if (floor > 0 && bay.balcony) balcony(wall);
    },
    ribbon(wall, bay, floor) {
      ledge(wall, [0, 1, 0.38, 0.445], 0, 0.42, PART.trim);
      post(wall, [-0.06, 0.06, 0.44, 0.92], -0.5, 0.05, PART.trim, 0.85);
      if (floor > 0 && bay.balcony) balcony(wall);
    },
    brick(wall, bay, floor) {
      for (const [s0, s1] of OPENINGS.brick) ledge(wall, [s0 - 0.03, s1 + 0.03, 0.2, 0.245], 0, 0.2, PART.trim);
      if (floor > 0 && bay.fireEscape) fireEscape(wall, floor);
      else if (floor > 0 && bay.balcony) balcony(wall);
    },
  };

  const balcony = (wall) => {
    block(wall, [0.06, 0.94, 0, 0.05], 0, 1.25, PART.concrete, 0.95);
    ledge(wall, [0.06, 0.94, 0.28, 0.305], 1.17, 1.25, PART.metal);
    for (let s = 0.06; s <= 0.95; s += 0.16) face(wall, s, s + 0.02, 0.05, 0.28, 1.23, PART.metal, 0.9);
  };

  const fireEscape = (wall, floor) => {
    block(wall, [-0.15, 1.15, 0.12, 0.145], 0, 1.2, PART.metal, 0.8);
    ledge(wall, [-0.15, 1.15, 0.4, 0.42], 1.15, 1.2, PART.metal, 0.8);
    for (const s of [-0.15, 0.2, 0.78, 1.13]) face(wall, s, s + 0.02, 0.14, 0.41, 1.2, PART.metal, 0.8);
    const [from, to] = floor % 2 ? [0.1, 0.9] : [0.9, 0.1];
    const treads = [wall.point(from, 0.14, 0.4), wall.point(from, 0.14, 1), wall.point(to, 1.12, 1), wall.point(to, 1.12, 0.4)];
    const uvs = treads.map((_, i) => [i, floor]);
    surface.polygon(treads, uvs, PART.metal, 0.8);
    surface.polygon([...treads].reverse(), uvs, PART.metal, 0.5);
  };

  const airConditioner = (wall, [s0, , t0]) => {
    block(wall, [s0 + 0.03, s0 + 0.24, t0 + 0.02, t0 + 0.19], -0.1, 0.42, PART.metal, 0.95);
  };

  return {
    /** One undamaged bay of one floor, modelled with real depth. */
    bay(bay, floor, style) {
      const wall = createWallMap(bay, floor);
      const openings = OPENINGS[style];
      if (!bay.wide) {
        face(wall, 0, 1, 0, 1, 0, style === 'glass' ? PART.facade : PART.masonry, 1);
        return;
      }
      if (style === 'glass') {
        face(wall, 0, 1, 0, 1, 0, PART.facade, 1);
      } else {
        wallAround(wall, openings);
        for (const pane of openings) opening(wall, pane, RECESS[style]);
      }
      if (style === 'shop') {
        post(wall, [-0.05, 0.05, 0, 0.99], 0, 0.3, PART.trim, 0.9);
        ledge(wall, [0.03, 0.97, 0.75, 0.96], 0, 0.22, PART.facade);
        return;
      }
      dress[style](wall, bay, floor);
      if (style !== 'glass' && random() < 0.13) airConditioner(wall, openings[0]);
    },

    /** Projecting ledge around the top of a floor; `t` is its height within the floor. */
    cornice(bay, floor, t, reach, height) {
      const wall = createWallMap(bay, floor);
      ledge(wall, [0, 1, t, t + height / FLOOR], 0, reach, PART.trim);
      ledge(wall, [0, 1, t - 0.05, t], 0, reach * 0.55, PART.trim, 0.8);
    },

    /** Plain wall over several floors for distant versions. */
    flat(bay, floor, floors) {
      const wall = createWallMap(bay, floor);
      const corners = [[0, 0], [1, 0], [1, floors], [0, floors]];
      const low = contact(floor * FLOOR);
      surface.polygon(corners.map(([s, t]) => wall.point(s, t, 0)), corners.map(([s, t]) => wall.uv(s, t)), PART.facade, [low, low, 1, 1], wall.normals);
    },

    /** Surface description of one bay for tornPatch. */
    patch(bay, floor) {
      const wall = createWallMap(bay, floor);
      return (s, t) => ({ point: wall.point(s, t, 0), normal: s < 0.5 ? bay.normalA : bay.normalB, uv: wall.uv(s, t) });
    },
  };
}
