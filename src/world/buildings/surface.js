import * as THREE from 'three';

export const BAY = 3.2;
export const FLOOR = 3.5;
/** Values of the aSurface part channel, read by the facade material. */
export const PART = { facade: 0, concrete: 1, interior: 2, rebar: 3, curtain: 4, trim: 5, metal: 6, masonry: 7 };

/**
 * Collects triangles with the attributes the facade material needs:
 * aSurface = u, v (metres on the wall), part, baked occlusion; aSection = foot height, section index.
 */
export function createSurface() {
  const position = [];
  const normal = [];
  const surface = [];
  const section = [];
  const index = [];
  let currentSection = [0, 0];

  const vertex = (point, direction, uv, part, shade) => {
    position.push(point[0], point[1], point[2]);
    normal.push(direction[0], direction[1], direction[2]);
    surface.push(uv[0], uv[1], part, shade);
    section.push(currentSection[0], currentSection[1]);
  };

  const flatNormal = ([ax, ay, az], [bx, by, bz], [cx, cy, cz]) => {
    const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(...n) || 1;
    return n.map((value) => value / length);
  };

  /** Convex polygon as a fan. `normals` and `shades` are one value or one per corner. */
  const polygon = (points, uvs, part, shades = 1, normals = null) => {
    const flat = normals ?? flatNormal(points[0], points[1], points[2]);
    const normalAt = (i) => (Array.isArray(flat[0]) ? flat[i] : flat);
    const shadeAt = (i) => (Array.isArray(shades) ? shades[i] : shades);
    const first = position.length / 3;
    points.forEach((point, i) => vertex(point, normalAt(i), uvs[i], part, shadeAt(i)));
    for (let i = 1; i < points.length - 1; i++) index.push(first, first + i, first + i + 1);
  };

  const addGeometry = (geometry, part, shade = 1) => {
    const { position: p, normal: n } = geometry.attributes;
    const first = position.length / 3;
    for (const corner of geometry.index.array) index.push(first + corner);
    for (let i = 0; i < p.count; i++) {
      vertex([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], [p.getX(i) + p.getZ(i), p.getY(i)], part, shade);
    }
  };

  const toGeometry = () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('aSurface', new THREE.Float32BufferAttribute(surface, 4));
    geometry.setAttribute('aSection', new THREE.Float32BufferAttribute(section, 2));
    geometry.setIndex(index);
    return geometry;
  };

  return {
    polygon,
    addGeometry,
    toGeometry,
    setSection(foot, index) {
      currentSection = [foot, index];
    },
  };
}
