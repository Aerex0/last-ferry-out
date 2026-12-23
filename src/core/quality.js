const RUNGS = [
  {
    level: 'low',
    maxPixels: 854 * 480,
    shadowMapSize: 1024,
    reflectionSize: 0,
    particleScale: 0.4,
    bloom: false,
    sceneryDensity: 0.6,
  },
  {
    level: 'low',
    maxPixels: 960 * 540,
    shadowMapSize: 1024,
    reflectionSize: 0,
    particleScale: 0.5,
    bloom: true,
    sceneryDensity: 0.7,
  },
  {
    level: 'medium',
    maxPixels: 1024 * 576,
    shadowMapSize: 1024,
    reflectionSize: 256,
    particleScale: 0.75,
    bloom: true,
    sceneryDensity: 0.85,
  },
  {
    level: 'medium',
    maxPixels: 1280 * 720,
    shadowMapSize: 1024,
    reflectionSize: 256,
    particleScale: 0.75,
    bloom: true,
    sceneryDensity: 0.85,
  },
  {
    level: 'high',
    maxPixels: 1920 * 1080,
    shadowMapSize: 2048,
    reflectionSize: 512,
    particleScale: 1,
    bloom: true,
    sceneryDensity: 1,
  },
];
const START_RUNG = 3;
const MAX_DEVICE_RATIO = 1.5;

const SLOW_FRAME = 0.0185;
const FAST_FRAME = 0.0172;
const HIDDEN_GAP = 0.25;
const WARM_UP = 4;
const SETTLE = 1.5;
const SLOW_LIMIT = 2;
const CALM_LIMIT = 10;
const CALM_BACKOFF = 4;
const MAX_FAILURES = 2;
const SMOOTHING = 0.08;

/** Pure decision logic: feed frame durations, get the rung to render at. */
export function createGovernor(rungCount, startRung) {
  const failures = new Array(rungCount).fill(0);
  let rung = startRung;
  let smoothed = FAST_FRAME;
  let slow = 0;
  let calm = 0;
  let ignore = WARM_UP;

  const moveTo = (next) => {
    rung = next;
    smoothed = FAST_FRAME;
    slow = 0;
    calm = 0;
    ignore = SETTLE;
  };

  const canClimb = () => {
    const next = rung + 1;
    if (next >= rungCount || failures[next] >= MAX_FAILURES) return false;
    return calm >= CALM_LIMIT * CALM_BACKOFF ** failures[next];
  };

  return {
    update(elapsed) {
      if (!(elapsed > 0) || elapsed > HIDDEN_GAP) {
        slow = 0;
        calm = 0;
        return rung;
      }
      if (ignore > 0) {
        ignore -= elapsed;
        return rung;
      }
      smoothed += (elapsed - smoothed) * SMOOTHING;
      slow = smoothed > SLOW_FRAME ? slow + elapsed : 0;
      calm = smoothed < FAST_FRAME ? calm + elapsed : 0;
      if (slow >= SLOW_LIMIT && rung > 0) {
        failures[rung]++;
        moveTo(rung - 1);
      } else if (canClimb()) {
        moveTo(rung + 1);
      }
      return rung;
    },
  };
}

export function pixelRatioFor(maxPixels, width, height, deviceRatio) {
  return Math.min(deviceRatio, MAX_DEVICE_RATIO, Math.sqrt(maxPixels / (width * height)));
}

export function createQuality({ renderer, events }) {
  const governor = createGovernor(RUNGS.length, START_RUNG);
  let rung = START_RUNG;

  const settings = {
    get pixelRatio() {
      return pixelRatioFor(RUNGS[rung].maxPixels, window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    },
  };
  const apply = () => {
    const { level, maxPixels, ...values } = RUNGS[rung];
    Object.assign(settings, values);
  };
  apply();
  renderer.shadowMap.enabled = true;

  return {
    settings,
    get level() {
      return RUNGS[rung].level;
    },
    update(elapsedSeconds) {
      const next = governor.update(elapsedSeconds);
      if (next === rung) return;
      rung = next;
      apply();
      events.emit('quality', { settings });
    },
  };
}
