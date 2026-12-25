const LOADED_FIRST = 'downtown';

/**
 * Runs the work that a zone's photos bring. The first zone is loaded before the world is built, so its jobs run at once;
 * later ones wait for 'zoneAssets' and then take one frame each, because uploading them all together would stall driving.
 */
export function createArrivals(events) {
  const waiting = new Map();
  const queue = [];

  events.on('zoneAssets', ({ zone }) => {
    queue.push(...(waiting.get(zone) ?? []));
    waiting.delete(zone);
  });

  return {
    when(zone, job) {
      if (zone === LOADED_FIRST) job();
      else waiting.set(zone, [...(waiting.get(zone) ?? []), job]);
    },
    runNext() {
      queue.shift()?.();
    },
  };
}
