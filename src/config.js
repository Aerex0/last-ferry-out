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
