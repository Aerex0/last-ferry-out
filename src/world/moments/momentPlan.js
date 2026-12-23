/**
 * Scripted one-offs. `at` is the lap position that starts the clock and `cues` drive dust, shake and sound:
 * { time, ahead, x, y, size, dust }, with `ahead` in metres past the trigger.
 */
export const MOMENTS = [
  {
    name: 'craneCollapse', at: 440,
    cues: [
      { time: 1.15, ahead: 246, x: -13, y: 30, size: 1.5, dust: 4 },
      { time: 2.25, ahead: 244, x: -14, y: 1, size: 4, dust: 9 },
      { time: 2.7, ahead: 250, x: 14, y: 1, size: 3, dust: 8 },
    ],
  },
  {
    name: 'skyscraperFall', at: 1235,
    cues: [
      { time: 0.6, ahead: 500, x: 70, y: 14, size: 4, dust: 8 },
      { time: 2.8, ahead: 500, x: 62, y: 20, size: 5, dust: 12 },
      { time: 5.2, ahead: 492, x: 34, y: 26, size: 9, dust: 16 },
      { time: 5.35, ahead: 490, x: -8, y: 28, size: 10, dust: 18 },
      { time: 5.5, ahead: 488, x: -50, y: 24, size: 10, dust: 18 },
    ],
  },
  { name: 'tunnelCaveIn', at: 2260, cues: [] },
  {
    name: 'billboardTopple', at: 3500,
    cues: [
      { time: 0.4, ahead: 222, x: 18, y: 1, size: 1, dust: 3 },
      { time: 2.35, ahead: 212, x: 18, y: 1, size: 4, dust: 12 },
    ],
  },
  {
    name: 'shipBow', at: 5850,
    cues: [
      { time: 0.3, ahead: 220, x: -30, y: 6, size: 3, dust: 6 },
      { time: 2.45, ahead: 206, x: 14, y: 1, size: 3, dust: 8 },
      { time: 3.05, ahead: 232, x: 15, y: 1, size: 3, dust: 8 },
    ],
  },
];
