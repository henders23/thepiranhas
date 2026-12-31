import type { Cue } from '../rules/tactics.ts'

// What a round did when it got there. The rules settle it once, as the shot is resolved, and the
// words, sparks, sound and camera all read it from the cue. Nothing here can hurt anybody.
export type Struck = 'body' | 'plate' | 'cover' | 'wide'
type Shot = Extract<Cue, { kind: 'fire' }>

// `cover` is what being behind something took off the odds. If that's what saved them, say so.
export const landing = (hit: boolean, plated: boolean, roll: number, odds: number, cover: number): Struck =>
  hit ? (plated ? 'plate' : 'body') : cover > 0 && roll < odds + cover ? 'cover' : 'wide'

export function verdict(cue: Shot) {
  if (cue.attack === 'suppress') return cue.down ? 'Down' : 'Pinned' + (cue.dealt ? ' · −' + cue.dealt : '')
  if (cue.down) return 'Down'
  if (!cue.hit) return cue.struck === 'cover' && cue.gone ? 'Cover gone' : cue.struck === 'cover' ? 'Hit cover' : 'Miss'
  if (cue.dealt === 0) return 'Held on'
  if (cue.graze) return 'Graze · −' + cue.dealt
  return (cue.struck === 'plate' ? 'Armour' : 'Hit') + (cue.dealt ? ' · −' + cue.dealt : '')
}

