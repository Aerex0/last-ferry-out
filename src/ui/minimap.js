import { ROAD, RULES } from '../config.js';
import { clamp } from '../core/math.js';
import { createElement } from './dom.js';

const SIZE = 200;
const CENTRE = SIZE / 2;
const RADIUS = 88;
const METRES_AHEAD = 300;
const METRES_BEHIND = 130;
const STEP = 12;
const SCALE = 0.42;
const LATERAL_SCALE = 1.7;
const REDRAW_INTERVAL = 1 / 31;
const WAVE_NEAREST = 16;
const WAVE_SHOWN_GAP = RULES.wavePanicGap * 1.3;
const TAU = Math.PI * 2;

export function createMinimap(track) {
  const element = createElement(`<canvas class="minimap" aria-label="Minimap"></canvas>`);
  const context = element.getContext('2d');
  const origin = { x: 0, y: 0, z: 0 };
  const world = { x: 0, y: 0, z: 0 };
  const point = { x: 0, y: 0 };
  let cos = 1;
  let sin = 0;
  let sinceDraw = REDRAW_INTERVAL;
  let pixels = 0;

  const resize = () => {
    const next = Math.round(element.clientWidth * Math.min(2, window.devicePixelRatio || 1));
    if (!next || next === pixels) return;
    pixels = next;
    element.width = element.height = pixels;
    context.setTransform(pixels / SIZE, 0, 0, pixels / SIZE, 0, 0);
  };

  const project = (s, x) => {
    track.toWorld(s, x, 0, world);
    const dx = world.x - origin.x;
    const dz = world.z - origin.z;
    point.x = CENTRE + (dx * cos - dz * sin) * SCALE;
    point.y = CENTRE - (-dx * sin - dz * cos) * SCALE;
    return point;
  };

  const drawBackdrop = () => {
    context.clearRect(0, 0, SIZE, SIZE);
    context.beginPath();
    context.arc(CENTRE, CENTRE, RADIUS, 0, TAU);
    context.fillStyle = 'rgba(8, 11, 15, 0.68)';
    context.fill();
  };

  const strokeRoute = (s, width, style) => {
    context.beginPath();
    for (let ahead = -METRES_BEHIND; ahead <= METRES_AHEAD; ahead += STEP) {
      const { x, y } = project(s + ahead, 0);
      context.lineTo(x, y);
    }
    context.lineWidth = width;
    context.strokeStyle = style;
    context.stroke();
  };

  const drawRoute = (s) => {
    context.lineJoin = 'round';
    const width = ROAD.halfWidth * 2 * SCALE * LATERAL_SCALE;
    strokeRoute(s, width + 4, 'rgba(255, 255, 255, 0.5)');
    strokeRoute(s, width, '#1c232c');
    context.setLineDash([5, 7]);
    strokeRoute(s, 1.5, 'rgba(255, 207, 31, 0.75)');
    context.setLineDash([]);
  };

  const drawBlips = (s, blips) => {
    for (const blip of blips) {
      const ahead = blip.s - s;
      if (!blip.active || ahead < -METRES_BEHIND || ahead > METRES_AHEAD) continue;
      const { x, y } = project(blip.s, blip.x * LATERAL_SCALE);
      const size = blip.heavy ? 8 : 5;
      context.fillStyle = blip.heavy ? '#ff5a2b' : '#ffffff';
      context.fillRect(x - size / 2, y - size / 2, size, size);
    }
  };

  const drawWave = (gap) => {
    if (gap > WAVE_SHOWN_GAP) return;
    const reach = clamp(gap / WAVE_SHOWN_GAP, 0, 1);
    const distance = WAVE_NEAREST + reach * (RADIUS - WAVE_NEAREST - 8);
    context.beginPath();
    context.arc(CENTRE, CENTRE, distance, Math.PI * 0.12, Math.PI * 0.88);
    context.arc(CENTRE, CENTRE, SIZE, Math.PI * 0.88, Math.PI * 0.12, true);
    context.fillStyle = 'rgba(255, 74, 30, 0.6)';
    context.fill();
    context.beginPath();
    context.arc(CENTRE, CENTRE, distance, Math.PI * 0.12, Math.PI * 0.88);
    context.lineWidth = 5;
    context.strokeStyle = '#ff7a2a';
    context.stroke();
  };

  const drawNeedle = (yaw) => {
    context.save();
    context.translate(CENTRE, CENTRE);
    context.rotate(-yaw);
    context.beginPath();
    context.moveTo(0, -24);
    context.lineTo(11, 12);
    context.lineTo(0, 5);
    context.lineTo(-11, 12);
    context.closePath();
    context.fillStyle = '#ffcf1f';
    context.fill();
    context.restore();
    context.beginPath();
    context.arc(CENTRE, CENTRE, 4, 0, TAU);
    context.fillStyle = '#10151b';
    context.fill();
  };

  const drawRim = () => {
    context.beginPath();
    context.arc(CENTRE, CENTRE, RADIUS, 0, TAU);
    context.lineWidth = 3;
    context.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    context.stroke();
    context.beginPath();
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * TAU;
      const inner = RADIUS + (i % 6 === 0 ? 3 : 6);
      context.moveTo(CENTRE + Math.cos(angle) * inner, CENTRE + Math.sin(angle) * inner);
      context.lineTo(CENTRE + Math.cos(angle) * (RADIUS + 10), CENTRE + Math.sin(angle) * (RADIUS + 10));
    }
    context.lineWidth = 2;
    context.stroke();
  };

  return {
    element,
    update(dt, view, run, blips) {
      sinceDraw += dt;
      if (sinceDraw < REDRAW_INTERVAL) return;
      sinceDraw = 0;
      resize();
      const routeYaw = track.yaw(view.s);
      cos = Math.cos(routeYaw);
      sin = Math.sin(routeYaw);
      track.toWorld(view.s, 0, 0, origin);

      drawBackdrop();
      context.save();
      context.beginPath();
      context.arc(CENTRE, CENTRE, RADIUS, 0, TAU);
      context.clip();
      drawRoute(view.s);
      drawBlips(view.s, blips);
      drawWave(run.wave.gap);
      context.restore();
      drawNeedle(view.yaw);
      drawRim();
    },
  };
}
