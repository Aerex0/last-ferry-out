/** Window events that carry requests between the input devices and the menus. */
export const SIGNALS = {
  pause: 'game:pause',
  confirm: 'game:confirm',
  steeringRequest: 'game:steering-request',
  steeringChange: 'game:steering-change',
};

export const sendSignal = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
