const cacheName = 'tonaal-app-v8'
const files = [
  './src/tonality.js',
  './src/harmonics.js','./src/microphone.js',
  './src/importer.js','./src/media.js','./src/model.js','./src/rmvpe.js','./src/portable.js',
  './src/analysis-worker.js','./vendor/ort.wasm.bundle.min.mjs',
  './','./index.html','./style.css','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png',
  './src/app.js','./src/icons.js','./src/audio.js','./src/capture.js','./src/chart.js','./src/example.js','./src/exercise.js','./src/store.js','./src/pitch.js'
]
self.addEventListener('install', e => {
  e.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files.map(path => new Request(path,{cache:'reload'})))))
})
self.addEventListener('activate', e => {
  e.waitUntil((async()=>{
    for (const key of await caches.keys()) {
      if (key.startsWith('tonaal-app-') && key!==cacheName) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', e => {
  if (e.request.method!=='GET' || !e.request.url.startsWith(self.registration.scope)) return
  e.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(e.request,{ignoreSearch:true})) || fetch(e.request)))
})
