import { formatClock, formatDistance } from './format.js';

export const recordFields = (run) => ({
  bestTime: formatClock(run.bestTime),
  bestDistance: `${formatDistance(run.bestDistance)} m`,
});

export const fillFields = (screen, values) => {
  for (const [field, text] of Object.entries(values)) {
    const node = screen.querySelector(`[data-field="${field}"]`);
    if (node) node.textContent = text;
  }
};
