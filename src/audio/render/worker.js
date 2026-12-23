import { createRandom } from '../../core/math.js';
import { SOUNDS } from './catalog.js';
import { setSampleRate } from './dsp.js';

/** Renders one group of sounds, handing over each as soon as it is done. */
self.onmessage = ({ data: { group, sampleRate } }) => {
  setSampleRate(sampleRate);
  let seed = 1;
  for (const [name, renderers] of Object.entries(SOUNDS[group])) {
    const takes = renderers.map((render) => render(createRandom(seed++)));
    const memory = takes.flat().map((data) => data.buffer);
    self.postMessage({ name, takes }, memory);
  }
  self.postMessage({ done: true });
  self.close();
};
