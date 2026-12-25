import { read, write } from 'three/examples/jsm/libs/ktx-parse.module.js';

/** A KTX2 texture without its finest mip level, which makes it half the size. */
export function halve(file) {
  const texture = read(file);
  texture.levels.shift();
  texture.levelCount -= 1;
  texture.pixelWidth /= 2;
  texture.pixelHeight /= 2;
  texture.globalData?.imageDescs.shift();
  return write(texture, { keepWriter: true });
}
