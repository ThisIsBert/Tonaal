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

export const tabHint = 'Wähle oben „Microsoft Edge-Registerkarte“ oder „Chrome-Tab“. Markiere den Tab in der Liste, aktiviere den Ton und klicke auf „Teilen“.'

// Only the browser controls the picker. Prefer a tab and never record
// a window or the entire desktop, even if the browser ignores those hints.
export async function requestTab(devices=navigator.mediaDevices) {
  const policy=globalThis.document?.permissionsPolicy ?? globalThis.document?.featurePolicy
  if (policy?.features?.().includes('display-capture') && !policy.allowsFeature('display-capture')) {
    throw Error('Diese Seite darf keine Freigabe anfordern. Öffne Tonaal direkt in einem eigenen Browser-Tab.')
  }
  try {
    return await devices.getDisplayMedia({
      video:{displaySurface:'browser'}, audio:true,
      selfBrowserSurface:'exclude', systemAudio:'exclude'
    })
  } catch (e) {
    const hint = {
      NotAllowedError:'Der Browser hat keine Freigabe erteilt. Öffne Tonaal und die Quelle in zwei Tabs desselben Browsers. '+tabHint,
      InvalidStateError:'Aktiviere den Tonaal-Tab und starte die Freigabe dort erneut.',
      NotReadableError:'Der Browser konnte den ausgewählten Tab nicht lesen. Prüfe die Freigabe mit einem anderen Tab.'
    }[e.name]
    if (hint) throw Error(hint,{cause:e})
    throw e
  }
}

export function tabTracks(stream) {
  const video=stream.getVideoTracks()[0]
  const audio=stream.getAudioTracks()[0]
  const surface=video?.getSettings().displaySurface
  if (surface==='window' || surface==='monitor') {
    throw Error('Du hast ein Fenster oder einen Bildschirm freigegeben. '+tabHint)
  }
  if (surface!=='browser') {
    throw Error('Der Browser meldet keinen einzelnen Tab. Verwende Edge oder Chrome am PC und wähle dort die Registerkarte.')
  }
  if (!audio || audio.readyState==='ended') {
    throw Error('Der Tab wurde ohne Ton freigegeben. Aktiviere im Freigabefenster den Schalter für Tab-Audio. Ist er gesperrt, teste die Freigabe mit einem zweiten Tonaal-Tab.')
  }
  return {video,audio}
}

export async function recordTab(signal, started) {
  let stream
  const disconnect=()=>stream?.getTracks().forEach(t=>t.stop())
  try {
    stream=await requestTab()
    signal.throwIfAborted()
    const {audio,video}=tabTracks(stream)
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
