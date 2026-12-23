import { createDragSteering } from './drag.js';
import { createGamepad } from './gamepad.js';
import { SIGNALS, sendSignal } from './signals.js';
import { createTilt } from './tilt.js';

const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  throttle: ['ArrowUp', 'KeyW'],
  brake: ['ArrowDown', 'KeyS'],
  handbrake: ['Space'],
  boost: ['ShiftLeft', 'ShiftRight'],
  lookBack: ['KeyC'],
};
const GAME_KEYS = new Set(Object.values(KEYS).flat());
const SMOOTHING_SECONDS = 0.08;
const BUTTONS = [
  ['handbrake', 'drift'],
  ['boost', 'boost'],
];

export const moveTowards = (current, target, step) =>
  current < target ? Math.min(target, current + step) : Math.max(target, current - step);

const createTouchButton = (parent, action, label, held) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.tabIndex = -1;
  button.className = `touch-button ${label}`;
  button.textContent = label;
  const release = () => held.delete(action);
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    held.add(action);
  });
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  parent.append(button);
  return button;
};

export function createInput(element) {
  const pressed = new Set();
  const held = new Set();
  const drag = createDragSteering();
  const tilt = createTilt();
  const gamepad = createGamepad({
    onPause: () => sendSignal(SIGNALS.pause),
    onConfirm: () => sendSignal(SIGNALS.confirm),
  });
  const keyboard = { steer: 0, throttle: 0, brake: 0 };
  let touch = window.matchMedia('(pointer: coarse)').matches;

  const useTouch = () => {
    touch = true;
    document.documentElement.classList.add('touch');
  };
  if (touch) useTouch();

  const controls = document.createElement('div');
  controls.className = 'touch-controls';
  for (const [action, label] of BUTTONS) drag.track(createTouchButton(controls, action, label, held));
  drag.track(element);
  element.after(controls);

  const releaseAll = () => {
    pressed.clear();
    held.clear();
    drag.release();
  };

  window.addEventListener('keydown', (event) => {
    if (!GAME_KEYS.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
    pressed.add(event.code);
    if (!event.target.closest?.('button, input')) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => pressed.delete(event.code));
  window.addEventListener('blur', releaseAll);
  window.addEventListener('pointerdown', (event) => event.pointerType === 'touch' && useTouch());
  window.addEventListener(SIGNALS.steeringRequest, async ({ detail }) => {
    if (detail === 'tilt') await tilt.enable();
    else tilt.disable();
    sendSignal(SIGNALS.steeringChange, tilt.enabled ? 'tilt' : 'drag');
  });

  const isDown = (action) => KEYS[action].some((code) => pressed.has(code)) || held.has(action);

  const smooth = (key, target, dt) => {
    keyboard[key] = moveTowards(keyboard[key], target, dt / SMOOTHING_SECONDS);
    return keyboard[key];
  };

  return {
    steer: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    boost: false,
    lookBack: false,
    update(dt) {
      gamepad.poll();
      const pad = gamepad.state;
      const keys = Number(isDown('right')) - Number(isDown('left'));
      const braking = isDown('brake');
      const keySteer = smooth('steer', keys, dt);
      const keyThrottle = smooth('throttle', Number(isDown('throttle') || (touch && !braking && !pad.brake)), dt);
      const keyBrake = smooth('brake', Number(braking), dt);
      const analogSteer = pad.steer || (tilt.steer ?? drag.steer);
      this.steer = keys || keySteer ? keySteer : analogSteer;
      this.throttle = Math.max(keyThrottle, pad.throttle);
      this.brake = Math.max(keyBrake, pad.brake);
      this.handbrake = isDown('handbrake') || pad.handbrake;
      this.boost = isDown('boost') || pad.boost;
      this.lookBack = isDown('lookBack') || pad.lookBack;
    },
  };
}
