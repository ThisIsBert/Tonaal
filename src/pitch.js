export const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
export const midi = hz => 69 + 12 * Math.log2(hz / 440)
export const frequency = note => 440 * 2 ** ((note - 69) / 12)
const labels = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','H']
export const noteName = (n,key) => (key?.byPitch[n%12]?.label ?? labels[n%12]) + (Math.floor(n/12) - 1)
export const black = n => [1,3,6,8,10].includes(n % 12)

export function indexAt(points, time) {
  let lo = 0, hi = points.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (points[mid].time < time) lo = mid + 1
    else hi = mid
  }
  return lo
}

// A null frequency breaks the line. Never interpolate across missing frames.
export function pitchAt(points, time) {
  const i = indexAt(points, time)
  const a = points[i-1], b = points[i]
  if (b?.time === time) return b.hz
  if (!a?.hz || !b?.hz || b.time - a.time > .08) return null
  return a.hz + (b.hz-a.hz) * (time-a.time) / (b.time-a.time)
}

export function smoothedNote(points, i, ms) {
  if (!points[i]?.hz) return null
  let sum = midi(points[i].hz), weight = 1
  if (ms > 0) {
    for (const dir of [-1, 1]) {
      for (let j=i+dir; points[j]?.hz; j+=dir) {
        const w = 1 - Math.abs(points[j].time - points[i].time) * 1000 / ms
        if (w <= 0 || Math.abs(points[j].time - points[j-dir].time) > .08) break
        sum += w * midi(points[j].hz)
        weight += w
      }
    }
  }
  return sum / weight
}

// YIN on a rolling window. Average before decimation to keep the cost per hop
// small even when a device uses 96 kHz. The raw recording stays at input rate.
export function detector(rate) {
  const stride = Math.max(1, Math.round(rate / 12000))
  const sr = rate / stride
  const maxLag = Math.ceil(sr / 58)
  const minLag = Math.floor(sr / 1400)
  const size = Math.round(sr * .028)
  const signal = new Float32Array(size + maxLag + 1)
  const diff = new Float32Array(maxLag + 1)
  const window = new Float32Array(signal.length * stride)
  let filled=0
  function measure(block) {
    if (block.length >= window.length) window.set(block.subarray(block.length-window.length))
    else {
      window.copyWithin(0, block.length)
      window.set(block, window.length - block.length)
    }
    // Initial zero padding biases the difference test toward short lags.
    filled=Math.min(window.length,filled+block.length)
    if (filled<window.length) return null
    let energy = 0
    for (let i=0,k=0; i<signal.length; i++) {
      let v = 0
      for (let j=0; j<stride; j++) v += window[k++]
      signal[i] = v / stride
      energy += signal[i] ** 2
    }
    if (energy / signal.length < .000012) return null
    let cumulative = 0, first=0, best=0, error=Infinity
    diff[0] = 1
    for (let lag=1; lag<=maxLag; lag++) {
      let d = 0
      for (let j=0; j<size; j++) d += (signal[j]-signal[j+lag]) ** 2
      cumulative += d
      diff[lag] = cumulative ? d * lag / cumulative : 1
      const k = lag - 1
      if (k >= minLag && diff[k] < .16 && diff[k] < diff[lag] && diff[k] <= diff[k-1]) {
        const shift = .5 * (diff[k-1]-diff[lag]) / (diff[k-1]+diff[lag]-2*diff[k])
        const period=k+shift
        // A loud second or third harmonic can pass YIN's first threshold.
        // Compare the interpolated minima to avoid a bias toward longer lags.
        const score=Math.max(0,diff[k]+.25*(diff[lag]-diff[k-1])*shift)
        if (!first) first=period
        const multiple=Math.round(period/first)
        if (!best || (multiple>=2 && multiple<=3 && Math.abs(period/first-multiple)<.08 &&
            score<error*.65 && score+.012<error)) {
          best=period
          error=score
        }
      }
      if (first && (error<.012 || lag>first*3.1+1)) break
    }
    const hz=sr/best
    return hz>=58 && hz<=1400 ? hz : null
  }
  // Skip at most two ambiguous 20 ms frames. Then accept a new register,
  // even when a real octave leap follows a sustained note.
  let previous=null, elapsed=0
  function push(block) {
    const hz=measure(block)
    elapsed+=block.length/rate
    if (!hz) return null
    if (previous && elapsed<=.042) {
      const ratio=Math.max(hz/previous,previous/hz)
      const harmonic=Math.round(ratio)
      if ((harmonic===2 || harmonic===3) && Math.abs(ratio/harmonic-1)<.09) return null
    }
    previous=hz
    elapsed=0
    return hz
  }
  return { push, delay: window.length / rate / 2 }
}
