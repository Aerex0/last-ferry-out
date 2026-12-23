import { VIEW } from '../config.js';

export const SLOT_COUNT = Math.ceil((VIEW.ahead + VIEW.behind) / VIEW.chunkLength) + 1;

export const slotOf = (index) => ((index % SLOT_COUNT) + SLOT_COUNT) % SLOT_COUNT;

export const lastChunk = (s) => Math.floor((s + VIEW.ahead) / VIEW.chunkLength);

/** Counted back from the last chunk: rounding both ends on their own can ask for more chunks than there are slots. */
export const firstChunk = (s) => lastChunk(s) - SLOT_COUNT + 1;

/** Nearest visible chunk that no slot holds yet, or null. `held` maps slot to chunk index. */
export function nextMissingChunk(held, s) {
  const current = Math.floor(s / VIEW.chunkLength);
  const first = firstChunk(s);
  const last = lastChunk(s);
  for (let offset = 0; current + offset <= last || current - offset >= first; offset++) {
    const ahead = current + offset;
    if (ahead <= last && held[slotOf(ahead)] !== ahead) return ahead;
    const behind = current - offset;
    if (behind >= first && held[slotOf(behind)] !== behind) return behind;
  }
  return null;
}
