import { detector, frequency, clamp } from './pitch.js'

export function microphoneConstraints(deviceId) {
  const audio={channelCount:1, echoCancellation:false, noiseSuppression:false, autoGainControl:false}
  if (deviceId) audio.deviceId={exact:deviceId}
  return {audio}
}

export function microphoneError(e) {
  if (e.name==='NotAllowedError') return 'Kein Mikrofonzugriff. Erlaube das Mikrofon in den Website-Einstellungen.'
  if (e.name==='OverconstrainedError' || e.name==='NotFoundError') {
    return 'Mikrofon nicht gefunden. Wähle in den Einstellungen einen anderen Eingang oder den Systemstandard.'
  }
  return 'Mikrofon nicht verfügbar. Prüfe das Eingabegerät und die Browserfreigabe.'
}

// All times in seconds on the same AudioContext clock.
export class Engine {
  buffers = new WeakMap()
  outputs = new Map()
  async ready() {
    this.ctx ??= new AudioContext({latencyHint:'interactive'})
    if (this.ctx.state !== 'running') await this.ctx.resume()
    return this.ctx
  }

  async connect(onBlock, lost, deviceId) {
    const ctx = await this.ready()
    this.module ??= ctx.audioWorklet.addModule(new URL('./capture.js', import.meta.url))
    await this.module
    const stream = await navigator.mediaDevices.getUserMedia(microphoneConstraints(deviceId))
    this.stream = stream
    try {
      await this.ready()
      const track = stream.getAudioTracks()[0]
      track.onended = lost
      this.inputLatency = track.getSettings().latency || 0
      this.input = ctx.createMediaStreamSource(stream)
      this.node = new AudioWorkletNode(ctx,'capture')
      this.node.port.onmessage = event => onBlock(event.data)
      this.node.onprocessorerror = lost
      this.input.connect(this.node).connect(ctx.destination)
    } catch (e) {
      this.disconnect()
      throw e
    }
  }

  get latency() {
    return (this.ctx?.baseLatency || 0) + (this.ctx?.outputLatency || 0) + (this.inputLatency || 0)
  }

  disconnect() {
    if (this.node) {
      this.node.onprocessorerror = null
      this.node.port.onmessage = null
      this.node.port.postMessage('stop')
      this.node.port.close()
      this.node.disconnect()
      this.input.disconnect()
      this.node = null
    }
    this.stream?.getTracks().forEach(t => t.stop())
    this.stream = null
  }

  mix(track) {
    const output = this.outputs.get(track)
    if (output) output.gain.gain.setTargetAtTime(track.muted ? 0 : track.volume, this.ctx.currentTime,.01)
  }

  stop() {
    for (const {source,gain} of this.outputs.values()) {
      source.stop()
      gain.disconnect()
    }
    this.outputs.clear()
  }

  start(tracks, offset, loop) {
    this.stop()
    const ctx = this.ctx
    const length = Math.max(0,...tracks.map(t => t.duration))
    for (const track of tracks) {
      if (!track.audio) continue
      const {rate,samples,right} = track.audio
      // Looping short layers need trailing silence to stay in phase.
      const size = loop ? Math.max(samples.length,Math.ceil(length*rate)) : samples.length
      let buffer = this.buffers.get(samples)
      if (!buffer || buffer.length !== size) {
        buffer = ctx.createBuffer(right ? 2 : 1, size, rate)
        buffer.copyToChannel(samples,0)
        if (right) buffer.copyToChannel(right,1)
        this.buffers.set(samples,buffer)
      }
      const source = ctx.createBufferSource(), gain = ctx.createGain()
      source.buffer = buffer
      if (loop) {
        source.loop = true
        source.loopStart = loop[0]
        source.loopEnd = loop[1]
      }
      gain.gain.value = track.muted ? 0 : track.volume
      source.connect(gain).connect(ctx.destination)
      this.outputs.set(track,{source,gain})
    }
    const when = ctx.currentTime + .045
    for (const {source} of this.outputs.values()) source.start(when,offset)
    return when
  }

  async tone(note) {
    const ctx = await this.ready()
    this.release()
    const time = ctx.currentTime
    const gain = ctx.createGain()
    gain.connect(ctx.destination)
    gain.gain.setValueAtTime(0,time).linearRampToValueAtTime(.22,time+.012)
    gain.gain.setTargetAtTime(.055,time+.04,.48)
    this.key = {gain, voices:[1,.25,.09].map((level,i) => {
      const osc = ctx.createOscillator(), vol = ctx.createGain()
      osc.frequency.value = frequency(note)*(i+1)
      vol.gain.value = level
      osc.connect(vol).connect(gain)
      osc.start()
      osc.stop(time+10)
      return osc
    }),time}
  }
  release() {
    if (!this.key) return
    const {gain,voices,time} = this.key
    const at = Math.max(this.ctx.currentTime,time+.15)
    gain.gain.setTargetAtTime(0,at,.045)
    voices.forEach(v => v.stop(at+.25))
    this.key = null
  }
}

// Place blocks at their capture times. Holes, if any, stay silent instead of
// shifting later notes. Pauses are removed by starting a new segment.
export class Take {
  constructor(track, rate, live) {
    this.track = track
    this.rate = rate
    this.live = live
    this.blocks = []
  }
  begin(when, latency) {
    this.origin = when + latency
    this.base = Math.round(this.track.duration * this.rate)
    this.detector = detector(this.rate)
  }
  append({end,block}) {
    const {rate,track,base} = this
    const last = Math.round((end-this.origin)*rate)
    if (last <= 0) return
    const start = Math.max(0,last-block.length)
    const data = block.subarray(Math.max(0,block.length-last))
    if (!this.live) this.blocks.push({start:base+start,data})
    track.duration = (base+last)/rate
    const hz = this.detector.push(data)
    const time = track.duration-this.detector.delay
    if (time > base/rate) track.points.push({time,hz})
    if (this.live && track.points.length > 3000) track.points.splice(0,500)
    return hz
  }
  pause() {
    this.track.points.push({time:this.track.duration,hz:null})
  }
  finish() {
    if (this.live || !this.track.duration) return
    const samples = new Float32Array(Math.round(this.track.duration*this.rate))
    for (const block of this.blocks) samples.set(block.data,block.start)
    this.track.audio = { rate:this.rate,samples }
    this.blocks.length = 0
  }
}

export function playbackTime(now, when, offset, loop, duration) {
  const pos = offset + Math.max(0,now-when)
  if (loop && pos >= loop[1]) return loop[0] + (pos-loop[0]) % (loop[1]-loop[0])
  return clamp(pos,0,duration)
}
