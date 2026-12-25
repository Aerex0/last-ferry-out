import { FINISH_LINE } from '../world/route.js';

const KEY = 'last-ferry-out.records';

/** Records only count for the route on which they were driven. */
export function loadRecords() {
  const records = { bestTime: null, bestDistance: 0 };
  try {
    const stored = JSON.parse(globalThis.localStorage.getItem(KEY));
    if (stored?.route !== FINISH_LINE) return records;
    if (Number.isFinite(stored.bestTime)) records.bestTime = stored.bestTime;
    if (Number.isFinite(stored.bestDistance)) records.bestDistance = stored.bestDistance;
  } catch {
    // Storage is unavailable or corrupt: play without saved records.
  }
  return records;
}

export function saveRecords({ bestTime, bestDistance }) {
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify({ route: FINISH_LINE, bestTime, bestDistance }));
  } catch {
    // Storage is unavailable or full: records last for this session only.
  }
}
