// Check possible octave and third-harmonic errors against the waveform.
// A tone repeats at multiples of its period too, so require a nearby pitch
// anchor and compare the *improvement* over the detected period.
const near = (a,b) => Math.abs(12*Math.log2(a/b)) < 1.65

function periodicity(audio,time,hz) {
  const {rate,samples,right} = audio
  const period = rate/hz
  const lag = Math.floor(period), fraction = period-lag
  const half = Math.round(rate*.017)
  const center = Math.round(time*rate-period/2)
  const step = Math.max(1,Math.floor(rate/12000))
  const end = Math.min(samples.length-lag-1,center+half)
  let product=0, energy=0
  for (let i=Math.max(0,center-half); i<end; i+=step) {
    const j=i+lag
    const a=right ? samples[i]+right[i] : samples[i]
    const b0=right ? samples[j]+right[j] : samples[j]
    const b1=right ? samples[j+1]+right[j+1] : samples[j+1]
    const b=b0+fraction*(b1-b0)
    product+=a*b
    energy+=a*a+b*b
  }
  return energy>1e-8 ? 2*product/energy : 0
}

function runs(points) {
  const groups=[]
  for (let i=0; i<points.length; i++) {
    const p=points[i]
    if (!p.hz) continue
    const group=groups.at(-1)
    if (!group || p.time-group.end.time>.055 || Math.abs(12*Math.log2(p.hz/group.end.hz))>3.5) {
      groups.push({first:i,last:i,start:p,end:p})
    } else {
      group.last=i
      group.end=p
    }
  }
  return groups
}

export function correctHarmonics(points,audio) {
  if (!audio || !points.length) return points
  const groups=runs(points)
  let result=points
  for (let g=0; g<groups.length; g++) {
    const {first,last,start,end}=groups[g]
    const before=groups[g-1]?.end, after=groups[g+1]?.start
    const duration=end.time-start.time
    for (const factor of [.5,1/3,2,3]) {
      if (start.hz*factor<50 || start.hz*factor>1400) continue
      const left=before && start.time-before.time<=.065 && near(start.hz*factor,before.hz)
      const right=after && after.time-end.time<=.065 && near(end.hz*factor,after.hz)
      if (!left && !right) continue
      // An octave below can be a genuine low note. Only undo very brief,
      // isolated dips when both neighbours support the higher pitch.
      if (factor>1 && !(left && right && duration<=.065)) continue
      let raw=0, alt=0, count=0
      const step=Math.max(1,Math.ceil((last-first+1)/24))
      for (let i=first; i<=last; i+=step) {
        const {hz,time}=points[i]
        if (!hz) continue
        raw+=periodicity(audio,time,hz)
        alt+=periodicity(audio,time,hz*factor)
        count++
      }
      raw/=count
      alt/=count
      const stronger=alt>.68 && alt-raw>.14
      const brief=duration<=.065 && alt>.72 && alt>=raw-.08
      if (!stronger && !brief) continue
      if (result===points) result=points.slice()
      for (let i=first; i<=last; i++) {
        const p=points[i]
        if (p.hz) result[i]={...p,hz:p.hz*factor}
      }
      break
    }
  }
  return result
}

// Cache per immutable audio buffer. Never mutate the source or touch a live
// take while the worklet is still appending points.
const cache=new WeakMap()
export function curveFor(track,enabled=true) {
  if (!enabled || !track.audio || track.id==='demo' || track.id==='exercise') return track.points
  if (!cache.has(track.points)) cache.set(track.points,correctHarmonics(track.points,track.audio))
  return cache.get(track.points)
}
