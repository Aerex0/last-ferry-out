const KEY = 'last-ferry-out.records';

export function loadRecords() {
  const records = { bestTime: null, bestDistance: 0 };
  try {
    const stored = JSON.parse(globalThis.localStorage.getItem(KEY));
    if (Number.isFinite(stored?.bestTime)) records.bestTime = stored.bestTime;
    if (Number.isFinite(stored?.bestDistance)) records.bestDistance = stored.bestDistance;
  } catch {
    // Storage is unavailable or corrupt: play without saved records.
  }
  return records;
}

export function saveRecords({ bestTime, bestDistance }) {
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify({ bestTime, bestDistance }));
  } catch {
    // Storage is unavailable or full: records last for this session only.
  }
}
