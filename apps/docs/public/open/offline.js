const scope = new URL(self.registration.scope);
const base = new URL('../', scope);
const cacheName = `holochart-open-${scope.pathname}-v1`;

function immutable(url) {
  const file = url.pathname.slice(base.pathname.length);
  return (
    (file.startsWith('assets/') || /^open\/(?:text|arrow)\.worker-/.test(file)) &&
    /[.-][\w-]{8,}(?:\.lean)?\.(?:js|css|otf|woff2?|wasm)$/.test(file)
  );
}

function asset(url) {
  if (url.origin !== scope.origin || url.search || !url.pathname.startsWith(base.pathname))
    return false;
  const file = url.pathname.slice(base.pathname.length);
  return (
    immutable(url) ||
    file === 'vp-icons.css' ||
    file === 'hashmap.json' ||
    file === 'logo.svg' ||
    file === 'open/duckdb-browser-mvp.worker.js' ||
    file === 'open-data-assets/duckdb-mvp.wasm-gzip' ||
    /^open-data-assets\/v[\d.]+\/wasm_mvp\/parquet\.duckdb_extension\.wasm$/.test(file)
  );
}

const openCache = () => caches.open(cacheName).catch(() => undefined);

async function cacheResponse(cache, request, response) {
  if (cache && response.status === 200 && response.url === request.url) {
    try {
      await cache.put(request, response.clone());
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function fetchAsset(event, url) {
  const { request } = event;
  const cache = await openCache();
  const saved = await cache?.match(request);
  if (saved && immutable(url)) return saved;
  try {
    const response = await fetch(request);
    event.waitUntil(cacheResponse(cache, request, response));
    return response;
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
}

async function fetchPage(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const cache = await openCache();
    const saved = await cache?.match(scope.href);
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  // Open Data's explicit file URL requests always use both options.
  if (request.credentials === 'omit' && request.referrerPolicy === 'no-referrer') return;
  const url = new URL(request.url);
  if (url.href === scope.href && request.mode === 'navigate') {
    event.respondWith(fetchPage(request));
  } else if (asset(url)) {
    event.respondWith(fetchAsset(event, url));
  }
});

async function savePage(urls) {
  const cache = await openCache();
  if (!cache) return;
  const requests = [...new Set(urls)]
    .filter((url) => typeof url === 'string' && url.startsWith(`${scope.origin}/`))
    .map((url) => new URL(url))
    .filter(asset)
    .map((url) => new Request(url, { cache: 'force-cache' }));
  await Promise.all(
    requests.map(async (request) => {
      if (await cache.match(request)) return;
      const response = await fetch(request);
      if (!(await cacheResponse(cache, request, response))) {
        throw new Error('Could not save Open Data for offline use.');
      }
    }),
  );
  const request = new Request(scope.href, { cache: 'no-cache' });
  const response = await fetch(request);
  const html = await response.clone().text();
  const saved = new Set(requests.map(({ url }) => url));
  let foundStartupAsset = false;
  // A deploy between the first navigation and this fetch may have changed the entry chunks.
  for (const [, reference] of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
    const url = new URL(reference, scope);
    if (!asset(url) || !immutable(url)) continue;
    foundStartupAsset = true;
    if (!saved.has(url.href) && !(await cache.match(url.href))) return;
  }
  if (foundStartupAsset) await cacheResponse(cache, request, response);
}

self.addEventListener('message', (event) => {
  const source = event.source?.url;
  if (typeof source !== 'string' || event.data?.type !== 'save-open-page') return;
  const client = new URL(source);
  if (client.origin !== scope.origin || client.pathname !== scope.pathname || client.search) return;
  if (Array.isArray(event.data.urls))
    event.waitUntil(savePage(event.data.urls).catch(() => undefined));
});
