import { clamp, damp } from '../core/math.js';

const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  throttle: ['ArrowUp', 'KeyW'],
  brake: ['ArrowDown', 'KeyS'],
  boost: ['Space', 'ShiftLeft', 'ShiftRight'],
  drift: ['KeyX', 'KeyJ'],
  lookBack: ['KeyC'],
};
const GAME_KEYS = new Set(Object.values(KEYS).flat());

const STEER_IN_RATE = 9;
const STEER_OUT_RATE = 14;
const DRAG_RANGE = 70;

const createTouchButton = (parent, action, held) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.tabIndex = -1;
  button.className = `touch-button ${action}`;
  button.textContent = action;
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
};

export function createInput(element) {
  const pressed = new Set();
  const held = new Set();
  const drag = { pointer: null, startX: 0, steer: 0 };
  let touch = window.matchMedia('(pointer: coarse)').matches;

  const useTouch = () => {
    touch = true;
    document.documentElement.classList.add('touch');
  };
  if (touch) useTouch();

  const controls = document.createElement('div');
  controls.className = 'touch-controls';
  createTouchButton(controls, 'drift', held);
  createTouchButton(controls, 'boost', held);
  element.after(controls);

  const releaseAll = () => {
    pressed.clear();
    held.clear();
    drag.pointer = null;
    drag.steer = 0;
  };

  window.addEventListener('keydown', (event) => {
    if (!GAME_KEYS.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
    pressed.add(event.code);
    if (!event.target.closest?.('button')) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => pressed.delete(event.code));
  window.addEventListener('blur', releaseAll);

  window.addEventListener('pointerdown', (event) => event.pointerType === 'touch' && useTouch());
  element.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || drag.pointer !== null) return;
    drag.pointer = event.pointerId;
    drag.startX = event.clientX;
  });
  element.addEventListener('pointermove', (event) => {
    if (event.pointerId === drag.pointer) drag.steer = clamp((event.clientX - drag.startX) / DRAG_RANGE, -1, 1);
  });
  const endDrag = (event) => {
    if (event.pointerId !== drag.pointer) return;
    drag.pointer = null;
    drag.steer = 0;
  };
  element.addEventListener('pointerup', endDrag);
  element.addEventListener('pointercancel', endDrag);

  const isDown = (action) => KEYS[action].some((code) => pressed.has(code)) || held.has(action);

  return {
    steer: 0,
    throttle: 0,
    brake: 0,
    drift: false,
    boost: false,
    lookBack: false,
    update(dt) {
      const keys = Number(isDown('right')) - Number(isDown('left'));
      const target = keys || drag.steer;
      const rate = Math.abs(target) > Math.abs(this.steer) ? STEER_IN_RATE : STEER_OUT_RATE;
      this.steer = damp(this.steer, target, rate, dt);
      this.brake = Number(isDown('brake'));
      this.throttle = Number(isDown('throttle') || (touch && !this.brake));
      this.drift = isDown('drift');
      this.boost = isDown('boost');
      this.lookBack = isDown('lookBack');
    },
  };
}
