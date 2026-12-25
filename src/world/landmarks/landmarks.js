import { ferry } from './ferry.js';
import { ferryPier, terminalGate } from './ferryTerminal.js';
import { createGiant, poseGiant } from './giant.js';
import { LANDMARKS, nearestOccurrence } from './landmarkPlan.js';
import { bentCrane, bridgeTower, crownTower, ferrisWheel } from './structures.js';

const BUILDERS = { bentCrane, bridgeTower, ferrisWheel, ferry, ferryPier, terminalGate };
const KEPT_BEHIND = 140;

/** Unique silhouettes for orientation. Each keeps one mesh that jumps to its place on the nearest lap. */
export function createLandmarks({ scene, track }, materials) {
  const landmarks = LANDMARKS.map((plan) => {
    const { castShadow } = plan;
    const mesh = plan.name === 'crownTower'
      ? createGiant(crownTower(), materials.facade, { style: 0 })
      : createGiant(BUILDERS[plan.name](), materials.prop, { castShadow });
    mesh.name = plan.name;
    mesh.visible = false;
    scene.add(mesh);
    return { ...plan, lapS: plan.s, mesh, s: NaN };
  });

  const update = (playerS, atmosphere) => {
    for (const landmark of landmarks) {
      const s = nearestOccurrence(landmark.lapS, playerS);
      if (s !== landmark.s) {
        landmark.s = s;
        poseGiant(landmark.mesh, track, landmark);
      }
      const ahead = s - playerS;
      landmark.mesh.visible = ahead > -KEPT_BEHIND && ahead < landmark.reach && atmosphere.enclosed < 0.6;
    }
  };

  return { update };
}
