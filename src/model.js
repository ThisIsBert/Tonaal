export const cacheName = 'tonaal-rmvpe-v1'
export const assets = [
  {
    url:new URL('../vendor/ort-wasm-simd-threaded.wasm',import.meta.url).href,
    size:14848852, digest:'4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d'
  },
  {
    url:'https://huggingface.co/Scicom-intl/rmvpe-onnx/resolve/df25b8a1296f183d0bd8ddabeb616f0dcbf26d54/rmvpe.onnx',
    size:185845903, digest:'648e1a7bf3795f39498841d35c2a100ab4997c045e7d5ed555b02aef0f3dfa32'
  }
]

export async function downloadSize() {
  let bytes = 0
  const keys = await globalThis.caches?.open(cacheName).then(cache=>cache.keys()).catch(()=>[]) ?? []
  for (const asset of assets) if (!keys.some(k=>k.url===asset.url)) bytes+=asset.size
  return Math.ceil(bytes/1e6)
}

export function analyze(input, signal, progress) {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted()
    const worker = new Worker(new URL('./analysis-worker.js',import.meta.url), {type:'module'})
    function stop() {
      worker.terminate()
      signal.removeEventListener('abort',cancel)
    }
    function cancel() { stop(); reject(signal.reason) }
    signal.addEventListener('abort',cancel,{once:true})
    worker.onmessage = ({data})=>{
      if (data.stage) return progress(data)
      stop()
      if (data.error) reject(Error(data.error))
      else resolve(data)
    }
    worker.onerror = ()=>{stop();reject(Error('Analyse konnte nicht gestartet werden. Bitte aktualisiere den Browser.'))}
    worker.postMessage(input,[input.buffer])
  })
}
