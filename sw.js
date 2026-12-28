// Bump VERSION whenever the app changes, together with APP_VERSION in js/app.js: the number after
// 'golden-generation-v' must equal APP_VERSION, or installs fail on purpose.
const PREFIX = 'golden-generation-v';
const VERSION = 'golden-generation-v10';
// Every file the app needs offline. Add any new file here (test/offline.test.js checks).
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './css/game.css',
  './js/achievements.js',
  './js/alltime.js',
  './js/app.js',
  './js/career.js',
  './js/career-app.js',
  './js/career-record.js',
  './js/career-save.js',
  './js/pl-squads.js',
  './data/pl.json',
  './js/draft.js',
  './js/history.js',
  './js/labels.js',
  './js/match.js',
  './js/rng.js',
  './js/save.js',
  './js/share.js',
  './js/squads.js',
  './js/stats.js',
  './js/team.js',
  './js/tournament.js',
  './data/squads.json',
  './fonts/archivo-latin-wdth-normal.woff2',
  './fonts/archivo-latin-ext-wdth-normal.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];
const APP_VERSION = VERSION.slice(PREFIX.length);

// Fetch every file fresh and store it under its plain address.
// - cache: 'reload' skips the phone's own web cache.
// - ?v=<VERSION> makes each address new to GitHub Pages' CDN, which can otherwise serve the
//   previous version's files for a few minutes after a deploy.
// - Check js/app.js really is this version before trusting the set.
async function fill(attempt) {
  const cache = await caches.open(VERSION);
  await Promise.all(CORE.map(async (url) => {
    const res = await fetch(new Request(`${url}?v=${VERSION}&try=${attempt}`, { cache: 'reload' }));
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    await cache.put(url, res);
  }));
  const marker = await (await cache.match('./js/app.js')).text();
  if (!marker.includes(`APP_VERSION = '${APP_VERSION}'`)) throw new Error('not this version yet');
}

// A failed install can leave an iPhone refusing to retry the same sw.js, so try four times.
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 3000 * attempt));
      try { return await fill(attempt); } catch { await caches.delete(VERSION); }
    }
    throw new Error('could not fetch this version\'s files; will retry on the next update check');
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    // Only our own old copies: other apps on the same web address keep theirs.
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Another app on the same web address can clear every copy, so the page asks us to check.
async function repair() {
  const cache = await caches.open(VERSION);
  const have = await Promise.all(CORE.map((url) => cache.match(url)));
  if (have.every(Boolean)) return;
  // If a newer version is out, this fails and its own install takes over.
  await fill('repair').catch(() => {});
}

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
  if (e.data === 'repair') e.waitUntil(repair());
});

// Our own files come from the offline copy; everything else (including the update check) from the network.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.searchParams.has('check')) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try {
      return await fetch(e.request);
    } catch (err) {
      const page = e.request.mode === 'navigate' && await cache.match('./index.html');
      if (page) return page;
      throw err;
    }
  })());
});
