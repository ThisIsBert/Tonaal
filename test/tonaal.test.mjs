import test from 'node:test'
import assert from 'node:assert/strict'
import { detector, frequency, midi, smoothedNote, pitchAt, noteName } from '../src/pitch.js'
import { Take, playbackTime, microphoneConstraints } from '../src/audio.js'
import { correctHarmonics, curveFor } from '../src/harmonics.js'
import { example } from '../src/example.js'
import { exercise, exercises } from '../src/exercise.js'

const near = (a,b,tol) => assert.ok(Math.abs(a-b)<tol, a+' vs '+b)
function measure(rate,sound) {
  const d=detector(rate)
  const hop=rate*.02
  return Array.from({length:50},(_,i)=>{
    const data=Float32Array.from({length:hop},(_,k)=>sound((i*hop+k)/rate))
    return {hz:d.push(data),time:(i+1)*.02-d.delay}
  }).slice(3)
}
test('German note naming, standard tuning',()=>{
  assert.equal(noteName(71),'H4')
  assert.equal(noteName(60),'C4')
  near(frequency(69),440,.001)
})
test('mic selection is exact only for an explicitly selected input',()=>{
  assert.equal(microphoneConstraints('').audio.deviceId,undefined)
  assert.deepEqual(microphoneConstraints('mic-a').audio.deviceId,{exact:'mic-a'})
})
test('live detector uses the fundamental when the second or third harmonic dominates',()=>{
  for (const n of [2,3]) {
    const points=measure(48000,t=>{
      const phase=t*192*2*Math.PI
      return .06*Math.sin(phase)+.45*Math.sin(n*phase)
    })
    for (const p of points) near(p.hz,192,1)
  }
})
test('real octave leaps settle in both directions',()=>{
  const points=measure(44100,t=>.5*Math.sin(2*Math.PI*t*(t>=.3&&t<.65?440:220)))
  for (const p of points) {
    if (Math.abs(p.time-.3)>.09 && Math.abs(p.time-.65)>.09) near(p.hz,p.time>=.3&&p.time<.65?440:220,1)
  }
})
test('audio evidence repairs short upper partials without changing raw data or gaps',()=>{
  const rate=16000
  const samples=Float32Array.from({length:rate},(_,i)=>{
    const a=2*Math.PI*i/rate*190
    return .1*Math.sin(a)+.32*Math.sin(2*a)+.3*Math.sin(3*a)
  })
  const points=Array.from({length:100},(_,i)=>({
    time:i*.01,hz:i===68?null:(i===22||i===23?3:i>=45&&i<61?2:1)*(190+Math.sin(i*.3))
  }))
  const track={audio:{rate,samples},points}
  const result=curveFor(track)
  assert.equal(result[68].hz,null)
  assert.ok(result.filter(p=>p.hz).every((p)=>Math.abs(p.hz-190)<=1.01))
  assert.equal(curveFor(track,false),points)
  assert.ok(points[22].hz>560 && points[52].hz>375)
  assert.equal(correctHarmonics(points,null),points)
  assert.deepEqual(correctHarmonics(result,track.audio),result)
})
test('a sustained octave in the audio remains an octave in the curve',()=>{
  const rate=16000
  const hz=t=>t>=.3 && t<.7 ? 400 : 200
  const samples=Float32Array.from({length:rate},(_,i)=>.3*Math.sin(2*Math.PI*i/rate*hz(i/rate)))
  const points=Array.from({length:100},(_,i)=>({time:i/100,hz:hz(i/100)}))
  assert.deepEqual(correctHarmonics(points,{samples,rate}),points)
})
test('continuous pitches from 65 to 1100 Hz, including overtones',()=>{
  for (const rate of [44100,48000,96000]) {
    for (const f of [65.4,110,220.3,441.6,659,880,1100]) {
      const points=measure(rate,t=>{
        const a=t*f*2*Math.PI
        return .25*Math.sin(a)+.21*Math.sin(a*2)+.09*Math.sin(a*3)
      })
      for (const {hz} of points) near(midi(hz),midi(f),.08)
    }
  }
})
test('silence, very low levels and aperiodic noise produce gaps',()=>{
  let seed=873
  for (const sound of [()=>0, t=>.001*Math.sin(t*440*2*Math.PI),()=>((seed=seed*16807%2147483647)/2147483647-.5)]) {
    assert.ok(measure(48000,sound).every(p=>p.hz===null))
  }
})
test('glissando and vibrato are tracked without semitone steps',()=>{
  for (const [phase,expected] of [
    [t=>220*t+55*t*t,t=>220+110*t],
    [t=>220*t-.18*Math.cos(10*Math.PI*t),t=>220+1.8*Math.PI*Math.sin(10*Math.PI*t)]
  ]) {
    for (const {time,hz} of measure(48000,t=>.5*Math.sin(2*Math.PI*phase(t)))) near(midi(hz),midi(expected(time)),.18)
  }
})
test('no pitch or smoothing across a break',()=>{
  const points=[{time:0,hz:220},{time:.02,hz:null},{time:.04,hz:440},{time:1,hz:110}]
  assert.equal(pitchAt(points,.01),null)
  assert.equal(pitchAt(points,.1),null)
  assert.equal(smoothedNote(points,0,200),57)
  assert.equal(smoothedNote(points,1,200),null)
  assert.equal(smoothedNote(points,2,200),69)
})
test('latency trimming and paused segments preserve the timeline',()=>{
  const track={points:[],duration:0}
  const take=new Take(track,48000,false)
  take.begin(10,.03)
  const push=(end,n)=>take.append({end,block:new Float32Array(960).fill(n)})
  push(10.02,1); push(10.04,2); push(10.06,3)
  take.pause()
  take.begin(14,0)
  push(14.02,4)
  take.finish()
  near(track.duration,.05,.00001)
  assert.equal(track.audio.samples.length,2400)
  assert.equal(track.audio.samples[0],2)
  assert.equal(track.audio.samples[480],3)
  assert.equal(track.audio.samples[1440],4)
})
test('playback uses the audio clock across loop boundaries',()=>{
  near(playbackTime(1,2,3,null,10),3,.0001)
  near(playbackTime(9.2,2,3,[2,5],10),4.2,.0001)
  near(playbackTime(15,2,3,null,10),10,.0001)
})
test('example matches audio length and is silent between phrases',()=>{
  const t=example()
  assert.equal(t.audio.samples.length,t.duration*t.audio.rate)
  assert.equal(pitchAt(t.points,2.4),null)
  assert.equal(t.audio.samples[2.4*t.audio.rate],0)
  assert.ok(pitchAt(t.points,6.4)>300)
})
test('exercises share the same timeline and pitch format',()=>{
  for (const kind of Object.keys(exercises)) {
    const track=exercise(kind,57)
    near(pitchAt(track.points,.8),220,.001)
    assert.equal(pitchAt(track.points,.3),null)
    near(track.audio.samples.length/track.audio.rate,track.duration,.0001)
  }
  near(midi(pitchAt(exercise('interval',57,5).points,2.4)),62,.001)
})
