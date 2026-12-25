export const ROAD = {
  laneCount: 4,
  laneWidth: 3.6,
  halfWidth: 7.6,
  sidewalkOuter: 12,
  buildingLine: 16,
  tunnelWall: 9.2,
};

export const CAR = {
  length: 4.6,
  width: 2.05,
  height: 1.15,
  wheelRadius: 0.35,
  cruiseSpeed: 69.5,
  boostSpeed: 83.5,
  gears: 7,
};

export const VIEW = {
  ahead: 420,
  behind: 60,
  chunkLength: 60,
};

export const laneCenter = (lane) => (lane - (ROAD.laneCount - 1) / 2) * ROAD.laneWidth;

export const RULES = {
  startWaveGap: 150,
  maxWaveGap: 170,
  wavePanicGap: 120,
  /** The collapse catches up to about this far behind the car, and in a surge to about `gap` metres. */
  calmGap: 94,
  /** Lap positions between which the collapse surges, the same in every run. */
  surges: [
    { from: 1060, to: 1660, gap: 36 },
    { from: 2280, to: 2760, gap: 33 },
    { from: 4420, to: 4880, gap: 34 },
    { from: 5650, to: 6270, gap: 36 },
  ],
  catchUpGain: 0.4,
  /** Close behind the car the collapse slows down, from the first gap to the second. */
  closeGap: [70, 45],
  closeEasing: 0.88,
  /** Rises fast at first and levels off; always below the car's cruising speed, so clean driving escapes. */
  waveSpeed: [51, 66],
  /** Faster than the car cruises, slower than it boosts. */
  topWaveSpeed: 79,
  /** In m/s²: the collapse builds up speed slowly and loses it quickly, but never leaps. */
  waveAcceleration: 10,
  waveBraking: 40,
  launchSeconds: 23,
  /** Seconds in which the collapse does not surge and is slower by `restSlowdown` m/s. */
  crashRest: 3,
  checkpointRest: 3,
  restSlowdown: 8,
  checkpointPace: [57, 64],
  startSlackSeconds: 14,
  difficultyLaps: 1.5,
  overtakeSpeed: 40,
  overtakeDepth: 16,
  slowMotionScale: 0.25,
  slowMotionSeconds: 1.5,
};

/** Metres, degrees and seconds; pairs run from standing still to top speed. */
export const CHASE_CAMERA = {
  distance: [5.9, 6.2],
  height: 1.5,
  lookAhead: 14,
  lookHeight: 2.5,
  fov: [49, 54],
  fovKmh: [40, 250],
  boostFov: 3,
  stiffness: { sideways: 9, lookSideways: 15, height: 9, distance: 5, fov: 3, roll: 7, wall: 8 },
  /** How far the car runs away from or into the camera, and how far it swings wide, per m/s² felt. */
  inertia: { away: 0.055, closer: 0.024, swing: 0.028, limit: 30 },
  roll: { perSideways: 0.035, max: 1.3 },
  crash: { surge: 7, side: 2 },
  rumble: { metres: 0.005, degrees: 0.07, hertz: [15, 29] },
  jolt: { metres: 0.055, degrees: 0.6, hertz: [9, 12], fade: 9 },
  tunnel: { halfWidth: 8.4, ceiling: 5.9 },
  street: { halfWidth: 15, ceiling: 40 },
};

export const HANDLING = {
  substep: 1 / 120,
  gravity: 9.81,
  edge: 6.6,
  chassis: { mass: 1450, halfExtents: [0.9, 0.4, 2.1], centreHeight: 0.4, boxLift: 0.3, angularDamping: 0.4 },
  suspension: {
    halfTrack: 0.86,
    frontAxle: -1.45,
    rearAxle: 1.42,
    stiffness: 36,
    restLength: 0.32,
    travel: 0.25,
    bumpStop: { from: 0.05, stiffening: 12, damping: 60 },
    dampingRelaxation: 3.4,
    dampingCompression: 2.4,
    maxForce: 100000,
    rollInfluence: 0.25,
    visualTravel: 1.3,
    visualLean: 1.7,
  },
  /** waves and ridges: [metres long, metres high]; ridges are the odd heaved slab or patched trench. */
  road: { waves: [[33, 0.016], [8.3, 0.006], [2.7, 0.0024]], ridge: { spacing: 52, length: 4.5, height: 0.05 }, fullEffectSpeed: 14 },
  grip: { front: 3.8, rear: 3.6, slideFront: 1.1, slideRear: 0.6, hardInput: 0.6, recovery: 4 },
  drive: { accel: 11, falloff: 4, boostAccel: 15, boostFalloff: 6, slideShare: 0.75, coast: 2.2, drag: 0.0009 },
  shift: { seconds: 0.13, power: 0.1 },
  brakes: { decel: 25, frontShare: 0.62, handbrakeDecel: 5 },
  steering: {
    maxAngle: [0.55, 0.15],
    maxHeading: 0.32,
    lateralSpeed: 8.8,
    angleRate: 4,
    headingGain: 14,
    yawResponse: 17,
    deadzone: 0.1,
    flick: 0.45,
  },
  laneAssist: { gain: 6, maxSpeed: 6, braking: 17, lookAhead: 0.16 },
  slide: { minSpeed: 18, angle: 0.42, lateralSpeed: 12, force: 24 },
  air: { force: 6, yawResponse: 3 },
  edgeScrub: { bounce: 0.15, perLateralSpeed: 0.008, max: 0.12, rubbing: 0.15 },
  boost: { drain: 1 / 4, minToStart: 0.08, cleanSpeed: 45, cleanFill: 0.07, slideFill: 0.25 },
  impact: {
    lightKeep: 0.93,
    heavyKeep: [0.75, 0.46],
    minSpeed: 9,
    lightDeflection: 1,
    heavyDeflection: [4, 8],
    spin: 1.1,
    hop: { light: 0.5, heavy: 1.1 },
    tip: { light: 0.35, heavy: 1.3 },
    grip: 0.15,
    stun: 0.4,
    boostLock: 1.5,
  },
  uprightAngle: 0.87,
  gearTops: [17, 28, 39, 50, 61, 73, 90],
  waterDrag: 0.35,
};

export const HITS = {
  grace: 1,
  ramp: { slope: 0.08, fastest: 5.5 },
  fullBiteOverlap: 1.8,
  /** Wrecks slide on until friction stops them; a tonne of obstacle moves less than a light one. */
  shove: { friction: 7, clearance: 0.4, apart: 3, spin: 2.4, spinFade: 1.6 },
  loose: { capacity: 40, life: 4.5, shrink: 0.4, forward: [0.85, 1.3], up: [2, 9], spread: 3, spin: 26, lightMass: 20 },
};
