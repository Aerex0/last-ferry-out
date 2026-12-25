import { BAY } from './surface.js';

/**
 * Plans are closed outlines of [x, z] corners in metres; the street is at -x and walking the
 * outline keeps the building on the left hand, so (-dz, dx) points outward.
 */
const rectangle = (depth, width) => [[-depth / 2, -width / 2], [-depth / 2, width / 2], [depth / 2, width / 2], [depth / 2, -width / 2]];

const PLANS = {
  block: rectangle,
  /** Street wing plus a wing running back from the far end. */
  ell: (depth, width) => [
    [-depth / 2, -width / 2], [-depth / 2, width / 2], [depth / 2, width / 2], [depth / 2, width * 0.05], [0, width * 0.05], [0, -width / 2],
  ],
  /** Two wings reaching the street around an open court. */
  court: (depth, width) => [
    [-depth / 2, -width / 2], [-depth / 2, -width * 0.12], [-depth * 0.08, -width * 0.12], [-depth * 0.08, width * 0.12],
    [-depth / 2, width * 0.12], [-depth / 2, width / 2], [depth / 2, width / 2], [depth / 2, -width / 2],
  ],
  /** Notched slab: a tall recess in the street front and the back. */
  notched: (depth, width) => [
    [-depth / 2, -width / 2], [-depth / 2, -width * 0.12], [-depth * 0.3, -width * 0.12], [-depth * 0.3, width * 0.12], [-depth / 2, width * 0.12],
    [-depth / 2, width / 2], [depth / 2, width / 2], [depth / 2, -width / 2],
  ],
  octagon: (depth, width) => {
    const [x, z, cx, cz] = [depth / 2, width / 2, depth * 0.27, width * 0.27];
    return [[-x, -z + cz], [-x, z - cz], [-x + cx, z], [x - cx, z], [x, z - cz], [x, -z + cz], [x - cx, -z], [-x + cx, -z]];
  },
  round: (depth, width) =>
    Array.from({ length: 16 }, (_, i) => {
      const angle = (i / 16) * Math.PI * 2;
      return [(-Math.cos(angle) * depth) / 2, (Math.sin(angle) * width) / 2];
    }),
  /** Street front bulging outward in a shallow arc. */
  bow: (depth, width) => {
    const arc = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return [-depth / 2 - Math.sin(t * Math.PI) * width * 0.13, (t - 0.5) * width];
    });
    return [...arc, [depth / 2, width / 2], [depth / 2, -width / 2]];
  },
};

const outward = ([ax, az], [bx, bz]) => {
  const length = Math.hypot(bx - ax, bz - az);
  return [-(bz - az) / length, 0, (bx - ax) / length];
};

const turnAt = (corners, i) => {
  const [px, pz] = corners[(i + corners.length - 1) % corners.length];
  const [x, z] = corners[i];
  const [nx, nz] = corners[(i + 1) % corners.length];
  const [ax, az, bx, bz] = [x - px, z - pz, nx - x, nz - z];
  return Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz));
};

/** Replaces sharp corners with an arc of `steps` facets (1 = chamfer). */
function roundCorners(corners, radius, steps) {
  if (!radius) return corners;
  return corners.flatMap(([x, z], i) => {
    if (turnAt(corners, i) < 1) return [[x, z]];
    const [px, pz] = corners[(i + corners.length - 1) % corners.length];
    const [nx, nz] = corners[(i + 1) % corners.length];
    const toward = (tx, tz) => {
      const length = Math.hypot(tx - x, tz - z);
      const reach = Math.min(radius, length * 0.45);
      return [x + ((tx - x) / length) * reach, z + ((tz - z) / length) * reach];
    };
    const from = toward(px, pz);
    const to = toward(nx, nz);
    return Array.from({ length: steps + 1 }, (_, step) => {
      const t = step / steps;
      const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      return [from[0] * a + x * b + to[0] * c, from[1] * a + z * b + to[1] * c];
    });
  });
}

export const planCorners = ({ plan, depth, width, radius = 0, steps = 3 }) => roundCorners(PLANS[plan](depth, width), radius, steps);

/**
 * Window bays around the outline: ends, normals (smooth over shallow turns), the side of the outline they belong to, wall u of the start,
 * which counts from the first bay of the street front, and whether it is part of that front.
 */
export function planBays(corners) {
  const count = corners.length;
  const faces = corners.map((corner, i) => outward(corner, corners[(i + 1) % count]));
  const blended = (i, j) => {
    const sum = [faces[i][0] + faces[j][0], 0, faces[i][2] + faces[j][2]];
    const length = Math.hypot(sum[0], sum[2]);
    return [sum[0] / length, 0, sum[2] / length];
  };
  const bays = [];
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % count];
    const length = Math.hypot(bx - ax, bz - az);
    const pieces = Math.max(1, Math.round(length / BAY));
    const startNormal = turnAt(corners, i) < 0.6 ? blended((i + count - 1) % count, i) : faces[i];
    const endNormal = turnAt(corners, (i + 1) % count) < 0.6 ? blended(i, (i + 1) % count) : faces[i];
    for (let piece = 0; piece < pieces; piece++) {
      const [t0, t1] = [piece / pieces, (piece + 1) / pieces];
      bays.push({
        a: [ax + (bx - ax) * t0, az + (bz - az) * t0],
        b: [ax + (bx - ax) * t1, az + (bz - az) * t1],
        normalA: piece === 0 ? startNormal : faces[i],
        normalB: piece === pieces - 1 ? endNormal : faces[i],
        normal: faces[i],
        edge: i,
        wide: length / pieces > 1.9,
        isFront: faces[i][0] < -0.8 && length / pieces > 1.9,
        visible: faces[i][0] < 0.5,
      });
    }
  });
  const first = Math.max(0, bays.findIndex(({ isFront }) => isFront));
  bays.forEach((bay, i) => {
    bay.u = (i - first) * BAY;
  });
  return bays;
}

/** The tiers of a building from the ground up: { tier, corners, bays, base }, `base` being the lowest floor of each. */
export function layoutTiers({ tiers, balconies }) {
  let base = 0;
  return tiers.map((tier) => {
    const corners = planCorners(tier).map(([x, z]) => [x + (tier.x ?? 0), z + (tier.z ?? 0)]);
    const bays = planBays(corners).map((bay, i) => ({ ...bay, balcony: balconies > 0 && i % balconies === 1 }));
    const layout = { tier, corners, bays, base };
    base += tier.floors;
    return layout;
  });
}

/** Moves every wall inward by `distance`. */
export function insetPlan(corners, distance) {
  const count = corners.length;
  return corners.map(([x, z], i) => {
    const before = outward(corners[(i + count - 1) % count], corners[i]);
    const after = outward(corners[i], corners[(i + 1) % count]);
    const cosine = 1 + before[0] * after[0] + before[2] * after[2];
    return [x - ((before[0] + after[0]) / cosine) * distance, z - ((before[2] + after[2]) / cosine) * distance];
  });
}

/** Signed distance to the outline, positive inside. */
export function insideDistance(corners, x, z) {
  let nearest = Infinity;
  let inside = false;
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const [ax, az] = corners[j];
    const [bx, bz] = corners[i];
    const [ex, ez] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
    nearest = Math.min(nearest, Math.hypot(x - ax - ex * t, z - az - ez * t));
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside ? nearest : -nearest;
}
