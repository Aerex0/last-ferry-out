import { FILL, STEPS_PER_BAR, STEPS_PER_BEAT, STEP_SECONDS, chordNote } from './score.js';

const BAR_SECONDS = STEPS_PER_BAR * STEP_SECONDS;
const PHRASE_BARS = 8;
const LOWEST_BASS = 33;
const PAD_REACH = 52;
const TREMOLO_REACH = 74;
const PLUCK_REACH = 62;
const PLUCK_FIGURE = [0, 2, 3, 2, 4, 2, 3, 2, 5, 2, 3, 2, 4, 3, 2, 3];
const LEGATO = 0.96;
/** Pads swell slowly, so each chord is held until the next one has arrived. */
const PAD_OVERLAP = 0.9;

const bassNote = (pitchClass) => LOWEST_BASS + ((pitchClass - LOWEST_BASS + 120) % 12);
const accent = (position) => (position % STEPS_PER_BEAT === 0 ? 1 : 0.64);

/** What everybody plays on one sixteenth of a bar. `bar` is { layers, movement, chord, count }. */
export function createBand({ hit, note }) {
  const playPad = ({ layers, chord }, time) => {
    if (chord.length === 0) return;
    const seconds = chord.length * BAR_SECONDS + PAD_OVERLAP;
    note('pad', layers.pad, time, bassNote(chord.bass) + 12, 1, seconds);
    for (const index of [0, 1, 2]) note('pad', layers.pad, time, chordNote(chord, PAD_REACH, index), 0.8, seconds);
  };

  const playFigure = (instrument, layer, { movement, chord }, position, time) => {
    const index = movement.figure[position];
    if (index === null) return;
    note(instrument, layer, time, chordNote(chord, movement.reach, index), accent(position));
  };

  const playMelody = ({ layers, chord }, position, time) => {
    for (const { step, note: pitch, steps } of chord.melody) {
      if (step !== position) continue;
      const seconds = steps * STEP_SECONDS * LEGATO;
      note('horns', layers.melody, time, pitch, 1, seconds);
      note('tremolo', layers.drive, time, pitch + 12, 0.8, seconds);
    }
  };

  const playBass = ({ layers, movement, chord }, position, time) => {
    const root = bassNote(chord.bass);
    const stab = movement.stabs[position];
    if (movement.bass[position]) note('bass', layers.ostinato, time, root, movement.bass[position]);
    if (stab) for (const interval of [12, 19, 24]) note('stab', layers.drive, time, root + interval, stab);
  };

  const playDrums = (parts, layer, position, time) => {
    for (const { name, rhythm } of parts) if (rhythm[position]) hit(name, layer, time, rhythm[position]);
  };

  return {
    playQuietly(bar, position, time) {
      if (position === 0) playPad(bar, time);
      playFigure('bell', bar.layers.pad, bar, position, time);
    },

    playFully(bar, position, time) {
      const { layers, movement, chord, count } = bar;
      if (position === 0) {
        playPad(bar, time);
        note('tremolo', layers.drive, time, chordNote(chord, TREMOLO_REACH, 1), 1, BAR_SECONDS * LEGATO);
      }
      playFigure('strings', layers.ostinato, bar, position, time);
      playMelody(bar, position, time);
      playBass(bar, position, time);
      note('pluck', layers.drive, time, chordNote(chord, PLUCK_REACH, PLUCK_FIGURE[position]), accent(position));
      playDrums(movement.drums, layers.percussion, position, time);
      if (count % PHRASE_BARS === PHRASE_BARS - 1) playDrums(FILL, layers.percussion, position, time);
      else playDrums(movement.drive, layers.drive, position, time);
    },

    /** Marks the first beat of a new movement. */
    announce({ layers }, time) {
      hit('crash', layers.percussion, time, 1);
      hit('boom', layers.percussion, time, 0.8);
    },
  };
}
