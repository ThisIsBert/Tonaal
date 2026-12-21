import { analyze, downloadSize } from './model.js'
import { pack, unpack } from './portable.js'
import { canShare, recordTab, decodeFile, clip, toMono16k, tabHint } from './media.js'
import { clock } from './chart.js'
import { save } from './store.js'

const $=id=>document.getElementById(id)

export function exportDialog(track,loop,show) {
  show('Referenz exportieren',`<label for="exportTitle">Titel und Interpret</label>
    <input id="exportTitle" type="text" maxlength="120">
    <label id="soundOption">Tonspur einschließen<input id="includeSound" type="checkbox" checked></label>
    <p id="fileInfo"></p>
    <div class="actions"><button id="exportFile" class="primary">.tonaal herunterladen</button></div>`)
  $('exportTitle').value=track.name
  $('soundOption').hidden=!track.audio
  $('includeSound').checked=!!track.audio
  function update() {
    const bytes=track.points.length*12+($('includeSound').checked?track.audio.samples.length*(track.audio.right?4:2):0)
    $('fileInfo').textContent='Tonhöhenkurve, Lautstärke, Oktavlage und passende Schleifenauswahl · ca. '+Math.max(.01,bytes/1e6).toFixed(2)+' MB'
  }
  $('includeSound').onchange=update
  update()
  $('exportFile').onclick=()=>{
    try {
      const name=$('exportTitle').value.trim()||track.name
      const blob=pack({...track,name},loop,$('includeSound').checked)
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download=name.replace(/[\\/:*?"<>|]/g,'-')+'.tonaal'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),60000)
      $('dialog').close()
    } catch (e) { $('fileInfo').textContent=e.message }
  }
}

export function importDialog(show,attach,toast) {
  const dialog=$('dialog')
  const controller=new AbortController()
  const {signal}=controller
  let timer, preview, source
  function stopPreview() {
    source?.stop()
    source=null
    if ($('preview')) $('preview').textContent='Ausschnitt vorhören'
  }
  function closePreview() {
    stopPreview()
    preview?.close()
    preview=null
  }
  function cancel() {
    closePreview()
    clearInterval(timer)
    controller.abort()
  }
  dialog.addEventListener('close',cancel,{once:true})
  const active=()=>dialog.open && !signal.aborted
  function error(e,tab=false) {
    if (!active()) return
    clearInterval(timer)
    show(tab?'Tab-Aufnahme fehlgeschlagen':'Import fehlgeschlagen','<p id="issue"></p><div class="actions"><button class="secondary" id="retry">Erneut versuchen</button></div>')
    $('issue').textContent=e.message
    if (tab && (e.cause || e instanceof DOMException)) {
      const original=e.cause || e
      const detail=document.createElement('p')
      detail.className='strip'
      detail.textContent=original.name+' · '+original.message
      $('issue').after(detail)
    }
    $('retry').onclick=choose
  }
  function status(title) {
    show(title,`<div class="row"><strong class="name" id="stage"></strong><output id="percent"></output></div>
      <progress id="progress" max="1"></progress><p id="estimate"></p>
      <div class="actions"><button class="secondary" id="abort">Abbrechen</button></div>`)
    $('abort').onclick=()=>dialog.close()
  }
  function update({stage,fraction,remaining}) {
    if (!active()) return
    $('stage').textContent=stage
    $('percent').textContent=fraction==null?'':Math.round(fraction*100)+' %'
    if (fraction==null) $('progress').removeAttribute('value')
    else $('progress').value=fraction
    $('estimate').textContent=remaining>0?'Noch etwa '+clock(Math.ceil(remaining),false)+' min · Tab geöffnet lassen.':'Lokal auf deinem Gerät · Tab geöffnet lassen.'
  }
  function finish(track) {
    signal.throwIfAborted()
    const empty=!track.points.some(p=>p.hz)
    if (empty && !track.audio) throw Error('Die Datei enthält weder Ton noch eine Tonhöhenkurve.')
    show('Referenz übernehmen',`<label for="songName">Titel und Interpret</label>
      <input id="songName" type="text" maxlength="120">
      <p id="summary"></p>
      <label>In Aufnahmen speichern<input id="storeTrack" type="checkbox" checked></label>
      <div class="actions"><button id="useTrack" class="primary">Als Referenz öffnen</button></div>`)
    $('songName').value=track.name.slice(0,120)
    $('summary').textContent=clock(track.duration,false)+' · '+(empty?'Keine zuverlässige Gesangslinie erkannt. Du kannst die Musik trotzdem verwenden.':track.audio?'Musik und Tonhöhenkurve':'Tonhöhenkurve ohne Tonspur')
    $('useTrack').onclick=async()=>{
      track.name=$('songName').value.trim()||track.name
      $('useTrack').disabled=true
      if ($('storeTrack').checked) {
        try {
          const info=await save(track,track.name)
          Object.assign(track,info)
        } catch {
          if (!active()) return
          $('storeTrack').checked=false
          $('summary').textContent='Zu wenig Speicher oder Speichern nicht erlaubt. Du kannst die Spur ohne Speichern öffnen und exportieren.'
          $('useTrack').disabled=false
          return
        }
      }
      if (!active()) return
      dialog.close()
      attach(track)
      toast(track.id?'Referenz in Aufnahmen gespeichert.':'Nur für diese Sitzung geöffnet. Export über den Spurnamen.')
    }
  }
  async function open(file) {
    if (!file || !active()) return
    try {
      status('Import')
      update({stage:'Datei wird gelesen …'})
      if (/\.tonaal$/i.test(file.name)) return finish(await unpack(file))
      let buffer=await decodeFile(file)
      const mb=await downloadSize()
      if (!active()) return
      const end=Math.ceil(buffer.duration*100)/100
      show('Gesang analysieren',`<strong class="name" id="fileName"></strong>
        <div class="limits">
          <label>Von (Sek.)<input type="number" step="any" min="0" id="startSec" value="0"></label>
          <label>Bis (Sek.)<input type="number" step="any" min="0" id="endSec" value="${end}"></label>
        </div>
        <button id="preview" class="secondary">Ausschnitt vorhören</button>
        <p>Teste zuerst 15–30 Sekunden mit Gesang. Die Analyse kann mehrere Minuten dauern.</p>
        <p id="modelSize" class="strip"></p><p id="rangeIssue" role="alert" hidden></p>
        <div class="actions"><button class="primary" id="analyze">Analyse starten</button></div>`)
      $('fileName').textContent=file.name+' · '+clock(end,false)
      function range() {
        const from=$('startSec').valueAsNumber, to=$('endSec').valueAsNumber
        if (!Number.isFinite(from+to) || from<0 || to>end || to-from<.25) throw Error('Wähle mindestens 0,25 Sekunden innerhalb der Datei aus.')
        $('rangeIssue').hidden=true
        return [from,to]
      }
      function invalid(e) {
        $('rangeIssue').hidden=false
        $('rangeIssue').textContent=e.message
      }
      $('startSec').oninput=$('endSec').oninput=stopPreview
      $('preview').onclick=()=>{
        if (source) return stopPreview()
        try {
          const [from,to]=range()
          preview??=new AudioContext()
          preview.resume()
          const node=preview.createBufferSource()
          node.buffer=buffer
          node.connect(preview.destination)
          node.onended=()=>{
            if (source===node) {
              source=null
              if (active()) $('preview').textContent='Ausschnitt vorhören'
            }
          }
          node.start(0,from,to-from)
          source=node
          $('preview').textContent='Wiedergabe stoppen'
        } catch(e) {invalid(e)}
      }
      $('modelSize').textContent=mb ? 'Einmalig ca. '+mb+' MB für RMVPE und Laufzeit. Das Modell kommt von Hugging Face. Deine Musik bleibt auf dem Gerät.' : 'RMVPE ist offline verfügbar. Deine Musik bleibt auf dem Gerät.'
      $('analyze').onclick=async()=>{
        let audio
        try {
          closePreview()
          audio=clip(buffer,...range())
          buffer=null
        } catch (e) {
          invalid(e)
          return
        }
        try {
          status('Tonhöhenanalyse')
          update({stage:'Tonspur wird vorbereitet …'})
          const samples=await toMono16k(audio)
          const {points}=await analyze(samples,signal,update)
          const duration=audio.samples.length/audio.rate
          const name=file.name.replace(/\.[^.]+$/,'') || 'Musik'
          finish({name,duration,audio,points:points.filter(p=>p.time<duration),kind:'music'})
        } catch(e) { error(e) }
      }
    } catch (e) { error(e) }
  }
  async function share() {
    $('tabAudio').disabled=true
    $('pick').disabled=true
    try {
      const file=await recordTab(signal,stop=>{
        show('Tab-Audio aufnehmen',`<p>Spiele den gewünschten Abschnitt im freigegebenen Tab ab. Nur der Ton wird aufgenommen.</p>
          <output id="elapsed">0:00</output><div class="actions"><button id="stopTab" class="primary">Beenden und prüfen</button></div>`)
        const start=performance.now()
        timer=setInterval(()=>{
          if (active()) $('elapsed').textContent=clock((performance.now()-start)/1000,false)
        },500)
        $('stopTab').onclick=stop
      })
      clearInterval(timer)
      await open(file)
    } catch (e) { error(e,true) }
  }
  function choose() {
    const firefox=/Firefox\//.test(navigator.userAgent)
    show('Musik importieren',`
      <button class="primary" id="pick">Datei auswählen</button>
      <input hidden type="file" id="audioFile" accept="audio/*,video/*,application/octet-stream,.tonaal,.mp3,.m4a,.mp4,.wav,.ogg,.flac,.webm">
      <p>Audio, Video oder .tonaal · Die Analyse läuft auf deinem Gerät. Fertige Tonaal-Dateien öffnen sich ohne KI-Download.</p>
      ${canShare?'<div class="strip"><button class="secondary" id="tabAudio">Tab-Audio aufnehmen</button></div><p id="tabHint"></p>':''}`)
    $('pick').onclick=()=>$('audioFile').click()
    $('audioFile').onchange=e=>open(e.target.files[0])
    if(canShare) {
      $('tabHint').textContent=firefox ? 'Firefox unterstützt derzeit kein Tab-Audio. Öffne beide Tabs in Edge oder Chrome am PC.' : tabHint
      $('tabAudio').disabled=firefox
      $('tabAudio').onclick=share
    }
  }
  choose()
}
