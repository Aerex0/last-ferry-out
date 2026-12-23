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
  cruiseSpeed: 64,
  boostSpeed: 72,
  gears: 7,
};

export const VIEW = {
  ahead: 420,
  behind: 60,
  chunkLength: 60,
};

export const laneCenter = (lane) => (lane - (ROAD.laneCount - 1) / 2) * ROAD.laneWidth;

export const RULES = {
  startWaveGap: 120,
  maxWaveGap: 155,
  wavePanicGap: 110,
  surgeGap: 100,
  surgeGain: 0.3,
  closeGap: 50,
  closeEasing: 0.9,
  waveSpeed: [60, 63],
  launchSeconds: 7,
  checkpointPush: 30,
  checkpointPace: [52, 58],
  startSlackSeconds: 10,
  difficultyLaps: 1.5,
  overtakeSpeed: 40,
  overtakeDepth: 16,
  slowMotionScale: 0.25,
  slowMotionSeconds: 1.5,
};

export const CHASE_CAMERA = {
  distance: [6.5, 8],
  height: 2.4,
  lookAhead: 4,
  lookHeight: 1.2,
  fov: [58, 72],
  fovKmh: [40, 220],
  boostPunch: 5,
  stiffness: { lateral: 12, height: 9, distance: 6, lookAt: 14, fov: 4, pull: 8 },
  shake: { position: [0.03, 0.12], degrees: [0.4, 1.5], decay: 8, frequency: 14 },
  tunnel: { halfWidth: 8.4, ceiling: 5.9 },
  street: { halfWidth: 15, ceiling: 40 },
};

export const HANDLING = {
  substep: 1 / 120,
  gravity: 20,
  edge: 6.6,
  chassis: { mass: 1450, halfExtents: [0.9, 0.4, 2.1], centreHeight: 0.4, boxLift: 0.3, angularDamping: 0.4 },
  suspension: {
    halfTrack: 0.86,
    frontAxle: -1.45,
    rearAxle: 1.42,
    stiffness: 45,
    restLength: 0.32,
    travel: 0.25,
    dampingRelaxation: 2.6,
    dampingCompression: 4.5,
    maxForce: 100000,
    rollInfluence: 0.12,
    visualTravel: 1.3,
  },
  grip: { front: 3.5, rear: 3.3, slideFront: 1.1, slideRear: 0.6, recovery: 5 },
  drive: { accel: 19, falloff: 3, boostAccel: 30, boostFalloff: 6, slideShare: 0.75, coast: 4, drag: 0.0012 },
  brakes: { decel: 38, frontShare: 0.6, handbrakeDecel: 5 },
  steering: {
    maxAngle: [0.55, 0.15],
    maxHeading: [0.5, 0.22],
    angleRate: 4,
    headingGain: 13,
    yawResponse: 14,
    deadzone: 0.1,
    edgeGain: 8,
  },
  laneAssist: { gain: 3.5, maxSpeed: 3, lookAhead: 0.14 },
  slide: { minSpeed: 18, angle: 0.5, lateralSpeed: 14, force: 26 },
  air: { force: 12, yawResponse: 4 },
  edgeScrub: { bounce: 0.15, perLateralSpeed: 0.008, max: 0.12, rubbing: 0.15 },
  boost: { drain: 1 / 3, minToStart: 0.08, cleanSpeed: 45, cleanFill: 0.07, slideFill: 0.25 },
  impact: {
    lightKeep: 0.9,
    heavyKeep: [0.62, 0.32],
    minSpeed: 9,
    lightDeflection: 1.5,
    heavyDeflection: [5, 9],
    spin: 1.4,
    grip: 0.15,
    stun: 0.4,
    boostLock: 1.5,
  },
  uprightAngle: 0.87,
  gearTops: [12, 21, 31, 41, 51, 61, 74],
  waterDrag: 0.6,
};

export const HITS = {
  grace: 1,
  rampLaunch: 7.5,
  fullBiteOverlap: 1.8,
  shove: { settle: 3, clearance: 0.4, forward: 1.2, spin: 2.2 },
  loose: { capacity: 40, life: 4.5, shrink: 0.4, forward: [0.85, 1.35], up: [1.5, 6.5], spread: 3, spin: 14 },
};
