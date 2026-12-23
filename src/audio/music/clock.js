/** Steps are handed out this far ahead, so a tab throttled to one frame a second keeps playing. */
export const LOOKAHEAD = 1.2;

/** Turns irregular updates into an unbroken grid of steps, each played once at its exact time. */
export function createStepClock(stepSeconds, startsAt) {
  let step = 0;
  let due = startsAt;

  /** After a stall the missed steps are skipped, not played in a heap, and the beat stays where it was. */
  const skipMissed = (now) => {
    const missed = Math.max(0, Math.ceil((now - due) / stepSeconds));
    step += missed;
    due += missed * stepSeconds;
  };

  return {
    advance(now, play) {
      skipMissed(now);
      while (due < now + LOOKAHEAD) {
        play(step, due);
        step += 1;
        due += stepSeconds;
      }
    },
    /** First moment from `now` on that falls on a multiple of `steps`. */
    next(now, steps) {
      const elapsed = Math.max(0, (now - startsAt) / (steps * stepSeconds));
      return startsAt + Math.ceil(elapsed - 1e-6) * steps * stepSeconds;
    },
  };
}
