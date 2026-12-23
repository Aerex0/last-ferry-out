import * as THREE from 'three';

const LIGHT_COUNT = 3;

/** A fixed pool of point lights that hops to the nearest fires ahead. */
export function createFireLights(scene, fires) {
  const lights = Array.from({ length: LIGHT_COUNT }, () => {
    const light = new THREE.PointLight('#ff6a18', 0, 34, 1.6);
    light.layers.enable(1);
    scene.add(light);
    return light;
  });
  const taken = new Float32Array(LIGHT_COUNT);

  const distanceAhead = (s, playerS) => (s >= playerS - 12 ? s - playerS : Infinity);

  const placeNext = (index, playerS, time) => {
    let best = Infinity;
    let bestData = null;
    let bestOffset = 0;
    for (const { count, data } of fires) {
      for (let i = 0; i < count; i++) {
        const offset = i * 5;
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
    const flicker = 0.75 + 0.15 * Math.sin(time * 17 + index * 2) + 0.1 * Math.sin(time * 31 + index);
    light.intensity = 90 * bestData[bestOffset + 3] * flicker;
  };

  const update = (playerS, time) => {
    for (let i = 0; i < LIGHT_COUNT; i++) placeNext(i, playerS, time);
  };

  return { update };
}
