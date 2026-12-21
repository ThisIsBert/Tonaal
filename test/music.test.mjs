import test from 'node:test'
import assert from 'node:assert/strict'
import { pack, unpack } from '../src/portable.js'
import { decodePitch, estimate } from '../src/rmvpe.js'
import { clip, requestTab, tabTracks } from '../src/media.js'

test('tab request prefers a single browser tab and distinguishes a denied picker',async()=>{
  const denied=new DOMException('Permission denied','NotAllowedError')
  let constraints
  await assert.rejects(requestTab({getDisplayMedia:config=>{
    constraints=config
    throw denied
  }}),e=>e.cause===denied && e.message.includes('keine Freigabe'))
  assert.equal(constraints.video.displaySurface,'browser')
  assert.equal(constraints.audio,true)
  assert.equal(constraints.systemAudio,'exclude')
})

test('rejects windows, screens and silent tab shares before starting a recorder',()=>{
  const stream=(surface,audio)=>({
    getVideoTracks:()=>[{getSettings:()=>({displaySurface:surface})}],
    getAudioTracks:()=>audio?[audio]:[]
  })
  const audio={readyState:'live'}
  for (const surface of ['window','monitor']) {
    assert.throws(()=>tabTracks(stream(surface,audio)),/Fenster oder einen Bildschirm/)
  }
  assert.throws(()=>tabTracks(stream(undefined,audio)),/keinen einzelnen Tab/)
  assert.throws(()=>tabTracks(stream('browser')),/ohne Ton/)
  assert.throws(()=>tabTracks(stream('browser',{readyState:'ended'})),/ohne Ton/)
  assert.equal(tabTracks(stream('browser',audio)).audio,audio)
})

const track={
  name:'Mélodie · ÄÖÜ', duration:.5, octave:-1, volume:.74,
  points:[{time:.01,hz:220.5},{time:.02,hz:null},{time:.45,hz:110.25}],
  audio:{rate:16000,samples:new Float32Array(8000).fill(.25),right:new Float32Array(8000).fill(-.5)}
}
test('portable stereo reference carries loop, gain, octave and unvoiced frames',async()=>{
  const loop=[.04,.5]
  assert.deepEqual(await unpack(pack(track,loop)),{...track,kind:'music',loop})
})
test('curve-only exchange omits audio and out-of-range loops',async()=>{
  const curve=pack(track,[.1,1],false)
  assert.ok(curve.size<1024)
  assert.deepEqual(await unpack(curve),{...track,kind:'curve',loop:null,audio:null})
})
test('rejects unknown, truncated, out-of-order and malformed references',async()=>{
  const file=pack(track)
  for(const bad of [
    new Blob(['not a track']),file.slice(0,-2),new Blob([file,'x']),
    pack({...track,points:track.points.slice().reverse()}),
    pack({...track,points:[{time:.2,hz:Infinity}]}),
    pack({...track,volume:7}),pack({...track,duration:1})
  ]) await assert.rejects(unpack(bad))
})
test('RMVPE decodes a continuous pitch around 440Hz and gates low confidence',()=>{
  const data=new Float32Array(360)
  data[228]=.25
  assert.equal(decodePitch(data,0),null)
  // A4 lies between output bins 227 and 228, at 6551.3179 cents above 10 Hz.
  data[228]=1
  assert.ok(Math.abs(decodePitch(data,0)-441.54325)<.001)
  data[227]=.303073
  data[228]=.696927
  assert.ok(Math.abs(decodePitch(data,0)-440)<.001)
})
test('context is trimmed exactly at 10ms hops including partial final blocks',async()=>{
  const input=new Float32Array(513*160+1)
  for(const frame of [0,255,256,512,513]) input[frame*160]=1
  const progress=[]
  const points=await estimate(input,async block=>{
    const data=new Float32Array((block.length/160+1)*360)
    for(let i=0;i<block.length;i+=160) data[i/160*360+225]=block[i]
    return data
  },p=>progress.push(p))
  assert.equal(points.length,514)
  assert.deepEqual(points.filter(p=>p.hz).map(p=>p.time),[0,2.55,2.56,5.12,5.13])
  assert.equal(progress.length,3)
  assert.equal(progress.at(-1),1)
})
test('crop preserves both channels and rejects invalid intervals',()=>{
  const buffer={sampleRate:16000,length:8000,numberOfChannels:2,getChannelData:i=>i?track.audio.right:track.audio.samples}
  const {samples,right}=clip(buffer,.1,.4)
  assert.equal(samples.length,4800)
  assert.equal(samples[0],.25)
  assert.equal(right.at(-1),-.5)
  for (const [a,b] of [[-.1,.5],[NaN,.2],[.4,.3],[.2,.3]]) assert.throws(()=>clip(buffer,a,b))
})
