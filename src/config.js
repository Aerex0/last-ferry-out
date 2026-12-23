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
  cruiseSpeed: 78,
  boostSpeed: 98,
  gears: 7,
};

export const RULES = {
  maxCrashes: 3,
  startTimer: 45,
  startWaveGap: 160,
  wavePanicGap: 120,
};

export const VIEW = {
  ahead: 420,
  behind: 60,
  chunkLength: 60,
};

export const laneCenter = (lane) => (lane - (ROAD.laneCount - 1) / 2) * ROAD.laneWidth;
