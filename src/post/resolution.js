/** The most pixels supersampling may draw: one and a half times full HD each way. */
const MAX_SUPERSAMPLED = 2880 * 1620;

/**
 * Pixel sizes of the picture the passes work on and of the canvas that shows it. The canvas never has more pixels than
 * the screen; a picture smaller than the screen is left to the browser to scale.
 */
export function pictureSize(width, height, { pixelRatio, supersampling, deviceRatio }) {
  const room = Math.sqrt(MAX_SUPERSAMPLED / (width * height)) / pixelRatio;
  const ratio = pixelRatio * Math.max(1, Math.min(supersampling, room));
  const canvasRatio = Math.min(ratio, deviceRatio);
  const scale = (value, by) => Math.max(1, Math.round(value * by));
  return {
    width: scale(width, ratio),
    height: scale(height, ratio),
    canvasWidth: scale(width, canvasRatio),
    canvasHeight: scale(height, canvasRatio),
  };
}
