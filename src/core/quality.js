/** Detail is given up before resolution: only the two lowest rungs render below full HD. */
const RUNGS = [
  {
    level: 'low',
    maxPixels: 960 * 540,
    shadowMapSize: 1024,
    reflectionSize: 0,
    particleScale: 0.4,
    bloom: false,
    sceneryDensity: 0.6,
  },
  {
    level: 'low',
    maxPixels: 1280 * 720,
    shadowMapSize: 1024,
    reflectionSize: 0,
    particleScale: 0.5,
    bloom: true,
    sceneryDensity: 0.6,
  },
  {
    level: 'medium',
    maxPixels: 1920 * 1080,
    shadowMapSize: 1024,
    reflectionSize: 256,
    particleScale: 0.5,
    bloom: true,
    sceneryDensity: 0.6,
  },
  {
    level: 'medium',
    maxPixels: 1920 * 1080,
    shadowMapSize: 2048,
    reflectionSize: 256,
    particleScale: 0.75,
    bloom: true,
    sceneryDensity: 0.85,
  },
  {
    level: 'high',
    maxPixels: 2560 * 1440,
    shadowMapSize: 2048,
    reflectionSize: 512,
    particleScale: 1,
    bloom: true,
    sceneryDensity: 1,
  },
];
export const QUALITY_MODES = ['auto', 'low', 'medium', 'high'];
const MANUAL_RUNG = { low: 1, medium: 3, high: 4 };
const STORAGE_KEY = 'last-ferry-out.quality';
const DEFAULT_RUNG = 3;
const MAX_DEVICE_RATIO = 2;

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

const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software/i;
const WEAK_GPU = /intel.*\bu?hd\b/i;
const STRONG_GPU = /nvidia|geforce|radeon rx|apple m\d/i;

/**
 * Boot-time rung from the graphics chip; an unknown one starts in the middle. The number of processor cores is no help:
 * Brave makes it up, differently in each session.
 */
export function guessRung({ gpu = '', maxTextureSize = 16384, mobile = false } = {}) {
  if (SOFTWARE_GPU.test(gpu)) return 0;
  if (maxTextureSize < 8192 || WEAK_GPU.test(gpu)) return 1;
  if (mobile) return 2;
  return STRONG_GPU.test(gpu) ? 4 : DEFAULT_RUNG;
}

function probeDevice(renderer) {
  const gl = renderer.getContext?.();
  if (!gl) return {};
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    gpu: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '',
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    mobile: globalThis.matchMedia?.('(pointer: coarse)').matches,
  };
}

export function loadMode() {
  try {
    const stored = globalThis.localStorage.getItem(STORAGE_KEY);
    return QUALITY_MODES.includes(stored) ? stored : 'auto';
  } catch {
    return 'auto';
  }
}

function saveMode(mode) {
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Storage is unavailable or full: the choice lasts for this session only.
  }
}

/**
 * Pure decision logic: feed frame durations, get the rung to render at. It aims for 60 frames per second and never gives
 * up detail for more; a screen that shows fewer, one every `refresh` seconds, is no reason to give any up either.
 */
export function createGovernor(rungCount, startRung, refresh = 0) {
  const slowFrame = Math.max(SLOW_FRAME, refresh * 1.11);
  const fastFrame = Math.max(FAST_FRAME, refresh * 1.03);
  const failures = new Array(rungCount).fill(0);
  let rung = startRung;
  let smoothed = fastFrame;
  let slow = 0;
  let calm = 0;
  let ignore = WARM_UP;

  const moveTo = (next) => {
    rung = next;
    smoothed = fastFrame;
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
      slow = smoothed > slowFrame ? slow + elapsed * (smoothed / slowFrame) ** 2 : 0;
      calm = smoothed < fastFrame ? calm + elapsed : 0;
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

/** Seconds between two pictures of this screen. Short gaps count, because long ones are frames that came late. */
export async function measureRefresh(nextFrame = () => new Promise(requestAnimationFrame), count = 40) {
  const gaps = [];
  for (let last = await nextFrame(); gaps.length < count;) {
    const time = await nextFrame();
    gaps.push(time - last);
    last = time;
  }
  return gaps.sort((a, b) => a - b)[Math.floor(count / 5)] / 1000;
}

export function pixelRatioFor(maxPixels, width, height, deviceRatio) {
  return Math.min(deviceRatio, MAX_DEVICE_RATIO, Math.sqrt(maxPixels / (width * height)));
}

export function createQuality({ renderer, events }) {
  const bootRung = guessRung(probeDevice(renderer));
  let mode = loadMode();
  let refresh = 0;
  let governor = createGovernor(RUNGS.length, bootRung);
  let rung = MANUAL_RUNG[mode] ?? bootRung;

  const settings = {
    get pixelRatio() {
      return pixelRatioFor(RUNGS[rung].maxPixels, window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    },
  };
  const apply = () => {
    const { level, maxPixels, ...values } = RUNGS[rung];
    Object.assign(settings, values);
  };
  const moveTo = (next) => {
    if (next === rung) return;
    rung = next;
    apply();
    events.emit('quality', { settings });
  };
  apply();
  renderer.shadowMap.enabled = true;

  events.on('qualityMode', ({ mode: next }) => {
    if (!QUALITY_MODES.includes(next)) return;
    mode = next;
    saveMode(mode);
    governor = createGovernor(RUNGS.length, bootRung, refresh);
    moveTo(MANUAL_RUNG[mode] ?? bootRung);
  });

  return {
    settings,
    get level() {
      return RUNGS[rung].level;
    },
    get mode() {
      return mode;
    },
    setRefresh(seconds) {
      refresh = seconds;
      governor = createGovernor(RUNGS.length, rung, refresh);
    },
    update(elapsedSeconds) {
      if (mode === 'auto') moveTo(governor.update(elapsedSeconds));
    },
  };
}
