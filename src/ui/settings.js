const KEY = 'last-ferry-out.audio';
export const VOLUME_CHANNELS = ['engine', 'effects', 'music'];

export function loadSettings() {
  const settings = { engine: 0.8, effects: 0.8, music: 0.6, muted: false };
  try {
    const stored = JSON.parse(globalThis.localStorage.getItem(KEY));
    for (const channel of VOLUME_CHANNELS) {
      if (Number.isFinite(stored?.[channel])) settings[channel] = Math.min(1, Math.max(0, stored[channel]));
    }
    if (typeof stored?.muted === 'boolean') settings.muted = stored.muted;
  } catch {
    // Storage is unavailable or corrupt: start from the defaults.
  }
  return settings;
}

export function saveSettings(settings) {
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage is unavailable or full: settings last for this session only.
  }
}
