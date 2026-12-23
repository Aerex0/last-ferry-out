import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ASSETS = fileURLToPath(new URL('../../assets/', import.meta.url));

export async function writeAsset(url, bytes) {
  const path = join(ASSETS, url);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
  return { url, bytes: bytes.length };
}
