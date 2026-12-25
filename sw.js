const CACHE = 'tamagotchi-shell-v5'
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/'
const modules = [
  'main', 'state', 'storage', 'scene', 'pet', 'modelLoader', 'actions', 'personality',
  'progression', 'shop', 'accessories', 'minigame', 'audio', 'particles', 'ui', 'personal',
]
const local = [
  './index.html', './styles.css', './manifest.json', './assets/icon.svg',
  ...modules.map(name => './src/' + name + '.js'),
  ...['animal_cat', 'animal_fox', 'rabbit', 'animal_owl'].map(name => './assets/models/' + name + '.glb'),
]
const external = [
  'build/three.module.js', 'examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/loaders/DRACOLoader.js', 'examples/jsm/libs/meshopt_decoder.module.js',
  'examples/jsm/utils/BufferGeometryUtils.js',
  'examples/jsm/controls/OrbitControls.js',
].map(path => CDN + path)

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const requests = [...local, ...external].map(path =>
      new Request(new URL(path, self.registration.scope), { cache: 'reload' }),
    )
    await cache.addAll(requests)
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('tamagotchi-shell-') && key !== CACHE) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match('./index.html')))
  } else if (url.href.startsWith(self.registration.scope) || url.href.startsWith(CDN)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE)
      const existing = await cache.match(request)
      if (existing) return existing
      const response = await fetch(request)
      if (response.ok && url.href.startsWith(CDN)) await cache.put(request, response.clone())
      return response
    })())
  }
})
