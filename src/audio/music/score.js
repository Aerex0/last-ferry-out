const TEMPO = 138;
export const STEPS_PER_BEAT = 4;
export const STEPS_PER_BAR = 16;
export const STEP_SECONDS = 60 / TEMPO / STEPS_PER_BEAT;
export const FINAL_STRETCH = 0.85;

const SCALE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACCIDENTAL = { '#': 1, b: -1 };
const VELOCITY = { X: 1, x: 0.68, o: 0.38 };

const pitchClass = (name) => (SCALE[name[0]] + (ACCIDENTAL[name[1]] ?? 0) + 12) % 12;

/** 'F#m/A' -> { bass: 9, tones: [6, 9, 1] } */
export function parseChord(text) {
  const [, name, minor, slash] = /^([A-G][#b]?)(m?)(?:\/([A-G][#b]?))?$/.exec(text);
  const root = pitchClass(name);
  return { bass: slash ? pitchClass(slash) : root, tones: [root, (root + (minor ? 3 : 4)) % 12, (root + 7) % 12] };
}

/** 'D4:3 E4:1' -> notes with their start and length in steps. */
export function parseMelody(text) {
  let step = 0;
  return text.split(' ').map((item) => {
    const [, name, octave, beats] = /^([A-G][#b]?)(\d):(\d)$/.exec(item);
    const note = { step, note: 12 * (Number(octave) + 1) + SCALE[name[0]] + (ACCIDENTAL[name[1]] ?? 0) };
    note.steps = Number(beats) * STEPS_PER_BEAT;
    step += note.steps;
    return note;
  });
}

const parseRhythm = (text) => [...text].map((mark) => VELOCITY[mark] ?? 0);
/** Figures index chord tones upwards from the lowest one in reach; a dot rests. */
const parseFigure = (text) => text.split(' ').map((mark) => (mark === '.' ? null : Number(mark)));

const parseDrums = (parts) => Object.entries(parts).map(([name, text]) => ({ name, rhythm: parseRhythm(text) }));

/** Bars that keep the chord of the bar before get length 0; the one that starts it counts them all. */
const chordLengths = (names) =>
  names.map((name, i) => {
    if (name === names[i - 1]) return 0;
    let end = i;
    while (names[end + 1] === name) end++;
    return end - i + 1;
  });

function movement({ chords, melody, figure, reach = 57, loopFrom = 0, bass = '', stabs = '', drums = {}, drive = {} }) {
  const names = chords.split(' ');
  const lengths = chordLengths(names);
  const tunes = melody?.split(' | ').map(parseMelody) ?? [];
  return {
    bars: names.map((name, i) => ({ ...parseChord(name), length: lengths[i], melody: tunes[i] ?? [] })),
    loopFrom,
    reach,
    figure: parseFigure(figure),
    bass: parseRhythm(bass),
    stabs: parseRhythm(stabs),
    drums: parseDrums(drums),
    drive: parseDrums(drive),
  };
}

const BELLS = '0 . . . 2 . . . 3 . . . 1 . . .';

/** One movement per zone, the finale for the last stretch, and three quiet ones for the menus. */
export const MOVEMENTS = {
  downtown: movement({
    chords: 'Dm Dm Bb Bb Gm Gm A A Dm Dm C C Bb Bb Gm A',
    melody:
      'A3:2 D4:2 | F4:3 E4:1 | D4:4 | F4:2 D4:2 | G4:3 A4:1 | Bb4:2 A4:1 G4:1 | A4:4 | C#4:2 E4:2 | ' +
      'D5:2 A4:2 | F4:2 G4:1 A4:1 | G4:3 E4:1 | C4:2 E4:1 G4:1 | F4:3 G4:1 | A4:2 Bb4:2 | G4:2 Bb4:2 | A4:2 C#5:2',
    figure: '0 0 2 0 3 0 2 0 0 0 2 0 4 3 2 1',
    bass: 'X...x...X...x.x.',
    drums: { taiko: 'X.....x.x.....x.', clack: '....x.......x..o', tick: 'x.o.x.o.x.o.x.oo' },
    drive: { tom: 'x..x..x.x..x..x.', snare: '....X.......X...' },
    stabs: 'X.....x.....x...',
  }),
  tunnel: movement({
    chords: 'Dm Dm Eb Eb Dm Dm Bbm Bbm Gm Gm Eb Eb Dm Dm A A',
    melody:
      'D4:4 | D4:4 | Eb4:4 | Eb4:4 | D4:4 | F4:4 | Db4:4 | Db4:2 F4:2 | ' +
      'D4:4 | Bb3:4 | Eb4:4 | G4:4 | F4:4 | D4:4 | E4:4 | C#4:4',
    reach: 50,
    figure: '0 . . 0 . . 1 . 0 . . 0 . 2 1 .',
    bass: 'X.....X.......x.',
    drums: { taiko: 'X.........x.....', clack: '......x.......x.', snare: '........X.......', tick: 'o.o.o.o.o.o.o.oo' },
    drive: { tom: 'x.x...x.x.x..xx.', anvil: '........x.......' },
    stabs: 'X.......x.....x.',
  }),
  boulevard: movement({
    chords: 'Bb C Dm Dm Bb C F A Gm Bb F C Gm Bb A A',
    melody:
      'F4:2 Bb4:2 | C5:3 Bb4:1 | A4:4 | D5:3 C5:1 | Bb4:2 D5:2 | E5:3 D5:1 | C5:2 A4:2 | C#5:4 | ' +
      'D5:3 Bb4:1 | F5:2 D5:2 | C5:3 A4:1 | G4:2 C5:2 | Bb4:3 A4:1 | Bb4:2 D5:2 | E5:4 | C#5:2 E5:2',
    figure: '0 1 2 3 2 1 2 3 4 3 2 1 2 3 2 1',
    bass: 'X.x.x.x.X.x.x.xx',
    drums: { taiko: 'X..x..x.X..x..x.', snare: '....X.......X...', tick: 'xoxoxoxoxoxoxoxo' },
    drive: { tom: 'x.xxx.xxx.xxx.xx', clack: '..x...x...x...x.' },
    stabs: 'X.....X.....X...',
  }),
  harbor: movement({
    chords: 'Em Em C C Am Am B B Em D C G Am C B B',
    melody:
      'E5:3 D5:1 | B4:2 E5:2 | G5:3 E5:1 | C5:2 E5:2 | A4:2 C5:2 | E5:3 D5:1 | D#5:2 F#5:2 | B4:4 | ' +
      'G5:3 F#5:1 | A5:2 F#5:2 | G5:3 E5:1 | D5:4 | C5:2 E5:2 | G5:3 E5:1 | F#5:4 | D#5:2 F#5:2',
    figure: '0 0 3 0 0 2 0 0 3 0 0 4 0 3 2 1',
    bass: 'X.xxX.xxX.xxX.xx',
    drums: { taiko: 'X..X..X.X..X..X.', snare: '....X.......X.xo', tick: 'xoxoxoxoxoxoxoxo' },
    drive: { tom: 'xoxxxoxxxoxxxoxx', anvil: 'x...............' },
    stabs: 'X.....X.....X...',
  }),
  finale: movement({
    chords: 'Em F D/F# G E/G# Am F#/A# B Em/B B Em/B B',
    melody:
      'B4:2 E5:2 | C5:2 F5:2 | D5:2 F#5:2 | D5:2 G5:2 | E5:2 G#5:2 | E5:2 A5:2 | F#5:2 A#5:2 | F#5:2 B5:2 | ' +
      'G5:2 E5:2 | F#5:4 | G5:2 B5:2 | A5:2 F#5:2',
    loopFrom: 8,
    figure: '0 3 0 2 0 3 0 4 0 3 0 2 0 4 3 2',
    bass: 'XxxxXxxxXxxxXxxx',
    drums: { taiko: 'X.X.X.X.X.X.X.XX', snare: 'o.o.X.o.o.o.X.xx', tick: 'xoxoxoxoxoxoxoxo' },
    drive: { tom: 'XxxxXxxxXxxxXxxx', anvil: 'X.......X.......' },
    stabs: 'X..X..X.X..X..X.',
  }),
  title: movement({ chords: 'Dm Dm Bb Bb Gm Gm A A', figure: BELLS, reach: 69 }),
  escaped: movement({ chords: 'E E C#m C#m A A B B', figure: BELLS, reach: 69 }),
  lost: movement({ chords: 'Em Em C C Am Am B B', figure: BELLS, reach: 69 }),
};

/** Drums that lead out of every eighth bar. */
export const FILL = parseDrums({ tom: '........x.x.xxXX', snare: '..........x.xxXX' });

/** Notes of a chord from `reach` upwards: 0 is the lowest chord tone at or above it. */
export function chordNote({ tones }, reach, index) {
  const offsets = tones.map((tone) => (tone - reach + 120) % 12).sort((a, b) => a - b);
  return reach + offsets[index % 3] + 12 * Math.floor(index / 3);
}
