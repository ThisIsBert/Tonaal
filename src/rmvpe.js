// The Scicom RMVPE graph takes 16 kHz audio, including its own mel front end.
// Each returned frame has 360 salience bins at 20 cent intervals.
export function decodePitch(scores, offset, threshold = .35) {
  let peak = 0
  for (let b=1; b<360; b++) {
    if (scores[offset+b] > scores[offset+peak]) peak = b
  }
  if (!(scores[offset+peak] > threshold)) return null
  let sum = 0, weight = 0
  for (let i=peak-4; i<=peak+4; i++) {
    const b = Math.min(359,Math.max(0,i))
    const w = Math.max(0,scores[offset+b])
    sum += b*w
    weight += w
  }
  return 10 * 2 ** ((1997.3794084376191 + 20*sum/weight)/1200)
}

// Fixed shapes bound peak memory. Ignore the edges of overlapping predictions
// so that internal chunk boundaries keep context on both sides.
export async function estimate(samples, predict, progress) {
  const count = Math.ceil(samples.length/160)
  const core = 256, context = 32
  const block = new Float32Array((core + 2*context - 1)*160)
  const points = []
  for (let frame=0; frame<count; frame+=core) {
    const from = (frame-context)*160
    block.fill(0)
    block.set(samples.subarray(Math.max(0,from),from+block.length), Math.max(0,-from))
    const scores = await predict(block)
    if (scores.length !== (core+2*context)*360) throw Error('Unerwartetes RMVPE-Ausgabeformat.')
    const end = Math.min(count,frame+core)
    for (let i=frame; i<end; i++) {
      const hz = decodePitch(scores,(i-frame+context)*360)
      points.push({time:i/100,hz})
    }
    progress(end/count)
  }
  return points
}
