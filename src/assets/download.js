/** Every file that these entries of the manifest name, once each: { url, bytes }. */
export function listFiles(entries) {
  const files = entries.flatMap(Object.values).filter((value) => value.url);
  return [...new Map(files.map((file) => [file.url, file])).values()];
}

/** Fetches one file, reporting every received chunk as `onBytes(count)`. */
export async function download(url, onBytes) {
  let response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new Error(`Could not reach ${url}`, { cause: error });
  }
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`);
  const chunks = [];
  for await (const chunk of readChunks(response.body)) {
    chunks.push(chunk);
    onBytes(chunk.length);
  }
  return new Blob(chunks).arrayBuffer();
}

async function* readChunks(body) {
  const reader = body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) yield part.value;
}
