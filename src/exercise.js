import { frequency, noteName } from './pitch.js'
import { synthesize } from './example.js'

export const exercises = {
  hold: 'Ton halten',
  interval: 'Intervall',
  scale: 'Dur-Tonleiter',
  melody: 'Kurze Melodie'
}

export function exercise(kind, root, interval = 7) {
  const pattern = {
    hold:[0],
    interval:[0,interval,0],
    scale:[0,2,4,5,7,9,11,12,11,9,7,5,4,2,0],
    melody:[0,4,7,9,7,4,2,0]
  }[kind]
  const beat = {hold:5,interval:1.6,scale:.7,melody:.95}[kind]
  const segments = pattern.map((step,i) => {
    const start = .6 + i*beat
    return [[start,frequency(root+step)],[start+beat-.12]]
  })
  const name = exercises[kind]+' · '+noteName(root)+(kind==='interval'?' – '+noteName(root+interval):'')
  return synthesize('exercise', name, 1 + pattern.length*beat, segments, (_,segment)=>segment[0][1])
}
