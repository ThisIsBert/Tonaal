let connection
function database() {
  if (!connection) connection = new Promise((resolve,reject) => {
    const req = indexedDB.open('tonaal-v1', 1)
    req.onupgradeneeded = () => {
      for (const name of ['info','curves','audio']) req.result.createObjectStore(name)
    }
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
  return connection
}
async function run(mode, operation) {
  const db = await database()
  return new Promise((resolve,reject) => {
    const tx = db.transaction(['info','curves','audio'], mode)
    const result = operation(...['info','curves','audio'].map(name => tx.objectStore(name)))
    tx.oncomplete = () => resolve(result?.())
    tx.onabort = () => reject(tx.error)
  })
}
export const list = () => run('readonly', info => {
  const req = info.getAll()
  return () => req.result.sort((a,b) => b.created-a.created)
})
export const read = id => run('readonly', (info,curves,audio) => {
  const parts = [info,curves,audio].map(s => s.get(id))
  return () => parts[0].result && { ...parts[0].result, points:parts[1].result, audio:parts[2].result }
})
export const remove = id => run('readwrite', (...stores) => {
  stores.forEach(s => s.delete(id))
})
export async function save(track, name) {
  const id = crypto.randomUUID()
  const meta = {id,name,duration:track.duration,created:Date.now()}
  if (track.kind) Object.assign(meta,{
    kind:track.kind,volume:track.volume??1,octave:track.octave??0,loop:track.loop??null
  })
  await run('readwrite', (info,curves,audio) => {
    info.add(meta,id)
    curves.add(track.points,id)
    audio.add(track.audio,id)
  })
  return meta
}
