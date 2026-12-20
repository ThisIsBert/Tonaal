import { frequency } from './pitch.js'

// Time, continuous note number, transition time. The same contour drives
// the synthesizer and the display. Phrases have real silent gaps.
const phrases = [
  [[.23,53.8], [.47,55,.24], [1.12,59,.32], [1.86,57,.22], [2.28]],
  [[2.55,57.8], [2.75,59,.2], [3.38,62,.32], [4.08,60,.26], [4.55]],
  [[4.84,56], [5.06,57,.22], [5.56,60,.24], [5.96,62,.23], [6.24,64,.18], [7.08,62,.29], [7.54,60,.24], [7.88]],
  [[8.18,54], [8.44,55,.26], [8.94,57,.26], [9.4,60,.26], [9.92]]
]
const tau = 2 * Math.PI
function contour(t, phrase) {
  let n = phrase[0][1]
  for (const [at,target,length] of phrase.slice(1,-1)) {
    const f = (t-at+length) / length
    if (f >= 1) n = target
    else if (f > 0) n += (target-n) * (.5-.5*Math.cos(Math.PI*f))
  }
  const end = phrase.at(-1)[0]
  n -= Math.max(0, (t-end+.16)*6) ** 2 * .88
  n += (.16+.07*Math.sin(t*7)) * Math.sin(tau*5.2*t+.8*Math.sin(t*8))
  n += .08*Math.sin(13*t)+.06*Math.sin(55*t)+.026*Math.cos(102*t)
  return frequency(n)
}
export function example() {
  return synthesize('demo','Beispiel',10,phrases,contour)
}

export function synthesize(id,name,duration,segments,pitch) {
  const points = []
  const rate = 24000
  const samples = new Float32Array(Math.round(duration*rate))
  for (const phrase of segments) {
    const start = phrase[0][0], end = phrase.at(-1)[0]
    let phase = 0
    for (let i=Math.round(start*rate); i<Math.round(end*rate); i++) {
      const t = i/rate
      const hz = pitch(t,phrase)
      if (i%240 === 0) points.push({ time:t, hz })
      phase += tau * hz / rate
      const envelope = Math.min(1,(t-start)*13,(end-t)*9) * (.23 + .015*Math.sin(t*18))
      samples[i] = envelope * (Math.sin(phase)+.3*Math.sin(phase*2)+.18*Math.sin(phase*3)+.07*Math.sin(phase*4))
    }
    points.push({ time:end, hz:null })
  }
  return { id, name, duration, points, audio:{rate,samples} }
}
