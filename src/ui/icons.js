const PATHS = {
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>',
  skywalk: '<path d="M4 22V4M20 22V4M2 9h20M2 14h20M7 9v5M12 9v5M17 9v5"/>',
  waterfront:
    '<path d="M2 16c2.500-3 5-3 7.500 0s5 3 7.500 0 3-2 5-1M2 21c2.500-3 5-3 7.500 0s5 3 7.500 0 3-2 5-1M13 12V3l6 7z"/>',
  ferry: '<path d="M3 14h18l-3 6H6zM6 14V9h12v5M10 9V4h4v5M2 22c3-2 5 2 8 0s5 2 8 0 3 0 4 0"/>',
};

export const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${PATHS[name]}</svg>`;
