import { microphoneConstraints, microphoneError } from './audio.js'

export function selectedInput() {
  try { return localStorage.getItem('tonaal.input') || '' }
  catch { return '' }
}

// The settings panel owns only test streams. A live or recording stream
// belongs to Engine and must survive the panel being closed.
export function microphonePanel(container,engine,selection,change,locked) {
  const panel=document.createElement('section')
  panel.className='input-panel'
  panel.innerHTML=`<label for="inputDevice">Mikrofon</label>
    <select id="inputDevice"></select>
    <div class="row"><button id="testInput" class="secondary">Mikrofon testen</button>
    <meter min="0" max="1" value="0" aria-label="Mikrofonpegel"></meter></div>
    <p role="status"></p>`
  container.append(panel)
  const select=panel.querySelector('select')
  const test=panel.querySelector('button')
  const meter=panel.querySelector('meter')
  const status=panel.querySelector('p')
  const dialog=container.closest('dialog')
  const devices=navigator.mediaDevices
  const active=()=>panel.isConnected && dialog.open
  let probe, source, frame, busy=false, revision=0
  function buttons() {
    select.disabled=locked || busy
    test.disabled=busy
    test.hidden=!!engine.stream || locked
    test.textContent=probe?'Test beenden':'Mikrofon testen'
  }
  function stop() {
    cancelAnimationFrame(frame)
    source?.disconnect()
    source=null
    if (probe) {
      for (const track of probe.getTracks()) track.stop()
      probe=null
    }
    meter.value=0
  }
  function monitor(stream) {
    const track=stream.getAudioTracks()[0]
    const analyser=engine.ctx.createAnalyser()
    analyser.fftSize=1024
    source=engine.ctx.createMediaStreamSource(stream)
    source.connect(analyser)
    const samples=new Float32Array(analyser.fftSize)
    status.textContent='Aktiv · '+(track.label || 'Name vom Browser nicht gemeldet')
    if (locked) status.textContent+=' · Wechsel nach der Aufnahme möglich.'
    function draw() {
      if (!active()) return
      if (track.readyState==='ended') {
        stop()
        buttons()
        status.textContent='Mikrofon getrennt. Wähle einen verfügbaren Eingang.'
        return
      }
      analyser.getFloatTimeDomainData(samples)
      let peak=0
      for (const x of samples) peak=Math.max(peak,Math.abs(x))
      meter.value=Math.max(meter.value*.87,1+Math.log10(peak+1e-6)/3)
      frame=requestAnimationFrame(draw)
    }
    draw()
  }
  async function refresh() {
    const id=++revision
    let list=[]
    try {
      list=(await devices.enumerateDevices()).filter(d=>d.kind==='audioinput' && d.deviceId && d.deviceId!=='default')
    } catch { /* The test can still request the default device. */ }
    if (!active() || revision!==id) return
    const options=list.map((d,i)=>new Option(d.label || 'Eingang '+(i+1),d.deviceId))
    const missing=selection && !list.some(d=>d.deviceId===selection)
    if (missing) options.push(new Option('Gespeichertes Mikrofon nicht verfügbar',selection))
    select.replaceChildren(new Option('Systemstandard',''),...options)
    select.value=selection
    if (!probe && !engine.stream && !busy) {
      status.textContent=missing ? 'Bitte wähle einen anderen Eingang oder den Systemstandard.' :
        list.some(d=>d.label) ? 'Der Test zeigt den aktiven Eingang und Pegel. Es wird nichts gespeichert.' :
        'Starte den Test, um verfügbare Mikrofone und ihre Namen freizugeben.'
    }
  }
  async function beginTest() {
    await engine.ready()
    if (!active()) return
    const stream=await devices.getUserMedia(microphoneConstraints(selection))
    if (!active()) {
      stream.getTracks().forEach(t=>t.stop())
      return
    }
    probe=stream
    monitor(probe)
    await refresh()
  }
  async function run(action) {
    busy=true
    buttons()
    try { await action() }
    catch (e) {
      stop()
      status.textContent=microphoneError(e)
    } finally {busy=false;buttons()}
  }
  test.onclick=()=>run(async()=>{
    if (!probe) return beginTest()
    stop()
    status.textContent='Test beendet.'
  })
  select.onchange=()=>run(async()=>{
    selection=select.value
    const testing=!!probe
    stop()
    try { localStorage.setItem('tonaal.input',selection) } catch { /* session only */ }
    await change(selection)
    if (!active()) return
    if (engine.stream) monitor(engine.stream)
    else if (testing) await beginTest()
    else status.textContent='Eingang für die nächste Aufnahme ausgewählt.'
  })
  devices?.addEventListener?.('devicechange',refresh)
  function cleanup() {
    stop()
    devices?.removeEventListener?.('devicechange',refresh)
    window.removeEventListener('pagehide',cleanup)
  }
  dialog.addEventListener('close',cleanup,{once:true})
  window.addEventListener('pagehide',cleanup,{once:true})
  buttons()
  if (engine.stream) monitor(engine.stream)
  refresh()
}
