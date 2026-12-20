// No monitoring path to the speaker. Only copy and timestamp on the audio thread.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.frames = Math.round(sampleRate * .02)
    this.block = new Float32Array(this.frames)
    this.used = 0
    this.port.onmessage = () => { this.stopped = true }
  }
  process(inputs) {
    if (this.stopped) return false
    const input = inputs[0][0]
    if (input) {
      for (let i=0; i<input.length; i++) {
        this.block[this.used++] = input[i]
        if (this.used === this.frames) {
          this.port.postMessage({ end:(currentFrame+i+1)/sampleRate, block:this.block }, [this.block.buffer])
          this.block = new Float32Array(this.frames)
          this.used = 0
        }
      }
    }
    return true
  }
}
registerProcessor('capture', Capture)
