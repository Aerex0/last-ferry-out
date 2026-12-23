import { CatmullRomCurve3, Vector3 } from 'three';

/** Hand-authored plan of one lap: [metres forward, metres right]. The next lap continues from the last point. */
const ROUTE_PLAN = [
  // Downtown: a long avenue, a hard right around the crown tower, then a left down to the tunnel mouth.
  [0, 0], [150, 0], [300, -4], [440, 8], [570, 62], [700, 128], [840, 178], [990, 188], [1130, 150], [1260, 82], [1390, 28], [1530, 8],
  // Tunnel: one blind S.
  [1660, 0], [1800, -28], [1930, -92], [2050, -160], [2180, -204], [2320, -200], [2450, -148], [2570, -84], [2700, -44],
  // Boulevard: wide coastal sweeps.
  [2840, -40], [3000, -72], [3160, -140], [3320, -226], [3480, -290], [3650, -310], [3820, -276], [3980, -196], [4140, -112], [4300, -62], [4450, -56],
  // Harbor: dock-road zigzag, straightening under the ship and into the next lap.
  [4590, -84], [4710, -146], [4830, -206], [4970, -222], [5100, -176], [5220, -106], [5350, -66], [5500, -70], [5630, -120], [5750, -168], [5890, -188], [6040, -190],
];
const LAP_END = [6190, -190];
const SAMPLES_PER_SPAN = 60;
const SMOOTHING_METRES = 34;

const spanCurve = () => {
  const [advance, drift] = LAP_END;
  const shifted = (lap) => ROUTE_PLAN.map(([forward, right]) => new Vector3(right + lap * drift, 0, -forward - lap * advance));
  return new CatmullRomCurve3([...shifted(-1), ...shifted(0), ...shifted(1)], false, 'centripetal');
};

/** Heading at evenly spaced arc lengths over the lap; the plan is scaled so its length is exactly `lapLength`. */
function sampleHeadings(lapLength, count) {
  const curve = spanCurve();
  const spans = ROUTE_PLAN.length;
  const steps = spans * SAMPLES_PER_SPAN;
  const points = Array.from({ length: steps + 1 }, (_, i) => curve.getPoint((spans + i / SAMPLES_PER_SPAN) / (spans * 3 - 1)));
  const reach = [0];
  for (let i = 1; i <= steps; i++) reach.push(reach[i - 1] + points[i].distanceTo(points[i - 1]));

  const headings = new Float64Array(count);
  let step = 0;
  for (let i = 0; i < count; i++) {
    const distance = (((i + 0.5) * lapLength) / count) * (reach[steps] / lapLength);
    while (reach[step + 1] < distance) step++;
    headings[i] = Math.atan2(points[step].x - points[step + 1].x, points[step].z - points[step + 1].z);
  }
  return headings;
}

function smoothLoop(values, radius) {
  const count = values.length;
  return values.map((_, i) => {
    let sum = 0;
    let weight = 0;
    for (let offset = -radius; offset <= radius; offset++) {
      const w = 1 + Math.cos((offset / (radius + 1)) * Math.PI);
      sum += values[(i + offset + count) % count] * w;
      weight += w;
    }
    return sum / weight;
  });
}

/** Arc-length table of the lap: yaw per sample, plus the integrated position the yaw implies. */
export function createRoadSpline(lapLength, spacing) {
  const count = Math.round(lapLength / spacing);
  const step = lapLength / count;
  const yaw = smoothLoop(sampleHeadings(lapLength, count), Math.round(SMOOTHING_METRES / step));
  const x = new Float64Array(count + 1);
  const z = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const middle = (yaw[i] + yaw[(i + 1) % count]) / 2;
    x[i + 1] = x[i] - Math.sin(middle) * step;
    z[i + 1] = z[i] - Math.cos(middle) * step;
  }
  return { count, step, yaw, x, z };
}
