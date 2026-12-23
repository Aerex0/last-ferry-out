const DEAD_ZONE = 0.12;
const BUTTON = { handbrake: 0, boost: 2, lookBack: 3, boostBumper: 5, brake: 6, throttle: 7, pause: 9 };

export const applyDeadZone = (value) =>
  Math.abs(value) < DEAD_ZONE ? 0 : (value - Math.sign(value) * DEAD_ZONE) / (1 - DEAD_ZONE);

/** Polls the first connected pad; state is reused between calls. */
export function createGamepad({ onPause, onConfirm }) {
  const state = { steer: 0, throttle: 0, brake: 0, handbrake: false, boost: false, lookBack: false };
  let pausing = false;
  let confirming = false;

  const firstPad = () => {
    const pads = navigator.getGamepads?.() ?? [];
    for (let i = 0; i < pads.length; i++) if (pads[i]?.connected) return pads[i];
    return null;
  };

  return {
    state,
    poll() {
      const pad = firstPad();
      const held = (button) => Boolean(pad?.buttons[button]?.pressed);
      state.steer = applyDeadZone(pad?.axes[0] ?? 0);
      state.throttle = pad?.buttons[BUTTON.throttle]?.value ?? 0;
      state.brake = pad?.buttons[BUTTON.brake]?.value ?? 0;
      state.handbrake = held(BUTTON.handbrake);
      state.boost = held(BUTTON.boost) || held(BUTTON.boostBumper);
      state.lookBack = held(BUTTON.lookBack);
      if (held(BUTTON.pause) && !pausing) onPause();
      if (held(BUTTON.handbrake) && !confirming) onConfirm();
      pausing = held(BUTTON.pause);
      confirming = held(BUTTON.handbrake);
    },
  };
}
