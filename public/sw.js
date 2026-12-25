const VERSION = 'v72'
// Same as src/lib/asset-host.ts.
const CHINA_ASSET_HOST = 'https://sow-assets.01mvp.cn'
const SHELL_CACHE = `oneworld-shell-${VERSION}`
const STATIC_CACHE = `oneworld-static-${VERSION}`
const WORLD_CACHE = `oneworld-worlds-${VERSION}`
// Pages have their own shelf, so that the many files of one world never push them out.
const PAGE_CACHE = `oneworld-pages-${VERSION}`
const SHELL = [
  '/offline',
  '/site.webmanifest',
  '/favicon-32x32.png',
  '/android-chrome-192x192.png',
]
const WORLD_ASSET = /\.(?:glb|gltf|bin|dat|hdr|bcif|pdb|nii|nii\.gz|wasm)(?:$|\?)/i
const MAX_STATIC_ENTRIES = 80
const MAX_WORLD_ENTRIES = 18
const MAX_PAGE_ENTRIES = 40
// From mainland China a page can take many seconds to arrive. After this wait, a page
// seen in the last week opens from storage while the fresh one is stored for next time.
const PAGE_WAIT_MS = 1200
const PAGE_KEEP_MS = 7 * 24 * 3600 * 1000
const KEPT_AGAIN_MS = 60 * 1000
const MAX_CACHEABLE_WORLD_BYTES = 10 * 1024 * 1024
const MUTABLE_STATIC_PREFIXES = ['/assets/posters/', '/vendor/']
// Explicit user-requested removals. Do not replay previously cached world pages offline.
function isRemovedWorldResource(pathname) {
  return /^\/(?:(?:en|zh)\/)?(?:explore\/)?(?:collision-threshold|osmosis-membrane)\/?$/.test(pathname)
    || /^\/assets\/worlds\/(?:collision-threshold|osmosis-membrane)\//.test(pathname)
    || /^\/assets\/posters\/(?:desktop\/|mobile\/|orb\/|social\/|thumb\/)?(?:collision-threshold|osmosis-membrane)\.(?:webp|jpg)$/.test(pathname)
}

async function purgeRemovedWorldResources() {
  for (const name of await caches.keys()) {
    if (!name.startsWith('oneworld-')) continue
    const cache = await caches.open(name)
    for (const request of await cache.keys()) {
      if (isRemovedWorldResource(new URL(request.url).pathname)) await cache.delete(request)
    }
  }
}

/**
 * '/' sends Chinese readers on to '/zh'. A forwarded answer may not open a page, so it is
 * kept as a plain one, under the address it came from.
 */
async function keepHome(cache) {
  const home = await fetch('/')
  if (!home.ok) throw new Error('No home page to keep')
  await cache.put(new URL(home.url).pathname, home.redirected ? new Response(home.body, { headers: home.headers }) : home)
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then(async (cache) => { await cache.addAll(SHELL); await keepHome(cache) }))
})

self.addEventListener('activate', (event) => {
  const current = new Set([SHELL_CACHE, STATIC_CACHE, WORLD_CACHE, PAGE_CACHE])
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('oneworld-') && !current.has(key)).map((key) => caches.delete(key)))),
  )
  event.waitUntil(self.clients.claim())
  event.waitUntil(purgeRemovedWorldResources())
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})

async function trimCache(cacheName, maximumEntries) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  if (keys.length <= maximumEntries) return
  await Promise.all(keys.slice(0, keys.length - maximumEntries).map((key) => cache.delete(key)))
}

async function persistResponse(cacheName, request, response, maximumEntries) {
  if (/(?:private|no-store|no-cache)/i.test(response.headers.get('cache-control') || '')) return
  try {
    const cache = await caches.open(cacheName)
    await cache.put(request, response)
    await trimCache(cacheName, maximumEntries)
  } catch {
    // Storage is optional. A quota/permission failure must never discard HTTP 200.
  }
}

function cacheInBackground(cacheName, request, response, limit, waitUntil) {
  const work = persistResponse(cacheName, request, response.clone(), limit)
  if (waitUntil) waitUntil(work)
  return waitUntil ? Promise.resolve() : work
}

/** Addresses just opened from storage: asked for again within a minute, they come from the network. */
const openedFromStorage = new Map()

async function storedPage(request) {
  // Reloading always means "give me the current page".
  if (request.cache === 'reload' || request.cache === 'no-cache' || request.cache === 'no-store') return undefined
  if (Date.now() - (openedFromStorage.get(request.url) || 0) < KEPT_AGAIN_MS) return undefined
  try {
    const page = await (await caches.open(PAGE_CACHE)).match(request)
    const age = Date.now() - Date.parse(page?.headers.get('date') || '')
    return age < PAGE_KEEP_MS ? page : undefined
  } catch { return undefined }
}

async function navigationResponse(request, waitUntil) {
  const network = fetch(request).then(async (response) => {
    if (response.ok) await cacheInBackground(PAGE_CACHE, request, response, MAX_PAGE_ENTRIES, waitUntil)
    return response
  })
  const settled = network.catch(() => undefined)
  if (waitUntil) waitUntil(settled)
  const stored = await storedPage(request)
  if (stored) {
    const soon = await Promise.race([settled, new Promise((done) => setTimeout(done, PAGE_WAIT_MS))])
    if (soon && soon.status < 500) return soon
    openedFromStorage.set(request.url, Date.now())
    return stored
  }
  try {
    return await network
  } catch {
    return (await caches.match(request))
      || (await caches.match('/offline'))
      || Response.error()
  }
}

async function staticResponse(request, waitUntil) {
  let cached
  try { cached = await caches.match(request) } catch { /* Network still works without storage. */ }
  const network = fetch(request).then(async response => {
    if (response.ok) await cacheInBackground(STATIC_CACHE, request, response, MAX_STATIC_ENTRIES, waitUntil)
    return response
  }).catch(() => undefined)
  if (waitUntil) waitUntil(network.then(() => undefined))
  return cached || (await network) || Response.error()
}

async function mutableStaticResponse(request, waitUntil) {
  try {
    const response = await fetch(request)
    if (response.ok) await cacheInBackground(STATIC_CACHE, request, response, MAX_STATIC_ENTRIES, waitUntil)
    return response
  } catch {
    try { return (await caches.match(request)) || Response.error() } catch { return Response.error() }
  }
}

async function worldAssetResponse(request, waitUntil) {
  try {
    const cached = await caches.match(request)
    if (cached) return cached
  } catch { /* Storage is optional. */ }
  try {
    const response = await fetch(request)
    const declaredBytes = Number(response.headers.get('content-length') || 0)
    const saveData = request.headers.get('save-data') === 'on'
    // Without a declared bound, serve the resource without caching it.
    if (response.ok && !saveData && declaredBytes > 0 && declaredBytes <= MAX_CACHEABLE_WORLD_BYTES) {
      await cacheInBackground(WORLD_CACHE, request, response, MAX_WORLD_ENTRIES, waitUntil)
    }
    return response
  } catch { return Response.error() }
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  const ours = url.origin === self.location.origin
    || (url.origin === CHINA_ASSET_HOST && url.pathname.startsWith('/assets/'))
  if (!ours || url.pathname.startsWith('/api/')) return
  if (isRemovedWorldResource(url.pathname)) {
    event.respondWith(Promise.resolve(new Response('This theme is no longer available. / 此主题已下线。', {
      status: 410,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    })))
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(navigationResponse(request, event.waitUntil.bind(event)))
    return
  }

  if (WORLD_ASSET.test(url.pathname)) {
    event.respondWith(worldAssetResponse(request, event.waitUntil.bind(event)))
    return
  }

  if (MUTABLE_STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(mutableStaticResponse(request, event.waitUntil.bind(event)))
    return
  }

  if (['style', 'script', 'image', 'font', 'manifest', 'worker'].includes(request.destination)) {
    event.respondWith(staticResponse(request, event.waitUntil.bind(event)))
  }
})
