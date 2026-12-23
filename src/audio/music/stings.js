import { STEP_SECONDS, chordNote, parseChord } from './score.js';

const HOME = parseChord('E');
const BELL_REACH = 69;
const HORN_REACH = 57;
const WARNING_NOTE = 88;

/** Short musical answers to the big moments of a run, played over or instead of the score. */
export function createStings({ hit, note }, destination) {
  const ringBells = (chord, time, indices, spacing) =>
    indices.forEach((index, i) => note('bell', destination, time + i * spacing, chordNote(chord, BELL_REACH, index), 0.9));
  const holdHorns = (chord, time, seconds) => {
    for (const index of [0, 1, 2, 3]) note('horns', destination, time, chordNote(chord, HORN_REACH, index), 0.5, seconds);
  };

  return {
    checkpoint(time, chord) {
      hit('crash', destination, time, 0.4);
      holdHorns(chord, time, 1.1);
      ringBells(chord, time, [0, 2, 3, 5], STEP_SECONDS);
    },
    /** One of the last seconds on the clock; urgency grows from 0 to 1. */
    countDown(time, urgency) {
      hit('clack', destination, time, 1.6 + 1.2 * urgency);
      note('bell', destination, time, WARNING_NOTE, 1 + urgency);
      if (urgency > 0.5) note('bell', destination, time + 0.5, WARNING_NOTE, urgency);
    },
    escaped(time) {
      hit('crash', destination, time, 0.8);
      hit('boom', destination, time, 0.7);
      note('braam', destination, time, 40, 0.4);
      holdHorns(HOME, time, 2.6);
      ringBells(HOME, time, [0, 2, 3, 4, 5, 6], 2 * STEP_SECONDS);
    },
    caught(time) {
      hit('boom', destination, time, 1.3);
      note('braam', destination, time, 34, 1.2);
      hit('fall', destination, time + 0.12, 0.9);
    },
    timeout(time) {
      hit('fall', destination, time, 0.8);
      note('braam', destination, time, 40, 0.6);
    },
  };
}
