import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { halve } from './halve.mjs';

export const ASSETS = fileURLToPath(new URL('../../assets/', import.meta.url));

export async function writeAsset(url, bytes) {
  const path = join(ASSETS, url);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
  return { url, bytes: bytes.length };
}

/** A texture with mip levels and, for medium and low quality, the same at half the size under small/. */
export async function writeTexture(url, file) {
  const { bytes } = await writeAsset(url, file);
  const small = await writeAsset(`small/${url}`, halve(file));
  return { url, bytes, small: small.bytes };
}
