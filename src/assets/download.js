const ATTEMPTS = 3;
const PAUSE = 700;

/** Every file that these entries of the manifest name, once each: { url, bytes, small }. */
export function listFiles(entries) {
  const files = entries.flatMap(Object.values).filter((value) => value.url);
  return [...new Map(files.map((file) => [file.url, file])).values()];
}

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Fetches a file of `bytes` length, reporting every received chunk as `onBytes(count)`. Tries again before it gives up. */
export async function download(url, bytes, onBytes, signal) {
  for (let attempt = 1; ; attempt++) {
    let received = 0;
    try {
      return await fetchFile(url, bytes, (count) => {
        received += count;
        onBytes(count);
      }, signal);
    } catch (error) {
      onBytes(-received);
      if (attempt === ATTEMPTS || signal?.aborted) throw new Error(`Could not load ${url}: ${error.message}`, { cause: error });
      await pause(attempt * PAUSE);
    }
  }
}

async function fetchFile(url, bytes, onBytes, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`the server answered ${response.status}`);
  const file = new Uint8Array(bytes);
  const reader = response.body.getReader();
  let received = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    if (received + part.value.length > bytes) throw new Error(`it is longer than ${bytes} bytes`);
    file.set(part.value, received);
    received += part.value.length;
    onBytes(part.value.length);
  }
  if (received < bytes) throw new Error(`it ended after ${received} of ${bytes} bytes`);
  return file.buffer;
}
