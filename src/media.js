import { maxSeconds } from './portable.js'

export async function decodeFile(file) {
  if (!file.size) throw Error('Die Datei ist leer.')
  // decodeAudioData also demuxes supported MP4/WebM containers. Use an
  // offline context so that decoding doesn't require a speaker or microphone.
  const context = new OfflineAudioContext(2,1,44100)
  try {
    return await context.decodeAudioData(await file.arrayBuffer())
  } catch {
    throw Error('Keine lesbare Tonspur. Versuche eine WAV- oder MP3-Datei. Bei Videos hängt die Unterstützung vom Codec und Browser ab.')
  }
}

export function clip(buffer,from,to) {
  const rate=buffer.sampleRate
  const start=Math.round(from*rate)
  const end=Math.min(buffer.length,Math.round(to*rate))
  if (!Number.isFinite(start+end) || start<0 || end-start<rate*.25) throw Error('Wähle mindestens 0,25 Sekunden aus.')
  if (end-start>rate*maxSeconds) throw Error('Wähle einen Ausschnitt von maximal 20 Minuten aus.')
  const audio={rate,samples:buffer.getChannelData(0).slice(start,end)}
  if (buffer.numberOfChannels>=2) audio.right=buffer.getChannelData(1).slice(start,end)
  return audio
}

export async function toMono16k(audio) {
  const {rate,samples,right}=audio
  const context=new OfflineAudioContext(1,Math.ceil(samples.length*16000/rate),16000)
  const input=context.createBuffer(1,samples.length,rate)
  const channel=input.getChannelData(0)
  if (right) {
    for(let i=0; i<samples.length; i++) channel[i]=(samples[i]+right[i])*.5
  } else channel.set(samples)
  const source=context.createBufferSource()
  source.buffer=input
  source.connect(context.destination)
  source.start()
  const rendered=await context.startRendering()
  return rendered.getChannelData(0).slice()
}

export const canShare = !!(globalThis.navigator?.mediaDevices?.getDisplayMedia && globalThis.MediaRecorder)

export async function recordTab(signal, started) {
  let stream
  const disconnect=()=>stream?.getTracks().forEach(t=>t.stop())
  try {
    stream=await navigator.mediaDevices.getDisplayMedia({
      video:true,audio:true,preferCurrentTab:false,selfBrowserSurface:'exclude',systemAudio:'exclude'
    })
    signal.throwIfAborted()
    const audio=stream.getAudioTracks()[0]
    const video=stream.getVideoTracks()[0]
    if (video.getSettings().displaySurface!=='browser' || !audio) {
      throw Error('Wähle einen Browser-Tab und aktiviere „Tab-Audio teilen“.')
    }
    const recorder=new MediaRecorder(new MediaStream([audio]))
    const chunks=[]
    return await new Promise((resolve,reject)=>{
      function stop() {
        if (recorder.state!=='inactive') recorder.stop()
        disconnect()
      }
      const limit=setTimeout(stop,maxSeconds*1000)
      function cleanup() {
        clearTimeout(limit)
        signal.removeEventListener('abort',stop)
      }
      video.onended=audio.onended=stop
      signal.addEventListener('abort',stop,{once:true})
      recorder.ondataavailable=event=>chunks.push(event.data)
      recorder.onerror=()=>{cleanup();reject(Error('Tab-Aufnahme fehlgeschlagen.'))}
      recorder.onstop=()=>{
        cleanup()
        resolve(new File(chunks,['Tab-Aufnahme.webm'],{type:recorder.mimeType}))
      }
      try {
        recorder.start(1000)
        started(stop)
      } catch (e) { cleanup();reject(e) }
    })
  } finally {disconnect()}
}
