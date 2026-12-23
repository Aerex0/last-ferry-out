import { lerp, smoothstep } from '../core/math.js';
import { createFilter, createGlide, createLoop } from './nodes.js';
import { createShuffle, createVoices } from './voices.js';

const LEVEL = { drone: 1.5, roar: 1.1, rubble: 0.5, crack: 0.85, groan: 0.5 };
const BURIAL = [0.05, 0.3, 0.5, 0.8, 1.15];
const CRACK_SECONDS = [6, 0.5];
const GROAN_SECONDS = [13, 3.2];

/** The city falling down behind the car: nearer means louder, deeper, brighter and busier. */
export function createCollapse(audio, mixer, sounds) {
  const distance = createFilter(audio, 'lowpass', 200, 0.5, mixer.effects);
  const setDistance = createGlide(distance.frequency, 0.15);
  const drone = createLoop(audio, sounds.drone[0], mixer.effects, 0.15);
  const roar = createLoop(audio, sounds.roar[0], distance, 0.15);
  const rubble = createLoop(audio, sounds.rubble[0], distance, 0.15);
  const voices = createVoices(audio, distance, 5);
  const pick = createShuffle();
  let nextCrack = 0;
  let nextGroan = 0;

  const wait = ([far, near], proximity) => lerp(far, near, Math.sqrt(proximity)) * (0.4 + 1.2 * Math.random());

  const playSome = (now, takes, level, spread) => {
    const pan = spread * (Math.random() * 2 - 1);
    voices.play(now, pick(takes), { level: level * (0.6 + 0.4 * Math.random()), rate: 0.8 + 0.4 * Math.random(), pan });
  };

  return {
    /** The wave closes over the car. */
    bury(now) {
      for (const delay of BURIAL) playSome(now + delay, sounds.crack, 1.3, 0.7);
      nextCrack = now + 2;
    },

    update(now, proximity, level, pace) {
      const presence = level * (0.1 + 0.9 * proximity ** 1.2);
      setDistance(now, 220 * 32 ** proximity);
      drone.level(now, LEVEL.drone * presence);
      drone.rate(now, (1 + 0.08 * proximity) * pace);
      roar.level(now, LEVEL.roar * level * smoothstep(0.02, 1, proximity));
      roar.rate(now, pace);
      rubble.level(now, LEVEL.rubble * level * smoothstep(0.5, 1, proximity));
      rubble.rate(now, pace);

      if (now >= nextCrack) {
        playSome(now, sounds.crack, LEVEL.crack * level * (0.3 + 0.7 * proximity), 0.8);
        nextCrack = now + wait(CRACK_SECONDS, proximity);
      }
      if (now >= nextGroan) {
        playSome(now, sounds.groan, LEVEL.groan * level * (0.35 + 0.65 * proximity), 0.6);
        nextGroan = now + wait(GROAN_SECONDS, proximity);
      }
    },
  };
}
