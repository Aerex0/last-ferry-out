import * as THREE from 'three';

/** What is known of a fire: world position, size, position along the route, and how far its light reaches in metres. */
export const FIRE_FIELDS = 6;
const USUAL_REACH = 13;

/** A fixed pool of point lights that hops to the nearest fires ahead. */
export function createFireLights(scene, fires, count) {
  const lights = Array.from({ length: count }, () => {
    const light = new THREE.PointLight('#ff8a3c', 0, USUAL_REACH, 2);
    light.layers.enable(1);
    scene.add(light);
    return light;
  });
  const taken = new Float32Array(count);

  const distanceAhead = (s, playerS) => (s >= playerS - 12 ? s - playerS : Infinity);

  const placeNext = (index, playerS, time) => {
    let best = Infinity;
    let bestData = null;
    let bestOffset = 0;
    for (const { count: burning, data } of fires) {
      for (let i = 0; i < burning; i++) {
        const offset = i * FIRE_FIELDS;
        const ahead = distanceAhead(data[offset + 4], playerS);
        const used = index > 0 && ahead <= taken[index - 1];
        if (!used && ahead < best) {
          best = ahead;
          bestData = data;
          bestOffset = offset;
        }
      }
    }
    taken[index] = best;
    const light = lights[index];
    if (!bestData) {
      light.intensity = 0;
      return;
    }
    light.position.fromArray(bestData, bestOffset);
    const flicker = 0.62 + 0.22 * Math.sin(time * 11 + index * 2) * Math.sin(time * 4.3) + 0.16 * Math.sin(time * 29 + index * 5);
    light.distance = bestData[bestOffset + 5];
    light.intensity = 24 * bestData[bestOffset + 3] * (light.distance / USUAL_REACH) ** 2 * flicker;
  };

  const update = (playerS, time) => {
    for (let i = 0; i < count; i++) placeNext(i, playerS, time);
  };

  return { update };
}
