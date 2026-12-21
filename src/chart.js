import {black, clamp, indexAt, midi, noteName, smoothedNote} from './pitch.js'
import {curveFor} from './harmonics.js'

const mint = '#47ebce'
const gap = .08
export const total = s => Math.max(s.main.duration,...s.refs.map(t => t.duration))
export function clock(t, fine = true) {
  const ticks = Math.floor(t * 10 + .00001)
  const pad = x => String(x).padStart(2,'0')
  const min = Math.floor(ticks/600)
  return (fine ? pad(min) : min) + ':' + pad(Math.floor(ticks/10)%60) + (fine ? '.'+ticks%10 : '')
}

export class Chart {
  pointers = new Map()
  start = 0
  center = 59.5
  rows = 18
  span = 10
  constructor(canvas, state, actions) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d',{alpha:false})
    this.s = state
    this.actions = actions
    new ResizeObserver(() => this.resize()).observe(canvas)
    this.resize()
    this.events()
  }
  resize() {
    const {canvas} = this
    const ratio = Math.min(3,devicePixelRatio || 1)
    this.w = canvas.clientWidth
    this.h = canvas.clientHeight
    this.key = this.w < 600 ? 54 : 78
    this.top = this.h < 300 ? 25 : 34
    canvas.width = Math.round(this.w*ratio)
    canvas.height = Math.round(this.h*ratio)
    this.ctx.setTransform(ratio,0,0,ratio,0,0)
    this.draw()
  }
  get scale() { return (this.w-this.key)/this.span }
  get step() { return (this.h-this.top)/this.rows }
  x(t) { return this.key+(t-this.start)*this.scale }
  y(n) { return (this.h+this.top)/2-(n-this.center)*this.step }
  time(x) { return this.start+(x-this.key)/this.scale }
  note(y) { return this.center+((this.h+this.top)/2-y)/this.step }
  bounds() {
    this.start = clamp(this.start,0,Math.max(0,total(this.s)-this.span*.3))
    this.center = clamp(this.center,24+this.rows/2,96-this.rows/2)
  }
  fit() {
    this.start = 0
    this.span = Math.max(.35,total(this.s) || 10)
    let low = Infinity, high = -Infinity
    for (const track of [this.s.main,...this.s.refs]) {
      for (const point of curveFor(track,this.s.harmonics)) {
        if (!point.hz) continue
        const n = midi(point.hz)+12*track.octave
        low = Math.min(low,n)
        high = Math.max(high,n)
      }
    }
    this.rows = clamp(Math.ceil(high-low)+6,16,60)
    this.center = high >= low ? Math.round(low+high)/2 : 59.5
    this.bounds()
    this.draw()
  }
  zoom(factor, x=this.x(this.s.pos), y=this.y(this.center), vertical=factor) {
    x = clamp(x,this.key,this.w)
    const time = this.time(x), note = this.note(y)
    this.span = clamp(this.span/factor,.35,Math.max(40,total(this.s)*1.2))
    this.rows = clamp(this.rows/vertical,6,60)
    this.start += time-this.time(x)
    this.center += note-this.note(y)
    this.bounds()
    this.draw()
  }
  follow(live) {
    if (this.pointers.size) return
    const {pos,hz} = this.s
    if (live || total(this.s)>this.span) {
      this.start = Math.max(0,pos-this.span*.63)
      if (!live) this.start = Math.min(this.start,Math.max(0,total(this.s)-this.span))
    } else if (pos<this.start || pos>this.start+this.span) this.start=0
    if (live && hz && performance.now() > (this.fixedUntil || 0)) {
      const n = midi(hz)
      if (Math.abs(n-this.center)>this.rows*.39) this.center += (n-this.center)*.18
    }
    this.bounds()
  }
  draw() {
    const {ctx:c,w,h,top,key,s,step} = this
    if (h<=top || w<=key) return
    const selected = s.hz ? Math.round(midi(s.hz)) : -1
    const low = Math.floor(this.note(h))-1, high = Math.ceil(this.note(top))+1
    c.fillStyle = '#11141c'
    c.fillRect(0,0,w,h)
    c.save()
    c.beginPath()
    c.rect(key,top,w-key,h-top)
    c.clip()
    for (let n=low; n<=high; n++) {
      const y = Math.round(this.y(n)-step/2)
      const inKey=s.scale?.byPitch[n%12], root=n%12===s.scale?.root
      c.fillStyle = n===selected ? '#15312f' : root ? '#342d20' : inKey ? '#211f1e' : black(n) ? '#0f1219' : '#141720'
      c.fillRect(key,y,w-key,Math.ceil(step)+1)
      if (inKey) {
        c.fillStyle=root?'#ffcd70':'#b29865'
        c.fillRect(key,y,root?5:2,Math.max(1,step-1))
        if (root) {
          c.fillStyle='#ffcb6b44'
          c.fillRect(key,Math.round(this.y(n)),w-key,1)
        }
      }
      c.fillStyle = n%12===11 ? '#ffffff1a' : '#ffffff0a'
      c.fillRect(key,y, w-key,1)
    }
    c.restore()
    this.ruler()
    c.save()
    c.beginPath()
    c.rect(key,top,w-key,h-top)
    c.clip()
    if (s.loop) {
      c.fillStyle = '#47ebce0d'
      c.fillRect(this.x(s.loop[0]),top,(s.loop[1]-s.loop[0])*this.scale,h-top)
    }
    for (const track of s.refs) this.curve(track,false)
    this.curve(s.main,true)
    c.restore()
    this.piano(low,high,selected)
    this.marker()
  }
  ruler() {
    const {ctx:c,w,h,key,top,scale} = this
    c.fillStyle = '#171a22'
    c.fillRect(0,0,w,top)
    c.fillStyle = '#ffffff10'
    c.fillRect(0,top-1,w,1)
    c.font = '500 12px "Segoe UI",sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const unit = [.1,.2,.5,1,2,5,10,15,30,60,120,300,600,1800].find(v=>v*scale>=(w<600?49:74)) || 3600
    for (let i=Math.ceil(this.start*4/unit); i<=Math.floor((this.start+this.span)*4/unit+1e-8); i++) {
      const t = i*unit/4, x = Math.round(this.x(t))
      const major = i%4===0
      if (major) {
        c.fillStyle = '#9ba5b7'
        const text = unit<1 ? clock(t).replace(/^0/,'') : clock(t,false)
        c.fillText(text,clamp(x,key+18,w-19),top/2-2)
        c.fillStyle = '#ffffff10'
        c.fillRect(x,top,1,h-top)
      }
      c.fillStyle = major ? '#646c7b' : '#373d4a'
      c.fillRect(x,top-(major ? 7 : 4),1,major?7:4)
    }
  }
  piano(low,high,selected) {
    const {ctx:c,key,top,h,step} = this
    c.save()
    c.beginPath()
    c.rect(0,top,key,h-top)
    c.clip()
    c.fillStyle = '#090b11'
    c.fillRect(0,top,key,h)
    const white = c.createLinearGradient(0,0,key,0)
    white.addColorStop(0,'#262b36')
    white.addColorStop(1,'#343b48')
    const font = Math.min(key<60 ? 11 : 13, Math.max(9,step*.54))
    for (const dark of [false,true]) {
      for (let n=low; n<=high; n++) {
        if (black(n)!==dark) continue
        const y = this.y(n)
        const y0 = Math.round(y-step*(!dark && black(n+1) ? 1 : .5))
        const y1 = Math.round(y+step*(!dark && black(n-1) ? 1 : .5))
        const width = dark ? Math.round(key*.57) : key-1
        const active = selected === n
        const scale=this.s.scale, inKey=scale?.byPitch[n%12], root=scale?.root===n%12
        c.fillStyle = active ? mint : root ? '#ffd37e' : inKey ? (dark?'#342b1e':'#504532') : dark ? '#10131a' : white
        c.beginPath()
        c.roundRect(-3,y0+(dark?step*.065:0),width+3,Math.max(1,y1-y0-(dark?step*.13:1)),dark?4:2)
        c.fill()
        if (dark) {
          c.strokeStyle = '#07080c'
          c.stroke()
        }
        if (!root && !active && ((step<13 && dark && !inKey) || (step<8 && (scale || n%12)))) continue
        c.fillStyle = active ? '#092b28' : root ? '#35260c' : inKey ? '#ffe1a4' : scale ? '#8690a2' : dark ? '#919aaa' : '#e1e6ef'
        c.font = (active||root?'700 ':'550 ')+(dark?font*.9:font)+'px "Segoe UI",sans-serif'
        c.textAlign = dark ? 'center':'right'
        c.fillText(noteName(n,scale),dark?width*.5:width-(key<60?4:9),y)
      }
    }
    c.restore()
  }
  curve(track,main) {
    const {ctx:c,s} = this
    const points = curveFor(track,s.harmonics)
    c.save()
    c.strokeStyle = track.color
    c.lineCap = c.lineJoin = 'round'
    c.globalAlpha = main ? 1 : .86
    const path = new Path2D()
    let last = null
    const first = Math.max(0,indexAt(points,this.start)-1)
    const stop = Math.min(indexAt(points,this.start+this.span)+1,points.length)
    for (let i=first; i<stop; i++) {
      const {time,hz} = points[i]
      if (!hz) { last=null; continue }
      const x = this.x(time), y = this.y(smoothedNote(points,i,s.smooth)+track.octave*12)
      if (last == null || time-last>gap) path.moveTo(x,y)
      else path.lineTo(x,y)
      last = time
    }
    c.lineWidth = main ? (this.w < 600 ? 2.4 : 3.2) : 2.4
    if (main) {
      c.shadowColor = '#36f0c77a'
      c.shadowBlur = 10
    }
    c.stroke(path)
    c.restore()
  }
  marker() {
    const {ctx:c,s,top,key,w,h} = this
    const x = Math.round(this.x(s.pos))+.5
    if (x>=key && x<=w+1) {
      c.fillStyle = '#e9f2ffbd'
      c.fillRect(Math.min(x,w-1.5)-.75,top-5,1.5,h)
      c.fillStyle = '#f2f6ff'
      c.beginPath()
      c.moveTo(x-6,top-10)
      c.lineTo(x+6,top-10)
      c.lineTo(x,top)
      c.fill()
      if (s.hz && !s.pressed) {
        const y = this.y(midi(s.hz))
        if (y>=top && y<h) {
          for (const [r,color] of [[15,'#47ebce22'],[8,mint],[4.5,'#fff']]) {
            c.beginPath()
            c.arc(x,y,r,0,Math.PI*2)
            c.fillStyle=color
            c.fill()
          }
        }
      }
    }
    if (s.loop) for (const [i,t] of s.loop.entries()) {
      const edge = this.x(t)
      if (edge<key || edge>w) continue
      c.fillStyle = mint
      c.fillRect(edge-1,top,2,h)
      c.fillRect(edge-(i?12:0),top,12,23)
      c.fillStyle = '#153f37'
      c.fillRect(edge+(i?-7:5),top+6,2,11)
    }
  }
  keyAt(x,y) {
    let n = Math.round(this.note(y))
    if (black(n) && x>this.key*.57) n += this.note(y)>n ? 1 : -1
    return n
  }
  events() {
    const {canvas,actions,s,pointers} = this
    const position = e => ({x:e.offsetX,y:e.offsetY})
    canvas.onpointerdown = e => {
      if (e.button!==0) return
      canvas.setPointerCapture(e.pointerId)
      const p = position(e)
      pointers.set(e.pointerId,p)
      if (pointers.size > 1) {
        actions.key(null)
        this.drag = null
        return
      }
      let type = 'pan'
      if (p.x<this.key && p.y>this.top) type='key'
      else if (p.y<this.top) type='seek'
      else if (s.loop) {
        const d = s.loop.map(t => Math.abs(this.x(t)-p.x))
        if (Math.min(...d)<18) type=d[0]<d[1]?'left':'right'
        else if (this.time(p.x)>s.loop[0] && this.time(p.x)<s.loop[1]) type='move'
      }
      this.drag = {type,p,start:this.start,center:this.center,loop:s.loop}
      if (type==='key') actions.key(this.keyAt(p.x,p.y))
      if (type==='seek') actions.seek(this.time(p.x))
    }
    canvas.onpointermove = e => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      const p = position(e)
      pointers.set(e.pointerId,p)
      if (pointers.size===2) {
        const other = [...pointers.values()].find(v=>v!==p)
        const dist = q => Math.hypot(q.x-other.x,q.y-other.y)
        if (dist(prev)<8 || dist(p)<8) return
        const factor = dist(p)/dist(prev)
        const horizontal = Math.abs(p.x-other.x) > Math.abs(p.y-other.y)*1.5
        const vertical = Math.abs(p.y-other.y) > Math.abs(p.x-other.x)*1.5
        this.zoom(vertical?1:factor,(p.x+other.x)/2,(p.y+other.y)/2,horizontal?1:factor)
        this.fixedUntil=performance.now()+8000
        return
      }
      const d = this.drag
      if (!d) return
      const dx = p.x-d.p.x, dy = p.y-d.p.y
      if (Math.abs(dx)+Math.abs(dy)>4) d.moved=true
      if (d.type==='key') actions.key(this.keyAt(p.x,p.y))
      else if (d.type==='seek') actions.seek(this.time(p.x))
      else if (d.moved && d.type==='pan') {
        this.start=d.start-dx/this.scale
        this.center=d.center+dy/this.step
        this.fixedUntil=performance.now()+8000
        this.bounds()
        this.draw()
      } else if (d.moved && d.loop) {
        const [a,b]=d.loop
        const dt=clamp(dx/this.scale,-a,total(s)-b)
        if (d.type==='left') actions.loop([clamp(this.time(p.x),0,b-.1),b])
        if (d.type==='right') actions.loop([a,clamp(this.time(p.x),a+.1,total(s))])
        if (d.type==='move') actions.loop([a+dt,b+dt])
      }
    }
    canvas.onpointercancel = canvas.onpointerup = e => {
      pointers.delete(e.pointerId)
      const d=this.drag
      if (d?.type==='key') actions.key(null)
      else if (e.type==='pointerup' && d && !d.moved && d.type!=='seek') actions.seek(this.time(d.p.x))
      this.drag=null
    }
    canvas.onwheel = e => {
      e.preventDefault()
      this.zoom(Math.exp(-clamp(e.deltaY,-150,150)*.002),e.offsetX,e.offsetY)
    }
    canvas.onkeydown = e => {
      if (e.key==='ArrowRight' || e.key==='ArrowLeft') actions.seek(s.pos+(e.key==='ArrowRight' ? .2 : -.2))
      if (e.key==='ArrowUp' || e.key==='ArrowDown') {
        this.center += e.key==='ArrowUp'?1:-1
        this.bounds()
        this.draw()
      }
    }
  }
}
