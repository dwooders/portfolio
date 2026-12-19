// Copies images still hosted on the old Webflow CDN into public/images/
// and rewrites the content to point at the local copies.
// Run once before the Webflow site is shut down:  npm run localize-images
import { readdir, readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT_DIR = path.join(ROOT, 'public/images');
const PATTERN = /https:\/\/cdn\.prod\.website-files\.com\/[^\s"')]+\.(?:jpe?g|png|gif|webp|svg)/gi;

const files = [
  ...(await readdir(path.join(ROOT, 'src/content/work'))).filter((f) => f.endsWith('.md')).map((f) => path.join(ROOT, 'src/content/work', f)),
  ...(await readdir(path.join(ROOT, 'src/data'))).filter((f) => f.endsWith('.json')).map((f) => path.join(ROOT, 'src/data', f)),
];

await mkdir(OUT_DIR, { recursive: true });
const done = new Map();

async function localize(url) {
  if (done.has(url)) return done.get(url);
  // Webflow names files "<24-char id>_<name>.ext"; keep the readable part.
  const base = decodeURIComponent(url.split('/').pop()).replace(/^[0-9a-f]{24}_/, '').toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  const dest = path.join(OUT_DIR, base);
  try {
    await access(dest);
  } catch {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
    console.log('downloaded', base);
  }
  const local = `/images/${base}`;
  done.set(url, local);
  return local;
}

for (const file of files) {
  const text = await readFile(file, 'utf8');
  const urls = [...new Set(text.match(PATTERN) ?? [])];
  if (!urls.length) continue;
  let next = text;
  for (const url of urls) next = next.split(url).join(await localize(url));
  await writeFile(file, next);
  console.log('updated', path.relative(ROOT, file));
}
console.log(`${done.size} images localized.`);
