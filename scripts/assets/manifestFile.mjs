import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as current from '../../src/assets/manifest.js';

const FILE = fileURLToPath(new URL('../../src/assets/manifest.js', import.meta.url));
const HEADER = '// Written by scripts/build-assets.sh. Colours are linear, lengths are metres, urls are relative to assets/.\n';

const isFlat = (value) => typeof value !== 'object' || (Array.isArray(value) ? value.every(isFlat) : 'url' in value);

function print(value, indent = '') {
  if (typeof value === 'string') return `'${value}'`;
  if (typeof value !== 'object') return String(value);
  const inner = `${indent}  `;
  if (Array.isArray(value)) return `[${value.map((item) => print(item, inner)).join(', ')}]`;
  const pairs = Object.entries(value).map(([key, item]) => `${key}: ${print(item, inner)}`);
  return isFlat(value) ? `{ ${pairs.join(', ')} }` : `{\n${pairs.map((pair) => `${inner}${pair},\n`).join('')}${indent}}`;
}

/** Replaces the entries that were just built, keeps the others and drops what the catalogue no longer lists. */
export async function updateManifest(built, groups) {
  const sections = Object.entries(groups).map(([group, { recipes }]) => {
    const known = { ...current[group], ...built[group] };
    const entries = Object.keys(recipes).filter((name) => known[name]).map((name) => [name, known[name]]);
    return `\nexport const ${group} = ${print(Object.fromEntries(entries))};\n`;
  });
  await writeFile(FILE, HEADER + sections.join(''));
}
