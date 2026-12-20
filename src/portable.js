// TONAAL v1: UTF-8 JSON metadata followed by 12-byte time/Hz records
// (f64 seconds + f32 Hz; zero means unvoiced) and interleaved signed PCM16.
// All binary numbers are little endian. Import never trusts stored HTML or IDs.
const magic = 'TONAAL01'
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8',{fatal:true})
export const maxSeconds = 1200

export function pack(track, loop, withSound=true) {
  const {name,duration,points,octave=0,volume=1} = track
  const audio = withSound ? track.audio : null
  const channels = audio ? (audio.right ? 2 : 1) : 0
  const rate = audio?.rate || 0
  const frames = audio?.samples.length || 0
  if (duration>maxSeconds || !duration) throw Error('Export bis 20 Minuten möglich.')
  if (frames>60000000) throw Error('Tonspur zu groß. Versuche den Export ohne Audio.')
  const header = encoder.encode(JSON.stringify({
    name:name.slice(0,120),duration,octave,volume,loop:loop && loop[1]<=duration ? loop : null,
    channels,rate,frames,count:points.length
  }))
  const prefix = new DataView(new ArrayBuffer(12))
  new Uint8Array(prefix.buffer).set(encoder.encode(magic))
  prefix.setUint32(8,header.length,true)
  const curve = new DataView(new ArrayBuffer(points.length*12))
  points.forEach(({time,hz},i)=>{
    curve.setFloat64(12*i,time,true)
    curve.setFloat32(12*i+8,hz ?? 0,true)
  })
  const parts=[prefix,header,curve]
  for (let start=0; start<frames; start+=65536) {
    const n=Math.min(65536,frames-start)
    const pcm=new DataView(new ArrayBuffer(n*channels*2))
    for (let ch=0; ch<channels; ch++) {
      const samples=ch ? audio.right : audio.samples
      for (let i=0; i<n; i++) {
        const value=Math.round(samples[start+i]*32768)
        pcm.setInt16((i*channels+ch)*2,Math.max(-32768,Math.min(32767,value)),true)
      }
    }
    parts.push(pcm)
  }
  return new Blob(parts,{type:'application/octet-stream'})
}

function check(valid) {
  if (!valid) throw Error('Ungültige, beschädigte oder nicht unterstützte Tonaal-Datei.')
}
export async function unpack(file) {
  const prefix = new DataView(await file.slice(0,12).arrayBuffer())
  check(prefix.byteLength===12 && decoder.decode(new Uint8Array(prefix.buffer,0,8))===magic)
  const offset = 12+prefix.getUint32(8,true)
  check(offset<=8192 && offset<=file.size)
  let meta
  try { meta=JSON.parse(decoder.decode(await file.slice(12,offset).arrayBuffer())) }
  catch { check(false) }
  check(meta && typeof meta==='object')
  const {name,duration,count,frames,channels,rate,octave,volume,loop}=meta
  check(typeof name==='string' && name.trim() && name.length<=120)
  check(Number.isFinite(duration) && duration>0 && duration<=maxSeconds)
  check(Number.isInteger(count) && count>=0 && count<=Math.ceil(duration*200)+8)
  check(Number.isInteger(frames) && frames>=0 && frames<=60000000)
  check([0,1,2].includes(channels) && Number.isInteger(rate))
  check(channels===0 ? rate===0 && frames===0 : rate>=8000 && rate<=192000 && frames>0 && Math.abs(frames/rate-duration)<.00001)
  check(Number.isInteger(octave) && Math.abs(octave)<=3 && Number.isFinite(volume) && volume>=0 && volume<=1)
  check(loop===null || (Array.isArray(loop) && loop.length===2 && loop.every(Number.isFinite) &&
    loop[0]>=0 && loop[1]<=duration && loop[1]-loop[0]>=.099))
  const audioStart=offset+count*12
  check(file.size===audioStart+frames*channels*2)
  const data = new DataView(await file.slice(offset,audioStart).arrayBuffer())
  const points=[]
  for(let i=0; i<count; i++) {
    const time=data.getFloat64(i*12,true), hz=data.getFloat32(i*12+8,true)
    check(time>=(points.at(-1)?.time ?? 0) && time<=duration && (hz===0 || (hz>=10 && hz<=8000)))
    // Bound the density processed by the smoothing window on untrusted imports.
    if (i>=100) check(time-points[i-100].time>=.2)
    points.push({time,hz:hz||null})
  }
  let audio=null
  if (channels) {
    audio={rate,samples:new Float32Array(frames)}
    if (channels===2) audio.right=new Float32Array(frames)
    for (let start=0; start<frames; start+=524288) {
      const n=Math.min(524288,frames-start)
      const from=audioStart+start*channels*2
      const pcm=new DataView(await file.slice(from,from+n*channels*2).arrayBuffer())
      for(let i=0; i<n; i++) {
        audio.samples[start+i]=pcm.getInt16(i*channels*2,true)/32768
        if(audio.right) audio.right[start+i]=pcm.getInt16(i*4+2,true)/32768
      }
    }
  }
  return {name,duration,points,audio,octave,volume,loop,kind:audio?'music':'curve'}
}
