import type { Origin, Trade, Trait } from './people.ts'

export type Body = 'human' | 'veyri' | 'drone' | 'walker'
// The roles are the ones the Rangers models know how to dress. What the Concord calls them is `name`.
export const profiles = {
  Operator: { name: 'Conscript', body: 'human', hp: 3, aim: 48, power: 2, speed: 5, range: 11, coat: 0x6b7280, note: 'Badly paid and badly trained.' },
  Marauder: { name: 'Trooper', body: 'human', hp: 5, aim: 58, power: 3, speed: 5, range: 12, coat: 0x34506e, note: 'The backbone of every garrison.' },
  Captain: { name: 'Officer', body: 'human', hp: 7, aim: 64, power: 3, speed: 4, range: 12, coat: 0x9c2a22, note: 'Everybody within 6 tiles aims better. Drop them first.' },
  Gunner: { name: 'Heavy', body: 'human', hp: 8, aim: 56, power: 4, speed: 4, range: 12, coat: 0x2c3c58, note: 'Slow, and hits hard.' },
  Warden: { name: 'Marksman', body: 'human', hp: 5, aim: 72, power: 5, speed: 3, range: 20, coat: 0x4b4a3a, note: 'Waits for you to move. Pin it or stay out of its line.' },
  Bulwark: { name: 'Shield', body: 'human', hp: 7, aim: 54, power: 2, speed: 5, range: 8, coat: 0x34506e, note: '−30 aim from the front. Get round it, or swarm it.' },
  Hunter: { name: 'Hound', body: 'drone', hp: 4, aim: 90, power: 4, speed: 8, range: 1, coat: 0, note: 'Runs you down and bites. A Slicer can take it over.' },
  Sentinel: { name: 'Eye', body: 'drone', hp: 4, aim: 60, power: 2, speed: 7, range: 10, coat: 0, note: 'Flies, and sees further than people do.' },
  Tick: { name: 'Tick', body: 'drone', hp: 2, aim: 90, power: 4, speed: 6, range: 1, coat: 0, note: 'Runs up to you and goes off. Goes off when it’s shot, too, so pick your moment. A quiet knife switches it off.' },
  Picket: { name: 'Picket', body: 'walker', hp: 5, aim: 52, power: 3, speed: 5, range: 12, coat: 0, note: 'They share one set of eyes: +5 aim for each other Picket within 5 tiles. Split them up.' },
  Longarm: { name: 'Longarm', body: 'walker', hp: 6, aim: 95, power: 7, speed: 3, range: 20, coat: 0, note: 'Picks somebody, takes a turn to charge, then hardly ever misses. Get out of its sight, or pin it, and it has to start again.' },
  Rampart: { name: 'Rampart', body: 'walker', hp: 9, aim: 52, power: 3, speed: 4, range: 9, coat: 0, note: '−30 aim from the front, and −20 on anybody within 2 tiles of it. Armour stops 1.' },
  Mender: { name: 'Mender', body: 'drone', hp: 5, aim: 80, power: 2, speed: 5, range: 1, coat: 0, note: 'Mends other machines, and gets one wreck back on its feet. Drop it first.' },
  Colossus: { name: 'Colossus', body: 'walker', hp: 22, aim: 62, power: 5, speed: 3, range: 14, coat: 0, note: 'Armour stops 2. Every other turn it marks some ground, and a turn later the missiles land there. Explosives ignore the armour.' },
  Titan: { name: 'Walker', body: 'walker', hp: 14, aim: 58, power: 5, speed: 4, range: 12, coat: 0x34506e, note: 'Armour stops 2 from every hit. Explosives ignore it.' },
} as const satisfies Record<string, { name: string; body: Body; hp: number; aim: number; power: number; speed: number; range: number; coat: number; note: string }>
export type Role = keyof typeof profiles
// The Rangers models can dress these as well. Nobody here is one yet.
type Spare = 'Mortar' | 'Brute' | 'Howler' | 'Burster' | 'Turret' | 'Blade' | 'Seeker' | 'Adjuster' | 'Aegis' | 'Marksman'

export type Unit = {
  // Which of the crew this is. Empty for everybody else.
  crew: string
  name: string
  hostile: boolean
  body: Body
  from: Origin
  trade: Trade
  role: Role | 'Fighter' | 'Captive' | Spare
  coat: number
  pos: number
  hp: number
  max: number
  ap: number
  aim: number
  power: number
  knife: number
  speed: number
  range: number
  armour: number
  uses: number
  trait: Trait | ''
  leader: boolean
  // Shots held back for whoever moves.
  watch: number
  // Who a Longarm's charging up for. −1 for nobody.
  lock: number
  // Head down behind whatever there is.
  guard: boolean
  suppressed: boolean
  // Ghosts can go where nobody's looking.
  unseen: boolean
  alert: boolean
  // Which way a guard's looking, as a step across and a step down.
  face: [number, number]
  route: number[]
  leg: number
  // Rounds left before somebody who's down is dead. Zero means stable, or not down at all.
  bleeding: number
  stable: boolean
  carrying: number
  carried: boolean
  // Out of the fight: got away, or never arrived.
  gone: boolean
  left: boolean
  held: boolean
  inbound: boolean
  arrived: number
  turned: number
  vip: boolean
  kills: number
  acted: boolean
  yielded: boolean
  freed: boolean
  // Worth more alive.
  prize: boolean
  // Talked to the Concord, and shouldn't have.
  mole: boolean
  // Which of the crew they used to know.
  friend: string
  // Weighed down by what they've picked up.
  load: number
}
const blank: Omit<Unit, 'pos'> = {
  crew: '', name: '', hostile: false, body: 'human', from: 'Human', trade: 'slicer', role: 'Fighter', coat: 0, hp: 5, max: 5, ap: 2, aim: 60, power: 3, knife: 4, speed: 5, range: 12,
  armour: 0, uses: 0, trait: '', leader: false, watch: 0, lock: -1, guard: false, suppressed: false, unseen: false, alert: false, face: [0, 1], route: [], leg: 0, bleeding: 0, stable: false, carrying: -1,
  carried: false, gone: false, left: false, held: false, inbound: false, arrived: -1, turned: 0, vip: false, kills: 0, acted: false, yielded: false, freed: false, prize: false, mole: false, friend: '', load: 0,
}
export const unit = (pos: number, given: Partial<Unit>): Unit => ({ ...blank, face: [0, 1], route: [], pos, ...given })
const plate: Partial<Record<Role, number>> = { Titan: 2, Colossus: 2, Rampart: 1 }
export function enemy(role: Role, pos: number, given: Partial<Unit> = {}): Unit {
  const { name, body, hp, aim, power, speed, range, coat } = profiles[role]
  return unit(pos, { name, hostile: true, body, role, max: hp, hp, aim, power, speed, range, coat, leader: role === 'Captain', armour: plate[role] ?? 0, uses: role === 'Mender' ? 1 : 0, ...given })
}
export const machine = (u: Unit) => u.body === 'drone' || u.body === 'walker'

const guns = { saboteur: 0, ghost: 1, gunner: 3, slicer: 2, medic: 2 } as const
// Whose recoil, sound and muzzle flash a gun has, by its place in the weapon table. −1 has no hands.
export function gunId(u: Unit) {
  if (!u.hostile && !u.turned) return guns[u.trade]
  return u.body !== 'human' ? -1 : u.role === 'Gunner' ? 3 : u.role === 'Warden' ? 1 : u.role === 'Captain' ? 2 : 0
}
export const rigId = gunId
