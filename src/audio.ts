import { store } from './store.ts'
import type { Cue, Tactical } from './rules/tactics.ts'
import { gunId } from './rules/units.ts'

// Small and simple: every sound is a file, one tune plays at a time, and nothing starts until somebody's clicked.
let context: AudioContext | undefined, out: GainNode, tune: HTMLAudioElement | undefined, playing = '', wanted = ''
const heard = new Map<string, Promise<AudioBuffer | undefined>>()
export const sound = { on: store.get('piranhas.sound') !== 'off' }
export function wake() {
  if (context) return
  context = new AudioContext()
  out = context.createGain()
  out.connect(context.destination)
  if (wanted) music(wanted)
}
export function setSound(on: boolean) {
  sound.on = on
  store.set('piranhas.sound', on ? 'on' : 'off')
  if (!on) tune?.pause(), (playing = '')
  else if (wanted) music(wanted)
}
const get = (name: string) => {
  if (!heard.has(name)) heard.set(name, fetch(`audio/${name}.mp3`).then((r) => r.arrayBuffer()).then((b) => context!.decodeAudioData(b)).catch(() => undefined))
  return heard.get(name)!
}
export async function play(name: string, volume = 0.5, rate = 1) {
  if (!context || !sound.on) return
  const buffer = await get(name)
  if (!buffer) return
  const s = context.createBufferSource(), g = context.createGain()
  s.buffer = buffer
  s.playbackRate.value = rate * (0.96 + Math.random() * 0.08)
  g.gain.value = volume
  s.connect(g).connect(out)
  s.start()
}
export function music(name: string) {
  wanted = name
  if (!context || !sound.on || playing === name) return
  playing = name
  const old = tune, next = (tune = new Audio(`audio/music-${name}.mp3`))
  next.loop = true
  next.volume = 0
  next.play().catch(() => (playing = ''))
  let n = 0
  const fade = setInterval(() => {
    n += 0.05
    next.volume = Math.min(0.32, n * 0.32)
    if (old) old.volume = Math.max(0, old.volume - 0.02)
    if (n >= 1) clearInterval(fade), old?.pause()
  }, 60)
}
const guns = ['rifle', 'sniper', 'pulse', 'rotary']
export function cueSound(t: Tactical, cue: Cue, stage: 'start' | 'land') {
  if (stage === 'start') {
    if (cue.kind === 'step') return void play('step', 0.16)
    if (cue.kind === 'heal') return void play(cue.label ? 'confirm' : 'heal', 0.4)
    if (cue.kind === 'blast') return void setTimeout(() => play('blast', 0.7), cue.grenade ? 470 : 50)
    if (cue.kind === 'fire' && cue.attack !== 'melee') setTimeout(() => play(guns[gunId(t.units[cue.actor])] ?? 'pulse', 0.45), 90)
  } else if (cue.kind === 'fire') play(cue.attack === 'melee' ? 'blade-body' : cue.hit ? (cue.down ? 'collapse' : 'armor') : 'ricochet', 0.35)
}
