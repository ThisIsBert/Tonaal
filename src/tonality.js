import {midi} from './pitch.js'

// German spelling. Choose the shorter key signature for each pitch class.
// Natural minor shares its signature with the major key three semitones up.
const fifths=[0,-5,2,-3,4,-1,6,1,-4,3,-2,5]
const letters=['C','D','E','F','G','A','H']
const natural=[0,2,4,5,7,9,11]
const intervals={
  major:[0,2,4,5,7,9,11],
  minor:[0,2,3,5,7,8,10],
  harmonic:[0,2,3,5,7,8,11]
}
const pc=n=>(n%12+12)%12

export function scale(root,type='major') {
  const minor=type!=='major'
  const count=fifths[pc(root+(minor?3:0))]
  // A fifth advances four letter names. Relative minor starts on degree six.
  const first=(count*4+(minor?5:0)+28)%7
  const notes=intervals[type].map((step,index)=>{
    const i=(first+index)%7, letter=letters[i]
    const pitch=pc(root+step)
    const shift=pc(pitch-natural[i]+6)-6
    const name=shift>0?letter+'is'.repeat(shift):shift<0?({H:'B',A:'As',E:'Es'}[letter]||letter+'es'):letter
    const label=name==='B'?'B':letter+(shift<0?'♭':'♯'.repeat(shift))
    return {name,label,pc:pitch}
  })
  const byPitch=Array(12).fill(null)
  for(const note of notes) byPitch[note.pc]=note
  return {root,type,notes,byPitch,name:notes[0].name+(minor?'-Moll':'-Dur')}
}

const keys=Array.from({length:24},(_,i)=>scale(i%12,i>=12?'minor':'major'))
const harmonic=Array.from({length:12},(_,i)=>scale(i,'harmonic'))
const estimates=new WeakMap()

// Count time spent on stable notes. Cap the influence of long drones, and
// avoid treating a portamento through a semitone as an extra note.
export function estimateKey(points) {
  if (estimates.has(points)) return estimates.get(points)
  const weights=Array(12).fill(0)
  let current=null, duration=0, total=0, first=null, last=null
  function commit() {
    if (current!==null && duration>=.075) {
      const pitch=pc(current)
      weights[pitch]+=Math.min(duration,1.5)
      first??=pitch
      last=pitch
      total+=duration
    }
    duration=0
  }
  for(let i=0;i<points.length;i++) {
    const {hz,time}=points[i]
    const n=hz?midi(hz):null
    const note=n===null ? null : Math.round(n)
    const gap=i>0 && time-points[i-1].time>.08
    if (note!==current || gap) commit()
    current=note
    if (note!==null) {
      const dt=(points[i+1]?.time??time)-time
      if (dt>0 && dt<=.08) duration+=dt*(1-.5*Math.abs(n-note))
    }
  }
  commit()
  const result=rankKeys(weights,total,first,last)
  estimates.set(points,result)
  return result
}

function rankKeys(weights,total,first,last) {
  if (total<1.4 || weights.filter(w=>w>=.12).length<4) return null
  const sum=weights.reduce((a,b)=>a+b,0)
  const histogram=weights.map(w=>w/sum)
  const ranked=keys.map(base=>{
    const tone=offset=>histogram[pc(base.root+offset)]
    const minor=base.type==='minor'
    // Only prefer the raised seventh when the minor third is also present.
    const key=minor && tone(3)>.03 && tone(11)>tone(10)+.03 ? harmonic[base.root] : base
    const coverage=key.notes.reduce((s,n)=>s+histogram[n.pc],0)
    // The tonic, dominant, third and phrase endpoints break ties between
    // overlapping scales. These weights are heuristics, not probabilities.
    const score=coverage+.26*tone(0)+.12*tone(7)+.07*tone(minor?3:4)
      +(last===key.root ? .065 : 0)+(first===key.root ? .025 : 0)
    return {key,coverage,score}
  }).sort((a,b)=>b.score-a.score)
  const best=ranked[0]
  if (best.coverage<.86 || !weights[best.key.root]) return null
  const other=ranked.find(r=>r.key.notes.some(n=>!best.key.byPitch[n.pc]))
  if (best.score-other.score<.02) return null
  const alternative=ranked[1].score>best.score-.02 ? ranked[1].key : null
  return {key:best.key,alternative}
}

export function loadKeyChoice(value) {
  const {mode,root,type}=value||{}
  return {
    mode:['auto','manual','off'].includes(mode)?mode:'auto',
    root:Number.isInteger(root)&&root>=0&&root<12?root:7,
    type:typeof type==='string' && Object.hasOwn(intervals,type)?type:'major'
  }
}
