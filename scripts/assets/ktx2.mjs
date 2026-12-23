import { once } from 'node:events';
import { availableParallelism, freemem } from 'node:os';
import { Worker } from 'node:worker_threads';
import { createQueue } from './queue.mjs';

const MEMORY_PER_ENCODER = 900 * 2 ** 20;
const size = Math.max(1, Math.min(availableParallelism() - 2, Math.floor(freemem() / MEMORY_PER_ENCODER)));
const inQueue = createQueue(size);
const idle = [];
const encoders = [];

function createEncoder() {
  const worker = new Worker(new URL('encoder.mjs', import.meta.url));
  encoders.push(worker);
  return worker;
}

/**
 * Pixels to a KTX2 file with mipmaps, on another thread.
 * kind: 'colour' (sRGB), 'normal', 'data', or 'radiance' for linear floats.
 * precise: UASTC, five times larger than ETC1S and close to lossless.
 * flip: stores the bottom row first, so that v grows upwards as on three's own textures.
 */
export const encode = (image, options) =>
  inQueue(async () => {
    const worker = idle.pop() ?? createEncoder();
    const answer = once(worker, 'message');
    worker.postMessage({ image, options });
    const [{ bytes, error }] = await answer;
    idle.push(worker);
    if (error) throw error;
    return bytes;
  });

export const stopEncoders = () => Promise.all(encoders.map((worker) => worker.terminate()));
