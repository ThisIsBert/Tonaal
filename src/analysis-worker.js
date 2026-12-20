import * as ort from '../vendor/ort.wasm.bundle.min.mjs'
import { estimate } from './rmvpe.js'
import { assets, cacheName } from './model.js'

async function read(asset, response, notify) {
  if (!response.ok) throw Error('HTTP '+response.status)
  const reader = response.body.getReader()
  const data = new Uint8Array(asset.size)
  let length = 0
  while (true) {
    const {value,done} = await reader.read()
    if (done) break
    data.set(value,length)
    length+=value.length
    notify(length/asset.size)
  }
  if (length !== asset.size) throw Error('Unvollständige Datei')
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  if (Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('') !== asset.digest) {
    throw Error('Prüfsumme stimmt nicht überein')
  }
  return data
}

async function load(asset, title, cache) {
  const cached = await cache?.match(asset.url)
  if (cached) {
    postMessage({stage:title+' wird geöffnet …'})
    try { return await read(asset,cached,()=>{}) }
    catch { await cache.delete(asset.url) }
  }
  let last = -1
  const data = await read(asset,await fetch(asset.url,{credentials:'omit',referrerPolicy:'no-referrer'}),fraction=>{
    const percent = Math.floor(fraction*100)
    if (percent===last) return
    last=percent
    postMessage({stage:title+' wird geladen',fraction})
  })
  if (cache) {
    try { await cache.put(asset.url,new Response(data)) }
    catch { /* the analysis can run even if local storage is full */ }
  }
  return data
}

self.onmessage = async ({data:samples})=>{
  let error='Modell oder Laufzeit nicht verfügbar. Prüfe Internetverbindung und freien Speicher.'
  try {
    let cache
    try { cache=await caches.open(cacheName) } catch { /* private browsing */ }
    ort.env.wasm.numThreads=1
    ort.env.wasm.wasmBinary=(await load(assets[0],'ONNX',cache)).buffer
    const model = await load(assets[1],'RMVPE',cache)
    error='RMVPE konnte nicht geladen werden. Schließe andere Tabs oder probiere es am PC.'
    postMessage({stage:'RMVPE wird gestartet …'})
    const session = await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'basic'})
    error='Tonhöhenanalyse fehlgeschlagen. Versuche einen kürzeren Ausschnitt oder die Analyse am PC.'
    const start = performance.now()
    const points = await estimate(samples,async block=>{
      const audio = new ort.Tensor('float32',block,[1,block.length])
      const {salience} = await session.run({audio})
      return salience.data
    },fraction=>{
      const remaining = (performance.now()-start)/1000*(1/fraction-1)
      postMessage({stage:'Gesang wird analysiert',fraction,remaining})
    })
    await session.release()
    postMessage({points})
  } catch (e) {
    console.error(e)
    postMessage({error})
  }
}
