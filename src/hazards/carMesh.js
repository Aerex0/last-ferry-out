import * as THREE from 'three';

/**
 * A car is put together from vertices { p, n, at }: the place, the way it faces, and its place on the picture that the
 * finish draws, see bodywork.js. A net is a grid of them: rows of equal length.
 */
export const plus = (a, b, times = 1) => [a[0] + b[0] * times, a[1] + b[1] * times, a[2] + b[2] * times];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function unit([x, y, z]) {
  const length = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / length, y / length, z / length];
}

const mirrored = ([x, y, z]) => [-x, y, z];
const WHITE = [1, 1, 1];
/** How much more scraped the paint is for every metre that a crash has moved it. */
const SCRAPED = 4;

/** How large a triangle is, negative if its vertices face away from its front. */
function facingOf(from, over, up) {
  const [x, y, z] = cross(plus(over.p, from.p, -1), plus(up.p, from.p, -1));
  return x * (from.n[0] + over.n[0] + up.n[0]) + y * (from.n[1] + over.n[1] + up.n[1]) + z * (from.n[2] + over.n[2] + up.n[2]);
}

/** Told by the part of `skin` after how worn it is: only paint that no fire has reached takes a tint. */
const isPaint = ([, tinted]) => tinted === 1;

/** Collects the sheets and solids of one car. Everything added before `mirror` is one half of it. */
export function createMesh() {
  const vertices = [];
  const triangles = [];

  /** Adds triangles that belong together, their fronts to where most of their vertices face. */
  const cover = (corners) => {
    let facing = 0;
    for (let i = 0; i < corners.length; i += 3) facing += facingOf(vertices[corners[i]], vertices[corners[i + 1]], vertices[corners[i + 2]]);
    for (let i = 0; i < corners.length; i += 3) {
      const [a, b, c] = [corners[i], corners[i + 1], corners[i + 2]];
      if (facing < 0) triangles.push(a, c, b);
      else triangles.push(a, b, c);
    }
  };

  return {
    /** Skins a net, but for the cells that `isOpen(row, column)` leaves out. */
    sheet(net, finish, isOpen = () => false) {
      const first = vertices.length;
      const width = net[0].length;
      const corners = [];
      for (const row of net) for (const { p, n, at, color } of row) vertices.push({ p, n, at, color, finish });
      for (let row = 0; row < net.length - 1; row++) {
        for (let column = 0; column < width - 1; column++) {
          if (isOpen(row, column)) continue;
          const a = first + row * width + column;
          corners.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
        }
      }
      cover(corners);
    },

    solid({ attributes: { position, normal, uv }, index }, finish) {
      const first = vertices.length;
      for (let i = 0; i < position.count; i++) {
        const [p, n] = [position, normal].map((attribute) => [attribute.getX(i), attribute.getY(i), attribute.getZ(i)]);
        vertices.push({ p, n, at: [uv.getX(i), uv.getY(i)], finish });
      }
      cover(Array.from(index.array, (corner) => first + corner));
    },

    /** Adds the left half. A finish with an `other` one looks like that on the left. */
    mirror() {
      const count = vertices.length;
      for (let i = 0; i < count; i++) {
        const { p, n, at, color, finish } = vertices[i];
        vertices.push({ p: mirrored(p), n: mirrored(n), at, color, finish: finish.other ?? finish });
      }
      const corners = triangles.length;
      for (let i = 0; i < corners; i += 3) triangles.push(triangles[i] + count, triangles[i + 2] + count, triangles[i + 1] + count);
    },

    /** Moves every vertex with `move(place)` and turns it along; paint that moves far is scraped. */
    bend(move) {
      const step = 0.004;
      for (const vertex of vertices) {
        const { p: [x, y, z], n } = vertex;
        const place = move([x, y, z]);
        const along = plus(move([x + step, y, z]), place, -1);
        const up = plus(move([x, y + step, z]), place, -1);
        const back = plus(move([x, y, z + step]), place, -1);
        const turned = plus(plus(cross(up, back).map((value) => value * n[0]), cross(back, along), n[1]), cross(along, up), n[2]);
        const [right, top, far] = plus(place, vertex.p, -1);
        Object.assign(vertex, { p: place, n: unit(turned), strain: Math.hypot(right, top, far) * SCRAPED });
      }
    },

    /** One geometry with the attributes that all obstacles have, see materials.js. */
    build() {
      const geometry = new THREE.BufferGeometry();
      const attribute = (size, valuesOf) => {
        const array = new Float32Array(vertices.length * size);
        vertices.forEach((vertex, i) => array.set(valuesOf(vertex), i * size));
        return new THREE.BufferAttribute(array, size);
      };
      geometry.setAttribute('position', attribute(3, ({ p }) => p));
      geometry.setAttribute('normal', attribute(3, ({ n }) => n));
      geometry.setAttribute('color', attribute(3, ({ finish, color }) => finish.color ?? color ?? WHITE));
      geometry.setAttribute('photo', attribute(3, ({ at, finish: { at: spot = at, layer } }) => [spot[0], spot[1], layer]));
      geometry.setAttribute('skin', attribute(4, ({ strain = 0, finish: { skin: [worn, ...rest] } }) => [isPaint(rest) ? Math.min(1, worn + strain) : worn, ...rest]));
      geometry.setIndex(triangles);
      return geometry;
    },
  };
}

/** The part of a net between two rows and two columns. */
export const cut = (net, [top, bottom], [left, right]) => net.slice(top, bottom + 1).map((row) => row.slice(left, right + 1));

/** The outline of a net, once around. Of half a net it leaves out the side that lies in the middle of the car. */
function outline(net, { left, right }) {
  const [last, end] = [net.length - 1, net[0].length - 1];
  const down = net.slice(1, last).map((row) => row[end]);
  const up = net.slice(1, last).map((row) => row[0]).reverse();
  if (left) return [...net[0], ...down, ...[...net[last]].reverse()];
  if (right) return [...[...net[last]].reverse(), ...up, ...net[0]];
  return [...net[0], ...down, ...[...net[last]].reverse(), ...up, net[0][0]];
}

const isMiddle = ({ p }) => p[0] < 1e-6;

/** A net let into the skin: `floor` lies `depth` deep and starts `rim` metres within the outline, `rim` joins the two. */
export function recess(net, { rim, depth }) {
  const [last, end] = [net.length - 1, net[0].length - 1];
  const open = { left: isMiddle(net[0][0]), right: isMiddle(net[0][end]) };
  const within = (from, to) => plus([0, 0, 0], unit(plus(to.p, from.p, -1)), rim);
  const inwards = (row, column) => {
    const vertex = net[row][column];
    const lengthwise = row === 0 ? within(vertex, net[1][column]) : row === last ? within(vertex, net[last - 1][column]) : [0, 0, 0];
    if (column === 0 && !open.left) return plus(lengthwise, within(vertex, net[row][1]));
    if (column === end && !open.right) return plus(lengthwise, within(vertex, net[row][end - 1]));
    return lengthwise;
  };
  const floor = net.map((row, r) => row.map((vertex, c) => ({ ...vertex, p: plus(plus(vertex.p, inwards(r, c)), vertex.n, -depth) })));
  const [outer, inner] = [outline(net, open), outline(floor, open)];
  const leaning = outer.map(({ p, n }, i) => unit(plus(n, unit(plus(inner[i].p, p, -1)), 0.9)));
  return { floor, rim: [outer, inner].map((line) => line.map(({ p, at }, i) => ({ p, at, n: leaning[i] }))) };
}

/** An ellipsoid, or a rounded box the smaller `roundness` is below 1. */
export function blob([width, height, depth], [around, up], roundness = 1) {
  const geometry = new THREE.SphereGeometry(1, around, up);
  const { position, normal } = geometry.attributes;
  const half = [width / 2, height / 2, depth / 2];
  for (let i = 0; i < position.count; i++) {
    const on = [position.getX(i), position.getY(i), position.getZ(i)];
    const power = 2 / roundness;
    const reach = on.reduce((sum, value) => sum + Math.abs(value) ** power, 0) ** (-1 / power);
    const place = on.map((value) => value * reach);
    position.setXYZ(i, ...place.map((value, axis) => value * half[axis]));
    normal.setXYZ(i, ...unit(place.map((value, axis) => (Math.sign(value) * Math.abs(value) ** (power - 1)) / half[axis])));
  }
  return geometry;
}
