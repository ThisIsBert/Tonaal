import { icon } from './icons.js'
import { example } from './example.js'
import { exercise, exercises } from './exercise.js'
import { clamp, frequency, midi, noteName, pitchAt } from './pitch.js'
import { Chart, clock, total } from './chart.js'
import { Engine, Take, playbackTime, microphoneError } from './audio.js'
import { microphonePanel, selectedInput } from './microphone.js'
import { curveFor } from './harmonics.js'
import { estimateKey, loadKeyChoice, scale } from './tonality.js'
import * as db from './store.js'
import { importDialog, exportDialog } from './importer.js'

const $ = id => document.getElementById(id)
const engine = new Engine()
const colors = ['#b29aff','#ffb963','#ff829e','#91c8ff','#e1e98a','#fb94fa']
const layer = (track={}, color='#47ebce') => ({
  name:'Stimme',duration:0,points:[],volume:1,muted:false,octave:0,...track,color
})
function pref(key, fallback) {
  try { return Number(localStorage.getItem('tonaal.'+key) ?? fallback) }
  catch { return fallback }
}
const s = {
  main: layer(example()), refs: [], mode:'idle', pos:6.4, hz:null, pressed:null, loop:null,
  smooth:pref('smooth',30), correction:pref('correction',0), dirty:false,
  harmonics:!!pref('harmonics',1), input:selectedInput()
}
const chart = new Chart($('chart'), s, { seek, loop:setLoop, key })
let choice=loadKeyChoice()
try { choice=loadKeyChoice(JSON.parse(localStorage.getItem('tonaal.key'))) } catch { /* use defaults */ }
const recording = () => s.mode==='record' || s.mode==='paused'
const listening = () => recording() || s.mode==='live'
let take, sync, latest, pending=false, messageId, frame
let backup

function toast(text,ms=3200) {
  clearTimeout(messageId)
  $('toast').textContent=text
  $('toast').hidden=false
  messageId=setTimeout(()=> $('toast').hidden=true,ms)
}
function label(id,text,symbol) {
  const button=$(id)
  button.title=text
  button.setAttribute('aria-label',text)
  if (symbol) button.innerHTML=icon(symbol)
}
function render() {
  const own = s.main
  const active = !own.duration && s.refs.length ? s.refs[0] : own
  const raw = pitchAt(curveFor(active,s.harmonics),s.pos)
  s.hz = s.pressed ? frequency(s.pressed) : listening() ? latest : raw && raw * 2 ** active.octave
  const n = s.hz && midi(s.hz)
  const cent = n && Math.round((n-Math.round(n))*100)
  $('note').textContent=n ? noteName(Math.round(n),s.scale) : '–'
  $('cents').textContent=n ? (cent>0?'+':'')+cent+' ct' : '– ct'
  $('hz').textContent=n ? s.hz.toFixed(1).replace('.',',')+' Hz' : '– Hz'
  $('time').textContent=clock(s.pos)
  $('duration').textContent=clock(total(s))
  if (!$('position').hidden) $('position').value=s.pos
  chart.draw()
}
function controls() {
  updateTonality()
  const rec=recording(), playing=s.mode==='play', mic=listening()
  const guide=!mic && !s.main.duration && s.refs[0]?.kind ? s.refs[0] : null
  $('trackName').textContent=(guide || s.main).name
  $('mixer').querySelector('.dot').style.background=(guide || s.main).color
  $('position').hidden=mic || total(s)<=30
  $('position').max=total(s)
  $('layers').replaceChildren(...s.refs.filter(t=>t!==guide).map(t=>{
    const dot=document.createElement('b')
    dot.className='dot'
    dot.style.background=t.color
    return dot
  }))
  $('mic').setAttribute('aria-pressed',mic)
  $('mic').innerHTML=icon(mic?'mic':'micOff')+'<span>'+(mic?'Mikrofon an':'Mikrofon aus')+'</span>'
  $('mic').disabled=rec || pending
  $('settings').disabled=pending
  $('record').disabled=pending
  $('record').classList.toggle('running',rec)
  $('clock').classList.toggle('recording',rec)
  label('record',rec?'Aufnahme beenden':'Aufnahme starten')
  label('play',rec ? (s.mode==='paused'?'Aufnahme fortsetzen':'Aufnahme pausieren') :
    playing?'Wiedergabe pausieren':'Wiedergabe',playing||s.mode==='record'?'pause':'play')
  $('play').disabled=pending || s.mode==='live' || (!rec && !total(s))
  $('save').disabled=pending || mic || !s.main.audio || s.main.id==='demo'
  $('loop').setAttribute('aria-pressed',!!s.loop)
  $('loop').disabled=mic || pending || total(s)<.12
  $('back').disabled=mic || pending || !total(s)
  $('clear').disabled=mic || pending || (!s.main.duration && !s.refs.length)
  for (const id of ['library','add']) $(id).disabled=mic || pending
  $('mixer').disabled=pending
  render()
}
function key(note) {
  if (note===s.pressed) return
  s.pressed=note
  if (note) engine.tone(note).catch(()=>toast('Der Referenzton konnte nicht gestartet werden.'))
  else engine.release()
  render()
}
function tick() {
  if (s.mode==='play') {
    s.pos=playbackTime(engine.ctx.currentTime,sync.when,sync.offset,s.loop,total(s))
    if (s.pos>=total(s)) {
      halt()
      return
    }
  } else if (listening() && s.mode!=='paused') s.pos=s.main.duration
  else return
  chart.follow(listening())
  render()
  frame=requestAnimationFrame(tick)
}
function halt() {
  cancelAnimationFrame(frame)
  engine.stop()
  engine.disconnect()
  latest=null
  take=null
  s.mode='idle'
  controls()
}
function schedule() {
  const offset=s.pos
  sync={offset,when:engine.start([s.main,...s.refs],offset,s.loop)}
}
function seek(time) {
  if (listening() || pending) return
  s.pos=clamp(time,0,total(s))
  if (s.loop && (s.pos<s.loop[0] || s.pos>=s.loop[1])) s.pos=s.loop[0]
  if (s.mode==='play') schedule()
  render()
}
function setLoop(range) {
  if (listening()) return
  s.loop=range
  seek(s.pos)
  controls()
}
$('position').oninput=()=>{
  const time=Number($('position').value)
  if (s.loop && (time<s.loop[0] || time>=s.loop[1])) {
    s.loop=null
    $('loop').setAttribute('aria-pressed',false)
  }
  chart.start=clamp(time-chart.span*.5,0,Math.max(0,total(s)-chart.span))
  seek(time)
}
$('loop').onclick=()=>{
  if (s.loop) return setLoop(null)
  const a=chart.start, b=Math.min(total(s),a+chart.span)
  const length=Math.max(.12,(b-a)*.52)
  const start=clamp(s.pos-length/2,a,Math.max(a,b-length))
  setLoop([Math.min(start,total(s)-.12),Math.min(start+length,total(s))])
  toast('Ränder ziehen, um die Schleife anzupassen.')
}
$('back').onclick=()=>{
  seek(s.loop?.[0] || 0)
  chart.start=Math.max(0,s.pos-chart.span*.1)
  render()
}
$('play').onclick=async()=>{
  if (s.mode==='play') return halt()
  if (s.mode==='record') {
    cancelAnimationFrame(frame)
    engine.stop()
    take.pause()
    latest=null
    s.pos=s.main.duration
    s.mode='paused'
    return controls()
  }
  try {
    await engine.ready()
    if (s.mode==='paused') beginSegment()
    else {
      if (s.pos>=total(s) || s.pos<(s.loop?.[0]||0)) s.pos=s.loop?.[0]||0
      schedule()
      s.mode='play'
    }
    controls()
    tick()
  } catch (e) {
    console.error(e)
    toast('Audio konnte nicht gestartet werden.')
  }
}

function receive(data) {
  if (!take || s.mode==='paused') return
  const hz=take.append(data)
  if (hz!==undefined) latest=hz
}
function beginSegment() {
  const when=engine.start(s.refs,s.main.duration,null)
  const latency=s.refs.length ? clamp(engine.latency+s.correction/1000,0,1) : 0
  take.begin(when,latency)
  s.mode='record'
}
async function capture(live) {
  if (pending) return
  if (s.mode==='play') halt()
  pending=true
  controls()
  const previous = {main:s.main,pos:s.pos,loop:s.loop,dirty:s.dirty}
  try {
    if (!engine.stream) await engine.connect(receive,()=>{
      if (recording()) finish()
      else endLive()
      toast('Die Mikrofonverbindung wurde getrennt.')
    },s.input)
    cancelAnimationFrame(frame)
    if (live) backup={...previous,start:chart.start,center:chart.center,span:chart.span,rows:chart.rows}
    s.main=layer({name:live?'Live':'Meine Stimme'})
    s.loop=null
    s.dirty=false
    s.pos=0
    latest=null
    chart.start=0
    chart.span=clamp(chart.span,4,12)
    take=new Take(s.main,engine.ctx.sampleRate,live)
    if (live) {
      s.mode='live'
      take.begin(engine.ctx.currentTime,0)
    } else {
      beginSegment()
      backup=null
    }
    tick()
  } catch (e) {
    console.error(e)
    if (backup) endLive()
    else Object.assign(s,previous)
    halt()
    toast(microphoneError(e),5500)
    return e
  } finally {
    pending=false
    controls()
  }
}
function endLive() {
  if (!backup) return
  const {start,center,span,rows,...state}=backup
  Object.assign(s,state)
  Object.assign(chart,{start,center,span,rows})
  backup=null
  halt()
}
function finish() {
  take.finish()
  s.pos=0
  s.dirty=!!s.main.audio
  halt()
  const span=chart.span
  chart.fit()
  chart.span=Math.min(chart.span,span)
  render()
  if (s.dirty) toast('Aufnahme beendet. Mit dem Speichersymbol lokal sichern.')
}
$('mic').onclick=()=>s.mode==='live'?endLive():capture(true)
$('record').onclick=()=>{
  if (recording()) return finish()
  guard(()=>capture(false))
}
$('clear').onclick=()=>{
  guard(()=>{
    halt()
    if (!s.main.duration) s.refs=[]
    s.main=layer()
    reset()
  })
}
function reset() {
  s.pos=0
  s.loop=null
  s.dirty=false
  chart.fit()
  controls()
}
$('in').onclick=()=>{
  if (s.hz) chart.center=midi(s.hz)
  chart.zoom(1.25)
}
$('out').onclick=()=>chart.zoom(.8)
$('fit').onclick=()=>chart.fit()
$('full').onclick=async()=>{
  if (document.body.classList.contains('focus')) {
    if (document.fullscreenElement) await document.exitFullscreen()
    focusMode(false)
  } else {
    focusMode(true)
    try { await document.documentElement.requestFullscreen() } catch { /* compact layout on mobile */ }
  }
}
function focusMode(on) {
  document.body.classList.toggle('focus',on)
  label('full',on?'Vollbild verlassen':'Vollbild',on?'exit':'full')
}
document.onfullscreenchange=()=>focusMode(!!document.fullscreenElement)
document.onkeydown=e=>{
  if ($('dialog').open || e.target.closest('button,input')) return
  if (e.code==='Space') { e.preventDefault(); $('play').click() }
}
window.addEventListener('beforeunload',e=>{
  if (s.dirty || recording() || backup?.dirty) {
    e.preventDefault()
    e.returnValue=true
  }
})
window.addEventListener('pagehide',()=>{ if (recording()) finish(); else if (s.mode==='live') endLive(); else halt() })

// Dialogs only interpolate static labels. Recording names always use textContent.
const dialog=$('dialog'), content=$('content')
function show(title,html) {
  $('heading').textContent=title
  content.innerHTML=html
  if (!dialog.open) dialog.showModal()
}
$('close').onclick=()=>dialog.close()
dialog.onclick=e=>{
  if (e.target===dialog) {
    const r=dialog.getBoundingClientRect()
    if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close()
  }
}
function button(title,symbol,action) {
  const el=document.createElement('button')
  el.title=title
  el.setAttribute('aria-label',title)
  el.innerHTML=icon(symbol)
  el.onclick=action
  return el
}
function guard(next) {
  if (!(s.dirty || backup?.dirty)) return next()
  show('Aufnahme behalten?',`<p>Die aktuelle Aufnahme ist noch nicht gespeichert.</p><div class="actions">
    <button class="danger" id="discard">Verwerfen</button><button class="primary" id="keep">Speichern</button></div>`)
  $('discard').onclick=()=>{dialog.close();next()}
  $('keep').onclick=()=>saveDialog(next)
}
function saveDialog(next) {
  const main=backup?.main || s.main
  show('Aufnahme speichern',`<form id="form"><input id="title" type="text" required maxlength="70" aria-label="Name der Aufnahme">
    <p style="margin:14px 0">Nur die eigene Spur wird auf diesem Gerät gespeichert.</p>
    <div class="actions"><button class="primary">Speichern</button></div></form>`)
  $('title').value=main.id ? main.name+' (Kopie)' : 'Aufnahme '+new Date().toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
  $('title').select()
  $('form').onsubmit=async e=>{
    e.preventDefault()
    const name=$('title').value.trim()
    if (!name) return $('title').focus()
    const submit=e.submitter
    submit.disabled=true
    try {
      const meta=await db.save(main,name)
      Object.assign(main,meta)
      if (backup) backup.dirty=false
      else s.dirty=false
      dialog.close()
      controls()
      toast('Auf diesem Gerät gespeichert.')
      next?.()
    } catch {
      submit.disabled=false
      $('form').querySelector('p').textContent='Speichern fehlgeschlagen. Prüfe den freien Speicher und die Website-Berechtigungen.'
    }
  }
}
$('save').onclick=()=>saveDialog()
function addRef(track) {
  if (s.refs.length>=colors.length) return toast('Alle sechs Referenzspuren sind belegt.')
  const color=colors.find(c=>!s.refs.some(t=>t.color===c))
  s.refs.push(layer(track,color))
  return true
}
function attach(track) {
  if (!addRef(track)) return
  // The initial example should not play along with a newly selected guide.
  if (s.main.id==='demo' || (track.id && s.main.id===track.id)) s.main=layer()
  s.loop=track.loop || null
  s.pos=s.loop?.[0] || 0
  chart.fit()
  if (chart.span>30) {
    chart.span=12
    chart.start=Math.max(0,s.pos-2)
  }
  controls()
}
function promote() {
  if (!addRef(s.main)) return
  s.main=layer()
  reset()
}
function exerciseDialog() {
  const options=Object.entries(exercises).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')
  show('Übung erstellen',`<label>Übung<select id="kind">${options}</select></label>
    <label id="distance" hidden>Intervall<select id="interval">
      <option value="1">Kleine Sekunde</option><option value="2">Große Sekunde</option>
      <option value="3">Kleine Terz</option><option value="4">Große Terz</option>
      <option value="5">Quarte</option><option value="7" selected>Quinte</option><option value="12">Oktave</option>
    </select></label>
    <div><label for="root">Startton<output id="rootName">A3</output></label>
      <input id="root" type="range" min="36" max="76" step="1" value="57"></div>
    <div class="actions"><button id="listen">Vorhören</button><button class="primary" id="create">Hinzufügen</button></div>`)
  $('root').oninput=()=>{ $('rootName').textContent=noteName(Number($('root').value)) }
  $('kind').onchange=()=>{ $('distance').hidden=$('kind').value!=='interval' }
  $('listen').onclick=async()=>{
    await engine.tone(Number($('root').value))
    engine.release()
  }
  $('create').onclick=()=>{
    const track=exercise($('kind').value,Number($('root').value),Number($('interval').value))
    dialog.close()
    attach(track)
    toast('Mit ▶ vorhören oder mit der roten Taste nachsingen.')
  }
}
async function library(asRef=false) {
  show(asRef?'Referenz hinzufügen':'Aufnahmen','')
  if (asRef && s.refs.length<colors.length) {
    const music=document.createElement('button')
    music.className='primary'
    music.id='music'
    music.textContent='Musik importieren'
    music.onclick=()=>{halt();importDialog(show,attach,toast)}
    content.append(music)
    const create=document.createElement('button')
    create.className='secondary'
    create.textContent='Übung erstellen'
    create.onclick=()=>{halt();exerciseDialog()}
    content.append(create)
  }
  if (asRef && s.main.audio && s.refs.length<colors.length) {
    const use=document.createElement('button')
    use.className='secondary'
    use.textContent='Aktuelle Spur als Referenz verwenden'
    use.onclick=()=>{
      dialog.close()
      halt()
      guard(promote)
    }
    content.append(use)
  }
  const msg=document.createElement('p')
  content.append(msg)
  msg.textContent='Lade Aufnahmen …'
  let entries=[]
  try {
    entries=await db.list()
    msg.textContent=entries.length ? 'Auf diesem Gerät' : 'Noch keine eigenen Aufnahmen gespeichert.'
  } catch { msg.textContent='Lokaler Speicher ist in diesem Browser nicht verfügbar.' }
  if (!msg.isConnected) return
  for (const info of [...entries,{id:'demo',name:'Beispiel',duration:10}]) {
    const row=document.createElement('div')
    row.className='row'
    const open=document.createElement('button')
    open.className='name'
    open.textContent=info.name
    const details=document.createElement('small')
    const kind=info.kind==='curve'?'Kurve · ':info.kind==='music'?'Musik · ':''
    details.textContent=kind+clock(info.duration)+' · '+(info.created?new Date(info.created).toLocaleDateString('de-DE'):'Synthetische Melodie')
    open.append(details)
    const load=async ref=>{
      try {
        const track=info.id==='demo'?example():await db.read(info.id)
        if (!track) throw Error()
        if (!open.isConnected || !dialog.open) return
        dialog.close()
        halt()
        if (ref) attach(track)
        else guard(()=>{s.main=layer(track);reset()})
      } catch { msg.textContent='Öffnen fehlgeschlagen.' }
    }
    open.onclick=()=>load(asRef || !!info.kind)
    row.append(open,button('Als Referenz hinzufügen',asRef?'plus':'layers',()=>load(true)))
    if (info.id!=='demo' && !asRef) row.append(button('Gespeicherte Aufnahme löschen','trash',()=>{
      show('Aufnahme löschen?',`<p id="question"></p><div class="actions"><button id="cancel">Abbrechen</button><button class="danger" id="delete">Löschen</button></div>`)
      $('question').textContent='„'+info.name+'“ dauerhaft von diesem Gerät löschen?'
      $('cancel').onclick=()=>library()
      $('delete').onclick=async()=>{
        try {
          await db.remove(info.id)
          if (s.main.id===info.id) { s.dirty=true; delete s.main.id }
          library()
        } catch { $('question').textContent='Löschen fehlgeschlagen.' }
      }
    }))
    content.append(row)
  }
}
$('library').onclick=()=>library()
$('add').onclick=()=>library(true)
$('layers').onclick=()=>{ if (!pending) mixer() }
function mixer() {
  show('Spuren','')
  for (const track of [s.main,...s.refs]) {
    const ref=track!==s.main
    const strip=document.createElement('div')
    strip.className='strip'
    strip.innerHTML=`<div class="row"><b class="dot"></b><strong class="name"></strong></div>
      <div class="row"><input type="range" min="0" max="1" step=".01" aria-label="Lautstärke"><output></output></div>`
    strip.querySelector('.dot').style.background=track.color
    strip.querySelector('strong').textContent=track.name
    const range=strip.querySelector('input'), level=strip.querySelector('output')
    range.value=track.volume
    level.textContent=Math.round(track.volume*100)+' %'
    range.oninput=()=>{
      track.volume=Number(range.value)
      level.textContent=Math.round(track.volume*100)+' %'
      engine.mix(track)
    }
    const mute=button(track.muted?'Ton an':'Stummschalten',track.muted?'mute':'sound',()=>{
      track.muted=!track.muted
      engine.mix(track)
      mixer()
    })
    strip.querySelectorAll('.row')[1].prepend(mute)
    if (ref) {
      const remove=button('Referenz entfernen','close',()=>{
        s.refs=s.refs.filter(t=>t!==track)
        s.loop=null
        seek(s.pos)
        controls()
        mixer()
      })
      remove.disabled=listening()
      strip.firstElementChild.append(remove)
      const row=document.createElement('div')
      row.className='row'
      const name=document.createElement('span')
      name.className='name'
      name.textContent='Kurve · '+(track.octave>0?'+':'')+track.octave+' Okt.'
      const shift=dir=>{
        track.octave=clamp(track.octave+dir,-3,3)
        const {start,span}=chart
        chart.fit()
        Object.assign(chart,{start,span})
        render()
        mixer()
      }
      row.append(name,button('Oktave tiefer','minus',()=>shift(-1)),button('Oktave höher','plus',()=>shift(1)))
      strip.append(row)
    }
    if (track.duration && !listening()) {
      const download=button('Referenz exportieren','download',()=>{
        exportDialog({...track,points:curveFor(track,s.harmonics)},s.loop,show)
      })
      strip.firstElementChild.insertBefore(download,strip.querySelector('button[title="Referenz entfernen"]'))
    }
    content.append(strip)
  }
  if (s.refs.length) content.insertAdjacentHTML('beforeend','<p>Zum Nachsingen die rote Taste drücken. Kopfhörer verhindern, dass die Referenz mit aufgenommen wird.</p>')
}
$('mixer').onclick=mixer
function updateTonality() {
  // Only analyse completed contours. While singing, follow the first guide.
  const track=!listening() && s.main.duration ? s.main : s.refs[0]
  const auto=choice.mode==='auto', manual=choice.mode==='manual'
  const guess=auto && track ? estimateKey(curveFor(track,s.harmonics)) : null
  s.scale=manual ? scale(choice.root,choice.type) : guess?.key
  $('keyName').textContent=s.scale ? (auto?'≈ ':'')+s.scale.name : 'Tonart'
  $('tonality').classList.toggle('highlight',!!s.scale)
  label('tonality',s.scale ? 'Tonart wählen · '+(auto?'geschätzt ':'')+s.scale.name : 'Tonart wählen')
  if (!dialog.open || !$('keyModes')) return
  for (const btn of $('keyModes').children) btn.setAttribute('aria-pressed',btn.dataset.mode===choice.mode)
  $('keyOptions').hidden=!manual
  $('keyMode').value=choice.type
  $('keyRoot').replaceChildren(...Array.from({length:12},(_,i)=>new Option(scale(i,choice.type).notes[0].name,i)))
  $('keyRoot').value=choice.root
  const describe=key=>key.name+(key.type==='harmonic'?' (harmonisch)':'')
  $('keyInfo').textContent=manual ? 'Tippe auf einen Ton zum Vorhören. Der Grundton ist goldgelb markiert.'
    : !auto ? 'Die Markierungen sind ausgeschaltet.'
    : guess ? 'Schätzung für „'+track.name+'“ · '+describe(guess.key)+(guess.alternative?' oder '+describe(guess.alternative):'')
    : !track ? 'Nach der Aufnahme schätzt Tonaal die Tonart deiner Melodie.'
    : 'Keine eindeutige Tonart für „'+track.name+'“. Singe eine längere Melodie mit verschiedenen Tönen.'
  $('keyNotes').hidden=!s.scale
  $('keyNotes').replaceChildren()
  if (s.scale) for (const note of s.scale.notes) {
    const btn=document.createElement('button')
    btn.textContent=note.name
    btn.title=note.name+' vorhören'
    const pitch=48+note.pc+(note.pc<s.scale.root?12:0)
    btn.onclick=async()=>{
      try {
        await engine.tone(pitch)
        engine.release()
      } catch { toast('Der Referenzton konnte nicht gestartet werden.') }
    }
    $('keyNotes').append(btn)
  }
}
$('tonality').onclick=()=>{
  show('Tonart',`<div id="keyModes" role="group" aria-label="Tonart anzeigen">
      <button data-mode="off">Aus</button><button data-mode="auto">Automatisch</button><button data-mode="manual">Manuell</button>
    </div>
    <div id="keyOptions">
      <label>Grundton<select id="keyRoot"></select></label>
      <label>Tonleiter<select id="keyMode">
        <option value="major">Dur</option><option value="minor">Moll (natürlich)</option><option value="harmonic">Moll (harmonisch)</option>
      </select></label>
    </div>
    <p id="keyInfo" aria-live="polite"></p>
    <div id="keyNotes" role="group" aria-label="Töne vorhören"></div>
    <div class="actions"><button id="keyDone" class="primary">Fertig</button></div>`)
  function change(part) {
    Object.assign(choice,part)
    try { localStorage.setItem('tonaal.key',JSON.stringify(choice)) } catch { /* session only */ }
    updateTonality()
    render()
  }
  for (const btn of $('keyModes').children) btn.onclick=()=>change({mode:btn.dataset.mode})
  $('keyMode').onchange=e=>change({type:e.target.value})
  $('keyRoot').onchange=e=>change({root:Number(e.target.value)})
  $('keyDone').onclick=()=>dialog.close()
  updateTonality()
}
$('settings').onclick=()=>{
  show('Einstellungen','')
  microphonePanel(content,engine,s.input,async id=>{
    s.input=id
    if (s.mode==='live') {
      endLive()
      const error=await capture(true)
      if (error) throw error
    }
  },recording())
  content.insertAdjacentHTML('beforeend',`<div class="strip">
    <label>Obertonkorrektur<input type="checkbox" id="harmonics"></label>
    <p>Prüft Tonsprünge in Aufnahmen und Referenzen anhand der Tonspur.</p>
  </div>`)
  $('harmonics').checked=s.harmonics
  $('harmonics').onchange=e=>{
    s.harmonics=e.target.checked
    try { localStorage.setItem('tonaal.harmonics',Number(s.harmonics)) } catch { /* session only */ }
    updateTonality()
    render()
  }
  for (const [id,name,min,max,step] of [['smooth','Glättung',0,200,5],['correction','Latenzkorrektur',-250,500,5]]) {
    const item=document.createElement('div')
    item.innerHTML=`<label for="${id}">${name}<output></output></label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}">`
    const input=item.querySelector('input')
    input.value=s[id]
    input.oninput=()=>{
      s[id]=Number(input.value)
      item.querySelector('output').textContent=(s[id]>0 && id==='correction'?'+':'')+s[id]+' ms'
      try { localStorage.setItem('tonaal.'+id,input.value) } catch { /* session only */ }
      render()
    }
    content.append(item)
    input.oninput()
  }
  content.insertAdjacentHTML('beforeend',`<p>Die Gerätelatenz wird beim Nachsingen automatisch berücksichtigt. Kommt deine Stimme zu spät, erhöhe die Korrektur vor der nächsten Aufnahme.</p>
    <p class="strip">Ziehe zum Verschieben, zoome mit zwei Fingern oder dem Mausrad. Tippe auf die Zeitachse, um zu springen. Über den Spurnamen regelst du die Lautstärke.</p>
    <p>Stimmung A4 = 440 Hz · Deutsche Notennamen</p>`)
}
controls()
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline-Modus nicht verfügbar.'))
}
