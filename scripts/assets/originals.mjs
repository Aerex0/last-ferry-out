import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createQueue } from './queue.mjs';
import { readZipEntry } from './zip.mjs';

const LOCK_FILE = fileURLToPath(new URL('originals.json', import.meta.url));
const CACHE = process.env.ASSET_CACHE ?? join(tmpdir(), 'asset-originals');
const HEADERS = { 'User-Agent': 'asset-fetcher/1.0' };
const ATTEMPTS = 3;

// Node gives every address 250 ms to answer, which is too short for some of these hosts.
setDefaultAutoSelectFamilyAttemptTimeout(8000);
const inQueue = createQueue(4);

const readLock = () => (existsSync(LOCK_FILE) ? JSON.parse(readFileSync(LOCK_FILE, 'utf8')) : {});
let lock = readLock();
const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest('hex');
const cachePath = (key) => join(CACHE, key.replaceAll('/', '~'));

async function requestBytes(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(110_000) });
      if (!response.ok) throw new Error(`${response.status} for ${url}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === ATTEMPTS) throw new Error(`Could not download ${url}`, { cause: error });
      await sleep(2000 * attempt);
    }
  }
}

const listings = new Map();
/** Answer of a library's catalogue, asked for once. */
export const requestJson = (url) => {
  if (!listings.has(url)) listings.set(url, requestBytes(url).then((bytes) => JSON.parse(bytes)));
  return listings.get(url);
};

/** Where each library keeps a file, plus whatever it publishes to check the download against. */
const LIBRARIES = {
  async polyhaven([asset, resolution, ...file]) {
    const files = await requestJson(`https://api.polyhaven.com/files/${asset}`);
    const [name] = file;
    const model = files.gltf?.[resolution]?.gltf;
    const found = {
      gltf: model,
      hdr: files.hdri?.[resolution]?.hdr,
      ...Object.fromEntries(Object.entries(model?.include ?? {})),
    }[file.join('/')] ?? files[name]?.[resolution]?.jpg;
    if (!found) throw new Error(`Poly Haven has no ${name} for ${asset} at ${resolution}`);
    return { url: found.url, bytes: found.size, md5: found.md5 };
  },
  async ambientcg([asset, resolution]) {
    const { foundAssets } = await requestJson(`https://ambientcg.com/api/v2/full_json?include=downloadData&id=${asset}`);
    const zips = foundAssets[0].downloadFolders.default.downloadFiletypeCategories.zip.downloads;
    const zip = zips.find(({ attribute }) => attribute === `${resolution}-JPG`);
    return { url: zip.downloadLink, bytes: Number(zip.size) };
  },
  async pbrpx(path) {
    return { url: `https://asset.pbrpx.com/${path.join('/')}` };
  },
};

/** Remembers what was downloaded, so that a rebuild refuses originals that changed. */
function rememberChecksum(key, entry) {
  lock = Object.fromEntries(Object.entries({ ...readLock(), [key]: entry }).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(LOCK_FILE, `${JSON.stringify(lock, null, 2)}\n`);
}

async function download(key) {
  const [library, ...path] = key.split('/');
  const known = lock[key] ?? (await LIBRARIES[library](path));
  const bytes = await requestBytes(known.url);
  if (known.bytes && bytes.length !== known.bytes) throw new Error(`${key}: ${bytes.length} bytes instead of ${known.bytes}`);
  if (known.md5 && hash('md5', bytes) !== known.md5) throw new Error(`${key}: MD5 does not match`);
  if (known.sha256 && hash('sha256', bytes) !== known.sha256) throw new Error(`${key}: SHA-256 does not match`);
  await mkdir(CACHE, { recursive: true });
  await writeFile(`${cachePath(key)}.part`, bytes);
  await rename(`${cachePath(key)}.part`, cachePath(key));
  rememberChecksum(key, { url: known.url, bytes: bytes.length, sha256: hash('sha256', bytes) });
}

const downloads = new Map();

/** Bytes of an original, downloaded and checked first when it is not cached. `entry` picks a file of a zip by its ending. */
export async function readOriginal(key, entry) {
  if (!existsSync(cachePath(key))) {
    if (!downloads.has(key)) downloads.set(key, inQueue(() => download(key)));
    await downloads.get(key);
  }
  const bytes = await readFile(cachePath(key));
  if (hash('sha256', bytes) !== lock[key]?.sha256) throw new Error(`${key} is damaged or unknown: delete ${cachePath(key)}`);
  return entry ? readZipEntry(bytes, entry) : bytes;
}
