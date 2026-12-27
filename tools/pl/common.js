// Shared by the Premier League data tools: the club seasons, and a polite,
// cached download of Wikipedia pages into raw/ (not committed).

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

export const root = new URL('../..', import.meta.url).pathname;
export const cache = `${root}raw/wiki`;
export const FIRST = 1992;
export const LAST = 2025;
export const AGENT = 'GoldenGeneration/0.1 (hobby game data build)';

export const label = (y) => (y === 1999 ? '1999–2000' : `${y}–${String(y + 1).slice(2)}`);

export function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** GET with a cache file. Returns the body, or null for a missing page. */
export function get(url, file) {
  const path = `${cache}/${file}`;
  if (existsSync(path)) return readFileSync(path, 'utf8') || null;
  mkdirSync(cache, { recursive: true });
  for (let attempt = 1; attempt <= 8; attempt++) {
    const out = execFileSync('curl', ['-sSL', '--max-time', '60', '-A', AGENT, '-w', '\n%{http_code}', url], { encoding: 'utf8', maxBuffer: 3e7 });
    const cut = out.lastIndexOf('\n');
    const status = Number(out.slice(cut + 1));
    if (status === 200 || status === 404) {
      const body = status === 200 ? out.slice(0, cut) : '';
      writeFileSync(path, body);
      sleep(400);
      return body || null;
    }
    sleep(Math.min(60, 5 * attempt) * 1000);
  }
  throw new Error(`Gave up on ${url}`);
}

export const wikiUrl = (title) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
export const slug = (s) => s.replace(/[^\p{L}\p{N}]+/gu, '_');
